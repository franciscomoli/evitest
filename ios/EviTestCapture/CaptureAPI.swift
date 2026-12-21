import Foundation

struct CaptureAccount: Decodable {
    let id: String
    let email: String
    let role: String
}

struct CaptureLab: Decodable, Identifiable {
    let id: String
    let projectId: String?
    let project: String
    let cycle: String
    let caseCount: Int?
    let allureUrl: String?
    let jiraProjectUrl: String?
}

struct FunctionalLabDetail: Decodable {
    let allureUrl: String?
    let jiraProjectUrl: String?
    let cases: [CaptureCase]
}

struct CaptureCase: Decodable, Identifiable {
    let id: String
    let caseId: String
    let variant: String
    let name: String
    let steps: String?
    let expected: String?
    let jiraTicketUrl: String?
    let evidenceCount: Int?
    let outcome: String?
}

struct FunctionalEvidence: Decodable, Identifiable {
    let id: String
    let name: String
    let execution: String?
    let status: String?
    let result: String?
    let type: String?
    let folio: String?
    let caseId: String?
    let variant: String?
    let date: String?
    let time: String?
    let total: String?
    let store: String?
    let terminal: String?
    let payment: String?
    let originalFolio: String?
    let project: String?
    let cycle: String?
    let environment: String?
    let testUser: String?
    let observations: String?
    let masks: [EvidenceMask]?
}

struct EvidenceMask: Decodable {
    let x: Double
    let y: Double
    let w: Double
    let h: Double
}

enum EvidenceImageVersion: String, CaseIterable, Identifiable {
    case adjusted, original

    var id: Self { self }
    var label: String { self == .adjusted ? "Ajustada" : "Original" }
}

struct FunctionalEvidencePage: Decodable {
    let total: Int
    let items: [FunctionalEvidence]
}

struct CaptureMetadata: Codable, Equatable {
    var matrixCaseId: String?
    var name = ""
    var project = ""
    var cycle = ""
    var caseId = ""
    var variant = ""
    var execution = "1"
    var type = "Otro"

    var isReady: Bool {
        [name, project, cycle, caseId, execution].allSatisfy { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
            && [name, project, cycle, caseId, variant, execution].allSatisfy { $0.utf16.count <= 120 }
    }
}

struct CaptureOCRTemplate: Decodable, Identifiable, Sendable {
    struct Region: Decodable, Sendable {
        let mode: String
    }

    let id: String
    let name: String
    let type: String
    let regions: [Region]

    var editorType: Int {
        if regions.contains(where: { $0.mode == "regex" }) { return 3 }
        return regions.contains(where: { $0.mode == "text" }) ? 2 : 1
    }
    var usesRecognizedText: Bool { editorType != 1 }
}

struct CaptureOCRSuggestions: Decodable {
    let text: String?
    let fields: [String: String]
    let review: [String]
}

struct CaptureAPIError: LocalizedError {
    var status: Int?
    let message: String
    var errorDescription: String? { message }
}

struct RememberedSession: Codable {
    let origin: URL
    let cookieName: String
    let token: String
    let expires: Date
}

final class CaptureAPI {
    let baseURL: URL
    private let session: URLSession
    private let origin: String

    init(address: String) throws {
        guard var components = URLComponents(string: address.trimmingCharacters(in: .whitespacesAndNewlines)),
              let scheme = components.scheme?.lowercased(), let host = components.host?.lowercased(), !host.isEmpty,
              components.user == nil, components.password == nil, components.query == nil, components.fragment == nil,
              components.path.isEmpty || components.path == "/",
              scheme == "https" || (scheme == "http" && Self.isLocal(host)) else {
            throw CaptureAPIError(message: "Ingresa la URL de EviTest. Usa HTTPS para un servidor remoto.")
        }
        components.scheme = scheme
        components.host = host
        components.path = ""
        if (scheme == "https" && components.port == 443) || (scheme == "http" && components.port == 80) { components.port = nil }
        guard let url = components.url else { throw CaptureAPIError(message: "URL de EviTest inválida.") }
        baseURL = url
        origin = url.absoluteString
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpShouldSetCookies = true
        configuration.timeoutIntervalForRequest = 30
        configuration.timeoutIntervalForResource = 120
        session = URLSession(configuration: configuration, delegate: NoRedirects(), delegateQueue: nil)
    }

    private static func isLocal(_ host: String) -> Bool {
        if host == "localhost" || host.hasSuffix(".local") { return true }
        let parts = host.split(separator: ".", omittingEmptySubsequences: false).compactMap { UInt8($0) }
        guard parts.count == 4, parts.map(String.init).joined(separator: ".") == host else { return false }
        return parts[0] == 10 || parts[0] == 127 || (parts[0] == 192 && parts[1] == 168)
            || (parts[0] == 172 && (16...31).contains(parts[1]))
    }

