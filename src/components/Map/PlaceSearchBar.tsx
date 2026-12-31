import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  Compass,
  Loader2,
  MapPin,
  Plus,
  Search,
  WifiOff,
  X,
} from 'lucide-react';
import type { PlacePreset, StopCategory } from '../../types/tour';
import { PLACE_PRESETS } from '../../data/placePresets';
import { CATEGORY_META } from '../../utils/constants';
import {
  buildExactCoordsGoogleMapsUrl,
  buildGoogleMapsUrl,
  fetchNearbyWikipediaVN,
  haversineKm,
  searchPlacesOnlineVN,
  type OnlinePlaceSuggestion,
} from '../../utils/geo';
import { fetchViewportPois } from '../../utils/overpass';
import { dropdownVariants } from '../../utils/motion';
import { MorphActionButton } from '../MotionPrimitives';

export interface PlaceSelectionPayload {
  name: string;
  address: string;
  lat: number;
  lng: number;
  category: StopCategory;
  durationMin: number;
  estimatedCostPerPax: number;
  tips?: string;
  notes?: string;
  mapUrl: string;
  source: 'arcgis' | 'wikipedia' | 'nominatim' | 'poi' | 'preset';
}

interface PlaceSearchBarProps {
  tourDestination: string;
  mapCenter: { lat: number; lng: number };
  disabledAdd?: boolean;
  onPreviewPlace: (place: PlaceSelectionPayload) => void;
  onAddPlace: (place: PlaceSelectionPayload) => void;
}

function presetToPayload(p: PlacePreset): PlaceSelectionPayload {
  return {
    name: p.name,
    address: p.address,
    lat: p.lat,
    lng: p.lng,
    category: p.category,
    durationMin: p.defaultDurationMin,
    estimatedCostPerPax: p.defaultCostPerPax,
    tips: p.tips,
    mapUrl: buildGoogleMapsUrl(p.lat, p.lng, p.name),
    source: 'preset',
  };
}

function onlineToPayload(item: OnlinePlaceSuggestion): PlaceSelectionPayload {
  return {
    name: item.name,
    address: item.address,
    lat: item.lat,
    lng: item.lng,
    category: item.category,
    durationMin: item.durationMin,
    estimatedCostPerPax: 0,
    notes: item.description ? `${item.description}.` : undefined,
    mapUrl: buildExactCoordsGoogleMapsUrl(item.lat, item.lng),
    source: item.source,
  };
}

function formatDistanceLabel(km: number): string {
  if (km < 0.1) return '< 100 m';
  if (km < 1) return `~${Math.round(km * 1000)} m`;
  return `~${km.toFixed(1)} km`;
}

