export const SQM_PER_SQYD = 0.83612736;

const number = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });

/** 234.67 → "234.67"; 1208 → "1,208" (Indian grouping). */
export function formatArea(value: number): string {
  return number.format(value);
}

export function sqYdToSqM(sqYd: number): number {
  return Math.round(sqYd * SQM_PER_SQYD * 100) / 100;
}
