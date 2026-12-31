import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRightLeft,
  Car,
  Check,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  GripVertical,
  Lightbulb,
  MapPin,
  Pencil,
  Trash2,
  Wallet,
} from 'lucide-react';
import type { DayPlan, PacingWarning, Stop } from '../types/tour';
import { BOOKING_STATUS_META, CATEGORY_META } from '../utils/constants';
import { formatDuration, formatVnd, getEndTime } from '../utils/geo';
import type { LegWarningInfo } from '../utils/pacing';
import { dropdownVariants, springCrisp, springMorph } from '../utils/motion';
import { MorphActionButton } from './MotionPrimitives';

interface StopCardProps {
  stop: Stop;
  index: number;
  currentDayId: string;
  allDays: DayPlan[];
  isHighlighted: boolean;
  isSelected: boolean;
  nextLeg?: {
    distanceKm: number;
    travelMin: number;
    isCustom?: boolean;
    customMode?: 'road' | 'freehand';
  } | null;
  nextLegWarning?: LegWarningInfo | null;
  stopWarnings?: PacingWarning[];
  onHover: (stopId: string | null) => void;
  onSelect: (stopId: string) => void;
  onEdit: (stop: Stop) => void;
  onMoveToDay: (toDayId: string, stopId: string) => void;
  onDelete: (stopId: string) => void;
}

