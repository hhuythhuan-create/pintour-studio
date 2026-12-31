import type { DayPlan, PacingWarning, Tour } from '../types/tour';
import {
  estimateEffectiveLegTravel,
  formatDuration,
  formatMinToTime,
  haversineKm,
  parseTimeToMin,
} from './geo';

const OVERLOAD_WARN_MIN = 11 * 60; // 11h
const OVERLOAD_DANGER_MIN = 13 * 60; // 13h
const LONG_JUMP_KM = 25;
const LONG_JUMP_MIN = 50;
const LUNCH_START = 11 * 60 + 30; // 11:30
const LUNCH_END = 13 * 60 + 30;   // 13:30
const DINNER_START = 18 * 60;     // 18:00
const DINNER_END = 20 * 60;       // 20:00

function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  const effectiveAEnd = Math.max(aStart + 1, aEnd);
  return aStart < bEnd && bStart < effectiveAEnd;
}

export interface LegWarningInfo {
  isLongJump: boolean;
  isTimeConflict: boolean;
  straightKm: number;
  distanceKm: number;
  travelMin: number;
  overlapMin: number;
}

export interface DayPacingSummary {
  dayId: string;
  warnings: PacingWarning[];
  highestSeverity: 'none' | 'info' | 'warning' | 'danger';
  totalActivityMin: number;
  totalTravelMin: number;
  totalMin: number;
}

export interface TourPacingReport {
  warnings: PacingWarning[];
  byDay: Record<string, DayPacingSummary>;
  byStop: Record<string, PacingWarning[]>;
  legWarnings: Record<string, LegWarningInfo>; // key: `${prevStop.id}->${currStop.id}`
  counts: {
    total: number;
    danger: number;
    warning: number;
    info: number;
  };
}

function severityRank(sev: PacingWarning['severity'] | 'none'): number {
  if (sev === 'danger') return 3;
  if (sev === 'warning') return 2;
  if (sev === 'info') return 1;
  return 0;
}

