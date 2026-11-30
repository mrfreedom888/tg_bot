// Джерело вакансій: RSS-стрічки DOU, Djinni тощо.

import { decodeEntities, stripHtml } from "./text.js";

const USER_AGENT = "Mozilla/5.0 (job-agent; personal use)";
const FEED_TIMEOUT_MS = 30_000;

// Вміст тегу всередині <item>: підтримує CDATA і звичайний текст з XML-сутностями.
function readTag(itemXml, tag) {
  const match = itemXml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i"));
  if (!match) return "";
  const raw = match[1].trim();
  const cdata = raw.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
  return cdata ? cdata[1] : decodeEntities(raw);
}

/** @returns {{id: string, title: string, link: string, source: string, description: string}[]} */
export function parseRss(xml, source) {
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  return items
    .map((item) => {
      const link = readTag(item, "link").trim();
      return {
        id: readTag(item, "guid").trim() || link,
        title: stripHtml(readTag(item, "title")) || "(без назви)",
        link,
        source,
        description: stripHtml(readTag(item, "description")),
      };
    })
    .filter((v) => v.link);
}

async function fetchFeed({ name, url }) {
  const resp = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(FEED_TIMEOUT_MS) });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return parseRss(await resp.text(), name);
}

/** Збирає вакансії з усіх стрічок без дублікатів. Одна зламана стрічка не зупиняє решту. */
export async function fetchVacancies(feeds) {
  const byId = new Map();
  for (const feed of feeds) {
    try {
      for (const v of await fetchFeed(feed)) if (!byId.has(v.id)) byId.set(v.id, v);
    } catch (e) {
      console.error(`[!] ${feed.name}: ${e.message}`);
    }
  }
  return [...byId.values()];
}
