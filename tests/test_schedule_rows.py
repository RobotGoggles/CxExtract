import subprocess
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
TEST_SCRIPT = """
import assert from "node:assert/strict";
import {
  isAttributeRowLabel,
  looksLikeEquipmentTag,
  inferEquipmentTypeFromTag,
  sanitizeExtractedRows,
  mergeExtractedRows,
} from "../src/extract/schedule-rows.js";

assert.equal(isAttributeRowLabel("MANUFACTURER"), true);
assert.equal(isAttributeRowLabel("SUPPLY FAN CFM"), true);
assert.equal(isAttributeRowLabel("RTU-1"), false);

assert.equal(looksLikeEquipmentTag("RTU-1"), true);
assert.equal(looksLikeEquipmentTag("TAB-01"), true);
assert.equal(looksLikeEquipmentTag("TAB-32"), true);
assert.equal(looksLikeEquipmentTag("TAG NAME"), false);
assert.equal(inferEquipmentTypeFromTag("TAB-01", ""), "Terminal Air Box");
assert.equal(looksLikeEquipmentTag("DOAS-2"), true);
assert.equal(looksLikeEquipmentTag("HP-A3"), true);
assert.equal(looksLikeEquipmentTag("HP-S4"), true);
assert.equal(looksLikeEquipmentTag("MANUFACTURER"), false);
assert.equal(looksLikeEquipmentTag("SUPPLY FAN CFM"), false);
assert.equal(looksLikeEquipmentTag("SEER"), false);

assert.equal(inferEquipmentTypeFromTag("RTU-1", "Fan"), "Rooftop Unit");
assert.equal(inferEquipmentTypeFromTag("DOAS-1", ""), "Outside Air Unit");
assert.equal(inferEquipmentTypeFromTag("HP-B2", "Rooftop Unit"), "Split System Heat Pump");

const noisy = sanitizeExtractedRows([
  { equipment_name: "RTU-1", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
  { equipment_name: "MANUFACTURER", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
  { equipment_name: "SUPPLY FAN CFM", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
  { equipment_name: "HP-A1", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
  { equipment_name: "DOAS-2", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
]);

assert.equal(noisy.droppedCount, 2);
assert.equal(noisy.rows.length, 3);
assert.equal(noisy.rows[0].equipment_name, "RTU-1");
assert.equal(noisy.rows[1].equipment_name, "HP-A1");
assert.equal(noisy.rows[1].equipment_type, "Split System Heat Pump");
assert.equal(noisy.rows[2].equipment_type, "Outside Air Unit");

const merged = mergeExtractedRows(
  [
    { equipment_name: "RTU-1", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
    { equipment_name: "RTU-2", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
    { equipment_name: "RTU-3", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
    { equipment_name: "RTU-4", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
    { equipment_name: "RTU-5", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
    { equipment_name: "RTU-6", equipment_type: "Rooftop Unit", discipline: "Mechanical" },
    { equipment_name: "HP-F4", equipment_type: "Split System Heat Pump", discipline: "Mechanical" },
  ],
  {
    tagPasses: new Map([
      ["rtu-1", new Set(["full", "tile-tr"])],
      ["rtu-2", new Set(["full", "tile-tr"])],
      ["rtu-3", new Set(["full", "tile-tr"])],
      ["rtu-4", new Set(["full", "tile-tr"])],
      ["rtu-5", new Set(["full", "tile-tr"])],
      ["rtu-6", new Set(["full"])],
      ["hp-f4", new Set(["tile-tr", "tile-cr"])],
    ]),
    usedTilePasses: true,
  }
);

assert.equal(merged.rows.some((row) => row.equipment_name === "RTU-6"), false);
assert.equal(merged.rows.some((row) => row.equipment_name === "HP-F4"), true);

console.log("schedule-rows tests passed");
"""


class ScheduleRowsTests(unittest.TestCase):
    def test_schedule_row_sanitization(self):
        script_path = ROOT / "tests" / "_schedule_rows_check.mjs"
        script_path.write_text(TEST_SCRIPT, encoding="utf-8")
        try:
            try:
                completed = subprocess.run(
                    ["node", str(script_path)],
                    cwd=ROOT,
                    capture_output=True,
                    text=True,
                    check=False,
                )
            except FileNotFoundError:
                self.skipTest("node is not available")
        finally:
            script_path.unlink(missing_ok=True)
        self.assertEqual(
            completed.returncode,
            0,
            msg=completed.stderr or completed.stdout,
        )
        self.assertIn("schedule-rows tests passed", completed.stdout)


if __name__ == "__main__":
    unittest.main()
