import React, { useMemo, useState } from 'react';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  Calculator,
  Coins,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import type { CostItem, Tour } from '../../types/tour';
import { useTourStore } from '../../store/useTourStore';
import {
  buildCostStructureSlices,
  calculateCostingForGroup,
  formatCurrencyVnd,
  sumCostItems,
} from '../../utils/costing';

interface TourCostingTabProps {
  tour: Tour;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const COST_CATEGORIES: { value: CostItem['category']; label: string }[] = [
  { value: 'transport', label: 'Vận chuyển / Xe' },
  { value: 'guide', label: 'Hướng dẫn viên' },
  { value: 'hotel', label: 'Lưu trú / KS' },
  { value: 'food', label: 'Ăn uống' },
  { value: 'ticket', label: 'Vé tham quan' },
  { value: 'insurance', label: 'Bảo hiểm & Nước' },
  { value: 'other', label: 'Chi phí khác' },
];

const FIXED_QUICK_PRESETS: Omit<CostItem, 'id'>[] = [
  {
    name: 'Thuê xe 16 chỗ (gợi ý 8–14 khách)',
    amount: 7500000,
    unitLabel: 'xe/chuyến',
    quantity: 1,
    source: 'manual',
    category: 'transport',
  },
  {
    name: 'Thuê xe 29 chỗ (gợi ý 15–26 khách)',
    amount: 10500000,
    unitLabel: 'xe/chuyến',
    quantity: 1,
    source: 'manual',
    category: 'transport',
  },
  {
    name: 'Thuê xe 45 chỗ (gợi ý 27–42 khách)',
    amount: 14500000,
    unitLabel: 'xe/chuyến',
    quantity: 1,
    source: 'manual',
    category: 'transport',
  },
  {
    name: 'Hướng dẫn viên suốt tuyến',
    amount: 900000,
    unitLabel: 'ngày',
    quantity: 3,
    source: 'manual',
    category: 'guide',
  },
  {
    name: 'Vật dụng chung (banner, thuốc y tế, khăn lạnh)',
    amount: 500000,
    unitLabel: 'trọn gói',
    quantity: 1,
    source: 'manual',
    category: 'other',
  },
];

const VARIABLE_QUICK_PRESETS: Omit<CostItem, 'id'>[] = [
  {
    name: 'Khách sạn tiêu chuẩn (ghép phòng đôi)',
    amount: 450000,
    unitLabel: 'đêm/khách',
    quantity: 2,
    source: 'manual',
    category: 'hotel',
  },
  {
    name: 'Bữa ăn chính set menu đoàn',
    amount: 160000,
    unitLabel: 'bữa/khách',
    quantity: 4,
    source: 'manual',
    category: 'food',
  },
  {
    name: 'Vé tham quan bổ sung',
    amount: 150000,
    unitLabel: 'khách',
    quantity: 1,
    source: 'manual',
    category: 'ticket',
  },
  {
    name: 'Bảo hiểm du lịch + nước suối + nón',
    amount: 75000,
    unitLabel: 'khách',
    quantity: 1,
    source: 'manual',
    category: 'insurance',
  },
];

export const TourCostingTab: React.FC<TourCostingTabProps> = ({ tour, onNotify }) => {
  const {
    darkMode,
    updateCostingConfig,
    addCostItem,
    updateCostItem,
    deleteCostItem,
    syncTimelineCostsToVariable,
  } = useTourStore();

  const { costing } = tour;
  const [newGroupSizeDraft, setNewGroupSizeDraft] = useState('');

  const sortedGroupSizes = useMemo(
    () =>
      Array.from(new Set(costing.groupSizes.filter((n) => Number.isFinite(n) && n > 0))).sort(
        (a, b) => a - b
      ),
    [costing.groupSizes]
  );

  const effectiveActiveGroup = useMemo(() => {
    if (sortedGroupSizes.includes(costing.activeGroupSize)) return costing.activeGroupSize;
    return sortedGroupSizes[0] ?? 16;
  }, [sortedGroupSizes, costing.activeGroupSize]);

  const matrixResults = useMemo(
    () => sortedGroupSizes.map((size) => calculateCostingForGroup(costing, size)),
    [costing, sortedGroupSizes]
  );

  const activeResult = useMemo(
    () => calculateCostingForGroup(costing, effectiveActiveGroup),
    [costing, effectiveActiveGroup]
  );

  const chartSlices = useMemo(() => buildCostStructureSlices(activeResult), [activeResult]);
  const totalFC = useMemo(() => sumCostItems(costing.fixedCosts), [costing.fixedCosts]);
  const totalVC = useMemo(() => sumCostItems(costing.variableCosts), [costing.variableCosts]);

  const handleAddGroupSize = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.floor(Number(newGroupSizeDraft));
    if (!Number.isFinite(num) || num <= 0 || num > 500) {
      onNotify('error', 'Mốc số lượng khách phải từ 1 đến 500.');
      return;
    }
    if (sortedGroupSizes.includes(num)) {
      updateCostingConfig({ activeGroupSize: num });
      setNewGroupSizeDraft('');
      return;
    }
    const nextSizes = [...sortedGroupSizes, num].sort((a, b) => a - b);
    updateCostingConfig({ groupSizes: nextSizes, activeGroupSize: num });
    setNewGroupSizeDraft('');
  };

