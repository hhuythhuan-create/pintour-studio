import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import {
  AlertTriangle,
  BedDouble,
  Clock,
  Crosshair,
  ExternalLink,
  Loader2,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Navigation,
  Pencil,
  Plus,
  RefreshCw,
  Route,
  Satellite,
  Sparkles,
  Star,
  Utensils,
  X,
} from 'lucide-react';
import type { DayPlan, Stop, StopCategory, Tour } from '../types/tour';
import { useTourStore } from '../store/useTourStore';
import { CATEGORY_META } from '../utils/constants';
import {
  estimateLegTravel,
  fetchOsrmRoute,
  formatDuration,
  formatVnd,
  getEndTime,
  haversineKm,
  type OsrmRouteResult,
} from '../utils/geo';
import {
  fetchViewportPois,
  POI_MIN_ZOOM_BY_FILTER,
  type MapPoiItem,
  type PoiFilterMode,
  type PoiVisualGroup,
} from '../utils/overpass';
import { PlaceSearchBar, type PlaceSelectionPayload } from './Map/PlaceSearchBar';

type TileLayerId = 'roadmap' | 'hybrid';
type RouteMode = 'haversine' | 'osrm';

interface TileLayerConfig {
  name: string;
  url: string;
  subdomains: string[];
  attribution: string;
  maxZoom: number;
}

const TILE_LAYERS: Record<TileLayerId, TileLayerConfig> = {
  roadmap: {
    name: 'Đường phố',
    url: 'https://mt{s}.google.com/vt/lyrs=m&hl=vi&gl=VN&x={x}&y={y}&z={z}',
    subdomains: ['0', '1', '2', '3'],
    attribution: '&copy; Google Maps',
    maxZoom: 20,
  },
  hybrid: {
    name: 'Vệ tinh',
    url: 'https://mt{s}.google.com/vt/lyrs=y&hl=vi&gl=VN&x={x}&y={y}&z={z}',
    subdomains: ['0', '1', '2', '3'],
    attribution: '&copy; Google Maps',
    maxZoom: 20,
  },
};

const VIETNAM_ARCHIPELAGO_LABELS: {
  id: string;
  title: string;
  subtitle: string;
  position: [number, number];
}[] = [
  {
    id: 'vn-hoang-sa',
    title: 'Quần đảo Hoàng Sa',
    subtitle: '(Việt Nam)',
    position: [16.5, 112.0],
  },
  {
    id: 'vn-truong-sa',
    title: 'Quần đảo Trường Sa',
    subtitle: '(Việt Nam)',
    position: [10.0, 114.5],
  },
];

function createArchipelagoLabelIcon(title: string, subtitle: string, isSatellite: boolean): L.DivIcon {
  return L.divIcon({
    className: 'vn-island-label-wrapper',
    html: `<div class="vn-island-label ${isSatellite ? 'is-satellite' : ''}">
      <span class="vn-island-title">${title}</span>
      <span class="vn-island-sub">${subtitle}</span>
    </div>`,
    iconSize: [160, 36],
    iconAnchor: [80, 18],
  });
}

const VietnamArchipelagoOverlay: React.FC<{ isSatellite: boolean }> = ({ isSatellite }) => {
  const map = useMap();
  const [zoom, setZoom] = useState<number>(() => map.getZoom());

  useMapEvents({
    zoomend: () => setZoom(map.getZoom()),
  });

  const icons = useMemo(
    () =>
      VIETNAM_ARCHIPELAGO_LABELS.map((item) => ({
        ...item,
        icon: createArchipelagoLabelIcon(item.title, item.subtitle, isSatellite),
      })),
    [isSatellite]
  );

  // Show only at Vietnam overview zoom levels (4 to 8); hide when zoomed into mainland cities
  if (zoom < 4 || zoom > 8) return null;

  return (
    <>
      {icons.map((item) => (
        <Marker
          key={`${item.id}-${isSatellite ? 'sat' : 'road'}`}
          position={item.position}
          icon={item.icon}
          interactive={false}
          keyboard={false}
          zIndexOffset={200}
        />
      ))}
    </>
  );
};

const POI_STYLE_META: Record<
  PoiVisualGroup,
  { color: string; svg: string }
