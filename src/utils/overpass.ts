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

const OVERPASS_ENDPOINT = 'https://overpass-api.de/api/interpreter';
const MAX_POI_CACHE_ENTRIES = 40;

interface CachedBboxEntry {
  bounds: MapBoundsBox;
  items: MapPoiItem[];
  timestamp: number;
}

const bboxCache: CachedBboxEntry[] = [];
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

function isBoundsContained(inner: MapBoundsBox, outer: MapBoundsBox): boolean {
  return (
    inner.south >= outer.south &&
    inner.west >= outer.west &&
    inner.north <= outer.north &&
    inner.east <= outer.east
  );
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

  // Attraction / Historic / Natural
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

function parseOverpassElements(elements: OverpassElement[]): MapPoiItem[] {
  const parsed: MapPoiItem[] = [];

  for (const el of elements) {
    const tags = el.tags;
    if (!tags) continue;

    const name = tags['name:vi']?.trim() || tags.name?.trim();
    if (!name) continue;

    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      continue;
    }

    // Deduplicate same-name POIs within ~35m (e.g. node + building way)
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
  }

  return parsed.slice(0, 60);
}

/**
 * Fetches up to 60 named POIs in the current map viewport via Overpass API,
 * using bounding-box containment caching to avoid repeated network calls.
 */
export async function fetchViewportPois(
  bounds: MapBoundsBox,
  externalSignal?: AbortSignal
): Promise<{ ok: boolean; items: MapPoiItem[]; fromCache?: boolean; error?: string }> {
  const now = Date.now();
  // Prune expired cache entries
  for (let i = bboxCache.length - 1; i >= 0; i--) {
    if (now - bboxCache[i].timestamp > CACHE_TTL_MS) {
      bboxCache.splice(i, 1);
    }
  }

  // Check if any cached region already contains the current viewport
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

  // Pad requested bbox slightly (~8%) so small pans immediately hit cache
  const latPad = (bounds.north - bounds.south) * 0.08;
  const lngPad = (bounds.east - bounds.west) * 0.08;
  const queryBounds: MapBoundsBox = {
    south: Number((bounds.south - latPad).toFixed(5)),
    west: Number((bounds.west - lngPad).toFixed(5)),
    north: Number((bounds.north + latPad).toFixed(5)),
    east: Number((bounds.east + lngPad).toFixed(5)),
  };

  const bboxStr = `${queryBounds.south},${queryBounds.west},${queryBounds.north},${queryBounds.east}`;
  const ql = `[out:json][timeout:12];
(
  nwr["name"]["tourism"~"^(attraction|viewpoint|museum|theme_park|hotel|resort|guest_house|hostel)$"](${bboxStr});
  nwr["name"]["historic"](${bboxStr});
  nwr["name"]["natural"~"^(peak|beach)$"](${bboxStr});
  nwr["name"]["amenity"~"^(place_of_worship|restaurant|cafe|fast_food)$"](${bboxStr});
);
out center 60;`;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 12000);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort);

  try {
    const res = await fetch(OVERPASS_ENDPOINT, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body: `data=${encodeURIComponent(ql)}`,
    });

    if (res.status === 429) {
      return {
        ok: false,
        items: [],
        error: 'Overpass đang giới hạn tần suất (429) — thử phóng to hoặc đợi vài giây.',
      };
    }
    if (!res.ok) {
      return { ok: false, items: [], error: `Overpass trả về HTTP ${res.status}` };
    }

    const json = (await res.json()) as OverpassResponse;
    const items = parseOverpassElements(json.elements ?? []);

    bboxCache.push({ bounds: queryBounds, items, timestamp: Date.now() });
    if (bboxCache.length > MAX_POI_CACHE_ENTRIES) {
      bboxCache.shift();
    }

    return { ok: true, items, fromCache: false };
  } catch (err) {
    if (externalSignal?.aborted) {
      return { ok: false, items: [], error: 'aborted' };
    }
    return {
      ok: false,
      items: [],
      error: 'Không thể tải lớp địa điểm Overpass (ngoại tuyến hoặc quá tải).',
    };
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

/**
 * Fallback helper for "Chấm bản đồ": searches for the nearest named POI within ~150m
 * of a clicked coordinate so empty spots near a landmark still resolve a clean POI name.
 */
export async function fetchNearestNamedPoi(
  lat: number,
  lng: number,
  radiusMeters = 150,
  externalSignal?: AbortSignal
): Promise<MapPoiItem | null> {
  const ql = `[out:json][timeout:6];
(
  nwr["name"]["tourism"](around:${radiusMeters},${lat.toFixed(6)},${lng.toFixed(6)});
  nwr["name"]["amenity"](around:${radiusMeters},${lat.toFixed(6)},${lng.toFixed(6)});
  nwr["name"]["historic"](around:${radiusMeters},${lat.toFixed(6)},${lng.toFixed(6)});
  nwr["name"]["leisure"](around:${radiusMeters},${lat.toFixed(6)},${lng.toFixed(6)});
  nwr["name"]["natural"~"^(peak|beach|waterfall)$"](around:${radiusMeters},${lat.toFixed(6)},${lng.toFixed(6)});
);
out center 12;`;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 6000);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort);

  try {
    const res = await fetch(OVERPASS_ENDPOINT, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body: `data=${encodeURIComponent(ql)}`,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as OverpassResponse;
    const items = parseOverpassElements(json.elements ?? []);
    if (items.length === 0) return null;

    items.sort(
      (a, b) => haversineKm(lat, lng, a.lat, a.lng) - haversineKm(lat, lng, b.lat, b.lng)
    );
    return items[0];
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}
