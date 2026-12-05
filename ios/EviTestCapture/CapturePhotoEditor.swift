import CoreImage
import CoreImage.CIFilterBuiltins
import SwiftUI
import UIKit

enum CapturePhotoFilter: String, Codable, CaseIterable, Identifiable {
    case original = "Original"
    case inverted = "Invertir colores"
    case sepia = "Sepia"
    case document = "Limpiar fondo"

    var id: Self { self }

    private static let context = CIContext(options: [.cacheIntermediates: false])

    nonisolated func render(_ data: Data) -> Data? {
        if self == .original { return data }
        guard let source = CIImage(data: data) else { return nil }
        let output: CIImage?
        switch self {
        case .original:
            output = source
        case .inverted:
            let filter = CIFilter.colorInvert()
            filter.inputImage = source
            output = filter.outputImage
        case .sepia:
            let filter = CIFilter.sepiaTone()
            filter.inputImage = source
            filter.intensity = 0.85
            output = filter.outputImage
        case .document:
            let contrast = CIFilter.colorControls()
            contrast.inputImage = source
            contrast.saturation = 0
            contrast.brightness = 0.07
            contrast.contrast = 1.4

            let edges = CIFilter.unsharpMask()
            edges.inputImage = contrast.outputImage
            edges.radius = 18
            edges.intensity = 0.55
            output = edges.outputImage
        }
        guard let output, let rendered = Self.context.createCGImage(output, from: source.extent) else { return nil }
        return UIImage(cgImage: rendered).jpegData(compressionQuality: 0.9)
    }
}

struct CaptureAdjustment: Codable {
    let filter: CapturePhotoFilter
    let image: Data
}

struct CapturePhotoEditor: View {
    let api: CaptureAPI
    let source: Data
    let stored: CaptureAdjustment?
    let savedTemplateId: String?
    let save: (CaptureAdjustment?, [String: String], String?) -> Void
    @Binding var defaultTemplateId: String?
    @Environment(\.dismiss) private var dismiss
    @State private var filter: CapturePhotoFilter
    @State private var preview: CaptureAdjustment?
    @State private var work: OCRWork?
    @State private var recognized: String?
    @State private var adaptiveOCR = true
    @State private var error: String?
    @State private var templates: [CaptureOCRTemplate] = []
    @State private var templateId = ""
    @State private var templatesUnavailable = false
    @State private var templatesLoaded = false
    @State private var missingSavedTemplate = false
    @State private var document: [String: String]
    @State private var review: [String] = []
    @State private var suggestionsByField: [String: String] = [:]
    @State private var showFields = false

    private let fields = [
        ("folio", "Folio"), ("date", "Fecha (AAAA-MM-DD)"), ("time", "Hora (HH:MM)"), ("total", "Total"),
        ("store", "Tienda"), ("terminal", "Terminal"), ("payment", "Medio de pago"), ("originalFolio", "Folio de venta original")
    ]

    private enum OCRWork { case reading, applying }
    private var busy: Bool { work != nil }
    private var selectedTemplate: CaptureOCRTemplate? { templates.first { $0.id == templateId } }