  const handleRemoveGroupSize = (size: number) => {
    if (sortedGroupSizes.length <= 1) {
      onNotify('info', 'Cần giữ lại ít nhất 1 mốc số lượng khách.');
      return;
    }
    const next = sortedGroupSizes.filter((s) => s !== size);
    updateCostingConfig({
      groupSizes: next,
      activeGroupSize: costing.activeGroupSize === size ? next[0] : costing.activeGroupSize,
    });
  };

  const handleSyncTimeline = () => {
    const res = syncTimelineCostsToVariable();
    if (res.syncedCount === 0) {
      onNotify('info', 'Chưa có chi phí dự kiến nào trên Timeline để đồng bộ.');
      return;
    }
    onNotify(
      'success',
      `Đã đồng bộ ${res.syncedCount} nhóm chi phí từ Timeline (${formatCurrencyVnd(res.totalPerPax)}/khách, không tính trùng).`
    );
  };

  const tooltipStyle: React.CSSProperties = {
    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
    borderColor: darkMode ? '#334155' : '#e2e8f0',
    color: darkMode ? '#f8fafc' : '#0f172a',
    borderRadius: '10px',
    fontSize: '12px',
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Cards for active group size */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-600 to-emerald-600 p-4 text-white shadow-sm dark:border-teal-700/70">
          <div className="flex items-center justify-between text-xs font-medium text-teal-100">
            <span>Giá bán đề xuất ({effectiveActiveGroup} khách)</span>
            <Calculator className="h-4 w-4 text-teal-200" />
          </div>
          <div
            data-testid="active-final-price"
            className="mt-1.5 text-2xl font-bold tracking-tight"
          >
            {formatCurrencyVnd(activeResult.finalPrice)}
          </div>
          <div className="mt-1 text-[11px] text-teal-100">
            Làm tròn {formatCurrencyVnd(costing.roundingStep)} ·{' '}
            {costing.vatEnabled ? `Đã gồm VAT ${costing.vatPercent}%` : 'Chưa gồm VAT'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Giá vốn Net / khách</span>
            <Coins className="h-4 w-4 text-sky-500" />
          </div>
          <div
            data-testid="active-net-price"
            className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white"
          >
            {formatCurrencyVnd(activeResult.net)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Cố định {formatCurrencyVnd(activeResult.fixedPerPax)} + Biến đổi{' '}
            {formatCurrencyVnd(activeResult.totalVC)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Lợi nhuận gộp dự kiến (đoàn)</span>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-1.5 text-xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatCurrencyVnd(activeResult.totalProfit)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Markup {costing.markupPercent}% · {formatCurrencyVnd(activeResult.profitPerPax)}/khách
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Chính sách FOC & Doanh thu</span>
            <Users className="h-4 w-4 text-purple-500" />
          </div>
          <div className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">
            {formatCurrencyVnd(activeResult.totalRevenue)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {costing.focEnabled
              ? `${activeResult.focCount} suất FOC (+${formatCurrencyVnd(activeResult.focPerPax)}/khách trả tiền)`
              : 'Đang tắt tính FOC'}
          </div>
        </div>
      </div>

      {/* Parameters Panel */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Thông số chiết tính & Mốc số lượng khách
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Công thức: Net = (Tổng FC + FOC Pool) / N + Tổng VC · Pre-VAT = Net × (1 + Markup) / (1 − Hoa hồng)
            </p>
          </div>

          {/* Group size pills + add */}
          <div className="flex flex-wrap items-center gap-1.5">
            {sortedGroupSizes.map((size) => {
              const isSelected = size === effectiveActiveGroup;
              return (
                <div
                  key={size}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition ${
                    isSelected
                      ? 'border-teal-600 bg-teal-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => updateCostingConfig({ activeGroupSize: size })}
                  >
                    {size} khách
                  </button>
                  {sortedGroupSizes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveGroupSize(size)}
                      aria-label={`Xóa mốc ${size} khách`}
                      className={`rounded p-0.5 ${
                        isSelected
                          ? 'text-teal-100 hover:bg-teal-700'
                          : 'text-slate-400 hover:text-rose-500'
                      }`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}

            <form onSubmit={handleAddGroupSize} className="flex items-center gap-1">
              <input
                type="number"
                min={1}
                max={500}
                value={newGroupSizeDraft}
                onChange={(e) => setNewGroupSizeDraft(e.target.value)}
                placeholder="+ Mốc..."
                aria-label="Thêm mốc khách"
                className="h-7 w-20 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              <button
                type="submit"
                className="inline-flex h-7 items-center rounded-lg bg-slate-800 px-2 text-xs font-semibold text-white hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>

        {/* Formula Controls Grid */}
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {/* Markup % */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Lợi nhuận (Markup %)
            </label>
            <div className="mt-1.5 flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                max={200}
                step={1}
                aria-label="Lợi nhuận Markup %"
                value={costing.markupPercent}
                onChange={(e) =>
                  updateCostingConfig({ markupPercent: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <span className="text-xs font-semibold text-slate-500">%</span>
            </div>
          </div>

          {/* Commission % */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Hoa hồng đại lý (0–30%)
            </label>
            <div className="mt-1.5 flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                max={30}
                step={1}
                aria-label="Hoa hồng đại lý %"
                value={costing.commissionPercent}
                onChange={(e) =>
                  updateCostingConfig({
                    commissionPercent: Math.min(30, Math.max(0, Number(e.target.value) || 0)),
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <span className="text-xs font-semibold text-slate-500">%</span>
            </div>
          </div>

          {/* VAT */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Thuế VAT
              </label>
              <input
                type="checkbox"
                aria-label="Bật thuế VAT"
                checked={costing.vatEnabled}
                onChange={(e) => updateCostingConfig({ vatEnabled: e.target.checked })}
                className="h-4 w-4 accent-teal-600"
              />
            </div>
            <div className="mt-1.5 flex items-center gap-1.5">
              {[8, 10].map((rate) => (
                <button
                  key={rate}
                  type="button"
                  disabled={!costing.vatEnabled}
                  onClick={() => updateCostingConfig({ vatPercent: rate })}
                  className={`flex-1 rounded-lg border py-1.5 text-xs font-bold transition disabled:opacity-40 ${
                    costing.vatPercent === rate && costing.vatEnabled
                      ? 'border-teal-600 bg-teal-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  {rate}%
                </button>
              ))}
            </div>
          </div>

          {/* FOC */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Chính sách FOC
              </label>
              <input
                type="checkbox"
                aria-label="Bật tính FOC"
                checked={costing.focEnabled}
                onChange={(e) => updateCostingConfig({ focEnabled: e.target.checked })}
                className="h-4 w-4 accent-teal-600"
              />
            </div>
            <div className="mt-1.5 flex items-center gap-1.5">
              <span className="text-[11px] text-slate-500">Cứ</span>
              <input
                type="number"
                min={1}
                max={100}
                disabled={!costing.focEnabled}
                aria-label="Ngưỡng FOC"
                value={costing.focThreshold}
                onChange={(e) =>
                  updateCostingConfig({
                    focThreshold: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                  })
                }
                className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center text-sm font-bold text-slate-900 outline-none disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <span className="text-[11px] text-slate-500">→ 1 FOC</span>
            </div>
          </div>

          {/* Rounding step */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Làm tròn giá bán
            </label>
            <div className="mt-1.5 flex items-center gap-1.5">
              {([1000, 10000] as const).map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => updateCostingConfig({ roundingStep: step })}
                  className={`flex-1 rounded-lg border py-1.5 text-xs font-bold transition ${
                    costing.roundingStep === step
                      ? 'border-teal-600 bg-teal-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  {step === 1000 ? '1.000đ' : '10.000đ'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Pricing Matrix Table + Cost Structure Donut Chart */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Horizontal Pricing Matrix */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs xl:col-span-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Bảng giá chiết tính theo quy mô đoàn
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nhấn vào tiêu đề cột để xem biểu đồ cơ cấu giá thành tương ứng
              </p>
            </div>
          </div>

          <div className="custom-scrollbar overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="py-2.5 pr-3 font-semibold text-slate-500 dark:text-slate-400">
                    Hạng mục (VNĐ/khách)
                  </th>
                  {matrixResults.map((row) => {
                    const active = row.groupSize === effectiveActiveGroup;
                    return (
                      <th
                        key={row.groupSize}
                        className={`cursor-pointer rounded-t-lg px-3 py-2.5 text-right font-bold transition ${
                          active
                            ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                            : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                        onClick={() => updateCostingConfig({ activeGroupSize: row.groupSize })}
                      >
                        Đoàn {row.groupSize} khách
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                <tr>
                  <td className="py-2 pr-3 text-slate-600 dark:text-slate-400">
                    Số suất FOC miễn phí
                  </td>
                  {matrixResults.map((row) => (
                    <td
                      key={row.groupSize}
                      className={`px-3 py-2 text-right font-medium ${
                        row.groupSize === effectiveActiveGroup
                          ? 'bg-teal-50/50 dark:bg-teal-950/30'
                          : ''
                      }`}
                    >
                      {row.focCount} suất
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-slate-600 dark:text-slate-400">
                    Chi phí cố định / khách (FC ÷ N)
                  </td>
                  {matrixResults.map((row) => (
                    <td
                      key={row.groupSize}
                      className={`px-3 py-2 text-right tabular-nums ${
                        row.groupSize === effectiveActiveGroup
                          ? 'bg-teal-50/50 dark:bg-teal-950/30'
                          : ''
                      }`}
                    >
                      {formatCurrencyVnd(row.fixedPerPax)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-slate-600 dark:text-slate-400">
                    Phân bổ FOC / khách
                  </td>
                  {matrixResults.map((row) => (
                    <td
                      key={row.groupSize}
                      className={`px-3 py-2 text-right tabular-nums ${
                        row.groupSize === effectiveActiveGroup
                          ? 'bg-teal-50/50 dark:bg-teal-950/30'
                          : ''
                      }`}
                    >
                      {formatCurrencyVnd(row.focPerPax)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-slate-600 dark:text-slate-400">
                    Chi phí biến đổi / khách (VC)
                  </td>
                  {matrixResults.map((row) => (
                    <td
                      key={row.groupSize}
                      className={`px-3 py-2 text-right tabular-nums ${
                        row.groupSize === effectiveActiveGroup
                          ? 'bg-teal-50/50 dark:bg-teal-950/30'
                          : ''
                      }`}
                    >
                      {formatCurrencyVnd(row.totalVC)}
                    </td>
                  ))}
                </tr>
                <tr className="bg-slate-50/70 font-semibold dark:bg-slate-800/40">
                  <td className="py-2 pr-3 text-slate-800 dark:text-slate-100">
                    Giá vốn Net / khách
                  </td>
                  {matrixResults.map((row) => (
                    <td
                      key={row.groupSize}
                      className={`px-3 py-2 text-right tabular-nums text-slate-900 dark:text-white ${
                        row.groupSize === effectiveActiveGroup
                          ? 'bg-teal-50/70 dark:bg-teal-950/40'
                          : ''
                      }`}
                    >
                      {formatCurrencyVnd(row.net)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-slate-600 dark:text-slate-400">
                    Lợi nhuận (+{costing.markupPercent}%)
                  </td>
                  {matrixResults.map((row) => (
                    <td
                      key={row.groupSize}
                      className={`px-3 py-2 text-right tabular-nums text-emerald-600 dark:text-emerald-400 ${
                        row.groupSize === effectiveActiveGroup
                          ? 'bg-teal-50/50 dark:bg-teal-950/30'
                          : ''
                      }`}
                    >
                      +{formatCurrencyVnd(row.profitPerPax)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-slate-600 dark:text-slate-400">
                    Hoa hồng đại lý ({costing.commissionPercent}%)
                  </td>
                  {matrixResults.map((row) => (
                    <td
                      key={row.groupSize}
                      className={`px-3 py-2 text-right tabular-nums text-amber-600 dark:text-amber-400 ${
                        row.groupSize === effectiveActiveGroup
                          ? 'bg-teal-50/50 dark:bg-teal-950/30'
                          : ''
                      }`}
                    >
                      +{formatCurrencyVnd(row.commissionPerPax)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-slate-600 dark:text-slate-400">
                    Giá bán trước VAT (Pre-VAT)
                  </td>
                  {matrixResults.map((row) => (
                    <td
                      key={row.groupSize}
                      className={`px-3 py-2 text-right tabular-nums ${
                        row.groupSize === effectiveActiveGroup
                          ? 'bg-teal-50/50 dark:bg-teal-950/30'
                          : ''
                      }`}
                    >
                      {formatCurrencyVnd(row.preVat)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-slate-600 dark:text-slate-400">
                    Thuế VAT ({costing.vatEnabled ? `${costing.vatPercent}%` : 'Tắt'})
                  </td>
                  {matrixResults.map((row) => (
                    <td
                      key={row.groupSize}
                      className={`px-3 py-2 text-right tabular-nums text-rose-600 dark:text-rose-400 ${
                        row.groupSize === effectiveActiveGroup
                          ? 'bg-teal-50/50 dark:bg-teal-950/30'
                          : ''
                      }`}
                    >
                      {formatCurrencyVnd(row.vatPerPax)}
                    </td>
                  ))}
                </tr>
                <tr className="border-t-2 border-teal-500/30 bg-teal-50/60 dark:bg-teal-950/35">
                  <td className="py-3 pr-3 text-sm font-bold text-teal-800 dark:text-teal-300">
                    Giá bán đề xuất / khách
                  </td>
                  {matrixResults.map((row) => (
                    <td
                      key={row.groupSize}
                      data-group-final={row.groupSize}
                      className={`px-3 py-3 text-right text-sm font-bold tabular-nums ${
                        row.groupSize === effectiveActiveGroup
                          ? 'bg-teal-600 text-white'
                          : 'text-teal-700 dark:text-teal-300'
                      }`}
                    >
                      {formatCurrencyVnd(row.finalPrice)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-slate-500 dark:text-slate-400">
                    Tổng doanh thu dự kiến
                  </td>
                  {matrixResults.map((row) => (
                    <td
                      key={row.groupSize}
                      className={`px-3 py-2 text-right font-semibold tabular-nums text-slate-700 dark:text-slate-200 ${
                        row.groupSize === effectiveActiveGroup
                          ? 'bg-teal-50/50 dark:bg-teal-950/30'
                          : ''
                      }`}
                    >
                      {formatCurrencyVnd(row.totalRevenue)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Cost Structure Donut Chart */}
        <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-xs xl:col-span-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Cơ cấu giá bán — Đoàn {effectiveActiveGroup} khách
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Phân bổ các thành phần cấu thành giá bán 1 khách
            </p>
          </div>

          {chartSlices.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-10 text-xs text-slate-500">
              Thêm chi phí cố định hoặc biến đổi để xem biểu đồ cơ cấu.
            </div>
          ) : (
            <>
              <div className="h-[220px] w-full min-w-0">
                <ResponsiveContainer width="100%" height={220} minWidth={0}>
                  <PieChart>
                    <Pie
                      data={chartSlices}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={86}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {chartSlices.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) => formatCurrencyVnd(Number(val ?? 0))}
                      contentStyle={tooltipStyle}
                      itemStyle={{ color: darkMode ? '#f8fafc' : '#0f172a' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                {chartSlices.map((slice) => {
                  const pct =
                    activeResult.rawFinal > 0
                      ? Math.round((slice.value / activeResult.rawFinal) * 1000) / 10
                      : 0;
                  return (
                    <div key={slice.key} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="text-slate-600 dark:text-slate-300">{slice.name}</span>
                      </div>
                      <div className="flex items-center gap-2 tabular-nums">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {formatCurrencyVnd(slice.value)}
                        </span>
                        <span className="w-10 text-right text-[11px] text-slate-400">{pct}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Fixed Costs & Variable Costs Editors */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Fixed Costs (FC) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Chi phí cố định cả đoàn (FC)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tổng FC: <strong className="text-slate-800 dark:text-slate-100">{formatCurrencyVnd(totalFC)}</strong> · Chia đều cho số khách trả tiền
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                addCostItem('fixed', {
                  name: 'Hạng mục cố định mới',
                  amount: 1000000,
                  unitLabel: 'trọn gói',
                  quantity: 1,
                  source: 'manual',
                  category: 'other',
                })
              }
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Thêm FC</span>
            </button>
          </div>

          {/* Quick vehicle/guide presets */}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {FIXED_QUICK_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => addCostItem('fixed', preset)}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-teal-400 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-600"
              >
                <Plus className="h-3 w-3" />
                {preset.name.split(' (')[0]}
              </button>
            ))}
          </div>

          <div className="mt-3 space-y-2">
            {costing.fixedCosts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400 dark:border-slate-800">
                Chưa có chi phí cố định. Nhấn gợi ý xe 16/29/45 chỗ hoặc &ldquo;Thêm FC&rdquo;.
              </div>
            ) : (
              costing.fixedCosts.map((item) => (
                <div
                  key={item.id}
                  className="grid grid-cols-12 items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 p-2.5 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="col-span-12 sm:col-span-5">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => updateCostItem('fixed', item.id, { name: e.target.value })}
                      className="w-full rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-xs font-semibold text-slate-900 outline-none focus:border-teal-500 focus:bg-white dark:text-white dark:focus:bg-slate-900"
                    />
                    <div className="mt-0.5 flex items-center gap-1.5 px-1.5">
                      <select
                        value={item.category}
                        onChange={(e) =>
                          updateCostItem('fixed', item.id, {
                            category: e.target.value as CostItem['category'],
                          })
                        }
                        className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      >
                        {COST_CATEGORIES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={item.unitLabel}
                        onChange={(e) =>
                          updateCostItem('fixed', item.id, { unitLabel: e.target.value })
                        }
                        placeholder="đơn vị"
                        className="w-20 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      />
                    </div>
                  </div>

                  <div className="col-span-3 sm:col-span-2">
                    <label className="block text-[10px] text-slate-400">SL</label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={item.quantity}
                      onChange={(e) =>
                        updateCostItem('fixed', item.id, {
                          quantity: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="col-span-6 sm:col-span-4">
                    <label className="block text-[10px] text-slate-400">Đơn giá (VNĐ)</label>
                    <input
                      type="number"
                      min={0}
                      step={50000}
                      value={item.amount}
                      onChange={(e) =>
                        updateCostItem('fixed', item.id, {
                          amount: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="col-span-3 flex flex-col items-end justify-center sm:col-span-1">
                    <button
                      type="button"
                      onClick={() => deleteCostItem('fixed', item.id)}
                      title="Xóa dòng này"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Variable Costs (VC/pax) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Chi phí biến đổi / khách (VC)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tổng VC: <strong className="text-slate-800 dark:text-slate-100">{formatCurrencyVnd(totalVC)}/khách</strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleSyncTimeline}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-700 transition hover:bg-teal-100 dark:border-teal-800/80 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Đồng bộ dự toán từ Timeline</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  addCostItem('variable', {
                    name: 'Hạng mục biến đổi mới',
                    amount: 100000,
                    unitLabel: 'khách',
                    quantity: 1,
                    source: 'manual',
                    category: 'other',
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Thêm VC</span>
              </button>
            </div>
          </div>

          {/* Quick VC presets */}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {VARIABLE_QUICK_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => addCostItem('variable', preset)}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-teal-400 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-600"
              >
                <Plus className="h-3 w-3" />
                {preset.name.split(' (')[0]}
              </button>
            ))}
          </div>

          <div className="mt-3 space-y-2">
            {costing.variableCosts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400 dark:border-slate-800">
                Chưa có chi phí biến đổi. Nhấn &ldquo;Đồng bộ dự toán từ Timeline&rdquo; hoặc thêm thủ công.
              </div>
            ) : (
              costing.variableCosts.map((item) => (
                <div
                  key={item.id}
                  data-cost-source={item.source ?? 'manual'}
                  className="grid grid-cols-12 items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 p-2.5 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="col-span-12 sm:col-span-5">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) =>
                          updateCostItem('variable', item.id, { name: e.target.value })
                        }
                        className="w-full rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-xs font-semibold text-slate-900 outline-none focus:border-teal-500 focus:bg-white dark:text-white dark:focus:bg-slate-900"
                      />
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 px-1.5">
                      {item.source === 'timeline' && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                          <Sparkles className="h-2.5 w-2.5" />
                          Timeline
                        </span>
                      )}
                      <select
                        value={item.category}
                        onChange={(e) =>
                          updateCostItem('variable', item.id, {
                            category: e.target.value as CostItem['category'],
                          })
                        }
                        className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      >
                        {COST_CATEGORIES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={item.unitLabel}
                        onChange={(e) =>
                          updateCostItem('variable', item.id, { unitLabel: e.target.value })
                        }
                        placeholder="đơn vị"
                        className="w-18 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      />
                    </div>
                  </div>

                  <div className="col-span-3 sm:col-span-2">
                    <label className="block text-[10px] text-slate-400">SL</label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={item.quantity}
                      onChange={(e) =>
                        updateCostItem('variable', item.id, {
                          quantity: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="col-span-6 sm:col-span-4">
                    <label className="block text-[10px] text-slate-400">Đơn giá (VNĐ)</label>
                    <input
                      type="number"
                      min={0}
                      step={10000}
                      value={item.amount}
                      onChange={(e) =>
                        updateCostItem('variable', item.id, {
                          amount: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="col-span-3 flex flex-col items-end justify-center sm:col-span-1">
                    <button
                      type="button"
                      onClick={() => deleteCostItem('variable', item.id)}
                      title="Xóa dòng này"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
