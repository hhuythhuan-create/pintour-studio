import type { StopCategory } from '../types/tour';
import { buildExactCoordsGoogleMapsUrl, haversineKm } from './geo';

export type PoiVisualGroup = 'attraction' | 'worship' | 'food' | 'hotel';

export interface MapPoiItem {
  id: string;
  name: string;
  visualGroup: PoiVisualGroup;
  category: StopCategory;
  subLabel: string;
  lat: number;
  lng: number;
  address: string;
  openingHours?: string;
  tips?: string;
  notes?: string;
  durationMin: number;
  mapUrl: string;
}

export interface MapBoundsBox {
  south: number;
  west: number;
  north: number;
  east: number;
}

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string | undefined>;
}

interface OverpassResponse {
  elements?: OverpassElement[];
}

const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
] as const;

// Remember the last healthy mirror during the session to prioritize it on subsequent calls
let preferredMirrorIndex = 0;

const MAX_POI_CACHE_ENTRIES = 50;
const CACHE_TTL_MS = 12 * 60 * 1000; // 12 minutes
const GRID_STEP_DEG = 0.005; // ~550m grid snapping for clean pan/zoom cache hits

interface CachedBboxEntry {
  gridKey: string;
  bounds: MapBoundsBox;
  items: MapPoiItem[];
  timestamp: number;
}

const bboxCache: CachedBboxEntry[] = [];

function isBoundsContained(inner: MapBoundsBox, outer: MapBoundsBox): boolean {
  return (
    inner.south >= outer.south &&
    inner.west >= outer.west &&
    inner.north <= outer.north &&
    inner.east <= outer.east
  );
}

function snapBoundsToGrid(bounds: MapBoundsBox): { snapped: MapBoundsBox; key: string } {
  const south = Number((Math.floor(bounds.south / GRID_STEP_DEG) * GRID_STEP_DEG).toFixed(5));
  const west = Number((Math.floor(bounds.west / GRID_STEP_DEG) * GRID_STEP_DEG).toFixed(5));
  const north = Number((Math.ceil(bounds.north / GRID_STEP_DEG) * GRID_STEP_DEG).toFixed(5));
  const east = Number((Math.ceil(bounds.east / GRID_STEP_DEG) * GRID_STEP_DEG).toFixed(5));
  return {
    snapped: { south, west, north, east },
    key: `${south},${west},${north},${east}`,
  };
}

function getOrderedMirrorIndices(): number[] {
  const count = OVERPASS_MIRRORS.length;
  const order: number[] = [];
  for (let offset = 0; offset < count; offset++) {
    order.push((preferredMirrorIndex + offset) % count);
  }
  return order;
}

/**
 * Executes an Overpass QL query across multiple public mirrors with CORS-safe POST
 * (standard application/x-www-form-urlencoded, zero custom headers) and 8s per-mirror timeout.
 */
async function queryOverpassWithMirrors(
  ql: string,
  perMirrorTimeoutMs = 8000,
  externalSignal?: AbortSignal
): Promise<{ ok: boolean; elements?: OverpassElement[]; aborted?: boolean }> {
  const orderedIndices = getOrderedMirrorIndices();
  const body = `data=${encodeURIComponent(ql)}`;

  for (const mirrorIdx of orderedIndices) {
    if (externalSignal?.aborted) {
      return { ok: false, aborted: true };
    }

    const endpoint = OVERPASS_MIRRORS[mirrorIdx];
    const attemptController = new AbortController();
    const timeoutId = window.setTimeout(() => attemptController.abort(), perMirrorTimeoutMs);
    const onExternalAbort = () => attemptController.abort();
    externalSignal?.addEventListener('abort', onExternalAbort);

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        signal: attemptController.signal,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      });

      if (!res.ok) {
        // Retry next mirror on 429, 504, 5xx, etc.
        continue;
      }

      const json = (await res.json()) as OverpassResponse;
      if (!json || !Array.isArray(json.elements)) {
        continue;
      }

      // Pin this working mirror for future requests in this session
      preferredMirrorIndex = mirrorIdx;
      return { ok: true, elements: json.elements };
    } catch {
      if (externalSignal?.aborted) {
        return { ok: false, aborted: true };
      }
      // Network error or 8s timeout -> automatically fall through to next mirror
      continue;
    } finally {
      window.clearTimeout(timeoutId);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  }

  return { ok: false };
}

