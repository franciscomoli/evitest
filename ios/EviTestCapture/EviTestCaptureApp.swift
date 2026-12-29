import AVFoundation
import CallKit
import CoreMotion
import Darwin
import PhotosUI
import SwiftUI
import UIKit
import UserNotifications

@main
@MainActor
struct EviTestCaptureApp: App {
    @UIApplicationDelegateAdaptor(EviPushAppDelegate.self) private var pushDelegate
    @StateObject private var model = CaptureModel()
    @AppStorage("evitestServerAddress") private var serverAddress = ""

    var body: some Scene {
        WindowGroup {
            Group {
                if let api = model.api, model.account != nil {
                    SignedInView(model: model, api: api)
                } else {
                    NavigationStack { SignInView(model: model) }
                }
            }
            .task { await model.restore(address: serverAddress) }
            .onChange(of: model.account?.id) { _, accountId in
                guard accountId != nil, EviPushAppDelegate.pushEnabled else { return }
                Task {
                    await EviPushAppDelegate.requestAuthorizationAndRegister()
                    if let token = EviPushAppDelegate.deviceToken { await model.registerPushDevice(token: token) }
                }
            }
            .onReceive(NotificationCenter.default.publisher(for: EviPushAppDelegate.tokenUpdated)) { notification in
                guard EviPushAppDelegate.pushEnabled else { return }
                guard let token = notification.userInfo?["token"] as? String else { return }
                Task { await model.registerPushDevice(token: token) }
            }
            .tint(EviTheme.green)
            .preferredColorScheme(.light)
            .alert("EviTest", isPresented: Binding(
                get: { model.message != nil },
                set: { if !$0 { model.message = nil } }
            )) {
                Button("Aceptar", role: .cancel) { model.message = nil }
            } message: {
                Text(model.message ?? "")
            }
        }
    }
}

@MainActor
final class EviPushAppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    static let tokenUpdated = Notification.Name("EviTestPushDeviceTokenUpdated")
    static private(set) var deviceToken: String?
    static var pushEnabled: Bool { Bundle.main.object(forInfoDictionaryKey: "EviPushEnabled") as? String == "YES" }

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        let token = deviceToken.map { String(format: "%02x", $0) }.joined()
        Self.deviceToken = token
        NotificationCenter.default.post(name: Self.tokenUpdated, object: nil, userInfo: ["token": token])
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        Self.deviceToken = nil
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .sound, .badge]
    }

    static func requestAuthorizationAndRegister() async {
        guard pushEnabled else { return }
        let center = UNUserNotificationCenter.current()
        let settings = await center.notificationSettings()
        var authorized = settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional
        if settings.authorizationStatus == .notDetermined {
            authorized = (try? await center.requestAuthorization(options: [.alert, .badge, .sound])) ?? false
        }
        if authorized { UIApplication.shared.registerForRemoteNotifications() }
    }
}

private enum EviTheme {
    static let ink = color(0x202e27)
    static let muted = color(0x55665d)
    static let line = color(0xe1e9e3)
    static let green = color(0x234e39)
    static let darkGreen = color(0x173726)
    static let soft = color(0xe8f2eb)
    static let background = color(0xf6f8f6)
    static let passed = color(0xe3f3e8)
    static let passedInk = color(0x215837)
    static let failed = color(0xfbeae7)
    static let failedInk = color(0x8b3129)
    static let blocked = color(0xeceeef)
    static let blockedInk = color(0x555b60)
    static let pending = color(0xfbf1d9)
    static let pendingInk = color(0x765514)

    private static func color(_ hex: UInt32) -> Color {
        Color(
            red: Double((hex >> 16) & 255) / 255,
            green: Double((hex >> 8) & 255) / 255,
            blue: Double(hex & 255) / 255
        )
    }
}

private enum LabCaseFilter: String, CaseIterable {
    case all, executed, approved, failed, blocked, pending
}

private struct LabExecutionMetric: Identifiable {
    let filter: LabCaseFilter
    let title: String
    let count: Int
    let percentage: Int?
    let background: Color
    let foreground: Color

    var id: String { filter.rawValue }
}

private struct EviPrimaryButton: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.body.weight(.semibold))
            .multilineTextAlignment(.center)
            .foregroundStyle(isEnabled ? Color.white : EviTheme.muted)
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .frame(maxWidth: .infinity, minHeight: 48)
            .background(
                isEnabled ? (configuration.isPressed ? EviTheme.darkGreen : EviTheme.green) : EviTheme.soft,
                in: RoundedRectangle(cornerRadius: 12)
            )
    }
}

@MainActor
private struct SignInView: View {
    @ObservedObject var model: CaptureModel
    @AppStorage("evitestServerAddress") private var address = ""
    @State private var email = ""
    @State private var password = ""
    @State private var rememberSession = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                VStack(alignment: .leading, spacing: 10) {
                    Image(systemName: "checkmark.shield")
                        .font(.title2.weight(.semibold))
                        .padding(12)
                        .background(.white.opacity(0.14), in: RoundedRectangle(cornerRadius: 12))
                        .accessibilityHidden(true)
                    Text("EviTest").font(.largeTitle.bold()).accessibilityAddTraits(.isHeader)
                    Text("Captura de evidencias QA").font(.subheadline)
                }
                .foregroundStyle(.white)
                .padding(22)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background {
                    RoundedRectangle(cornerRadius: 22)
                        .fill(LinearGradient(
                            colors: [EviTheme.green, EviTheme.darkGreen],
                            startPoint: .topLeading, endPoint: .bottomTrailing
                        ))
                }

                VStack(alignment: .leading, spacing: 16) {
                    field("Servidor", icon: "server.rack") {
                        TextField("https://evitest.ejemplo.cl", text: $address)
                            .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                            .accessibilityLabel("URL de EviTest")
                    }
                    field("Correo", icon: "envelope") {
                        TextField("nombre@ejemplo.cl", text: $email)
                            .keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                            .textContentType(.username)
                            .accessibilityLabel("Correo")
                    }
                    field("Contraseña", icon: "lock") {
                        SecureField("Ingresa tu contraseña", text: $password)
                            .textContentType(.password)
                            .accessibilityLabel("Contraseña")
                    }
                    Toggle("Mantener sesión iniciada", isOn: $rememberSession)
                        .tint(EviTheme.green)
                    Button {
                        Task {
                            await model.login(address: address, email: email, password: password, remember: rememberSession)
                            if model.account != nil { password = "" }
                        }
                    } label: {
                        Text(model.busy ? "Conectando…" : "Iniciar sesión")
                    }
                    .buttonStyle(EviPrimaryButton())
                    .disabled(model.busy || address.isEmpty || email.isEmpty || password.isEmpty)
                }
                .padding(18)
                .background(.white, in: RoundedRectangle(cornerRadius: 18))
                .overlay {
                    RoundedRectangle(cornerRadius: 18).strokeBorder(EviTheme.line)
                        .allowsHitTesting(false)
                }
            }
            .frame(maxWidth: 480)
            .padding(20)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(EviTheme.background.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
    }

    private func field<Content: View>(
        _ title: String, icon: String, @ViewBuilder content: () -> Content
    ) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.subheadline.weight(.semibold)).accessibilityHidden(true)
            HStack(spacing: 10) {
                Image(systemName: icon).foregroundStyle(EviTheme.green).accessibilityHidden(true)
                content()
            }
            .padding(12)
            .background(EviTheme.background, in: RoundedRectangle(cornerRadius: 10))
        }
        .foregroundStyle(EviTheme.ink)
    }
}

