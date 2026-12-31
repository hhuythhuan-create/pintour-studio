import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  BarChart3,
  Calculator,
  Check,
  Coins,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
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
import { springCrisp, springData } from '../../utils/motion';
import { MorphActionButton, MorphText, RollingNumber } from '../MotionPrimitives';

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

const DEFAULT_GROUP_SIZES = [10, 16, 25, 40];
const DEFAULT_CUSTOM_GROUP_SIZE = 20;

interface MatrixColumn {
  key: string;
  kind: 'preset' | 'custom';
  presetIndex: number;
  size: number;
  result: ReturnType<typeof calculateCostingForGroup>;
}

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
  const [barChartMode, setBarChartMode] = useState<'days' | 'categories'>('days');
  const [hoveredBarKey, setHoveredBarKey] = useState<string | null>(null);

  // Sanitized custom group size (1..999, default 20)
  const effectiveCustomGroupSize = useMemo(() => {
    const raw = costing.customGroupSize;
    if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 1) {
      return Math.min(999, Math.max(1, Math.floor(raw)));
    }
    return DEFAULT_CUSTOM_GROUP_SIZE;
  }, [costing.customGroupSize]);

  // Controlled text draft so users can freely clear & retype without NaN/0 glitches
  const [customInputDraft, setCustomInputDraft] = useState<string>(
    String(effectiveCustomGroupSize)
  );
  const [isEditingCustomInput, setIsEditingCustomInput] = useState(false);

  // Sync draft when switching tour or changing via +/- buttons
  useEffect(() => {
    if (!isEditingCustomInput) {
      setCustomInputDraft(String(effectiveCustomGroupSize));
    }
  }, [effectiveCustomGroupSize, tour.id, isEditingCustomInput]);

  // Inline editing state for preset milestone columns (10 / 16 / 25 / 40)
  const [editingPresetIdx, setEditingPresetIdx] = useState<number | null>(null);
  const [editingPresetDraft, setEditingPresetDraft] = useState('');

  useEffect(() => {
    setEditingPresetIdx(null);
  }, [tour.id]);

  const sortedGroupSizes = useMemo(
    () =>
      Array.from(
        new Set(
          costing.groupSizes
            .filter((n) => Number.isFinite(n) && n >= 1)
            .map((n) => Math.min(999, Math.floor(n)))
        )
      ).sort((a, b) => a - b),
    [costing.groupSizes]
  );

  const isDefaultGroupSizes = useMemo(
    () =>
      sortedGroupSizes.length === DEFAULT_GROUP_SIZES.length &&
      sortedGroupSizes.every((v, i) => v === DEFAULT_GROUP_SIZES[i]),
    [sortedGroupSizes]
  );

  const isCustomColumnActive = useMemo(() => {
    if (costing.activeColumnKey === 'custom') return true;
    if (costing.activeColumnKey === 'preset') return false;
    return (
      !sortedGroupSizes.includes(costing.activeGroupSize) &&
      costing.activeGroupSize === effectiveCustomGroupSize
    );
  }, [costing.activeColumnKey, costing.activeGroupSize, sortedGroupSizes, effectiveCustomGroupSize]);

  const effectiveActiveGroup = useMemo(() => {
    if (isCustomColumnActive) return effectiveCustomGroupSize;
    if (sortedGroupSizes.includes(costing.activeGroupSize)) return costing.activeGroupSize;
    return sortedGroupSizes[0] ?? 16;
  }, [isCustomColumnActive, effectiveCustomGroupSize, sortedGroupSizes, costing.activeGroupSize]);

  // Columns with fixed unique React keys (`preset-0`..`preset-n` and `custom`) to prevent duplicate keys
  const matrixColumns = useMemo<MatrixColumn[]>(() => {
    const presetCols: MatrixColumn[] = sortedGroupSizes.map((size, idx) => ({
      key: `preset-${idx}`,
      kind: 'preset',
      presetIndex: idx,
      size,
      result: calculateCostingForGroup(costing, size),
    }));
    const customCol: MatrixColumn = {
      key: 'custom',
      kind: 'custom',
      presetIndex: -1,
      size: effectiveCustomGroupSize,
      result: calculateCostingForGroup(costing, effectiveCustomGroupSize),
    };
    return [...presetCols, customCol];
  }, [costing, sortedGroupSizes, effectiveCustomGroupSize]);

  const activeResult = useMemo(
    () => calculateCostingForGroup(costing, effectiveActiveGroup),
    [costing, effectiveActiveGroup]
  );

  const applyCustomGroupSize = (nextSize: number) => {
    const clamped = Math.min(999, Math.max(1, Math.floor(nextSize)));
    setCustomInputDraft(String(clamped));
    updateCostingConfig({
      customGroupSize: clamped,
      activeGroupSize: clamped,
      activeColumnKey: 'custom',
    });
  };

  const handleCustomInputChange = (raw: string) => {
    // Allow empty string or digits only (max 3 digits for 1..999)
    const digitsOnly = raw.replace(/\D/g, '').slice(0, 3);
    setCustomInputDraft(digitsOnly);
    if (!digitsOnly) return;
    const parsed = Number.parseInt(digitsOnly, 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 999) {
      updateCostingConfig({
        customGroupSize: parsed,
        activeGroupSize: parsed,
        activeColumnKey: 'custom',
      });
    }
  };

  const handleCustomInputCommit = () => {
    setIsEditingCustomInput(false);
    const parsed = Number.parseInt(customInputDraft, 10);
    if (!Number.isFinite(parsed) || parsed < 1) {
      setCustomInputDraft(String(effectiveCustomGroupSize));
      return;
    }
    applyCustomGroupSize(parsed);
  };

  const handleStartEditPreset = (idx: number, currentSize: number) => {
    setEditingPresetIdx(idx);
    setEditingPresetDraft(String(currentSize));
  };

  const handleCommitEditPreset = (idx: number) => {
    const oldSize = sortedGroupSizes[idx];
    const parsed = Number.parseInt(editingPresetDraft.trim(), 10);
    setEditingPresetIdx(null);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 999) {
      onNotify('error', 'Số khách của mốc phải là số nguyên từ 1 đến 999.');
      return;
    }
    if (parsed === oldSize) return;
    if (sortedGroupSizes.some((s, i) => i !== idx && s === parsed)) {
      onNotify('info', `Mốc ${parsed} khách đã có sẵn trong bảng.`);
      return;
    }
    const nextSizes = sortedGroupSizes.map((s, i) => (i === idx ? parsed : s)).sort((a, b) => a - b);
    const wasSelected = !isCustomColumnActive && effectiveActiveGroup === oldSize;
    updateCostingConfig({
      groupSizes: nextSizes,
      ...(wasSelected ? { activeGroupSize: parsed, activeColumnKey: 'preset' as const } : {}),
    });
  };

  const handleResetDefaultGroupSizes = () => {
    updateCostingConfig({
      groupSizes: [...DEFAULT_GROUP_SIZES],
      ...(!isCustomColumnActive
        ? { activeGroupSize: DEFAULT_GROUP_SIZES[1], activeColumnKey: 'preset' as const }
        : {}),
    });
    setEditingPresetIdx(null);
    onNotify('info', 'Đã khôi phục 4 mốc quy mô đoàn mặc định (10 / 16 / 25 / 40 khách).');
  };

  const chartSlices = useMemo(() => buildCostStructureSlices(activeResult), [activeResult]);
  const totalFC = useMemo(() => sumCostItems(costing.fixedCosts), [costing.fixedCosts]);
  const totalVC = useMemo(() => sumCostItems(costing.variableCosts), [costing.variableCosts]);

  // SVG Ring Data: Booked/Deposited stops budget ratio vs total planned timeline stops budget
  const bookingBudgetRing = useMemo(() => {
    const allStops = tour.days.flatMap((d) => d.stops);
    const totalTimelineCost = allStops.reduce((s, st) => s + Math.max(0, st.estimatedCostPerPax), 0);
    const bookedTimelineCost = allStops
      .filter((st) => st.bookingStatus === 'confirmed' || st.bookingStatus === 'deposited')
      .reduce((s, st) => s + Math.max(0, st.estimatedCostPerPax), 0);
    const bookedStopCount = allStops.filter(
      (st) => st.bookingStatus === 'confirmed' || st.bookingStatus === 'deposited'
    ).length;

    const pct =
      totalTimelineCost > 0
        ? Math.round((bookedTimelineCost / totalTimelineCost) * 100)
        : allStops.length > 0
        ? Math.round((bookedStopCount / allStops.length) * 100)
        : 0;

    return {
      pct: Math.min(100, Math.max(0, pct)),
      bookedTimelineCost,
      totalTimelineCost,
      bookedStopCount,
      totalStops: allStops.length,
    };
  }, [tour.days]);

  // Interactive Staggered Bar Chart Data (By Day vs By Cost Category)
  const barChartItems = useMemo(() => {
    if (barChartMode === 'days') {
      return tour.days.map((d) => {
        const dayTotal = d.stops.reduce((sum, st) => sum + Math.max(0, st.estimatedCostPerPax), 0);
        return {
          key: d.id,
          shortLabel: `N${d.dayNumber}`,
          fullLabel: `Ngày ${d.dayNumber}: ${d.title}`,
          value: dayTotal,
          subtext: `${d.stops.length} điểm dừng`,
        };
      });
    }

    const catMap = new Map<CostItem['category'], number>();
    for (const item of costing.variableCosts) {
      const val = Math.max(0, item.amount) * Math.max(0, item.quantity);
      catMap.set(item.category, (catMap.get(item.category) ?? 0) + val);
    }
    const perPaxDiv = Math.max(1, effectiveActiveGroup);
    for (const item of costing.fixedCosts) {
      const val = (Math.max(0, item.amount) * Math.max(0, item.quantity)) / perPaxDiv;
      catMap.set(item.category, (catMap.get(item.category) ?? 0) + val);
    }

    return COST_CATEGORIES.map((c) => ({
      key: c.value,
      shortLabel: c.label.split(' ')[0],
      fullLabel: `${c.label} (đoàn ${effectiveActiveGroup} khách)`,
      value: Math.round(catMap.get(c.value) ?? 0),
      subtext: 'VNĐ / khách',
    })).filter((row) => row.value > 0);
  }, [barChartMode, tour.days, costing.variableCosts, costing.fixedCosts, effectiveActiveGroup]);

  const maxBarValue = useMemo(
    () => Math.max(1, ...barChartItems.map((b) => b.value)),
    [barChartItems]
  );

  const activeHoveredBar = useMemo(
    () => barChartItems.find((b) => b.key === hoveredBarKey) ?? null,
    [barChartItems, hoveredBarKey]
  );

  const totalBarsSum = useMemo(
    () => barChartItems.reduce((sum, b) => sum + b.value, 0),
    [barChartItems]
  );

  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - bookingBudgetRing.pct / 100);

  const handleAddGroupSize = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.floor(Number(newGroupSizeDraft));
    if (!Number.isFinite(num) || num <= 0 || num > 999) {
      onNotify('error', 'Mốc số lượng khách phải từ 1 đến 999.');
      return;
    }
    if (sortedGroupSizes.includes(num)) {
      updateCostingConfig({ activeGroupSize: num, activeColumnKey: 'preset' });
      setNewGroupSizeDraft('');
      return;
    }
    const nextSizes = [...sortedGroupSizes, num].sort((a, b) => a - b);
    updateCostingConfig({
      groupSizes: nextSizes,
      activeGroupSize: num,
      activeColumnKey: 'preset',
    });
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
      activeGroupSize:
        !isCustomColumnActive && costing.activeGroupSize === size
          ? next[0]
          : costing.activeGroupSize,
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
    borderColor: darkMode ? '#334155' : '#D4ECE7',
    color: darkMode ? '#f8fafc' : '#12303B',
    borderRadius: '12px',
    fontSize: '12px',
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Cards for active group size */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div
          className="rounded-2xl border border-[#008F72]/30 p-4 text-white shadow-sm"
          style={{ background: 'linear-gradient(135deg, #00A886 0%, #198EA0 65%, #247BA0 100%)' }}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-white/85">
            <span>Giá bán đề xuất ({effectiveActiveGroup} khách)</span>
            <Calculator className="h-4 w-4 text-[#FFD166]" />
          </div>
          <div
            data-testid="active-final-price"
            className="mt-1.5 text-2xl font-extrabold tracking-tight"
          >
            <RollingNumber value={activeResult.finalPrice} format={formatCurrencyVnd} />
          </div>
          <div className="mt-1 text-[11px] text-white/85">
            Làm tròn {formatCurrencyVnd(costing.roundingStep)} ·{' '}
            {costing.vatEnabled ? `Đã gồm VAT ${costing.vatPercent}%` : 'Chưa gồm VAT'}
          </div>
        </div>

        <div className="rounded-2xl border border-[#D4ECE7] bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-semibold text-[#54727D] dark:text-slate-400">
            <span>Giá vốn Net / khách</span>
            <Coins className="h-4 w-4 text-[#247BA0]" />
          </div>
          <div
            data-testid="active-net-price"
            className="mt-1.5 text-xl font-extrabold text-[#12303B] dark:text-white"
          >
            <RollingNumber value={Math.round(activeResult.net)} format={formatCurrencyVnd} />
          </div>
          <div className="mt-1 text-[11px] text-[#54727D] dark:text-slate-400">
            Cố định {formatCurrencyVnd(activeResult.fixedPerPax)} + Biến đổi{' '}
            {formatCurrencyVnd(activeResult.totalVC)}
          </div>
        </div>

        <div className="rounded-2xl border border-[#D4ECE7] bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-semibold text-[#54727D] dark:text-slate-400">
            <span>Lợi nhuận gộp dự kiến (đoàn)</span>
            <TrendingUp className="h-4 w-4 text-[#00A886]" />
          </div>
          <div className="mt-1.5 text-xl font-extrabold text-[#00A886] dark:text-emerald-400">
            <RollingNumber value={Math.round(activeResult.totalProfit)} format={formatCurrencyVnd} />
          </div>
          <div className="mt-1 text-[11px] text-[#54727D] dark:text-slate-400">
            Markup {costing.markupPercent}% · {formatCurrencyVnd(activeResult.profitPerPax)}/khách
          </div>
        </div>

        <div className="rounded-2xl border border-[#D4ECE7] bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-semibold text-[#54727D] dark:text-slate-400">
            <span>Chính sách FOC &amp; Doanh thu</span>
            <Users className="h-4 w-4 text-[#FF6B5B]" />
          </div>
          <div className="mt-1.5 text-xl font-extrabold text-[#12303B] dark:text-white">
            <RollingNumber value={Math.round(activeResult.totalRevenue)} format={formatCurrencyVnd} />
          </div>
          <div className="mt-1 text-[11px] text-[#54727D] dark:text-slate-400">
            {costing.focEnabled
              ? `${activeResult.focCount} suất FOC (+${formatCurrencyVnd(activeResult.focPerPax)}/khách trả tiền)`
              : 'Đang tắt tính FOC'}
          </div>
        </div>
      </div>

      {/* Live Data Motion Strip: SVG Budget Progress Ring + Interactive Staggered Bar Chart */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* SVG Progress Ring (strokeDashoffset animated with springData) */}
        <div className="flex items-center gap-4 rounded-2xl border border-[#D4ECE7] bg-white p-4 shadow-sm xl:col-span-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="relative h-24 w-24 shrink-0">
            <svg viewBox="0 0 96 96" className="h-full w-full -rotate-90" aria-hidden="true">
              <circle
                cx="48"
                cy="48"
                r={ringRadius}
                fill="none"
                stroke="#E8F5F3"
                strokeWidth="8"
                className="dark:stroke-slate-800"
              />
              <motion.circle
                cx="48"
                cy="48"
                r={ringRadius}
                fill="none"
                stroke="#00A886"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                initial={{ strokeDashoffset: ringCircumference }}
                animate={{ strokeDashoffset: ringDashOffset }}
                transition={springData}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <RollingNumber
                value={bookingBudgetRing.pct}
                format={(v) => `${v}%`}
                className="text-base font-extrabold text-[#12303B] dark:text-white"
              />
              <span className="text-[9px] font-bold text-[#54727D] uppercase">Đã đặt</span>
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-extrabold text-[#12303B] dark:text-white">
              Tỷ trọng ngân sách đã chốt
            </h3>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[#54727D] dark:text-slate-400">
              {bookingBudgetRing.bookedStopCount}/{bookingBudgetRing.totalStops} điểm dừng đã đặt
              cọc hoặc xác nhận trên lịch trình.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className="font-bold text-[#008F72] dark:text-teal-400">
                <RollingNumber
                  value={bookingBudgetRing.bookedTimelineCost}
                  format={formatCurrencyVnd}
                />
              </span>
              <span className="text-[#54727D] dark:text-slate-400">
                / {formatCurrencyVnd(bookingBudgetRing.totalTimelineCost)} dự kiến
              </span>
            </div>
          </div>
        </div>

        {/* Interactive Wave-Staggered Bar Chart with MorphText Header */}
        <div className="rounded-2xl border border-[#D4ECE7] bg-white p-4 shadow-sm xl:col-span-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#12303B] dark:text-white">
                <BarChart3 className="h-4 w-4 shrink-0 text-[#00A886]" />
                <MorphText
                  text={
                    activeHoveredBar
                      ? activeHoveredBar.fullLabel
                      : barChartMode === 'days'
                      ? 'Chi phí dự kiến theo từng ngày (VNĐ/khách)'
                      : `Phân bổ chi phí theo nhóm (đoàn ${effectiveActiveGroup} khách)`
                  }
                />
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-xs">
                <span className="font-extrabold text-[#008F72] dark:text-teal-400">
                  <RollingNumber
                    value={activeHoveredBar ? activeHoveredBar.value : totalBarsSum}
                    format={formatCurrencyVnd}
                  />
                </span>
                <span className="text-[11px] text-[#54727D] dark:text-slate-400">
                  <MorphText
                    text={
                      activeHoveredBar
                        ? activeHoveredBar.subtext
                        : 'Di chuột lên cột để xem chi phí chi tiết'
                    }
                  />
                </span>
              </div>
            </div>

            <div className="inline-flex items-center rounded-full border border-[#D4ECE7] bg-[#F2FAF8] p-0.5 dark:border-slate-700 dark:bg-slate-800">
              {(
                [
                  { id: 'days', label: 'Theo ngày' },
                  { id: 'categories', label: 'Theo nhóm' },
                ] as const
              ).map((opt) => {
                const active = barChartMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setBarChartMode(opt.id);
                      setHoveredBarKey(null);
                    }}
                    className={`relative rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors duration-200 ${
                      active
                        ? 'text-white'
                        : 'text-[#54727D] hover:text-[#12303B] dark:text-slate-300'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="costingBarModeCapsule"
                        transition={springCrisp}
                        className="absolute inset-0 rounded-full bg-[#00A886] shadow-xs will-change-transform"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {barChartItems.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#54727D]">
              Chưa có dữ liệu chi phí để hiển thị biểu đồ cột.
            </div>
          ) : (
            <div
              key={barChartMode}
              className="mt-3 flex h-28 items-end gap-2.5 border-t border-[#E8F5F3] pt-3 dark:border-slate-800"
              onMouseLeave={() => setHoveredBarKey(null)}
            >
              {barChartItems.map((bar, idx) => {
                const ratio = Math.max(0.08, bar.value / maxBarValue);
                const isHovered = hoveredBarKey === bar.key;
                return (
                  <div
                    key={bar.key}
                    onMouseEnter={() => setHoveredBarKey(bar.key)}
                    className="flex h-full min-w-0 flex-1 cursor-pointer flex-col items-center justify-end gap-1.5"
                  >
                    <div className="relative flex h-full w-full items-end justify-center overflow-hidden rounded-t-xl bg-[#F2FAF8] dark:bg-slate-800/60">
                      <motion.div
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: ratio }}
                        transition={{ ...springData, delay: idx * 0.035 }}
                        style={{ originY: 1 }}
                        className={`h-full w-full rounded-t-xl transition-colors duration-200 will-change-transform ${
                          isHovered
                            ? 'bg-[#00A886]'
                            : hoveredBarKey
                            ? 'bg-[#247BA0]/35'
                            : 'bg-[#247BA0]/75 hover:bg-[#00A886]'
                        }`}
                      />
                    </div>
                    <span
                      className={`max-w-full truncate text-[10.5px] font-bold transition-colors duration-150 ${
                        isHovered
                          ? 'text-[#008F72] dark:text-teal-300'
                          : 'text-[#54727D] dark:text-slate-400'
                      }`}
                    >
                      {bar.shortLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Parameters Panel */}
      <div className="rounded-2xl border border-[#D4ECE7] bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8F5F3] pb-3 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-extrabold text-[#12303B] dark:text-white">
              Thông số chiết tính &amp; Mốc số lượng khách
            </h3>
            <p className="text-xs text-[#54727D] dark:text-slate-400">
              Công thức: Net = (Tổng FC + FOC Pool) / N + Tổng VC · Pre-VAT = Net × (1 + Markup) / (1 − Hoa hồng)
            </p>
          </div>

          {/* Group size pills + add (layoutId="costingGroupSizeCapsule") */}
          <div className="flex flex-wrap items-center gap-1.5">
            {sortedGroupSizes.map((size) => {
              const isSelected = !isCustomColumnActive && size === effectiveActiveGroup;
              return (
                <div
                  key={size}
                  className={`relative inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold transition-colors duration-200 ${
                    isSelected
                      ? 'border-transparent text-white'
                      : 'border-[#D4ECE7] bg-[#F2FAF8] text-[#12303B] hover:border-[#00A886] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="costingGroupSizeCapsule"
                      transition={springCrisp}
                      className="absolute inset-0 rounded-full bg-[#00A886] shadow-xs will-change-transform"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      updateCostingConfig({ activeGroupSize: size, activeColumnKey: 'preset' })
                    }
                    className="relative z-10"
                  >
                    {size} khách
                  </button>
                  {sortedGroupSizes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveGroupSize(size)}
                      aria-label={`Xóa mốc ${size} khách`}
                      className={`relative z-10 rounded-full p-0.5 transition-colors ${
                        isSelected
                          ? 'text-white/80 hover:bg-white/20'
                          : 'text-[#54727D] hover:text-[#FF6B5B]'
                      }`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}

            {!isDefaultGroupSizes && (
              <button
                type="button"
                onClick={handleResetDefaultGroupSizes}
                title="Khôi phục 4 mốc mặc định (10 / 16 / 25 / 40 khách)"
                className="btn-tactile inline-flex h-7 items-center gap-1 rounded-full border border-[#D4ECE7] bg-white px-2.5 text-[11px] font-bold text-[#247BA0] hover:border-[#00A886] hover:text-[#008F72] dark:border-slate-700 dark:bg-slate-800 dark:text-sky-300"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Mặc định</span>
              </button>
            )}

            <form onSubmit={handleAddGroupSize} className="flex items-center gap-1">
              <input
                type="number"
                min={1}
                max={999}
                value={newGroupSizeDraft}
                onChange={(e) => setNewGroupSizeDraft(e.target.value)}
                placeholder="+ Mốc..."
                aria-label="Thêm mốc khách"
                className="h-7 w-20 rounded-full border border-[#D4ECE7] bg-white px-2.5 text-xs text-[#12303B] outline-none focus:border-[#00A886] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              <button
                type="submit"
                className="btn-tactile inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#247BA0] text-xs font-bold text-white hover:bg-[#1e6888]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>

        {/* Formula Controls Grid — strict min-w-0 & flex-wrap so no card clips at right edge */}
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {/* Markup % */}
          <div className="min-w-0 rounded-2xl border border-[#D4ECE7]/80 bg-[#F2FAF8]/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
            <label className="block truncate text-[11px] font-bold text-[#54727D] dark:text-slate-300">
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
                className="min-w-0 w-full rounded-xl border border-[#D4ECE7] bg-white px-2.5 py-1.5 text-sm font-bold text-[#12303B] outline-none focus:border-[#00A886] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <span className="shrink-0 text-xs font-bold text-[#54727D]">%</span>
            </div>
          </div>

          {/* Commission % */}
          <div className="min-w-0 rounded-2xl border border-[#D4ECE7]/80 bg-[#F2FAF8]/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
            <label className="block truncate text-[11px] font-bold text-[#54727D] dark:text-slate-300">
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
                className="min-w-0 w-full rounded-xl border border-[#D4ECE7] bg-white px-2.5 py-1.5 text-sm font-bold text-[#12303B] outline-none focus:border-[#00A886] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <span className="shrink-0 text-xs font-bold text-[#54727D]">%</span>
            </div>
          </div>

          {/* VAT */}
          <div className="min-w-0 rounded-2xl border border-[#D4ECE7]/80 bg-[#F2FAF8]/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center justify-between gap-1">
              <label className="truncate text-[11px] font-bold text-[#54727D] dark:text-slate-300">
                Thuế VAT
              </label>
              <input
                type="checkbox"
                aria-label="Bật thuế VAT"
                checked={costing.vatEnabled}
                onChange={(e) => updateCostingConfig({ vatEnabled: e.target.checked })}
                className="h-4 w-4 shrink-0 accent-[#00A886]"
              />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {[8, 10].map((rate) => {
                const isSelected = costing.vatPercent === rate && costing.vatEnabled;
                return (
                  <button
                    key={rate}
                    type="button"
                    disabled={!costing.vatEnabled}
                    onClick={() => updateCostingConfig({ vatPercent: rate })}
                    className={`relative min-w-0 flex-1 rounded-xl border px-2 py-1.5 text-xs font-bold transition-colors duration-200 disabled:opacity-40 ${
                      isSelected
                        ? 'border-transparent text-white'
                        : 'border-[#D4ECE7] bg-white text-[#12303B] hover:bg-[#E8F5F3] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="costingVatRateCapsule"
                        transition={springCrisp}
                        className="absolute inset-0 rounded-xl bg-[#00A886] will-change-transform"
                      />
                    )}
                    <span className="relative z-10">{rate}%</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* FOC */}
          <div className="min-w-0 rounded-2xl border border-[#D4ECE7]/80 bg-[#F2FAF8]/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center justify-between gap-1">
              <label className="truncate text-[11px] font-bold text-[#54727D] dark:text-slate-300">
                Chính sách FOC
              </label>
              <input
                type="checkbox"
                aria-label="Bật tính FOC"
                checked={costing.focEnabled}
                onChange={(e) => updateCostingConfig({ focEnabled: e.target.checked })}
                className="h-4 w-4 shrink-0 accent-[#00A886]"
              />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="shrink-0 text-[11px] text-[#54727D]">Cứ</span>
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
                className="w-14 min-w-0 rounded-xl border border-[#D4ECE7] bg-white px-2 py-1 text-center text-sm font-bold text-[#12303B] outline-none disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <span className="shrink-0 text-[11px] text-[#54727D]">→ 1 FOC</span>
            </div>
          </div>

          {/* Rounding step */}
          <div className="min-w-0 rounded-2xl border border-[#D4ECE7]/80 bg-[#F2FAF8]/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
            <label className="block truncate text-[11px] font-bold text-[#54727D] dark:text-slate-300">
              Làm tròn giá bán
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {([1000, 10000] as const).map((step) => {
                const isSelected = costing.roundingStep === step;
                return (
                  <button
                    key={step}
                    type="button"
                    onClick={() => updateCostingConfig({ roundingStep: step })}
                    className={`relative min-w-0 flex-1 rounded-xl border px-1.5 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors duration-200 sm:text-xs ${
                      isSelected
                        ? 'border-transparent text-white'
                        : 'border-[#D4ECE7] bg-white text-[#12303B] hover:bg-[#E8F5F3] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="costingRoundingCapsule"
                        transition={springCrisp}
                        className="absolute inset-0 rounded-xl bg-[#00A886] will-change-transform"
                      />
                    )}
                    <span className="relative z-10">{step === 1000 ? '1.000đ' : '10.000đ'}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Pricing Matrix Table + Cost Structure Donut Chart */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Horizontal Pricing Matrix */}
        <div className="min-w-0 rounded-2xl border border-[#D4ECE7] bg-white p-4 shadow-sm xl:col-span-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-extrabold text-[#12303B] dark:text-white">
                  Bảng giá chiết tính theo quy mô đoàn
                </h3>
                {!isDefaultGroupSizes && (
                  <button
                    type="button"
                    onClick={handleResetDefaultGroupSizes}
                    title="Đặt lại 4 mốc mặc định 10 / 16 / 25 / 40"
                    className="btn-tactile inline-flex items-center gap-1 rounded-full border border-[#D4ECE7] bg-[#F2FAF8] px-2 py-0.5 text-[10.5px] font-bold text-[#247BA0] hover:border-[#00A886] hover:text-[#008F72] dark:border-slate-700 dark:bg-slate-800 dark:text-sky-300"
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                    <span>Mặc định</span>
                  </button>
                )}
              </div>
              <p className="text-xs text-[#54727D] dark:text-slate-400">
                Nhấn tiêu đề cột để xem biểu đồ cơ cấu · Bấm bút chì hoặc click đúp để đổi mốc
              </p>
            </div>

            {/* Custom Group Size Stepper Control */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#D4ECE7] bg-[#F2FAF8] px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800/80">
              <label
                htmlFor="custom-group-size-input"
                className="text-[11px] font-bold whitespace-nowrap text-[#12303B] dark:text-slate-200"
              >
                Số khách tùy chỉnh:
              </label>
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={effectiveCustomGroupSize <= 1}
                  onClick={() => applyCustomGroupSize(effectiveCustomGroupSize - 1)}
                  aria-label="Giảm số khách tùy chỉnh"
                  className="btn-tactile inline-flex h-6.5 w-6.5 items-center justify-center rounded-lg border border-[#D4ECE7] bg-white text-[#12303B] hover:border-[#00A886] hover:text-[#008F72] disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <input
                  id="custom-group-size-input"
                  type="text"
                  inputMode="numeric"
                  aria-label="Số khách tùy chỉnh"
                  value={customInputDraft}
                  onFocus={(e) => {
                    setIsEditingCustomInput(true);
                    e.currentTarget.select();
                  }}
                  onChange={(e) => handleCustomInputChange(e.target.value)}
                  onBlur={handleCustomInputCommit}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleCustomInputCommit();
                      e.currentTarget.blur();
                    }
                    if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      applyCustomGroupSize(effectiveCustomGroupSize + 1);
                    }
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      applyCustomGroupSize(effectiveCustomGroupSize - 1);
                    }
                  }}
                  className="h-6.5 w-14 rounded-lg border border-[#D4ECE7] bg-white px-1.5 text-center text-xs font-extrabold text-[#008F72] tabular-nums outline-none focus:border-[#00A886] focus:ring-2 focus:ring-[#00A886]/20 dark:border-slate-600 dark:bg-slate-900 dark:text-teal-300"
                />
                <button
                  type="button"
                  disabled={effectiveCustomGroupSize >= 999}
                  onClick={() => applyCustomGroupSize(effectiveCustomGroupSize + 1)}
                  aria-label="Tăng số khách tùy chỉnh"
                  className="btn-tactile inline-flex h-6.5 w-6.5 items-center justify-center rounded-lg border border-[#D4ECE7] bg-white text-[#12303B] hover:border-[#00A886] hover:text-[#008F72] disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
              <span className="text-[11px] font-semibold text-[#54727D] dark:text-slate-400">
                khách
              </span>
            </div>
          </div>

          <div className="custom-scrollbar w-full overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#D4ECE7] dark:border-slate-800">
                  <th className="py-2.5 pr-3 font-bold whitespace-nowrap text-[#54727D] dark:text-slate-400">
                    Hạng mục (VNĐ/khách)
                  </th>
                  {matrixColumns.map((col) => {
                    const active =
                      col.kind === 'custom'
                        ? isCustomColumnActive
                        : !isCustomColumnActive && col.size === effectiveActiveGroup;
                    const isEditingThis =
                      col.kind === 'preset' && editingPresetIdx === col.presetIndex;

                    return (
                      <th
                        key={col.key}
                        className={`cursor-pointer rounded-t-xl px-3 py-2.5 text-right font-bold whitespace-nowrap transition-colors duration-150 ${
                          col.kind === 'custom'
                            ? active
                              ? 'border-l border-[#00A886]/25 bg-[#FFF5F3] text-[#D94A3B] dark:border-teal-800 dark:bg-rose-950/40 dark:text-rose-300'
                              : 'border-l border-[#D4ECE7] bg-[#FFFBF0]/80 text-[#9A5B06] hover:bg-[#FFF5F3] dark:border-slate-800 dark:bg-amber-950/20 dark:text-amber-300'
                            : active
                            ? 'bg-[#E6F7F4] text-[#008F72] dark:bg-teal-950/60 dark:text-teal-300'
                            : 'text-[#12303B] hover:bg-[#F2FAF8] dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                        onClick={() => {
                          if (isEditingThis) return;
                          updateCostingConfig({
                            activeGroupSize: col.size,
                            activeColumnKey: col.kind,
                          });
                        }}
                        onDoubleClick={() => {
                          if (col.kind === 'preset') {
                            handleStartEditPreset(col.presetIndex, col.size);
                          }
                        }}
                      >
                        {col.kind === 'custom' ? (
                          <div className="inline-flex flex-col items-end leading-tight">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#FF6B5B]/15 px-1.5 py-0.2 text-[9.5px] font-extrabold text-[#D94A3B] uppercase dark:bg-rose-500/20 dark:text-rose-300">
                              Tùy chỉnh
                            </span>
                            <span className="mt-0.5 tabular-nums">
                              <RollingNumber value={col.size} format={(v) => `${v} khách`} />
                            </span>
                          </div>
                        ) : isEditingThis ? (
                          <div
                            className="inline-flex items-center justify-end gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="text"
                              inputMode="numeric"
                              autoFocus
                              aria-label="Chỉnh số khách của mốc"
                              value={editingPresetDraft}
                              onChange={(e) =>
                                setEditingPresetDraft(e.target.value.replace(/\D/g, '').slice(0, 3))
                              }
                              onBlur={() => handleCommitEditPreset(col.presetIndex)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleCommitEditPreset(col.presetIndex);
                                if (e.key === 'Escape') setEditingPresetIdx(null);
                              }}
                              className="h-6 w-12 rounded-md border border-[#00A886] bg-white px-1 text-center text-xs font-extrabold text-[#12303B] tabular-nums outline-none dark:bg-slate-900 dark:text-white"
                            />
                            <span className="text-[10px] font-semibold">khách</span>
                          </div>
                        ) : (
                          <div className="group inline-flex items-center justify-end gap-1">
                            <span className="tabular-nums">Đoàn {col.size} khách</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStartEditPreset(col.presetIndex, col.size);
                              }}
                              title={`Sửa mốc ${col.size} khách`}
                              aria-label={`Sửa mốc ${col.size} khách`}
                              className="rounded p-0.5 opacity-55 transition-opacity hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
                            >
                              <Pencil className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8F5F3] dark:divide-slate-800/80">
                <tr>
                  <td className="py-2 pr-3 whitespace-nowrap text-[#54727D] dark:text-slate-400">
                    Số suất FOC miễn phí
                  </td>
                  {matrixColumns.map((col) => {
                    const active =
                      col.kind === 'custom'
                        ? isCustomColumnActive
                        : !isCustomColumnActive && col.size === effectiveActiveGroup;
                    return (
                      <td
                        key={col.key}
                        className={`px-3 py-2 text-right font-medium whitespace-nowrap tabular-nums ${
                          col.kind === 'custom' ? 'border-l border-[#D4ECE7]/70 dark:border-slate-800' : ''
                        } ${
                          active
                            ? col.kind === 'custom'
                              ? 'bg-[#FFF5F3]/60 dark:bg-rose-950/25'
                              : 'bg-[#E6F7F4]/40 dark:bg-teal-950/30'
                            : col.kind === 'custom'
                            ? 'bg-[#FFFBF0]/45 dark:bg-amber-950/10'
                            : ''
                        }`}
                      >
                        {col.kind === 'custom' ? (
                          <RollingNumber value={col.result.focCount} format={(v) => `${v} suất`} />
                        ) : (
                          `${col.result.focCount} suất`
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="py-2 pr-3 whitespace-nowrap text-[#54727D] dark:text-slate-400">
                    Chi phí cố định / khách (FC ÷ N)
                  </td>
                  {matrixColumns.map((col) => {
                    const active =
                      col.kind === 'custom'
                        ? isCustomColumnActive
                        : !isCustomColumnActive && col.size === effectiveActiveGroup;
                    return (
                      <td
                        key={col.key}
                        className={`px-3 py-2 text-right whitespace-nowrap tabular-nums ${
                          col.kind === 'custom' ? 'border-l border-[#D4ECE7]/70 dark:border-slate-800' : ''
                        } ${
                          active
                            ? col.kind === 'custom'
                              ? 'bg-[#FFF5F3]/60 dark:bg-rose-950/25'
                              : 'bg-[#E6F7F4]/40 dark:bg-teal-950/30'
                            : col.kind === 'custom'
                            ? 'bg-[#FFFBF0]/45 dark:bg-amber-950/10'
                            : ''
                        }`}
                      >
                        {col.kind === 'custom' ? (
                          <RollingNumber
                            value={Math.round(col.result.fixedPerPax)}
                            format={formatCurrencyVnd}
                          />
                        ) : (
                          formatCurrencyVnd(col.result.fixedPerPax)
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="py-2 pr-3 whitespace-nowrap text-[#54727D] dark:text-slate-400">
                    Phân bổ FOC / khách
                  </td>
                  {matrixColumns.map((col) => {
                    const active =
                      col.kind === 'custom'
                        ? isCustomColumnActive
                        : !isCustomColumnActive && col.size === effectiveActiveGroup;
                    return (
                      <td
                        key={col.key}
                        className={`px-3 py-2 text-right whitespace-nowrap tabular-nums ${
                          col.kind === 'custom' ? 'border-l border-[#D4ECE7]/70 dark:border-slate-800' : ''
                        } ${
                          active
                            ? col.kind === 'custom'
                              ? 'bg-[#FFF5F3]/60 dark:bg-rose-950/25'
                              : 'bg-[#E6F7F4]/40 dark:bg-teal-950/30'
                            : col.kind === 'custom'
                            ? 'bg-[#FFFBF0]/45 dark:bg-amber-950/10'
                            : ''
                        }`}
                      >
                        {col.kind === 'custom' ? (
                          <RollingNumber
                            value={Math.round(col.result.focPerPax)}
                            format={formatCurrencyVnd}
                          />
                        ) : (
                          formatCurrencyVnd(col.result.focPerPax)
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="py-2 pr-3 whitespace-nowrap text-[#54727D] dark:text-slate-400">
                    Chi phí biến đổi / khách (VC)
                  </td>
                  {matrixColumns.map((col) => {
                    const active =
                      col.kind === 'custom'
                        ? isCustomColumnActive
                        : !isCustomColumnActive && col.size === effectiveActiveGroup;
                    return (
                      <td
                        key={col.key}
                        className={`px-3 py-2 text-right whitespace-nowrap tabular-nums ${
                          col.kind === 'custom' ? 'border-l border-[#D4ECE7]/70 dark:border-slate-800' : ''
                        } ${
                          active
                            ? col.kind === 'custom'
                              ? 'bg-[#FFF5F3]/60 dark:bg-rose-950/25'
                              : 'bg-[#E6F7F4]/40 dark:bg-teal-950/30'
                            : col.kind === 'custom'
                            ? 'bg-[#FFFBF0]/45 dark:bg-amber-950/10'
                            : ''
                        }`}
                      >
                        {formatCurrencyVnd(col.result.totalVC)}
                      </td>
                    );
                  })}
                </tr>
                <tr className="bg-[#F2FAF8]/80 font-bold dark:bg-slate-800/40">
                  <td className="py-2 pr-3 whitespace-nowrap text-[#12303B] dark:text-slate-100">
                    Giá vốn Net / khách
                  </td>
                  {matrixColumns.map((col) => {
                    const active =
                      col.kind === 'custom'
                        ? isCustomColumnActive
                        : !isCustomColumnActive && col.size === effectiveActiveGroup;
                    return (
                      <td
                        key={col.key}
                        className={`px-3 py-2 text-right whitespace-nowrap tabular-nums text-[#12303B] dark:text-white ${
                          col.kind === 'custom' ? 'border-l border-[#D4ECE7]/70 dark:border-slate-800' : ''
                        } ${
                          active
                            ? col.kind === 'custom'
                              ? 'bg-[#FFF5F3]/80 dark:bg-rose-950/35'
                              : 'bg-[#E6F7F4]/80 dark:bg-teal-950/40'
                            : col.kind === 'custom'
                            ? 'bg-[#FFFBF0]/55 dark:bg-amber-950/15'
                            : ''
                        }`}
                      >
                        {col.kind === 'custom' ? (
                          <RollingNumber
                            value={Math.round(col.result.net)}
                            format={formatCurrencyVnd}
                          />
                        ) : (
                          formatCurrencyVnd(col.result.net)
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="py-2 pr-3 whitespace-nowrap text-[#54727D] dark:text-slate-400">
                    Lợi nhuận (+{costing.markupPercent}%)
                  </td>
                  {matrixColumns.map((col) => {
                    const active =
                      col.kind === 'custom'
                        ? isCustomColumnActive
                        : !isCustomColumnActive && col.size === effectiveActiveGroup;
                    return (
                      <td
                        key={col.key}
                        className={`px-3 py-2 text-right font-semibold whitespace-nowrap tabular-nums text-[#00A886] dark:text-emerald-400 ${
                          col.kind === 'custom' ? 'border-l border-[#D4ECE7]/70 dark:border-slate-800' : ''
                        } ${
                          active
                            ? col.kind === 'custom'
                              ? 'bg-[#FFF5F3]/60 dark:bg-rose-950/25'
                              : 'bg-[#E6F7F4]/40 dark:bg-teal-950/30'
                            : col.kind === 'custom'
                            ? 'bg-[#FFFBF0]/45 dark:bg-amber-950/10'
                            : ''
                        }`}
                      >
                        {col.kind === 'custom' ? (
                          <RollingNumber
                            value={Math.round(col.result.profitPerPax)}
                            format={(v) => `+${formatCurrencyVnd(v)}`}
                          />
                        ) : (
                          `+${formatCurrencyVnd(col.result.profitPerPax)}`
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="py-2 pr-3 whitespace-nowrap text-[#54727D] dark:text-slate-400">
                    Hoa hồng đại lý ({costing.commissionPercent}%)
                  </td>
                  {matrixColumns.map((col) => {
                    const active =
                      col.kind === 'custom'
                        ? isCustomColumnActive
                        : !isCustomColumnActive && col.size === effectiveActiveGroup;
                    return (
                      <td
                        key={col.key}
                        className={`px-3 py-2 text-right font-semibold whitespace-nowrap tabular-nums text-[#B4690E] dark:text-amber-400 ${
                          col.kind === 'custom' ? 'border-l border-[#D4ECE7]/70 dark:border-slate-800' : ''
                        } ${
                          active
                            ? col.kind === 'custom'
                              ? 'bg-[#FFF5F3]/60 dark:bg-rose-950/25'
                              : 'bg-[#E6F7F4]/40 dark:bg-teal-950/30'
                            : col.kind === 'custom'
                            ? 'bg-[#FFFBF0]/45 dark:bg-amber-950/10'
                            : ''
                        }`}
                      >
                        {col.kind === 'custom' ? (
                          <RollingNumber
                            value={Math.round(col.result.commissionPerPax)}
                            format={(v) => `+${formatCurrencyVnd(v)}`}
                          />
                        ) : (
                          `+${formatCurrencyVnd(col.result.commissionPerPax)}`
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="py-2 pr-3 whitespace-nowrap text-[#54727D] dark:text-slate-400">
                    Giá bán trước VAT (Pre-VAT)
                  </td>
                  {matrixColumns.map((col) => {
                    const active =
                      col.kind === 'custom'
                        ? isCustomColumnActive
                        : !isCustomColumnActive && col.size === effectiveActiveGroup;
                    return (
                      <td
                        key={col.key}
                        className={`px-3 py-2 text-right whitespace-nowrap tabular-nums ${
                          col.kind === 'custom' ? 'border-l border-[#D4ECE7]/70 dark:border-slate-800' : ''
                        } ${
                          active
                            ? col.kind === 'custom'
                              ? 'bg-[#FFF5F3]/60 dark:bg-rose-950/25'
                              : 'bg-[#E6F7F4]/40 dark:bg-teal-950/30'
                            : col.kind === 'custom'
                            ? 'bg-[#FFFBF0]/45 dark:bg-amber-950/10'
                            : ''
                        }`}
                      >
                        {col.kind === 'custom' ? (
                          <RollingNumber
                            value={Math.round(col.result.preVat)}
                            format={formatCurrencyVnd}
                          />
                        ) : (
                          formatCurrencyVnd(col.result.preVat)
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="py-2 pr-3 whitespace-nowrap text-[#54727D] dark:text-slate-400">
                    Thuế VAT ({costing.vatEnabled ? `${costing.vatPercent}%` : 'Tắt'})
                  </td>
                  {matrixColumns.map((col) => {
                    const active =
                      col.kind === 'custom'
                        ? isCustomColumnActive
                        : !isCustomColumnActive && col.size === effectiveActiveGroup;
                    return (
                      <td
                        key={col.key}
                        className={`px-3 py-2 text-right whitespace-nowrap tabular-nums text-[#D94A3B] dark:text-rose-400 ${
                          col.kind === 'custom' ? 'border-l border-[#D4ECE7]/70 dark:border-slate-800' : ''
                        } ${
                          active
                            ? col.kind === 'custom'
                              ? 'bg-[#FFF5F3]/60 dark:bg-rose-950/25'
                              : 'bg-[#E6F7F4]/40 dark:bg-teal-950/30'
                            : col.kind === 'custom'
                            ? 'bg-[#FFFBF0]/45 dark:bg-amber-950/10'
                            : ''
                        }`}
                      >
                        {col.kind === 'custom' ? (
                          <RollingNumber
                            value={Math.round(col.result.vatPerPax)}
                            format={formatCurrencyVnd}
                          />
                        ) : (
                          formatCurrencyVnd(col.result.vatPerPax)
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr className="border-t-2 border-[#00A886]/35 bg-[#E6F7F4]/70 dark:bg-teal-950/35">
                  <td className="py-3 pr-3 text-sm font-extrabold whitespace-nowrap text-[#008F72] dark:text-teal-300">
                    Giá bán đề xuất / khách
                  </td>
                  {matrixColumns.map((col) => {
                    const active =
                      col.kind === 'custom'
                        ? isCustomColumnActive
                        : !isCustomColumnActive && col.size === effectiveActiveGroup;
                    return (
                      <td
                        key={col.key}
                        data-group-final={col.kind === 'custom' ? 'custom' : col.size}
                        className={`px-3 py-3 text-right text-sm font-extrabold whitespace-nowrap tabular-nums ${
                          col.kind === 'custom' ? 'border-l border-[#00A886]/25 dark:border-teal-800' : ''
                        } ${
                          active
                            ? col.kind === 'custom'
                              ? 'bg-[#FF6B5B] text-white'
                              : 'bg-[#00A886] text-white'
                            : col.kind === 'custom'
                            ? 'bg-[#FFF5F3] text-[#D94A3B] dark:bg-rose-950/30 dark:text-rose-300'
                            : 'text-[#008F72] dark:text-teal-300'
                        }`}
                      >
                        {col.kind === 'custom' ? (
                          <RollingNumber
                            value={col.result.finalPrice}
                            format={formatCurrencyVnd}
                          />
                        ) : (
                          formatCurrencyVnd(col.result.finalPrice)
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="py-2 pr-3 whitespace-nowrap text-[#54727D] dark:text-slate-400">
                    Tổng doanh thu dự kiến
                  </td>
                  {matrixColumns.map((col) => {
                    const active =
                      col.kind === 'custom'
                        ? isCustomColumnActive
                        : !isCustomColumnActive && col.size === effectiveActiveGroup;
                    return (
                      <td
                        key={col.key}
                        className={`px-3 py-2 text-right font-bold whitespace-nowrap tabular-nums text-[#12303B] dark:text-slate-200 ${
                          col.kind === 'custom' ? 'border-l border-[#D4ECE7]/70 dark:border-slate-800' : ''
                        } ${
                          active
                            ? col.kind === 'custom'
                              ? 'bg-[#FFF5F3]/60 dark:bg-rose-950/25'
                              : 'bg-[#E6F7F4]/40 dark:bg-teal-950/30'
                            : col.kind === 'custom'
                            ? 'bg-[#FFFBF0]/45 dark:bg-amber-950/10'
                            : ''
                        }`}
                      >
                        {col.kind === 'custom' ? (
                          <RollingNumber
                            value={Math.round(col.result.totalRevenue)}
                            format={formatCurrencyVnd}
                          />
                        ) : (
                          formatCurrencyVnd(col.result.totalRevenue)
                        )}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Cost Structure Donut Chart — strict min-w-0 so empty-state text wraps cleanly */}
        <div className="flex min-w-0 flex-col rounded-2xl border border-[#D4ECE7] bg-white p-4 shadow-sm xl:col-span-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-2 min-w-0">
            <h3 className="text-sm font-extrabold break-words text-[#12303B] dark:text-white">
              Cơ cấu giá bán — {isCustomColumnActive ? 'Tùy chỉnh ' : 'Đoàn '}
              <RollingNumber value={effectiveActiveGroup} format={(v) => `${v} khách`} />
            </h3>
            <p className="text-xs break-words text-[#54727D] dark:text-slate-400">
              Phân bổ các thành phần cấu thành giá bán 1 khách
            </p>
          </div>

          {chartSlices.length === 0 ? (
            <div className="flex flex-1 items-center justify-center px-3 py-10 text-center text-xs leading-relaxed break-words text-[#54727D] dark:text-slate-400">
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
                      itemStyle={{ color: darkMode ? '#f8fafc' : '#12303B' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-2 space-y-1.5 border-t border-[#E8F5F3] pt-3 dark:border-slate-800">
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
                        <span className="text-[#54727D] dark:text-slate-300">{slice.name}</span>
                      </div>
                      <div className="flex items-center gap-2 tabular-nums">
                        <span className="font-bold text-[#12303B] dark:text-white">
                          {formatCurrencyVnd(slice.value)}
                        </span>
                        <span className="w-10 text-right text-[11px] text-[#54727D]">{pct}%</span>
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
        <div className="rounded-2xl border border-[#D4ECE7] bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8F5F3] pb-3 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-extrabold text-[#12303B] dark:text-white">
                Chi phí cố định cả đoàn (FC)
              </h3>
              <p className="text-xs text-[#54727D] dark:text-slate-400">
                Tổng FC:{' '}
                <strong className="text-[#12303B] dark:text-slate-100">
                  <RollingNumber value={totalFC} format={formatCurrencyVnd} />
                </strong>{' '}
                · Chia đều cho số khách trả tiền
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
              className="btn-tactile group inline-flex items-center gap-1 rounded-full bg-[#247BA0] px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[#1e6888] hover:shadow-md"
            >
              <Plus className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90" />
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
                className="inline-flex items-center gap-1 rounded-full border border-[#D4ECE7] bg-[#F2FAF8] px-2.5 py-1 text-[11px] font-semibold text-[#54727D] transition hover:border-[#00A886] hover:bg-[#E6F7F4] hover:text-[#008F72] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-600"
              >
                <Plus className="h-3 w-3" />
                {preset.name.split(' (')[0]}
              </button>
            ))}
          </div>

          <div className="mt-3 space-y-2">
            {costing.fixedCosts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D4ECE7] py-6 text-center text-xs text-[#54727D] dark:border-slate-800">
                Chưa có chi phí cố định. Nhấn gợi ý xe 16/29/45 chỗ hoặc &ldquo;Thêm FC&rdquo;.
              </div>
            ) : (
              costing.fixedCosts.map((item) => (
                <div
                  key={item.id}
                  className="grid grid-cols-12 items-center gap-2 rounded-xl border border-[#D4ECE7]/80 bg-[#F2FAF8]/60 p-2.5 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="col-span-12 sm:col-span-5">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => updateCostItem('fixed', item.id, { name: e.target.value })}
                      className="w-full rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-xs font-bold text-[#12303B] outline-none focus:border-[#00A886] focus:bg-white dark:text-white dark:focus:bg-slate-900"
                    />
                    <div className="mt-0.5 flex items-center gap-1.5 px-1.5">
                      <select
                        value={item.category}
                        onChange={(e) =>
                          updateCostItem('fixed', item.id, {
                            category: e.target.value as CostItem['category'],
                          })
                        }
                        className="rounded-lg border border-[#D4ECE7] bg-white px-1.5 py-0.5 text-[10px] text-[#54727D] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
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
                        className="w-20 rounded-lg border border-[#D4ECE7] bg-white px-1.5 py-0.5 text-[10px] text-[#54727D] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      />
                    </div>
                  </div>

                  <div className="col-span-3 sm:col-span-2">
                    <label className="block text-[10px] text-[#54727D]">SL</label>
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
                      className="w-full rounded-lg border border-[#D4ECE7] bg-white px-2 py-1 text-xs font-bold text-[#12303B] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="col-span-6 sm:col-span-4">
                    <label className="block text-[10px] text-[#54727D]">Đơn giá (VNĐ)</label>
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
                      className="w-full rounded-lg border border-[#D4ECE7] bg-white px-2 py-1 text-xs font-bold text-[#12303B] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="col-span-3 flex flex-col items-end justify-center sm:col-span-1">
                    <button
                      type="button"
                      onClick={() => deleteCostItem('fixed', item.id)}
                      title="Xóa dòng này"
                      className="rounded-lg p-1.5 text-[#54727D] hover:bg-[#FFF0EE] hover:text-[#FF6B5B] dark:hover:bg-rose-950/60"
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
        <div className="rounded-2xl border border-[#D4ECE7] bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8F5F3] pb-3 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-extrabold text-[#12303B] dark:text-white">
                Chi phí biến đổi / khách (VC)
              </h3>
              <p className="text-xs text-[#54727D] dark:text-slate-400">
                Tổng VC:{' '}
                <strong className="text-[#12303B] dark:text-slate-100">
                  <RollingNumber value={totalVC} format={(v) => `${formatCurrencyVnd(v)}/khách`} />
                </strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <MorphActionButton
                onClick={handleSyncTimeline}
                autoDoneMs={1500}
                idleIcon={<RefreshCw className="h-3.5 w-3.5" />}
                doneIcon={<Check className="h-3.5 w-3.5" />}
                idleLabel="Đồng bộ dự toán từ Timeline"
                doneLabel="Đã đồng bộ"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#00A886]/40 bg-[#E6F7F4] px-3 py-1.5 text-xs font-bold text-[#008F72] hover:bg-[#D5F2EC] dark:border-teal-800/80 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
                doneClassName="inline-flex items-center gap-1.5 rounded-full border border-[#00A886] bg-[#00A886] px-3 py-1.5 text-xs font-bold text-white"
              />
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
                className="btn-tactile group inline-flex items-center gap-1 rounded-full bg-[#00A886] px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[#008F72] hover:shadow-md"
              >
                <Plus className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90" />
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
                className="inline-flex items-center gap-1 rounded-full border border-[#D4ECE7] bg-[#F2FAF8] px-2.5 py-1 text-[11px] font-semibold text-[#54727D] transition hover:border-[#00A886] hover:bg-[#E6F7F4] hover:text-[#008F72] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-600"
              >
                <Plus className="h-3 w-3" />
                {preset.name.split(' (')[0]}
              </button>
            ))}
          </div>

          <div className="mt-3 space-y-2">
            {costing.variableCosts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D4ECE7] py-6 text-center text-xs text-[#54727D] dark:border-slate-800">
                Chưa có chi phí biến đổi. Nhấn &ldquo;Đồng bộ dự toán từ Timeline&rdquo; hoặc thêm thủ công.
              </div>
            ) : (
              costing.variableCosts.map((item) => (
                <div
                  key={item.id}
                  data-cost-source={item.source ?? 'manual'}
                  className="grid grid-cols-12 items-center gap-2 rounded-xl border border-[#D4ECE7]/80 bg-[#F2FAF8]/60 p-2.5 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="col-span-12 sm:col-span-5">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) =>
                          updateCostItem('variable', item.id, { name: e.target.value })
                        }
                        className="w-full rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-xs font-bold text-[#12303B] outline-none focus:border-[#00A886] focus:bg-white dark:text-white dark:focus:bg-slate-900"
                      />
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 px-1.5">
                      {item.source === 'timeline' && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FFD166]/45 px-2 py-0.5 text-[10px] font-bold text-[#8A5A00] dark:bg-teal-950 dark:text-teal-300">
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
                        className="rounded-lg border border-[#D4ECE7] bg-white px-1.5 py-0.5 text-[10px] text-[#54727D] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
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
                        className="w-18 rounded-lg border border-[#D4ECE7] bg-white px-1.5 py-0.5 text-[10px] text-[#54727D] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      />
                    </div>
                  </div>

                  <div className="col-span-3 sm:col-span-2">
                    <label className="block text-[10px] text-[#54727D]">SL</label>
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
                      className="w-full rounded-lg border border-[#D4ECE7] bg-white px-2 py-1 text-xs font-bold text-[#12303B] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="col-span-6 sm:col-span-4">
                    <label className="block text-[10px] text-[#54727D]">Đơn giá (VNĐ)</label>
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
                      className="w-full rounded-lg border border-[#D4ECE7] bg-white px-2 py-1 text-xs font-bold text-[#12303B] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="col-span-3 flex flex-col items-end justify-center sm:col-span-1">
                    <button
                      type="button"
                      onClick={() => deleteCostItem('variable', item.id)}
                      title="Xóa dòng này"
                      className="rounded-lg p-1.5 text-[#54727D] hover:bg-[#FFF0EE] hover:text-[#FF6B5B] dark:hover:bg-rose-950/60"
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
