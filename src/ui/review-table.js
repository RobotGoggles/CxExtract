import { DISCIPLINE_OPTIONS, FIELD_KEYS } from "../config.js";
import { getDuplicateEquipmentNameKeys, normalizeEquipmentNameKey } from "../extract/vision.js";

function createCellInput(value, { rowIndex, fieldKey, onInput, onFocus, onCommit, commitOnInternalBlur = false }) {
  const input = document.createElement("input");
  input.type = "text";
  input.value = value;
  input.dataset.rowIndex = String(rowIndex);
  input.dataset.fieldKey = fieldKey;
  input.addEventListener("input", () => onInput(input.value));
  if (onFocus) {
    input.addEventListener("focus", () => onFocus());
  }
  input.addEventListener("blur", (event) => {
    const table = input.closest("#reviewTable");
    const next = event.relatedTarget;
    const internalBlur = Boolean(next && table?.contains(next));
    if (!commitOnInternalBlur && internalBlur) {
      return;
    }
    onCommit?.(internalBlur);
  });
  return input;
}

function matchDisciplineOption(value) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) {
    return "";
  }
  return DISCIPLINE_OPTIONS.find((option) => option.toLowerCase() === trimmed.toLowerCase()) ?? trimmed;
}

function createDisciplineSelect(value, { rowIndex, onChange, onFocus }) {
  const select = document.createElement("select");
  select.dataset.rowIndex = String(rowIndex);
  select.dataset.fieldKey = FIELD_KEYS.discipline;
  select.className = "cell-select";

  const resolved = matchDisciplineOption(value);
  if (resolved && !DISCIPLINE_OPTIONS.includes(resolved)) {
    const customOption = document.createElement("option");
    customOption.value = resolved;
    customOption.textContent = resolved;
    select.appendChild(customOption);
  }

  for (const optionValue of DISCIPLINE_OPTIONS) {
    const option = document.createElement("option");
    option.value = optionValue;
    option.textContent = optionValue;
    select.appendChild(option);
  }

  select.value = resolved || "Mechanical";
  select.addEventListener("focus", () => onFocus?.());
  select.addEventListener("change", () => onChange(select.value));
  return select;
}

export function renderReviewTable({
  container,
  rows,
  onChange,
  onCommit,
  onTypeEditStart,
  onTypeEditCommit,
  onDisciplineEditStart,
  onDisciplineChange,
  onDelete,
}) {
  if (!container) return;
  container.innerHTML = "";

  if (!rows.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No equipment rows yet. Upload a schedule or add a row manually.";
    container.appendChild(empty);
    return;
  }

  const duplicateKeys = getDuplicateEquipmentNameKeys(rows);
  if (duplicateKeys.size) {
    const notice = document.createElement("p");
    notice.className = "duplicate-notice";
    notice.setAttribute("role", "status");
    notice.textContent = formatDuplicateNotice(rows, duplicateKeys);
    container.appendChild(notice);
  }

  const table = document.createElement("table");
  table.className = "asset-table";
  table.innerHTML = `
    <thead>
      <tr>
        <th>Equipment Name</th>
        <th>Equipment Type</th>
        <th>Discipline</th>
        <th>Source</th>
        <th class="col-actions"></th>
      </tr>
    </thead>
  `;

  const tbody = document.createElement("tbody");

  rows.forEach((row, index) => {
    const tr = document.createElement("tr");
    const nameKey = normalizeEquipmentNameKey(row[FIELD_KEYS.equipmentName]);
    if (nameKey && duplicateKeys.has(nameKey)) {
      tr.classList.add("row-duplicate");
    }

    const nameTd = document.createElement("td");
    nameTd.appendChild(
      createCellInput(row[FIELD_KEYS.equipmentName], {
        rowIndex: index,
        fieldKey: FIELD_KEYS.equipmentName,
        onInput: (value) => onChange(index, { [FIELD_KEYS.equipmentName]: value }, { live: true }),
        onCommit,
      })
    );

    const typeTd = document.createElement("td");
    typeTd.appendChild(
      createCellInput(row[FIELD_KEYS.equipmentType], {
        rowIndex: index,
        fieldKey: FIELD_KEYS.equipmentType,
        onInput: (value) => onChange(index, { [FIELD_KEYS.equipmentType]: value }, { live: true }),
        onFocus: () => onTypeEditStart?.(index),
        onCommit: (internalBlur) => onTypeEditCommit?.(index, internalBlur),
        commitOnInternalBlur: true,
      })
    );

    const disciplineTd = document.createElement("td");
    disciplineTd.appendChild(
      createDisciplineSelect(row[FIELD_KEYS.discipline], {
        rowIndex: index,
        onFocus: () => onDisciplineEditStart?.(index),
        onChange: (value) => {
          onChange(index, { [FIELD_KEYS.discipline]: value }, { live: true });
          onDisciplineChange?.(index);
        },
      })
    );

    const sourceTd = document.createElement("td");
    sourceTd.className = "source-cell";
    sourceTd.title = row.source || "";
    sourceTd.textContent = row.source || "—";

    const actionTd = document.createElement("td");
    actionTd.className = "col-actions";
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "btn btn-text btn-compact";
    deleteButton.textContent = "Remove";
    deleteButton.addEventListener("click", () => onDelete(index));
    actionTd.appendChild(deleteButton);

    tr.append(nameTd, typeTd, disciplineTd, sourceTd, actionTd);
    tbody.appendChild(tr);
  });

  table.appendChild(tbody);
  container.appendChild(table);
}

