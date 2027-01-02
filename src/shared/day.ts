/** The hour at which a day ends, on the clock of the device. */
const DAY_ENDS = 4;

/** The day a moment belongs to, as YYYY-MM-DD. Before 04:00 it is still the day before. */
export function dayOf(moment: Date): string {
  const day = new Date(moment.getFullYear(), moment.getMonth(), moment.getDate(), 12);
  if (moment.getHours() < DAY_ENDS) day.setDate(day.getDate() - 1);
  const pad = (n: number, length = 2) => String(n).padStart(length, '0');
  return `${pad(day.getFullYear(), 4)}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

/** The next 04:00 after a moment, when its day ends. */
export function endOfDay(moment: Date): Date {
  const date = moment.getDate() + (moment.getHours() < DAY_ENDS ? 0 : 1);
  return new Date(moment.getFullYear(), moment.getMonth(), date, DAY_ENDS);
}

/** Whether a text is a date that exists, written as YYYY-MM-DD. */
export function isDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}