@MainActor
private struct CaptureView: View {
    @ObservedObject var model: CaptureModel
    @State private var selection: [PhotosPickerItem] = []
    @Binding var importing: Bool
    @State private var showCamera = false
    @State private var showCases: Bool
    @State private var confirmDiscard = false
    @State private var editingPhoto: PhotoSelection?
    @State private var capturedPhoto: PhotoSelection?

    private struct PhotoSelection: Identifiable {
        let id: Int
    }

    private var locked: Bool { model.draft.submitted || model.busy || importing }
    private let types = ["Boleta", "Comprobante de pago", "Nota de crédito", "Otro"]

    init(model: CaptureModel, importing: Binding<Bool>, chooseCase: Bool) {
        self.model = model
        _importing = importing
        _showCases = State(initialValue: chooseCase && !model.draft.submitted)
    }


    var body: some View {
        Form {
            if let receipt = model.receipt {
                Label(receipt, systemImage: "checkmark.circle.fill")
                    .foregroundStyle(EviTheme.darkGreen)
                    .listRowBackground(EviTheme.soft)
            }
            if model.draft.submitted {
                Label("Captura pendiente de envío", systemImage: "clock")
                    .foregroundStyle(EviTheme.darkGreen)
                    .listRowBackground(EviTheme.soft)
            }
            Section {
                Button { showCases = true } label: {
                    actionLabel(model.draft.metadata.matrixCaseId == nil ? "Elegir proyecto, laboratorio y caso" : "Cambiar caso",
                                icon: "list.bullet.rectangle")
                }
                .listRowBackground(EviTheme.soft)
                if model.draft.metadata.matrixCaseId != nil || model.draft.submitted {
                    LabeledContent("Proyecto", value: model.draft.metadata.project)
                    LabeledContent("Laboratorio", value: model.draft.metadata.cycle)
                    LabeledContent("Caso", value: model.draft.metadata.caseId)
                    if !model.draft.metadata.variant.isEmpty {
                        LabeledContent("Variante", value: model.draft.metadata.variant)
                    }
                }
                TextField("Número de ejecución", text: $model.draft.metadata.execution)
            } header: {
                sectionHeading("Caso y ejecución", icon: "checklist")
            }
            .disabled(locked)
            Section {
                TextField("Nombre", text: $model.draft.metadata.name)
                Picker("Documento", selection: $model.draft.metadata.type) {
                    ForEach(types, id: \.self) { Text($0) }
                }
            } header: {
                sectionHeading("Evidencia", icon: "doc.text")
            }
            .disabled(locked)
            Section {
                if UIImagePickerController.isSourceTypeAvailable(.camera) {
                    Button { Task { await openCamera() } } label: { actionLabel("Tomar foto", icon: "camera") }
                        .disabled(locked || model.draft.images.count >= 5)
                }
                if model.draft.images.count < 5 {
                    PhotosPicker(selection: $selection, maxSelectionCount: 5 - model.draft.images.count, matching: .images) {
                        actionLabel("Elegir fotos", icon: "photo.on.rectangle")
                    }
                    .disabled(locked)
                }
                ForEach(Array(model.draft.images.enumerated()), id: \.offset) { entry in
                    HStack {
                        Button {
                            editingPhoto = PhotoSelection(id: entry.offset)
                        } label: {
                            HStack {
                                if let image = UIImage(data: model.draft.adjustments?[entry.offset]?.image ?? entry.element) {
                                    Image(uiImage: image).resizable().scaledToFill().frame(width: 58, height: 48)
                                        .clipShape(RoundedRectangle(cornerRadius: 8))
                                        .accessibilityHidden(true)
                                }
                                VStack(alignment: .leading) {
                                    Text("Foto \(entry.offset + 1)")
                                    Text(model.draft.adjustments?[entry.offset]?.filter.rawValue ?? "Ajustar foto")
                                        .font(.caption)
                                        .foregroundStyle(EviTheme.muted)
                                }
                            }
                        }
                        .buttonStyle(.borderless)
                        .disabled(locked)
                        Spacer()
                        Button(role: .destructive) { model.remove(entry.offset) } label: {
                            Image(systemName: "trash")
                        }
                        .buttonStyle(.borderless)
                        .accessibilityLabel("Quitar foto \(entry.offset + 1)")
                        .disabled(locked)
                    }
                }
            } header: {
                sectionHeading("Fotos · \(model.draft.images.count) de 5", icon: "photo.on.rectangle")
            } footer: {
                Text("Las fotos quedan en este iPhone hasta que EviTest confirme el envío.")
            }
            if !model.draft.images.isEmpty || !model.draft.metadata.name.isEmpty {
                Button("Descartar borrador", role: .destructive) { confirmDiscard = true }
                    .disabled(model.busy || importing)
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .scrollContentBackground(.hidden)
        .background(EviTheme.background)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            Button {
                Task { await model.send() }
            } label: {
                Label(
                    model.busy ? "Enviando…" : model.draft.submitted ? "Reintentar envío" : "Enviar para revisión",
                    systemImage: model.draft.submitted ? "arrow.clockwise" : "paperplane"
                )
            }
            .buttonStyle(EviPrimaryButton())
            .disabled(model.busy || importing || !model.draft.canSend)
            .padding(.horizontal, 20)
            .padding(.vertical, 10)
            .background(.white)
            .overlay(alignment: .top) { Rectangle().fill(EviTheme.line).frame(height: 1) }
        }
        .navigationTitle("Capturar evidencia")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button("Salir") { Task { await model.logout() } }.disabled(model.busy || importing)
            }
        }
        .onChange(of: model.draft.metadata) { _, _ in model.persist() }
        .onChange(of: selection) { _, items in
            guard !items.isEmpty else { return }
            importing = true
            Task {
                defer { selection = []; importing = false }
                for item in items {
                    guard let data = try? await item.loadTransferable(type: Data.self),
                          let image = UIImage(data: data), let jpeg = captureJPEG(image) else {
                        model.message = "No se pudo preparar una de las fotos seleccionadas."
                        continue
                    }
                    model.add(jpeg)
                }
            }
        }
        .fullScreenCover(isPresented: $showCamera, onDismiss: {
            editingPhoto = capturedPhoto
            capturedPhoto = nil
        }) {
            CameraCapture { image in
                if let image, let jpeg = captureJPEG(image) {
                    let index = model.draft.images.count
                    model.add(jpeg)
                    if model.draft.images.indices.contains(index) { capturedPhoto = PhotoSelection(id: index) }
                } else if image != nil {
                    model.message = "No se pudo preparar la foto."
                }
                showCamera = false
            }
            .ignoresSafeArea()
        }
        .sheet(item: $editingPhoto) { photo in
            if let api = model.api, model.draft.images.indices.contains(photo.id) {
                let templateId = model.draft.ocrTemplates?[photo.id] ?? model.defaultOCRTemplateId ?? model.draft.lastOCRTemplateId
                CapturePhotoEditor(api: api, source: model.draft.images[photo.id], stored: model.draft.adjustments?[photo.id],
                                  document: model.draft.documents?[photo.id] ?? [:], savedTemplateId: templateId,
                                  defaultTemplateId: Binding(get: { model.defaultOCRTemplateId },
                                                             set: { model.setDefaultOCRTemplate($0) })) { adjustment, document, templateId in
                    model.adjustPhoto(photo.id, to: adjustment, document: document, templateId: templateId)
                }
            }
        }
        .sheet(isPresented: $showCases) {
            if let api = model.api {
                MatrixPicker(api: api, canCreate: ["admin", "editor"].contains(model.account?.role ?? "")) { lab, item in
                    model.choose(item, in: lab)
                    showCases = false
                }
            }
        }
        .confirmationDialog("¿Descartar el borrador de este iPhone?", isPresented: $confirmDiscard, titleVisibility: .visible) {
            Button("Descartar", role: .destructive) { model.discard() }
        }
    }

    private func sectionHeading(_ title: String, icon: String) -> some View {
        Label(title, systemImage: icon)
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(EviTheme.darkGreen)
            .textCase(nil)
            .accessibilityAddTraits(.isHeader)
    }

    nonisolated private func actionLabel(_ title: String, icon: String) -> some View {
        Label(title, systemImage: icon)
            .font(.body.weight(.medium))
    }

    private func openCamera() async {
        let allowed: Bool
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: allowed = true
        case .notDetermined: allowed = await AVCaptureDevice.requestAccess(for: .video)
        default: allowed = false
        }
        if allowed { showCamera = true }
        else { model.message = "Permite el acceso a la cámara de EviTest en Ajustes o elige fotos de la galería." }
    }
}

