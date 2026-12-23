import { MONTH_NAMES_ID } from '@/components/MonthYearSelect';

export const bulanIni = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const geserBulan = (bulan, n) => {
  const [y, m] = bulan.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const bulanLabel = (bulan) => {
  const [y, m] = bulan.split('-').map(Number);
  return `${MONTH_NAMES_ID[m - 1]} ${y}`;
};
