import type {
  CustomLegRoute,
  RouteWaypoint,
  Stop,
  StopCategory,
  TerrainType,
} from '../types/tour';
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

export function getLegRouteKey(fromStopId: string, toStopId: string): string {
  return `${fromStopId}_${toStopId}`;
}

export function computePolylineDistanceKm(points: RouteWaypoint[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    total += haversineKm(points[i].lat, points[i].lng, points[i + 1].lat, points[i + 1].lng);
  }
  return Math.round(total * 10) / 10;
}

export function estimateFreehandLegMetrics(
  from: RouteWaypoint,
  to: RouteWaypoint,
  waypoints: RouteWaypoint[],
  terrain: TerrainType
): { distanceKm: number; durationMin: number } {
  const distanceKm = computePolylineDistanceKm([from, ...waypoints, to]);
  if (distanceKm < 0.05) {
    return { distanceKm: 0, durationMin: 5 };
  }
  const speedKmh = TERRAIN_META[terrain].speedKmh;
  const rawMin = (distanceKm / speedKmh) * 60;
  const durationMin = Math.max(5, Math.ceil(rawMin / 5) * 5);
  return { distanceKm, durationMin };
}

export function estimateEffectiveLegTravel(
  from: Pick<Stop, 'id' | 'lat' | 'lng'>,
  to: Pick<Stop, 'id' | 'lat' | 'lng'>,
  terrain: TerrainType,
  customRoutes?: Record<string, CustomLegRoute>
): { distanceKm: number; travelMin: number; isCustom: boolean; customMode?: CustomLegRoute['mode'] } {
  const custom = customRoutes?.[getLegRouteKey(from.id, to.id)];
  if (custom && (custom.waypoints.length > 0 || custom.mode === 'freehand')) {
    if (
      typeof custom.distanceKm === 'number' &&
      Number.isFinite(custom.distanceKm) &&
      typeof custom.durationMin === 'number' &&
      Number.isFinite(custom.durationMin)
    ) {
      return {
        distanceKm: custom.distanceKm,
        travelMin: custom.durationMin,
        isCustom: true,
        customMode: custom.mode,
      };
    }
    const fallback = estimateFreehandLegMetrics(from, to, custom.waypoints, terrain);
    return {
      distanceKm: fallback.distanceKm,
      travelMin: fallback.durationMin,
      isCustom: true,
      customMode: custom.mode,
    };
  }
  const base = estimateLegTravel(from, to, terrain);
  return { ...base, isCustom: false };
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
export function autoScheduleStops(
  stops: Stop[],
  terrain: TerrainType,
  customRoutes?: Record<string, CustomLegRoute>
): Stop[] {
  if (stops.length <= 1) return stops;
  const result: Stop[] = [{ ...stops[0] }];
  let cursorMin = parseTimeToMin(stops[0].startTime) + Math.max(0, stops[0].durationMin);

  for (let i = 1; i < stops.length; i++) {
    const prev = result[i - 1];
    const curr = stops[i];
    const { travelMin } = estimateEffectiveLegTravel(prev, curr, terrain, customRoutes);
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

export function buildExactCoordsGoogleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function createId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// ============================================================================
// Google Maps Link Parser (extracts Place Name, Lat, Lng from copied GMaps URL)
// ============================================================================

export interface ParsedGoogleMapsLink {
  ok: boolean;
  name?: string;
  lat?: number;
  lng?: number;
  originalUrl?: string;
  error?: string;
}

function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function safeDecodePlaceName(raw: string): string {
  try {
    return decodeURIComponent(raw.replace(/\+/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();
  } catch {
    return raw.replace(/\+/g, ' ').replace(/\s+/g, ' ').trim();
  }
}

export function parseGoogleMapsUrl(input: string): ParsedGoogleMapsLink {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: 'Vui lòng dán đường link Google Maps.' };
  }

  // Detect shortened maps.app.goo.gl / goo.gl/maps links which cannot be expanded client-side (CORS)
  if (/^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(trimmed)) {
    return {
      ok: false,
      error:
        'Link rút gọn maps.app.goo.gl cần mở trên trình duyệt trước rồi copy đường link đầy đủ (có chứa @lat,lng) trên thanh địa chỉ.',
    };
  }

  // Bonus: direct raw coordinates "11.9404, 108.4426"
  const rawCoordsMatch = /^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/.exec(trimmed);
  if (rawCoordsMatch) {
    const lat = Number(rawCoordsMatch[1]);
    const lng = Number(rawCoordsMatch[2]);
    if (isValidLatLng(lat, lng)) {
      return {
        ok: true,
        lat,
        lng,
        originalUrl: buildExactCoordsGoogleMapsUrl(lat, lng),
      };
    }
  }

  let lat: number | undefined;
  let lng: number | undefined;
  let name: string | undefined;

  // 1. Extract place name from /maps/place/<Place+Name>/...
  const placeMatch = /\/maps\/place\/([^/?#]+)/i.exec(trimmed);
  if (placeMatch?.[1]) {
    const decoded = safeDecodePlaceName(placeMatch[1]);
    // Ignore if segment is purely coordinates
    if (decoded && !/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(decoded)) {
      name = decoded;
    }
  }

  // 2. Priority 1 for coordinates: !3d<lat>!4d<lng> (exact pin coords in Google Maps data param)
  const dataPinMatch = /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/.exec(trimmed);
  if (dataPinMatch) {
    const cLat = Number(dataPinMatch[1]);
    const cLng = Number(dataPinMatch[2]);
    if (isValidLatLng(cLat, cLng)) {
      lat = cLat;
      lng = cLng;
    }
  }

  // 3. Priority 2: /@<lat>,<lng>
  if (lat === undefined || lng === undefined) {
    const atMatch = /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/.exec(trimmed);
    if (atMatch) {
      const cLat = Number(atMatch[1]);
      const cLng = Number(atMatch[2]);
      if (isValidLatLng(cLat, cLng)) {
        lat = cLat;
        lng = cLng;
      }
    }
  }

  // 4. Priority 3: ?q=lat,lng | ?query=lat,lng | ?query=Name@lat,lng | ?ll=lat,lng
  if (lat === undefined || lng === undefined) {
    try {
      const urlObj = new URL(trimmed);
      const qParam =
        urlObj.searchParams.get('q') ||
        urlObj.searchParams.get('query') ||
        urlObj.searchParams.get('ll') ||
        urlObj.searchParams.get('destination') ||
        '';
      const namedAtCoord = /^(.+?)@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)$/.exec(qParam.trim());
      if (namedAtCoord) {
        if (!name) name = safeDecodePlaceName(namedAtCoord[1]);
        const cLat = Number(namedAtCoord[2]);
        const cLng = Number(namedAtCoord[3]);
        if (isValidLatLng(cLat, cLng)) {
          lat = cLat;
          lng = cLng;
        }
      } else {
        const plainCoord = /(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/.exec(qParam);
        if (plainCoord) {
          const cLat = Number(plainCoord[1]);
          const cLng = Number(plainCoord[2]);
          if (isValidLatLng(cLat, cLng)) {
            lat = cLat;
            lng = cLng;
          }
        }
      }
    } catch {
      // Fall through if not a valid URL
    }
  }

  if (lat === undefined || lng === undefined) {
    return {
      ok: false,
      error:
        'Không tìm thấy tọa độ trong đường link. Hãy copy link Google Maps đầy đủ có chứa @lat,lng hoặc ?q=lat,lng.',
    };
  }

  return {
    ok: true,
    name,
    lat,
    lng,
    originalUrl: trimmed,
  };
}

// ============================================================================
// Online Smart Search: Wikipedia Vi Geosearch + Photon + Nominatim VN
// ============================================================================

export interface OnlinePlaceSuggestion {
  id: string;
  name: string;
  address: string;
  description?: string;
  lat: number;
  lng: number;
  distanceKm: number;
  category: StopCategory;
  durationMin: number;
  source: 'arcgis' | 'wikipedia' | 'nominatim';
}

function inferCategoryFromVietnameseText(text: string): StopCategory {
  const t = text.toLowerCase();
  if (/(khách sạn|hotel|resort|homestay|nhà nghỉ|hostel|villa)/i.test(t)) return 'hotel';
  if (/(nhà hàng|quán ăn|quán cà phê|cà phê|coffee|cafe|bánh |phở |bún |lẩu |hải sản|ẩm thực|cơm )/i.test(t))
    return 'food';
  if (/(sân bay|cảng hàng không|nhà ga|ga tàu|bến xe|bến phà|bến cảng|cảng biển)/i.test(t))
    return 'transport';
  return 'attraction';
}

function isNonTravelWikipediaArticle(title: string, description?: string): boolean {
  const t = title.toLowerCase().trim();
  const d = (description ?? '').toLowerCase().trim();

  // Exclude events, battles, biographies, purely administrative wards/communes/districts
  if (/^(trận |chiến dịch |sự kiện |vụ |cuộc |bầu cử |tuyến đường sắt |đường cao tốc )/i.test(t)) {
    return true;
  }
  if (/^(phường |xã |thị trấn |quận |huyện |tỉnh |thành phố trực thuộc)/i.test(t)) {
    return true;
  }
  if (
    /(chính trị gia|cầu thủ|ca sĩ|diễn viên|nhà văn|nhà thơ|tướng lĩnh|trận đánh|chiến dịch quân sự|đơn vị hành chính|xã thuộc|phường thuộc|huyện thuộc|quận thuộc|sinh năm \d|mất năm \d)/i.test(
      d
    )
  ) {
    return true;
  }
  return false;
}

interface WikiGeosearchPage {
  pageid?: number;
  title?: string;
  description?: string;
  coordinates?: Array<{ lat?: number; lon?: number }>;
}

interface WikiGeosearchResponse {
  error?: { code?: string; info?: string };
  query?: {
    pages?: Record<string, WikiGeosearchPage>;
  };
}

const wikiNearbyCache = new Map<
  string,
  { items: OnlinePlaceSuggestion[]; timestamp: number }
>();
const WIKI_CACHE_TTL_MS = 15 * 60 * 1000;

export async function fetchNearbyWikipediaVN(
  lat: number,
  lng: number,
  externalSignal?: AbortSignal
): Promise<{ ok: boolean; items: OnlinePlaceSuggestion[]; fromCache?: boolean; error?: string }> {
  const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = wikiNearbyCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < WIKI_CACHE_TTL_MS) {
    // Recompute exact distances relative to current center
    const refreshed = cached.items
      .map((item) => ({
        ...item,
        distanceKm: Math.round(haversineKm(lat, lng, item.lat, item.lng) * 10) / 10,
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
    return { ok: true, items: refreshed, fromCache: true };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 7000);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort);

  try {
    const url = `https://vi.wikipedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${lat.toFixed(
      5
    )}|${lng.toFixed(
      5
    )}&ggsradius=10000&ggslimit=12&prop=coordinates|description&format=json&origin=*`;

    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      return { ok: false, items: [], error: `Wikipedia HTTP ${res.status}` };
    }

    const json = (await res.json()) as WikiGeosearchResponse;
    if (json.error) {
      return {
        ok: false,
        items: [],
        error: json.error.info || `Wikipedia error: ${json.error.code ?? 'busy'}`,
      };
    }

    const pages = Object.values(json.query?.pages ?? {});
    const items: OnlinePlaceSuggestion[] = [];

    for (const p of pages) {
      const title = p.title?.trim();
      const coord = p.coordinates?.[0];
      if (!title || typeof coord?.lat !== 'number' || typeof coord?.lon !== 'number') continue;
      if (isNonTravelWikipediaArticle(title, p.description)) continue;

      const distanceKm = Math.round(haversineKm(lat, lng, coord.lat, coord.lon) * 10) / 10;
      const category = inferCategoryFromVietnameseText(`${title} ${p.description ?? ''}`);

      items.push({
        id: `wiki-${p.pageid ?? `${coord.lat}_${coord.lon}`}`,
        name: title,
        address: '',
        description: p.description?.trim() || undefined,
        lat: coord.lat,
        lng: coord.lon,
        distanceKm,
        category,
        durationMin: defaultDurationByCategory(category),
        source: 'wikipedia',
      });
    }

    items.sort((a, b) => a.distanceKm - b.distanceKm);

    // Only cache non-empty successful responses so transient throttling never poisons the cache
    if (items.length > 0) {
      wikiNearbyCache.set(cacheKey, { items, timestamp: Date.now() });
      if (wikiNearbyCache.size > 40) {
        const firstKey = wikiNearbyCache.keys().next().value;
        if (firstKey) wikiNearbyCache.delete(firstKey);
      }
    }

    return { ok: true, items, fromCache: false };
  } catch (err) {
    if (externalSignal?.aborted) {
      return { ok: false, items: [], error: 'aborted' };
    }
    return {
      ok: false,
      items: [],
      error: 'Không thể kết nối Wikipedia để lấy gợi ý quanh đây.',
    };
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

interface ArcGisCandidate {
  address?: string;
  location?: { x?: number; y?: number };
  score?: number;
  attributes?: {
    PlaceName?: string;
    Place_addr?: string;
    Type?: string;
  };
}

interface ArcGisGeocodeResponse {
  candidates?: ArcGisCandidate[];
}

interface RawNominatimSearchV2 {
  place_id?: number | string;
  name?: string;
  display_name?: string;
  lat?: string;
  lon?: string;
  category?: string;
  type?: string;
  address?: Record<string, string | undefined>;
}

function cleanArcGisAddress(raw: string): string {
  return raw
    .split(',')
    .map((p) => p.trim())
    .filter((p) => {
      if (!p) return false;
      if (/^\d{4,6}$/.test(p)) return false;
      const lower = p.toLowerCase();
      return lower !== 'vnm' && lower !== 'việt nam' && lower !== 'vietnam';
    })
    .join(', ');
}

function classifyArcGisPlace(rawType?: string, placeName?: string): StopCategory {
  const t = `${rawType ?? ''} ${placeName ?? ''}`.toLowerCase();
  if (/(hotel|resort|motel|hostel|inn|lodging|khách sạn|homestay|nhà nghỉ)/i.test(t)) {
    return 'hotel';
  }
  if (
    /(restaurant|food|coffee|cafe|bakery|bar|pub|dining|fast food|nhà hàng|quán |cà phê|ẩm thực|lẩu |phở |bún |cơm )/i.test(
      t
    )
  ) {
    return 'food';
  }
  if (
    /(airport|bus station|train station|ferry|terminal|harbor|port|sân bay|nhà ga|bến xe|bến phà)/i.test(
      t
    )
  ) {
    return 'transport';
  }
  return 'attraction';
}

async function fetchArcGisVN(
  query: string,
  center: { lat: number; lng: number },
  signal: AbortSignal
): Promise<OnlinePlaceSuggestion[]> {
  const url = `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?SingleLine=${encodeURIComponent(
    query
  )}&countryCode=VNM&langCode=VI&outFields=PlaceName,Place_addr,Type&maxLocations=6&f=json`;

  // Pure GET without custom headers to avoid CORS preflight
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`ArcGIS HTTP ${res.status}`);
  const data = (await res.json()) as ArcGisGeocodeResponse;
  const candidates = data.candidates ?? [];
  const results: OnlinePlaceSuggestion[] = [];

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const lat = c.location?.y;
    const lng = c.location?.x;
    if (typeof lat !== 'number' || typeof lng !== 'number' || !isValidLatLng(lat, lng)) continue;

    const placeName = c.attributes?.PlaceName?.trim();
    const rawAddr = c.attributes?.Place_addr?.trim() || c.address?.trim() || '';
    const cleanedAddr = cleanArcGisAddress(rawAddr);
    const name = placeName || cleanedAddr.split(',')[0]?.trim() || rawAddr;
    if (!name) continue;

    const category = classifyArcGisPlace(c.attributes?.Type, name);
    const distanceKm = Math.round(haversineKm(center.lat, center.lng, lat, lng) * 10) / 10;

    results.push({
      id: `arcgis-${i}-${lat.toFixed(5)}_${lng.toFixed(5)}`,
      name,
      address: cleanedAddr,
      lat,
      lng,
      distanceKm,
      category,
      durationMin: defaultDurationByCategory(category),
      source: 'arcgis',
    });
  }

  return results;
}

async function fetchNominatimSearchV2(
  query: string,
  center: { lat: number; lng: number },
  signal: AbortSignal
): Promise<OnlinePlaceSuggestion[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
    query
  )}&countrycodes=vn&accept-language=vi&addressdetails=1&limit=5`;

  // Pure GET without custom headers to avoid CORS preflight
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
  const raw = (await res.json()) as RawNominatimSearchV2[];
  if (!Array.isArray(raw)) return [];

  const results: OnlinePlaceSuggestion[] = [];
  for (const item of raw) {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const address = formatVietnameseAddress(item.address, item.display_name);
    const name =
      item.name?.trim() ||
      item.display_name?.split(',')[0]?.trim() ||
      address.split(',')[0]?.trim() ||
      '';
    if (!name) continue;

    const category = classifyNominatimCategory(item.category, item.type);
    const distanceKm = Math.round(haversineKm(center.lat, center.lng, lat, lng) * 10) / 10;

    results.push({
      id: `nom-${item.place_id ?? `${lat}_${lng}`}`,
      name,
      address,
      lat,
      lng,
      distanceKm,
      category,
      durationMin: defaultDurationByCategory(category),
      source: 'nominatim',
    });
  }

  return results;
}

async function fetchWikipediaSearchVN(
  query: string,
  center: { lat: number; lng: number },
  signal: AbortSignal
): Promise<OnlinePlaceSuggestion[]> {
  const url = `https://vi.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
    query
  )}&gsrlimit=5&prop=coordinates|description&format=json&origin=*`;

  // Pure GET with origin=* (CORS-enabled by MediaWiki without preflight)
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Wikipedia HTTP ${res.status}`);
  const json = (await res.json()) as WikiGeosearchResponse;
  if (json.error) throw new Error(json.error.info || 'Wikipedia search error');

  const pages = Object.values(json.query?.pages ?? {});
  const results: OnlinePlaceSuggestion[] = [];

  for (const p of pages) {
    const title = p.title?.trim();
    const coord = p.coordinates?.[0];
    if (!title || typeof coord?.lat !== 'number' || typeof coord?.lon !== 'number') continue;
    // Keep only coordinates within Vietnam bounding box: lat 8..24, lng 102..118
    if (coord.lat < 8 || coord.lat > 24 || coord.lon < 102 || coord.lon > 118) continue;

    const distanceKm = Math.round(haversineKm(center.lat, center.lng, coord.lat, coord.lon) * 10) / 10;
    const category = inferCategoryFromVietnameseText(`${title} ${p.description ?? ''}`);

    results.push({
      id: `wikisearch-${p.pageid ?? `${coord.lat}_${coord.lon}`}`,
      name: title,
      address: '',
      description: p.description?.trim() || undefined,
      lat: coord.lat,
      lng: coord.lon,
      distanceKm,
      category,
      durationMin: defaultDurationByCategory(category),
      source: 'wikipedia',
    });
  }

  return results;
}