private struct MatrixPicker: View {
    let api: CaptureAPI
    let canCreate: Bool
    let select: (CaptureLab, CaptureCase) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var labs: [CaptureLab] = []
    @State private var error: String?
    @State private var loading = true

    private struct Project: Identifiable {
        let id: String
        let name: String
        let labs: [CaptureLab]
    }

    private var projects: [Project] {
        Dictionary(grouping: labs) { $0.projectId ?? $0.project }
            .compactMap { id, labs in labs.first.map { Project(id: id, name: $0.project, labs: labs) } }
            .sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
    }

    var body: some View {
        NavigationStack {
            List {
                if loading { ProgressView() }
                if let error { Text(error) }
                if !loading && labs.isEmpty && error == nil { Text("No hay laboratorios registrados.") }
                ForEach(projects) { project in
                    NavigationLink {
                        List(project.labs) { lab in
                            NavigationLink(lab.cycle) {
                                MatrixCases(api: api, lab: lab, canCreate: canCreate) { select(lab, $0) }
                            }
                        }
                        .navigationTitle("Laboratorios")
                        .toolbar { Button("Cerrar") { dismiss() } }
                    } label: {
                        Text(project.name)
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(EviTheme.background)
            .navigationTitle("Proyectos")
            .toolbar { Button("Cerrar") { dismiss() } }
            .task {
                do { labs = try await api.labs() }
                catch { self.error = error.localizedDescription }
                loading = false
            }
        }
    }
}

private struct MatrixCases: View {
    let api: CaptureAPI
    let lab: CaptureLab
    let canCreate: Bool
    let select: (CaptureCase) -> Void
    @State private var cases: [CaptureCase] = []
    @State private var error: String?
    @State private var loading = true

    var body: some View {
        List {
            if canCreate {
                NavigationLink {
                    NewMatrixCase(api: api, lab: lab, select: select)
                } label: {
                    Label("Crear caso en este laboratorio", systemImage: "plus")
                }
            }
            if loading { ProgressView() }
            if let error { Text(error) }
            if !loading && cases.isEmpty && error == nil { Text("El laboratorio no tiene casos.") }
            ForEach(cases) { item in
                Button { select(item) } label: {
                    VStack(alignment: .leading) {
                        Text(item.name)
                        Text([item.caseId, item.variant].filter { !$0.isEmpty }.joined(separator: " · "))
                            .font(.subheadline).foregroundStyle(.secondary)
                    }
                }
            }
        }
        .scrollContentBackground(.hidden)
        .background(EviTheme.background)
        .navigationTitle(lab.cycle)
        .task {
            do { cases = try await api.cases(in: lab) }
            catch { self.error = error.localizedDescription }
            loading = false
        }
    }
}

private struct NewMatrixCase: View {
    let api: CaptureAPI
    let lab: CaptureLab
    let select: (CaptureCase) -> Void
    @State private var caseId = ""
    @State private var variant = ""
    @State private var name = ""
    @State private var steps = ""
    @State private var expected = ""
    @State private var jiraTicketUrl = ""
    @State private var saving = false
    @State private var error: String?

    var body: some View {
        Form {
            Section {
                LabeledContent("Proyecto", value: lab.project)
                LabeledContent("Laboratorio", value: lab.cycle)
            }
            Section {
                TextField("ID del caso", text: $caseId).textInputAutocapitalization(.characters).autocorrectionDisabled()
                TextField("Variante (opcional)", text: $variant)
                TextField("Nombre del caso", text: $name)
                TextField("Pasos (opcional)", text: $steps, axis: .vertical)
                TextField("Resultado esperado (opcional)", text: $expected, axis: .vertical)
                TextField("URL de Jira (opcional)", text: $jiraTicketUrl).keyboardType(.URL)
                    .textInputAutocapitalization(.never).autocorrectionDisabled()
            }
            .disabled(saving)
            if let error { Text(error).foregroundStyle(.red) }
            Button(saving ? "Guardando…" : "Crear caso y usarlo") { Task { await create() } }
                .disabled(saving || clean(caseId).isEmpty || clean(name).isEmpty)
        }
        .navigationTitle("Nuevo caso")
        .navigationBarBackButtonHidden(saving)
    }

    private func clean(_ value: String) -> String { value.trimmingCharacters(in: .whitespacesAndNewlines) }

    private func create() async {
        guard !saving else { return }
        saving = true
        error = nil
        defer { saving = false }
        do {
            let created = try await api.createCase(in: lab, caseId: clean(caseId), variant: clean(variant),
                name: clean(name), steps: clean(steps), expected: clean(expected), jiraTicketUrl: clean(jiraTicketUrl))
            select(created)
        } catch {
            self.error = error.localizedDescription
        }
    }
}

private func captureJPEG(_ image: UIImage) -> Data? {
    let longest = max(image.size.width, image.size.height)
    guard longest > 0 else { return nil }
    let scale = min(1, 1_800 / longest)
    let size = CGSize(width: max(1, image.size.width * scale), height: max(1, image.size.height * scale))
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true
    let renderer = UIGraphicsImageRenderer(size: size, format: format)
    return renderer.jpegData(withCompressionQuality: 0.82) { context in
        context.cgContext.setFillColor(UIColor.white.cgColor)
        context.cgContext.fill(CGRect(origin: .zero, size: size))
        image.draw(in: CGRect(origin: .zero, size: size))
    }
}

private struct CameraCapture: UIViewControllerRepresentable {
    let finished: (UIImage?) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(finished: finished) }

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ picker: UIImagePickerController, context: Context) {}

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let finished: (UIImage?) -> Void
        init(finished: @escaping (UIImage?) -> Void) { self.finished = finished }

        func imagePickerController(_ picker: UIImagePickerController,
                                   didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            finished(info[.originalImage] as? UIImage)
        }

        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { finished(nil) }
    }
}

@MainActor
private struct SignedInView: View {
    @ObservedObject var model: CaptureModel
    let api: CaptureAPI
    @State private var tab = Tab.capture
    @State private var importing = false

    @State private var capturePath: [CaptureDestination] = []

    private enum Tab { case capture, functional, profile, proto }

    var body: some View {
        TabView(selection: $tab) {
            NavigationStack(path: $capturePath) {
                EvidenceHomeView(api: api, model: model, importing: importing)
                    .navigationDestination(for: CaptureDestination.self) { destination in
                        CaptureView(model: model, importing: $importing, chooseCase: destination == .matrix)
                    }
            }
            .tabItem { Label("Evidencias", systemImage: "doc.text.image") }
            .tag(Tab.capture)
            NavigationStack {
                FunctionalLabsView(api: api, model: model, importing: importing) { lab, item in
                    model.choose(item, in: lab)
                    capturePath = [.editor]
                    tab = .capture
                }
            }
            .tabItem { Label("Funcionales", systemImage: "checklist") }
            .tag(Tab.functional)
            NavigationStack {
                if let account = model.account {
                    AccountProfileView(account: account, server: api.baseURL, busy: model.busy || importing) {
                        await model.logout()
                    }
                }
            }
            .tabItem { Label("Perfil", systemImage: "person.crop.circle") }
            .tag(Tab.profile)
            if model.account?.role == "admin" {
                NavigationStack { ProtoView(api: api) }
                    .tabItem { Label("Proto", systemImage: "waveform.path") }
                    .tag(Tab.proto)
            }
        }
    }
}