    func login(email: String, password: String) async throws -> CaptureAccount {
        let body = try JSONEncoder().encode(["email": email, "password": password])
        let response = try await send("login", method: "POST", body: body, contentType: "application/json")
        return try JSONDecoder().decode(CaptureAccount.self, from: response)
    }

    func registerPushDevice(token: String, environment: String) async throws {
        let body = try JSONEncoder().encode(["token": token, "environment": environment])
        _ = try await send("push-devices", method: "POST", body: body, contentType: "application/json")
    }

    func unregisterPushDevice(token: String) async throws {
        let body = try JSONEncoder().encode(["token": token])
        _ = try await send("push-devices", method: "DELETE", body: body, contentType: "application/json")
    }

    func rememberedSession() -> RememberedSession? {
        guard let cookie = session.configuration.httpCookieStorage?.cookies(for: baseURL)?.first(where: {
            $0.name == "evitest" || $0.name == "__Host-evitest"
        }), let expires = cookie.expiresDate else { return nil }
        return RememberedSession(origin: baseURL, cookieName: cookie.name, token: cookie.value, expires: expires)
    }

    func restore(_ saved: RememberedSession) async throws -> CaptureAccount {
        guard saved.origin == baseURL, saved.expires > Date() else {
            throw CaptureAPIError(status: 401, message: "La sesión guardada expiró.")
        }
        var properties: [HTTPCookiePropertyKey: Any] = [
            .originURL: baseURL,
            .name: saved.cookieName,
            .value: saved.token,
            .path: "/",
            .expires: saved.expires
        ]
        if baseURL.scheme == "https" { properties[.secure] = "TRUE" }
        guard let cookie = HTTPCookie(properties: properties),
              let storage = session.configuration.httpCookieStorage else {
            throw CaptureAPIError(message: "No se pudo recuperar la sesión guardada.")
        }
        storage.setCookie(cookie)
        return try await currentAccount()
    }

    func currentAccount() async throws -> CaptureAccount {
        try JSONDecoder().decode(CaptureAccount.self, from: await send("me"))
    }

    func onlineCount() async throws -> Int {
        struct Presence: Decodable { let onlineCount: Int }
        return try JSONDecoder().decode(Presence.self, from: await send("online-count")).onlineCount
    }

    func ocrTemplates() async throws -> [CaptureOCRTemplate] {
        try JSONDecoder().decode([CaptureOCRTemplate].self, from: await send("mobile/ocr-templates"))
    }

    func mapReading(_ text: String, templateId: String) async throws -> CaptureOCRSuggestions {
        struct Request: Encodable {
            let templateId: String
            let text: String
        }
        let request = Request(templateId: templateId, text: text)
        return try JSONDecoder().decode(CaptureOCRSuggestions.self, from: await send("mobile/ocr", method: "POST",
            body: JSONEncoder().encode(request), contentType: "application/json"))
    }

    func readImage(_ image: Data, adaptive: Bool, templateId: String? = nil) async throws -> CaptureOCRSuggestions {
        let boundary = "EviTest-" + UUID().uuidString
        var body = Data()
        func append(_ text: String) { body.append(contentsOf: text.utf8) }
        func appendField(_ name: String, _ value: String) {
            append("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(name)\"\r\n\r\n\(value)\r\n")
        }
        if let templateId { appendField("templateId", templateId) }
        if adaptive { appendField("mode", "adaptive") }
        append("--\(boundary)\r\nContent-Disposition: form-data; name=\"adjusted\"; filename=\"ocr.jpg\"\r\n")
        append("Content-Type: image/jpeg\r\n\r\n")
        body.append(image)
        append("\r\n--\(boundary)--\r\n")
        let response = try await send("mobile/ocr-preview", method: "POST", body: body,
                                      contentType: "multipart/form-data; boundary=\(boundary)")
        return try JSONDecoder().decode(CaptureOCRSuggestions.self, from: response)
    }

    func logout() async {
        _ = try? await send("logout", method: "POST")
        invalidate()
    }

    func invalidate() {
        session.invalidateAndCancel()
    }

    func labs() async throws -> [CaptureLab] {
        try JSONDecoder().decode([CaptureLab].self, from: await send("functional-labs"))
    }

    func cases(in lab: CaptureLab) async throws -> [CaptureCase] {
        try await labDetail(lab.id).cases
    }

    func createCase(in lab: CaptureLab, caseId: String, variant: String, name: String, steps: String,
                    expected: String, jiraTicketUrl: String) async throws -> CaptureCase {
        struct CreatedCase: Decodable { let id: String }
        let values = ["caseId": caseId, "variant": variant, "name": name, "steps": steps,
                      "expected": expected, "jiraTicketUrl": jiraTicketUrl]
        let response = try await send("functional-labs/" + lab.id + "/cases", method: "POST",
                                      body: JSONEncoder().encode(values), contentType: "application/json")
        let created = try JSONDecoder().decode(CreatedCase.self, from: response)
        return CaptureCase(id: created.id, caseId: caseId, variant: variant, name: name, steps: steps,
                           expected: expected, jiraTicketUrl: jiraTicketUrl, evidenceCount: 0, outcome: "Pendiente")
    }

