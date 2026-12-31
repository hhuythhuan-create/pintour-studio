import type { Stop, TerrainType } from '../types/tour';
import { TERRAIN_META } from './constants';

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Great-circle Haversine distance in kilometers.
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

/**
 * Estimate road distance & travel time between two stops using Haversine + terrain heuristic.
 * Mountain: ~25 km/h, Urban/Coastal: ~32 km/h.
 */
export function estimateLegTravel(
  from: Pick<Stop, 'lat' | 'lng'>,
  to: Pick<Stop, 'lat' | 'lng'>,
  terrain: TerrainType
): { distanceKm: number; travelMin: number } {
  const straightKm = haversineKm(from.lat, from.lng, to.lat, to.lng);
  const meta = TERRAIN_META[terrain];
  const roadKm = straightKm * meta.detourFactor;
  if (straightKm < 0.05) {
    return { distanceKm: 0, travelMin: 5 };
  }
  const rawMin = (roadKm / meta.speedKmh) * 60;
  const travelMin = Math.max(5, Math.ceil(rawMin / 5) * 5);
  return {
    distanceKm: Math.round(roadKm * 10) / 10,
    travelMin,
  };
}

/**
 * Parse "HH:mm" into minutes since midnight. Fallback to 08:00 (480).
 */
export function parseTimeToMin(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return 8 * 60;
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return h * 60 + m;
}

/**
 * Format minutes since midnight into "HH:mm" (wraps modulo 24h cleanly).
 */
