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
  Calendar,
  Check,
  Clock4,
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
    darkMode,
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

  if (!activeDay) {
    return (
      <section
        aria-label="Lịch trình theo ngày"
        className="flex h-full flex-col bg-[#F3F8FD] p-4 dark:bg-[#0B192C]"
      >
        <div
          data-testid="empty-tour-days-state"
          className="flex h-full min-h-[300px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#BAE6FD] bg-white p-8 text-center shadow-sm dark:border-[#1E3A5F] dark:bg-[#11253E]"
        >
          <TravelIllustration isDark={darkMode} className="h-36 w-52" />
          <h2 className="mt-3 text-base font-bold text-[#0F2942] dark:text-[#EDF5FF]">
            Tour &ldquo;{tour.title}&rdquo; chưa có ngày lịch trình nào
          </h2>
          <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#4A657D] dark:text-[#94B2CC]">
            Bắt đầu bằng cách tạo Ngày 1, sau đó chọn địa điểm nổi tiếng trên bản đồ hoặc tìm kiếm trực tuyến để lên lịch trình.
          </p>
          <button
            type="button"
            onClick={addDay}
            className="btn-tactile group mt-5 inline-flex items-center gap-1.5 rounded-full bg-[#0284C7] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#0369A1]"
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
      className="flex h-full flex-col bg-[#F3F8FD] dark:bg-[#0B192C]"
    >
      {/* Day tabs & summary header */}
      <div className="border-b border-[#DCEBF7] bg-white px-3.5 pt-3 pb-2.5 shadow-2xs dark:border-[#1E3A5F] dark:bg-[#11253E]">
        {/* Minimalist Date-Picker Day Strip with layoutId="activeDayCapsule" */}
        <div className="custom-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
          {tour.days.map((day) => {
            const isActive = day.id === activeDay.id;
            const chip = formatDayDateChip(day);

            return (
              <button
                key={day.id}
                type="button"
                onClick={() => setActiveDay(day.id)}
                title={`Ngày ${day.dayNumber}: ${day.title}`}
                className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-2xl border px-3 py-1.5 text-xs font-bold transition-colors duration-200 active:scale-95 ${
                  isActive
                    ? 'border-transparent text-white'
                    : 'border-[#DCEBF7] bg-[#F3F8FD] text-[#0F2942] hover:border-[#0284C7]/60 hover:bg-[#E0F2FE] dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF] dark:hover:border-[#38BDF8]/60 dark:hover:bg-[#1E3A5F]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="activeDayCapsule"
                    transition={springCrisp}
                    className="absolute inset-0 rounded-2xl bg-[#0284C7] shadow-sm will-change-transform"
                  />
                )}
                <span className="relative z-10 flex flex-col items-center leading-none">
                  <span
                    className={`text-[9px] font-bold tracking-wider uppercase ${
                      isActive ? 'text-[#E0F2FE]' : 'text-[#4A657D] dark:text-[#94B2CC]'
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
                      : 'bg-[#E0F2FE] text-[#0369A1] dark:bg-[#0284C7]/25 dark:text-[#38BDF8]'
                  }`}
                >
                  {day.stops.length}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={addDay}
            className="btn-tactile group inline-flex shrink-0 items-center gap-1 rounded-2xl border border-dashed border-[#0284C7]/50 bg-white px-3 py-2 text-xs font-semibold text-[#0369A1] hover:border-[#0284C7] hover:bg-[#E0F2FE] dark:border-[#1E3A5F] dark:bg-[#11253E] dark:text-[#38BDF8] dark:hover:border-[#38BDF8] dark:hover:bg-[#16304F]"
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
                className="flex-1 rounded-xl border border-[#0284C7] bg-white px-3 py-1 text-sm font-semibold text-[#0F2942] outline-none ring-2 ring-[#0284C7]/20 dark:border-[#38BDF8] dark:bg-[#16304F] dark:text-[#EDF5FF]"
              />
              <button
                type="button"
                onClick={handleSaveTitle}
                title="Lưu tên ngày"
                className="btn-tactile rounded-full bg-[#0284C7] p-1.5 text-white hover:bg-[#0369A1]"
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
                className="btn-tactile rounded-full border border-[#DCEBF7] p-1.5 text-[#4A657D] hover:bg-[#F3F8FD] dark:border-[#1E3A5F] dark:text-[#94B2CC] dark:hover:bg-[#16304F]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <h2
                className="min-w-0 truncate text-sm font-extrabold text-[#0F2942] dark:text-[#EDF5FF]"
                title={activeDay.title}
              >
                <MorphText text={`Ngày ${activeDay.dayNumber}: ${activeDay.title}`} />
              </h2>
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                title="Đổi tên ngày"
                className="shrink-0 rounded-full p-1 text-[#4A657D] transition-colors hover:bg-[#E0F2FE] hover:text-[#0369A1] dark:text-[#94B2CC] dark:hover:bg-[#16304F] dark:hover:text-[#38BDF8]"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex shrink-0 items-center gap-1.5">
            {activeDay.date && (
              <span className="hidden items-center gap-1 rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#0369A1] sm:inline-flex dark:bg-[#16304F] dark:text-[#38BDF8]">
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
                className="rounded-full p-1 text-[#4A657D] transition-colors hover:bg-[#FFF7ED] hover:text-[#F97316] dark:text-[#94B2CC] dark:hover:bg-orange-500/15 dark:hover:text-orange-300"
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
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#DCEBF7] pt-2.5 dark:border-[#1E3A5F]">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[#4A657D] dark:text-[#94B2CC]">
            <span className="inline-flex items-center gap-1 font-semibold text-[#0369A1] dark:text-[#38BDF8]" title="Tổng quãng đường ước tính trong ngày">
              <Route className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
              <RollingNumber value={legStats.totalKm} format={(v) => `${v} km`} />
            </span>
            {activeDayPacing && activeDayPacing.totalMin > 0 && (
              <span className="inline-flex items-center gap-1" title="Tổng thời gian hoạt động + di chuyển">
                <Clock4 className="h-3.5 w-3.5 text-[#4A657D] dark:text-[#94B2CC]" />
                <RollingNumber value={activeDayPacing.totalMin} format={(v) => formatDuration(v)} />
              </span>
            )}
            <span className="inline-flex items-center gap-1" title="Địa hình tính vận tốc di chuyển">
              <Mountain className="h-3.5 w-3.5 text-[#4A657D] dark:text-[#94B2CC]" />
              {TERRAIN_META[tour.terrain].label}
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-[#0F2942] dark:text-[#EDF5FF]">
              <RollingNumber value={dayCostPerPax} format={(v) => `${formatVnd(v)}/khách`} />
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleAutoSchedule}
              disabled={activeDay.stops.length <= 1}
              title="Tự động tính giờ nối tiếp từ điểm đầu tiên theo thời lượng & khoảng cách"
              className="btn-tactile group inline-flex items-center gap-1 rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-3 py-1.5 text-xs font-semibold text-[#0369A1] hover:bg-[#CBE9FD] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#38BDF8] dark:hover:bg-[#1E3A5F]"
            >
              <Wand2 className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-rotate-12 group-hover:scale-110" />
              <span>Tự động xếp giờ nối tiếp</span>
            </button>

            <button
              type="button"
              onClick={onAddStopClick}
              className="btn-tactile group inline-flex items-center gap-1 rounded-full bg-[#0284C7] px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[#0369A1]"
            >
              <MapPinPlus className="h-3.5 w-3.5 transition-transform duration-200 group-hover:scale-110" />
              <span>Thêm điểm</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sortable Stops List */}
      <div ref={listContainerRef} className="custom-scrollbar flex-1 overflow-y-auto p-3.5">
        {activeDay.stops.length === 0 ? (
          <div
            key={`empty-${activeDay.id}`}
            className="anim-tab-enter flex h-full min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#BAE6FD] bg-white p-6 text-center shadow-sm dark:border-[#1E3A5F] dark:bg-[#11253E]"
          >
            <TravelIllustration isDark={darkMode} className="h-32 w-48" />
            <h3 className="mt-2 text-sm font-bold text-[#0F2942] dark:text-[#EDF5FF]">
              Chưa có điểm dừng nào cho Ngày {activeDay.dayNumber}
            </h3>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#4A657D] dark:text-[#94B2CC]">
              Bấm &ldquo;Thêm điểm dừng đầu tiên&rdquo;, chọn ghim địa điểm nổi tiếng hoặc chấm trực tiếp lên bản đồ bên phải.
            </p>
            <motion.button
              type="button"
              onClick={onAddStopClick}
              initial="rest"
              whileHover="hover"
              whileTap={{ scale: 0.95 }}
              transition={springCrisp}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#0284C7] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors duration-200 hover:bg-[#F97316] will-change-transform"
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
