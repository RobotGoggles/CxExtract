import { FIELD_KEYS, HEADER_ALIASES } from "../config.js";

function normalizeHeader(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function detectField(header) {
  const normalized = normalizeHeader(header);
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    if (aliases.includes(normalized)) {
      return field;
    }
  }
  return null;
}

function mapHeaders(headers) {
  const mapping = {};
  headers.forEach((header, index) => {
    const field = detectField(header);
    if (field && mapping[field] === undefined) {
      mapping[field] = index;
    }
  });
  return mapping;
}

function rowFromCells(cells, mapping) {
  const nameIdx = mapping[FIELD_KEYS.equipmentName];
  if (nameIdx === undefined) {
    return null;
  }
  const equipmentName = String(cells[nameIdx] ?? "").trim();
  if (!equipmentName) {
    return null;
  }
  const typeIdx = mapping[FIELD_KEYS.equipmentType];
  const disciplineIdx = mapping[FIELD_KEYS.discipline];
  return {
    equipment_name: equipmentName,
    equipment_type: typeIdx !== undefined ? String(cells[typeIdx] ?? "").trim() : "",
    discipline: disciplineIdx !== undefined ? String(cells[disciplineIdx] ?? "").trim() : "",
  };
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

function parseCsv(text) {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { rows: [], headers: [], mapping: {}, needsMapping: false };
  }

  const headers = parseCsvLine(lines[0]);
  const mapping = mapHeaders(headers);
  const rows = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cells = parseCsvLine(lines[i]);
    const row = rowFromCells(cells, mapping);
    if (row) {
      rows.push(row);
    }
  }

  return {
    rows,
    headers,
    mapping,
    needsMapping: mapping[FIELD_KEYS.equipmentName] === undefined,
  };
}

function parseXlsx(arrayBuffer) {
  if (!window.XLSX) {
    throw new Error("SheetJS did not load. Check your network connection.");
  }

  const workbook = window.XLSX.read(arrayBuffer, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    return { rows: [], headers: [], mapping: {}, needsMapping: false };
  }

  const sheet = workbook.Sheets[sheetName];
  const grid = window.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
  if (!grid.length) {
    return { rows: [], headers: [], mapping: {}, needsMapping: false };
  }

  const headers = grid[0].map((cell) => String(cell ?? "").trim());
  const mapping = mapHeaders(headers);
  const rows = [];

  for (let i = 1; i < grid.length; i += 1) {
    const cells = grid[i].map((cell) => String(cell ?? "").trim());
    if (!cells.some(Boolean)) {
      continue;
    }
    const row = rowFromCells(cells, mapping);
    if (row) {
      rows.push(row);
    }
  }

  return {
    rows,
    headers,
    mapping,
    needsMapping: mapping[FIELD_KEYS.equipmentName] === undefined,
  };
}

export function parseSpreadsheet({ filename, mimeType, arrayBuffer, textContent = "" }) {
  const lowerName = filename.toLowerCase();

  if (mimeType === "text/csv" || lowerName.endsWith(".csv")) {
    const text = textContent || new TextDecoder().decode(arrayBuffer);
    return { ...parseCsv(text), method: "spreadsheet" };
  }

  if (
    lowerName.endsWith(".xlsx") ||
    lowerName.endsWith(".xls") ||
    mimeType.includes("spreadsheet") ||
    mimeType.includes("excel")
  ) {
    return { ...parseXlsx(arrayBuffer), method: "spreadsheet" };
  }

  throw new Error(`Unsupported spreadsheet type: ${filename}`);
}

export function parseSpreadsheetWithMapping({ headers, gridRows, columnMapping }) {
  const mapping = {
    [FIELD_KEYS.equipmentName]: columnMapping.equipment_name,
    [FIELD_KEYS.equipmentType]: columnMapping.equipment_type,
    [FIELD_KEYS.discipline]: columnMapping.discipline,
  };

  const rows = [];
  for (const cells of gridRows) {
    const row = rowFromCells(cells, mapping);
    if (row) {
      rows.push(row);
    }
  }
  return rows;
}

export function gridFromSpreadsheetParse(result) {
  const headers = result.headers || [];
  const rows = [];
  if (!headers.length) {
    return { headers: [], rows: [] };
  }

  const mapping = result.mapping || {};
  const nameIdx = mapping[FIELD_KEYS.equipmentName];
  const typeIdx = mapping[FIELD_KEYS.equipmentType];
  const disciplineIdx = mapping[FIELD_KEYS.discipline];

  for (const row of result.rows) {
    const cells = headers.map((_, index) => {
      if (index === nameIdx) return row.equipment_name;
      if (index === typeIdx) return row.equipment_type;
      if (index === disciplineIdx) return row.discipline;
      return "";
    });
    rows.push(cells);
  }

  return { headers, rows };
}
