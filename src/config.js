// Завантаження і перевірка config.js. Усі значення за замовчуванням — тут і тільки тут.

import { pathToFileURL } from "node:url";

import { PROVIDERS } from "./llm.js";

const DEFAULTS = {
  preferences: "",
  minScore: 6,
  topN: 5,
  showAll: false,
  maxPerRun: 30,
  provider: "gemini",
  fallbackModel: "",
  requestDelay: 0,
};

export async function loadConfig(path) {
  const { default: userConfig } = await import(pathToFileURL(path).href);
  const cfg = { ...DEFAULTS, ...userConfig };

  const provider = PROVIDERS[cfg.provider];
  if (!provider) {
    throw new Error(`Невідомий provider у config.js: "${cfg.provider}". Можна: ${Object.keys(PROVIDERS).join(", ")}`);
  }
  if (!Array.isArray(cfg.feeds) || cfg.feeds.length === 0) {
    throw new Error("У config.js немає жодної стрічки в feeds.");
  }
  cfg.model ||= provider.defaultModel;

  return Object.freeze(cfg);
}
