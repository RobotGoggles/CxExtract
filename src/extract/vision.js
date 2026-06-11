import { callOpenAi } from "../api/openai.js";
import { SCHEDULE_TYPE_ABBREVS } from "../config.js";
import {
  deduplicateRows,
  normalizeEquipmentNameKey,
  sanitizeExtractedRows,
} from "./schedule-rows.js";

export { deduplicateRows, normalizeEquipmentNameKey };

const SCHEDULE_ABBREVS_TEXT = Object.entries(SCHEDULE_TYPE_ABBREVS)
  .map(([abbrev, label]) => `${abbrev.toUpperCase()} → ${label}`)
  .join(", ");

const SYSTEM_PROMPT = `You extract equipment rows from construction MEP schedule tables in drawings and screenshots.

Critical — scan the ENTIRE image:
- A single drawing sheet often contains MULTIPLE equipment schedule tables (e.g. RTU SCHEDULE, OUTSIDE AIR UNIT SCHEDULE, SPLIT SYSTEM HEAT PUMP SCHEDULE - AREA A, SPLIT SYSTEM HEAT PUMP SCHEDULE - AREA B, AHU SCHEDULE).
- Extract from EVERY equipment schedule table on the page. Do not stop after the first table you find.
- If the same schedule type appears more than once (e.g. Area A and Area B), extract tags from each table separately.

Rules:
- Find equipment SCHEDULE TABLES only. Ignore title blocks, legends, general notes, keyplans, drawing indexes, floor plans, and loose drawing annotations.
- Skip non-equipment schedules such as air distribution / diffuser / grille schedules unless they list distinct tagged mechanical units.
Standard (non-transposed) schedule parsing (CRITICAL):
- Equipment tags are in the first column (TAG NAME, TAG, DRAWING TAG, or MARK).
- Emit ONE row per data row in the table — NOT one row per column header.
- Use only the tag column value as equipment_name. NEVER use AREA SERVED, CFM, WEIGHT, MANUFACTURE, or other data columns.
- TERMINAL AIR BOX SCHEDULE, VAV SCHEDULE, and similar row-based tables: extract every tag (e.g. TAB-01, TAB-03, VAV-1) from the tag column.

Transposed schedule parsing (CRITICAL):
- In transposed tables, equipment units are COLUMN headers OR tag values in TAG / DRAWING TAG rows.
- Row labels in the left column (MANUFACTURER, MODEL, SUPPLY FAN CFM, SEER, MCA, ACCESSORIES, COOLING PERFORMANCE, etc.) are ATTRIBUTE NAMES — NEVER use them as equipment_name.
- Do NOT emit one row per attribute row. A table with 5 unit columns and 20 attribute rows yields exactly 5 equipment rows.
- NEVER emit equipment_name values like "MANUFACTURER", "MODEL", "COOLING PERFORMANCE", "SUPPLY FAN CFM", "MCA", or "SEER".

Split system heat pump schedules (CRITICAL):
- Each column may contain TWO equipment tags in different rows of the SAME column:
  - Indoor air handler near the top (FC-F4, FC-S1, FC-G2, etc.)
  - Outdoor heat pump lower in the column (HP-F4, HP-S1, HP-G2, HP-F3, etc.)
- Emit BOTH the FC tag and the HP tag as separate equipment rows from every column.
- Do not stop after reading only the first tag in each column.

Do not invent tags:
- Only return tags you can clearly read in the image. If unsure, omit rather than guess.
- Never continue a numbered sequence beyond what is visible. If columns show RTU-1 through RTU-5, do NOT add RTU-6, RTU-7, etc.
- Never extrapolate hidden units from accessory lists or numbered notes.

Naming and typing:
- Use only real drawing tags as equipment_name. Preserve hyphens and numbering exactly as shown (e.g. RTU-1, DOAS-2, HP-F4, HP-S3, FC-G2).
- Infer equipment_type from the schedule title and tag prefix. Known mappings: ${SCHEDULE_ABBREVS_TEXT}.
  - "OUTSIDE AIR UNIT SCHEDULE" or tags starting with DOAS → Outside Air Unit
  - "SPLIT SYSTEM HEAT PUMP SCHEDULE" or tags starting with HP- or FC- → Split System Heat Pump
  - "RTU SCHEDULE" or tags starting with RTU → Rooftop Unit
  - "TERMINAL AIR BOX SCHEDULE" or tags starting with TAB → Terminal Air Box
  - "VAV SCHEDULE" or tags starting with VAV → VAV Box
- Default discipline to "Mechanical" for HVAC equipment unless clearly otherwise.
- Do not invent equipment that is not in a schedule table.
- Leave fields blank only when truly missing.

Examples:

WRONG (do not do this — these are attribute row labels, not units):
[{"equipment_name":"MANUFACTURER","equipment_type":"Rooftop Unit","discipline":"Mechanical"},
 {"equipment_name":"SUPPLY FAN CFM","equipment_type":"Rooftop Unit","discipline":"Mechanical"}]

CORRECT — standard TERMINAL AIR BOX SCHEDULE (one row per TAB in TAG NAME column):
[{"equipment_name":"TAB-01","equipment_type":"Terminal Air Box","discipline":"Mechanical"},
 {"equipment_name":"TAB-03","equipment_type":"Terminal Air Box","discipline":"Mechanical"},
 {"equipment_name":"TAB-32","equipment_type":"Terminal Air Box","discipline":"Mechanical"}]

CORRECT — transposed RTU SCHEDULE (columns RTU-1–RTU-5 only):
[{"equipment_name":"RTU-1","equipment_type":"Rooftop Unit","discipline":"Mechanical"},
 {"equipment_name":"RTU-2","equipment_type":"Rooftop Unit","discipline":"Mechanical"},
 {"equipment_name":"RTU-3","equipment_type":"Rooftop Unit","discipline":"Mechanical"},
 {"equipment_name":"RTU-4","equipment_type":"Rooftop Unit","discipline":"Mechanical"},
 {"equipment_name":"RTU-5","equipment_type":"Rooftop Unit","discipline":"Mechanical"}]

CORRECT — transposed OUTSIDE AIR UNIT SCHEDULE (columns DOAS-1, DOAS-2):
[{"equipment_name":"DOAS-1","equipment_type":"Outside Air Unit","discipline":"Mechanical"},
 {"equipment_name":"DOAS-2","equipment_type":"Outside Air Unit","discipline":"Mechanical"}]

CORRECT — split system column with FC-S1 (indoor) and HP-S1 (outdoor) in the same column:
[{"equipment_name":"FC-S1","equipment_type":"Split System Heat Pump","discipline":"Mechanical"},
 {"equipment_name":"HP-S1","equipment_type":"Split System Heat Pump","discipline":"Mechanical"}]

CORRECT — SPLIT SYSTEM HEAT PUMP SCHEDULE - AREA A and AREA B on the same sheet — return ALL FC and HP tags from BOTH tables (e.g. FC-F4, HP-F4, FC-G2, HP-G2, HP-S3).`;

