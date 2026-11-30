// Головний сценарій: зібрати → відсіяти бачені → оцінити → сформувати дайджест → надіслати → запам'ятати.
// Усі залежності приходять параметрами, тому сценарій не знає ні про RSS, ні про Gemini, ні про Telegram
// і легко тестується з підставними об'єктами.

import { sleep } from "./async.js";
import { formatDigest, rankVacancies } from "./digest.js";

/**
 * @param {object} deps
 * @param {() => Promise<object[]>} deps.fetchVacancies
 * @param {(vacancy: object) => Promise<{score: number, why: string, gaps: string, model: string}>} deps.score
 * @param {{ send(text: string): Promise<void> }} deps.notifier
 * @param {{ has(id: string): boolean, markSeen(ids: string[]): void }} deps.seen
 * @param {{ save(batch: object[]): void }} deps.results
 * @param {{ maxPerRun: number, requestDelay: number, minScore: number, topN: number, showAll: boolean }} options
 * @param {AbortSignal} [signal] перериває оцінку (Ctrl+C); вже оцінене все одно надсилається
 */
export async function runPipeline({ fetchVacancies, score, notifier, seen, results }, options, signal) {
  const fresh = (await fetchVacancies()).filter((v) => !seen.has(v.id));
  const batch = fresh.slice(0, options.maxPerRun).map((v) => ({ ...v, score: null, why: "", gaps: "", model: "", error: "" }));
  console.log(`Нових вакансій: ${fresh.length}, оцінюю: ${batch.length}`);

  await scoreAll(batch, score, options.requestDelay, signal);

  const scored = batch.filter((v) => v.score !== null);
  const digest = formatDigest({ ...rankVacancies(scored, options), totalNew: fresh.length });

  // Результати зберігаємо до надсилання: оцінки не мають пропасти, навіть якщо Telegram зламається.
  if (batch.length) results.save(batch);

  try {
    await notifier.send(digest);
  } catch (e) {
    throw new Error(`${e.message}\nОцінки збережено в results/, але вакансії не позначено як переглянуті.`);
  }

  // Переглянутими вважаємо лише оцінені й надіслані, щоб помилки повторились наступного разу.
  seen.markSeen(scored.map((v) => v.id));
  return batch;
}

async function scoreAll(batch, score, delaySec, signal) {
  for (const [i, vacancy] of batch.entries()) {
    if (i > 0 && delaySec) await sleep(delaySec * 1000, signal); // пауза, щоб не впертися в ліміт API
    if (signal?.aborted) return;
    try {
      Object.assign(vacancy, await score(vacancy));
      console.log(`  ${String(vacancy.score).padStart(2)}/10  ${vacancy.title}`);
    } catch (e) {
      if (signal?.aborted) return;
      vacancy.error = e.message;
      console.error(`  [!] ${vacancy.title}: ${e.message}`);
    }
  }
}
