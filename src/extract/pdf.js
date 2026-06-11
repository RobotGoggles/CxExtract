import {
  PDF_FULL_PAGE_PASS_ID,
  PDF_MAX_PAGES,
  PDF_RENDER_SCALE,
  PDF_TILE_PASSES,
} from "../config.js";
import { mergeExtractedRows, normalizeEquipmentNameKey } from "./schedule-rows.js";
import { extractEquipmentFromImage } from "./vision.js";

function ensurePdfJs() {
  if (!window.pdfjsLib) {
    throw new Error("pdf.js did not load. Check your network connection.");
  }
  return window.pdfjsLib;
}

function cropTileDataUrl(sourceCanvas, viewport, tile) {
  const x0 = Math.floor(tile.x0 * viewport.width);
  const y0 = Math.floor(tile.y0 * viewport.height);
  const x1 = Math.ceil(tile.x1 * viewport.width);
  const y1 = Math.ceil(tile.y1 * viewport.height);
  const width = Math.max(1, x1 - x0);
  const height = Math.max(1, y1 - y0);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(sourceCanvas, x0, y0, width, height, 0, 0, width, height);
  return canvas.toDataURL("image/png");
}

async function renderPagePasses(page, pageNum, onProgress = () => {}) {
  const viewport = page.getViewport({ scale: PDF_RENDER_SCALE });
  const passes = [];

  onProgress(`Rendering PDF page ${pageNum} (full)...`, 0);
  const fullCanvas = document.createElement("canvas");
  fullCanvas.width = Math.ceil(viewport.width);
  fullCanvas.height = Math.ceil(viewport.height);
  const fullContext = fullCanvas.getContext("2d", { willReadFrequently: true });
  await page.render({ canvasContext: fullContext, viewport }).promise;
  passes.push({
    id: PDF_FULL_PAGE_PASS_ID,
    dataUrl: fullCanvas.toDataURL("image/png"),
    label: "full page",
  });

  for (let index = 0; index < PDF_TILE_PASSES.length; index += 1) {
    const tile = PDF_TILE_PASSES[index];
    onProgress(`Rendering PDF page ${pageNum} (${tile.id})...`, (index + 1) / (PDF_TILE_PASSES.length + 1));
    passes.push({
      id: tile.id,
      dataUrl: cropTileDataUrl(fullCanvas, viewport, tile),
      label: tile.id,
    });
  }

  return passes;
}

export async function extractEquipmentFromPdf({ arrayBuffer, filename, apiKey, model, onProgress = () => {} }) {
  const pdfjs = ensurePdfJs();
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
  const pageCount = Math.min(pdf.numPages, PDF_MAX_PAGES);

  const notes = [];
  if (pdf.numPages > PDF_MAX_PAGES) {
    notes.push(`Only the first ${PDF_MAX_PAGES} of ${pdf.numPages} pages were processed.`);
  }

  const allRows = [];
  const tagPasses = new Map();
  const passTotal = pageCount * (PDF_TILE_PASSES.length + 1);
  let passIndex = 0;

  for (let pageNum = 1; pageNum <= pageCount; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    const passes = await renderPagePasses(page, pageNum, (label) => {
      onProgress(label, (passIndex / passTotal) * 0.35);
    });

    for (const pass of passes) {
      const pageLabel = `${filename} (page ${pageNum}, ${pass.label})`;
      const base = 0.35 + (passIndex / passTotal) * 0.6;

      const result = await extractEquipmentFromImage({
        apiKey,
        model,
        imageDataUrl: pass.dataUrl,
        filename: pageLabel,
        passId: pass.id,
        onProgress: (label, progress) => {
          onProgress(`${pass.label}: ${label}`, base + progress * (0.6 / passTotal));
        },
      });

      if (result.notes.length) {
        notes.push(...result.notes.map((note) => `Page ${pageNum} (${pass.label}): ${note}`));
      }

      for (const row of result.rows) {
        allRows.push(row);
        const key = normalizeEquipmentNameKey(row.equipment_name);
        if (!tagPasses.has(key)) {
          tagPasses.set(key, new Set());
        }
        tagPasses.get(key).add(pass.id);
      }

      passIndex += 1;
    }
  }

  const merged = mergeExtractedRows(allRows, {
    tagPasses,
    usedTilePasses: true,
    fullPagePassId: PDF_FULL_PAGE_PASS_ID,
  });

  notes.push(...merged.notes);
  onProgress("PDF extraction complete.", 1);
  return { rows: merged.rows, notes, pageCount };
}
