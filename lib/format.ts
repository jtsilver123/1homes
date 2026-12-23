export const usd = (n: number) => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
export const fmt = (s: string, o: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) => new Date(s + 'T00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
/** 10, 7.5 or 0, as a percentage. */
export const pct = (n: number | string) => `${+Number(n || 0).toFixed(2)}%`;
export const errorText = (e: unknown) => e instanceof Error ? e.message : 'Something went wrong. Please try again.';
