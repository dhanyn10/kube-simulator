import { safeRandom } from '@/lib/utils';
import { HOURS_OF_DAY, type InternetProfileItem } from '@/features/ui/kubechart';

export type { InternetProfileItem };

const DEFAULT_HOURLY_PATTERN = [
  500, 300, 200, 150, 100, 200, 500, 1200,
  2200, 3100, 3800, 4200, 4500, 4300, 4000, 3800,
  3600, 3900, 4800, 5200, 4500, 3200, 2000, 1100
];

export const ECOMMERCE_PROFILE: InternetProfileItem = {
  name: 'E-Commerce Simulation',
  hourly: HOURS_OF_DAY.reduce((acc, hour, idx) => {
    acc[hour] = DEFAULT_HOURLY_PATTERN[idx];
    return acc;
  }, {} as Record<string, number>)
};

/**
 * Generates custom profile key formatted as custom-ddmmyyyyhis
 */
export const generateCustomProfileKey = (): string => {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  return `custom-${day}${month}${year}${hours}${minutes}${seconds}`;
};

/**
 * Generates randomized hourly traffic values for 00:00 - 23:00 (range 500 - 5000)
 */
export const generateRandomHourlyValues = (): Record<string, number> => {
  const result: Record<string, number> = {};
  HOURS_OF_DAY.forEach((hour) => {
    // Generate random value rounded to nearest 50 between 500 and 5000 using safeRandom()
    const rand = Math.floor(safeRandom() * 91) * 50 + 500;
    result[hour] = rand;
  });
  return result;
};
