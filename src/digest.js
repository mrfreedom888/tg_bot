// Відбір і форматування дайджесту. Чисті функції, без мережі.

import { escapeHtml } from "./text.js";

/** Сортує оцінені вакансії й ділить на топ (з поясненням) і решту (коротким списком). */
export function rankVacancies(scored, { minScore, topN, showAll }) {
  const ranked = [...scored].sort((a, b) => b.score - a.score);
  const top = ranked.filter((v) => v.score >= minScore).slice(0, topN);
  const rest = showAll ? ranked.filter((v) => !top.includes(v)) : [];
  return { top, rest };
}

const link = (url, text) => `<a href="${escapeHtml(url)}">${escapeHtml(text)}</a>`;

function formatTopItem(v, i) {
  return [
    `<b>${i + 1}. ${escapeHtml(v.title)}</b> — ${v.score}/10`,
    `✅ ${escapeHtml(v.why)}`,
    v.gaps && `⚠️ ${escapeHtml(v.gaps)}`,
    link(v.link, v.source),
  ].filter(Boolean).join("\n");
}

export function formatDigest({ top, rest, totalNew }) {
  const header = top.length
    ? `🔍 Нових вакансій: ${totalNew}. Топ-${top.length}:`
    : `🔍 Нових вакансій: ${totalNew}. Жодна не набрала прохідний бал.`;
  const blocks = [header, ...top.map(formatTopItem)];
  if (rest.length) {
    const list = rest.map((v) => `${v.score}/10 · ${link(v.link, v.title)}`);
    blocks.push([`<b>Інші вакансії (${rest.length}):</b>`, ...list].join("\n"));
  }
  return blocks.join("\n\n");
}
