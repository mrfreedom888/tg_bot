#!/usr/bin/env node
// Перевірка якості: наскільки оцінки моделі збігаються з твоїми.
//
//   node eval.js --export   # додає оцінені вакансії з results/ у labels.csv
//   (впиши свою оцінку 0-10 у колонку my_score, хоча б 20 рядків)
//   node eval.js            # середня розбіжність, % збігу рішень, найгірші випадки
//
// Ці цифри — найкращий аргумент на співбесіді: "спочатку збіг був X, після правок промпту став Y".

import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { parseCsv, toCsvRow } from './src/csv.js';
import { createResultsStore } from './src/storage.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const LABELS = join(ROOT, 'labels.csv');
const results = createResultsStore(join(ROOT, 'results'));

const readLabels = () =>
  existsSync(LABELS) ? parseCsv(readFileSync(LABELS, 'utf8')) : [];

function exportLabels() {
  const known = new Set(readLabels().map((r) => r.link));
  if (!existsSync(LABELS)) appendFileSync(LABELS, 'link,title,my_score\n');
  const added = [...results.loadScored().values()].filter(
    (v) => !known.has(v.link),
  );
  added.forEach((v) =>
    appendFileSync(LABELS, `${toCsvRow([v.link, v.title])},\n`),
  );
  console.log(
    `Додано ${added.length} рядків у labels.csv. Впиши свої оцінки в my_score.`,
  );
}

function evaluate(threshold) {
  const scores = results.loadScored();
  const pairs = readLabels()
    .filter((r) => r.my_score?.trim() && scores.has(r.link))
    .map((r) => ({
      mine: Number(r.my_score),
      model: scores.get(r.link).score,
      title: r.title,
    }));

  if (pairs.length === 0) {
    console.log(
      'Немає розмічених рядків. Спершу: node eval.js --export, потім заповни my_score у labels.csv.',
    );
    return;
  }

  const n = pairs.length;
  const mae = pairs.reduce((sum, p) => sum + Math.abs(p.mine - p.model), 0) / n;
  const agree =
    pairs.filter((p) => p.mine >= threshold === p.model >= threshold).length /
    n;
  console.log(`Розмічено вакансій: ${n}`);
  console.log(`Середня розбіжність оцінок: ${mae.toFixed(1)} бала`);
  console.log(
    `Збіг рішення «відгукуватися чи ні» (поріг ${threshold}): ${Math.round(agree * 100)}%`,
  );

  console.log('\nНайбільші розбіжності (ти / модель):');
  pairs
    .filter((p) => p.mine !== p.model)
    .sort((a, b) => Math.abs(b.mine - b.model) - Math.abs(a.mine - a.model))
    .slice(0, 5)
    .forEach((p) =>
      console.log(
        `  ${String(p.mine).padStart(2)} / ${String(p.model).padEnd(2)}  ${p.title}`,
      ),
    );
}

const { values } = parseArgs({
  options: {
    export: { type: 'boolean', default: false },
    threshold: { type: 'string', default: '6' },
  },
});
values.export ? exportLabels() : evaluate(Number(values.threshold));