    init(api: CaptureAPI, source: Data, stored: CaptureAdjustment?, document: [String: String], savedTemplateId: String?,
         defaultTemplateId: Binding<String?>,
         save: @escaping (CaptureAdjustment?, [String: String], String?) -> Void) {
        self.api = api
        self.source = source
        self.stored = stored
        self.savedTemplateId = savedTemplateId
        self.save = save
        _defaultTemplateId = defaultTemplateId
        _filter = State(initialValue: stored?.filter ?? .original)
        _document = State(initialValue: document)
        _showFields = State(initialValue: !document.isEmpty)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Picker("Filtro", selection: $filter) {
                        ForEach(CapturePhotoFilter.allCases) { Text($0.rawValue).tag($0) }
                    }
                    .disabled(busy)
                    if let preview, preview.filter == filter, let image = UIImage(data: preview.image) {
                        Image(uiImage: image)
                            .resizable()
                            .scaledToFit()
                            .frame(maxHeight: 480)
                            .frame(maxWidth: .infinity)
                            .accessibilityLabel("Vista previa de la foto")
                    } else if error == nil {
                        ProgressView("Preparando foto…")
                    }
                    Toggle("Mejorar contraste para OCR", isOn: $adaptiveOCR)
                        .disabled(busy)
                    Button(work == .reading ? "Leyendo texto…" : "Leer texto con OCR", systemImage: "text.viewfinder") {
                        Task { await previewOCR() }
                    }
                    .disabled(busy || preview?.filter != filter)
                    if recognized != nil {
                        Text("Texto detectado").font(.headline)
                        TextEditor(text: Binding(get: { recognized ?? "" }, set: { recognized = $0 }))
                            .frame(minHeight: 140)
                            .font(.body.monospaced())
                            .accessibilityLabel("Texto detectado por OCR")
                            .disabled(busy)
                        templateControls
                    }
                    DisclosureGroup("Datos del documento", isExpanded: $showFields) {
                        if let type = document["type"] { LabeledContent("Tipo", value: type) }
                        ForEach(fields, id: \.0) { field, label in
                            VStack(alignment: .leading, spacing: 4) {
                                TextField(label, text: Binding(get: { document[field] ?? "" },
                                                             set: {
                                                                 document[field] = $0
                                                                 suggestionsByField[field] = nil
                                                                 review.removeAll { $0 == field }
                                                             }))
                                    .textFieldStyle(.roundedBorder)
                                    .accessibilityLabel(label)
                                if review.contains(field) {
                                    Text("Revisa este valor").font(.caption).foregroundStyle(.secondary)
                                }
                            }
                        }
                    }
                    .disabled(busy)
                    if let error { Text(error).foregroundStyle(.red) }
                }
                .padding()
            }
            .navigationTitle("Ajustar foto")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancelar") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Guardar") {
                        guard let preview, preview.filter == filter else { return }
                        save(filter == .original ? nil : preview, document, templatesLoaded ? templateId : savedTemplateId)
                        dismiss()
                    }
                    .disabled(preview?.filter != filter || busy)
                }
            }
            .task {
                do {
                    let active = try await api.ocrTemplates()
                    guard !Task.isCancelled else { return }
                    if let savedTemplateId {
                        if savedTemplateId.isEmpty || active.contains(where: { $0.id == savedTemplateId }) {
                            templateId = savedTemplateId
                        } else {
                            missingSavedTemplate = true
                        }
                    } else if active.count == 1 {
                        templateId = active[0].id
                    }
                    templates = active
                    templatesLoaded = true
                }
                catch where !Task.isCancelled { templatesUnavailable = true }
                catch {}
            }
            .onChange(of: templateId) { _, selected in
                if !selected.isEmpty { missingSavedTemplate = false }
            }
            .onChange(of: adaptiveOCR) { _, _ in
                recognized = nil
                error = nil
            }
            .task(id: filter) {
                let selected = filter
                recognized = nil
                error = nil
                if let stored, stored.filter == selected {
                    preview = stored
                    return
                }
                let data = await Task.detached(priority: .userInitiated) {
                    selected.render(source)
                }.value
                guard !Task.isCancelled else { return }
                if let data {
                    preview = CaptureAdjustment(filter: selected, image: data)
                } else {
                    error = "No se pudo aplicar este filtro."
                }
            }
        }
    }

    @ViewBuilder private var templateControls: some View {
        if !templates.isEmpty {
            Picker("Plantilla OCR", selection: $templateId) {
                Text("Selecciona una plantilla").tag("")
                ForEach(templates) { template in
                    Text("Tipo \(template.editorType) · \(template.name)").tag(template.id)
                }
            }
            .disabled(busy)
            if let template = selectedTemplate {
                Text(template.usesRecognizedText ? "Usa el texto de arriba. Puedes corregirlo antes de aplicar." : "Vuelve a leer la imagen con las reglas de esta plantilla.")
                    .font(.footnote)
                Button(work == .applying ? "Aplicando plantilla…" : "Aplicar plantilla", systemImage: "checklist") {
                    Task { await applyTemplate() }
                }
                .disabled(busy || (template.usesRecognizedText && (recognized ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty))
                if template.id != defaultTemplateId {
                    Button("Usar como predeterminada", systemImage: "star") { defaultTemplateId = template.id }
                        .disabled(busy)
                }
            }
        }
        if let defaultTemplateId {
            if let template = templates.first(where: { $0.id == defaultTemplateId }) {
                Label("Predeterminada: \(template.name)", systemImage: "star.fill").font(.footnote)
            }
            if templatesLoaded {
                Button("Quitar preferencia") { self.defaultTemplateId = nil }
                    .font(.footnote)
                    .disabled(busy)
            }
        }
        if templatesUnavailable {
            Text("No se pudieron cargar las plantillas OCR. Puedes ingresar los campos manualmente.").font(.footnote)
        } else if missingSavedTemplate {
            Text("La plantilla guardada ya no está activa. Elige otra si está disponible.").font(.footnote)
        } else if templatesLoaded && templates.isEmpty {
            Text("No hay plantillas OCR activas en este servidor. Puedes activarlas en la web.").font(.footnote)
        }
    }

    private func previewOCR() async {
        guard !busy, let preview, preview.filter == filter else { return }
        work = .reading
        error = nil
        defer { work = nil }
        do {
            let reading = try await api.readImage(preview.image, adaptive: adaptiveOCR)
            let text = reading.text ?? ""
            recognized = text
            if text.isEmpty { error = "No se detectó texto. Puedes ajustar la foto o completar los campos manualmente." }
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func applyTemplate() async {
        guard !busy, let preview, preview.filter == filter, let template = selectedTemplate, let recognized else { return }
        work = .applying
        error = nil
        defer { work = nil }
        do {
            let suggestions: CaptureOCRSuggestions
            if template.usesRecognizedText {
                suggestions = try await api.mapReading(recognized, templateId: template.id)
            } else {
                suggestions = try await api.readImage(preview.image, adaptive: adaptiveOCR, templateId: template.id)
            }
            for (field, value) in suggestions.fields
                where document[field, default: ""].isEmpty || document[field] == suggestionsByField[field] {
                document[field] = value
                suggestionsByField[field] = value
                review.removeAll { $0 == field }
                if suggestions.review.contains(field) { review.append(field) }
            }
            showFields = true
        } catch {
            self.error = error.localizedDescription
        }
    }
}