export function formatMinToTime(totalMin: number): string {
  const normalized = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getEndTime(startTime: string, durationMin: number): string {
  return formatMinToTime(parseTimeToMin(startTime) + Math.max(0, durationMin));
}

/**
 * Cascade startTime from the first stop using durationMin + estimated travel time.
 */
export function autoScheduleStops(stops: Stop[], terrain: TerrainType): Stop[] {
  if (stops.length <= 1) return stops;
  const result: Stop[] = [{ ...stops[0] }];
  let cursorMin = parseTimeToMin(stops[0].startTime) + Math.max(0, stops[0].durationMin);

  for (let i = 1; i < stops.length; i++) {
    const prev = result[i - 1];
    const curr = stops[i];
    const { travelMin } = estimateLegTravel(prev, curr, terrain);
    const nextStartMin = cursorMin + travelMin;
    result.push({
      ...curr,
      startTime: formatMinToTime(nextStartMin),
    });
    cursorMin = nextStartMin + Math.max(0, curr.durationMin);
  }
  return result;
}

export function formatVnd(amount: number): string {
  if (!amount) return 'Miễn phí';
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(amount))} ₫`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} phút`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} giờ` : `${h}g ${m}p`;
}

export function buildGoogleMapsUrl(lat: number, lng: number, name?: string): string {
  const query = name
    ? `${encodeURIComponent(name)}@${lat.toFixed(6)},${lng.toFixed(6)}`
    : `${lat.toFixed(6)},${lng.toFixed(6)}`;
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function createId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// ============================================================================
// Phase 3: OpenStreetMap Nominatim VN Place Search & OSRM Real Road Routing
// ============================================================================

export interface NominatimSearchResult {
  placeId: string;
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  type?: string;
}

interface RawNominatimItem {
  place_id?: number | string;
  name?: string;
  display_name?: string;
  lat?: string;
  lon?: string;
  type?: string;
}

export async function searchNominatimVN(
  query: string,
  externalSignal?: AbortSignal
): Promise<{ ok: boolean; results: NominatimSearchResult[]; error?: string }> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return { ok: true, results: [] };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 7000);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort);

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=vn&limit=5&addressdetails=1&q=${encodeURIComponent(
      trimmed
    )}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'vi,en;q=0.8',
      },
    });

    if (res.status === 429) {
      return {
        ok: false,
        results: [],
        error: 'Nominatim đang giới hạn tần suất (429). Vui lòng thử lại sau vài giây hoặc dùng địa điểm gợi ý.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        results: [],
        error: `Không thể truy vấn Nominatim (HTTP ${res.status}). Đang dùng danh sách gợi ý offline.`,
      };
    }

    const raw = (await res.json()) as RawNominatimItem[];
    if (!Array.isArray(raw)) {
      return { ok: true, results: [] };
    }

    const results: NominatimSearchResult[] = raw
      .map((item) => {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        const displayName = item.display_name ?? '';
        const primaryName =
          item.name?.trim() || displayName.split(',')[0]?.trim() || 'Địa điểm trên bản đồ';
        return {
          placeId: String(item.place_id ?? `${lat}_${lng}`),
          name: primaryName,
          displayName,
          lat,
          lng,
          type: item.type,
        };
      })
      .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng));

    return { ok: true, results };
  } catch (err) {
    if (externalSignal?.aborted) {
      return { ok: true, results: [] };
    }
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    return {
      ok: false,
      results: [],
      error: isAbort
        ? 'Quá thời gian kết nối OpenStreetMap Nominatim — chỉ hiển thị địa điểm gợi ý offline.'
        : 'Không thể kết nối OpenStreetMap Nominatim (ngoại tuyến) — chỉ hiển thị địa điểm gợi ý offline.',
    };
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export interface OsrmRouteResult {
  positions: [number, number][]; // [lat, lng] pairs for Leaflet Polyline
  distanceKm: number;
  durationMin: number;
  fromCache?: boolean;
}

const OSRM_CACHE_KEY = 'pintour-osrm-cache-v1';
const OSRM_CACHE_MAX_ENTRIES = 45;
const memoryOsrmCache = new Map<string, OsrmRouteResult>();

function readLocalOsrmCache(): Record<string, OsrmRouteResult> {
  try {
    const raw = window.localStorage.getItem(OSRM_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, OsrmRouteResult>;
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalOsrmCache(key: string, value: OsrmRouteResult): void {
  try {
    const current = readLocalOsrmCache();
    current[key] = { ...value, fromCache: undefined };
    const keys = Object.keys(current);
    if (keys.length > OSRM_CACHE_MAX_ENTRIES) {
      const toRemove = keys.slice(0, keys.length - OSRM_CACHE_MAX_ENTRIES);
      for (const k of toRemove) delete current[k];
    }
    window.localStorage.setItem(OSRM_CACHE_KEY, JSON.stringify(current));
  } catch {
    // Ignore quota or storage restriction errors silently
  }
}

export function buildOsrmCacheKey(stops: Pick<Stop, 'lat' | 'lng'>[]): string {
  return stops.map((s) => `${s.lat.toFixed(5)},${s.lng.toFixed(5)}`).join('|');
}

interface RawOsrmResponse {
  code?: string;
  routes?: Array<{
    distance?: number;
    duration?: number;
    geometry?: {
      type?: string;
      coordinates?: [number, number][];
    };
  }>;
}

/**
 * Fetches real driving route geometry & duration/distance from OSRM public router
 * with in-memory + localStorage caching and clean timeout/fallback behavior.
 */
export async function fetchOsrmRoute(
  stops: Pick<Stop, 'lat' | 'lng'>[],
  externalSignal?: AbortSignal
): Promise<{ ok: boolean; route?: OsrmRouteResult; error?: string }> {
  if (stops.length < 2) {
    return { ok: true, route: { positions: [], distanceKm: 0, durationMin: 0 } };
  }

  const cacheKey = buildOsrmCacheKey(stops);

  const memHit = memoryOsrmCache.get(cacheKey);
  if (memHit) {
    return { ok: true, route: { ...memHit, fromCache: true } };
  }

  const localCache = readLocalOsrmCache();
  if (localCache[cacheKey]) {
    memoryOsrmCache.set(cacheKey, localCache[cacheKey]);
    return { ok: true, route: { ...localCache[cacheKey], fromCache: true } };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 8000);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort);

  try {
    const coordsStr = stops.map((s) => `${s.lng.toFixed(6)},${s.lat.toFixed(6)}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/driving/${coordsStr}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      return { ok: false, error: `OSRM trả về HTTP ${res.status}` };
    }

    const data = (await res.json()) as RawOsrmResponse;
    const primary = data.routes?.[0];
    const coords = primary?.geometry?.coordinates;
    if (data.code !== 'Ok' || !primary || !Array.isArray(coords) || coords.length < 2) {
      return { ok: false, error: 'Không tìm thấy tuyến đường bộ phù hợp từ OSRM.' };
    }

    const positions: [number, number][] = coords.map(([lng, lat]) => [lat, lng]);
    const distanceKm = Math.round(((primary.distance ?? 0) / 1000) * 10) / 10;
    const durationMin = Math.max(1, Math.round((primary.duration ?? 0) / 60));

    const route: OsrmRouteResult = { positions, distanceKm, durationMin, fromCache: false };
    memoryOsrmCache.set(cacheKey, route);
    writeLocalOsrmCache(cacheKey, route);
    return { ok: true, route };
  } catch (err) {
    if (externalSignal?.aborted) {
      return { ok: false, error: 'aborted' };
    }
    const isTimeout = err instanceof DOMException && err.name === 'AbortError';
    return {
      ok: false,
      error: isTimeout ? 'Hết thời gian chờ OSRM' : 'Không thể kết nối OSRM',
    };
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}
