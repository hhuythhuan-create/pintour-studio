import type { BookingStatus, StopCategory, TerrainType, Tour } from '../types/tour';

const VALID_CATEGORIES: StopCategory[] = ['attraction', 'food', 'hotel', 'transport', 'activity'];
const VALID_BOOKING: BookingStatus[] = ['unbooked', 'inquiring', 'deposited', 'confirmed'];
const VALID_TERRAINS: TerrainType[] = ['urban', 'mountain', 'coastal'];

export interface ExportPayload {
  app: 'PinTour Studio';
  schemaVersion: 1;
  exportedAt: string;
  tours: Tour[];
}

export interface ValidationResult {
  valid: boolean;
  tours?: Tour[];
  error?: string;
}

function isObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function validateTour(raw: unknown, index: number): string | null {
  if (!isObject(raw)) return `Tour #${index + 1} không hợp lệ (không phải object).`;
  if (raw.schemaVersion !== 1) {
    return `Tour "${String(raw.title ?? index + 1)}" có schemaVersion không được hỗ trợ (cần schemaVersion: 1).`;
  }
  if (typeof raw.id !== 'string' || !raw.id.trim()) {
    return `Tour #${index + 1} thiếu trường id.`;
  }
  if (typeof raw.title !== 'string' || !raw.title.trim()) {
    return `Tour #${index + 1} thiếu tên tour (title).`;
  }
  if (typeof raw.destination !== 'string') {
    return `Tour "${raw.title}" thiếu điểm đến (destination).`;
  }
  if (!VALID_TERRAINS.includes(raw.terrain as TerrainType)) {
    return `Tour "${raw.title}" có terrain không hợp lệ.`;
  }
  if (!Array.isArray(raw.days)) {
    return `Tour "${raw.title}" thiếu mảng lịch trình (days).`;
  }
  for (let dIdx = 0; dIdx < raw.days.length; dIdx++) {
    const day = raw.days[dIdx];
    if (!isObject(day) || typeof day.id !== 'string' || !Array.isArray(day.stops)) {
      return `Tour "${raw.title}" — Ngày #${dIdx + 1} bị lỗi cấu trúc.`;
    }
    for (let sIdx = 0; sIdx < day.stops.length; sIdx++) {
      const stop = day.stops[sIdx];
      if (!isObject(stop)) {
        return `Tour "${raw.title}" — Ngày ${dIdx + 1}, điểm #${sIdx + 1} không hợp lệ.`;
      }
      if (
        typeof stop.id !== 'string' ||
        typeof stop.name !== 'string' ||
        typeof stop.lat !== 'number' ||
        typeof stop.lng !== 'number' ||
        Number.isNaN(stop.lat) ||
        Number.isNaN(stop.lng)
      ) {
        return `Tour "${raw.title}" — Ngày ${dIdx + 1}, điểm #${sIdx + 1} thiếu tên hoặc tọa độ lat/lng hợp lệ.`;
      }
      if (!VALID_CATEGORIES.includes(stop.category as StopCategory)) {
        return `Tour "${raw.title}" — Điểm "${stop.name}" có category không hợp lệ.`;
      }
      if (!VALID_BOOKING.includes(stop.bookingStatus as BookingStatus)) {
        return `Tour "${raw.title}" — Điểm "${stop.name}" có bookingStatus không hợp lệ.`;
      }
    }
  }
  if (!isObject(raw.costing)) {
    return `Tour "${raw.title}" thiếu cấu hình chiết tính (costing).`;
  }
  return null;
}

/**
 * Validates either a single Tour JSON or a PinTour Studio ExportPayload JSON.
 */
export function validateImportedJson(jsonText: string): ValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { valid: false, error: 'File JSON không đúng cú pháp (không thể parse).' };
  }

  let candidateTours: unknown[] = [];
  if (isObject(parsed) && Array.isArray(parsed.tours)) {
    if (parsed.schemaVersion !== 1) {
      return { valid: false, error: 'Phiên bản schemaVersion trong file export không phải 1.' };
    }
    candidateTours = parsed.tours;
  } else if (isObject(parsed) && parsed.schemaVersion === 1 && Array.isArray(parsed.days)) {
    candidateTours = [parsed];
  } else if (Array.isArray(parsed)) {
    candidateTours = parsed;
  } else {
    return {
      valid: false,
      error: 'Cấu trúc JSON không khớp định dạng PinTour Studio (cần object Tour hoặc { schemaVersion: 1, tours: [...] }).',
    };
  }

  if (candidateTours.length === 0) {
    return { valid: false, error: 'File JSON không chứa tour nào.' };
  }

  for (let i = 0; i < candidateTours.length; i++) {
    const err = validateTour(candidateTours[i], i);
    if (err) return { valid: false, error: err };
  }

  return { valid: true, tours: candidateTours as Tour[] };
}