const RESPONSE_SCHEMA = {
  name: "equipment_schedule",
  strict: true,
  schema: {
    type: "object",
    properties: {
      rows: {
        type: "array",
        items: {
          type: "object",
          properties: {
            equipment_name: { type: "string" },
            equipment_type: { type: "string" },
            discipline: { type: "string" },
          },
          required: ["equipment_name", "equipment_type", "discipline"],
          additionalProperties: false,
        },
      },
    },
    required: ["rows"],
    additionalProperties: false,
  },
};

function normalizeRow(row) {
  return {
    equipment_name: String(row?.equipment_name ?? "").trim(),
    equipment_type: String(row?.equipment_type ?? "").trim(),
    discipline: String(row?.discipline ?? "").trim(),
  };
}

function parseResponseContent(content) {
  const parsed = JSON.parse(content);
  const rows = Array.isArray(parsed?.rows) ? parsed.rows : [];
  const normalized = rows.map(normalizeRow).filter((row) => row.equipment_name);
  return sanitizeExtractedRows(normalized);
}

function buildUserText({ filename, passId }) {
  const isTilePass = passId && passId.startsWith("tile-");
  const tileHint = isTilePass
    ? "This image is a cropped region of a mechanical schedule sheet. Extract every equipment schedule table visible in this crop. "
    : "";

  const base =
    "Extract equipment from every mechanical equipment schedule table visible. Include RTU, outside air/DOAS, split system heat pump, terminal air box (TAB), and VAV tables. " +
    "For row-based tables, return one row per unit from the TAG NAME / TAG column (e.g. TAB-01, TAB-03). " +
    "For transposed tables, return only real drawing tags (RTU-1, DOAS-2, HP-F4, FC-S1) — never attribute row labels. " +
    "For split system schedules, return BOTH FC indoor tags and HP outdoor tags from each column. " +
    "Do not invent tags beyond what is visible.";

  if (filename) {
    return `${tileHint}${base} Source: ${filename}.`;
  }
  return `${tileHint}${base}`;
}

export async function extractEquipmentFromImage({
  apiKey,
  model,
  imageDataUrl,
  filename,
  passId,
  onProgress = () => {},
}) {
  if (!apiKey) {
    throw new Error("OpenAI API key is required for image and PDF extraction.");
  }
  onProgress("Sending image to OpenAI...", 0.2);

  const userText = buildUserText({ filename, passId });

  const body = {
    model,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: [
          { type: "text", text: userText },
          { type: "image_url", image_url: { url: imageDataUrl, detail: "high" } },
        ],
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: RESPONSE_SCHEMA,
    },
    temperature: 0,
  };

  let payload;
  try {
    payload = await callOpenAi({ apiKey, body });
  } catch (error) {
    throw new Error(`OpenAI request failed: ${error.message}`);
  }

  onProgress("Parsing OpenAI response...", 0.85);

  const content = payload?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("OpenAI returned an empty response.");
  }

  try {
    const { rows, droppedCount } = parseResponseContent(content);
    const notes = [];
    if (droppedCount > 0) {
      notes.push(`Removed ${droppedCount} attribute row(s) that were not equipment tags.`);
    }
    if (!rows.length) {
      notes.push("No equipment rows found in image.");
    }
    onProgress("Extraction complete.", 1);
    return { rows, notes };
  } catch (error) {
    throw new Error(`Failed to parse equipment rows: ${error.message}`);
  }
}

export function getDuplicateEquipmentNameKeys(rows) {
  const counts = new Map();
  for (const row of rows) {
    const key = normalizeEquipmentNameKey(row.equipment_name);
    if (!key) {
      continue;
    }
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  const duplicates = new Set();
  for (const [key, count] of counts) {
    if (count > 1) {
      duplicates.add(key);
    }
  }
  return duplicates;
}