export function analyzeDayPacing(
  day: DayPlan,
  dayIndex: number,
  totalDays: number,
  terrain: Tour['terrain'],
  customRoutes?: Tour['customRoutes']
): {
  summary: DayPacingSummary;
  legWarnings: Record<string, LegWarningInfo>;
} {
  const warnings: PacingWarning[] = [];
  const legWarnings: Record<string, LegWarningInfo> = {};
  const isFinalDay = dayIndex === totalDays - 1;

  let totalActivityMin = 0;
  let totalTravelMin = 0;

  for (let i = 0; i < day.stops.length; i++) {
    const curr = day.stops[i];
    totalActivityMin += Math.max(0, curr.durationMin);

    if (i > 0) {
      const prev = day.stops[i - 1];
      const straightKm = Math.round(haversineKm(prev.lat, prev.lng, curr.lat, curr.lng) * 10) / 10;
      const leg = estimateEffectiveLegTravel(prev, curr, terrain, customRoutes);
      totalTravelMin += leg.travelMin;

      const isLongJump = straightKm > LONG_JUMP_KM || leg.travelMin > LONG_JUMP_MIN;
      const prevEnd = parseTimeToMin(prev.startTime) + Math.max(0, prev.durationMin);
      const currStart = parseTimeToMin(curr.startTime);
      const isTimeConflict = currStart < prevEnd;
      const overlapMin = isTimeConflict ? prevEnd - currStart : 0;

      legWarnings[`${prev.id}->${curr.id}`] = {
        isLongJump,
        isTimeConflict,
        straightKm,
        distanceKm: leg.distanceKm,
        travelMin: leg.travelMin,
        overlapMin,
      };

      if (isLongJump) {
        warnings.push({
          id: `warn-jump-${day.id}-${prev.id}-${curr.id}`,
          dayId: day.id,
          stopId: curr.id,
          code: 'LONG_JUMP',
          severity: 'warning',
          message: `Chặng dài: "${prev.name}" → "${curr.name}" (${straightKm} km Haversine · ~${leg.distanceKm} km đường bộ / ~${leg.travelMin} phút).`,
        });
      }

      if (isTimeConflict) {
        warnings.push({
          id: `warn-conflict-${day.id}-${prev.id}-${curr.id}`,
          dayId: day.id,
          stopId: curr.id,
          code: 'TIME_CONFLICT',
          severity: 'danger',
          message: `Trùng giờ: "${curr.name}" (${curr.startTime}) bắt đầu trước khi "${prev.name}" kết thúc (${formatMinToTime(prevEnd)}).`,
        });
      }
    }
  }

  const totalMin = totalActivityMin + totalTravelMin;
  if (totalMin > OVERLOAD_DANGER_MIN) {
    warnings.push({
      id: `warn-overload-${day.id}`,
      dayId: day.id,
      code: 'OVERLOADED_DAY',
      severity: 'danger',
      message: `Ngày ${day.dayNumber} quá tải nặng: tổng ${formatDuration(totalMin)} hoạt động & di chuyển (vượt ngưỡng 13 giờ).`,
    });
  } else if (totalMin > OVERLOAD_WARN_MIN) {
    warnings.push({
      id: `warn-overload-${day.id}`,
      dayId: day.id,
      code: 'OVERLOADED_DAY',
      severity: 'warning',
      message: `Ngày ${day.dayNumber} lịch trình dày: tổng ${formatDuration(totalMin)} hoạt động & di chuyển (vượt 11 giờ).`,
    });
  }

  if (day.stops.length > 0) {
    const startMins = day.stops.map((s) => parseTimeToMin(s.startTime));
    const endMins = day.stops.map((s) => parseTimeToMin(s.startTime) + Math.max(0, s.durationMin));
    const dayMinStart = Math.min(...startMins);
    const dayMaxEnd = Math.max(...endMins);
    const foodStops = day.stops.filter((s) => s.category === 'food');

    // Lunch check (11:30 - 13:30) when day activity spans around lunch
    if (dayMinStart <= LUNCH_END && dayMaxEnd >= LUNCH_START) {
      const hasLunch = foodStops.some((s) => {
        const st = parseTimeToMin(s.startTime);
        return intervalsOverlap(st, st + Math.max(1, s.durationMin), LUNCH_START, LUNCH_END);
      });
      if (!hasLunch) {
        warnings.push({
          id: `warn-lunch-${day.id}`,
          dayId: day.id,
          code: 'MISSING_MEAL',
          severity: 'warning',
          message: `Ngày ${day.dayNumber} chưa có điểm ăn trưa trong khung 11:30–13:30.`,
        });
      }
    }

    // Dinner check (18:00 - 20:00) on non-final days or when schedule extends to evening
    if (!isFinalDay || dayMaxEnd >= DINNER_START) {
      const hasDinner = foodStops.some((s) => {
        const st = parseTimeToMin(s.startTime);
        return intervalsOverlap(st, st + Math.max(1, s.durationMin), DINNER_START, DINNER_END);
      });
      if (!hasDinner) {
        warnings.push({
          id: `warn-dinner-${day.id}`,
          dayId: day.id,
          code: 'MISSING_MEAL',
          severity: 'warning',
          message: `Ngày ${day.dayNumber} chưa có điểm ăn tối trong khung 18:00–20:00.`,
        });
      }
    }
  }

  // Non-final day hotel check
  if (!isFinalDay) {
    const hasHotel = day.stops.some((s) => s.category === 'hotel');
    if (!hasHotel) {
      warnings.push({
        id: `warn-hotel-${day.id}`,
        dayId: day.id,
        code: 'MISSING_HOTEL',
        severity: 'info',
        message: `Ngày ${day.dayNumber} (không phải ngày cuối) chưa có điểm lưu trú / khách sạn.`,
      });
    }
  }

  let highestSeverity: DayPacingSummary['highestSeverity'] = 'none';
  for (const w of warnings) {
    if (severityRank(w.severity) > severityRank(highestSeverity)) {
      highestSeverity = w.severity;
    }
  }

  return {
    summary: {
      dayId: day.id,
      warnings,
      highestSeverity,
      totalActivityMin,
      totalTravelMin,
      totalMin,
    },
    legWarnings,
  };
}

export function analyzeTourPacing(tour: Tour): TourPacingReport {
  const warnings: PacingWarning[] = [];
  const byDay: Record<string, DayPacingSummary> = {};
  const byStop: Record<string, PacingWarning[]> = {};
  const legWarnings: Record<string, LegWarningInfo> = {};

  tour.days.forEach((day, idx) => {
    const res = analyzeDayPacing(day, idx, tour.days.length, tour.terrain, tour.customRoutes);
    byDay[day.id] = res.summary;
    Object.assign(legWarnings, res.legWarnings);

    for (const w of res.summary.warnings) {
      warnings.push(w);
      if (w.stopId) {
        if (!byStop[w.stopId]) byStop[w.stopId] = [];
        byStop[w.stopId].push(w);
      }
    }
  });

  const counts = {
    total: warnings.length,
    danger: warnings.filter((w) => w.severity === 'danger').length,
    warning: warnings.filter((w) => w.severity === 'warning').length,
    info: warnings.filter((w) => w.severity === 'info').length,
  };

  return { warnings, byDay, byStop, legWarnings, counts };
}
