import { ACCEPTED_EXTENSIONS, FIELD_KEYS, STORAGE_KEYS } from "./config.js";
import { downloadCsv, downloadXlsx } from "./export/cxalloy.js";
import { extractEquipmentFromPdf } from "./extract/pdf.js";
import { parseSpreadsheet, parseSpreadsheetWithMapping } from "./extract/spreadsheet.js";
import { extractEquipmentFromImage } from "./extract/vision.js";
import { renderDocumentsList, renderReviewTable } from "./ui/review-table.js";
import { bindSettingsUI, isVisionReady, loadSettings } from "./ui/settings.js";

const state = {
  settings: loadSettings(),
  rows: [],
  documents: [],
  documentsExpanded: false,
  pendingMapping: null,
  pendingTypeBulk: null,
  pendingDisciplineBulk: null,
  typeEditStart: null,
  disciplineEditStart: null,
  uploadInProgress: false,
};

const el = {
  apiKey: document.getElementById("apiKey"),
  model: document.getElementById("model"),
  saveSettings: document.getElementById("saveSettings"),
  testSettings: document.getElementById("testSettings"),
  clearSettings: document.getElementById("clearSettings"),
  connectionPill: document.getElementById("openAiPill"),
  modal: document.getElementById("settingsModal"),
  modalBackdrop: document.getElementById("settingsModalBackdrop"),
  modalClose: document.getElementById("settingsModalClose"),
  modalStatus: document.getElementById("settingsModalStatus"),
  visionGate: document.getElementById("visionGate"),
  fileInput: document.getElementById("fileInput"),
  uploadButton: document.getElementById("uploadButton"),
  uploadZone: document.getElementById("uploadZone"),
  uploadProgress: document.getElementById("uploadProgress"),
  documentsList: document.getElementById("documentsList"),
  documentsSection: document.getElementById("documentsSection"),
  documentsToggle: document.getElementById("documentsToggle"),
  documentsBody: document.getElementById("documentsBody"),
  documentsCount: document.getElementById("documentsCount"),
  reviewTable: document.getElementById("reviewTable"),
  addRowButton: document.getElementById("addRowButton"),
  exportCsvButton: document.getElementById("exportCsvButton"),
  exportXlsxButton: document.getElementById("exportXlsxButton"),
  clearAllButton: document.getElementById("clearAllButton"),
  summaryCount: document.getElementById("summaryCount"),
  mappingPanel: document.getElementById("mappingPanel"),
  mappingForm: document.getElementById("mappingForm"),
  mappingHeaders: document.getElementById("mappingHeaders"),
  confirmModal: document.getElementById("confirmModal"),
  confirmModalBackdrop: document.getElementById("confirmModalBackdrop"),
  confirmModalClose: document.getElementById("confirmModalClose"),
  confirmModalCancel: document.getElementById("confirmModalCancel"),
  confirmModalConfirm: document.getElementById("confirmModalConfirm"),
  typeBulkModal: document.getElementById("typeBulkModal"),
  typeBulkModalBackdrop: document.getElementById("typeBulkModalBackdrop"),
  typeBulkModalClose: document.getElementById("typeBulkModalClose"),
  typeBulkModalCancel: document.getElementById("typeBulkModalCancel"),
  typeBulkModalConfirm: document.getElementById("typeBulkModalConfirm"),
  typeBulkModalMessage: document.getElementById("typeBulkModalMessage"),
  disciplineBulkModal: document.getElementById("disciplineBulkModal"),
  disciplineBulkModalBackdrop: document.getElementById("disciplineBulkModalBackdrop"),
  disciplineBulkModalClose: document.getElementById("disciplineBulkModalClose"),
  disciplineBulkModalCancel: document.getElementById("disciplineBulkModalCancel"),
  disciplineBulkModalConfirm: document.getElementById("disciplineBulkModalConfirm"),
  disciplineBulkModalMessage: document.getElementById("disciplineBulkModalMessage"),
};

bootstrap();

