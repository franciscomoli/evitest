import CryptoKit
import Foundation
import Security
import SwiftUI

struct CaptureDraft: Codable {
    var id = UUID()
    var metadata = CaptureMetadata()
    var images: [Data] = []
    var submitted = false
}

@MainActor
final class CaptureModel: ObservableObject {
    @Published var account: CaptureAccount?
    @Published var draft = CaptureDraft()
    @Published var busy = false
    @Published var message: String?
    @Published var receipt: String?
    private(set) var api: CaptureAPI?
    private var draftURL: URL?

    private var attemptedRestore = false

    func restore(address: String) async {
        guard !attemptedRestore, !busy, account == nil else { return }
        attemptedRestore = true
        guard !address.isEmpty else { return }
        busy = true
        defer { busy = false }

        do {
            guard let saved = try SessionKeychain.load() else { return }
            let client = try CaptureAPI(address: address)
            guard saved.origin == client.baseURL else { return }
            do {
                let user = try await client.restore(saved)
                try openSession(client: client, user: user)
            } catch {
                client.invalidate()
                throw error
            }
        } catch let error as CaptureAPIError where error.status == 401 {
            forgetSession()
        } catch is CancellationError {
            attemptedRestore = false
        } catch {
            if !Task.isCancelled { message = "No se pudo recuperar tu sesión. " + error.localizedDescription }
        }
    }

    func login(address: String, email: String, password: String, remember: Bool) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }

        do {
            let client = try CaptureAPI(address: address)
            do {
                let user = try await client.login(email: email, password: password)
                try openSession(client: client, user: user)
            } catch {
                client.invalidate()
                throw error
            }
            forgetSession()
            if remember {
                do {
                    guard let saved = client.rememberedSession() else {
                        throw CaptureAPIError(message: "El servidor no proporcionó una sesión persistente.")
                    }
                    try SessionKeychain.save(saved)
                } catch {
                    message = "Iniciaste sesión, pero no se pudo guardar para la próxima apertura."
                }
            }
        } catch {
            message = error.localizedDescription
        }
    }

    func logout() async {
        guard !busy else { return }
        busy = true
        forgetSession()
        if let api { await api.logout() }
        resetSession()
        busy = false
    }

    private func forgetSession() {
        do { try SessionKeychain.remove() }
        catch { message = "No se pudo borrar la sesión guardada del llavero." }
    }

    private func openSession(client: CaptureAPI, user: CaptureAccount) throws {
        let directory = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                                    appropriateFor: nil, create: true)
        var drafts = directory.appendingPathComponent("CaptureDrafts", isDirectory: true)
        try FileManager.default.createDirectory(at: drafts, withIntermediateDirectories: true)
        var resources = URLResourceValues()
        resources.isExcludedFromBackup = true
        try drafts.setResourceValues(resources)
        let key = SHA256.hash(data: Data((client.baseURL.absoluteString + "|" + user.id).utf8))
            .map { String(format: "%02x", $0) }.joined()
        let file = drafts.appendingPathComponent(key + ".json")
        draft = FileManager.default.fileExists(atPath: file.path)
            ? try JSONDecoder().decode(CaptureDraft.self, from: Data(contentsOf: file)) : CaptureDraft()
        draftURL = file
        api = client
        account = user
        receipt = nil
    }

    func persist() {
        do { try writeDraft(draft) }
        catch { message = "No se pudo guardar el borrador en el iPhone." }
    }

    func add(_ image: Data) {
        guard !draft.submitted, draft.images.count < 5 else { return }
        draft.images.append(image)
        persist()
    }

    func remove(_ index: Int) {
        guard !draft.submitted, draft.images.indices.contains(index) else { return }
        draft.images.remove(at: index)
        persist()
    }

    func choose(_ item: CaptureCase, in lab: CaptureLab) {
        guard !draft.submitted else { return }
        draft.metadata.matrixCaseId = item.id
        draft.metadata.project = lab.project
        draft.metadata.cycle = lab.cycle
        draft.metadata.caseId = item.caseId
        draft.metadata.variant = item.variant
        if draft.metadata.name.isEmpty { draft.metadata.name = item.name }
        persist()
    }

    func discard() {
        do {
            try clearDraft()
            receipt = nil
        } catch { message = "No se pudo eliminar el borrador." }
    }

    func send() async {
        guard let api, draft.metadata.isReady, !draft.images.isEmpty else { return }
        busy = true
        defer { busy = false }
        do {
            var pending = draft
            pending.submitted = true
            try writeDraft(pending)
            draft = pending
            let ids = try await api.upload(id: pending.id, metadata: pending.metadata, images: pending.images)
            try clearDraft()
            receipt = ids.count == 1 ? "Evidencia guardada para revisión." : "\(ids.count) evidencias guardadas para revisión."
        } catch let error as CaptureAPIError where error.status == 401 {
            api.invalidate()
            forgetSession()
            resetSession()
            message = "La sesión expiró. Inicia sesión para reintentar la captura guardada."
        } catch let error as CaptureAPIError where error.status == 400 || error.status == 413 {
            draft.submitted = false
            persist()
            message = error.localizedDescription
        } catch {
            message = error.localizedDescription + " Puedes reintentar desde el borrador."
        }
    }

    private func writeDraft(_ value: CaptureDraft) throws {
        guard let draftURL else { return }
        try JSONEncoder().encode(value).write(to: draftURL, options: [.atomic, .completeFileProtection])
    }

    private func clearDraft() throws {
        if let draftURL, FileManager.default.fileExists(atPath: draftURL.path) {
            try FileManager.default.removeItem(at: draftURL)
        }
        draft = CaptureDraft()
    }

    private func resetSession() {
        account = nil
        api = nil
        draftURL = nil
        draft = CaptureDraft()
        receipt = nil
    }
}


private enum SessionKeychain {
    private static let query: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "cl.evitest.capture.session",
        kSecAttrAccount as String: "remembered-session"
    ]

    static func load() throws -> RememberedSession? {
        var request = query
        request[kSecReturnData as String] = true
        request[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        let status = SecItemCopyMatching(request as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        try check(status)
        guard let data = result as? Data else { throw CaptureAPIError(message: "Sesión guardada inválida.") }
        return try JSONDecoder().decode(RememberedSession.self, from: data)
    }

    static func save(_ session: RememberedSession) throws {
        var item = query
        item[kSecValueData as String] = try JSONEncoder().encode(session)
        item[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        try check(SecItemAdd(item as CFDictionary, nil))
    }

    static func remove() throws {
        let status = SecItemDelete(query as CFDictionary)
        if status != errSecItemNotFound { try check(status) }
    }

    private static func check(_ status: OSStatus) throws {
        guard status == errSecSuccess else {
            let description = SecCopyErrorMessageString(status, nil) as String? ?? "Error del llavero."
            throw CaptureAPIError(message: description)
        }
    }
}