@MainActor
private struct AccountProfileView: View {
    let account: CaptureAccount
    let server: URL
    let busy: Bool
    let logout: () async -> Void

    private var roleLabel: String {
        switch account.role {
        case "admin": "Administrador"
        case "editor": "Editor QA"
        case "viewer": "Lector"
        default: account.role
        }
    }

    var body: some View {
        Form {
            Section("Cuenta") {
                Label(account.email, systemImage: "person.crop.circle")
                LabeledContent("Rol", value: roleLabel)
            }
            Section("Aplicación") {
                LabeledContent("Servidor", value: server.absoluteString)
                if let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String {
                    LabeledContent("Versión", value: version)
                }
                if let build = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String {
                    LabeledContent("Compilación", value: build)
                }
            }
            Section("Novedades") {
                NavigationLink {
                    ReleaseHistoryView()
                } label: {
                    Label("Historial de cambios", systemImage: "clock.arrow.circlepath")
                }
            }
            Section {
                Button("Cerrar sesión", role: .destructive) {
                    Task { await logout() }
                }
                .disabled(busy)
            }
        }
        .navigationTitle("Perfil")
        .scrollContentBackground(.hidden)
        .background(EviTheme.background)
    }
}

private struct ReleaseHistoryView: View {
    private struct Release: Identifiable {
        let version: String
        let changes: [String]
        let date: String?
        let commit: String?

        var id: String { version }
    }

    private let releases = [
        Release(version: "0.4.1", changes: [
            "Perfil incorpora un historial de funcionalidades por versión.",
            "Funcionales muestra el resumen de ejecución del laboratorio y permite filtrar los casos por estado.",
            "Se incorpora soporte para notificar cambios de estado por push cuando APNs está habilitado en la firma y el servidor."
        ], date: "20-12-2026", commit: "72e9ef0f8bef56241c383f761fd739e79ff53d3c"),
        Release(version: "0.4.0", changes: [
            "La pestaña Evidencias muestra los datos del documento, la ejecución y la revisión.",
            "El detalle permite alternar entre la imagen ajustada y la original.",
            "Proto agrega un nivel de burbuja con inclinación en grados."
        ], date: "03-12-2026", commit: "062e7821ef05e07193ed9c066d7861568c1deff7"),
        Release(version: "0.3.0", changes: [
            "La bandeja de evidencias agrega búsqueda, filtro de revisión y acceso al borrador.",
            "Proto permite a los administradores consultar sensores y el estado de seguridad de la app."
        ], date: nil, commit: nil),
        Release(version: "0.2.0", changes: [
            "Funcionales permite consultar laboratorios, casos y evidencias, y abrir una captura asociada al caso.",
            "Perfil muestra la cuenta, el servidor y la versión instalada.",
            "El inicio de sesión ofrece la opción de mantener la sesión abierta."
        ], date: nil, commit: nil)
    ]

    var body: some View {
        List(releases) { release in
            Section {
                ForEach(release.changes, id: \.self) { change in
                    Text(change)
                }
                if let date = release.date {
                    LabeledContent("Fecha", value: date)
                }
                if let commit = release.commit,
                   let url = URL(string: "https://github.com/franciscomoli/evitest/commit/" + commit) {
                    Link(destination: url) {
                        Label("Commit " + commit, systemImage: "arrow.up.right.square")
                            .font(.caption.monospaced())
                            .textSelection(.enabled)
                    }
                }
            } header: {
                Text("Versión \(release.version)")
            }
        }
        .navigationTitle("Historial de cambios")
        .scrollContentBackground(.hidden)
        .background(EviTheme.background)
    }
}

@MainActor
private struct FunctionalLabsView: View {
    let api: CaptureAPI
    @ObservedObject var model: CaptureModel
    let importing: Bool
    let capture: (CaptureLab, CaptureCase) -> Void
    @State private var labs: [CaptureLab] = []
    @State private var loading = true
    @State private var error: String?
    @State private var search = ""

    private var filteredLabs: [CaptureLab] {
        guard !search.isEmpty else { return labs }
        return labs.filter {
            $0.project.localizedStandardContains(search) || $0.cycle.localizedStandardContains(search)
        }
    }

    var body: some View {
        List {
            ForEach(filteredLabs) { lab in
                NavigationLink {
                    FunctionalLabView(api: api, lab: lab, model: model, importing: importing, capture: capture)
                } label: {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(lab.cycle).font(.headline)
                        Text(lab.project).foregroundStyle(EviTheme.muted)
                        if let count = lab.caseCount {
                            Text("Casos: \(count)").font(.caption).foregroundStyle(EviTheme.green)
                        }
                    }
                    .padding(.vertical, 4)
                }
            }
            if filteredLabs.isEmpty || error != nil {
                FunctionalLoadStatus(loading: loading, error: error,
                                     emptyMessage: search.isEmpty ? "No hay laboratorios registrados." : "No se encontraron laboratorios.",
                                     retry: load)
            }
        }
        .navigationTitle("Funcionales")
        .searchable(text: $search, prompt: "Buscar proyecto o laboratorio")
        .scrollContentBackground(.hidden)
        .background(EviTheme.background)
        .task { await load() }
        .refreshable { await load() }
    }

    private func load() async {
        defer { loading = false }
        error = nil
        do { labs = try await api.labs() }
        catch where !Task.isCancelled { self.error = error.localizedDescription }
        catch {}
    }
}

@MainActor
private struct FunctionalLabView: View {
    let api: CaptureAPI
    let lab: CaptureLab
    @ObservedObject var model: CaptureModel
    let importing: Bool
    let capture: (CaptureLab, CaptureCase) -> Void
    @State private var detail: FunctionalLabDetail?
    @State private var error: String?
    @State private var loading = true
    @State private var search = ""
    @State private var selectedFilter: LabCaseFilter = .all

    private var allCases: [CaptureCase] { detail?.cases ?? [] }

    private var metrics: [LabExecutionMetric] {
        let total = allCases.count
        let executed = allCases.filter { ($0.evidenceCount ?? 0) > 0 }.count
        let approved = allCases.filter { $0.outcome == "Aprobado" }.count
        let failed = allCases.filter { $0.outcome == "Fallido" }.count
        let blocked = allCases.filter { $0.outcome == "Bloqueado" }.count
        let pending = allCases.filter { $0.outcome != "Aprobado" && $0.outcome != "Fallido" && $0.outcome != "Bloqueado" }.count
        func percent(_ count: Int) -> Int? {
            total == 0 ? 0 : Int((Double(count) * 100 / Double(total)).rounded())
        }
        return [
            LabExecutionMetric(filter: .all, title: "Casos totales", count: total, percentage: nil,
                               background: EviTheme.passed, foreground: EviTheme.passedInk),
            LabExecutionMetric(filter: .executed, title: "Casos ejecutados", count: executed, percentage: percent(executed),
                               background: EviTheme.passed, foreground: EviTheme.passedInk),
            LabExecutionMetric(filter: .approved, title: "Pasados", count: approved, percentage: percent(approved),
                               background: EviTheme.passed, foreground: EviTheme.passedInk),
            LabExecutionMetric(filter: .failed, title: "Fallidos", count: failed, percentage: percent(failed),
                               background: EviTheme.failed, foreground: EviTheme.failedInk),
            LabExecutionMetric(filter: .blocked, title: "Bloqueados", count: blocked, percentage: percent(blocked),
                               background: EviTheme.blocked, foreground: EviTheme.blockedInk),
            LabExecutionMetric(filter: .pending, title: "Pendientes", count: pending, percentage: percent(pending),
                               background: EviTheme.pending, foreground: EviTheme.pendingInk)
        ]
    }

