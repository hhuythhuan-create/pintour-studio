import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  Check,
  Clock4,
  Info,
  MapPin,
  MapPinPlus,
  Mountain,
  Pencil,
  Plus,
  Route,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type { DayPlan, Stop, Tour } from '../types/tour';
import { useTourStore } from '../store/useTourStore';
import { TERRAIN_META } from '../utils/constants';
import { estimateEffectiveLegTravel, formatDuration, formatVnd } from '../utils/geo';
import type { TourPacingReport } from '../utils/pacing';
import { springCrisp } from '../utils/motion';
import { StopCard } from './StopCard';
import { TravelIllustration } from './TravelIllustration';
import { DayRouteTracker } from './DayRouteTracker';
import { MorphText, RollingNumber } from './MotionPrimitives';

const VN_WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function formatDayDateChip(day: DayPlan): { topLabel: string; mainNum: string } {
  if (day.date) {
    const parsed = new Date(`${day.date}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      return {
        topLabel: VN_WEEKDAYS[parsed.getDay()] ?? `N${day.dayNumber}`,
        mainNum: String(parsed.getDate()).padStart(2, '0'),
      };
    }
  }
  return {
    topLabel: 'NGÀY',
    mainNum: String(day.dayNumber).padStart(2, '0'),
  };
}

interface TimelinePanelProps {
  tour: Tour;
  activeDay?: DayPlan;
  pacingReport: TourPacingReport;
  onAddStopClick: () => void;
  onEditStopClick: (stop: Stop) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const TimelinePanel: React.FC<TimelinePanelProps> = ({
  tour,
  activeDay,
  pacingReport,
  onAddStopClick,
  onEditStopClick,
  onNotify,
}) => {
  const {
    hoveredStopId,
    selectedStopId,
    scrollRequestId,
    setActiveDay,
    addDay,
    renameDay,
    deleteDay,
    reorderStops,
    moveStopToDay,
    deleteStop,
    autoScheduleDay,
    setHoveredStopId,
    setSelectedStopId,
  } = useTourStore();

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(activeDay?.title ?? '');
  const listContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setEditingTitle(false);
    setTitleDraft(activeDay?.title ?? '');
  }, [activeDay?.id, activeDay?.title]);

  useEffect(() => {
    if (!selectedStopId || scrollRequestId === 0) return;
    const container = listContainerRef.current;
    if (!container) return;
    const cardEl = container.querySelector(`[data-stop-id="${selectedStopId}"]`);
    if (cardEl) {
      cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [selectedStopId, scrollRequestId]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    if (!activeDay) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    reorderStops(activeDay.id, String(active.id), String(over.id));
  };

  const legStats = useMemo(() => {
    const stops = activeDay?.stops ?? [];
    const legs: ({
      distanceKm: number;
      travelMin: number;
      isCustom: boolean;
      customMode?: 'road' | 'freehand';
    } | null)[] = [];
    let totalKm = 0;
    let totalTravelMin = 0;
    for (let i = 0; i < stops.length; i++) {
      if (i === stops.length - 1) {
        legs.push(null);
      } else {
        const leg = estimateEffectiveLegTravel(
          stops[i],
          stops[i + 1],
          tour.terrain,
          tour.customRoutes
        );
        legs.push(leg);
        totalKm += leg.distanceKm;
        totalTravelMin += leg.travelMin;
      }
    }
    return {
      legs,
      totalKm: Math.round(totalKm * 10) / 10,
      totalTravelMin,
    };
  }, [activeDay, tour.terrain, tour.customRoutes]);

  const dayCostPerPax = useMemo(
    () => (activeDay?.stops ?? []).reduce((sum, st) => sum + st.estimatedCostPerPax, 0),
    [activeDay]
  );

  const activeDayPacing = activeDay ? pacingReport.byDay[activeDay.id] : undefined;
  const activeDayWarnings = activeDayPacing?.warnings ?? [];

  if (!activeDay) {
    return (
      <section
        aria-label="Lịch trình theo ngày"
        className="flex h-full flex-col bg-[#F2FAF8] p-4 dark:bg-slate-950"
      >
        <div
          data-testid="empty-tour-days-state"
          className="flex h-full min-h-[300px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#B6E6DC] bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/60"
        >
          <TravelIllustration className="h-36 w-52" />
          <h2 className="mt-3 text-base font-bold text-[#12303B] dark:text-white">
            Tour &ldquo;{tour.title}&rdquo; chưa có ngày lịch trình nào
          </h2>
          <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#54727D] dark:text-slate-400">
            Bắt đầu bằng cách tạo Ngày 1, sau đó chọn địa điểm nổi tiếng trên bản đồ hoặc tìm kiếm trực tuyến để lên lịch trình.
          </p>
          <button
            type="button"
            onClick={addDay}
            className="btn-tactile group mt-5 inline-flex items-center gap-1.5 rounded-full bg-[#00A886] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#008F72] hover:shadow-md"
          >
            <Plus className="h-4 w-4 transition-transform duration-200 group-hover:rotate-90" />
            <span>Tạo Ngày 1 đầu tiên</span>
          </button>
        </div>
      </section>
    );
  }

  const handleSaveTitle = () => {
    if (titleDraft.trim()) {
      renameDay(activeDay.id, titleDraft.trim());
    } else {
      setTitleDraft(activeDay.title);
    }
    setEditingTitle(false);
  };

  const handleAutoSchedule = () => {
    if (activeDay.stops.length <= 1) {
      onNotify('info', 'Cần ít nhất 2 điểm dừng để tự động xếp giờ nối tiếp.');
      return;
    }
    autoScheduleDay(activeDay.id);
    onNotify(
      'success',
      `Đã xếp lại giờ nối tiếp cho Ngày ${activeDay.dayNumber} theo địa hình ${TERRAIN_META[tour.terrain].label}.`
    );
  };

  const handleMoveToDay = (toDayId: string, stopId: string) => {
    const targetDay = tour.days.find((d) => d.id === toDayId);
    moveStopToDay(activeDay.id, toDayId, stopId);
    if (targetDay) {
      onNotify('info', `Đã chuyển điểm dừng sang Ngày ${targetDay.dayNumber}.`);
    }
  };

  return (
    <section
      aria-label="Lịch trình theo ngày"
      className="flex h-full flex-col bg-[#F2FAF8] dark:bg-slate-950"
    >
      {/* Day tabs & summary header */}
      <div className="border-b border-[#D4ECE7] bg-white px-3.5 pt-3 pb-2.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        {/* Minimalist Date-Picker Day Strip with layoutId="activeDayCapsule" */}
        <div className="custom-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
          {tour.days.map((day) => {
            const isActive = day.id === activeDay.id;
            const dayPacing = pacingReport.byDay[day.id];
            const warnCount = dayPacing?.warnings.length ?? 0;
            const severity = dayPacing?.highestSeverity ?? 'none';
            const chip = formatDayDateChip(day);

            return (
              <button
                key={day.id}
                type="button"
                onClick={() => setActiveDay(day.id)}
                title={
                  warnCount > 0
                    ? dayPacing.warnings.map((w) => `• ${w.message}`).join('\n')
                    : `Ngày ${day.dayNumber}: ${day.title}`
                }
                className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-2xl border px-3 py-1.5 text-xs font-bold transition-colors duration-200 active:scale-95 ${
                  isActive
                    ? 'border-transparent text-white'
                    : 'border-[#D4ECE7] bg-[#F2FAF8] text-[#12303B] hover:border-[#00A886]/60 hover:bg-[#E6F7F4] dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="activeDayCapsule"
                    transition={springCrisp}
                    className="absolute inset-0 rounded-2xl bg-[#00A886] shadow-sm will-change-transform"
                  />
                )}
                <span className="relative z-10 flex flex-col items-center leading-none">
                  <span
                    className={`text-[9px] font-bold tracking-wider uppercase ${
                      isActive ? 'text-white/80' : 'text-[#54727D] dark:text-slate-400'
                    }`}
                  >
                    {chip.topLabel}
                  </span>
                  <span className="mt-0.5 text-xs font-extrabold tabular-nums">
                    {chip.mainNum}
                  </span>
                </span>

                <span
                  className={`relative z-10 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    isActive
                      ? 'bg-white/25 text-white'
                      : 'bg-white text-[#54727D] dark:bg-slate-700 dark:text-slate-300'
                  }`}
                >
                  {day.stops.length}
                </span>

                {warnCount > 0 && (
                  <span
                    data-day-warning-severity={severity}
                    className={`relative z-10 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      severity === 'danger'
                        ? isActive
                          ? 'bg-[#FF6B5B] text-white'
                          : 'bg-[#FFF0EE] text-[#D94636] dark:bg-rose-950 dark:text-rose-300'
                        : severity === 'warning'
                        ? isActive
                          ? 'bg-[#FFD166] text-[#12303B]'
                          : 'bg-[#FFF8E6] text-[#A86207] dark:bg-amber-950 dark:text-amber-300'
                        : isActive
                        ? 'bg-white/90 text-[#247BA0]'
                        : 'bg-[#EAF4F9] text-[#247BA0] dark:bg-sky-950 dark:text-sky-300'
                    }`}
                  >
                    {severity === 'danger' ? (
                      <AlertCircle className="h-2.5 w-2.5" />
                    ) : severity === 'warning' ? (
                      <AlertTriangle className="h-2.5 w-2.5" />
                    ) : (
                      <Info className="h-2.5 w-2.5" />
                    )}
                    {warnCount}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={addDay}
            className="btn-tactile group inline-flex shrink-0 items-center gap-1 rounded-2xl border border-dashed border-[#00A886]/50 bg-white px-3 py-2 text-xs font-semibold text-[#008F72] hover:border-[#00A886] hover:bg-[#E6F7F4] dark:border-slate-700 dark:bg-slate-900 dark:text-teal-400 dark:hover:border-teal-500 dark:hover:bg-teal-950/40"
          >
            <Plus className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90" />
            <span>Thêm ngày</span>
          </button>
        </div>

        {/* Active day header: rename & delete with MorphText */}
        <div className="mt-2 flex items-center justify-between gap-2">
          {editingTitle ? (
            <div className="flex flex-1 items-center gap-1.5">
              <input
                type="text"
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveTitle();
                  if (e.key === 'Escape') {
                    setTitleDraft(activeDay.title);
                    setEditingTitle(false);
                  }
                }}
                className="flex-1 rounded-xl border border-[#00A886] bg-white px-3 py-1 text-sm font-semibold text-[#12303B] outline-none ring-2 ring-[#00A886]/20 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="button"
                onClick={handleSaveTitle}
                title="Lưu tên ngày"
                className="btn-tactile rounded-full bg-[#00A886] p-1.5 text-white hover:bg-[#008F72]"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setTitleDraft(activeDay.title);
                  setEditingTitle(false);
                }}
                title="Hủy"
                className="btn-tactile rounded-full border border-[#D4ECE7] p-1.5 text-[#54727D] hover:bg-[#F2FAF8] dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <h2
                className="min-w-0 truncate text-sm font-extrabold text-[#12303B] dark:text-white"
                title={activeDay.title}
              >
                <MorphText text={`Ngày ${activeDay.dayNumber}: ${activeDay.title}`} />
              </h2>
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                title="Đổi tên ngày"
                className="shrink-0 rounded-full p-1 text-[#54727D] transition-colors hover:bg-[#E8F5F3] hover:text-[#008F72] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex shrink-0 items-center gap-1.5">
            {activeDay.date && (
              <span className="hidden items-center gap-1 rounded-full bg-[#E8F5F3] px-2.5 py-0.5 text-[11px] font-semibold text-[#247BA0] sm:inline-flex dark:bg-slate-800 dark:text-sky-300">
                <Calendar className="h-3 w-3" />
                {activeDay.date}
              </span>
            )}
            {tour.days.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  deleteDay(activeDay.id);
                  onNotify('info', `Đã xóa Ngày ${activeDay.dayNumber}.`);
                }}
                title="Xóa ngày này"
                className="rounded-full p-1 text-[#54727D] transition-colors hover:bg-[#FFF0EE] hover:text-[#FF6B5B] dark:text-slate-400 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Day Travel Route Progress Tracker */}
        <DayRouteTracker
          stops={activeDay.stops}
          terrain={tour.terrain}
          totalKm={legStats.totalKm}
          selectedStopId={selectedStopId}
        />

        {/* Summary & Action Toolbar */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8F5F3] pt-2.5 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[#54727D] dark:text-slate-400">
            <span className="inline-flex items-center gap-1 font-semibold text-[#247BA0] dark:text-sky-400" title="Tổng quãng đường ước tính trong ngày">
              <Route className="h-3.5 w-3.5 text-[#00A886]" />
              <RollingNumber value={legStats.totalKm} format={(v) => `${v} km`} />
            </span>
            {activeDayPacing && activeDayPacing.totalMin > 0 && (
              <span className="inline-flex items-center gap-1" title="Tổng thời gian hoạt động + di chuyển">
                <Clock4 className="h-3.5 w-3.5 text-[#54727D]" />
                <RollingNumber value={activeDayPacing.totalMin} format={(v) => formatDuration(v)} />
              </span>
            )}
            <span className="inline-flex items-center gap-1" title="Địa hình tính vận tốc di chuyển">
              <Mountain className="h-3.5 w-3.5 text-[#54727D]" />
              {TERRAIN_META[tour.terrain].label}
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-[#12303B] dark:text-slate-200">
              <RollingNumber value={dayCostPerPax} format={(v) => `${formatVnd(v)}/khách`} />
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleAutoSchedule}
              disabled={activeDay.stops.length <= 1}
              title="Tự động tính giờ nối tiếp từ điểm đầu tiên theo thời lượng & khoảng cách"
              className="btn-tactile group inline-flex items-center gap-1 rounded-full border border-[#B6E6DC] bg-[#E6F7F4] px-3 py-1.5 text-xs font-semibold text-[#008F72] hover:bg-[#D2F2EB] disabled:cursor-not-allowed disabled:opacity-50 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
            >
              <Wand2 className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-rotate-12 group-hover:scale-110" />
              <span>Tự động xếp giờ nối tiếp</span>
            </button>

            <button
              type="button"
              onClick={onAddStopClick}
              className="btn-tactile group inline-flex items-center gap-1 rounded-full bg-[#00A886] px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[#008F72]"
            >
              <MapPinPlus className="h-3.5 w-3.5 transition-transform duration-200 group-hover:scale-110" />
              <span>Thêm điểm</span>
            </button>
          </div>
        </div>

        {/* Active Day Pacing Banner */}
        {activeDayWarnings.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5 border-t border-[#E8F5F3] pt-2 dark:border-slate-800">
            {activeDayWarnings.map((w) => (
              <div
                key={w.id}
                data-pacing-code={w.code}
                className={`inline-flex items-start gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] leading-snug ${
                  w.severity === 'danger'
                    ? 'border-[#FFC7C0] bg-[#FFF0EE] text-[#C63B2C] dark:border-rose-800/80 dark:bg-rose-950/50 dark:text-rose-200'
                    : w.severity === 'warning'
                    ? 'border-[#FDE29B] bg-[#FFF8E6] text-[#9A5B06] dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200'
                    : 'border-[#BDE0EE] bg-[#EAF4F9] text-[#1D6483] dark:border-sky-800/80 dark:bg-sky-950/50 dark:text-sky-200'
                }`}
              >
                {w.severity === 'danger' ? (
                  <AlertCircle className="mt-0.5 h-3 w-3 shrink-0 text-[#FF6B5B]" />
                ) : w.severity === 'warning' ? (
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
                ) : (
                  <Info className="mt-0.5 h-3 w-3 shrink-0 text-[#247BA0]" />
                )}
                <span>{w.message}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Sortable Stops List */}
      <div ref={listContainerRef} className="custom-scrollbar flex-1 overflow-y-auto p-3.5">
        {activeDay.stops.length === 0 ? (
          <div
            key={`empty-${activeDay.id}`}
            className="anim-tab-enter flex h-full min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#B6E6DC] bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/50"
          >
            <TravelIllustration className="h-32 w-48" />
            <h3 className="mt-2 text-sm font-bold text-[#12303B] dark:text-slate-100">
              Chưa có điểm dừng nào cho Ngày {activeDay.dayNumber}
            </h3>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#54727D] dark:text-slate-400">
              Bấm &ldquo;Thêm điểm dừng đầu tiên&rdquo;, chọn ghim địa điểm nổi tiếng hoặc chấm trực tiếp lên bản đồ bên phải.
            </p>
            <motion.button
              type="button"
              onClick={onAddStopClick}
              initial="rest"
              whileHover="hover"
              whileTap={{ scale: 0.95 }}
              transition={springCrisp}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#00A886] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors duration-200 hover:bg-[#FF6B5B] will-change-transform"
            >
              <motion.span
                variants={{
                  rest: { x: 0, y: 0, rotate: 0 },
                  hover: {
                    x: [0, 2, 0],
                    y: [0, -4, -1],
                    rotate: [0, -10, 6, 0],
                    transition: { duration: 0.36, ease: [0.22, 1, 0.36, 1] },
                  },
                }}
                className="inline-flex items-center will-change-transform"
              >
                <MapPin className="h-4 w-4" />
              </motion.span>
              <span>+ Thêm điểm dừng đầu tiên</span>
            </motion.button>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={activeDay.stops.map((s) => s.id)}
              strategy={verticalListSortingStrategy}
            >
              <div key={activeDay.id} className="space-y-1.5">
                {activeDay.stops.map((stop, idx) => {
                  const nextStop = activeDay.stops[idx + 1];
                  const nextLegWarning = nextStop
                    ? pacingReport.legWarnings[`${stop.id}->${nextStop.id}`] ?? null
                    : null;
                  return (
                    <StopCard
                      key={stop.id}
                      stop={stop}
                      index={idx}
                      currentDayId={activeDay.id}
                      allDays={tour.days}
                      isHighlighted={hoveredStopId === stop.id}
                      isSelected={selectedStopId === stop.id}
                      nextLeg={legStats.legs[idx]}
                      nextLegWarning={nextLegWarning}
                      stopWarnings={pacingReport.byStop[stop.id] ?? []}
                      onHover={setHoveredStopId}
                      onSelect={setSelectedStopId}
                      onEdit={onEditStopClick}
                      onMoveToDay={handleMoveToDay}
                      onDelete={(stopId) => {
                        deleteStop(activeDay.id, stopId);
                        onNotify('info', `Đã xóa điểm "${stop.name}".`);
                      }}
                    />
                  );
                })}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>
    </section>
  );
};
