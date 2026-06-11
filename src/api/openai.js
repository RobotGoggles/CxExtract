import { DEFAULT_MODEL } from "../config.js";

const OPENAI_URL = "https://api.openai.com/v1/chat/completions";

export async function callOpenAi({ apiKey, body }) {
  if (!apiKey) {
    throw new Error("OpenAI API key is required.");
  }

  const response = await fetch(OPENAI_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const raw = await response.text();
  if (!response.ok) {
    let message = raw.slice(0, 300);
    try {
      const parsed = JSON.parse(raw);
      message = parsed.error?.message || parsed.message || parsed.error || message;
    } catch {
      // keep raw slice
    }
    throw new Error(`OpenAI HTTP ${response.status}: ${message}`);
  }

  return JSON.parse(raw);
}

export async function testOpenAiConnection({ apiKey, model = DEFAULT_MODEL }) {
  await callOpenAi({
    apiKey,
    body: {
      model,
      messages: [{ role: "user", content: "Reply with exactly: ok" }],
      max_tokens: 5,
      temperature: 0,
    },
  });
  return true;
}