    private var filteredCases: [CaptureCase] {
        allCases.filter { item in
            let matchesFilter: Bool
            switch selectedFilter {
            case .all: matchesFilter = true
            case .executed: matchesFilter = (item.evidenceCount ?? 0) > 0
            case .approved: matchesFilter = item.outcome == "Aprobado"
            case .failed: matchesFilter = item.outcome == "Fallido"
            case .blocked: matchesFilter = item.outcome == "Bloqueado"
            case .pending: matchesFilter = item.outcome != "Aprobado" && item.outcome != "Fallido" && item.outcome != "Bloqueado"
            }
            guard matchesFilter else { return false }
            guard !search.isEmpty else { return true }
            return [item.caseId, item.variant, item.name].contains { $0.localizedStandardContains(search) }
        }
    }

    var body: some View {
        List {
            Section("Proyecto") {
                Text(lab.project).font(.headline)
                if let url = functionalLink(detail?.jiraProjectUrl ?? lab.jiraProjectUrl) {
                    Link(destination: url) { Label("Proyecto en Jira", systemImage: "arrow.up.right.square") }
                }
                if let url = functionalLink(detail?.allureUrl ?? lab.allureUrl) {
                    Link(destination: url) { Label("Reporte Allure", systemImage: "chart.bar") }
                }
            }
            Section("Resumen de ejecución de la matriz") {
                ScrollView(.horizontal) {
                    HStack(spacing: 8) {
                        ForEach(metrics) { metric in
                            Button {
                                selectedFilter = selectedFilter == metric.filter ? .all : metric.filter
                            } label: {
                                VStack(alignment: .leading, spacing: 5) {
                                    Text(metric.title)
                                        .font(.caption.weight(.semibold))
                                        .lineLimit(1)
                                    HStack(alignment: .firstTextBaseline, spacing: 4) {
                                        Text(metric.count.formatted())
                                            .font(.title3.bold())
                                        if let percentage = metric.percentage {
                                            Text("\(percentage)%")
                                                .font(.caption2.weight(.semibold))
                                        }
                                    }
                                }
                                .foregroundStyle(metric.foreground)
                                .padding(.horizontal, 10)
                                .padding(.vertical, 9)
                                .frame(minWidth: 108, alignment: .leading)
                                .background(metric.background, in: RoundedRectangle(cornerRadius: 10))
                                .overlay {
                                    RoundedRectangle(cornerRadius: 10)
                                        .stroke(selectedFilter == metric.filter ? EviTheme.green : .clear, lineWidth: 1.5)
                                }
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("\(metric.title), \(metric.count)\(metric.percentage.map { ", \($0)%" } ?? "")")
                            .accessibilityAddTraits(selectedFilter == metric.filter ? .isSelected : [])
                        }
                    }
                    .padding(.vertical, 2)
                }
                .scrollIndicators(.hidden)
            }
            Section("Matriz de prueba") {
                ForEach(filteredCases) { item in
                    NavigationLink {
                        FunctionalCaseView(api: api, lab: lab, item: item, model: model, importing: importing, capture: capture)
                    } label: {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(item.name).font(.headline)
                            Text([item.caseId, item.variant].filter { !$0.isEmpty }.joined(separator: " · "))
                                .font(.subheadline).foregroundStyle(EviTheme.muted)
                        }
                        .padding(.vertical, 4)
                    }
                }
                if filteredCases.isEmpty || error != nil {
                    FunctionalLoadStatus(loading: loading, error: error,
                                         emptyMessage: emptyCaseMessage,
                                         retry: load)
                }
            }
        }
        .navigationTitle(lab.cycle)
        .searchable(text: $search, prompt: "Buscar caso o variante")
        .scrollContentBackground(.hidden)
        .background(EviTheme.background)
        .task { await load() }
        .refreshable { await load() }
    }

    private var emptyCaseMessage: String {
        if !search.isEmpty { return "No se encontraron casos." }
        if selectedFilter != .all { return "No hay casos para este estado." }
        return "El laboratorio no tiene casos."
    }

    private func load() async {
        defer { loading = false }
        error = nil
        do { detail = try await api.labDetail(lab.id) }
        catch where !Task.isCancelled { self.error = error.localizedDescription }
        catch {}
    }
}

@MainActor
private struct FunctionalCaseView: View {
    let api: CaptureAPI
    let lab: CaptureLab
    let item: CaptureCase
    @ObservedObject var model: CaptureModel
    let importing: Bool
    let capture: (CaptureLab, CaptureCase) -> Void

    private var draftConflicts: Bool {
        let metadata = model.draft.metadata
        let hasDraft = metadata != CaptureMetadata() || !model.draft.images.isEmpty
        return hasDraft && (metadata.project != lab.project || metadata.cycle != lab.cycle
                            || metadata.caseId != item.caseId || metadata.variant != item.variant)
    }

    var body: some View {
        List {
            Section {
                Text(item.name).font(.title2.bold()).accessibilityAddTraits(.isHeader)
                if !item.variant.isEmpty { LabeledContent("Variante", value: item.variant) }
                if let url = functionalLink(item.jiraTicketUrl) {
                    Link(destination: url) { Label("Ticket en Jira", systemImage: "arrow.up.right.square") }
                }
            }
            Section("Pasos") { Text(item.steps.flatMap { $0.isEmpty ? nil : $0 } ?? "Sin pasos registrados.") }
            Section("Resultado esperado") {
                Text(item.expected.flatMap { $0.isEmpty ? nil : $0 } ?? "Sin resultado esperado registrado.")
            }
            Section("Evidencias") {
                NavigationLink {
                    FunctionalEvidenceList(api: api, lab: lab, item: item)
                } label: {
                    Label("Ver evidencias", systemImage: "photo.on.rectangle")
                }
                Button { capture(lab, item) } label: {
                    Label("Capturar evidencia", systemImage: "camera")
                }
                .disabled(model.busy || importing || model.draft.submitted || draftConflicts)
                if model.draft.submitted || draftConflicts {
                    Text("Resuelve el borrador abierto en Evidencias antes de iniciar otro.").font(.footnote)
                        .foregroundStyle(EviTheme.muted)
                }
            }
        }
        .navigationTitle(item.caseId)
        .navigationBarTitleDisplayMode(.inline)
        .scrollContentBackground(.hidden)
        .background(EviTheme.background)
    }
}

@MainActor
private struct FunctionalEvidenceList: View {
    let api: CaptureAPI
    let lab: CaptureLab
    let item: CaptureCase
    @State private var items: [FunctionalEvidence] = []
    @State private var page = 0
    @State private var hasMore = false
    @State private var loading = false
    @State private var error: String?

