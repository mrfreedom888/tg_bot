// Надсилання повідомлень у Telegram.

export const TELEGRAM_LIMIT = 4096;

/** Ріже текст на частини до limit символів: по абзацах, а задовгий абзац — по рядках. */
export function splitMessage(text, limit = TELEGRAM_LIMIT) {
  const pieces = text.split("\n\n").flatMap((block) =>
    block.length <= limit
      ? [{ text: block, sep: "\n\n" }]
      : block.split("\n").map((line, i) => ({ text: line.slice(0, limit), sep: i ? "\n" : "\n\n" }))
  );

  const parts = [];
  let current = "";
  for (const { text: piece, sep } of pieces) {
    const candidate = current ? current + sep + piece : piece;
    if (candidate.length > limit && current) {
      parts.push(current);
      current = piece;
    } else {
      current = candidate;
    }
  }
  if (current) parts.push(current);
  return parts;
}

/** @returns {{ send(text: string): Promise<void> }} */
export function createTelegramNotifier({ token, chatId }) {
  return {
    async send(text) {
      for (const part of splitMessage(text)) {
        const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text: part, parse_mode: "HTML", disable_web_page_preview: true }),
        });
        if (!resp.ok) throw new Error(`Telegram ${resp.status}: ${(await resp.text()).slice(0, 300)}`);
      }
    },
  };
}

/** Для --dry-run: той самий інтерфейс, але друкує в консоль. */
export const consoleNotifier = {
  async send(text) {
    console.log("\n--- Повідомлення (dry run) ---\n" + text);
  },
};
