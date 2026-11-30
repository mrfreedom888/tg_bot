// LLM-провайдери. Кожен має однаковий інтерфейс:
//   complete({ system, user, model, signal }) -> Promise<string>
// Щоб додати новий провайдер, достатньо додати запис у PROVIDERS. Решта коду не змінюється.

import { postJson } from "./http.js";

export const PROVIDERS = {
  anthropic: {
    keyName: "ANTHROPIC_API_KEY",
    defaultModel: "claude-haiku-5-5",
    async complete({ apiKey, system, user, model, signal }) {
      const data = await postJson("https://api.anthropic.com/v1/messages", {
        name: "Claude API",
        headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
        body: { model, max_tokens: 300, temperature: 0, system, messages: [{ role: "user", content: user }] },
        signal,
      });
      return (data.content ?? []).map((block) => block.text ?? "").join("");
    },
  },

  gemini: {
    keyName: "GEMINI_API_KEY",
    defaultModel: "gemini-3.5-flash",
    async complete({ apiKey, system, user, model, signal }) {
      const data = await postJson(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        name: "Gemini API",
        headers: { "x-goog-api-key": apiKey },
        body: {
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          // Запас токенів, бо моделі Gemini можуть витрачати їх на "роздуми" перед відповіддю.
          generationConfig: { temperature: 0, maxOutputTokens: 2048, responseMimeType: "application/json" },
        },
        signal,
      });
      const parts = data.candidates?.[0]?.content?.parts;
      if (!parts) throw new Error(`Gemini не повернув відповіді: ${JSON.stringify(data).slice(0, 300)}`);
      return parts.filter((p) => !p.thought).map((p) => p.text ?? "").join("");
    },
  },
};

/** Повертає функцію complete з уже підставленим ключем. */
export function createLlm(providerName, apiKey) {
  const provider = PROVIDERS[providerName];
  return (request) => provider.complete({ ...request, apiKey });
}