function bootstrap() {
  hydrateDraft();
  state.settings = bindSettingsUI({
    elements: {
      apiKey: el.apiKey,
      model: el.model,
      saveButton: el.saveSettings,
      testButton: el.testSettings,
      clearButton: el.clearSettings,
      connectionPill: el.connectionPill,
      modal: el.modal,
      modalBackdrop: el.modalBackdrop,
      modalClose: el.modalClose,
      modalStatus: el.modalStatus,
    },
    onChange: (settings) => {
      state.settings = settings;
      render();
    },
  });

  el.uploadButton?.addEventListener("click", onUpload);
  el.fileInput?.addEventListener("change", onFileSelection);
  el.addRowButton?.addEventListener("click", addManualRow);
  el.exportCsvButton?.addEventListener("click", () => exportRows("csv"));
  el.exportXlsxButton?.addEventListener("click", () => exportRows("xlsx"));
  el.clearAllButton?.addEventListener("click", openClearConfirm);
  el.confirmModalClose?.addEventListener("click", closeClearConfirm);
  el.confirmModalCancel?.addEventListener("click", closeClearConfirm);
  el.confirmModalBackdrop?.addEventListener("click", closeClearConfirm);
  el.confirmModalConfirm?.addEventListener("click", executeClearAll);
  el.typeBulkModalClose?.addEventListener("click", closeTypeBulkModal);
  el.typeBulkModalCancel?.addEventListener("click", closeTypeBulkModal);
  el.typeBulkModalBackdrop?.addEventListener("click", closeTypeBulkModal);
  el.typeBulkModalConfirm?.addEventListener("click", applyTypeBulkUpdate);
  el.disciplineBulkModalClose?.addEventListener("click", closeDisciplineBulkModal);
  el.disciplineBulkModalCancel?.addEventListener("click", closeDisciplineBulkModal);
  el.disciplineBulkModalBackdrop?.addEventListener("click", closeDisciplineBulkModal);
  el.disciplineBulkModalConfirm?.addEventListener("click", applyDisciplineBulkUpdate);
  el.mappingForm?.addEventListener("submit", onMappingSubmit);
  el.documentsToggle?.addEventListener("click", toggleDocumentsPanel);

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") {
      return;
    }
    if (el.disciplineBulkModal && !el.disciplineBulkModal.hidden) {
      closeDisciplineBulkModal();
      return;
    }
    if (el.typeBulkModal && !el.typeBulkModal.hidden) {
      closeTypeBulkModal();
      return;
    }
    if (el.confirmModal && !el.confirmModal.hidden) {
      closeClearConfirm();
    }
  });

  if (el.uploadZone) {
    el.uploadZone.addEventListener("dragover", (event) => {
      event.preventDefault();
      el.uploadZone.classList.add("dragover");
    });
    el.uploadZone.addEventListener("dragleave", () => {
      el.uploadZone.classList.remove("dragover");
    });
    el.uploadZone.addEventListener("drop", async (event) => {
      event.preventDefault();
      el.uploadZone.classList.remove("dragover");
      if (event.dataTransfer?.files?.length) {
        await processFiles(event.dataTransfer.files);
      }
    });
  }

  render();
}

function hydrateDraft() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.draft);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    state.rows = Array.isArray(parsed.rows) ? parsed.rows : [];
    state.documents = Array.isArray(parsed.documents) ? parsed.documents : [];
  } catch {
    state.rows = [];
    state.documents = [];
  }
}

function persistDraft() {
  localStorage.setItem(
    STORAGE_KEYS.draft,
    JSON.stringify({
      rows: state.rows,
      documents: state.documents,
    })
  );
}

let draftPersistTimer;

function updateSummaryCounts() {
  if (el.summaryCount) {
    el.summaryCount.textContent = String(state.rows.length);
  }
}

function renderReviewSection() {
  updateSummaryCounts();
  renderReviewTable({
    container: el.reviewTable,
    rows: state.rows,
    onChange: updateRow,
    onCommit: commitReviewEdits,
    onTypeEditStart: startTypeEdit,
    onTypeEditCommit: commitTypeEdit,
    onDisciplineEditStart: startDisciplineEdit,
    onDisciplineChange: commitDisciplineChange,
    onDelete: deleteRow,
  });
}

