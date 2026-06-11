import { testOpenAiConnection } from "../api/openai.js";
import { DEFAULT_MODEL, OPENAI_MODELS, STORAGE_KEYS } from "../config.js";

export function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.settings);
    if (!raw) {
      return defaultSettings();
    }
    const parsed = JSON.parse(raw);
    return {
      apiKey: String(parsed.apiKey ?? ""),
      model: String(parsed.model ?? DEFAULT_MODEL),
      verified: Boolean(parsed.verified),
    };
  } catch {
    return defaultSettings();
  }
}

function defaultSettings() {
  return {
    apiKey: "",
    model: DEFAULT_MODEL,
    verified: false,
  };
}

export function saveSettings(settings) {
  localStorage.setItem(
    STORAGE_KEYS.settings,
    JSON.stringify({
      apiKey: settings.apiKey,
      model: settings.model,
      verified: settings.verified,
    })
  );
}

export function isVisionReady(settings) {
  return Boolean(settings.apiKey && settings.verified);
}

function populateModelSelect(select, selectedModel) {
  if (!select) return;
  const knownIds = new Set(OPENAI_MODELS.map((m) => m.id));
  select.innerHTML = "";

  for (const model of OPENAI_MODELS) {
    const option = document.createElement("option");
    option.value = model.id;
    option.textContent = model.label;
    select.appendChild(option);
  }

  if (selectedModel && !knownIds.has(selectedModel)) {
    const custom = document.createElement("option");
    custom.value = selectedModel;
    custom.textContent = selectedModel;
    select.appendChild(custom);
  }

  select.value = selectedModel || DEFAULT_MODEL;
}

export function bindSettingsUI({ elements, onChange }) {
  const settings = loadSettings();

  populateModelSelect(elements.model, settings.model);
  if (elements.apiKey) elements.apiKey.value = settings.apiKey;
  updateConnectionPill(elements.connectionPill, settings);
  updateModalStatus(elements.modalStatus, settings);

  function applySettings(next, modalMessage) {
    saveSettings(next);
    updateConnectionPill(elements.connectionPill, next);
    if (modalMessage) {
      const state = next.verified ? "ready" : next.apiKey ? "waiting" : "waiting";
      updateModalStatus(elements.modalStatus, next, state, modalMessage);
    } else {
      updateModalStatus(elements.modalStatus, next);
    }
    onChange(next);
    Object.assign(settings, next);
  }

  function openModal() {
    if (elements.modal) {
      elements.modal.hidden = false;
      document.body.classList.add("modal-open");
      elements.apiKey?.focus();
    }
  }

  function closeModal() {
    if (elements.modal) {
      elements.modal.hidden = true;
      document.body.classList.remove("modal-open");
    }
  }

  elements.connectionPill?.addEventListener("click", openModal);
  elements.modalClose?.addEventListener("click", closeModal);
  elements.modalBackdrop?.addEventListener("click", closeModal);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && elements.modal && !elements.modal.hidden) {
      closeModal();
    }
  });

  elements.saveButton?.addEventListener("click", () => {
    applySettings({
      apiKey: elements.apiKey?.value.trim() ?? "",
      model: elements.model?.value || DEFAULT_MODEL,
      verified: false,
    });
  });

  elements.clearButton?.addEventListener("click", () => {
    if (elements.apiKey) elements.apiKey.value = "";
    populateModelSelect(elements.model, DEFAULT_MODEL);
    applySettings({ apiKey: "", model: DEFAULT_MODEL, verified: false });
  });

  elements.testButton?.addEventListener("click", async () => {
    const apiKey = elements.apiKey?.value.trim() ?? "";
    const model = elements.model?.value || DEFAULT_MODEL;

    if (!apiKey) {
      updateModalStatus(elements.modalStatus, settings, "error", "Add an OpenAI API key first.");
      return;
    }

    updateModalStatus(elements.modalStatus, settings, "testing", "Testing connection...");
    elements.testButton.disabled = true;

    try {
      await testOpenAiConnection({ apiKey, model });
      applySettings({ apiKey, model, verified: true });
      updateModalStatus(elements.modalStatus, settings, "ready", "Connected");
    } catch (error) {
      applySettings({ apiKey, model, verified: false });
      updateModalStatus(elements.modalStatus, settings, "error", error.message);
    } finally {
      elements.testButton.disabled = false;
    }
  });

  return settings;
}

function updateConnectionPill(pill, settings) {
  if (!pill) return;
  const light = pill.querySelector(".openai-pill-light");
  const isConnected = isVisionReady(settings);

  pill.classList.toggle("is-connected", isConnected);
  pill.classList.toggle("is-disconnected", !isConnected);
  pill.setAttribute("aria-label", isConnected ? "OpenAI connected" : "OpenAI not connected");
  pill.title = isConnected ? "OpenAI connected — click to manage" : "OpenAI not connected — click to configure";

  if (light) {
    light.classList.toggle("light-green", isConnected);
    light.classList.toggle("light-red", !isConnected);
  }
}

function updateModalStatus(statusEl, settings, state, message) {
  if (!statusEl) return;

  if (!state) {
    if (!settings.apiKey) {
      state = "waiting";
      message = "Enter your API key to extract from PDFs and images.";
    } else if (settings.verified) {
      state = "ready";
      message = "Connected and ready.";
    } else {
      state = "waiting";
      message = "Key saved — test connection to enable extraction.";
    }
  }

  statusEl.className = `modal-banner status-${state}`;
  statusEl.textContent = message;
}
