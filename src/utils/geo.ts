import type { Stop, StopCategory, TerrainType } from '../types/tour';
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
  if (!amount) return 'Miá»…n phÃ­';
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(amount))} â‚«`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} phÃºt`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} giá»` : `${h}g ${m}p`;
}

export function buildGoogleMapsUrl(lat: number, lng: number, name?: string): string {
  const query = name
    ? `${encodeURIComponent(name)}@${lat.toFixed(6)},${lng.toFixed(6)}`
    : `${lat.toFixed(6)},${lng.toFixed(6)}`;
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function buildExactCoordsGoogleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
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
        error: 'Nominatim Ä‘ang giá»›i háº¡n táº§n suáº¥t (429). Vui lÃ²ng thá»­ láº¡i sau vÃ i giÃ¢y hoáº·c dÃ¹ng Ä‘á»‹a Ä‘iá»ƒm gá»£i Ã½.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        results: [],
        error: `KhÃ´ng thá»ƒ truy váº¥n Nominatim (HTTP ${res.status}). Äang dÃ¹ng danh sÃ¡ch gá»£i Ã½ offline.`,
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
          item.name?.trim() || displayName.split(',')[0]?.trim() || 'Äá»‹a Ä‘iá»ƒm trÃªn báº£n Ä‘á»“';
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
        ? 'QuÃ¡ thá»i gian káº¿t ná»‘i OpenStreetMap Nominatim â€” chá»‰ hiá»ƒn thá»‹ Ä‘á»‹a Ä‘iá»ƒm gá»£i Ã½ offline.'
        : 'KhÃ´ng thá»ƒ káº¿t ná»‘i OpenStreetMap Nominatim (ngoáº¡i tuyáº¿n) â€” chá»‰ hiá»ƒn thá»‹ Ä‘á»‹a Ä‘iá»ƒm gá»£i Ã½ offline.',
    };
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export interface ReverseGeocodeResult {
  name: string;
  address: string;
  category: StopCategory;
  durationMin: number;
  tips?: string;
  notes?: string;
}

interface RawNominatimReverse {
  name?: string;
  display_name?: string;
  category?: string;
  type?: string;
  address?: Record<string, string | undefined>;
  extratags?: Record<string, string | undefined>;
  namedetails?: Record<string, string | undefined>;
  error?: string;
}

function classifyNominatimCategory(
  rawCategory?: string,
  rawType?: string,
  extratags?: Record<string, string | undefined>
): StopCategory {
  const cat = (rawCategory ?? '').toLowerCase();
  const type = (rawType ?? '').toLowerCase();
  const tourismTag = (extratags?.tourism ?? '').toLowerCase();
  const amenityTag = (extratags?.amenity ?? '').toLowerCase();

  const hotelTypes = new Set([
    'hotel',
    'guest_house',
    'hostel',
    'resort',
    'motel',
    'apartment',
    'chalet',
    'homestay',
    'alpine_hut',
  ]);
  if (hotelTypes.has(type) || hotelTypes.has(tourismTag)) {
    return 'hotel';
  }

  const foodTypes = new Set([
    'restaurant',
    'cafe',
    'bar',
    'fast_food',
    'pub',
    'biergarten',
    'food_court',
    'bakery',
    'ice_cream',
    'coffee',
    'bistro',
  ]);
  if (foodTypes.has(type) || foodTypes.has(amenityTag)) {
    return 'food';
  }

  const transportTypes = new Set([
    'airport',
    'aerodrome',
    'bus_station',
    'bus_stop',
    'train_station',
    'station',
    'halt',
    'ferry_terminal',
    'port',
    'harbour',
    'taxi',
    'terminal',
  ]);
  if (
    transportTypes.has(type) ||
    transportTypes.has(amenityTag) ||
    cat === 'aeroway' ||
    cat === 'railway' ||
    cat === 'public_transport'
  ) {
    return 'transport';
  }

  const attractionTypes = new Set([
    'attraction',
    'museum',
    'viewpoint',
    'park',
    'temple',
    'pagoda',
    'place_of_worship',
    'church',
    'monument',
    'memorial',
    'waterfall',
    'beach',
    'gallery',
    'zoo',
    'theme_park',
    'garden',
    'castle',
    'ruins',
    'peak',
    'artwork',
    'information',
  ]);
  if (
    cat === 'tourism' ||
    cat === 'historic' ||
    cat === 'natural' ||
    attractionTypes.has(type) ||
    attractionTypes.has(tourismTag) ||
    attractionTypes.has(amenityTag)
  ) {
    return 'attraction';
  }

  if (cat === 'leisure' || cat === 'sport') {
    return 'activity';
  }

  return 'attraction';
}

function defaultDurationByCategory(category: StopCategory): number {
  switch (category) {
    case 'attraction':
      return 90;
    case 'food':
      return 60;
    case 'hotel':
      return 45;
    case 'transport':
      return 30;
    case 'activity':
      return 90;
    default:
      return 60;
  }
}

function formatVietnameseAddress(
  addr?: Record<string, string | undefined>,
  displayName?: string
): string {
  const isSkippable = (part: string): boolean => {
    const clean = part.trim();
    if (!clean) return true;
    if (/^\d{4,6}$/.test(clean)) return true; // Postal code
    const lower = clean.toLowerCase();
    if (lower === 'viá»‡t nam' || lower === 'vietnam') return true;
    return false;
  };

  const parts: string[] = [];
  if (addr) {
    const street = [addr.house_number, addr.road || addr.pedestrian || addr.footway]
      .filter(Boolean)
      .join(' ')
      .trim();
    const ward = addr.quarter || addr.suburb || addr.village || addr.hamlet || addr.neighbourhood;
    const district = addr.city_district || addr.county || addr.district || addr.town;
    const province = addr.city || addr.state || addr.province;

    for (const candidate of [street, ward, district, province]) {
      if (!candidate || isSkippable(candidate)) continue;
      if (!parts.some((p) => p.toLowerCase() === candidate.trim().toLowerCase())) {
        parts.push(candidate.trim());
      }
    }
  }

  if (parts.length > 0) {
    return parts.join(', ');
  }

  if (displayName) {
    const cleaned = displayName
      .split(',')
      .map((p) => p.trim())
      .filter((p) => !isSkippable(p));
    return cleaned.slice(0, 4).join(', ');
  }

  return '';
}

function suggestShortNoteByType(rawType?: string, extratags?: Record<string, string | undefined>): string {
  const type = (rawType ?? '').toLowerCase();
  const amenity = (extratags?.amenity ?? '').toLowerCase();
  const key = type || amenity;

  if (['temple', 'pagoda', 'place_of_worship', 'church'].includes(key)) {
    return 'Tham quan di tÃ­ch tÃ¢m linh, kiáº¿n trÃºc vÄƒn hÃ³a Ä‘á»‹a phÆ°Æ¡ng.';
  }
  if (['museum', 'gallery'].includes(key)) {
    return 'Tham quan trÆ°ng bÃ y hiá»‡n váº­t vÃ  tÃ¬m hiá»ƒu lá»‹ch sá»­ Ä‘á»‹a phÆ°Æ¡ng.';
  }
  if (['cafe', 'coffee'].includes(key)) {
    return 'Dá»«ng chÃ¢n thÆ°á»Ÿng thá»©c cÃ  phÃª vÃ  nghá»‰ ngÆ¡i.';
  }
  if (['restaurant', 'food_court', 'fast_food'].includes(key)) {
    return 'DÃ¹ng bá»¯a vÃ  thÆ°á»Ÿng thá»©c áº©m thá»±c Ä‘á»‹a phÆ°Æ¡ng.';
  }
  if (key === 'beach') {
    return 'Tham quan, táº¯m biá»ƒn vÃ  chá»¥p áº£nh check-in.';
  }
  if (['viewpoint', 'peak'].includes(key)) {
    return 'Ngáº¯m toÃ n cáº£nh vÃ  chá»¥p áº£nh check-in.';
  }
  if (['park', 'garden'].includes(key)) {
    return 'Dáº¡o bá»™ thÆ° giÃ£n vÃ  tham quan khÃ´ng gian xanh.';
  }
  if (['hotel', 'resort', 'guest_house', 'homestay', 'hostel'].includes(key)) {
    return 'Nháº­n phÃ²ng / gá»­i hÃ nh lÃ½ vÃ  nghá»‰ ngÆ¡i.';
  }
  if (['airport', 'aerodrome', 'train_station', 'bus_station', 'ferry_terminal'].includes(key)) {
    return 'ÄÃ³n / tiá»…n Ä‘oÃ n vÃ  lÃ m thá»§ tá»¥c di chuyá»ƒn.';
  }
  if (key === 'waterfall') {
    return 'Tham quan thÃ¡c nÆ°á»›c vÃ  tráº£i nghiá»‡m thiÃªn nhiÃªn.';
  }
  if (['marketplace', 'market'].includes(key)) {
    return 'Tham quan chá»£ Ä‘á»‹a phÆ°Æ¡ng vÃ  mua sáº¯m Ä‘áº·c sáº£n.';
  }
  return '';
}

/**
 * Reverse geocodes a clicked map coordinate via OpenStreetMap Nominatim (Vietnamese).
 */
export async function reverseGeocodeNominatimVN(
  lat: number,
  lng: number,
  externalSignal?: AbortSignal
): Promise<{ ok: boolean; data?: ReverseGeocodeResult; error?: string }> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 7000);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort);

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat
    )}&lon=${encodeURIComponent(
      lng
    )}&accept-language=vi&addressdetails=1&extratags=1&namedetails=1&zoom=18`;

    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'vi,en;q=0.8',
      },
    });

    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }

    const raw = (await res.json()) as RawNominatimReverse;
    if (!raw || raw.error) {
      return { ok: false, error: raw?.error ?? 'KhÃ´ng tÃ¬m tháº¥y dá»¯ liá»‡u Ä‘á»‹a Ä‘iá»ƒm.' };
    }

    const addr = raw.address ?? {};
    const extratags = raw.extratags ?? {};
    const namedetails = raw.namedetails ?? {};

    // Priority: namedetails['name:vi'] > name > namedetails.name > closest POI/road/landmark
    const roadWithNum = [addr.house_number, addr.road].filter(Boolean).join(' ').trim();
    const fallbackDisplayFirst = raw.display_name?.split(',')[0]?.trim();
    const resolvedName =
      namedetails['name:vi']?.trim() ||
      raw.name?.trim() ||
      namedetails.name?.trim() ||
      addr.tourism?.trim() ||
      addr.amenity?.trim() ||
      addr.historic?.trim() ||
      addr.leisure?.trim() ||
      addr.shop?.trim() ||
      addr.building?.trim() ||
      roadWithNum ||
      addr.suburb?.trim() ||
      addr.quarter?.trim() ||
      addr.village?.trim() ||
      addr.city_district?.trim() ||
      addr.town?.trim() ||
      addr.city?.trim() ||
      fallbackDisplayFirst ||
      `Äiá»ƒm dá»«ng (${lat.toFixed(4)}, ${lng.toFixed(4)})`;

    const address = formatVietnameseAddress(addr, raw.display_name);
    const category = classifyNominatimCategory(raw.category, raw.type, extratags);
    const durationMin = defaultDurationByCategory(category);

    const tipParts: string[] = [];
    if (extratags.opening_hours?.trim()) {
      tipParts.push(`Giá» má»Ÿ cá»­a: ${extratags.opening_hours.trim()}`);
    }
    const phone = extratags.phone?.trim() || extratags['contact:phone']?.trim();
    if (phone) {
      tipParts.push(`SÄT: ${phone}`);
    }
    const website = extratags.website?.trim() || extratags['contact:website']?.trim();
    if (website) {
      tipParts.push(`Web: ${website}`);
    }

    const notes = suggestShortNoteByType(raw.type, extratags);

    return {
      ok: true,
      data: {
        name: resolvedName,
        address,
        category,
        durationMin,
        tips: tipParts.length > 0 ? tipParts.join(' Â· ') : undefined,
        notes: notes || undefined,
      },
    };
  } catch (err) {
    if (externalSignal?.aborted) {
      return { ok: false, error: 'aborted' };
    }
    return {
      ok: false,
      error: 'KhÃ´ng thá»ƒ káº¿t ná»‘i Nominatim Ä‘á»ƒ láº¥y tÃªn & Ä‘á»‹a chá»‰ tá»± Ä‘á»™ng.',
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
      return { ok: false, error: `OSRM tráº£ vá» HTTP ${res.status}` };
    }

    const data = (await res.json()) as RawOsrmResponse;
    const primary = data.routes?.[0];
    const coords = primary?.geometry?.coordinates;
    if (data.code !== 'Ok' || !primary || !Array.isArray(coords) || coords.length < 2) {
      return { ok: false, error: 'KhÃ´ng tÃ¬m tháº¥y tuyáº¿n Ä‘Æ°á»ng bá»™ phÃ¹ há»£p tá»« OSRM.' };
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
      error: isTimeout ? 'Háº¿t thá»i gian chá» OSRM' : 'KhÃ´ng thá»ƒ káº¿t ná»‘i OSRM',
    };
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}