> = {
  attraction: {
    color: '#7c3aed', // purple-600 (camera icon)
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>',
  },
  worship: {
    color: '#475569', // slate-600 (temple/landmark icon)
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M6 21v-7"/><path d="M10 21v-7"/><path d="M14 21v-7"/><path d="M18 21v-7"/><path d="M2 14h20"/><path d="M5 10l7-6 7 6"/><path d="M4 14l8-4 8 4"/></svg>',
  },
  food: {
    color: '#ea580c', // orange-600 (utensils icon)
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>',
  },
  hotel: {
    color: '#2563eb', // blue-600 (bed icon)
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/></svg>',
  },
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function createPoiPinIcon(
  poi: MapPoiItem,
  showLabel: boolean,
  isSatellite: boolean
): L.DivIcon {
  const meta = POI_STYLE_META[poi.visualGroup];
  const labelHtml = showLabel
    ? `<span class="pintour-poi-label ${poi.isLandmark ? 'is-landmark' : ''} ${
        isSatellite ? 'is-satellite' : ''
      }">${escapeHtml(poi.name)}</span>`
    : '';
  return L.divIcon({
    className: 'pintour-poi-wrapper',
    html: `<div class="pintour-poi-anchor ${poi.isLandmark ? 'is-landmark' : ''}"><span class="pintour-poi-dot ${
      poi.isLandmark ? 'is-landmark' : ''
    }" style="background-color:${meta.color};">${meta.svg}</span>${labelHtml}</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -14],
  });
}

interface PoiStatus {
  loading: boolean;
  zoomTooLow: boolean;
  minZoom: number;
  count: number;
  error: string | null;
}

interface InteractivePoiLayerProps {
  enabled: boolean;
  filter: PoiFilterMode;
  isSatellite: boolean;
  activeDayNumber?: number;
  existingStops: Stop[];
  retryNonce: number;
  onStatusChange: (status: PoiStatus) => void;
  onAddPoi: (place: PlaceSelectionPayload) => void;
}

const InteractivePoiLayer: React.FC<InteractivePoiLayerProps> = ({
  enabled,
  filter,
  isSatellite,
  activeDayNumber,
  existingStops,
  retryNonce,
  onStatusChange,
  onAddPoi,
}) => {
  const map = useMap();
  const [zoom, setZoom] = useState<number>(() => map.getZoom());
  const [pois, setPois] = useState<MapPoiItem[]>([]);
  const [viewportTick, setViewportTick] = useState(0);
  const lastRetryNonceRef = useRef(retryNonce);
  const lastFilterRef = useRef(filter);

  const minZoom = POI_MIN_ZOOM_BY_FILTER[filter];

  useMapEvents({
    moveend: () => {
      setZoom(map.getZoom());
      setViewportTick((t) => t + 1);
    },
    zoomend: () => {
      setZoom(map.getZoom());
      setViewportTick((t) => t + 1);
    },
  });

  useEffect(() => {
    const isManualRetry = retryNonce !== lastRetryNonceRef.current;
    const isFilterSwitch = filter !== lastFilterRef.current;
    lastRetryNonceRef.current = retryNonce;
    lastFilterRef.current = filter;

    if (!enabled) {
      setPois([]);
      onStatusChange({ loading: false, zoomTooLow: false, minZoom, count: 0, error: null });
      return;
    }

    const currentZoom = map.getZoom();
    setZoom(currentZoom);
    if (currentZoom < minZoom) {
      setPois([]);
      onStatusChange({ loading: false, zoomTooLow: true, minZoom, count: 0, error: null });
      return;
    }

    const controller = new AbortController();
    onStatusChange({
      loading: true,
      zoomTooLow: false,
      minZoom,
      count: isFilterSwitch ? 0 : pois.length,
      error: null,
    });

    const delayMs = isManualRetry || isFilterSwitch ? 120 : 900;
    const timer = window.setTimeout(async () => {
      const b = map.getBounds();
      const res = await fetchViewportPois(
        {
          south: b.getSouth(),
          west: b.getWest(),
          north: b.getNorth(),
          east: b.getEast(),
        },
        filter,
        controller.signal,
        { bypassCache: isManualRetry }
      );
      if (controller.signal.aborted) return;

      if (res.ok) {
        setPois(res.items);
        onStatusChange({
          loading: false,
          zoomTooLow: false,
          minZoom,
          count: res.items.length,
          error: null,
        });
      } else if (res.error !== 'aborted') {
        setPois([]);
        onStatusChange({
          loading: false,
          zoomTooLow: false,
          minZoom,
          count: 0,
          error: res.error ?? 'Các máy chủ địa điểm đang bận.',
        });
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, filter, viewportTick, retryNonce]);

  // Hide POIs that sit directly underneath an already-added itinerary stop (~25m)
  const visiblePois = useMemo(() => {
    if (!enabled || zoom < minZoom) return [];
    return pois.filter(
      (poi) =>
        !existingStops.some(
          (st) => haversineKm(poi.lat, poi.lng, st.lat, st.lng) < 0.025
        )
    );
  }, [enabled, zoom, minZoom, pois, existingStops]);

  if (!enabled || zoom < minZoom || visiblePois.length === 0) return null;

  return (
    <>
      {visiblePois.map((poi) => {
        const meta = POI_STYLE_META[poi.visualGroup];
        // Show crisp short names for iconic landmarks from zoom >= 13, and for all POIs from zoom >= 15
        const showLabel = poi.isLandmark ? zoom >= 13 : zoom >= 15;
        const icon = createPoiPinIcon(poi, showLabel, isSatellite);

        return (
          <Marker
            key={`${poi.id}-${showLabel ? 'lbl' : 'dot'}-${isSatellite ? 'sat' : 'road'}`}
            position={[poi.lat, poi.lng]}
            icon={icon}
            zIndexOffset={poi.isLandmark ? -40 : -100}
          >
            <Popup>
              <div className="w-64 p-3">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1">
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: meta.color }}
                    >
                      {poi.subLabel}
                    </span>
                    {poi.isLandmark && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                        ★ Nổi bật
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-medium text-slate-400">
                    ~{formatDuration(poi.durationMin)}
                  </span>
                </div>

                <div className="mt-1.5 text-sm font-bold leading-snug text-slate-900 dark:text-white">
                  {poi.name}
                </div>

                {poi.address && (
                  <div className="mt-1 flex items-start gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                    <span>{poi.address}</span>
                  </div>
                )}

                {poi.openingHours && (
                  <div className="mt-1 flex items-start gap-1 text-[11px] text-teal-700 dark:text-teal-400">
                    <Clock className="mt-0.5 h-3 w-3 shrink-0" />
                    <span>Giờ mở cửa: {poi.openingHours}</span>
                  </div>
                )}

                <div className="mt-2.5 flex items-center gap-1.5">
                  {activeDayNumber !== undefined && (
                    <button
                      type="button"
                      onClick={() =>
                        onAddPoi({
                          name: poi.name,
                          address: poi.address,
                          lat: poi.lat,
                          lng: poi.lng,
                          category: poi.category,
                          durationMin: poi.durationMin,
                          estimatedCostPerPax: 0,
                          tips: poi.tips,
                          notes: poi.notes,
                          mapUrl: poi.mapUrl,
                          source: 'poi',
                        })
                      }
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-teal-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Thêm vào Ngày {activeDayNumber}</span>
                    </button>
                  )}
                  <a
                    href={poi.mapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Mở trên Google Maps"
                    className="inline-flex items-center justify-center rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </Popup>
          </Marker>
        );
      })}
    </>
  );
};

function createNumberedPinIcon(index: number, category: StopCategory): L.DivIcon {
  const color = CATEGORY_META[category].pinColor;
  return L.divIcon({
    className: 'pintour-pin-wrapper',
    html: `<div class="pintour-pin" style="background-color: ${color};"><span>${index + 1}</span></div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 32],
    popupAnchor: [0, -30],
  });
}

function createPreviewPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'pintour-pin-wrapper',
    html: `<div class="pintour-pin is-active" style="background-color: #e11d48;"><span>★</span></div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 32],
    popupAnchor: [0, -30],
  });
}

interface StopMarkerProps {
  stop: Stop;
  index: number;
  isActive: boolean;
  onSelect: (stopId: string) => void;
  onHover: (stopId: string | null) => void;
  onEdit: (stop: Stop) => void;
}

const StopMarker: React.FC<StopMarkerProps> = ({
  stop,
  index,
  isActive,
  onSelect,
  onHover,
  onEdit,
}) => {
  const markerRef = useRef<L.Marker | null>(null);
  const catMeta = CATEGORY_META[stop.category];

  const icon = useMemo(
    () => createNumberedPinIcon(index, stop.category),
    [index, stop.category]
  );

  useEffect(() => {
    const marker = markerRef.current;
    if (!marker) return;
    const el = marker.getElement();
    const pin = el?.querySelector('.pintour-pin');
    if (pin) {
      pin.classList.toggle('is-active', isActive);
    }
    marker.setZIndexOffset(isActive ? 1000 : index * 10);
  }, [isActive, index, icon]);

  return (
    <Marker
      ref={markerRef}
      position={[stop.lat, stop.lng]}
      icon={icon}
      zIndexOffset={isActive ? 1000 : index * 10}
      eventHandlers={{
        click: () => onSelect(stop.id),
        mouseover: () => onHover(stop.id),
        mouseout: () => onHover(null),
      }}
    >
      <Popup>
        <div className="w-60 p-3">
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
              style={{ backgroundColor: catMeta.pinColor }}
            >
              #{index + 1} · {catMeta.label}
            </span>
            <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
              {stop.startTime} – {getEndTime(stop.startTime, stop.durationMin)}
            </span>
          </div>

          <div className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">{stop.name}</div>

          {stop.address && (
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {stop.address}
            </div>
          )}

          <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] dark:border-slate-800">
            <span className="font-medium text-slate-600 dark:text-slate-300">
              {formatDuration(stop.durationMin)}
            </span>
            <span className="font-bold text-slate-800 dark:text-slate-100">
              {formatVnd(stop.estimatedCostPerPax)}
            </span>
          </div>

          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onEdit(stop)}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-teal-700"
            >
              <Pencil className="h-3 w-3" />
              <span>Chỉnh sửa</span>
            </button>
            {stop.mapUrl && (
              <a
                href={stop.mapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ExternalLink className="h-3 w-3" />
                <span>Maps</span>
              </a>
            )}
          </div>
        </div>
      </Popup>
    </Marker>
  );
};

interface MapControllerProps {
  tourId: string;
  dayId: string;
  stops: Stop[];
  fallbackStops: Stop[];
  fitRequestKey: number;
  previewPlace: PlaceSelectionPayload | null;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

const MapController: React.FC<MapControllerProps> = ({
  tourId,
  dayId,
  stops,
  fallbackStops,
  fitRequestKey,
  previewPlace,
  containerRef,
}) => {
  const map = useMap();

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const rafInvalidate = () => {
      window.requestAnimationFrame(() => {
        map.invalidateSize({ pan: false });
      });
    };

    const observer = new ResizeObserver(rafInvalidate);
    observer.observe(el);
    const t = window.setTimeout(rafInvalidate, 120);

    return () => {
      observer.disconnect();
      window.clearTimeout(t);
    };
  }, [map, containerRef]);

  useEffect(() => {
    const pts = stops.length > 0 ? stops : fallbackStops;
    map.invalidateSize({ pan: false });
    if (pts.length === 0) {
      map.flyTo([14.0583, 108.2772], 6, { duration: 0.6 });
      return;
    }
    if (pts.length === 1) {
      map.flyTo([pts[0].lat, pts[0].lng], 14, { duration: 0.6 });
      return;
    }
    const bounds = L.latLngBounds(pts.map((s) => [s.lat, s.lng] as [number, number]));
    map.fitBounds(bounds, {
      padding: [64, 64],
      maxZoom: 15,
      animate: true,
      duration: 0.6,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourId, dayId, fitRequestKey]);

  // Fly to searched preview place
  useEffect(() => {
    if (!previewPlace) return;
    map.flyTo([previewPlace.lat, previewPlace.lng], 15, { duration: 0.65 });
  }, [map, previewPlace]);

  return null;
};

interface MapClickCaptureProps {
  enabled: boolean;
  onMapClick: (lat: number, lng: number) => void;
}

const MapClickCapture: React.FC<MapClickCaptureProps> = ({ enabled, onMapClick }) => {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    if (enabled) {
      container.classList.add('click-to-add-cursor');
    } else {
      container.classList.remove('click-to-add-cursor');
    }
    return () => {
      container.classList.remove('click-to-add-cursor');
    };
  }, [enabled, map]);

  useMapEvents({
    click(e) {
      if (!enabled) return;
      onMapClick(e.latlng.lat, e.latlng.lng);
    },
  });

  return null;
};

interface MapPanelProps {
  tour: Tour;
  activeDay?: DayPlan;
  onMapAddStop: (coords: { lat: number; lng: number }) => void;
  onSearchAddStop: (place: PlaceSelectionPayload) => void;
  onEditStop: (stop: Stop) => void;
}

export const MapPanel: React.FC<MapPanelProps> = ({
  tour,
  activeDay,
  onMapAddStop,
  onSearchAddStop,
  onEditStop,
}) => {
  const {
    hoveredStopId,
    selectedStopId,
    clickToAddMode,
    setHoveredStopId,
    selectStopFromMap,
    setClickToAddMode,
  } = useTourStore();

  const [tileLayerId, setTileLayerId] = useState<TileLayerId>('roadmap');
  const [fitRequestKey, setFitRequestKey] = useState(0);
  const [routeMode, setRouteMode] = useState<RouteMode>('haversine');
  const [showPois, setShowPois] = useState(true);
  const [poiFilter, setPoiFilter] = useState<PoiFilterMode>('famous');
  const [poiRetryNonce, setPoiRetryNonce] = useState(0);
  const [poiStatus, setPoiStatus] = useState<PoiStatus>({
    loading: false,
    zoomTooLow: false,
    minZoom: POI_MIN_ZOOM_BY_FILTER.famous,
    count: 0,
    error: null,
  });
  const [osrmState, setOsrmState] = useState<{
    loading: boolean;
    route: OsrmRouteResult | null;
    fallbackReason: string | null;
  }>({ loading: false, route: null, fallbackReason: null });
  const [previewPlace, setPreviewPlace] = useState<PlaceSelectionPayload | null>(null);

  const mapWrapperRef = useRef<HTMLDivElement>(null);
  const previewIcon = useMemo(() => createPreviewPinIcon(), []);
  const stops = activeDay?.stops ?? [];

  // Clear preview marker on tour/day switch or Esc
  useEffect(() => {
    setPreviewPlace(null);
  }, [tour.id, activeDay?.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewPlace(null);
        setClickToAddMode(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [setClickToAddMode]);

  // Fetch OSRM real road route whenever OSRM mode is selected and stops change
  const stopsCoordSignature = useMemo(
    () => stops.map((s) => `${s.lat.toFixed(5)},${s.lng.toFixed(5)}`).join('|'),
    [stops]
  );

  useEffect(() => {
    if (routeMode !== 'osrm' || stops.length < 2) {
      setOsrmState({ loading: false, route: null, fallbackReason: null });
      return;
    }

    const controller = new AbortController();
    setOsrmState((prev) => ({ ...prev, loading: true, fallbackReason: null }));

    fetchOsrmRoute(stops, controller.signal).then((res) => {
      if (controller.signal.aborted) return;
      if (res.ok && res.route && res.route.positions.length >= 2) {
        setOsrmState({ loading: false, route: res.route, fallbackReason: null });
      } else if (res.error !== 'aborted') {
        setOsrmState({
          loading: false,
          route: null,
          fallbackReason: res.error ?? 'OSRM không phản hồi',
        });
      }
    });

    return () => {
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeMode, stopsCoordSignature]);

  const activeTile = TILE_LAYERS[tileLayerId];

  const allTourStops = useMemo(() => tour.days.flatMap((d) => d.stops), [tour.days]);

  const haversinePositions = useMemo(
    () => stops.map((s) => [s.lat, s.lng] as [number, number]),
    [stops]
  );

  const usingOsrmGeometry =
    routeMode === 'osrm' && Boolean(osrmState.route && osrmState.route.positions.length >= 2);
  const displayedPolylinePositions = usingOsrmGeometry
    ? osrmState.route!.positions
    : haversinePositions;

  const haversineDayStats = useMemo(() => {
    let km = 0;
    let min = 0;
    for (let i = 0; i < stops.length - 1; i++) {
      const leg = estimateLegTravel(stops[i], stops[i + 1], tour.terrain);
      km += leg.distanceKm;
      min += leg.travelMin;
    }
    return { km: Math.round(km * 10) / 10, min };
  }, [stops, tour.terrain]);

  const initialCenter: [number, number] = stops[0]
    ? [stops[0].lat, stops[0].lng]
    : [14.0583, 108.2772];

  const handleSelectLayer = (id: TileLayerId) => {
    setTileLayerId(id);
  };

  return (
    <section
      ref={mapWrapperRef}
      aria-label="Bản đồ hành trình"
      className="relative h-full w-full overflow-hidden bg-slate-100"
    >
      <MapContainer
        center={initialCenter}
        zoom={stops.length > 0 ? 13 : 6}
        zoomControl={false}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      >
        <TileLayer
          key={`base-${tileLayerId}`}
          url={activeTile.url}
          subdomains={activeTile.subdomains}
          attribution={activeTile.attribution}
          maxZoom={activeTile.maxZoom}
        />

        <VietnamArchipelagoOverlay isSatellite={tileLayerId === 'hybrid'} />

        <InteractivePoiLayer
          enabled={showPois}
          filter={poiFilter}
          isSatellite={tileLayerId === 'hybrid'}
          activeDayNumber={activeDay?.dayNumber}
          existingStops={stops}
          retryNonce={poiRetryNonce}
          onStatusChange={setPoiStatus}
          onAddPoi={onSearchAddStop}
        />

        <MapController
          tourId={tour.id}
          dayId={activeDay?.id ?? 'no-day'}
          stops={stops}
          fallbackStops={allTourStops}
          fitRequestKey={fitRequestKey}
          previewPlace={previewPlace}
          containerRef={mapWrapperRef}
        />

        <MapClickCapture
          enabled={clickToAddMode && Boolean(activeDay)}
          onMapClick={(lat, lng) => {
            setClickToAddMode(false);
            onMapAddStop({ lat, lng });
          }}
        />

        {/* Route Polyline (always crisp high-contrast colors on standard light map) */}
        {displayedPolylinePositions.length >= 2 && (
          <>
            <Polyline
              key={`halo-${usingOsrmGeometry ? 'osrm' : 'hav'}`}
              positions={displayedPolylinePositions}
              pathOptions={{
                color: '#ffffff',
                weight: usingOsrmGeometry ? 7.5 : 7,
                opacity: 0.85,
              }}
            />
            <Polyline
              key={`line-${usingOsrmGeometry ? 'osrm' : 'hav'}`}
              positions={displayedPolylinePositions}
              pathOptions={{
                color: usingOsrmGeometry ? '#0284c7' : '#0d9488',
                weight: usingOsrmGeometry ? 4 : 3.5,
                opacity: 0.95,
                ...(usingOsrmGeometry ? {} : { dashArray: '8 6' }),
              }}
            />
          </>
        )}

        {/* Numbered L.divIcon Markers */}
        {stops.map((stop, idx) => (
          <StopMarker
            key={stop.id}
            stop={stop}
            index={idx}
            isActive={hoveredStopId === stop.id || selectedStopId === stop.id}
            onSelect={selectStopFromMap}
            onHover={setHoveredStopId}
            onEdit={onEditStop}
          />
        ))}

        {/* Temporary Preview Marker from PlaceSearchBar */}
        {previewPlace && (
          <Marker
            position={[previewPlace.lat, previewPlace.lng]}
            icon={previewIcon}
            zIndexOffset={1500}
          >
            <Popup>
              <div className="w-60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                    Xem trước · {previewPlace.source === 'preset' ? 'Gợi ý' : 'Nominatim'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewPlace(null)}
                    className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
                  {previewPlace.name}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {previewPlace.address}
                </div>
                {activeDay && (
                  <button
                    type="button"
                    onClick={() => {
                      onSearchAddStop(previewPlace);
                      setPreviewPlace(null);
                    }}
                    className="mt-2.5 inline-flex w-full items-center justify-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Thêm vào Ngày {activeDay.dayNumber}</span>
                  </button>
                )}
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>

      {/* Top-left floating stack: Search bar + Action/Routing controls */}
      <div className="pointer-events-none absolute top-3 left-3 z-[1000] flex max-w-[calc(100%-1.5rem)] flex-col items-start gap-2">
        <PlaceSearchBar
          tourDestination={tour.destination}
          disabledAdd={!activeDay}
          onPreviewPlace={(place) => setPreviewPlace(place)}
          onAddPlace={(place) => {
            setPreviewPlace(null);
            onSearchAddStop(place);
          }}
        />

        <div className="flex flex-wrap items-center gap-1.5">
          {activeDay && (
            <button
              type="button"
              onClick={() => setClickToAddMode(!clickToAddMode)}
              className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold shadow-md backdrop-blur transition ${
                clickToAddMode
                  ? 'border-teal-500 bg-teal-600 text-white hover:bg-teal-700'
                  : 'border-slate-200/90 bg-white/95 text-slate-800 hover:bg-white dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100 dark:hover:bg-slate-900'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>{clickToAddMode ? 'Đang chấm điểm...' : 'Chấm bản đồ'}</span>
              {clickToAddMode && <X className="h-3 w-3" />}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowPois((v) => !v)}
            title="Bật/tắt lớp địa điểm nổi bật (Overpass API) để bấm chọn trực tiếp trên bản đồ"
            className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold shadow-md backdrop-blur transition ${
              showPois
                ? 'border-purple-500 bg-purple-600 text-white hover:bg-purple-700'
                : 'border-slate-200/90 bg-white/95 text-slate-700 hover:bg-white dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200 dark:hover:bg-slate-900'
            }`}
          >
            {poiStatus.loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>Địa điểm trên bản đồ</span>
            {showPois && !poiStatus.loading && poiStatus.count > 0 && (
              <span className="rounded-full bg-white/20 px-1.5 py-0.2 text-[10px]">
                {poiStatus.count}
              </span>
            )}
          </button>

          {/* 3 Quick POI Category Filter Pills (shown when POI layer is enabled) */}
          {showPois && (
            <div
              role="group"
              aria-label="Lọc nhóm địa điểm trên bản đồ"
              className="pointer-events-auto inline-flex items-center rounded-xl border border-slate-200/90 bg-white/95 p-0.5 shadow-md backdrop-blur dark:border-slate-700 dark:bg-slate-900/95"
            >
              <button
                type="button"
                onClick={() => setPoiFilter('famous')}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  poiFilter === 'famous'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Star className="h-3 w-3" />
                <span>Nổi tiếng</span>
              </button>
              <button
                type="button"
                onClick={() => setPoiFilter('food')}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  poiFilter === 'food'
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Utensils className="h-3 w-3" />
                <span>Ăn uống</span>
              </button>
              <button
                type="button"
                onClick={() => setPoiFilter('hotel')}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  poiFilter === 'hotel'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <BedDouble className="h-3 w-3" />
                <span>Lưu trú</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setFitRequestKey((k) => k + 1)}
            title="Thu phóng vừa tất cả điểm trong ngày"
            className="pointer-events-auto inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 shadow-md backdrop-blur transition hover:bg-white dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200 dark:hover:bg-slate-900"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Vừa khung</span>
          </button>

          {/* Routing mode toggle: Đường chim bay / Đường bộ (OSRM) */}
          <div
            role="group"
            aria-label="Chế độ vẽ tuyến đường"
            className="pointer-events-auto inline-flex items-center rounded-xl border border-slate-200/90 bg-white/95 p-0.5 shadow-md backdrop-blur dark:border-slate-700 dark:bg-slate-900/95"
          >
            <button
              type="button"
              onClick={() => setRouteMode('haversine')}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                routeMode === 'haversine'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Route className="h-3 w-3" />
              <span>Đường chim bay</span>
            </button>
            <button
              type="button"
              onClick={() => setRouteMode('osrm')}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                routeMode === 'osrm'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {osrmState.loading ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Navigation className="h-3 w-3" />
              )}
              <span>Đường bộ (OSRM)</span>
            </button>
          </div>
        </div>

        {/* Click-to-add active helper banner */}
        {clickToAddMode && (
          <div className="max-w-xs rounded-xl border border-teal-400/70 bg-teal-950/90 px-3 py-2 text-xs font-medium text-teal-50 shadow-lg backdrop-blur">
            Nhấp vào vị trí bất kỳ trên bản đồ để mở biểu mẫu thêm điểm dừng (nhấn Esc để hủy).
          </div>
        )}

        {/* POI status pills: loading, zoom hint, or error with Retry button */}
        {showPois && poiStatus.loading && (
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200/90 bg-white/95 px-2.5 py-1.5 text-[11px] font-medium text-purple-700 shadow-md backdrop-blur dark:border-purple-800/80 dark:bg-slate-900/95 dark:text-purple-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-purple-500" />
            <span>Đang tải địa điểm...</span>
          </div>
        )}
        {showPois && !poiStatus.loading && poiStatus.zoomTooLow && (
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/95 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 shadow-md backdrop-blur dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200">
            <Sparkles className="h-3.5 w-3.5 text-purple-500" />
            <span>Phóng to thêm (zoom ≥ {poiStatus.minZoom}) để xem địa điểm</span>
          </div>
        )}
        {showPois && !poiStatus.loading && poiStatus.error && (
          <div className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50/95 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 shadow-md backdrop-blur dark:border-amber-800 dark:bg-amber-950/90 dark:text-amber-200">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            <span>{poiStatus.error}</span>
            <button
              type="button"
              onClick={() => setPoiRetryNonce((n) => n + 1)}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2 py-0.5 text-[11px] font-bold text-white transition hover:bg-amber-700"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Thử lại</span>
            </button>
          </div>
        )}

        {/* OSRM Fallback subtle badge */}
        {routeMode === 'osrm' && osrmState.fallbackReason && (
          <div
            data-testid="osrm-fallback-badge"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50/95 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 shadow-md backdrop-blur dark:border-amber-800 dark:bg-amber-950/90 dark:text-amber-200"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            <span>{osrmState.fallbackReason} — đang dùng đường chim bay dự phòng.</span>
          </div>
        )}
      </div>

      {/* Top-right floating Map Mode Switcher (Đường phố / Vệ tinh) */}
      <div
        role="group"
        aria-label="Chế độ bản đồ Google Maps"
        className="absolute top-3 right-3 z-[1000] flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 p-1 shadow-md backdrop-blur dark:border-slate-700 dark:bg-slate-900/95"
      >
        <button
          type="button"
          onClick={() => handleSelectLayer('roadmap')}
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
            tileLayerId === 'roadmap'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <MapIcon className="h-3.5 w-3.5" />
          <span>Đường phố</span>
        </button>
        <button
          type="button"
          onClick={() => handleSelectLayer('hybrid')}
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
            tileLayerId === 'hybrid'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Satellite className="h-3.5 w-3.5" />
          <span>Vệ tinh</span>
        </button>
      </div>

      {/* Bottom-left Legend & Route Pill */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-[1000] hidden flex-wrap items-center gap-2 rounded-xl border border-slate-200/90 bg-white/92 px-3 py-1.5 text-[11px] shadow-md backdrop-blur sm:flex dark:border-slate-700 dark:bg-slate-900/92">
        <span
          data-testid="map-route-summary"
          className="font-bold text-slate-800 dark:text-slate-100"
        >
          {activeDay ? (
            usingOsrmGeometry ? (
              <>
                Ngày {activeDay.dayNumber}: {stops.length} điểm ·{' '}
                <span className="text-sky-600 dark:text-sky-400">
                  Đường bộ {osrmState.route!.distanceKm} km · ~{formatDuration(osrmState.route!.durationMin)}
                  {osrmState.route!.fromCache ? ' (cache)' : ''}
                </span>
              </>
            ) : (
              <>
                Ngày {activeDay.dayNumber}: {stops.length} điểm · ~{haversineDayStats.km} km
                {haversineDayStats.min > 0 ? ` · ~${formatDuration(haversineDayStats.min)}` : ''}
              </>
            )
          ) : (
            'Chưa có ngày lịch trình'
          )}
        </span>
        <span className="h-3.5 w-px bg-slate-200 dark:bg-slate-700" />
        <div className="flex items-center gap-2.5">
          {(Object.keys(CATEGORY_META) as StopCategory[]).map((cat) => (
            <span
              key={cat}
              className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300"
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: CATEGORY_META[cat].pinColor }}
              />
              {CATEGORY_META[cat].shortLabel}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
};