function render() {
  updateSummaryCounts();

  if (el.visionGate) {
    el.visionGate.hidden = isVisionReady(state.settings);
  }

  renderDocumentsList({
    container: el.documentsList,
    section: el.documentsSection,
    toggle: el.documentsToggle,
    body: el.documentsBody,
    countEl: el.documentsCount,
    documents: state.documents,
    expanded: state.documentsExpanded,
  });
  renderReviewSection();

  const visionBlocked = !isVisionReady(state.settings);
  if (el.uploadButton) {
    el.uploadButton.disabled = state.uploadInProgress;
  }
  if (el.fileInput) {
    el.fileInput.disabled = state.uploadInProgress;
  }
}

function onFileSelection() {
  const count = el.fileInput?.files?.length ?? 0;
  if (count && el.uploadProgress) {
    el.uploadProgress.textContent = `${count} file(s) selected. Click Extract equipment.`;
  }
}

async function onUpload() {
  const files = el.fileInput?.files;
  if (!files?.length) {
    setProgress("Choose at least one file first.");
    return;
  }
  await processFiles(files);
}

function toggleDocumentsPanel() {
  if (!state.documents.length) {
    return;
  }
  state.documentsExpanded = !state.documentsExpanded;
  renderDocumentsList({
    container: el.documentsList,
    section: el.documentsSection,
    toggle: el.documentsToggle,
    body: el.documentsBody,
    countEl: el.documentsCount,
    documents: state.documents,
    expanded: state.documentsExpanded,
  });
}

async function processFiles(fileList) {
  state.uploadInProgress = true;
  state.documentsExpanded = false;
  render();

  const files = Array.from(fileList);
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    setProgress(`Processing ${file.name} (${index + 1} of ${files.length})...`);
    try {
      await processFile(file);
    } catch (error) {
      state.documents.unshift({
        filename: file.name,
        status: "error",
        statusLabel: "Error",
        method: "—",
        rowCount: 0,
        notes: [error.message],
      });
    }
  }

  state.uploadInProgress = false;
  persistDraft();
  render();
  setProgress("Upload complete.");
  if (el.fileInput) {
    el.fileInput.value = "";
  }
}

async function processFile(file) {
  if (!isAcceptedFile(file)) {
    throw new Error(`Unsupported file type: ${file.name}`);
  }

  const arrayBuffer = await file.arrayBuffer();
  const kind = fileKind(file);

  if (kind === "spreadsheet") {
    const textContent = file.name.toLowerCase().endsWith(".csv") ? await file.text() : "";
    const parsed = parseSpreadsheet({
      filename: file.name,
      mimeType: file.type,
      arrayBuffer,
      textContent,
    });

    if (parsed.needsMapping) {
      showMappingUI(file, parsed);
      return;
    }

    appendRows(parsed.rows, file.name, parsed.method);
    state.documents.unshift({
      filename: file.name,
      status: "parsed",
      statusLabel: "Parsed",
      method: "Spreadsheet",
      rowCount: parsed.rows.length,
      notes: parsed.rows.length ? [] : ["No equipment rows found."],
    });
    return;
  }

  if (!isVisionReady(state.settings)) {
    throw new Error("OpenAI is not connected. Click the OpenAI button above and test your API key.");
  }

  if (kind === "image") {
    const dataUrl = await fileToDataUrl(file);
    const result = await extractEquipmentFromImage({
      apiKey: state.settings.apiKey,
      model: state.settings.model,
      imageDataUrl: dataUrl,
      filename: file.name,
      onProgress: setProgress,
    });
    appendRows(result.rows, file.name, "vision");
    state.documents.unshift({
      filename: file.name,
      status: result.rows.length ? "parsed" : "warning",
      statusLabel: result.rows.length ? "Parsed" : "No rows",
      method: "OpenAI vision",
      rowCount: result.rows.length,
      notes: result.notes,
    });
    return;
  }

  if (kind === "pdf") {
    const result = await extractEquipmentFromPdf({
      arrayBuffer,
      filename: file.name,
      apiKey: state.settings.apiKey,
      model: state.settings.model,
      onProgress: setProgress,
    });
    appendRows(result.rows, file.name, "vision");
    state.documents.unshift({
      filename: file.name,
      status: result.rows.length ? "parsed" : "warning",
      statusLabel: result.rows.length ? "Parsed" : "No rows",
      method: "OpenAI vision (PDF)",
      rowCount: result.rows.length,
      notes: result.notes,
    });
  }
}

