#!/usr/bin/env node
// Точка входу: читає аргументи й змінні середовища, збирає залежності і запускає сценарій.
// Уся логіка — в src/. Тут лише "збирання" (composition root).
//
//   node index.js                  # звичайний запуск
//   node index.js --dry-run        # без Telegram і без запису стану
//   node index.js --limit 5        # оцінити не більше 5 нових вакансій
//   node index.js --test-telegram  # лише перевірити зв'язок із ботом

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { loadConfig } from './src/config.js';
import { createLlm, PROVIDERS } from './src/llm.js';
import { runPipeline } from './src/pipeline.js';
import { fetchVacancies } from './src/rss.js';
import { createScorer } from './src/scorer.js';
import { createResultsStore, createSeenStore } from './src/storage.js';
import { consoleNotifier, createTelegramNotifier } from './src/telegram.js';

const ROOT = dirname(fileURLToPath(import.meta.url));

function requireEnv(...names) {
  const missing = names.filter((n) => !process.env[n]);
  if (missing.length)
    throw new Error(`Немає ${missing.join(', ')} у змінних середовища.`);
  return names.map((n) => process.env[n]);
}

// CV: зі змінної середовища CV (так у GitHub Actions, щоб CV не лежало в публічному репозиторії)
// або з локального cv.md, якого немає в git.
function loadCv() {
  if (process.env.CV) return process.env.CV;
  const file = join(ROOT, 'cv.md');
  if (existsSync(file)) return readFileSync(file, 'utf8');
  throw new Error(
    'Немає CV. Скопіюй cv.example.md у cv.md і заповни, або задай змінну середовища CV.',
  );
}

function telegramFromEnv() {
  const [token, chatId] = requireEnv('TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID');
  return createTelegramNotifier({ token, chatId });
}

// Перший Ctrl+C зупиняє оцінку (вже оцінене буде надіслано), другий — виходить одразу.
function stopOnCtrlC() {
  const controller = new AbortController();
  process.on('SIGINT', () => {
    if (controller.signal.aborted) process.exit(130);
    console.error(
      '\nЗупинено вручну. Надсилаю те, що встигло оцінитися. (Ще раз Ctrl+C — вийти одразу)',
    );
    controller.abort();
  });
  return controller.signal;
}

async function main() {
  const { values: args } = parseArgs({
    options: {
      'dry-run': { type: 'boolean', default: false },
      limit: { type: 'string' },
      'test-telegram': { type: 'boolean', default: false },
    },
  });

  if (args['test-telegram']) {
    await telegramFromEnv().send(
      '✅ Job Agent підключено. Тут будуть щоденні дайджести вакансій.',
    );
    console.log('Тестове повідомлення надіслано.');
    return;
  }

  const config = await loadConfig(join(ROOT, 'config.js'));
  const [apiKey] = requireEnv(PROVIDERS[config.provider].keyName);
  const signal = stopOnCtrlC();
  const dryRun = args['dry-run'];
  const seen = createSeenStore(join(ROOT, 'seen.json'));

  const score = createScorer({
    complete: createLlm(config.provider, apiKey),
    model: config.model,
    fallbackModel: config.fallbackModel,
    cv: loadCv(),
    preferences: config.preferences,
    signal,
  });

  await runPipeline(
    {
      fetchVacancies: () => fetchVacancies(config.feeds),
      score,
      // У dry run нічого не надсилаємо і не записуємо: ті самі інтерфейси, інші реалізації.
      notifier: dryRun ? consoleNotifier : telegramFromEnv(),
      seen: dryRun ? { has: seen.has, markSeen() {} } : seen,
      results: dryRun
        ? { save() {} }
        : createResultsStore(join(ROOT, 'results')),
    },
    { ...config, maxPerRun: Number(args.limit) || config.maxPerRun },
    signal,
  );
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
