// Стан між запусками: які вакансії вже бачили (seen.json) і результати оцінок (results/*.json).

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const writeJson = (file, data) => writeFileSync(file, JSON.stringify(data, null, 1));

/** @returns {{ has(id: string): boolean, markSeen(ids: string[]): void }} */
export function createSeenStore(file) {
  const ids = new Set(existsSync(file) ? readJson(file) : []);
  return {
    has: (id) => ids.has(id),
    markSeen(newIds) {
      newIds.forEach((id) => ids.add(id));
      writeJson(file, [...ids].sort());
    },
  };
}

/** @returns {{ save(batch: object[]): void, loadScored(): Map<string, object> }} */
export function createResultsStore(dir) {
  return {
    save(batch) {
      mkdirSync(dir, { recursive: true });
      const stamp = new Date().toISOString().replace("T", "_").replace(/[:.]/g, "").slice(0, 20);
      writeJson(join(dir, `${stamp}.json`), batch);
    },

    /** Остання оцінка для кожного посилання (пізніші файли перезаписують ранні). */
    loadScored() {
      const byLink = new Map();
      if (!existsSync(dir)) return byLink;
      for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
        for (const v of readJson(join(dir, file))) if (v.score != null) byLink.set(v.link, v);
      }
      return byLink;
    },
  };
}