function classifyPoiTags(tags: Record<string, string | undefined>): {
  visualGroup: PoiVisualGroup;
  category: StopCategory;
  subLabel: string;
  durationMin: number;
  notes?: string;
} {
  const tourism = (tags.tourism ?? '').toLowerCase();
  const amenity = (tags.amenity ?? '').toLowerCase();
  const historic = (tags.historic ?? '').toLowerCase();
  const natural = (tags.natural ?? '').toLowerCase();

  if (['hotel', 'resort', 'guest_house', 'hostel'].includes(tourism)) {
    const labelMap: Record<string, string> = {
      hotel: 'Khách sạn',
      resort: 'Khu nghỉ dưỡng',
      guest_house: 'Nhà nghỉ / Homestay',
      hostel: 'Hostel / Lưu trú',
    };
    return {
      visualGroup: 'hotel',
      category: 'hotel',
      subLabel: labelMap[tourism] ?? 'Lưu trú',
      durationMin: 45,
      notes: 'Nhận phòng / gửi hành lý và nghỉ ngơi.',
    };
  }

  if (['restaurant', 'cafe', 'fast_food'].includes(amenity)) {
    const labelMap: Record<string, string> = {
      restaurant: 'Nhà hàng',
      cafe: 'Quán cà phê',
      fast_food: 'Đồ ăn nhanh',
    };
    return {
      visualGroup: 'food',
      category: 'food',
      subLabel: labelMap[amenity] ?? 'Ẩm thực',
      durationMin: 60,
      notes:
        amenity === 'cafe'
          ? 'Dừng chân thưởng thức cà phê và nghỉ ngơi.'
          : 'Dùng bữa và thưởng thức ẩm thực địa phương.',
    };
  }

  if (amenity === 'place_of_worship') {
    const religion = (tags.religion ?? '').toLowerCase();
    const subLabel =
      religion === 'buddhist'
        ? 'Chùa / Thiền viện'
        : religion === 'christian'
        ? 'Nhà thờ'
        : 'Chùa / Đền / Tâm linh';
    return {
      visualGroup: 'worship',
      category: 'attraction',
      subLabel,
      durationMin: 60,
      notes: 'Tham quan di tích tâm linh, kiến trúc văn hóa địa phương.',
    };
  }

  let subLabel = 'Điểm tham quan';
  let notes = 'Tham quan và chụp ảnh check-in.';
  if (tourism === 'museum') {
    subLabel = 'Bảo tàng';
    notes = 'Tham quan trưng bày hiện vật và tìm hiểu lịch sử địa phương.';
  } else if (tourism === 'viewpoint') {
    subLabel = 'Điểm ngắm cảnh';
    notes = 'Ngắm toàn cảnh và chụp ảnh check-in.';
  } else if (tourism === 'theme_park') {
    subLabel = 'Khu vui chơi';
    notes = 'Vui chơi giải trí và trải nghiệm các hoạt động tại khu du lịch.';
  } else if (natural === 'beach') {
    subLabel = 'Bãi biển';
    notes = 'Tham quan, tắm biển và chụp ảnh check-in.';
  } else if (natural === 'peak') {
    subLabel = 'Đỉnh núi / Đồi';
    notes = 'Chinh phục điểm cao và ngắm toàn cảnh thiên nhiên.';
  } else if (historic) {
    subLabel = 'Di tích lịch sử';
    notes = 'Tham quan di tích lịch sử và kiến trúc văn hóa.';
  }

  return {
    visualGroup: 'attraction',
    category: 'attraction',
    subLabel,
    durationMin: 90,
    notes,
  };
}

function buildAddressFromOsmTags(tags: Record<string, string | undefined>): string {
  const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ').trim();
  const ward = tags['addr:suburb'] || tags['addr:quarter'] || tags['addr:village'];
  const district = tags['addr:district'] || tags['addr:county'];
  const city = tags['addr:city'] || tags['addr:province'] || tags['addr:state'];

  const parts: string[] = [];
  for (const p of [street, ward, district, city]) {
    const clean = p?.trim();
    if (!clean) continue;
    if (clean.toLowerCase() === 'việt nam' || clean.toLowerCase() === 'vietnam') continue;
    if (!parts.some((existing) => existing.toLowerCase() === clean.toLowerCase())) {
      parts.push(clean);
    }
  }
  return parts.join(', ');
}

function parseOverpassElements(elements: OverpassElement[], maxCount = 50): MapPoiItem[] {
  const parsed: MapPoiItem[] = [];

  for (const el of elements) {
    const tags = el.tags;
    if (!tags) continue;

    const name = tags['name:vi']?.trim() || tags.name?.trim();
    if (!name) continue;

    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (
      typeof lat !== 'number' ||
      typeof lng !== 'number' ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng)
    ) {
      continue;
    }

    // Deduplicate same-name POIs within ~35m
    const duplicate = parsed.some(
      (item) =>
        item.name.toLowerCase() === name.toLowerCase() &&
        haversineKm(item.lat, item.lng, lat, lng) < 0.035
    );
    if (duplicate) continue;

    const meta = classifyPoiTags(tags);
    const address = buildAddressFromOsmTags(tags);
    const openingHours = tags.opening_hours?.trim();

    const tipParts: string[] = [];
    if (openingHours) tipParts.push(`Giờ mở cửa: ${openingHours}`);
    const phone = tags.phone?.trim() || tags['contact:phone']?.trim();
    if (phone) tipParts.push(`SĐT: ${phone}`);
    const website = tags.website?.trim() || tags['contact:website']?.trim();
    if (website) tipParts.push(`Web: ${website}`);

    parsed.push({
      id: `${el.type}-${el.id}`,
      name,
      visualGroup: meta.visualGroup,
      category: meta.category,
      subLabel: meta.subLabel,
      lat,
      lng,
      address,
      openingHours,
      tips: tipParts.length > 0 ? tipParts.join(' · ') : undefined,
      notes: meta.notes,
      durationMin: meta.durationMin,
      mapUrl: buildExactCoordsGoogleMapsUrl(lat, lng),
    });

    if (parsed.length >= maxCount) break;
  }

  return parsed;
}

