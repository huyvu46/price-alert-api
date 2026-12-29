const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 8 });
const percent = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
});

export const formatNumber = (value: number) => number.format(value);
export const formatPercent = (value: number) => `${percent.format(value)}%`;
export const formatDate = (iso: string) => dateTime.format(new Date(iso));