    var body: some View {
        List {
            ForEach(items) { evidence in
                NavigationLink {
                    EvidenceDetailView(api: api, evidence: evidence)
                } label: {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(evidence.name).font(.headline)
                        if let execution = evidence.execution, !execution.isEmpty {
                            Text("Ejecución \(execution)").font(.subheadline).foregroundStyle(EviTheme.muted)
                        }
                        Text([evidence.result, evidence.status].compactMap { $0 }.filter { !$0.isEmpty }
                            .joined(separator: " · "))
                            .font(.caption).foregroundStyle(EviTheme.green)
                    }
                }
            }
            if loading || error != nil || items.isEmpty {
                FunctionalLoadStatus(loading: loading || (page == 0 && error == nil), error: error,
                                     emptyMessage: "Este caso aún no tiene evidencias.") { await load(page + 1) }
            } else if hasMore {
                Button("Cargar más") { Task { await load(page + 1) } }
            }
        }
        .navigationTitle("Evidencias")
        .scrollContentBackground(.hidden)
        .background(EviTheme.background)
        .task { if page == 0 { await load(1) } }
        .refreshable { await load(1) }
    }

    private func load(_ next: Int) async {
        guard !loading else { return }
        loading = true
        error = nil
        defer { loading = false }
        do {
            let response = try await api.evidence(in: lab, for: item, page: next)
            if next == 1 {
                items = response.items
            } else {
                let loadedIDs = Set(items.map(\.id))
                items += response.items.filter { !loadedIDs.contains($0.id) }
            }
            page = next
            hasMore = !response.items.isEmpty && next * 24 < response.total
        } catch where !Task.isCancelled {
            self.error = error.localizedDescription
        } catch {}
    }
}

@MainActor
private struct EvidenceDetailView: View {
    let api: CaptureAPI
    let evidence: FunctionalEvidence
    @State private var detail: FunctionalEvidence?
    @State private var error: String?
    @State private var imageVersion = EvidenceImageVersion.adjusted

    var body: some View {
        List {
            if let detail {
                Section("Imagen") {
                    Picker("Versión de imagen", selection: $imageVersion) {
                        ForEach(EvidenceImageVersion.allCases) { version in
                            Text(version.label).tag(version)
                        }
                    }
                    .pickerStyle(.segmented)
                    EvidenceImageView(api: api, id: detail.id, version: imageVersion,
                                      masks: imageVersion == .adjusted ? detail.masks ?? [] : [])
                        .id(imageVersion)
                }
                Section("Datos del documento") {
                    field("Nombre", detail.name)
                    field("Tipo", detail.type)
                    field("Folio", detail.folio)
                    field("Fecha", detail.date)
                    field("Hora", detail.time)
                    field("Total", detail.total)
                    field("Tienda", detail.store)
                    field("Terminal", detail.terminal)
                    field("Medio de pago", detail.payment)
                    field("Folio de venta original", detail.originalFolio)
                }
                Section("Ejecución de prueba") {
                    field("Proyecto", detail.project)
                    field("Ciclo", detail.cycle)
                    field("ID de caso", detail.caseId)
                    field("Variante", detail.variant)
                    field("Número de ejecución", detail.execution)
                    field("Resultado", detail.result)
                    field("Revisión", detail.status)
                    field("Ambiente", detail.environment)
                    field("Usuario de prueba", detail.testUser)
                }
                Section("Observaciones") {
                    Text(display(detail.observations)).textSelection(.enabled)
                }
            } else {
                FunctionalLoadStatus(loading: error == nil, error: error, emptyMessage: "", retry: load)
            }
        }
        .scrollContentBackground(.hidden)
        .background(EviTheme.background)
        .navigationTitle("Detalle de evidencia")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
        .refreshable { await load() }
    }

    private func field(_ label: String, _ value: String?) -> some View {
        LabeledContent(label) {
            Text(display(value)).textSelection(.enabled)
        }
    }

    private func display(_ value: String?) -> String {
        guard let value, !value.isEmpty else { return "—" }
        return value
    }

    private func load() async {
        error = nil
        do { detail = try await api.evidenceDetail(evidence.id) }
        catch where !Task.isCancelled { self.error = error.localizedDescription }
        catch {}
    }
}

@MainActor
private struct EvidenceImageView: View {
    let api: CaptureAPI
    let id: String
    let version: EvidenceImageVersion
    let masks: [EvidenceMask]
    @State private var image: UIImage?
    @State private var error: String?

    var body: some View {
        Group {
            if let image {
                Image(uiImage: image).resizable().scaledToFit()
                    .overlay {
                        GeometryReader { geometry in
                            ForEach(masks.indices, id: \.self) { index in
                                let mask = masks[index]
                                Rectangle().fill(.black)
                                    .frame(width: geometry.size.width * mask.w, height: geometry.size.height * mask.h)
                                    .position(x: geometry.size.width * (mask.x + mask.w / 2),
                                              y: geometry.size.height * (mask.y + mask.h / 2))
                            }
                        }
                    }
                    .clipped()
                    .accessibilityLabel("Imagen de evidencia, versión " + version.label.lowercased())
            } else {
                FunctionalLoadStatus(loading: error == nil, error: error, emptyMessage: "", retry: load)
            }
        }
        .task { await load() }
    }

    private func load() async {
        error = nil
        do {
            image = UIImage(data: try await api.evidenceImage(id, version: version))
            if image == nil { error = "No se pudo mostrar la imagen." }
        } catch where !Task.isCancelled {
            self.error = error.localizedDescription
        } catch {}
    }
}

@MainActor
private struct FunctionalLoadStatus: View {
    let loading: Bool
    let error: String?
    let emptyMessage: String
    let retry: () async -> Void

    var body: some View {
        if loading {
            ProgressView("Cargando…")
        } else if let error {
            VStack(alignment: .leading, spacing: 8) {
                Text(error).foregroundStyle(EviTheme.muted)
                Button("Reintentar") { Task { await retry() } }
            }
        } else {
            Text(emptyMessage).foregroundStyle(EviTheme.muted)
        }
    }
}

private func functionalLink(_ value: String?) -> URL? {
    guard let value, !value.isEmpty, let url = URL(string: value),
          url.scheme?.lowercased() == "https", url.host() != nil,
          url.user() == nil, url.password() == nil else { return nil }
    return url
}

private enum CaptureDestination: Hashable { case editor, matrix }

@MainActor
private struct EvidenceHomeView: View {
    let api: CaptureAPI
    @ObservedObject var model: CaptureModel
    let importing: Bool
    @State private var search = ""
    @State private var status = ""
    @State private var page = 1
    @State private var response: FunctionalEvidencePage?
    @State private var error: String?
    @State private var loading = true

    private var hasDraft: Bool {
        model.draft.metadata != CaptureMetadata() || !model.draft.images.isEmpty
    }

    private struct Request: Equatable {
        let search: String
        let status: String
        let page: Int
    }

    private var request: Request { Request(search: search, status: status, page: page) }

