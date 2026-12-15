import { differenceInCalendarDays, format, formatDistanceToNow, parseISO } from 'date-fns';

type DateInput = string | Date | null | undefined;

// Date-only strings ("2026-12-31") are read as local midnight, not UTC, so a
// season's end date shows as that day in every timezone.
const toDate = (date: DateInput): Date =>
  date instanceof Date ? date : date ? parseISO(date) : new Date();

// date-fns format tokens, e.g. 'MMM d, yyyy'.
export function formatDate(date: DateInput, pattern: string): string {
  return format(toDate(date), pattern);
}

// "3 days ago", "in 2 months".
export function timeAgo(date: DateInput): string {
  return formatDistanceToNow(toDate(date), { addSuffix: true });
}

/**
 * Returns a relative date (eg. "3 days ago") for dates within the last week,
 * and an absolute "MMM d" date (eg. "Jul 11") for anything older.
 */
export function formatGameDate(date: DateInput): string {
  const d = toDate(date);
  return differenceInCalendarDays(new Date(), d) > 7 ? format(d, 'MMM d') : timeAgo(d);
}
