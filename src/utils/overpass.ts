import type { StopCategory } from '../types/tour';
import { buildExactCoordsGoogleMapsUrl, haversineKm } from './geo';

export type PoiVisualGroup = 'attraction' | 'worship' | 'food' | 'hotel';
export type PoiFilterMode = 'famous' | 'food' | 'hotel';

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
  prominenceScore: number;
  isLandmark: boolean;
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

export const POI_MIN_ZOOM_BY_FILTER: Record<PoiFilterMode, number> = {
  famous: 12,
  food: 14,
  hotel: 14,
};

const MAX_VISIBLE_POIS = 38;

// Remember the last healthy mirror during the session to prioritize it on subsequent calls
let preferredMirrorIndex = 0;

const MAX_POI_CACHE_ENTRIES = 60;
const CACHE_TTL_MS = 12 * 60 * 1000; // 12 minutes

interface CachedBboxEntry {
  filter: PoiFilterMode;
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

function snapBoundsToGrid(
  bounds: MapBoundsBox,
  filter: PoiFilterMode
): { snapped: MapBoundsBox; key: string } {
  const step = filter === 'famous' ? 0.01 : 0.005;
  const south = Number((Math.floor(bounds.south / step) * step).toFixed(5));
  const west = Number((Math.floor(bounds.west / step) * step).toFixed(5));
  const north = Number((Math.ceil(bounds.north / step) * step).toFixed(5));
  const east = Number((Math.ceil(bounds.east / step) * step).toFixed(5));
  return {
    snapped: { south, west, north, east },
    key: `${filter}:${south},${west},${north},${east}`,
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
        continue;
      }

      const json = (await res.json()) as OverpassResponse;
      if (!json || !Array.isArray(json.elements)) {
        continue;
      }

      preferredMirrorIndex = mirrorIdx;
      return { ok: true, elements: json.elements };
    } catch {
      if (externalSignal?.aborted) {
        return { ok: false, aborted: true };
      }
      continue;
    } finally {
      window.clearTimeout(timeoutId);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  }

  return { ok: false };
}

