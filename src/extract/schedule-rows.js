const ATTRIBUTE_ROW_LABELS = new Set([
  "drawing tag",
  "tag",
  "tag name",
  "area served",
  "equip tag",
  "unit tag",
  "mark",
  "manufacturer",
  "model",
  "refrigerant",
  "cooling performance",
  "heating performance",
  "supply fan",
  "electrical",
  "accessories",
  "remarks",
  "notes",
  "description",
  "type",
  "fuel",
  "drive",
  "seer",
  "mca",
  "mop",
  "supply fan cfm",
  "outside air, cfm",
  "outside air cfm",
  "nominal size, tons",
  "nominal size tons",
  "gas pressure, psi",
  "input, mbh",
  "intput, mbh",
  "output, mbh",
  "ext. static press., in wg.",
  "ext static press in wg",
  "volts/phase/cycles",
  "volts phase cycles",
  "hot gas reheat",
  "air handler",
  "heat pump",
]);

const ATTRIBUTE_KEYWORD_PATTERN =
  /\b(CFM|MBH|PSI|SEER|VOLTS|PHASE|CYCLES|TONS|WG|PERFORMANCE|MANUFACTURER|REFRIGERANT|DAMPER|FILTER)\b/i;

const TAG_PREFIX_RULES = [
  { pattern: /^RTU[-\s_]?\d/i, type: "Rooftop Unit" },
  { pattern: /^DOAS[-\s_]?\d/i, type: "Outside Air Unit" },
  { pattern: /^OAU[-\s_]?\d/i, type: "Outside Air Unit" },
  { pattern: /^HP[-\s_]?[A-Z]?[-\s_]?\d/i, type: "Split System Heat Pump" },
  { pattern: /^FC[-\s_]?[A-Z]?[-\s_]?\d/i, type: "Split System Heat Pump" },
  { pattern: /^AHU[-\s_]?\d/i, type: "Air Handling Unit" },
  { pattern: /^FCU[-\s_]?\d/i, type: "Fan Coil Unit" },
  { pattern: /^VAV[-\s_]?\d/i, type: "VAV Box" },
  { pattern: /^TAB[-\s_]?\d/i, type: "Terminal Air Box" },
  { pattern: /^EF[-\s_]?\d/i, type: "Exhaust Fan" },
  { pattern: /^SF[-\s_]?\d/i, type: "Supply Fan" },
  { pattern: /^MAU[-\s_]?\d/i, type: "Makeup Air Unit" },
  { pattern: /^CH[-\s_]?\d/i, type: "Chiller" },
];

const GENERIC_TAG_PATTERN = /^[A-Z]{2,6}[-\s_]?[A-Z]?[-\s_]?\d+[A-Z]?$/i;

const NUMERIC_FAMILY_PATTERN = /^(RTU|DOAS|OAU|AHU|FCU|VAV|TAB|EF|SF|MAU)-?(\d+)$/i;

function normalizeLabel(name) {
  return String(name ?? "")
    .trim()
    .toLowerCase()
    .replace(/[.,]/g, "")
    .replace(/\s+/g, " ");
}

export function normalizeEquipmentNameKey(name) {
  return String(name ?? "").trim().toLowerCase();
}

export function isAttributeRowLabel(name) {
  const norm = normalizeLabel(name);
  if (!norm) {
    return true;
  }
  if (ATTRIBUTE_ROW_LABELS.has(norm)) {
    return true;
  }
  if (/performance$/.test(norm)) {
    return true;
  }
  if (ATTRIBUTE_KEYWORD_PATTERN.test(norm) && !/\d/.test(norm)) {
    return true;
  }
  return false;
}

export function inferEquipmentTypeFromTag(name, fallbackType = "") {
  const trimmed = String(name ?? "").trim();
  for (const rule of TAG_PREFIX_RULES) {
    if (rule.pattern.test(trimmed)) {
      return rule.type;
    }
  }
  return String(fallbackType ?? "").trim();
}

export function looksLikeEquipmentTag(name) {
  const trimmed = String(name ?? "").trim();
  if (!trimmed || trimmed.length > 24) {
    return false;
  }
  if (isAttributeRowLabel(trimmed)) {
    return false;
  }
  if (ATTRIBUTE_KEYWORD_PATTERN.test(trimmed) && !GENERIC_TAG_PATTERN.test(trimmed)) {
    return false;
  }

  for (const rule of TAG_PREFIX_RULES) {
    if (rule.pattern.test(trimmed)) {
      return true;
    }
  }

  if (GENERIC_TAG_PATTERN.test(trimmed)) {
    return true;
  }

  if (!/\d/.test(trimmed)) {
    return false;
  }

  if (trimmed.length > 12 || /\s/.test(trimmed)) {
    return false;
  }

  return /^[A-Z0-9][-A-Z0-9]*$/i.test(trimmed);
}

