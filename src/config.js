export const STORAGE_KEYS = {
  settings: "cxalloy-v2-settings",
  draft: "cxalloy-v2-draft",
};

export const DEFAULT_MODEL = "gpt-4o";

export const OPENAI_MODELS = [
  { id: "gpt-4o", label: "GPT-4o (recommended)" },
  { id: "gpt-4o-mini", label: "GPT-4o Mini" },
  { id: "gpt-4.1", label: "GPT-4.1" },
  { id: "gpt-4.1-mini", label: "GPT-4.1 Mini" },
  { id: "gpt-4-turbo", label: "GPT-4 Turbo" },
  { id: "o4-mini", label: "o4-mini" },
];

export const CXALLOY_HEADERS = [
  "Equipment Name (REQUIRED)",
  "Equipment Type",
  "Discipline",
];

export const FIELD_KEYS = {
  equipmentName: "equipment_name",
  equipmentType: "equipment_type",
  discipline: "discipline",
};

/** CxAlloy discipline names for review-table dropdown. */
export const DISCIPLINE_OPTIONS = [
  "Architectural",
  "Controls",
  "Electrical",
  "Envelope",
  "Fire Alarm",
  "Fire Protection",
  "Food Service",
  "Fuel Distribution",
  "Lighting",
  "Mechanical",
  "Plumbing",
  "Security",
  "Vertical Transportation",
];

export const HEADER_ALIASES = {
  equipment_name: [
    "equipment name",
    "equipment name (required)",
    "equipment",
    "name",
    "tag",
    "drawing tag",
    "equip tag",
    "unit tag",
    "mark",
  ],
  equipment_type: ["equipment type", "type", "category"],
  discipline: ["discipline", "system", "trade"],
};

export const SCHEDULE_TYPE_ABBREVS = {
  rtu: "Rooftop Unit",
  ahu: "Air Handling Unit",
  fcu: "Fan Coil Unit",
  vav: "VAV Box",
  tab: "Terminal Air Box",
  ef: "Exhaust Fan",
  sf: "Supply Fan",
  mau: "Makeup Air Unit",
  maau: "Makeup Air Unit",
  doas: "Outside Air Unit",
  oau: "Outside Air Unit",
  oa: "Outside Air Unit",
  hp: "Split System Heat Pump",
  sshp: "Split System Heat Pump",
  ch: "Chiller",
  boiler: "Boiler",
  pump: "Pump",
  fan: "Fan",
};

export const PDF_RENDER_SCALE = 3.0;
export const PDF_MAX_PAGES = 12;
export const PDF_FULL_PAGE_PASS_ID = "full";

/** Fractional page regions (0–1) with overlap for multi-pass PDF extraction. */
export const PDF_TILE_PASSES = [
  { id: "tile-tl", x0: 0, y0: 0, x1: 0.52, y1: 0.48 },
  { id: "tile-tr", x0: 0.42, y0: 0, x1: 1, y1: 0.48 },
  { id: "tile-cl", x0: 0, y0: 0.38, x1: 0.55, y1: 0.78 },
  { id: "tile-cr", x0: 0.38, y0: 0.38, x1: 1, y1: 0.78 },
  { id: "tile-bl", x0: 0, y0: 0.68, x1: 0.55, y1: 1 },
  { id: "tile-br", x0: 0.38, y0: 0.58, x1: 1, y1: 1 },
];

export const ACCEPTED_MIME_TYPES = {
  pdf: ["application/pdf"],
  image: ["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"],
  spreadsheet: [
    "text/csv",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ],
};

export const ACCEPTED_EXTENSIONS = [".pdf", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".csv", ".xlsx", ".xls"];
