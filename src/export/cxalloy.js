import { CXALLOY_HEADERS, FIELD_KEYS } from "../config.js";

function rowToExportValues(row) {
  return [
    String(row[FIELD_KEYS.equipmentName] ?? "").trim(),
    String(row[FIELD_KEYS.equipmentType] ?? "").trim(),
    String(row[FIELD_KEYS.discipline] ?? "").trim(),
  ];
}

export function buildCsvContent(rows) {
  const lines = [CXALLOY_HEADERS.join(",")];
  for (const row of rows) {
    const values = rowToExportValues(row).map((value) => {
      const escaped = value.replace(/"/g, '""');
      return /[",\n]/.test(escaped) ? `"${escaped}"` : escaped;
    });
    lines.push(values.join(","));
  }
  return `\uFEFF${lines.join("\n")}`;
}

export function buildXlsxBlob(rows) {
  if (!window.XLSX) {
    throw new Error("SheetJS did not load. Check your network connection.");
  }

  const data = [CXALLOY_HEADERS, ...rows.map(rowToExportValues)];
  const worksheet = window.XLSX.utils.aoa_to_sheet(data);
  const workbook = window.XLSX.utils.book_new();
  window.XLSX.utils.book_append_sheet(workbook, worksheet, "Equipment");
  const arrayBuffer = window.XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  return new Blob([arrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export function downloadFile({ filename, blob, mimeType }) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function downloadCsv(rows) {
  const content = buildCsvContent(rows);
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  downloadFile({ filename: "cxalloy-equipment-import.csv", blob });
}

export function downloadXlsx(rows) {
  const blob = buildXlsxBlob(rows);
  downloadFile({ filename: "cxalloy-equipment-import.xlsx", blob });
}
