import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { parseCsv, toCsvRow } from "../src/csv.js";
import { formatDigest, rankVacancies } from "../src/digest.js";
import { TemporaryError } from "../src/http.js";
import { parseRss } from "../src/rss.js";
import { createScorer, parseScore } from "../src/scorer.js";
import { splitMessage, TELEGRAM_LIMIT } from "../src/telegram.js";

const SAMPLE_RSS = readFileSync(new URL("./sample-feed.xml", import.meta.url), "utf8");
const vacancy = (i, score, extra = {}) => ({
  id: `id${i}`, title: `Dev ${i}`, link: `https://x.com/${i}`, source: "DOU", description: "", score, why: "ok", gaps: "", ...extra,
});

test("parseRss: читає елементи, чистить HTML і CDATA, без guid бере link", () => {
  const items = parseRss(SAMPLE_RSS, "Test");
  assert.equal(items.length, 2);
  assert.equal(items[0].title, "Junior Python Developer в Acme");
  assert.match(items[0].description, /Python розробника/);
  assert.doesNotMatch(items[0].description, /</);
  assert.equal(items[1].title, "Senior Go Engineer & Co");
  assert.equal(items[1].description, "5+ years Go");
  assert.equal(items[1].id, "https://example.com/vacancies/2/");
});

test("parseScore: JSON як є і з зайвим текстом; відхиляє погані відповіді", () => {
  assert.equal(parseScore('{"score": 7, "why": "Python", "gaps": ""}').score, 7);
  const r = parseScore('Ось оцінка:\n```json\n{"score": "4", "why": "x", "gaps": "Go"}\n```');
  assert.deepEqual(r, { score: 4, why: "x", gaps: "Go" });
  assert.throws(() => parseScore('{"score": 15}'));
  assert.throws(() => parseScore("не знаю"));
});

test("createScorer: при тимчасовій помилці переходить на запасну модель і лишається на ній", async () => {
  const calls = [];
  const complete = async ({ model }) => {
    calls.push(model);
    if (model === "main") throw new TemporaryError("503");
    return '{"score": 5, "why": "ok", "gaps": ""}';
  };
  const score = createScorer({ complete, model: "main", fallbackModel: "lite", cv: "", preferences: "" });
  assert.deepEqual(await score(vacancy(1)), { score: 5, why: "ok", gaps: "", model: "lite" });
  await score(vacancy(2));
  assert.deepEqual(calls, ["main", "lite", "lite"]);
});

test("createScorer: звичайна помилка (не тимчасова) не перемикає модель", async () => {
  const complete = async () => { throw new Error("400 bad request"); };
  const score = createScorer({ complete, model: "main", fallbackModel: "lite", cv: "", preferences: "" });
  await assert.rejects(score(vacancy(1)), /400/);
});

test("rankVacancies: топ за порогом, решта лише з showAll", () => {
  const scored = [vacancy(1, 3), vacancy(2, 8), vacancy(3, 6), vacancy(4, 9)];
  const { top, rest } = rankVacancies(scored, { minScore: 6, topN: 2, showAll: true });
  assert.deepEqual(top.map((v) => v.score), [9, 8]);
  assert.deepEqual(rest.map((v) => v.score), [6, 3]);
  assert.deepEqual(rankVacancies(scored, { minScore: 6, topN: 2, showAll: false }).rest, []);
});

test("formatDigest: екранує HTML, показує топ і решту", () => {
  const top = [vacancy(1, 8, { title: "C++ <Dev> & Co", link: "https://x.com/?a=1&b=2" })];
  const text = formatDigest({ top, rest: [vacancy(2, 3)], totalNew: 5 });
  assert.match(text, /Топ-1/);
  assert.match(text, /C\+\+ &lt;Dev&gt; &amp; Co<\/b> — 8\/10/);
  assert.match(text, /href="https:\/\/x.com\/\?a=1&amp;b=2"/);
  assert.match(text, /Інші вакансії \(1\):<\/b>\n3\/10 · <a href="https:\/\/x.com\/2">Dev 2<\/a>/);
  assert.match(formatDigest({ top: [], rest: [], totalNew: 4 }), /Жодна не набрала/);
});

test("splitMessage: кожна частина в межах ліміту, жодна вакансія не губиться", () => {
  const rest = Array.from({ length: 200 }, (_, i) => vacancy(i, 2));
  const parts = splitMessage(formatDigest({ top: [], rest, totalNew: 200 }));
  assert.ok(parts.length > 1);
  assert.ok(parts.every((p) => p.length <= TELEGRAM_LIMIT));
  assert.equal(parts.join("\n").match(/<a /g).length, 200);
});

test("CSV: запис і читання з комами й лапками в назвах", () => {
  const text = `link,title,my_score\n${toCsvRow(["a", 'Dev, Kyiv "remote"'])},7\n${toCsvRow(["b", "Other"])},\n`;
  const rows = parseCsv(text);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].title, 'Dev, Kyiv "remote"');
  assert.equal(rows[0].my_score, "7");
  assert.equal(rows[1].my_score, "");
});