    var body: some View {
        List {
            Section {
                VStack(alignment: .leading, spacing: 12) {
                    Label("Registrar evidencia", systemImage: "camera.fill")
                        .font(.title3.bold())
                        .foregroundStyle(EviTheme.darkGreen)
                        .accessibilityAddTraits(.isHeader)
                    Text("Adjunta fotos a una ejecución de prueba.")
                        .foregroundStyle(EviTheme.muted)
                    if model.draft.submitted {
                        Label("Captura pendiente de envío", systemImage: "clock")
                            .font(.subheadline)
                    }
                    NavigationLink(value: CaptureDestination.editor) {
                        Label(hasDraft ? "Continuar borrador" : "Nueva evidencia",
                              systemImage: hasDraft ? "square.and.pencil" : "plus.circle")
                    }
                    .disabled(model.busy || importing)
                    if !model.draft.submitted {
                        NavigationLink(value: CaptureDestination.matrix) {
                            Label("Elegir caso de la matriz", systemImage: "checklist")
                        }
                        .disabled(model.busy || importing)
                    }
                }
                .padding(.vertical, 8)
                .listRowBackground(EviTheme.soft)
                .buttonStyle(.borderless)
            }
            if let receipt = model.receipt {
                Label(receipt, systemImage: "checkmark.circle.fill").foregroundStyle(EviTheme.green)
            }
            Section("Filtros") {
                Picker("Revisión", selection: $status) {
                    Text("Todas").tag("")
                    Text("Pendiente").tag("Pendiente")
                    Text("Confirmada").tag("Confirmada")
                }
            }
            Section {
                if loading || error != nil || response?.items.isEmpty != false {
                    FunctionalLoadStatus(loading: loading, error: error, emptyMessage: "No se encontraron evidencias.") {
                        await load(request)
                    }
                } else if let response {
                    ForEach(response.items) { evidence in
                        NavigationLink {
                            EvidenceDetailView(api: api, evidence: evidence)
                        } label: {
                            evidenceRow(evidence)
                        }
                    }
                    if page > 1 || page * 24 < response.total {
                        HStack {
                            Button("Anterior") { page -= 1 }.disabled(page == 1)
                            Spacer()
                            Text("Página \(page)").foregroundStyle(EviTheme.muted)
                            Spacer()
                            Button("Siguiente") { page += 1 }.disabled(page * 24 >= response.total)
                        }
                        .buttonStyle(.borderless)
                    }
                }
            } header: {
                if let response, !loading, error == nil {
                    Text("Bandeja de evidencias · \(response.total)")
                } else {
                    Text("Bandeja de evidencias")
                }
            }
        }
        .navigationTitle("Evidencias")
        .searchable(text: $search, prompt: "Folio, nombre, caso o variante")
        .onChange(of: search) { _, _ in page = 1 }
        .onChange(of: status) { _, _ in page = 1 }
        .onChange(of: model.receipt) { _, receipt in
            if receipt != nil { Task { await load(request) } }
        }
        .task(id: request) { [request] in
            if !request.search.isEmpty {
                try? await Task.sleep(for: .milliseconds(250))
            }
            if !Task.isCancelled { await load(request) }
        }
        .refreshable { await load(request) }
        .scrollContentBackground(.hidden)
        .background(EviTheme.background)
    }

    private func evidenceRow(_ evidence: FunctionalEvidence) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(evidence.name).font(.headline)
            let details = [evidence.type, evidence.folio, evidence.caseId, evidence.variant, evidence.date]
                .compactMap { $0 }.filter { !$0.isEmpty }
            if !details.isEmpty {
                Text(details.joined(separator: " · ")).font(.subheadline).foregroundStyle(EviTheme.muted)
            }
            let states = [evidence.result, evidence.status].compactMap { $0 }.filter { !$0.isEmpty }
            if !states.isEmpty {
                Text(states.joined(separator: " · ")).font(.caption.weight(.semibold))
                    .padding(.horizontal, 8).padding(.vertical, 4)
                    .foregroundStyle(EviTheme.darkGreen)
                    .background(EviTheme.soft, in: Capsule())
            }
        }
        .padding(.vertical, 4)
    }

    private func load(_ target: Request) async {
        guard target == request else { return }
        loading = true
        error = nil
        do {
            let result = try await api.evidence(page: target.page, search: target.search, status: target.status)
            guard !Task.isCancelled, target == request else { return }
            if result.items.isEmpty && target.page > 1 {
                page = max(1, (result.total + 23) / 24)
                return
            }
            response = result
            loading = false
        } catch {
            guard !Task.isCancelled, target == request else { return }
            self.error = error.localizedDescription
            loading = false
        }
    }
}

@MainActor
private final class IncomingCallMonitor: NSObject, ObservableObject, CXCallObserverDelegate {
    @Published private(set) var status = "Sin llamada entrante"
    private var observer: CXCallObserver?

    func start() {
        guard observer == nil else { return }
        let observer = CXCallObserver()
        self.observer = observer
        observer.setDelegate(self, queue: .main)
        updateStatus()
    }

    func stop() {
        observer?.setDelegate(nil, queue: nil)
        observer = nil
        updateStatus()
    }

    nonisolated func callObserver(_ callObserver: CXCallObserver, callChanged call: CXCall) {
        // CallKit delivers this delegate on the main queue configured in start().
        MainActor.assumeIsolated { updateStatus() }
    }

    private func updateStatus() {
        let incoming = observer?.calls.filter { !$0.isOutgoing && !$0.hasEnded } ?? []
        if incoming.contains(where: { !$0.hasConnected }) {
            status = "Llamada entrante"
        } else if !incoming.isEmpty {
            status = "Llamada entrante en curso"
        } else {
            status = "Sin llamada entrante"
        }
    }
}

@MainActor
private struct ProtoView: View {
    let api: CaptureAPI
    @Environment(\.scenePhase) private var scenePhase
    @State private var motion = CMMotionManager()
    @StateObject private var calls = IncomingCallMonitor()
    @State private var authorized = false
    @State private var checking = true
    @State private var error: String?
    @State private var retry = 0
    @State private var online: Int?
    @State private var onlineUnavailable = false
    @State private var smsNumber = ""
    @State private var recentSMSNumbers: [String] = []
    @State private var smsStatus: String?

    private struct AccessCheck: Equatable {
        let phase: ScenePhase
        let retry: Int
    }