function classifyPoiTags(
  tags: Record<string, string | undefined>,
  filter?: PoiFilterMode
): {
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
  const leisure = (tags.leisure ?? '').toLowerCase();
  const shop = (tags.shop ?? '').toLowerCase();

  if (filter === 'hotel' || ['hotel', 'resort', 'guest_house', 'hostel', 'motel'].includes(tourism)) {
    const labelMap: Record<string, string> = {
      hotel: 'Khách sạn',
      resort: 'Khu nghỉ dưỡng',
      guest_house: 'Nhà nghỉ / Homestay',
      hostel: 'Hostel / Lưu trú',
      motel: 'Nhà nghỉ',
    };
    return {
      visualGroup: 'hotel',
      category: 'hotel',
      subLabel: labelMap[tourism] ?? 'Lưu trú',
      durationMin: 45,
      notes: 'Nhận phòng / gửi hành lý và nghỉ ngơi.',
    };
  }

  if (filter === 'food' || ['restaurant', 'cafe', 'fast_food', 'food_court'].includes(amenity)) {
    const labelMap: Record<string, string> = {
      restaurant: 'Nhà hàng',
      cafe: 'Quán cà phê',
      fast_food: 'Đồ ăn nhanh',
      food_court: 'Khu ẩm thực',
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
  if (amenity === 'marketplace') {
    subLabel = 'Chợ nổi tiếng';
    notes = 'Tham quan chợ địa phương, ẩm thực và mua sắm đặc sản.';
  } else if (shop === 'mall') {
    subLabel = 'Trung tâm thương mại';
    notes = 'Mua sắm, giải trí và ẩm thực tại trung tâm thương mại.';
  } else if (amenity === 'theatre' || amenity === 'arts_centre') {
    subLabel = 'Nhà hát / Văn hóa';
    notes = 'Tham quan kiến trúc nhà hát và thưởng thức nghệ thuật.';
  } else if (tourism === 'museum') {
    subLabel = 'Bảo tàng';
    notes = 'Tham quan trưng bày hiện vật và tìm hiểu lịch sử địa phương.';
  } else if (tourism === 'viewpoint') {
    subLabel = 'Điểm ngắm cảnh';
    notes = 'Ngắm toàn cảnh và chụp ảnh check-in.';
  } else if (tourism === 'theme_park' || tourism === 'zoo') {
    subLabel = tourism === 'zoo' ? 'Thảo cầm viên / Sở thú' : 'Khu vui chơi';
    notes = 'Vui chơi giải trí và trải nghiệm các hoạt động tại khu du lịch.';
  } else if (tourism === 'gallery' || tourism === 'artwork') {
    subLabel = 'Triển lãm / Nghệ thuật';
    notes = 'Tham quan không gian nghệ thuật và chụp ảnh check-in.';
  } else if (leisure === 'park') {
    subLabel = 'Công viên';
    notes = 'Dạo bộ thư giãn và tham quan không gian xanh trung tâm.';
  } else if (natural === 'beach') {
    subLabel = 'Bãi biển';
    notes = 'Tham quan, tắm biển và chụp ảnh check-in.';
  } else if (natural === 'waterfall') {
    subLabel = 'Thác nước';
    notes = 'Tham quan thác nước và trải nghiệm thiên nhiên.';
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

/**
 * Computes Prominence Score so famous landmarks always rise to the top of the viewport.
 */
function computeProminenceScore(
  el: OverpassElement,
  tags: Record<string, string | undefined>,
  filter: PoiFilterMode
): { score: number; isLandmark: boolean } {
  const tourism = (tags.tourism ?? '').toLowerCase();
  const amenity = (tags.amenity ?? '').toLowerCase();
  const natural = (tags.natural ?? '').toLowerCase();
  const shop = (tags.shop ?? '').toLowerCase();
  const hasWiki = Boolean(tags.wikipedia?.trim() || tags.wikidata?.trim());
  const isArea = el.type === 'way' || el.type === 'relation';

  let score = 0;

  if (filter === 'famous') {
    // +100 for wikipedia or wikidata (top signal for iconic Vietnamese landmarks)
    if (hasWiki) score += 100;

    // +40 for core attractions, museums, theme parks, viewpoints, historic/heritage, or famous markets
    if (
      ['attraction', 'museum', 'theme_park', 'viewpoint'].includes(tourism) ||
      Boolean(tags.historic) ||
      Boolean(tags.heritage) ||
      amenity === 'marketplace'
    ) {
      score += 40;
    } else if (
      ['theatre', 'arts_centre', 'place_of_worship'].includes(amenity) ||
      ['zoo', 'gallery'].includes(tourism) ||
      ['beach', 'waterfall', 'peak'].includes(natural) ||
      shop === 'mall' ||
      tags.leisure === 'park'
    ) {
      score += 20;
    }

    // +25 for way or relation (large buildings, palaces, markets, parks)
    if (isArea) score += 25;

    // +15 for rich metadata (website, name:en, opening_hours, stars)
    if (
      tags.website ||
      tags['contact:website'] ||
      tags['name:en'] ||
      tags.opening_hours ||
      tags.stars
    ) {
      score += 15;
    }

    const isLandmark = hasWiki || score >= 100;
    return { score, isLandmark };
  }

  // Food & Hotel scoring: prioritize well-known / starred / documented venues
  if (hasWiki) score += 100;
  if (tags.stars) {
    const numStars = Number.parseFloat(tags.stars);
    score += 35 + (Number.isFinite(numStars) ? Math.min(5, Math.max(0, numStars)) * 4 : 0);
  }
  if (isArea) score += 25;
  if (tags.website || tags['contact:website']) score += 20;
  if (tags.opening_hours) score += 15;
  if (filter === 'food' && tags.cuisine) score += 15;
  if (filter === 'hotel' && tourism === 'resort') score += 20;
  if (tags['name:en']) score += 10;
  if (tags['addr:street']) score += 5;

  const isLandmark = hasWiki || score >= 75;
  return { score, isLandmark };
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

function parseAndRankOverpassElements(
  elements: OverpassElement[],
  filter: PoiFilterMode,
  maxCount = MAX_VISIBLE_POIS
): MapPoiItem[] {
  const candidates: MapPoiItem[] = [];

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

    // In 'famous' mode, skip pure residential/administrative boundaries that happen to carry wikidata
    if (filter === 'famous') {
      const boundary = (tags.boundary ?? '').toLowerCase();
      const place = (tags.place ?? '').toLowerCase();
      const highway = (tags.highway ?? '').toLowerCase();
      if (
        boundary === 'administrative' ||
        ['city', 'town', 'village', 'suburb', 'quarter', 'neighbourhood', 'hamlet', 'district', 'province'].includes(
          place
        ) ||
        Boolean(highway)
      ) {
        continue;
      }
    }

    const meta = classifyPoiTags(tags, filter);
    const { score, isLandmark } = computeProminenceScore(el, tags, filter);
    const address = buildAddressFromOsmTags(tags);
    const openingHours = tags.opening_hours?.trim();

    const tipParts: string[] = [];
    if (openingHours) tipParts.push(`Giờ mở cửa: ${openingHours}`);
    if (tags.stars?.trim()) tipParts.push(`Hạng: ${tags.stars.trim()} sao`);
    if (tags.cuisine?.trim()) tipParts.push(`Ẩm thực: ${tags.cuisine.trim()}`);
    const phone = tags.phone?.trim() || tags['contact:phone']?.trim();
    if (phone) tipParts.push(`SĐT: ${phone}`);
    const website = tags.website?.trim() || tags['contact:website']?.trim();
    if (website) tipParts.push(`Web: ${website}`);

    candidates.push({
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
      prominenceScore: score,
      isLandmark,
    });
  }

  // Sort by Prominence Score DESC before deduplication so way/relation/wiki entries always win!
  candidates.sort((a, b) => b.prominenceScore - a.prominenceScore);

  const deduped: MapPoiItem[] = [];
  for (const item of candidates) {
    const isDup = deduped.some(
      (existing) =>
        existing.name.toLowerCase() === item.name.toLowerCase() &&
        haversineKm(existing.lat, existing.lng, item.lat, item.lng) < 0.06
    );
    if (isDup) continue;
    deduped.push(item);
    if (deduped.length >= maxCount) break;
  }

  return deduped;
}

function buildOverpassQueryForFilter(b: string, filter: PoiFilterMode): string {
  if (filter === 'famous') {
    return `[out:json][timeout:10];(nwr["name"]["wikipedia"](${b});nwr["name"]["wikidata"](${b});nwr["name"]["tourism"~"^(attraction|museum|viewpoint|theme_park|zoo|gallery|artwork)$"](${b});nwr["name"]["historic"](${b});nwr["name"]["amenity"~"^(marketplace|place_of_worship|theatre|arts_centre)$"](${b});nwr["name"]["leisure"="park"](${b});nwr["name"]["natural"~"^(peak|beach|waterfall)$"](${b});nwr["name"]["shop"="mall"](${b}););out center 180;`;
  }
  if (filter === 'food') {
    return `[out:json][timeout:10];(nwr["name"]["amenity"~"^(restaurant|cafe|fast_food|food_court)$"](${b}););out center 180;`;
  }
  return `[out:json][timeout:10];(nwr["name"]["tourism"~"^(hotel|resort|guest_house|hostel|motel)$"](${b}););out center 180;`;
}

/**
 * Fetches prominent named POIs for the selected filter ('famous' | 'food' | 'hotel')
 * using nwr + out center 180, multi-mirror failover, per-filter grid caching, and Prominence Scoring.
 */
export async function fetchViewportPois(
  bounds: MapBoundsBox,
  filter: PoiFilterMode,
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
    const hit = bboxCache.find(
      (entry) => entry.filter === filter && isBoundsContained(bounds, entry.bounds)
    );
    if (hit) {
      const inside = hit.items
        .filter(
          (item) =>
            item.lat >= bounds.south &&
            item.lat <= bounds.north &&
            item.lng >= bounds.west &&
            item.lng <= bounds.east
        )
        .slice(0, MAX_VISIBLE_POIS);
      return { ok: true, items: inside, fromCache: true };
    }
  }

  const { snapped, key } = snapBoundsToGrid(bounds, filter);
  const b = `${snapped.south},${snapped.west},${snapped.north},${snapped.east}`;
  const ql = buildOverpassQueryForFilter(b, filter);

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

  // Keep ranked top 80 in cache for the snapped grid cell, then slice top 38 inside current viewport
  const rankedGridItems = parseAndRankOverpassElements(res.elements, filter, 80);

  const existingIdx = bboxCache.findIndex((c) => c.gridKey === key);
  const entry: CachedBboxEntry = {
    filter,
    gridKey: key,
    bounds: snapped,
    items: rankedGridItems,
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

  const inside = rankedGridItems
    .filter(
      (item) =>
        item.lat >= bounds.south &&
        item.lat <= bounds.north &&
        item.lng >= bounds.west &&
        item.lng <= bounds.east
    )
    .slice(0, MAX_VISIBLE_POIS);

  return { ok: true, items: inside, fromCache: false };
}

/**
 * Companion for "Chấm bản đồ": searches for the nearest prominent named POI within ~150m
 * using the same multi-mirror Overpass failover pool.
 */
export async function fetchNearestNamedPoi(
  lat: number,
  lng: number,
  radiusMeters = 150,
  externalSignal?: AbortSignal
): Promise<MapPoiItem | null> {
  const around = `around:${radiusMeters},${lat.toFixed(6)},${lng.toFixed(6)}`;
  const ql = `[out:json][timeout:8];(nwr["name"]["tourism"](${around});nwr["name"]["amenity"](${around});nwr["name"]["historic"](${around});nwr["name"]["natural"~"^(peak|beach|waterfall)$"](${around}););out center 15;`;

  const res = await queryOverpassWithMirrors(ql, 6000, externalSignal);
  if (!res.ok || !res.elements) return null;

  const items = parseAndRankOverpassElements(res.elements, 'famous', 15);
  if (items.length === 0) return null;

  items.sort((a, b) => {
    const distDiff = haversineKm(lat, lng, a.lat, a.lng) - haversineKm(lat, lng, b.lat, b.lng);
    if (Math.abs(distDiff) > 0.04) return distDiff;
    return b.prominenceScore - a.prominenceScore;
  });
  return items[0];
}