export function renderDocumentsList({
  container,
  section,
  toggle,
  body,
  countEl,
  documents,
  expanded = false,
}) {
  const hasDocuments = documents.length > 0;

  if (section) {
    section.hidden = !hasDocuments;
  }
  if (countEl) {
    countEl.textContent = String(documents.length);
  }
  if (toggle) {
    toggle.setAttribute("aria-expanded", String(Boolean(expanded && hasDocuments)));
    toggle.setAttribute(
      "aria-label",
      hasDocuments
        ? `${documents.length} uploaded file${documents.length === 1 ? "" : "s"}, ${expanded ? "expanded" : "collapsed"}`
        : "No uploaded files"
    );
  }
  if (body) {
    body.hidden = !expanded || !hasDocuments;
  }
  if (!container) {
    return;
  }
  container.innerHTML = "";

  if (!hasDocuments) {
    return;
  }

  const list = document.createElement("ul");
  list.className = "documents-list";

  for (const doc of documents) {
    const item = document.createElement("li");
    item.className = `document-item status-${doc.status}`;

    const info = document.createElement("div");
    info.className = "document-info";
    info.innerHTML = `
      <strong>${escapeHtml(doc.filename)}</strong>
      <span class="document-meta">${escapeHtml(doc.method || "—")} · ${doc.rowCount} row${doc.rowCount === 1 ? "" : "s"}</span>
    `;

    const chip = document.createElement("span");
    chip.className = `status-chip ${doc.status}`;
    chip.textContent = doc.statusLabel;

    item.append(info, chip);

    if (doc.notes?.length) {
      const notes = document.createElement("p");
      notes.className = "document-notes";
      notes.textContent = doc.notes.join(" ");
      item.appendChild(notes);
    }

    list.appendChild(item);
  }

  container.appendChild(list);
}

function formatDuplicateNotice(rows, duplicateKeys) {
  const summaries = [...duplicateKeys].map((key) => {
    const match = rows.find((row) => normalizeEquipmentNameKey(row[FIELD_KEYS.equipmentName]) === key);
    const label = match?.[FIELD_KEYS.equipmentName]?.trim() || key;
    const count = rows.filter((row) => normalizeEquipmentNameKey(row[FIELD_KEYS.equipmentName]) === key).length;
    return `${label} (×${count})`;
  });

  if (summaries.length === 1) {
    return `Duplicate equipment name: ${summaries[0]}. Highlighted rows share the same name — rename or remove one before export.`;
  }

  const preview = summaries.slice(0, 4).join(", ");
  const suffix = summaries.length > 4 ? `, and ${summaries.length - 4} more` : "";
  return `${summaries.length} duplicate equipment names found: ${preview}${suffix}. Highlighted rows share the same name — rename or remove extras before export.`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
