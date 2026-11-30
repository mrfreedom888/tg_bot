// Тести головного сценарію на підставних залежностях: без мережі, без файлів, без підміни fetch.

import assert from "node:assert/strict";
import { test } from "node:test";

import { runPipeline } from "../src/pipeline.js";

const OPTIONS = { maxPerRun: 30, requestDelay: 0, minScore: 6, topN: 5, showAll: true };
const vacancies = ["a", "b", "c"].map((id) => ({ id, title: `Dev ${id}`, link: `https://x.com/${id}`, source: "T", description: "" }));

function fakes({ seenIds = [], score, sendFails = false } = {}) {
  const state = { sent: [], seen: new Set(seenIds), saved: [] };
  return {
    state,
    deps: {
      fetchVacancies: async () => vacancies,
      score: score ?? (async (v) => ({ score: v.id === "a" ? 8 : 2, why: "ok", gaps: "", model: "m" })),
      notifier: {
        async send(text) {
          if (sendFails) throw new Error("Telegram 401");
          state.sent.push(text);
        },
      },
      seen: { has: (id) => state.seen.has(id), markSeen: (ids) => ids.forEach((id) => state.seen.add(id)) },
      results: { save: (batch) => state.saved.push(batch) },
    },
  };
}

test("оцінює нові, надсилає дайджест, зберігає результати й позначає переглянуті", async () => {
  const { deps, state } = fakes({ seenIds: ["c"] });
  const batch = await runPipeline(deps, OPTIONS);
  assert.deepEqual(batch.map((v) => v.id), ["a", "b"]);
  assert.equal(state.sent.length, 1);
  assert.match(state.sent[0], /Нових вакансій: 2\. Топ-1/);
  assert.match(state.sent[0], /Інші вакансії \(1\)/);
  assert.equal(state.saved.length, 1);
  assert.deepEqual([...state.seen].sort(), ["a", "b", "c"]);
});

test("maxPerRun обмежує кількість оцінок", async () => {
  const { deps } = fakes();
  assert.equal((await runPipeline(deps, { ...OPTIONS, maxPerRun: 1 })).length, 1);
});

test("помилка оцінки однієї вакансії не зупиняє решту і не позначає її переглянутою", async () => {
  const score = async (v) => {
    if (v.id === "b") throw new Error("boom");
    return { score: 7, why: "ok", gaps: "", model: "m" };
  };
  const { deps, state } = fakes({ score });
  const batch = await runPipeline(deps, OPTIONS);
  assert.equal(batch.find((v) => v.id === "b").error, "boom");
  assert.deepEqual([...state.seen].sort(), ["a", "c"]);
});

test("якщо Telegram падає: результати збережено, переглянутими нічого не позначено", async () => {
  const { deps, state } = fakes({ sendFails: true });
  await assert.rejects(runPipeline(deps, OPTIONS), /Telegram 401[\s\S]*Оцінки збережено/);
  assert.equal(state.saved.length, 1);
  assert.equal(state.seen.size, 0);
});

test("зупинка (Ctrl+C) перериває оцінку, але вже оцінене надсилається", async () => {
  const controller = new AbortController();
  const score = async () => {
    controller.abort(); // користувач натиснув Ctrl+C під час першої оцінки
    return { score: 9, why: "ok", gaps: "", model: "m" };
  };
  const { deps, state } = fakes({ score });
  await runPipeline(deps, { ...OPTIONS, requestDelay: 1 }, controller.signal);
  assert.match(state.sent[0], /Топ-1/);
  assert.deepEqual([...state.seen], ["a"]);
});

test("без нових вакансій: повідомлення надсилається, результати не пишуться", async () => {
  const { deps, state } = fakes({ seenIds: ["a", "b", "c"] });
  await runPipeline(deps, OPTIONS);
  assert.match(state.sent[0], /Нових вакансій: 0/);
  assert.equal(state.saved.length, 0);
});
