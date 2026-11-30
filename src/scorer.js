// Оцінка однієї вакансії моделлю. Про HTTP і конкретного провайдера не знає:
// отримує функцію complete ззовні.

import { TemporaryError } from "./http.js";
import { SYSTEM_PROMPT, buildUserMessage } from "./prompt.js";

/** Дістає JSON із відповіді моделі, навіть якщо навколо є зайвий текст. */
export function parseScore(text) {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error(`У відповіді немає JSON: ${text.slice(0, 200)}`);
  const data = JSON.parse(match[0]);
  const score = Number.parseInt(data.score, 10);
  if (!Number.isInteger(score) || score < 0 || score > 10) throw new Error(`Оцінка поза межами 0-10: ${data.score}`);
  return { score, why: String(data.why ?? ""), gaps: String(data.gaps ?? "") };
}

/**
 * @param {object} deps
 * @param {(req: {system: string, user: string, model: string, signal?: AbortSignal}) => Promise<string>} deps.complete
 * @returns {(vacancy: object) => Promise<{score: number, why: string, gaps: string, model: string}>}
 */
export function createScorer({ complete, model, fallbackModel, cv, preferences, signal }) {
  let activeModel = model;

  const ask = async (vacancy, currentModel) => {
    const text = await complete({ system: SYSTEM_PROMPT, user: buildUserMessage(vacancy, cv, preferences), model: currentModel, signal });
    return { ...parseScore(text), model: currentModel };
  };

  return async function score(vacancy) {
    try {
      return await ask(vacancy, activeModel);
    } catch (e) {
      const canFallBack = e instanceof TemporaryError && fallbackModel && activeModel !== fallbackModel;
      if (!canFallBack) throw e;
      // Основна модель перевантажена: до кінця запуску працюємо на запасній.
      console.error(`  … ${activeModel} перевантажена, перемикаюсь на ${fallbackModel}`);
      activeModel = fallbackModel;
      return ask(vacancy, activeModel);
    }
  };
}