/**
 * Combined live online search across 3 CORS-friendly sources:
 * 1. ArcGIS World Geocoding Service (VNM, VI)
 * 2. OpenStreetMap Nominatim VN (headerless GET)
 * 3. Wikipedia Tiếng Việt Search with VN coordinates
 * Uses Promise.allSettled so any 1+ succeeding source returns results cleanly.
 */
export async function searchPlacesOnlineVN(
  query: string,
  center: { lat: number; lng: number },
  externalSignal?: AbortSignal
): Promise<{ ok: boolean; items: OnlinePlaceSuggestion[]; error?: string }> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return { ok: true, items: [] };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 8000);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort);

  try {
    const [arcgisSettled, nomSettled, wikiSettled] = await Promise.allSettled([
      fetchArcGisVN(trimmed, center, controller.signal),
      fetchNominatimSearchV2(trimmed, center, controller.signal),
      fetchWikipediaSearchVN(trimmed, center, controller.signal),
    ]);

    if (externalSignal?.aborted) {
      return { ok: false, items: [], error: 'aborted' };
    }

    const arcgisOk = arcgisSettled.status === 'fulfilled';
    const nomOk = nomSettled.status === 'fulfilled';
    const wikiOk = wikiSettled.status === 'fulfilled';

    if (!arcgisOk && !nomOk && !wikiOk) {
      return {
        ok: false,
        items: [],
        error: 'Không thể kết nối các nguồn tìm kiếm trực tuyến.',
      };
    }

    const arcgisItems = arcgisOk ? arcgisSettled.value : [];
    const nomItems = nomOk ? nomSettled.value : [];
    const wikiItems = wikiOk ? wikiSettled.value : [];

    // Interleave results across the 3 sources so landmarks, ArcGIS POIs & Nominatim addresses blend well
    const combined: OnlinePlaceSuggestion[] = [];
    const maxLen = Math.max(arcgisItems.length, nomItems.length, wikiItems.length);
    for (let i = 0; i < maxLen; i++) {
      if (arcgisItems[i]) combined.push(arcgisItems[i]);
      if (wikiItems[i]) combined.push(wikiItems[i]);
      if (nomItems[i]) combined.push(nomItems[i]);
    }

    // Deduplicate same name or within 150m, merging richest address + description
    const deduped: OnlinePlaceSuggestion[] = [];
    for (const item of combined) {
      const normName = item.name.toLowerCase();
      const existingIdx = deduped.findIndex((prev) => {
        const sameName = prev.name.toLowerCase() === normName;
        const closeBy = haversineKm(prev.lat, prev.lng, item.lat, item.lng) < 0.15;
        return sameName || closeBy;
      });

      if (existingIdx >= 0) {
        const existing = deduped[existingIdx];
        const betterAddress =
          item.address.length > existing.address.length ? item.address : existing.address;
        const betterDesc = existing.description || item.description;
        deduped[existingIdx] = {
          ...(item.address.length > existing.address.length ? item : existing),
          address: betterAddress,
          description: betterDesc,
        };
        continue;
      }

      deduped.push(item);
    }

    // Prioritize items with clear address, exact query match, and closer distance to current map center
    const qLower = trimmed.toLowerCase();
    const scoreItem = (it: OnlinePlaceSuggestion): number => {
      let s = 0;
      const nameLower = it.name.toLowerCase();
      if (nameLower === qLower) s += 60;
      else if (nameLower.includes(qLower)) s += 35;
      if (it.address.trim().length > 0) s += 20;
      if (it.source === 'wikipedia' || it.description) s += 12;
      if (it.distanceKm <= 20) s += 18;
      else if (it.distanceKm <= 100) s += 8;
      return s;
    };

    deduped.sort((a, b) => scoreItem(b) - scoreItem(a));

    return { ok: true, items: deduped.slice(0, 8) };
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

// ============================================================================
// OpenStreetMap Nominatim VN Place Search & Reverse Geocoding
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
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=vn&limit=5&addressdetails=1&accept-language=vi&q=${encodeURIComponent(
      trimmed
    )}`;
    // Pure GET without custom headers to avoid CORS preflight
    const res = await fetch(url, { signal: controller.signal });

    if (res.status === 429) {
      return {
        ok: false,
        results: [],
        error:
          'Nominatim đang giới hạn tần suất (429). Vui lòng thử lại sau vài giây hoặc dùng địa điểm gợi ý.',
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

export interface ReverseGeocodeResult {
  name: string;
  hasSpecificPoiName: boolean;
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
    if (lower === 'việt nam' || lower === 'vietnam') return true;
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

function suggestShortNoteByType(
  rawType?: string,
  extratags?: Record<string, string | undefined>
): string {
  const type = (rawType ?? '').toLowerCase();
  const amenity = (extratags?.amenity ?? '').toLowerCase();
  const key = type || amenity;

  if (['temple', 'pagoda', 'place_of_worship', 'church'].includes(key)) {
    return 'Tham quan di tích tâm linh, kiến trúc văn hóa địa phương.';
  }
  if (['museum', 'gallery'].includes(key)) {
    return 'Tham quan trưng bày hiện vật và tìm hiểu lịch sử địa phương.';
  }
  if (['cafe', 'coffee'].includes(key)) {
    return 'Dừng chân thưởng thức cà phê và nghỉ ngơi.';
  }
  if (['restaurant', 'food_court', 'fast_food'].includes(key)) {
    return 'Dùng bữa và thưởng thức ẩm thực địa phương.';
  }
  if (key === 'beach') {
    return 'Tham quan, tắm biển và chụp ảnh check-in.';
  }
  if (['viewpoint', 'peak'].includes(key)) {
    return 'Ngắm toàn cảnh và chụp ảnh check-in.';
  }
  if (['park', 'garden'].includes(key)) {
    return 'Dạo bộ thư giãn và tham quan không gian xanh.';
  }
  if (['hotel', 'resort', 'guest_house', 'homestay', 'hostel'].includes(key)) {
    return 'Nhận phòng / gửi hành lý và nghỉ ngơi.';
  }
  if (['airport', 'aerodrome', 'train_station', 'bus_station', 'ferry_terminal'].includes(key)) {
    return 'Đón / tiễn đoàn và làm thủ tục di chuyển.';
  }
  if (key === 'waterfall') {
    return 'Tham quan thác nước và trải nghiệm thiên nhiên.';
  }
  if (['marketplace', 'market'].includes(key)) {
    return 'Tham quan chợ địa phương và mua sắm đặc sản.';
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

    // Pure GET without custom headers to avoid CORS preflight
    const res = await fetch(url, { signal: controller.signal });

    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }

    const raw = (await res.json()) as RawNominatimReverse;
    if (!raw || raw.error) {
      return { ok: false, error: raw?.error ?? 'Không tìm thấy dữ liệu địa điểm.' };
    }

    const addr = raw.address ?? {};
    const extratags = raw.extratags ?? {};
    const namedetails = raw.namedetails ?? {};

    // Priority: namedetails['name:vi'] > name > namedetails.name > closest POI/road/landmark
    const specificPoiName =
      namedetails['name:vi']?.trim() ||
      raw.name?.trim() ||
      namedetails.name?.trim() ||
      addr.tourism?.trim() ||
      addr.amenity?.trim() ||
      addr.historic?.trim() ||
      addr.leisure?.trim() ||
      addr.shop?.trim() ||
      addr.building?.trim() ||
      '';

    const roadWithNum = [addr.house_number, addr.road].filter(Boolean).join(' ').trim();
    const fallbackDisplayFirst = raw.display_name?.split(',')[0]?.trim();
    const resolvedName =
      specificPoiName ||
      roadWithNum ||
      addr.suburb?.trim() ||
      addr.quarter?.trim() ||
      addr.village?.trim() ||
      addr.city_district?.trim() ||
      addr.town?.trim() ||
      addr.city?.trim() ||
      fallbackDisplayFirst ||
      `Điểm dừng (${lat.toFixed(4)}, ${lng.toFixed(4)})`;

    const address = formatVietnameseAddress(addr, raw.display_name);
    const category = classifyNominatimCategory(raw.category, raw.type, extratags);
    const durationMin = defaultDurationByCategory(category);

    const tipParts: string[] = [];
    if (extratags.opening_hours?.trim()) {
      tipParts.push(`Giờ mở cửa: ${extratags.opening_hours.trim()}`);
    }
    const phone = extratags.phone?.trim() || extratags['contact:phone']?.trim();
    if (phone) {
      tipParts.push(`SĐT: ${phone}`);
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
        hasSpecificPoiName: Boolean(specificPoiName),
        address,
        category,
        durationMin,
        tips: tipParts.length > 0 ? tipParts.join(' · ') : undefined,
        notes: notes || undefined,
      },
    };
  } catch (err) {
    if (externalSignal?.aborted) {
      return { ok: false, error: 'aborted' };
    }
    return {
      ok: false,
      error: 'Không thể kết nối Nominatim để lấy tên & địa chỉ tự động.',
    };
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

// ============================================================================
// OSRM Real Road Routing with in-memory + localStorage caching
// ============================================================================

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
