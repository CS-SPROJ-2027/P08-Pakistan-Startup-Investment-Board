/**
 * Makes user-entered text safe to put in a log line.
 * Line breaks are replaced so nobody can add fake log entries (log injection).
 */
export function logSafe(value: string | number | null | undefined) {
  if (value === null || value === undefined) return '';
  return String(value).replaceAll(/[\n\r]/g, '_');
}
