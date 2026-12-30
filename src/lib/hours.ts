/** "Daily, 10:00 AM – 6:00 PM" → { opens: "10:00", closes: "18:00" } for Google; null when it does not hold two clock times. */
export function openingHours(text: unknown): { opens: string; closes: string } | null {
  const m = [...String(text ?? '').matchAll(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/gi)].slice(0, 2);
  if (m.length < 2) return null;
  const at = (x: RegExpMatchArray) => `${String((Number(x[1]) % 12) + (/pm/i.test(x[3]) ? 12 : 0)).padStart(2, '0')}:${x[2] || '00'}`;
  const opens = at(m[0]); const closes = at(m[1]);
  return { opens, closes: closes === '00:00' ? '23:59' : closes };
}
