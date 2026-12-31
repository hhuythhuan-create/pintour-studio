import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Globe,
  Loader2,
  MapPin,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { PlacePreset, StopCategory } from '../../types/tour';
import { PLACE_PRESETS } from '../../data/placePresets';
import { buildGoogleMapsUrl, searchNominatimVN, type NominatimSearchResult } from '../../utils/geo';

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
  source: 'preset' | 'nominatim' | 'poi';
}

interface PlaceSearchBarProps {
  tourDestination: string;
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

function nominatimToPayload(item: NominatimSearchResult): PlaceSelectionPayload {
  return {
    name: item.name,
    address: item.displayName,
    lat: item.lat,
    lng: item.lng,
    category: 'attraction',
    durationMin: 60,
    estimatedCostPerPax: 0,
    mapUrl: buildGoogleMapsUrl(item.lat, item.lng, item.name),
    source: 'nominatim',
  };
}

export const PlaceSearchBar: React.FC<PlaceSearchBarProps> = ({
  tourDestination,
  disabledAdd = false,
  onPreviewPlace,
  onAddPlace,
}) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [nominatimResults, setNominatimResults] = useState<NominatimSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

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

  // Instant offline preset filtering
  const filteredPresets = useMemo(() => {
    const q = query.trim().toLowerCase();
    const destLower = tourDestination.toLowerCase();
    const matched = PLACE_PRESETS.filter((p) => {
      if (!q) return destLower.includes(p.region.toLowerCase()) || true;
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
      .slice(0, 5);
  }, [query, tourDestination]);

  // Debounced (500ms) OpenStreetMap Nominatim VN search
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setNominatimResults([]);
      setNetworkError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setNetworkError(null);

    const timer = window.setTimeout(async () => {
      const res = await searchNominatimVN(trimmed, controller.signal);
      if (controller.signal.aborted) return;
      setLoading(false);
      if (res.ok) {
        setNominatimResults(res.results);
        setNetworkError(null);
      } else {
        setNominatimResults([]);
        setNetworkError(res.error ?? 'Không thể kết nối Nominatim.');
      }
    }, 500);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleSelectPreview = (payload: PlaceSelectionPayload) => {
    onPreviewPlace(payload);
    setOpen(false);
  };

  const handleSelectAdd = (e: React.MouseEvent, payload: PlaceSelectionPayload) => {
    e.stopPropagation();
    onAddPlace(payload);
    setOpen(false);
  };

  return (
    <div ref={wrapperRef} className="pointer-events-auto relative w-64 sm:w-80">
      <div className="flex items-center rounded-xl border border-slate-200/95 bg-white/95 px-2.5 py-1.5 shadow-md backdrop-blur focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-900/95">
        <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Tìm địa điểm gợi ý hoặc Nominatim VN..."
          aria-label="Tìm kiếm địa điểm trên bản đồ"
          className="ml-2 w-full bg-transparent text-xs text-slate-800 placeholder:text-slate-400 outline-none dark:text-slate-100"
        />
        {loading && <Loader2 className="ml-1.5 h-3.5 w-3.5 shrink-0 animate-spin text-teal-600" />}
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setNominatimResults([]);
              setNetworkError(null);
            }}
            aria-label="Xóa từ khóa tìm kiếm"
            className="ml-1 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div
          data-testid="place-search-dropdown"
          className="custom-scrollbar absolute top-full left-0 z-[1100] mt-1.5 max-h-80 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        >
          {/* Section 1: Offline Place Presets */}
          <div>
            <div className="flex items-center gap-1 px-2 py-1 text-[10px] font-bold tracking-wide text-slate-400 uppercase">
              <Sparkles className="h-3 w-3 text-teal-500" />
              <span>Địa điểm gợi ý (Offline)</span>
            </div>
            {filteredPresets.length === 0 ? (
              <div className="px-2.5 py-1.5 text-[11px] text-slate-400">
                Không có điểm gợi ý offline khớp &ldquo;{query}&rdquo;.
              </div>
            ) : (
              <div className="space-y-0.5">
                {filteredPresets.map((preset) => {
                  const payload = presetToPayload(preset);
                  return (
                    <div
                      key={preset.id}
                      role="button"
                      tabIndex={0}
                      data-search-result="preset"
                      onClick={() => handleSelectPreview(payload)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSelectPreview(payload);
                      }}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-teal-50/70 dark:hover:bg-slate-800"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                            {preset.name}
                          </span>
                          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                            {preset.region}
                          </span>
                        </div>
                        <div className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                          {preset.address}
                        </div>
                      </div>
                      {!disabledAdd && (
                        <button
                          type="button"
                          onClick={(e) => handleSelectAdd(e, payload)}
                          title="Thêm điểm này vào lịch trình"
                          className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-teal-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-teal-700"
                        >
                          <Plus className="h-3 w-3" />
                          Thêm
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 2: OpenStreetMap Nominatim (VN) */}
          {query.trim().length >= 2 && (
            <div className="mt-1.5 border-t border-slate-100 pt-1.5 dark:border-slate-800">
              <div className="flex items-center justify-between px-2 py-1 text-[10px] font-bold tracking-wide text-slate-400 uppercase">
                <span className="inline-flex items-center gap-1">
                  <Globe className="h-3 w-3 text-sky-500" />
                  OpenStreetMap Nominatim (VN)
                </span>
                {loading && <span className="text-[10px] font-normal lowercase">đang tìm...</span>}
              </div>

              {networkError && (
                <div
                  data-testid="nominatim-error-notice"
                  className="mx-1.5 my-1 flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                  <span>{networkError}</span>
                </div>
              )}

              {!loading && !networkError && nominatimResults.length === 0 && (
                <div className="px-2.5 py-1.5 text-[11px] text-slate-400">
                  Không tìm thấy địa chỉ Việt Nam phù hợp trên Nominatim.
                </div>
              )}

              <div className="space-y-0.5">
                {nominatimResults.map((item) => {
                  const payload = nominatimToPayload(item);
                  return (
                    <div
                      key={item.placeId}
                      role="button"
                      tabIndex={0}
                      data-search-result="nominatim"
                      onClick={() => handleSelectPreview(payload)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSelectPreview(payload);
                      }}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-sky-50/70 dark:hover:bg-slate-800"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <MapPin className="h-3 w-3 shrink-0 text-sky-500" />
                          <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                            {item.name}
                          </span>
                        </div>
                        <div className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                          {item.displayName}
                        </div>
                      </div>
                      {!disabledAdd && (
                        <button
                          type="button"
                          onClick={(e) => handleSelectAdd(e, payload)}
                          title="Thêm điểm này vào lịch trình"
                          className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-sky-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-sky-700"
                        >
                          <Plus className="h-3 w-3" />
                          Thêm
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
