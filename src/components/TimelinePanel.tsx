import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { StopCard } from './StopCard';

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

  // Smoothly scroll to card when user clicks a pin on the map or jumps from warning popover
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
        className="flex h-full flex-col border-r border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950"
      >
        <div
          data-testid="empty-tour-days-state"
          className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white/80 p-8 text-center dark:border-slate-800 dark:bg-slate-900/50"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-600 dark:bg-teal-950 dark:text-teal-400">
            <Calendar className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
            Tour &ldquo;{tour.title}&rdquo; chưa có ngày lịch trình nào
          </h2>
          <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Bắt đầu bằng cách tạo Ngày 1, sau đó thêm các điểm tham quan từ kho gợi ý, Nominatim hoặc chấm trực tiếp trên bản đồ.
          </p>
          <button
            type="button"
            onClick={addDay}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
          >
            <Plus className="h-4 w-4" />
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
      className="flex h-full flex-col border-r border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950"
    >
      {/* Day tabs strip */}
      <div className="border-b border-slate-200 bg-white px-3 pt-2.5 pb-2 dark:border-slate-800 dark:bg-slate-900">
        <div className="custom-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
          {tour.days.map((day) => {
            const isActive = day.id === activeDay.id;
            const dayPacing = pacingReport.byDay[day.id];
            const warnCount = dayPacing?.warnings.length ?? 0;
            const severity = dayPacing?.highestSeverity ?? 'none';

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
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? 'border-teal-600 bg-teal-600 text-white shadow-xs'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <span>Ngày {day.dayNumber}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                  }`}
                >
                  {day.stops.length}
                </span>

                {warnCount > 0 && (
                  <span
                    data-day-warning-severity={severity}
                    className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                      severity === 'danger'
                        ? isActive
                          ? 'bg-rose-500 text-white'
                          : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                        : severity === 'warning'
                        ? isActive
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        : isActive
                        ? 'bg-sky-400 text-slate-950'
                        : 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300'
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
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-teal-500 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-teal-500 dark:hover:bg-teal-950/40 dark:hover:text-teal-300"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Thêm ngày</span>
          </button>
        </div>

        {/* Active day header: rename & delete */}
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
                className="flex-1 rounded-lg border border-teal-500 bg-white px-2.5 py-1 text-sm font-semibold text-slate-900 outline-none ring-2 ring-teal-500/20 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="button"
                onClick={handleSaveTitle}
                title="Lưu tên ngày"
                className="rounded-lg bg-teal-600 p-1.5 text-white hover:bg-teal-700"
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
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <h2
                className="truncate text-sm font-bold text-slate-900 dark:text-white"
                title={activeDay.title}
              >
                Ngày {activeDay.dayNumber}: {activeDay.title}
              </h2>
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                title="Đổi tên ngày"
                className="shrink-0 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex shrink-0 items-center gap-1.5">
            {activeDay.date && (
              <span className="hidden items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 sm:inline-flex dark:bg-slate-800 dark:text-slate-300">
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
                className="rounded-md p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Summary & Action Toolbar */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1" title="Tổng quãng đường ước tính trong ngày">
              <Route className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              {legStats.totalKm} km
            </span>
            {activeDayPacing && activeDayPacing.totalMin > 0 && (
              <span className="inline-flex items-center gap-1" title="Tổng thời gian hoạt động + di chuyển">
                <Clock4 className="h-3.5 w-3.5 text-slate-400" />
                {formatDuration(activeDayPacing.totalMin)}
              </span>
            )}
            <span className="inline-flex items-center gap-1" title="Địa hình tính vận tốc di chuyển">
              <Mountain className="h-3.5 w-3.5 text-slate-400" />
              {TERRAIN_META[tour.terrain].label}
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
              {formatVnd(dayCostPerPax)}/khách
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleAutoSchedule}
              disabled={activeDay.stops.length <= 1}
              title="Tự động tính giờ nối tiếp từ điểm đầu tiên theo thời lượng & khoảng cách Haversine"
              className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-700 transition hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>Tự động xếp giờ nối tiếp</span>
            </button>

            <button
              type="button"
              onClick={onAddStopClick}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-700"
            >
              <MapPinPlus className="h-3.5 w-3.5" />
              <span>Thêm điểm</span>
            </button>
          </div>
        </div>

        {/* Active Day Pacing Banner (compact, scannable) */}
        {activeDayWarnings.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
            {activeDayWarnings.map((w) => (
              <div
                key={w.id}
                data-pacing-code={w.code}
                className={`inline-flex items-start gap-1.5 rounded-lg border px-2 py-1 text-[11px] leading-snug ${
                  w.severity === 'danger'
                    ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/80 dark:bg-rose-950/50 dark:text-rose-200'
                    : w.severity === 'warning'
                    ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200'
                    : 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800/80 dark:bg-sky-950/50 dark:text-sky-200'
                }`}
              >
                {w.severity === 'danger' ? (
                  <AlertCircle className="mt-0.5 h-3 w-3 shrink-0 text-rose-500" />
                ) : w.severity === 'warning' ? (
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
                ) : (
                  <Info className="mt-0.5 h-3 w-3 shrink-0 text-sky-500" />
                )}
                <span>{w.message}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Sortable Stops List */}
      <div ref={listContainerRef} className="custom-scrollbar flex-1 overflow-y-auto p-3">
        {activeDay.stops.length === 0 ? (
          <div className="flex h-full min-h-[240px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white/60 p-6 text-center dark:border-slate-800 dark:bg-slate-900/40">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-teal-600 dark:bg-teal-950 dark:text-teal-400">
              <Clock4 className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-slate-800 dark:text-slate-100">
              Chưa có điểm dừng nào cho Ngày {activeDay.dayNumber}
            </h3>
            <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">
              Nhấn &ldquo;Thêm điểm&rdquo; để chọn từ danh sách gợi ý hoặc bật chế độ chấm trực tiếp lên bản đồ bên phải.
            </p>
            <button
              type="button"
              onClick={onAddStopClick}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-700"
            >
              <Plus className="h-4 w-4" />
              <span>Thêm điểm dừng đầu tiên</span>
            </button>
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
              <div className="space-y-1">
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
