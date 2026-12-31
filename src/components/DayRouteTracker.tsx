import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Bus, Car, Plane, Ship } from 'lucide-react';
import type { Stop, TerrainType } from '../types/tour';
import { springData } from '../utils/motion';
import { MorphText, RollingNumber } from './MotionPrimitives';

interface DayRouteTrackerProps {
  stops: Stop[];
  terrain: TerrainType;
  totalKm: number;
  selectedStopId: string | null;
}

/**
 * Compact travel route progress tracker placed at the top of each day:
 * Start Stop ── [Vehicle Icon] ── End Stop
 * Animates SVG solid line via strokeDashoffset & glides vehicle smoothly on GPU (transform).
 */
export const DayRouteTracker: React.FC<DayRouteTrackerProps> = ({
  stops,
  terrain,
  totalKm,
  selectedStopId,
}) => {
  const { progress, statusLabel, startLabel, endLabel } = useMemo(() => {
    if (stops.length === 0) {
      return {
        progress: 0,
        statusLabel: 'Sẵn sàng khởi hành',
        startLabel: 'Điểm xuất phát',
        endLabel: 'Điểm kết thúc',
      };
    }

    const first = stops[0].name;
    const last = stops[stops.length - 1].name;

    if (stops.length === 1) {
      return {
        progress: 0.28,
        statusLabel: '1 điểm dừng',
        startLabel: first,
        endLabel: 'Thêm điểm tiếp theo',
      };
    }

    // If a stop is selected, glide the vehicle to that stop's position along the day's route.
    // Otherwise reflect booking readiness / itinerary fullness cleanly.
    const selectedIdx = selectedStopId ? stops.findIndex((s) => s.id === selectedStopId) : -1;
    if (selectedIdx >= 0) {
      const ratio = selectedIdx / (stops.length - 1);
      return {
        progress: Math.max(0.06, Math.min(0.94, ratio)),
        statusLabel: `Điểm ${selectedIdx + 1}/${stops.length}`,
        startLabel: first,
        endLabel: last,
      };
    }

    const confirmedCount = stops.filter(
      (s) => s.bookingStatus === 'confirmed' || s.bookingStatus === 'deposited'
    ).length;
    const ratio =
      confirmedCount > 0
        ? Math.max(0.18, Math.min(0.96, confirmedCount / stops.length))
        : Math.min(0.88, 0.25 + stops.length * 0.12);

    return {
      progress: ratio,
      statusLabel:
        confirmedCount > 0
          ? `${confirmedCount}/${stops.length} dịch vụ đã đặt`
          : `${stops.length} điểm trong ngày`,
      startLabel: first,
      endLabel: last,
    };
  }, [stops, selectedStopId]);

  const VehicleIcon = useMemo(() => {
    const hasFlight = stops.some(
      (s) =>
        s.category === 'transport' &&
        /sân bay|bay|flight|airport/i.test(`${s.name} ${s.notes}`)
    );
    if (hasFlight) return Plane;
    const hasBoat = stops.some((s) => /tàu|thuyền|đảo|du thuyền|bến tàu/i.test(`${s.name} ${s.notes}`));
    if (hasBoat) return Ship;
    if (terrain === 'mountain') return Bus;
    return Car;
  }, [stops, terrain]);

  // SVG path length = 100 (viewBox 0 0 100 10), GPU stroke-dashoffset animation
  const pathLength = 100;
  const dashOffset = pathLength * (1 - progress);

  return (
    <div className="mt-2.5 rounded-2xl border border-[#D4ECE7] bg-[#F2FAF8]/85 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/55">
      {/* Row 1: Start & End stop names with generous gap and clean truncation */}
      <div className="flex items-center justify-between gap-3 text-[11px]">
        <div className="min-w-0 flex-1 truncate font-bold text-[#12303B] dark:text-slate-100" title={startLabel}>
          <MorphText text={startLabel} className="max-w-full" />
        </div>
        <div className="min-w-0 flex-1 truncate text-right font-bold text-[#247BA0] dark:text-sky-300" title={endLabel}>
          <MorphText text={endLabel} className="max-w-full" />
        </div>
      </div>

      {/* Row 2: Centered status & km pill right above the route line */}
      <div className="mt-1 mb-1 flex justify-center">
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#D4ECE7]/80 bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#008F72] shadow-2xs dark:border-slate-700 dark:bg-slate-900 dark:text-teal-300">
          <MorphText text={statusLabel} />
          {totalKm > 0 && (
            <>
              <span className="opacity-40">·</span>
              <RollingNumber value={totalKm} format={(v) => `${v} km`} />
            </>
          )}
        </span>
      </div>

      {/* Dashed-to-solid route progress track with gliding vehicle icon */}
      <div className="relative flex h-6 items-center px-1.5">
        {/* Start dot */}
        <span className="relative z-10 h-2.5 w-2.5 shrink-0 rounded-full border-2 border-white bg-[#00A886] shadow-xs dark:border-slate-900" />

        {/* Track SVG (dashed base + solid #00A886 animated via strokeDashoffset) */}
        <div className="relative mx-1 flex-1">
          <svg
            viewBox="0 0 100 10"
            preserveAspectRatio="none"
            className="h-2.5 w-full overflow-visible"
            aria-hidden="true"
          >
            {/* Dashed base */}
            <line
              x1="0"
              y1="5"
              x2="100"
              y2="5"
              stroke="#B6E6DC"
              strokeWidth="2.2"
              strokeDasharray="4 4"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              className="dark:stroke-slate-700"
            />
            {/* Solid completed segment animated on GPU via strokeDashoffset */}
            <motion.line
              x1="0"
              y1="5"
              x2="100"
              y2="5"
              stroke="#00A886"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeDasharray={pathLength}
              initial={false}
              animate={{ strokeDashoffset: dashOffset }}
              transition={springData}
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {/* Gliding Vehicle Badge — animated purely with GPU transform (x via container width) */}
          <motion.div
            className="pointer-events-none absolute top-1/2 left-0 -translate-y-1/2 will-change-transform"
            style={{ width: '100%' }}
            initial={false}
            animate={{ x: `${progress * 100}%` }}
            transition={springData}
          >
            <span className="inline-flex h-5.5 w-5.5 -translate-x-1/2 items-center justify-center rounded-full border border-[#00A886]/40 bg-white text-[#00A886] shadow-sm dark:border-teal-700 dark:bg-slate-900 dark:text-teal-300">
              <VehicleIcon className="h-3 w-3" />
            </span>
          </motion.div>
        </div>

        {/* End dot */}
        <span
          className={`relative z-10 h-2.5 w-2.5 shrink-0 rounded-full border-2 border-white shadow-xs transition-colors duration-200 dark:border-slate-900 ${
            progress >= 0.92 ? 'bg-[#00A886]' : 'bg-[#247BA0]/45'
          }`}
        />
      </div>
    </div>
  );
};
