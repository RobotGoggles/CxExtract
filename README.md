# CxAlloy Schedule Import

Browser-only web app that extracts equipment from MEP schedule PDFs and images using **OpenAI vision only**, lets you review rows, and exports a CxAlloy-ready Excel or CSV file.

## Run locally

```bash
python3 -m http.server 8000
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000).

Do not open `index.html` directly with `file://` — module imports will fail.

## Setup

1. Enter your OpenAI API key in Step 1.
2. Click **Test key** to verify (required before PDF/image upload).
3. Upload a schedule PDF, image, CSV, or XLSX.
4. Review equipment rows and download XLSX or CSV for CxAlloy import.

## Supported files

| Type | Method |
|------|--------|
| PDF | Rendered at high resolution, sent to OpenAI vision |
| PNG, JPG, WEBP, GIF | OpenAI vision |
| CSV, XLSX | Direct column mapping (no API key needed) |

There is no local OCR fallback. PDFs and images require a working OpenAI API key.

## Export format

- `Equipment Name (REQUIRED)`
- `Equipment Type`
- `Discipline`

## Privacy

Your OpenAI API key and draft equipment rows are stored in your browser's localStorage. PDF/image content is sent directly to OpenAI when you upload scans.

## Tests

```bash
python3 -m unittest discover -s tests -v
```

Sample files are in `samples/`:

- `rtu-schedule.csv` — spreadsheet test (no API key)
- `1pageSchedule.pdf` — drawing PDF for vision testing

## Project structure

```
index.html
styles.css
src/
  app.js
  config.js
  api/openai.js
  extract/
    pdf.js
    vision.js
    spreadsheet.js
  export/cxalloy.js
  ui/
    settings.js
    review-table.js
```
