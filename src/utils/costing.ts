import type { CostingConfig, CostItem } from '../types/tour';

export interface GroupCostingResult {
  groupSize: number;
  isValid: boolean;
  totalFC: number;
  totalVC: number;
  focCount: number;
  focPool: number;
  fixedPerPax: number;
  focPerPax: number;
  net: number;
  profitPerPax: number;
  commissionPerPax: number;
  preVat: number;
  vatPerPax: number;
  rawFinal: number;
  finalPrice: number;
  totalRevenue: number;
  totalProfit: number;
}

export interface CostBreakdownSlice {
  name: string;
  key: string;
  value: number;
  color: string;
}

export function sumCostItems(items: CostItem[]): number {
  return items.reduce((sum, item) => {
    const amount = Number.isFinite(item.amount) ? Math.max(0, item.amount) : 0;
    const qty = Number.isFinite(item.quantity) ? Math.max(0, item.quantity) : 0;
    return sum + amount * qty;
  }, 0);
}

export function roundToStep(value: number, step: 1000 | 10000): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const safeStep = step === 10000 ? 10000 : 1000;
  return Math.round(value / safeStep) * safeStep;
}

export function formatCurrencyVnd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${new Intl.NumberFormat('vi-VN').format(safe)} ₫`;
}

/**
 * Exact Tour Costing Formula:
 * - focCount = focEnabled && focThreshold > 0 ? Math.floor(N / focThreshold) : 0
 * - focPool = focCount * totalVC (FOC variable cost share added into fixed pool before dividing by paying pax)
 * - net = (totalFC + focPool) / N + totalVC
 * - preVat = (net * (1 + markup/100)) / (1 - commission/100)
 * - finalPrice = round(vatEnabled ? preVat * (1 + vat/100) : preVat)
 */
export function calculateCostingForGroup(
  config: CostingConfig,
  rawGroupSize: number
): GroupCostingResult {
  const groupSize =
    Number.isFinite(rawGroupSize) && rawGroupSize > 0 ? Math.floor(rawGroupSize) : 0;

  const totalFC = sumCostItems(config.fixedCosts);
  const totalVC = sumCostItems(config.variableCosts);

  if (groupSize <= 0) {
    return {
      groupSize: 0,
      isValid: false,
      totalFC,
      totalVC,
      focCount: 0,
      focPool: 0,
      fixedPerPax: 0,
      focPerPax: 0,
      net: 0,
      profitPerPax: 0,
      commissionPerPax: 0,
      preVat: 0,
      vatPerPax: 0,
      rawFinal: 0,
      finalPrice: 0,
      totalRevenue: 0,
      totalProfit: 0,
    };
  }

  const focThreshold =
    Number.isFinite(config.focThreshold) && config.focThreshold > 0
      ? Math.floor(config.focThreshold)
      : 0;
  const focCount = config.focEnabled && focThreshold > 0 ? Math.floor(groupSize / focThreshold) : 0;
  const focPool = focCount * totalVC;

  const fixedPerPax = totalFC / groupSize;
  const focPerPax = focPool / groupSize;
  const net = (totalFC + focPool) / groupSize + totalVC;

  const markupPct = Number.isFinite(config.markupPercent) ? Math.max(0, config.markupPercent) : 0;
  // Zero-division guard on (1 - commission/100)
  const commissionPct = Number.isFinite(config.commissionPercent)
    ? Math.min(99, Math.max(0, config.commissionPercent))
    : 0;
  const commissionDenom = Math.max(0.01, 1 - commissionPct / 100);

  const profitPerPax = net * (markupPct / 100);
  const preVat = (net * (1 + markupPct / 100)) / commissionDenom;
  const commissionPerPax = preVat - (net + profitPerPax);

  const vatPct =
    config.vatEnabled && Number.isFinite(config.vatPercent) ? Math.max(0, config.vatPercent) : 0;
  const rawFinal = config.vatEnabled ? preVat * (1 + vatPct / 100) : preVat;
  const vatPerPax = rawFinal - preVat;

  const finalPrice = roundToStep(rawFinal, config.roundingStep);
  const totalRevenue = finalPrice * groupSize;
  const totalProfit = profitPerPax * groupSize;

  return {
    groupSize,
    isValid: true,
    totalFC,
    totalVC,
    focCount,
    focPool,
    fixedPerPax,
    focPerPax,
    net,
    profitPerPax,
    commissionPerPax,
    preVat,
    vatPerPax,
    rawFinal,
    finalPrice,
    totalRevenue,
    totalProfit,
  };
}

export function buildCostStructureSlices(result: GroupCostingResult): CostBreakdownSlice[] {
  if (!result.isValid) return [];
  const raw: CostBreakdownSlice[] = [
    { name: 'Chi phí cố định / khách', key: 'fc', value: Math.round(result.fixedPerPax), color: '#0ea5e9' },
    { name: 'Chi phí biến đổi / khách', key: 'vc', value: Math.round(result.totalVC), color: '#0d9488' },
    { name: 'Phân bổ FOC', key: 'foc', value: Math.round(result.focPerPax), color: '#8b5cf6' },
    { name: 'Lợi nhuận (Markup)', key: 'profit', value: Math.round(result.profitPerPax), color: '#10b981' },
    { name: 'Hoa hồng đại lý', key: 'commission', value: Math.round(result.commissionPerPax), color: '#f59e0b' },
    { name: 'Thuế VAT', key: 'vat', value: Math.round(result.vatPerPax), color: '#f43f5e' },
  ];
  return raw.filter((s) => s.value > 0);
}