export function parseNumericTagFamily(name) {
  const trimmed = String(name ?? "").trim();
  const match = trimmed.match(NUMERIC_FAMILY_PATTERN);
  if (!match) {
    return null;
  }
  return {
    family: match[1].toLowerCase(),
    number: Number.parseInt(match[2], 10),
    key: normalizeEquipmentNameKey(trimmed),
  };
}

function passCountForTag(tagPasses, key) {
  return tagPasses?.get(key)?.size ?? 0;
}

function passesForTag(tagPasses, key) {
  return tagPasses?.get(key) ?? new Set();
}

export function dropFullPageOnlyTags(rows, tagPasses, { fullPagePassId = "full", usedTilePasses = false } = {}) {
  if (!usedTilePasses || !tagPasses?.size) {
    return { rows, droppedCount: 0 };
  }

  const kept = [];
  let droppedCount = 0;

  for (const row of rows) {
    const key = normalizeEquipmentNameKey(row.equipment_name);
    const passes = passesForTag(tagPasses, key);
    if (passes.size === 1 && passes.has(fullPagePassId)) {
      droppedCount += 1;
      continue;
    }
    kept.push(row);
  }

  return { rows: kept, droppedCount };
}

export function trimSequentialHallucinations(rows, tagPasses) {
  if (!rows.length) {
    return { rows, droppedCount: 0 };
  }

  const grouped = new Map();
  for (const row of rows) {
    const parsed = parseNumericTagFamily(row.equipment_name);
    if (!parsed) {
      continue;
    }
    if (!grouped.has(parsed.family)) {
      grouped.set(parsed.family, []);
    }
    grouped.get(parsed.family).push({
      ...parsed,
      row,
      passCount: passCountForTag(tagPasses, parsed.key),
    });
  }

  const dropKeys = new Set();

  for (const entries of grouped.values()) {
    entries.sort((left, right) => left.number - right.number);
    const numbers = entries.map((entry) => entry.number);
    const hasLowRun = [1, 2, 3, 4, 5].filter((num) => numbers.includes(num)).length >= 4;
    if (!hasLowRun) {
      continue;
    }

    const anchorEntries = entries.filter((entry) => entry.number <= 5);
    const anchorPassCounts = anchorEntries.map((entry) => entry.passCount);
    const anchorMaxPasses = anchorPassCounts.length ? Math.max(...anchorPassCounts) : 0;

    for (const entry of entries) {
      if (entry.number <= 5) {
        continue;
      }
      if (entry.passCount < Math.max(2, anchorMaxPasses)) {
        dropKeys.add(entry.key);
      }
    }
  }

  if (!dropKeys.size) {
    return { rows, droppedCount: 0 };
  }

  const kept = rows.filter((row) => !dropKeys.has(normalizeEquipmentNameKey(row.equipment_name)));
  return { rows: kept, droppedCount: dropKeys.size };
}

export function deduplicateRows(rows) {
  const seen = new Set();
  const result = [];
  for (const row of rows) {
    const key = normalizeEquipmentNameKey(row.equipment_name);
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(row);
  }
  return result;
}

export function sanitizeExtractedRows(rows) {
  const sanitized = [];
  let droppedCount = 0;

  for (const row of rows) {
    const name = String(row?.equipment_name ?? "").trim();
    if (!name) {
      continue;
    }

    if (!looksLikeEquipmentTag(name)) {
      droppedCount += 1;
      continue;
    }

    const inferredType = inferEquipmentTypeFromTag(name, row.equipment_type);
    sanitized.push({
      equipment_name: name,
      equipment_type: inferredType || row.equipment_type || "",
      discipline: String(row?.discipline ?? "").trim() || "Mechanical",
    });
  }

  return { rows: sanitized, droppedCount };
}

export function mergeExtractedRows(rows, { tagPasses, usedTilePasses = false, fullPagePassId = "full" } = {}) {
  const notes = [];
  let working = deduplicateRows(rows);

  const fullPageOnly = dropFullPageOnlyTags(working, tagPasses, { fullPagePassId, usedTilePasses });
  working = fullPageOnly.rows;
  if (fullPageOnly.droppedCount > 0) {
    notes.push(`Removed ${fullPageOnly.droppedCount} tag(s) found only on the full-page pass.`);
  }

  const sequential = trimSequentialHallucinations(working, tagPasses);
  working = sequential.rows;
  if (sequential.droppedCount > 0) {
    notes.push(`Removed ${sequential.droppedCount} likely invented sequential tag(s).`);
  }

  return { rows: working, notes };
}