export const PlaceSearchBar: React.FC<PlaceSearchBarProps> = ({
  tourDestination,
  mapCenter,
  disabledAdd = false,
  onPreviewPlace,
  onAddPlace,
}) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  // Online nearby famous places (Wikipedia Geosearch + Overpass fallback when < 3)
  const [nearbyItems, setNearbyItems] = useState<OnlinePlaceSuggestion[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);

  // Online live search results (Photon + Nominatim VN combined)
  const [searchItems, setSearchItems] = useState<OnlinePlaceSuggestion[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  const wrapperRef = useRef<HTMLDivElement>(null);

  // Listen to browser online/offline transitions
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Close dropdown on click outside or Escape
  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Offline fallback presets (ONLY shown when browser is offline or online requests fail)
  const offlineFallbackPresets = useMemo(() => {
    const q = query.trim().toLowerCase();
    const destLower = tourDestination.toLowerCase();
    const matched = PLACE_PRESETS.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.region.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q)
      );
    });
    return [...matched]
      .sort((a, b) => {
        const aMatch = destLower.includes(a.region.toLowerCase()) ? 0 : 1;
        const bMatch = destLower.includes(b.region.toLowerCase()) ? 0 : 1;
        return aMatch - bMatch;
      })
      .slice(0, 6);
  }, [query, tourDestination]);

  // 1. Fetch Online Nearby Famous Places when dropdown opens with empty query
  const centerGridKey = `${mapCenter.lat.toFixed(2)},${mapCenter.lng.toFixed(2)}`;
  useEffect(() => {
    if (!open || query.trim().length > 0) return;
    if (isOffline) {
      setNearbyLoading(false);
      setNearbyError(null);
      return;
    }

    const controller = new AbortController();
    setNearbyLoading(true);
    setNearbyError(null);

    (async () => {
      const wikiRes = await fetchNearbyWikipediaVN(
        mapCenter.lat,
        mapCenter.lng,
        controller.signal
      );
      if (controller.signal.aborted) return;

      let combined = wikiRes.ok ? [...wikiRes.items] : [];

      // If suburban/provincial area has < 3 Wikipedia results within 10km, supplement via Overpass mirrors
      if (combined.length < 3) {
        const delta = 0.08; // ~9km box around current map center
        const poiRes = await fetchViewportPois(
          {
            south: mapCenter.lat - delta,
            west: mapCenter.lng - delta,
            north: mapCenter.lat + delta,
            east: mapCenter.lng + delta,
          },
          controller.signal
        );
        if (controller.signal.aborted) return;

        if (poiRes.ok && poiRes.items.length > 0) {
          for (const poi of poiRes.items) {
            const exists = combined.some(
              (c) =>
                c.name.toLowerCase() === poi.name.toLowerCase() ||
                haversineKm(c.lat, c.lng, poi.lat, poi.lng) < 0.1
            );
            if (exists) continue;
            combined.push({
              id: `near-poi-${poi.id}`,
              name: poi.name,
              address: poi.address,
              description: poi.subLabel,
              lat: poi.lat,
              lng: poi.lng,
              distanceKm:
                Math.round(haversineKm(mapCenter.lat, mapCenter.lng, poi.lat, poi.lng) * 10) / 10,
              category: poi.category,
              durationMin: poi.durationMin,
              source: 'nominatim',
            });
            if (combined.length >= 10) break;
          }
          combined.sort((a, b) => a.distanceKm - b.distanceKm);
        }
      }

      setNearbyLoading(false);
      if (!wikiRes.ok && combined.length === 0) {
        setNearbyItems([]);
        setNearbyError(wikiRes.error ?? 'Không thể tải gợi ý trực tuyến quanh khu vực này.');
      } else {
        setNearbyItems(combined.slice(0, 10));
        setNearbyError(null);
      }
    })();

    return () => {
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, query, centerGridKey, isOffline]);

  // 2. Debounced (400ms) Live Online Search (Photon + Nominatim VN combined) when typing >= 2 chars
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSearchItems([]);
      setSearchError(null);
      setSearchLoading(false);
      return;
    }

    if (isOffline) {
      setSearchItems([]);
      setSearchLoading(false);
      setSearchError('Thiết bị đang ngoại tuyến — hiển thị gợi ý dự phòng.');
      return;
    }

    const controller = new AbortController();
    setSearchLoading(true);
    setSearchError(null);

    const timer = window.setTimeout(async () => {
      const res = await searchPlacesOnlineVN(trimmed, mapCenter, controller.signal);
      if (controller.signal.aborted) return;
      setSearchLoading(false);
      if (res.ok) {
        setSearchItems(res.items);
        setSearchError(null);
      } else if (res.error !== 'aborted') {
        setSearchItems([]);
        setSearchError(res.error ?? 'Không thể kết nối tìm kiếm trực tuyến.');
      }
    }, 400);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, centerGridKey, isOffline]);

  const [addedItemId, setAddedItemId] = useState<string | null>(null);
  const addedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current !== null) window.clearTimeout(addedTimerRef.current);
    };
  }, []);

  const handleSelectPreview = (payload: PlaceSelectionPayload) => {
    onPreviewPlace(payload);
    setOpen(false);
  };

  const handleSelectAdd = (e: React.MouseEvent, payload: PlaceSelectionPayload, itemId: string) => {
    e.stopPropagation();
    setAddedItemId(itemId);
    if (addedTimerRef.current !== null) window.clearTimeout(addedTimerRef.current);
    addedTimerRef.current = window.setTimeout(() => {
      setAddedItemId(null);
    }, 1500);
    onAddPlace(payload);
    setOpen(false);
  };

  const isTyping = query.trim().length > 0;
  const isBusy = isTyping ? searchLoading : nearbyLoading;
  const showOfflineFallback =
    isOffline || (!isTyping && Boolean(nearbyError)) || (isTyping && Boolean(searchError));

  return (
    <div ref={wrapperRef} className="pointer-events-auto relative w-72 sm:w-88">
      <div className="flex items-center rounded-full border border-[#CFE4F5] bg-white/92 px-3.5 py-2 text-[#0F2942] shadow-md backdrop-blur-md transition-colors focus-within:border-[#0284C7] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#11253E]/92 dark:text-[#EDF5FF] dark:focus-within:border-[#38BDF8] dark:focus-within:bg-[#11253E]">
        <Search className="h-3.5 w-3.5 shrink-0 text-[#0284C7] dark:text-[#38BDF8]" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Tìm địa điểm, quán ăn, khách sạn ở Việt Nam..."
          aria-label="Tìm kiếm địa điểm trên bản đồ"
          className="ml-2 w-full bg-transparent text-xs font-medium text-[#0F2942] placeholder:text-[#4A657D]/70 outline-none dark:text-[#EDF5FF] dark:placeholder:text-[#94B2CC]/80"
        />
        {isBusy && <Loader2 className="ml-1.5 h-3.5 w-3.5 shrink-0 animate-spin text-[#0284C7] dark:text-[#38BDF8]" />}
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSearchItems([]);
              setSearchError(null);
            }}
            aria-label="Xóa từ khóa tìm kiếm"
            className="ml-1 rounded-full p-0.5 text-[#4A657D] transition-colors hover:bg-[#E0F2FE] hover:text-[#0F2942] dark:text-[#94B2CC] dark:hover:bg-[#16304F] dark:hover:text-[#EDF5FF]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            key="place-search-dropdown"
            variants={dropdownVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            data-testid="place-search-dropdown"
            className="custom-scrollbar absolute top-full left-0 z-[1100] mt-2 max-h-84 w-full origin-top overflow-y-auto rounded-2xl border border-[#DCEBF7] bg-white/97 p-1.5 text-[#0F2942] shadow-2xl backdrop-blur-md will-change-transform dark:border-[#1E3A5F] dark:bg-[#11253E]/97 dark:text-[#EDF5FF]"
          >
          {/* MODE A: Empty query -> Online Nearby Famous Suggestions (Wikipedia Geosearch) */}
          {!isTyping && !isOffline && (
            <div>
              <div className="flex items-center justify-between px-2.5 py-1.5 text-[10px] font-bold tracking-wide text-[#4A657D] uppercase dark:text-[#94B2CC]">
                <span className="inline-flex items-center gap-1">
                  <Compass className="h-3 w-3 text-[#0284C7] dark:text-[#38BDF8]" />
                  Gợi ý nổi tiếng quanh đây (Online)
                </span>
                {nearbyLoading && (
                  <span className="text-[10px] font-normal lowercase text-[#0284C7] dark:text-[#38BDF8]">
                    đang tải...
                  </span>
                )}
              </div>

              {nearbyLoading && nearbyItems.length === 0 && (
                <div className="flex items-center gap-2 px-2.5 py-3 text-xs text-[#4A657D] dark:text-[#94B2CC]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0284C7] dark:text-[#38BDF8]" />
                  <span>Đang tìm địa danh nổi tiếng quanh khu vực đang xem...</span>
                </div>
              )}

              {!nearbyLoading && nearbyError && (
                <div className="mx-1.5 my-1 flex items-start gap-1.5 rounded-xl border border-[#F59E0B]/50 bg-[#FEF3C7] px-2.5 py-1.5 text-[11px] text-[#92400E] dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706] dark:text-amber-300" />
                  <span>{nearbyError}</span>
                </div>
              )}

              {!nearbyLoading && !nearbyError && nearbyItems.length === 0 && (
                <div className="px-2.5 py-2.5 text-xs text-[#4A657D] dark:text-[#94B2CC]">
                  Chưa có địa danh nổi tiếng gần tâm bản đồ. Hãy gõ tên địa điểm muốn tìm.
                </div>
              )}

              <div className="space-y-0.5">
                {nearbyItems.map((item) => {
                  const payload = onlineToPayload(item);
                  const distText = formatDistanceLabel(item.distanceKm);
                  return (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      data-search-result="nearby-online"
                      onClick={() => handleSelectPreview(payload)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSelectPreview(payload);
                      }}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-[#E0F2FE]/70 dark:hover:bg-[#16304F]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="h-3 w-3 shrink-0 text-[#0284C7] dark:text-[#38BDF8]" />
                          <span className="truncate text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                            {item.name}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate pl-4 text-[10.5px] text-[#4A657D] dark:text-[#94B2CC]">
                          {item.description ? `${item.description} · ` : ''}
                          <span className="font-bold text-[#0369A1] dark:text-[#38BDF8]">{distText}</span>
                        </div>
                      </div>
                      {!disabledAdd && (
                        <MorphActionButton
                          status={addedItemId === item.id ? 'done' : 'idle'}
                          onClick={(e) => handleSelectAdd(e, payload, item.id)}
                          title="Thêm điểm này vào lịch trình"
                          idleIcon={<Plus className="h-3 w-3" />}
                          doneIcon={<Check className="h-3 w-3" />}
                          idleLabel="Thêm"
                          doneLabel="Đã thêm"
                          className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#0284C7] px-2.5 py-1 text-[10px] font-bold text-white shadow-xs hover:bg-[#0369A1]"
                          doneClassName="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#0369A1] px-2.5 py-1 text-[10px] font-bold text-white shadow-xs"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* MODE B: Typing -> Live Online Search */}
          {isTyping && !isOffline && (
            <div>
              {query.trim().length < 2 ? (
                <div className="px-2.5 py-2 text-[11px] text-[#4A657D] dark:text-[#94B2CC]">
                  Nhập ít nhất 2 ký tự để tìm kiếm trực tuyến...
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between px-2.5 py-1.5 text-[10px] font-bold tracking-wide text-[#4A657D] uppercase dark:text-[#94B2CC]">
                    <span>Kết quả tìm kiếm tại Việt Nam</span>
                    {searchLoading && (
                      <span className="text-[10px] font-normal lowercase text-[#0284C7] dark:text-[#38BDF8]">
                        đang tìm...
                      </span>
                    )}
                  </div>

                  {searchError && (
                    <div
                      data-testid="search-error-notice"
                      className="mx-1.5 my-1 flex items-start gap-1.5 rounded-xl border border-[#F59E0B]/50 bg-[#FEF3C7] px-2.5 py-1.5 text-[11px] text-[#92400E] dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
                    >
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706] dark:text-amber-300" />
                      <span>{searchError}</span>
                    </div>
                  )}

                  {!searchLoading && !searchError && searchItems.length === 0 && (
                    <div className="px-2.5 py-2.5 text-xs text-[#4A657D] dark:text-[#94B2CC]">
                      Không tìm thấy địa điểm khớp &ldquo;{query.trim()}&rdquo;. Thử nhập tên ngắn
                      hơn hoặc kèm tỉnh/thành phố.
                    </div>
                  )}

                  <div className="space-y-0.5">
                    {searchItems.map((item) => {
                      const payload = onlineToPayload(item);
                      const catMeta = CATEGORY_META[item.category];
                      const distText = formatDistanceLabel(item.distanceKm);

                      return (
                        <div
                          key={item.id}
                          role="button"
                          tabIndex={0}
                          data-search-result="online-search"
                          onClick={() => handleSelectPreview(payload)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSelectPreview(payload);
                          }}
                          className="flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-[#E0F2FE]/70 dark:hover:bg-[#16304F]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: catMeta.pinColor }}
                              />
                              <span className="truncate text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                                {item.name}
                              </span>
                            </div>
                            <div className="mt-0.5 truncate pl-4 text-[10.5px] text-[#4A657D] dark:text-[#94B2CC]">
                              {item.address
                                ? `${item.address} · `
                                : item.description
                                ? `${item.description} · `
                                : ''}
                              <span className="font-bold text-[#0369A1] dark:text-[#38BDF8]">{distText}</span>
                            </div>
                          </div>
                          {!disabledAdd && (
                            <MorphActionButton
                              status={addedItemId === item.id ? 'done' : 'idle'}
                              onClick={(e) => handleSelectAdd(e, payload, item.id)}
                              title="Thêm điểm này vào lịch trình"
                              idleIcon={<Plus className="h-3 w-3" />}
                              doneIcon={<Check className="h-3 w-3" />}
                              idleLabel="Thêm"
                              doneLabel="Đã thêm"
                              className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#0284C7] px-2.5 py-1 text-[10px] font-bold text-white shadow-xs hover:bg-[#0369A1]"
                              doneClassName="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#0369A1] px-2.5 py-1 text-[10px] font-bold text-white shadow-xs"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* LAST-RESORT FALLBACK: Only shown when navigator.onLine === false or online APIs fail */}
          {showOfflineFallback && (
            <div className="mt-1 border-t border-[#DCEBF7] pt-1.5 dark:border-[#1E3A5F]">
              <div className="flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold tracking-wide text-[#4A657D] uppercase dark:text-[#94B2CC]">
                <WifiOff className="h-3 w-3 text-[#D97706] dark:text-amber-300" />
                <span>Gợi ý dự phòng (Ngoại tuyến)</span>
              </div>
              {offlineFallbackPresets.length === 0 ? (
                <div className="px-2.5 py-1.5 text-[11px] text-[#4A657D] dark:text-[#94B2CC]">
                  Không có điểm dự phòng khớp từ khóa.
                </div>
              ) : (
                <div className="space-y-0.5">
                  {offlineFallbackPresets.map((preset) => {
                    const payload = presetToPayload(preset);
                    return (
                      <div
                        key={preset.id}
                        role="button"
                        tabIndex={0}
                        data-search-result="preset-fallback"
                        onClick={() => handleSelectPreview(payload)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSelectPreview(payload);
                        }}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-[#E0F2FE]/70 dark:hover:bg-[#16304F]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                              {preset.name}
                            </span>
                            <span className="shrink-0 rounded-full bg-[#E0F2FE] px-2 py-0.5 text-[9px] font-bold text-[#0369A1] dark:bg-[#0284C7]/20 dark:text-[#38BDF8]">
                              {preset.region}
                            </span>
                          </div>
                          <div className="truncate text-[10px] text-[#4A657D] dark:text-[#94B2CC]">
                            {preset.address}
                          </div>
                        </div>
                        {!disabledAdd && (
                          <MorphActionButton
                            status={addedItemId === preset.id ? 'done' : 'idle'}
                            onClick={(e) => handleSelectAdd(e, payload, preset.id)}
                            title="Thêm điểm này vào lịch trình"
                            idleIcon={<Plus className="h-3 w-3" />}
                            doneIcon={<Check className="h-3 w-3" />}
                            idleLabel="Thêm"
                            doneLabel="Đã thêm"
                            className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#0284C7] px-2.5 py-1 text-[10px] font-bold text-white shadow-xs hover:bg-[#0369A1]"
                            doneClassName="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#0369A1] px-2.5 py-1 text-[10px] font-bold text-white shadow-xs"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
