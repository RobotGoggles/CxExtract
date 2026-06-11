import assert from "node:assert/strict";
import { parseSpreadsheet } from "../src/extract/spreadsheet.js";
import { buildCsvContent } from "../src/export/cxalloy.js";
import { deduplicateRows, getDuplicateEquipmentNameKeys } from "../src/extract/vision.js";
import {
  isAttributeRowLabel,
  looksLikeEquipmentTag,
  inferEquipmentTypeFromTag,
  mergeExtractedRows,
  sanitizeExtractedRows,
} from "../src/extract/schedule-rows.js";
import { FIELD_KEYS, SCHEDULE_TYPE_ABBREVS } from "../src/config.js";

function testCsvImport() {
  const csv = `Equipment Name,Equipment Type,Discipline
RTU1,Rooftop Unit,Mechanical
RTU2,Rooftop Unit,Mechanical
`;
  const result = parseSpreadsheet({
    filename: "equipment.csv",
    mimeType: "text/csv",
    arrayBuffer: new TextEncoder().encode(csv).buffer,
    textContent: csv,
  });

  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].equipment_name, "RTU1");
  assert.equal(result.rows[0].equipment_type, "Rooftop Unit");
  assert.equal(result.rows[0].discipline, "Mechanical");
  console.log("✓ CSV import");
}

function testCsvExport() {
  const content = buildCsvContent([
    {
      [FIELD_KEYS.equipmentName]: "RTU-1",
      [FIELD_KEYS.equipmentType]: "Rooftop Unit",
      [FIELD_KEYS.discipline]: "Mechanical",
    },
  ]);

  assert.ok(content.includes("Equipment Name (REQUIRED)"));
  assert.ok(content.includes("RTU-1"));
  console.log("✓ CSV export");
}

function testDeduplicateRows() {
  const rows = deduplicateRows([
    { equipment_name: "RTU1", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
    { equipment_name: "rtu1", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
    { equipment_name: "RTU2", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
  ]);
  assert.equal(rows.length, 2);
  console.log("✓ Row deduplication");
}

function testDuplicateEquipmentNameKeys() {
  const keys = getDuplicateEquipmentNameKeys([
    { equipment_name: "RTU1", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
    { equipment_name: "rtu1", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
    { equipment_name: "HP-1", equipment_type: "Split System Heat Pump", discipline: "Mechanical" },
    { equipment_name: "HP-2", equipment_type: "Split System Heat Pump", discipline: "Mechanical" },
  ]);
  assert.equal(keys.size, 1);
  assert.ok(keys.has("rtu1"));
  console.log("✓ Duplicate equipment name detection");
}

function testScheduleRowSanitization() {
  assert.equal(isAttributeRowLabel("MANUFACTURER"), true);
  assert.equal(looksLikeEquipmentTag("RTU-1"), true);
  assert.equal(looksLikeEquipmentTag("TAB-01"), true);
  assert.equal(looksLikeEquipmentTag("TAB-32"), true);
  assert.equal(looksLikeEquipmentTag("MANUFACTURER"), false);
  assert.equal(looksLikeEquipmentTag("TAG NAME"), false);
  assert.equal(inferEquipmentTypeFromTag("HP-A1", "Rooftop Unit"), "Split System Heat Pump");
  assert.equal(inferEquipmentTypeFromTag("TAB-01", ""), "Terminal Air Box");

  const result = sanitizeExtractedRows([
    { equipment_name: "RTU-1", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
    { equipment_name: "MCA", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
    { equipment_name: "DOAS-1", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
  ]);

  assert.equal(result.droppedCount, 1);
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[1].equipment_type, "Outside Air Unit");
  console.log("✓ Schedule row sanitization");
}

function testMergeExtractedRows() {
  const rows = [
    { equipment_name: "RTU-1", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
    { equipment_name: "RTU-5", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
    { equipment_name: "RTU-6", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
    { equipment_name: "DOAS-1", equipment_type: "Outside Air Unit", discipline: "Mechanical" },
  ];

  const tagPasses = new Map([
    ["rtu-1", new Set(["full", "tile-tr"])],
    ["rtu-5", new Set(["full", "tile-tr"])],
    ["rtu-6", new Set(["full"])],
    ["doas-1", new Set(["tile-cl"])],
  ]);

  const merged = mergeExtractedRows(rows, { tagPasses, usedTilePasses: true });
  assert.equal(merged.rows.some((row) => row.equipment_name === "RTU-6"), false);
  assert.equal(merged.rows.some((row) => row.equipment_name === "DOAS-1"), true);
  console.log("✓ Merge extracted rows");
}

function testScheduleTypeAbbrevs() {
  assert.equal(SCHEDULE_TYPE_ABBREVS.doas, "Outside Air Unit");
  assert.equal(SCHEDULE_TYPE_ABBREVS.hp, "Split System Heat Pump");
  assert.equal(SCHEDULE_TYPE_ABBREVS.rtu, "Rooftop Unit");
  console.log("✓ Schedule type abbreviations");
}

testCsvImport();
testCsvExport();
testDeduplicateRows();
testDuplicateEquipmentNameKeys();
testScheduleRowSanitization();
testMergeExtractedRows();
testScheduleTypeAbbrevs();
console.log("All unit tests passed.");
