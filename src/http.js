// POST-запит до API з повторами. Спільний для всіх LLM-провайдерів.

import { sleep } from "./async.js";

const RETRY_STATUSES = new Set([429, 500, 503, 529]);
const TIMEOUT_MS = 90_000;
const RETRY_STEP_SEC = 15;

/** Тимчасова проблема сервісу (ліміт, перевантаження, тайм-аут): має сенс спробувати іншу модель. */
export class TemporaryError extends Error {}

/** Зупинку запросив користувач: не помилка, повторювати не треба. */
export class StoppedError extends Error {
  constructor() { super("зупинено"); }
}

async function errorMessage(resp, name) {
  const text = await resp.text();
  let message = text;
  try {
    message = JSON.parse(text)?.error?.message ?? text;
  } catch {}
  return `${name} ${resp.status}: ${String(message).slice(0, 300)}`;
}

export async function postJson(url, { name, headers = {}, body, signal, retries = 2 }) {
  for (let attempt = 0; ; attempt++) {
    const isLast = attempt === retries;
    if (signal?.aborted) throw new StoppedError();

    let resp;
    try {
      resp = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]) : AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (e) {
      if (signal?.aborted) throw new StoppedError();
      if (isLast) throw new TemporaryError(`${name}: немає відповіді після ${retries + 1} спроб (${e.name})`);
      console.error(`  … ${name} не відповів вчасно, пробую ще раз`);
      continue;
    }

    if (resp.ok) return resp.json();
    if (!RETRY_STATUSES.has(resp.status)) throw new Error(await errorMessage(resp, name));
    if (isLast) throw new TemporaryError(await errorMessage(resp, name));

    const wait = RETRY_STEP_SEC * (attempt + 1);
    console.error(`  … ${name} ${resp.status}, чекаю ${wait} с`);
    await resp.body?.cancel();
    await sleep(wait * 1000, signal);
  }
}