/**
 * Fetches up to 50 named POIs in the current map viewport using lightweight Overpass QL,
 * multi-mirror failover (8s timeout each), and grid/bbox containment caching.
 */
export async function fetchViewportPois(
  bounds: MapBoundsBox,
  externalSignal?: AbortSignal,
  options?: { bypassCache?: boolean }
): Promise<{ ok: boolean; items: MapPoiItem[]; fromCache?: boolean; error?: string }> {
  const now = Date.now();
  for (let i = bboxCache.length - 1; i >= 0; i--) {
    if (now - bboxCache[i].timestamp > CACHE_TTL_MS) {
      bboxCache.splice(i, 1);
    }
  }

  if (!options?.bypassCache) {
    const hit = bboxCache.find((entry) => isBoundsContained(bounds, entry.bounds));
    if (hit) {
      const inside = hit.items.filter(
        (item) =>
          item.lat >= bounds.south &&
          item.lat <= bounds.north &&
          item.lng >= bounds.west &&
          item.lng <= bounds.east
      );
      return { ok: true, items: inside, fromCache: true };
    }
  }

  const { snapped, key } = snapBoundsToGrid(bounds);
  const b = `${snapped.south},${snapped.west},${snapped.north},${snapped.east}`;

  // Compact, fast query using nw (nodes + ways) with consolidated regex filters and limit 50
  const ql = `[out:json][timeout:10];(nw["name"]["tourism"~"^(attraction|viewpoint|museum|theme_park|hotel|resort|guest_house|hostel)$"](${b});nw["name"]["amenity"~"^(place_of_worship|restaurant|cafe|fast_food)$"](${b});nw["name"]["historic"](${b});nw["name"]["natural"~"^(peak|beach)$"](${b}););out center 50;`;

  const res = await queryOverpassWithMirrors(ql, 8000, externalSignal);
  if (res.aborted) {
    return { ok: false, items: [], error: 'aborted' };
  }
  if (!res.ok || !res.elements) {
    return {
      ok: false,
      items: [],
      error: 'Các máy chủ địa điểm đang bận.',
    };
  }

  const items = parseOverpassElements(res.elements, 50);

  // Replace or insert grid cache entry
  const existingIdx = bboxCache.findIndex((c) => c.gridKey === key);
  const entry: CachedBboxEntry = {
    gridKey: key,
    bounds: snapped,
    items,
    timestamp: Date.now(),
  };
  if (existingIdx >= 0) {
    bboxCache[existingIdx] = entry;
  } else {
    bboxCache.push(entry);
    if (bboxCache.length > MAX_POI_CACHE_ENTRIES) {
      bboxCache.shift();
    }
  }

  const inside = items.filter(
    (item) =>
      item.lat >= bounds.south &&
      item.lat <= bounds.north &&
      item.lng >= bounds.west &&
      item.lng <= bounds.east
  );
  return { ok: true, items: inside, fromCache: false };
}

/**
 * Companion for "Chấm bản đồ": searches for the nearest named POI within ~150m
 * using the same multi-mirror Overpass failover pool.
 */
export async function fetchNearestNamedPoi(
  lat: number,
  lng: number,
  radiusMeters = 150,
  externalSignal?: AbortSignal
): Promise<MapPoiItem | null> {
  const around = `around:${radiusMeters},${lat.toFixed(6)},${lng.toFixed(6)}`;
  const ql = `[out:json][timeout:8];(nw["name"]["tourism"](${around});nw["name"]["amenity"](${around});nw["name"]["historic"](${around});nw["name"]["natural"~"^(peak|beach|waterfall)$"](${around}););out center 12;`;

  const res = await queryOverpassWithMirrors(ql, 6000, externalSignal);
  if (!res.ok || !res.elements) return null;

  const items = parseOverpassElements(res.elements, 12);
  if (items.length === 0) return null;

  items.sort((a, b) => haversineKm(lat, lng, a.lat, a.lng) - haversineKm(lat, lng, b.lat, b.lng));
  return items[0];
}
