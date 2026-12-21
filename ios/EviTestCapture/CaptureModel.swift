import CryptoKit
import Foundation
import Security
import SwiftUI

struct CaptureDraft: Codable {
    var id = UUID()
    var metadata = CaptureMetadata()
    var images: [Data] = []
    var adjustments: [Int: CaptureAdjustment]?
    var documents: [Int: [String: String]]?
    var ocrTemplates: [Int: String]?
    var lastOCRTemplateId: String?
    var submitted = false

    var canSend: Bool { metadata.isReady && !images.isEmpty && (submitted || metadata.matrixCaseId != nil) }
}

@MainActor
final class CaptureModel: ObservableObject {
    @Published var account: CaptureAccount?
    @Published var draft = CaptureDraft()
    @Published var busy = false
    @Published var message: String?
    @Published var receipt: String?
    @Published private(set) var defaultOCRTemplateId: String?
    private(set) var api: CaptureAPI?
    private var draftURL: URL?

    private var ocrPreferenceKey: String? {
        draftURL.map { "evitest.ocr-default." + $0.deletingPathExtension().lastPathComponent }
    }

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
        if let api, let token = EviPushAppDelegate.deviceToken {
            try? await api.unregisterPushDevice(token: token)
        }
        forgetSession()
        if let api { await api.logout() }
        resetSession()
        busy = false
    }

    func registerPushDevice(token: String) async {
        guard let api, EviPushAppDelegate.pushEnabled else { return }
        #if DEBUG
        let environment = "development"
        #else
        let environment = "production"
        #endif
        try? await api.registerPushDevice(token: token, environment: environment)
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
        defaultOCRTemplateId = ocrPreferenceKey.flatMap { UserDefaults.standard.string(forKey: $0) }
        api = client
        account = user
        receipt = nil
    }

    func persist() {
        do { try writeDraft(draft) }
        catch { message = "No se pudo guardar el borrador en el iPhone." }
    }

    func setDefaultOCRTemplate(_ id: String?) {
        guard let key = ocrPreferenceKey else { return }
        if let id {
            UserDefaults.standard.set(id, forKey: key)
        } else {
            UserDefaults.standard.removeObject(forKey: key)
        }
        defaultOCRTemplateId = id
    }

    func add(_ image: Data) {
        guard !draft.submitted, draft.images.count < 5 else { return }
        draft.images.append(image)
        persist()
    }

    func remove(_ index: Int) {
        guard !draft.submitted, draft.images.indices.contains(index) else { return }
        draft.images.remove(at: index)
        draft.adjustments = removingPhoto(index, from: draft.adjustments)
        draft.documents = removingPhoto(index, from: draft.documents)
        draft.ocrTemplates = removingPhoto(index, from: draft.ocrTemplates)
        persist()
    }

    private func removingPhoto<Value>(_ index: Int, from values: [Int: Value]?) -> [Int: Value]? {
        values.map {
            Dictionary(uniqueKeysWithValues: $0.compactMap { key, value in
                key == index ? nil : (key > index ? key - 1 : key, value)
            })
        }
    }

    func adjustPhoto(_ index: Int, to adjustment: CaptureAdjustment?, document: [String: String], templateId: String?) {
        guard !draft.submitted, draft.images.indices.contains(index) else { return }
        var adjustments = draft.adjustments ?? [:]
        adjustments[index] = adjustment
        draft.adjustments = adjustments
        var documents = draft.documents ?? [:]
        let fields = document.filter { !$0.value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
        documents[index] = fields.isEmpty ? nil : fields
        draft.documents = documents
        var templates = draft.ocrTemplates ?? [:]
        templates[index] = templateId
        draft.ocrTemplates = templates
        if let templateId { draft.lastOCRTemplateId = templateId }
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
        guard let api, draft.canSend else { return }
        busy = true
        defer { busy = false }
        do {
            var pending = draft
            pending.submitted = true
            try writeDraft(pending)
            draft = pending
            let ids = try await api.upload(id: pending.id, metadata: pending.metadata, images: pending.images,
                                           adjustments: pending.adjustments ?? [:], documents: pending.documents ?? [:])
            try clearDraft()
            receipt = ids.count == 1 ? "Evidencia guardada para revisión." : "\(ids.count) evidencias guardadas para revisión."
        } catch let error as CaptureAPIError where error.status == 401 {
            api.invalidate()
            forgetSession()
            resetSession()
            message = "La sesión expiró. Inicia sesión para reintentar la captura guardada."
        } catch let error as CaptureAPIError where [400, 404, 413].contains(error.status ?? 0) {
            draft.submitted = false
            if error.status == 404 { draft.metadata.matrixCaseId = nil }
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
        defaultOCRTemplateId = nil
        draft = CaptureDraft()
        receipt = nil
    }
}


enum SMSNumberHistory {
    private static let query: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "cl.evitest.capture.sms",
        kSecAttrAccount as String: "recent-numbers"
    ]

    static func number(from input: String) -> String? {
        let input = input.trimmingCharacters(in: .whitespacesAndNewlines)
        guard input.wholeMatch(of: #/\+?[0-9() .\-\u{00A0}\u{202F}]+/#) != nil else { return nil }
        let digits = input.filter { $0.isASCII && $0.isNumber }
        guard (7...15).contains(digits.count) else { return nil }
        return input.hasPrefix("+") ? "+" + digits : digits
    }

    static func load() throws -> [String] {
        var request = query
        request[kSecReturnData as String] = true
        request[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        let status = SecItemCopyMatching(request as CFDictionary, &result)
        if status == errSecItemNotFound { return [] }
        guard status == errSecSuccess, let data = result as? Data else {
            throw CaptureAPIError(message: "No se pudieron leer los números guardados.")
        }
        return try JSONDecoder().decode([String].self, from: data)
    }

    static func remember(_ number: String) throws -> [String] {
        let key = number.trimmingCharacters(in: CharacterSet(charactersIn: "+"))
        let recent = try load().filter { $0.trimmingCharacters(in: CharacterSet(charactersIn: "+")) != key }
        let numbers = Array(([number] + recent).prefix(3))
        let encoded = try JSONEncoder().encode(numbers)
        let attributes = [kSecValueData as String: encoded]
        var status = SecItemUpdate(query as CFDictionary, attributes as CFDictionary)
        if status == errSecItemNotFound {
            var item = query
            item[kSecValueData as String] = encoded
            item[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            status = SecItemAdd(item as CFDictionary, nil)
        }
        guard status == errSecSuccess else { throw CaptureAPIError(message: "No se pudo guardar el número en el iPhone.") }
        return numbers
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