    func labDetail(_ id: String) async throws -> FunctionalLabDetail {
        try JSONDecoder().decode(FunctionalLabDetail.self, from: await send("functional-labs/" + id))
    }

    func evidence(in lab: CaptureLab, for item: CaptureCase, page: Int) async throws -> FunctionalEvidencePage {
        let filters = [
            URLQueryItem(name: "labId", value: lab.id),
            URLQueryItem(name: "matrixCaseId", value: item.id),
        ]
        return try await evidence(page: page, filters: filters)
    }

    func evidence(page: Int, search: String, status: String) async throws -> FunctionalEvidencePage {
        try await evidence(page: page, filters: [
            URLQueryItem(name: "q", value: search),
            URLQueryItem(name: "status", value: status)
        ])
    }

    private func evidence(page: Int, filters: [URLQueryItem]) async throws -> FunctionalEvidencePage {
        let query = filters + [URLQueryItem(name: "page", value: String(page))]
        return try JSONDecoder().decode(FunctionalEvidencePage.self, from: await send("evidences", query: query))
    }

    func evidenceDetail(_ id: String) async throws -> FunctionalEvidence {
        try JSONDecoder().decode(FunctionalEvidence.self, from: await send("evidences/" + id))
    }

    func evidenceImage(_ id: String, version: EvidenceImageVersion) async throws -> Data {
        try await send("evidences/" + id + "/image/" + version.rawValue)
    }

    func upload(id: UUID, metadata: CaptureMetadata, images: [Data], adjustments: [Int: CaptureAdjustment],
                documents: [Int: [String: String]]) async throws -> [String] {
        struct Receipt: Decodable { let ids: [String] }
        let fields = try JSONSerialization.jsonObject(with: JSONEncoder().encode(metadata))
        guard var payload = fields as? [String: Any] else {
            throw CaptureAPIError(message: "No se pudo preparar la captura.")
        }
        payload["captureId"] = id.uuidString.lowercased()
        if !documents.isEmpty { payload["documents"] = images.indices.map { documents[$0] ?? [:] } }
        let boundary = "EviTest-" + UUID().uuidString
        var body = Data()
        func append(_ text: String) { body.append(contentsOf: text.utf8) }
        append("--\(boundary)\r\nContent-Disposition: form-data; name=\"data\"\r\n\r\n")
        body.append(try JSONSerialization.data(withJSONObject: payload))
        append("\r\n")
        func appendImage(_ image: Data, field: String, filename: String) {
            append("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(field)\"; filename=\"\(filename)\"\r\n")
            append("Content-Type: image/jpeg\r\n\r\n")
            body.append(image)
            append("\r\n")
        }
        for (index, image) in images.enumerated() {
            appendImage(image, field: "images", filename: "evidencia-\(index + 1).jpg")
            if let adjustment = adjustments[index] {
                appendImage(adjustment.image, field: "adjusted", filename: "\(index + 1).jpg")
            }
        }
        append("--\(boundary)--\r\n")
        let response = try await send("mobile/evidences", method: "POST", body: body,
                                      contentType: "multipart/form-data; boundary=\(boundary)")
        return try JSONDecoder().decode(Receipt.self, from: response).ids
    }

    private func send(_ path: String, query: [URLQueryItem] = [], method: String = "GET", body: Data? = nil, contentType: String? = nil) async throws -> Data {
        let endpoint = baseURL.appendingPathComponent("api/" + path)
        var url = endpoint
        if !query.isEmpty, var components = URLComponents(url: endpoint, resolvingAgainstBaseURL: false) {
            components.queryItems = query
            components.percentEncodedQuery = components.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B")
            if let filtered = components.url { url = filtered }
        }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.httpBody = body
        request.setValue("ios", forHTTPHeaderField: "X-EviTest-Client")
        if method != "GET" { request.setValue(origin, forHTTPHeaderField: "Origin") }
        if let contentType { request.setValue(contentType, forHTTPHeaderField: "Content-Type") }
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else {
            throw CaptureAPIError(message: "EviTest devolvió una respuesta inesperada.")
        }
        guard (200..<300).contains(http.statusCode) else {
            struct Failure: Decodable { let error: String }
            let message = (try? JSONDecoder().decode(Failure.self, from: data).error)
                ?? "EviTest devolvió HTTP \(http.statusCode)."
            throw CaptureAPIError(status: http.statusCode, message: message)
        }
        return data
    }
}

private final class NoRedirects: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}