    var body: some View {
        List {
            if authorized {
                Section("Usuarios") {
                    LabeledContent("Online", value: online.map(String.init)
                                   ?? (onlineUnavailable ? "No disponible" : "Cargando…"))
                }
                .task(id: scenePhase) {
                    guard scenePhase == .active else { return }
                    while !Task.isCancelled {
                        do {
                            let count = try await api.onlineCount()
                            guard !Task.isCancelled else { return }
                            online = count
                        } catch {
                            guard !Task.isCancelled else { return }
                            online = nil
                            onlineUnavailable = true
                        }
                        do { try await Task.sleep(for: .seconds(30)) }
                        catch { return }
                    }
                }
                Section {
                    TextField("Número de teléfono", text: $smsNumber)
                        .keyboardType(.phonePad)
                        .textContentType(.telephoneNumber)
                    PasteButton(payloadType: String.self) { values in
                        smsNumber = values.first ?? ""
                        smsStatus = nil
                    }
                    Button("Guardar y copiar", action: rememberSMSNumber)
                        .disabled(smsNumber.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    ForEach(recentSMSNumbers, id: \.self) { number in
                        LabeledContent {
                            Button("Copiar") { copySMSNumber(number) }
                                .buttonStyle(.borderless)
                                .accessibilityLabel("Copiar \(number)")
                        } label: {
                            Text(number).monospacedDigit()
                        }
                    }
                    if let smsStatus { Text(smsStatus).font(.footnote) }
                } header: {
                    Text("Números de SMS")
                } footer: {
                    Text("EviTest guarda los últimos tres números en este iPhone. Para bloquear un número, abre la conversación en Mensajes, toca el remitente y elige Bloquear contacto.")
                }
                Section("Red y reloj") {
                    TimelineView(.periodic(from: .now, by: 3)) { _ in
                        LabeledContent("IP Wi-Fi", value: wifiAddress ?? "No disponible")
                    }
                    TimelineView(.periodic(from: .now, by: 1)) { context in
                        LabeledContent {
                            Text(context.date, format: .dateTime.day().month().year().hour().minute().second())
                                .monospacedDigit()
                        } label: {
                            Text("Fecha y hora")
                        }
                    }
                }
                Section("Nivel de burbuja") {
                    Text("Pon el iPhone boca arriba sobre una superficie y observa cuánto se inclina.")
                        .font(.subheadline).foregroundStyle(EviTheme.muted)
                    TimelineView(.periodic(from: .now, by: 0.1)) { _ in
                        if let gravity = motion.deviceMotion?.gravity {
                            PhoneLevelView(gravity: gravity)
                        } else {
                            Text(motion.isDeviceMotionAvailable ? "Esperando lectura…" : "Nivel no disponible")
                                .foregroundStyle(EviTheme.muted)
                        }
                    }
                }
                Section("Sensores del iPhone") {
                    TimelineView(.periodic(from: .now, by: 0.5)) { _ in
                        sensor("Acelerómetro", available: motion.isAccelerometerAvailable,
                               values: motion.accelerometerData.map {
                            [$0.acceleration.x, $0.acceleration.y, $0.acceleration.z]
                        }, unit: "g")
                        sensor("Giroscopio", available: motion.isGyroAvailable,
                               values: motion.gyroData.map {
                            [$0.rotationRate.x, $0.rotationRate.y, $0.rotationRate.z]
                        }, unit: "rad/s")
                        sensor("Magnetómetro", available: motion.isMagnetometerAvailable,
                               values: motion.magnetometerData.map {
                            [$0.magneticField.x, $0.magneticField.y, $0.magneticField.z]
                        }, unit: "µT")
                    }
                }
                Section("Llamadas") {
                    LabeledContent("Estado", value: calls.status)
                }
                Section {
                    LabeledContent("Conexión", value: api.baseURL.scheme == "https" ? "HTTPS" : "HTTP local sin cifrar")
                    LabeledContent("Sesión", value: "Administrador verificado")
                    LabeledContent("Datos protegidos de iOS",
                                   value: UIApplication.shared.isProtectedDataAvailable ? "Accesibles" : "Bloqueados")
                    LabeledContent("Permiso de cámara", value: cameraPermission)
                } header: {
                    Text("Estado de seguridad")
                } footer: {
                    Text("Lecturas locales de diagnóstico. Este panel no envía datos de los sensores al servidor.")
                }
            } else {
                FunctionalLoadStatus(loading: checking, error: error, emptyMessage: "Acceso reservado a administradores.") {
                    retry += 1
                }
            }
        }
        .navigationTitle("Proto")
        .scrollContentBackground(.hidden)
        .background(EviTheme.background)
        .task(id: AccessCheck(phase: scenePhase, retry: retry)) {
            if scenePhase == .active {
                await verifyAccess()
            } else {
                stopMonitoring()
                if scenePhase == .background {
                    authorized = false
                    smsNumber = ""
                    smsStatus = nil
                    calls.stop()
                }
            }
        }
        .onDisappear {
            authorized = false
            smsNumber = ""
            smsStatus = nil
            stopMonitoring()
            calls.stop()
        }
    }

    private func rememberSMSNumber() {
        guard let number = SMSNumberHistory.number(from: smsNumber) else {
            smsStatus = "Ingresa un solo número de teléfono de 7 a 15 dígitos."
            return
        }
        do {
            recentSMSNumbers = try SMSNumberHistory.remember(number)
            smsNumber = ""
            copySMSNumber(number)
        } catch {
            smsStatus = error.localizedDescription
        }
    }

    private func copySMSNumber(_ number: String) {
        UIPasteboard.general.setItems([["public.utf8-plain-text": number]],
                                       options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(300)])
        smsStatus = "Número copiado."
    }

    private var wifiAddress: String? {
        var interfaces: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&interfaces) == 0, let interfaces else { return nil }
        defer { freeifaddrs(interfaces) }

        var ipv6: String?
        for interface in sequence(first: interfaces, next: { $0.pointee.ifa_next }) {
            let entry = interface.pointee
            guard String(cString: entry.ifa_name) == "en0",
                  entry.ifa_flags & UInt32(IFF_RUNNING) != 0,
                  let address = entry.ifa_addr else { continue }
            let family = Int32(address.pointee.sa_family)
            guard family == AF_INET || family == AF_INET6 else { continue }

            var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
            guard getnameinfo(address, socklen_t(address.pointee.sa_len), &host,
                              socklen_t(host.count), nil, 0, NI_NUMERICHOST) == 0 else { continue }
            let ip = String(cString: host)
            if family == AF_INET { return ip }
            if !ip.hasPrefix("fe80:"), ipv6 == nil { ipv6 = ip }
        }
        return ipv6
    }

    private var cameraPermission: String {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: "Permitido"
        case .denied: "Denegado"
        case .restricted: "Restringido"
        case .notDetermined: "Sin solicitar"
        @unknown default: "Desconocido"
        }
    }

    private func sensor(_ title: String, available: Bool, values: [Double]?, unit: String) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(title).font(.headline)
            if let values {
                let axes = zip(["X", "Y", "Z"], values).map { axis, value in
                    "\(axis) \(value.formatted(.number.precision(.fractionLength(2))))"
                }
                Text(axes.joined(separator: " · ") + " \(unit)").monospacedDigit()
            } else {
                Text(available ? "Esperando lectura…" : "No disponible en este dispositivo")
            }
        }
        .foregroundStyle(EviTheme.ink)
        .padding(.vertical, 3)
    }

    private func verifyAccess() async {
        authorized = false
        stopMonitoring()
        checking = true
        error = nil
        do {
            let account = try await api.currentAccount()
            guard !Task.isCancelled, scenePhase == .active else { return }
            authorized = account.role == "admin"
            if authorized {
                do { recentSMSNumbers = try SMSNumberHistory.load() }
                catch { smsStatus = error.localizedDescription }
                calls.start()
                if motion.isDeviceMotionAvailable {
                    motion.deviceMotionUpdateInterval = 0.1
                    motion.startDeviceMotionUpdates()
                }
                motion.accelerometerUpdateInterval = 0.5
                motion.gyroUpdateInterval = 0.5
                motion.magnetometerUpdateInterval = 0.5
                if motion.isAccelerometerAvailable { motion.startAccelerometerUpdates() }
                if motion.isGyroAvailable { motion.startGyroUpdates() }
                if motion.isMagnetometerAvailable { motion.startMagnetometerUpdates() }
            } else {
                calls.stop()
            }
            checking = false
        } catch {
            guard !Task.isCancelled, scenePhase == .active else { return }
            calls.stop()
            self.error = error.localizedDescription
            checking = false
        }
    }

    private func stopMonitoring() {
        motion.stopDeviceMotionUpdates()
        motion.stopAccelerometerUpdates()
        motion.stopGyroUpdates()
        motion.stopMagnetometerUpdates()
    }
}


private struct PhoneLevelView: View {
    let gravity: CMAcceleration
    private let size: CGFloat = 144

    private var inclination: Double {
        atan2(hypot(gravity.x, gravity.y), -gravity.z) * 180 / .pi
    }

    var body: some View {
        let level = inclination < 1.5
        let limit = 0.35
        let horizontal = min(limit, max(-limit, -gravity.x))
        let vertical = min(limit, max(-limit, gravity.y))
        let tilt = inclination.formatted(.number.precision(.fractionLength(1)))

        VStack(spacing: 8) {
            ZStack {
                Circle().fill(EviTheme.soft)
                Circle().strokeBorder(EviTheme.green.opacity(0.4), lineWidth: 2)
                Circle().strokeBorder(EviTheme.green, style: StrokeStyle(lineWidth: 1.5, dash: [3, 3]))
                    .frame(width: 32, height: 32)
                Circle().fill(level ? EviTheme.green : EviTheme.darkGreen)
                    .frame(width: 22, height: 22)
                    .offset(x: horizontal / limit * 41, y: vertical / limit * 41)
            }
            .frame(width: size, height: size)
            .accessibilityHidden(true)
            Text(tilt + "°").font(.title2.bold()).monospacedDigit()
                .accessibilityLabel("Inclinación: " + tilt + " grados")
            Text(level ? "Superficie nivelada" : "Superficie inclinada")
                .font(.subheadline).foregroundStyle(EviTheme.muted)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 8)
    }
}
