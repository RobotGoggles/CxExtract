import csv
import io
import unittest


def parse_csv_rows(text):
    lines = [line for line in text.replace("\ufeff", "").splitlines() if line.strip()]
    if len(lines) < 2:
        return []

    reader = csv.reader(io.StringIO("\n".join(lines)))
    headers = [cell.strip().lower() for cell in next(reader)]

    def find_index(aliases):
        for alias in aliases:
            if alias in headers:
                return headers.index(alias)
        return None

    name_idx = find_index(["equipment name", "name", "tag", "drawing tag"])
    type_idx = find_index(["equipment type", "type"])
    discipline_idx = find_index(["discipline", "system"])

    rows = []
    for cells in reader:
        if name_idx is None or name_idx >= len(cells):
            continue
        name = cells[name_idx].strip()
        if not name:
            continue
        rows.append(
            {
                "equipment_name": name,
                "equipment_type": cells[type_idx].strip() if type_idx is not None and type_idx < len(cells) else "",
                "discipline": cells[discipline_idx].strip()
                if discipline_idx is not None and discipline_idx < len(cells)
                else "",
            }
        )
    return rows


class SpreadsheetTests(unittest.TestCase):
    def test_csv_import_rtu_rows(self):
        csv_text = """Equipment Name,Equipment Type,Discipline
RTU1,Rooftop Unit,Mechanical
RTU2,Rooftop Unit,Mechanical
RTU3,Rooftop Unit,Mechanical
RTU4,Rooftop Unit,Mechanical
RTU5,Rooftop Unit,Mechanical
"""
        rows = parse_csv_rows(csv_text)
        self.assertEqual(len(rows), 5)
        self.assertEqual(rows[0]["equipment_name"], "RTU1")
        self.assertEqual(rows[4]["equipment_name"], "RTU5")


if __name__ == "__main__":
    unittest.main()
