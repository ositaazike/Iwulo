/** WhatsApp-friendly visual helpers (progress bars, card sections). */

export function progressBar(pctUsed: number, width = 8): string {
  const clamped = Math.min(100, Math.max(0, pctUsed));
  const filled = Math.round((clamped / 100) * width);
  return "▓".repeat(filled) + "░".repeat(Math.max(0, width - filled));
}

export function progressBarWithPct(pctUsed: number, width = 8): string {
  const clamped = Math.min(100, Math.max(0, pctUsed));
  return `${progressBar(clamped, width)} ${clamped}%`;
}

export function cardSection(title: string, body: string): string {
  const trimmed = body.trim();
  if (!trimmed) return `*${title}*`;
  return `*${title}*\n${trimmed}`;
}

export function moneyRow(label: string, value: string, hint?: string): string {
  const pad = label.padEnd(10, " ");
  return hint ? `${pad} ${value}  _${hint}_` : `${pad} ${value}`;
}

export function budgetCategoryRow(
  emoji: string,
  label: string,
  spent: string,
  target: string,
  pctUsed: number,
  remaining: string
): string {
  return `${emoji} *${label}*\n${progressBarWithPct(pctUsed)}\n${spent} / ${target} · *${remaining} left*`;
}

export function assistantHeader(name: string | null, balance: string, tagline: string): string {
  const greeting = name ? `Hello *${name}*` : "Hello";
  return `${greeting}\n\n*iwulo* · ${tagline}\n\n💳 Wallet · *${balance}*`;
}

export function spendingCategoryRow(
  emoji: string,
  label: string,
  amount: string,
  count: number,
  pctOfTotal: number
): string {
  const payments = count === 1 ? "1 payment" : `${count} payments`;
  return `${emoji} *${label}*\n${progressBarWithPct(pctOfTotal)}\n${amount} · ${payments}`;
}
