const integers = new Intl.NumberFormat('en-US');
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const percentage = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 2 });
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const longDate = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});

export const count = (value: number | null) => value === null ? '—' : integers.format(value);
export const compactCount = (value: number) => compact.format(value);
export const rate = (value: number | null) => value === null ? '—' : percentage.format(value);
export const day = (value: string) => shortDate.format(new Date(value));
export const period = (start: string, end: string) =>
  longDate.formatRange(new Date(start), new Date(end));