function showMappingUI(file, parsed) {
  state.pendingMapping = { file, parsed };
  if (!el.mappingPanel || !el.mappingHeaders) return;

  el.mappingPanel.hidden = false;
  el.mappingHeaders.innerHTML = `<p class="mapping-title">Map columns for <strong>${escapeHtml(file.name)}</strong></p>`;

  const fields = [
    { key: "equipment_name", label: "Equipment Name (required)" },
    { key: "equipment_type", label: "Equipment Type" },
    { key: "discipline", label: "Discipline" },
  ];

  const options = parsed.headers
    .map((header, index) => `<option value="${index}">${escapeHtml(header || `Column ${index + 1}`)}</option>`)
    .join("");

  const formFields = fields
    .map(
      (field) => `
      <label class="field">
        <span>${field.label}</span>
        <select name="${field.key}" ${field.key === "equipment_name" ? "required" : ""}>
          <option value="">—</option>
          ${options}
        </select>
      </label>
    `
    )
    .join("");

  el.mappingHeaders.insertAdjacentHTML("beforeend", formFields);
}

async function onMappingSubmit(event) {
  event.preventDefault();
  if (!state.pendingMapping) return;

  const formData = new FormData(el.mappingForm);
  const columnMapping = {
    equipment_name: Number(formData.get("equipment_name")),
    equipment_type: formData.get("equipment_type") ? Number(formData.get("equipment_type")) : undefined,
    discipline: formData.get("discipline") ? Number(formData.get("discipline")) : undefined,
  };

  if (Number.isNaN(columnMapping.equipment_name)) {
    return;
  }

  const { file, parsed } = state.pendingMapping;
  const arrayBuffer = await file.arrayBuffer();
  const textContent = file.name.toLowerCase().endsWith(".csv") ? await file.text() : "";
  const reparsed = parseSpreadsheet({
    filename: file.name,
    mimeType: file.type,
    arrayBuffer,
    textContent,
  });

  let gridRows = [];
  if (file.name.toLowerCase().endsWith(".csv")) {
    const lines = textContent.replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
    gridRows = lines.slice(1).map((line) => parseCsvLine(line));
  } else if (window.XLSX) {
    const workbook = window.XLSX.read(arrayBuffer, { type: "array" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const grid = window.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
    gridRows = grid.slice(1).map((row) => row.map((cell) => String(cell ?? "").trim()));
  }

  const rows = parseSpreadsheetWithMapping({
    headers: reparsed.headers,
    gridRows,
    columnMapping,
  });

  appendRows(rows, file.name, "spreadsheet");
  state.documents.unshift({
    filename: file.name,
    status: rows.length ? "parsed" : "warning",
    statusLabel: rows.length ? "Parsed" : "No rows",
    method: "Spreadsheet (mapped)",
    rowCount: rows.length,
    notes: [],
  });

  state.pendingMapping = null;
  state.documentsExpanded = false;
  if (el.mappingPanel) el.mappingPanel.hidden = true;
  if (el.mappingHeaders) el.mappingHeaders.innerHTML = "";
  persistDraft();
  render();
}

function appendRows(rows, source, method) {
  for (const row of rows) {
    if (!row.equipment_name) continue;
    const existingIndex = state.rows.findIndex(
      (item) => item.equipment_name.toLowerCase() === row.equipment_name.toLowerCase()
    );
    const nextRow = {
      id: crypto.randomUUID(),
      equipment_name: row.equipment_name,
      equipment_type: row.equipment_type || "",
      discipline: row.discipline || "",
      source,
      method,
    };
    if (existingIndex >= 0) {
      state.rows[existingIndex] = { ...state.rows[existingIndex], ...nextRow, id: state.rows[existingIndex].id };
    } else {
      state.rows.push(nextRow);
    }
  }
}

function scheduleDraftPersist() {
  clearTimeout(draftPersistTimer);
  draftPersistTimer = setTimeout(() => persistDraft(), 400);
}

function updateRow(index, patch, options = {}) {
  state.rows[index] = { ...state.rows[index], ...patch };
  if (options.live) {
    updateSummaryCounts();
    scheduleDraftPersist();
    return;
  }
  persistDraft();
  render();
}

function commitReviewEdits() {
  persistDraft();
  renderReviewSection();
}

function normalizeTypeKey(value) {
  return String(value ?? "").trim().toLowerCase();
}

function startTypeEdit(index) {
  state.typeEditStart = {
    index,
    previousType: state.rows[index]?.equipment_type?.trim() ?? "",
  };
}

function commitTypeEdit(index, internalBlur = false) {
  persistDraft();

  const editStart = state.typeEditStart;
  state.typeEditStart = null;

  const finish = () => {
    if (!internalBlur) {
      renderReviewSection();
    }
  };

  if (!editStart || editStart.index !== index) {
    finish();
    return;
  }

  const previousType = editStart.previousType;
  const newType = state.rows[index]?.equipment_type?.trim() ?? "";

  if (!previousType || previousType === newType) {
    finish();
    return;
  }

  const otherCount = state.rows.filter(
    (row, rowIndex) => rowIndex !== index && normalizeTypeKey(row.equipment_type) === normalizeTypeKey(previousType)
  ).length;

  if (!otherCount) {
    finish();
    return;
  }

  state.pendingTypeBulk = { previousType, newType };
  openTypeBulkModal(otherCount);
}

function openTypeBulkModal(otherCount) {
  if (!el.typeBulkModal) {
    renderReviewSection();
    return;
  }

  const { previousType, newType } = state.pendingTypeBulk ?? {};
  if (el.typeBulkModalMessage) {
    el.typeBulkModalMessage.textContent = `${otherCount} other asset${otherCount === 1 ? "" : "s"} also use "${previousType}". Update them to "${newType}" as well?`;
  }

  el.typeBulkModal.hidden = false;
  document.body.classList.add("modal-open");
  el.typeBulkModalConfirm?.focus();
}

function closeTypeBulkModal() {
  state.pendingTypeBulk = null;
  if (!el.typeBulkModal) {
    return;
  }
  el.typeBulkModal.hidden = true;
  if (!isAnyModalOpen()) {
    document.body.classList.remove("modal-open");
  }
  renderReviewSection();
}

function applyTypeBulkUpdate() {
  const pending = state.pendingTypeBulk;
  if (!pending) {
    closeTypeBulkModal();
    return;
  }

  const previousKey = normalizeTypeKey(pending.previousType);
  for (const row of state.rows) {
    if (normalizeTypeKey(row.equipment_type) === previousKey) {
      row.equipment_type = pending.newType;
    }
  }

  state.pendingTypeBulk = null;
  if (el.typeBulkModal) {
    el.typeBulkModal.hidden = true;
    if (!isAnyModalOpen()) {
      document.body.classList.remove("modal-open");
    }
  }
  persistDraft();
  renderReviewSection();
}

function startDisciplineEdit(index) {
  state.disciplineEditStart = {
    index,
    previousDiscipline: state.rows[index]?.discipline?.trim() ?? "",
  };
}

function commitDisciplineChange(index) {
  persistDraft();

  const editStart = state.disciplineEditStart;
  state.disciplineEditStart = null;

  if (!editStart || editStart.index !== index) {
    return;
  }

  const previousDiscipline = editStart.previousDiscipline;
  const newDiscipline = state.rows[index]?.discipline?.trim() ?? "";
  const equipmentType = state.rows[index]?.equipment_type?.trim() ?? "";

  if (!equipmentType || !previousDiscipline || previousDiscipline === newDiscipline) {
    return;
  }

  const otherCount = state.rows.filter(
    (row, rowIndex) =>
      rowIndex !== index && normalizeTypeKey(row.equipment_type) === normalizeTypeKey(equipmentType)
  ).length;

  if (!otherCount) {
    return;
  }

  state.pendingDisciplineBulk = { equipmentType, newDiscipline };
  openDisciplineBulkModal(otherCount);
}

function openDisciplineBulkModal(otherCount) {
  if (!el.disciplineBulkModal) {
    return;
  }

  const { equipmentType, newDiscipline } = state.pendingDisciplineBulk ?? {};
  if (el.disciplineBulkModalMessage) {
    el.disciplineBulkModalMessage.textContent = `${otherCount} other asset${otherCount === 1 ? "" : "s"} with equipment type "${equipmentType}". Update their discipline to "${newDiscipline}" as well?`;
  }

  el.disciplineBulkModal.hidden = false;
  document.body.classList.add("modal-open");
  el.disciplineBulkModalConfirm?.focus();
}

function closeDisciplineBulkModal() {
  state.pendingDisciplineBulk = null;
  if (!el.disciplineBulkModal) {
    return;
  }
  el.disciplineBulkModal.hidden = true;
  if (!isAnyModalOpen()) {
    document.body.classList.remove("modal-open");
  }
  renderReviewSection();
}

function applyDisciplineBulkUpdate() {
  const pending = state.pendingDisciplineBulk;
  if (!pending) {
    closeDisciplineBulkModal();
    return;
  }

  const equipmentTypeKey = normalizeTypeKey(pending.equipmentType);
  for (const row of state.rows) {
    if (normalizeTypeKey(row.equipment_type) === equipmentTypeKey) {
      row.discipline = pending.newDiscipline;
    }
  }

  state.pendingDisciplineBulk = null;
  if (el.disciplineBulkModal) {
    el.disciplineBulkModal.hidden = true;
    if (!isAnyModalOpen()) {
      document.body.classList.remove("modal-open");
    }
  }
  persistDraft();
  renderReviewSection();
}

function isAnyModalOpen() {
  return (
    el.modal?.hidden === false ||
    el.confirmModal?.hidden === false ||
    el.typeBulkModal?.hidden === false ||
    el.disciplineBulkModal?.hidden === false
  );
}

function deleteRow(index) {
  state.rows.splice(index, 1);
  persistDraft();
  render();
}

function addManualRow() {
  state.rows.unshift({
    id: crypto.randomUUID(),
    equipment_name: "",
    equipment_type: "",
    discipline: "Mechanical",
    source: "Manual",
    method: "manual",
  });
  persistDraft();
  render();
  requestAnimationFrame(() => {
    const input = el.reviewTable?.querySelector("tbody tr:first-child input[type='text']");
    input?.focus({ preventScroll: true });
  });
}

function exportRows(format) {
  const rowsToExport = state.rows.filter((row) => row.equipment_name.trim());

  if (!rowsToExport.length) {
    alert("No equipment rows to export. Add an equipment name first.");
    return;
  }

  const payload = rowsToExport.map((row) => ({
    [FIELD_KEYS.equipmentName]: row.equipment_name,
    [FIELD_KEYS.equipmentType]: row.equipment_type,
    [FIELD_KEYS.discipline]: row.discipline,
  }));

  if (format === "csv") {
    downloadCsv(payload);
  } else {
    downloadXlsx(payload);
  }
}

function openClearConfirm() {
  if (!state.rows.length && !state.documents.length) {
    return;
  }
  if (!el.confirmModal) {
    return;
  }
  el.confirmModal.hidden = false;
  document.body.classList.add("modal-open");
  el.confirmModalConfirm?.focus();
}

function closeClearConfirm() {
  if (!el.confirmModal) {
    return;
  }
  el.confirmModal.hidden = true;
  if (!isAnyModalOpen()) {
    document.body.classList.remove("modal-open");
  }
}

function executeClearAll() {
  closeClearConfirm();
  state.rows = [];
  state.documents = [];
  state.documentsExpanded = false;
  state.pendingMapping = null;
  if (el.mappingPanel) {
    el.mappingPanel.hidden = true;
  }
  if (el.mappingHeaders) {
    el.mappingHeaders.innerHTML = "";
  }
  persistDraft();
  render();
  setProgress("Ready");
}

function setProgress(message) {
  if (el.uploadProgress) {
    el.uploadProgress.textContent = message;
  }
}

function isAcceptedFile(file) {
  const lower = file.name.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function fileKind(file) {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf") || file.type === "application/pdf") return "pdf";
  if (lower.endsWith(".csv") || lower.endsWith(".xlsx") || lower.endsWith(".xls")) return "spreadsheet";
  return "image";
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Could not read file: ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function parseCsvLine(line) {
  const cells = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (char === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current.trim());
  return cells;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
