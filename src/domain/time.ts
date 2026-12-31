/** Dates shown in the player's own time zone and format, which is what Intl uses by default. */
const DAY = 86_400_000;
const HOUR = 3_600_000;

const dayAndTime = new Intl.DateTimeFormat(undefined, {
  weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
});
const timeOnly = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export const formatDateTime = (date: Date) => dayAndTime.format(date);

export function formatPast(date: Date, now = new Date()): string {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return `today at ${timeOnly.format(date)}`;
  if (date.toDateString() === yesterday.toDateString()) return `yesterday at ${timeOnly.format(date)}`;
  return dayAndTime.format(date);
}

export interface TimeLeft { amount: number; unit: string }

/** Rounds down, so it never promises more time than there is. */
export function timeLeft(until: Date, now = new Date()): TimeLeft {
  const ms = Math.max(0, until.getTime() - now.getTime());
  const [amount, unit] = ms >= DAY ? [ms / DAY, 'day'] : ms >= HOUR ? [ms / HOUR, 'hour'] : [ms / 60_000, 'minute'];
  const whole = Math.floor(amount);
  return { amount: whole, unit: whole === 1 ? unit : `${unit}s` };
}