export const StopCard: React.FC<StopCardProps> = ({
  stop,
  index,
  currentDayId,
  allDays,
  isHighlighted,
  isSelected,
  nextLeg,
  nextLegWarning,
  stopWarnings = [],
  onHover,
  onSelect,
  onEdit,
  onMoveToDay,
  onDelete,
}) => {
  const [moveOpen, setMoveOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!moveOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoveOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [moveOpen]);

  const handleCopyMapLink = (e: React.MouseEvent) => {
    e.stopPropagation();
    const targetUrl =
      stop.mapUrl || `https://www.google.com/maps/search/?api=1&query=${stop.lat},${stop.lng}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(targetUrl).catch(() => undefined);
    }
  };

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: stop.id,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 40 : undefined,
  };

  const catMeta = CATEGORY_META[stop.category];
  const bookMeta = BOOKING_STATUS_META[stop.bookingStatus];
  const endTime = getEndTime(stop.startTime, stop.durationMin);
  const otherDays = allDays.filter((d) => d.id !== currentDayId);
  const timeConflictWarn = stopWarnings.find((w) => w.code === 'TIME_CONFLICT');

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-stop-id={stop.id}
      onMouseEnter={() => onHover(stop.id)}
      onMouseLeave={() => onHover(null)}
      className="relative"
    >
      <div
        className="anim-card-stagger"
        style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
      >
        <motion.div
          layout={!isDragging}
          transition={springMorph}
          {...attributes}
          {...listeners}
          onClick={() => onSelect(stop.id)}
          className={`group relative cursor-grab rounded-2xl border bg-white p-3.5 transition-colors duration-200 active:cursor-grabbing will-change-transform dark:bg-[#11253E] ${
            isDragging
              ? 'scale-[1.015] border-[#0284C7] opacity-95 shadow-xl ring-2 ring-[#0284C7]/30'
              : isSelected
              ? 'border-[#0284C7] shadow-md ring-2 ring-[#0284C7]/25 dark:border-[#38BDF8]'
              : isHighlighted
              ? '-translate-y-0.5 border-[#0284C7]/75 bg-[#F3F8FD] shadow-md dark:border-[#38BDF8]/70 dark:bg-[#16304F]'
              : timeConflictWarn
              ? 'border-[#F97316] bg-[#FFF7ED]/50 hover:-translate-y-0.5 hover:border-[#EA580C] dark:border-orange-500/70 dark:bg-orange-950/20'
              : 'border-[#DCEBF7] shadow-sm hover:-translate-y-0.5 hover:border-[#0284C7]/65 dark:border-[#1E3A5F] dark:hover:border-[#38BDF8]/65'
          }`}
        >
          <div className="flex items-start gap-3">
            {/* Drag indicator + Vivid circular numbered badge */}
            <div className="flex shrink-0 flex-col items-center gap-1.5 pt-0.5">
              <div
                className="flex h-7.5 w-7.5 items-center justify-center rounded-full text-xs font-extrabold text-white shadow-sm ring-2 ring-white dark:ring-[#11253E]"
                style={{ backgroundColor: catMeta.pinColor }}
                title={`Điểm số ${index + 1}`}
              >
                {index + 1}
              </div>
              <GripVertical className="h-3.5 w-3.5 text-[#9BB8D3] transition-colors group-hover:text-[#4A657D] dark:text-[#4A657D] dark:group-hover:text-[#94B2CC]" />
            </div>

            {/* Main content */}
            <div className="min-w-0 flex-1">
              {/* Top row: Category pill + Booking status + Conflict badge + Action buttons */}
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${catMeta.pillClass} ${catMeta.darkPillClass}`}
                  >
                    {catMeta.label}
                  </span>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${bookMeta.badgeClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${bookMeta.dotClass}`} />
                    {bookMeta.label}
                  </span>

                  {timeConflictWarn && (
                    <span
                      title={timeConflictWarn.message}
                      className="inline-flex items-center gap-1 rounded-full border border-[#FED7AA] bg-[#FFF7ED] px-2 py-0.5 text-[10px] font-bold text-[#C2410C] dark:border-orange-500/40 dark:bg-orange-500/15 dark:text-orange-300"
                    >
                      <AlertCircle className="h-3 w-3" />
                      Trùng giờ
                    </span>
                  )}
                </div>

                {/* Quick actions — stopPropagation prevents drag initiation on click */}
                <div
                  className="relative flex items-center gap-0.5"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => setExpanded((v) => !v)}
                    title={expanded ? 'Thu gọn chi tiết' : 'Mở rộng xem chi tiết'}
                    aria-expanded={expanded}
                    className="rounded-full p-1 text-[#4A657D] transition-colors hover:bg-[#E0F2FE] hover:text-[#0369A1] dark:text-[#94B2CC] dark:hover:bg-[#16304F] dark:hover:text-[#38BDF8]"
                  >
                    <motion.span
                      animate={{ rotate: expanded ? 180 : 0 }}
                      transition={springCrisp}
                      className="inline-flex will-change-transform"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                    </motion.span>
                  </button>

                  {stop.mapUrl && (
                    <a
                      href={stop.mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Mở trên Google Maps"
                      className="rounded-full p-1 text-[#4A657D] transition-colors hover:bg-[#E0F2FE] hover:text-[#0369A1] dark:text-[#94B2CC] dark:hover:bg-[#16304F] dark:hover:text-[#38BDF8]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => onEdit(stop)}
                    title="Chỉnh sửa điểm dừng"
                    className="rounded-full p-1 text-[#4A657D] transition-colors hover:bg-[#E0F2FE] hover:text-[#0F2942] dark:text-[#94B2CC] dark:hover:bg-[#16304F] dark:hover:text-[#EDF5FF]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>

                  {otherDays.length > 0 && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setMoveOpen((v) => !v)}
                        title="Chuyển sang ngày khác"
                        className="rounded-full p-1 text-[#4A657D] transition-colors hover:bg-[#E0F2FE] hover:text-[#0369A1] dark:text-[#94B2CC] dark:hover:bg-[#16304F] dark:hover:text-[#38BDF8]"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" />
                      </button>

                      <AnimatePresence>
                        {moveOpen && (
                          <motion.div
                            variants={dropdownVariants}
                            initial="initial"
                            animate="animate"
                            exit="exit"
                            className="absolute right-0 z-30 mt-1 w-48 origin-top-right overflow-hidden rounded-2xl border border-[#DCEBF7] bg-white py-1 shadow-xl will-change-transform dark:border-[#1E3A5F] dark:bg-[#11253E]"
                          >
                            <div className="px-3 py-1 text-[10px] font-bold tracking-wide text-[#4A657D] uppercase dark:text-[#94B2CC]">
                              Chuyển sang ngày
                            </div>
                            {otherDays.map((day) => (
                              <button
                                key={day.id}
                                type="button"
                                onClick={() => {
                                  setMoveOpen(false);
                                  onMoveToDay(day.id, stop.id);
                                }}
                                className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs text-[#0F2942] transition-colors hover:bg-[#E0F2FE] hover:text-[#0369A1] dark:text-[#EDF5FF] dark:hover:bg-[#16304F]"
                              >
                                <span className="truncate font-medium">
                                  Ngày {day.dayNumber}: {day.title}
                                </span>
                              </button>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onDelete(stop.id)}
                    title="Xóa điểm dừng"
                    className="rounded-full p-1 text-[#4A657D] transition-colors hover:bg-[#FFF7ED] hover:text-[#F97316] dark:text-[#94B2CC] dark:hover:bg-orange-500/15 dark:hover:text-orange-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Stop name */}
              <h3 className="mt-1.5 text-sm font-bold text-[#0F2942] dark:text-[#EDF5FF]">{stop.name}</h3>

              {/* Meta row: Time slot, Duration, Cost */}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4A657D] dark:text-[#94B2CC]">
                <span className="inline-flex items-center gap-1 font-bold text-[#0369A1] dark:text-[#38BDF8]">
                  <Clock className="h-3.5 w-3.5" />
                  {stop.startTime} – {endTime}
                  <span className="font-normal text-[#4A657D] dark:text-[#94B2CC]">
                    ({formatDuration(stop.durationMin)})
                  </span>
                </span>

                <span className="inline-flex items-center gap-1 font-semibold text-[#0F2942] dark:text-[#EDF5FF]">
                  <Wallet className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
                  {formatVnd(stop.estimatedCostPerPax)}
                </span>
              </div>

              {/* Address */}
              {stop.address && (
                <div className="mt-1 flex items-start gap-1 text-[11px] text-[#4A657D] dark:text-[#94B2CC]">
                  <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-[#0284C7] dark:text-[#38BDF8]" />
                  <span className="line-clamp-1">{stop.address}</span>
                </div>
              )}

              {/* Notes */}
              {stop.notes && (
                <p
                  className={`mt-1.5 text-xs leading-relaxed text-[#4A657D] dark:text-[#94B2CC] ${
                    expanded ? '' : 'line-clamp-2'
                  }`}
                >
                  {stop.notes}
                </p>
              )}

              {/* Gentle Sunny Tips Box */}
              {stop.tips && (
                <div className="mt-2 flex items-start gap-1.5 rounded-xl border border-[#FDE68A] bg-[#FEFCE8] px-2.5 py-1.5 text-[11px] text-[#92400E] dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-200">
                  <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                  <span className={expanded ? '' : 'line-clamp-2'}>{stop.tips}</span>
                </div>
              )}

              {/* Shared-Element Morph Expanded Quick Drawer (child fades in after 60ms) */}
              <AnimatePresence initial={false}>
                {expanded && (
                  <motion.div
                    key="stop-card-expanded"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0, transition: { delay: 0.06, duration: 0.16 } }}
                    exit={{ opacity: 0, y: -2, transition: { duration: 0.1 } }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#DCEBF7] pt-2.5 text-[11px] dark:border-[#1E3A5F]"
                  >
                    <span className="font-mono text-[10.5px] text-[#4A657D] tabular-nums dark:text-[#94B2CC]">
                      {stop.lat.toFixed(5)}, {stop.lng.toFixed(5)}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <MorphActionButton
                        onClick={handleCopyMapLink}
                        autoDoneMs={1500}
                        idleIcon={<Copy className="h-3 w-3" />}
                        doneIcon={<Check className="h-3 w-3" />}
                        idleLabel="Copy link Maps"
                        doneLabel="Đã chép"
                        className="inline-flex items-center gap-1 rounded-full border border-[#DCEBF7] bg-[#F3F8FD] px-2.5 py-1 text-[10.5px] font-bold text-[#0369A1] hover:border-[#0284C7] hover:bg-[#E0F2FE] dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#38BDF8]"
                        doneClassName="inline-flex items-center gap-1 rounded-full border border-[#0284C7] bg-[#0284C7] px-2.5 py-1 text-[10.5px] font-bold text-white"
                      />
                      <button
                        type="button"
                        onClick={() => onEdit(stop)}
                        className="btn-tactile inline-flex items-center gap-1 rounded-full bg-[#0284C7] px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-[#0369A1]"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Sửa nhanh</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>

        {/* Leg connector to next stop */}
        {nextLeg && (
          <div className="flex flex-wrap items-center gap-1.5 py-1.5 pl-6">
            <div className="h-4 w-px border-l border-dashed border-[#BAE6FD] dark:border-[#1E3A5F]" />
            <div
              data-leg-warning={nextLegWarning?.isLongJump ? 'LONG_JUMP' : undefined}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                nextLegWarning?.isLongJump
                  ? 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E] dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-300'
                  : 'border-[#DCEBF7] bg-[#E0F2FE]/80 text-[#0369A1] dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#38BDF8]'
              }`}
            >
              {nextLegWarning?.isLongJump ? (
                <AlertTriangle className="h-3 w-3 shrink-0 text-[#F59E0B]" />
              ) : (
                <Car className="h-3 w-3 shrink-0 text-[#0284C7] dark:text-[#38BDF8]" />
              )}
              <span>
                {nextLegWarning?.isLongJump ? 'Chặng dài · ' : ''}
                {nextLeg.isCustom
                  ? nextLeg.customMode === 'freehand'
                    ? 'Tự vẽ · '
                    : 'Tuyến tùy chỉnh · '
                  : ''}
                ~{nextLeg.distanceKm} km · ~{nextLeg.travelMin} phút di chuyển
              </span>
            </div>

            {nextLegWarning?.isTimeConflict && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#FED7AA] bg-[#FFF7ED] px-2 py-0.5 text-[10px] font-bold text-[#C2410C] dark:border-orange-500/40 dark:bg-orange-500/15 dark:text-orange-300">
                <AlertCircle className="h-3 w-3" />
                Trùng {nextLegWarning.overlapMin}p
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
