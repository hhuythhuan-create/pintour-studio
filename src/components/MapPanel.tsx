import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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
  Check,
  Clock,
  Crosshair,
  ExternalLink,
  Loader2,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Navigation,
  Pencil,
  PenTool,
  Plus,
  RefreshCw,
  RotateCcw,
  Route,
  Satellite,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import type {
  CustomLegRoute,
  CustomRouteMode,
  DayPlan,
  Stop,
  StopCategory,
  Tour,
} from '../types/tour';
import { useTourStore } from '../store/useTourStore';
import { CATEGORY_META } from '../utils/constants';
import {
  estimateEffectiveLegTravel,
  estimateFreehandLegMetrics,
  fetchOsrmRoute,
  formatDuration,
  formatVnd,
  getEndTime,
  getLegRouteKey,
  haversineKm,
  type OsrmRouteResult,
} from '../utils/geo';
import {
  FAMOUS_POI_MIN_ZOOM,
  fetchViewportPois,
  type MapPoiItem,
  type PoiVisualGroup,
} from '../utils/overpass';
import { PlaceSearchBar, type PlaceSelectionPayload } from './Map/PlaceSearchBar';
import { dropdownVariants, springCrisp } from '../utils/motion';
import { RollingNumber } from './MotionPrimitives';

type TileLayerId = 'roadmap' | 'hybrid';
type BaseRouteMode = 'haversine' | 'osrm';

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

function createArchipelagoLabelIcon(
  title: string,
  subtitle: string,
  isSatellite: boolean
): L.DivIcon {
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

const POI_STYLE_META: Record<PoiVisualGroup, { color: string; svg: string }> = {
  attraction: {
    color: '#0284C7',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>',
  },
  worship: {
    color: '#6366F1',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M6 21v-7"/><path d="M10 21v-7"/><path d="M14 21v-7"/><path d="M18 21v-7"/><path d="M2 14h20"/><path d="M5 10l7-6 7 6"/><path d="M4 14l8-4 8 4"/></svg>',
  },
  food: {
    color: '#F97316',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>',
  },
  hotel: {
    color: '#0EA5E9',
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

function createWaypointIcon(mode: CustomRouteMode): L.DivIcon {
  return L.divIcon({
    className: 'pintour-waypoint-wrapper',
    html: `<div class="pintour-waypoint-dot ${mode === 'freehand' ? 'is-freehand' : ''}"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
    popupAnchor: [0, -10],
  });
}

interface PoiStatus {
  loading: boolean;
  zoomTooLow: boolean;
  count: number;
  error: string | null;
}

interface InteractivePoiLayerProps {
  enabled: boolean;
  isSatellite: boolean;
  activeDayNumber?: number;
  isModalMapPickActive?: boolean;
  existingStops: Stop[];
  retryNonce: number;
  onStatusChange: (status: PoiStatus) => void;
  onAddPoi: (place: PlaceSelectionPayload) => void;
}

const InteractivePoiLayer: React.FC<InteractivePoiLayerProps> = ({
  enabled,
  isSatellite,
  activeDayNumber,
  isModalMapPickActive = false,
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
    lastRetryNonceRef.current = retryNonce;

    if (!enabled) {
      setPois([]);
      onStatusChange({ loading: false, zoomTooLow: false, count: 0, error: null });
      return;
    }

    const currentZoom = map.getZoom();
    setZoom(currentZoom);
    if (currentZoom < FAMOUS_POI_MIN_ZOOM) {
      setPois([]);
      onStatusChange({ loading: false, zoomTooLow: true, count: 0, error: null });
      return;
    }

    const controller = new AbortController();
    onStatusChange({
      loading: true,
      zoomTooLow: false,
      count: pois.length,
      error: null,
    });

    const delayMs = isManualRetry ? 0 : 900;
    const timer = window.setTimeout(async () => {
      const b = map.getBounds();
      const res = await fetchViewportPois(
        {
          south: b.getSouth(),
          west: b.getWest(),
          north: b.getNorth(),
          east: b.getEast(),
        },
        controller.signal,
        { bypassCache: isManualRetry }
      );
      if (controller.signal.aborted) return;

      if (res.ok) {
        setPois(res.items);
        onStatusChange({
          loading: false,
          zoomTooLow: false,
          count: res.items.length,
          error: null,
        });
      } else if (res.error !== 'aborted') {
        setPois([]);
        onStatusChange({
          loading: false,
          zoomTooLow: false,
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
  }, [enabled, viewportTick, retryNonce]);

  const visiblePois = useMemo(() => {
    if (!enabled || zoom < FAMOUS_POI_MIN_ZOOM) return [];
    return pois.filter(
      (poi) =>
        !existingStops.some(
          (st) => haversineKm(poi.lat, poi.lng, st.lat, st.lng) < 0.025
        )
    );
  }, [enabled, zoom, pois, existingStops]);

  if (!enabled || zoom < FAMOUS_POI_MIN_ZOOM || visiblePois.length === 0) return null;

  return (
    <>
      {visiblePois.map((poi) => {
        const meta = POI_STYLE_META[poi.visualGroup];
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
              <div className="w-64 p-3.5 text-[#0F2942]">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1">
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: meta.color }}
                    >
                      {poi.subLabel}
                    </span>
                    {poi.isLandmark && (
                      <span className="inline-flex items-center gap-0.5 rounded-full border border-[#F59E0B]/50 bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E]">
                        ★ Nổi bật
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-medium text-[#4A657D]">
                    ~{formatDuration(poi.durationMin)}
                  </span>
                </div>

                <div className="mt-1.5 text-sm font-bold leading-snug text-[#0F2942]">
                  {poi.name}
                </div>

                {poi.address && (
                  <div className="mt-1 flex items-start gap-1 text-[11px] text-[#4A657D]">
                    <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-[#0284C7]" />
                    <span>{poi.address}</span>
                  </div>
                )}

                {poi.openingHours && (
                  <div className="mt-1 flex items-start gap-1 text-[11px] font-medium text-[#0369A1]">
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
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#0284C7] px-3 py-1.5 text-[11px] font-bold text-white shadow-xs transition-colors hover:bg-[#0369A1]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>
                        {isModalMapPickActive
                          ? 'Chọn vị trí này'
                          : `Thêm vào Ngày ${activeDayNumber}`}
                      </span>
                    </button>
                  )}
                  <a
                    href={poi.mapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Mở trên Google Maps"
                    className="inline-flex items-center justify-center rounded-full border border-[#DCEBF7] bg-[#F3F8FD] p-1.5 text-[11px] font-semibold text-[#0369A1] transition-colors hover:bg-[#E0F2FE]"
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
    html: `<div class="pintour-pin is-active" style="background-color: #F97316;"><span>★</span></div>`,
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
        <div className="w-60 p-3.5 text-[#0F2942]">
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
              style={{ backgroundColor: catMeta.pinColor }}
            >
              #{index + 1} · {catMeta.label}
            </span>
            <span className="text-[11px] font-bold text-[#0369A1]">
              {stop.startTime} – {getEndTime(stop.startTime, stop.durationMin)}
            </span>
          </div>

          <div className="mt-1.5 text-sm font-bold text-[#0F2942]">{stop.name}</div>

          {stop.address && (
            <div className="mt-0.5 text-[11px] text-[#4A657D]">{stop.address}</div>
          )}

          <div className="mt-2 flex items-center justify-between border-t border-[#E0F2FE] pt-2 text-[11px]">
            <span className="font-medium text-[#4A657D]">{formatDuration(stop.durationMin)}</span>
            <span className="font-bold text-[#0F2942]">{formatVnd(stop.estimatedCostPerPax)}</span>
          </div>

          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onEdit(stop)}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#0284C7] px-3 py-1.5 text-[11px] font-bold text-white shadow-xs transition-colors hover:bg-[#0369A1]"
            >
              <Pencil className="h-3 w-3" />
              <span>Chỉnh sửa</span>
            </button>
            {stop.mapUrl && (
              <a
                href={stop.mapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1 rounded-full border border-[#DCEBF7] bg-[#F3F8FD] px-2.5 py-1.5 text-[11px] font-semibold text-[#0369A1] transition-colors hover:bg-[#E0F2FE]"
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
  focusTarget?: { lat: number; lng: number; nonce: number } | null;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

const MapController: React.FC<MapControllerProps> = ({
  tourId,
  dayId,
  stops,
  fallbackStops,
  fitRequestKey,
  previewPlace,
  focusTarget,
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
    const t1 = window.setTimeout(rafInvalidate, 120);
    const t2 = window.setTimeout(rafInvalidate, 260);

    return () => {
      observer.disconnect();
      window.clearTimeout(t1);
      window.clearTimeout(t2);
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

  useEffect(() => {
    if (!previewPlace) return;
    map.flyTo([previewPlace.lat, previewPlace.lng], 15, { duration: 0.65 });
  }, [map, previewPlace]);

  useEffect(() => {
    if (!focusTarget) return;
    map.invalidateSize({ pan: false });
    const nextZoom = Math.min(16, Math.max(map.getZoom(), 14));
    map.flyTo([focusTarget.lat, focusTarget.lng], nextZoom, { duration: 0.75 });
  }, [map, focusTarget]);

  return null;
};

const MapCenterTracker: React.FC<{
  onCenterChange: (center: { lat: number; lng: number }) => void;
}> = ({ onCenterChange }) => {
  const map = useMap();

  useEffect(() => {
    const c = map.getCenter();
    onCenterChange({ lat: c.lat, lng: c.lng });
  }, [map, onCenterChange]);

  useMapEvents({
    moveend: () => {
      const c = map.getCenter();
      onCenterChange({ lat: c.lat, lng: c.lng });
    },
    zoomend: () => {
      const c = map.getCenter();
      onCenterChange({ lat: c.lat, lng: c.lng });
    },
  });

  return null;
};

interface MapClickCaptureProps {
  crosshairEnabled: boolean;
  onMapClick: (lat: number, lng: number) => void;
}

const MapClickCapture: React.FC<MapClickCaptureProps> = ({ crosshairEnabled, onMapClick }) => {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    if (crosshairEnabled) {
      container.classList.add('click-to-add-cursor');
    } else {
      container.classList.remove('click-to-add-cursor');
    }
    return () => {
      container.classList.remove('click-to-add-cursor');
    };
  }, [crosshairEnabled, map]);

  useMapEvents({
    click(e) {
      if (!crosshairEnabled) return;
      onMapClick(e.latlng.lat, e.latlng.lng);
    },
  });

  return null;
};

interface LegDescriptor {
  index: number;
  legKey: string;
  from: Stop;
  to: Stop;
  customRoute?: CustomLegRoute;
}

interface ResolvedLegOsrm {
  positions: [number, number][];
  distanceKm: number;
  durationMin: number;
  fromCache?: boolean;
}

interface MapPanelProps {
  tour: Tour;
  activeDay?: DayPlan;
  focusTarget?: { lat: number; lng: number; nonce: number } | null;
  isModalMapPickActive?: boolean;
  onCancelModalMapPick?: () => void;
  onMapCenterChange?: (center: { lat: number; lng: number }) => void;
  onMapAddStop: (coords: { lat: number; lng: number }) => void;
  onSearchAddStop: (place: PlaceSelectionPayload) => void;
  onEditStop: (stop: Stop) => void;
}

export const MapPanel: React.FC<MapPanelProps> = ({
  tour,
  activeDay,
  focusTarget,
  isModalMapPickActive = false,
  onCancelModalMapPick,
  onMapCenterChange,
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
    addCustomLegWaypoint,
    updateCustomLegWaypoint,
    removeCustomLegWaypoint,
    undoCustomLegWaypoint,
    setCustomLegMode,
    updateCustomLegMetrics,
    resetCustomLegRoute,
  } = useTourStore();

  const [tileLayerId, setTileLayerId] = useState<TileLayerId>('roadmap');
  const [fitRequestKey, setFitRequestKey] = useState(0);
  const [baseRouteMode, setBaseRouteMode] = useState<BaseRouteMode>('haversine');
  const [isEditingCustomRoute, setIsEditingCustomRoute] = useState(false);
  const [activeLegIndex, setActiveLegIndex] = useState(0);

  const [showPois, setShowPois] = useState(true);
  const [poiRetryNonce, setPoiRetryNonce] = useState(0);
  const [poiStatus, setPoiStatus] = useState<PoiStatus>({
    loading: false,
    zoomTooLow: false,
    count: 0,
    error: null,
  });

  const [osrmByLegKey, setOsrmByLegKey] = useState<Record<string, ResolvedLegOsrm>>({});
  const [osrmLoadingCount, setOsrmLoadingCount] = useState(0);
  const [osrmFallbackNotice, setOsrmFallbackNotice] = useState<string | null>(null);
  const [previewPlace, setPreviewPlace] = useState<PlaceSelectionPayload | null>(null);

  const mapWrapperRef = useRef<HTMLDivElement>(null);
  const previewIcon = useMemo(() => createPreviewPinIcon(), []);
  const roadWaypointIcon = useMemo(() => createWaypointIcon('road'), []);
  const freehandWaypointIcon = useMemo(() => createWaypointIcon('freehand'), []);

  const stops = activeDay?.stops ?? [];
  const initialCenter: [number, number] = stops[0]
    ? [stops[0].lat, stops[0].lng]
    : [14.0583, 108.2772];
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number }>({
    lat: initialCenter[0],
    lng: initialCenter[1],
  });

  const handleCenterChange = useCallback(
    (c: { lat: number; lng: number }) => {
      setMapCenter(c);
      onMapCenterChange?.(c);
    },
    [onMapCenterChange]
  );

  // Build consecutive legs for the active day
  const legs = useMemo<LegDescriptor[]>(() => {
    const list: LegDescriptor[] = [];
    for (let i = 0; i < stops.length - 1; i++) {
      const from = stops[i];
      const to = stops[i + 1];
      const legKey = getLegRouteKey(from.id, to.id);
      list.push({
        index: i,
        legKey,
        from,
        to,
        customRoute: tour.customRoutes?.[legKey],
      });
    }
    return list;
  }, [stops, tour.customRoutes]);

  // Clamp activeLegIndex cleanly if stops change
  useEffect(() => {
    if (legs.length === 0) {
      setActiveLegIndex(0);
    } else if (activeLegIndex >= legs.length) {
      setActiveLegIndex(legs.length - 1);
    }
  }, [legs.length, activeLegIndex]);

  // Clear preview & custom edit mode on tour/day switch or Esc
  useEffect(() => {
    setPreviewPlace(null);
    setActiveLegIndex(0);
  }, [tour.id, activeDay?.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isModalMapPickActive && onCancelModalMapPick) {
          onCancelModalMapPick();
          return;
        }
        setPreviewPlace(null);
        setClickToAddMode(false);
        setIsEditingCustomRoute(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [setClickToAddMode, isModalMapPickActive, onCancelModalMapPick]);

  // Ensure custom route editing turns off cleanly if modal map-pick is triggered
  useEffect(() => {
    if (isModalMapPickActive) {
      setIsEditingCustomRoute(false);
    }
  }, [isModalMapPickActive]);

  // Compute signature of legs that need OSRM road geometry or freehand metric sync
  const legsSignature = useMemo(() => {
    return legs
      .map((l) => {
        const cr = l.customRoute;
        const wps = cr?.waypoints.map((w) => `${w.lat.toFixed(5)},${w.lng.toFixed(5)}`).join(';') ?? '';
        return `${l.legKey}:${l.from.lat.toFixed(5)},${l.from.lng.toFixed(5)}->${l.to.lat.toFixed(5)},${l.to.lng.toFixed(5)}|${cr?.mode ?? 'none'}|${wps}`;
      })
      .join('||');
  }, [legs]);

  // Sync freehand metrics immediately + fetch OSRM for custom-road legs & (when baseRouteMode==='osrm') default legs
  useEffect(() => {
    const controller = new AbortController();
    const osrmJobs: { leg: LegDescriptor; points: { lat: number; lng: number }[]; isCustom: boolean }[] = [];

    for (const leg of legs) {
      const cr = leg.customRoute;
      const isCustomized = Boolean(cr && (cr.waypoints.length > 0 || cr.mode === 'freehand'));

      if (isCustomized && cr) {
        if (cr.mode === 'freehand') {
          const metrics = estimateFreehandLegMetrics(leg.from, leg.to, cr.waypoints, tour.terrain);
          updateCustomLegMetrics(leg.legKey, metrics.distanceKm, metrics.durationMin);
        } else {
          osrmJobs.push({
            leg,
            points: [leg.from, ...cr.waypoints, leg.to],
            isCustom: true,
          });
        }
      } else if (baseRouteMode === 'osrm') {
        osrmJobs.push({
          leg,
          points: [leg.from, leg.to],
          isCustom: false,
        });
      }
    }

    if (osrmJobs.length === 0) {
      setOsrmLoadingCount(0);
      setOsrmFallbackNotice(null);
      return;
    }

    setOsrmLoadingCount(osrmJobs.length);
    setOsrmFallbackNotice(null);

    Promise.all(
      osrmJobs.map(async (job) => {
        const res = await fetchOsrmRoute(job.points, controller.signal);
        return { job, res };
      })
    ).then((outcomes) => {
      if (controller.signal.aborted) return;

      const nextMap: Record<string, ResolvedLegOsrm> = {};
      let firstError: string | null = null;

      for (const { job, res } of outcomes) {
        if (res.ok && res.route && res.route.positions.length >= 2) {
          const r: OsrmRouteResult = res.route;
          nextMap[job.leg.legKey] = {
            positions: r.positions,
            distanceKm: r.distanceKm,
            durationMin: r.durationMin,
            fromCache: r.fromCache,
          };
          if (job.isCustom) {
            updateCustomLegMetrics(job.leg.legKey, r.distanceKm, r.durationMin);
          }
        } else if (res.error !== 'aborted') {
          if (!firstError) firstError = res.error ?? 'OSRM không phản hồi';
          // Graceful fallback metric for custom road leg if OSRM failed
          if (job.isCustom && job.leg.customRoute) {
            const fallback = estimateFreehandLegMetrics(
              job.leg.from,
              job.leg.to,
              job.leg.customRoute.waypoints,
              tour.terrain
            );
            updateCustomLegMetrics(job.leg.legKey, fallback.distanceKm, fallback.durationMin);
          }
        }
      }

      setOsrmByLegKey(nextMap);
      setOsrmLoadingCount(0);
      setOsrmFallbackNotice(firstError);
    });

    return () => {
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legsSignature, baseRouteMode, tour.terrain]);

  const activeTile = TILE_LAYERS[tileLayerId];
  const allTourStops = useMemo(() => tour.days.flatMap((d) => d.stops), [tour.days]);
  const activeLeg = legs[activeLegIndex];
  const activeLegCustom = activeLeg?.customRoute;
  const activeLegMode: CustomRouteMode = activeLegCustom?.mode ?? 'road';
  const activeLegWaypoints = activeLegCustom?.waypoints ?? [];

  // Aggregate total day distance & travel time across ALL legs (respecting custom legs & OSRM)
  const dayRouteTotals = useMemo(() => {
    let totalKm = 0;
    let totalMin = 0;
    let customLegsCount = 0;
    let osrmDefaultCount = 0;

    for (const leg of legs) {
      const cr = leg.customRoute;
      const isCustom = Boolean(cr && (cr.waypoints.length > 0 || cr.mode === 'freehand'));
      if (isCustom) {
        customLegsCount += 1;
        const eff = estimateEffectiveLegTravel(leg.from, leg.to, tour.terrain, tour.customRoutes);
        totalKm += eff.distanceKm;
        totalMin += eff.travelMin;
      } else if (baseRouteMode === 'osrm' && osrmByLegKey[leg.legKey]) {
        osrmDefaultCount += 1;
        totalKm += osrmByLegKey[leg.legKey].distanceKm;
        totalMin += osrmByLegKey[leg.legKey].durationMin;
      } else {
        const eff = estimateEffectiveLegTravel(leg.from, leg.to, tour.terrain);
        totalKm += eff.distanceKm;
        totalMin += eff.travelMin;
      }
    }

    return {
      totalKm: Math.round(totalKm * 10) / 10,
      totalMin,
      customLegsCount,
      osrmDefaultCount,
    };
  }, [legs, tour.terrain, tour.customRoutes, baseRouteMode, osrmByLegKey]);

  const handleToggleCustomRouteEdit = () => {
    setIsEditingCustomRoute((prev) => {
      const next = !prev;
      if (next) {
        // Prevent conflicting click-to-add-stop while drawing custom routes
        setClickToAddMode(false);
      }
      return next;
    });
  };

  const handleToggleClickToAdd = () => {
    if (isModalMapPickActive && onCancelModalMapPick) {
      onCancelModalMapPick();
      return;
    }
    const next = !clickToAddMode;
    if (next) {
      setIsEditingCustomRoute(false);
    }
    setClickToAddMode(next);
  };

  const handleMapClick = (lat: number, lng: number) => {
    if (isEditingCustomRoute && activeLeg) {
      addCustomLegWaypoint(
        activeLeg.legKey,
        { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) },
        activeLegMode
      );
      return;
    }
    if (clickToAddMode && activeDay) {
      setClickToAddMode(false);
      onMapAddStop({ lat, lng });
    }
  };

  const crosshairActive =
    (isEditingCustomRoute && Boolean(activeLeg)) || (clickToAddMode && Boolean(activeDay));

  return (
    <section
      ref={mapWrapperRef}
      aria-label="Bản đồ hành trình"
      className="relative h-full w-full overflow-hidden bg-[#E0F2FE]"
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
          isSatellite={tileLayerId === 'hybrid'}
          activeDayNumber={activeDay?.dayNumber}
          isModalMapPickActive={isModalMapPickActive}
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
          focusTarget={focusTarget}
          containerRef={mapWrapperRef}
        />

        <MapCenterTracker onCenterChange={handleCenterChange} />

        <MapClickCapture crosshairEnabled={crosshairActive} onMapClick={handleMapClick} />

        {/* Per-Leg Route Polylines (preserves custom road/freehand legs even after exiting edit mode) */}
        {legs.map((leg) => {
          const cr = leg.customRoute;
          const isCustom = Boolean(cr && (cr.waypoints.length > 0 || cr.mode === 'freehand'));
          const isSelectedEditLeg = isEditingCustomRoute && leg.index === activeLegIndex;
          const osrmLeg = osrmByLegKey[leg.legKey];

          let positions: [number, number][];
          let color: string;
          let dashed = false;

          if (isCustom && cr) {
            if (cr.mode === 'freehand') {
              positions = [
                [leg.from.lat, leg.from.lng],
                ...cr.waypoints.map((w) => [w.lat, w.lng] as [number, number]),
                [leg.to.lat, leg.to.lng],
              ];
              color = '#0EA5E9'; // Sky Azure for freehand (boat / cable car / trek)
              dashed = false;
            } else if (osrmLeg && osrmLeg.positions.length >= 2) {
              positions = osrmLeg.positions;
              color = '#F97316'; // Warm Coral Orange for custom OSRM road route
              dashed = false;
            } else {
              // OSRM loading or fallback -> connect through waypoints cleanly
              positions = [
                [leg.from.lat, leg.from.lng],
                ...cr.waypoints.map((w) => [w.lat, w.lng] as [number, number]),
                [leg.to.lat, leg.to.lng],
              ];
              color = '#F97316';
              dashed = true;
            }
          } else if (baseRouteMode === 'osrm' && osrmLeg && osrmLeg.positions.length >= 2) {
            positions = osrmLeg.positions;
            color = '#0369A1'; // Deep Ocean Azure for default OSRM road
            dashed = false;
          } else {
            positions = [
              [leg.from.lat, leg.from.lng],
              [leg.to.lat, leg.to.lng],
            ];
            color = '#0284C7'; // Primary Ocean Azure for default Haversine
            dashed = true;
          }

          if (isSelectedEditLeg) {
            color = cr?.mode === 'freehand' ? '#0EA5E9' : '#F97316';
          }

          const lineWeight = isSelectedEditLeg ? 5 : isCustom ? 4 : dashed ? 3.5 : 4;
          const haloWeight = lineWeight + 3.5;
          const lineOpacity = isEditingCustomRoute && !isSelectedEditLeg ? 0.55 : 0.96;

          return (
            <React.Fragment key={`${leg.legKey}-${dashed ? 'dash' : 'solid'}-${isSelectedEditLeg ? 'ed' : 'vw'}`}>
              <Polyline
                positions={positions}
                pathOptions={{
                  color: '#ffffff',
                  weight: haloWeight,
                  opacity: isEditingCustomRoute && !isSelectedEditLeg ? 0.45 : 0.88,
                }}
                eventHandlers={
                  isEditingCustomRoute
                    ? {
                        click: (e) => {
                          L.DomEvent.stopPropagation(e);
                          setActiveLegIndex(leg.index);
                        },
                      }
                    : undefined
                }
              />
              <Polyline
                positions={positions}
                pathOptions={{
                  color,
                  weight: lineWeight,
                  opacity: lineOpacity,
                  ...(dashed ? { dashArray: '8 6' } : {}),
                }}
                eventHandlers={
                  isEditingCustomRoute
                    ? {
                        click: (e) => {
                          L.DomEvent.stopPropagation(e);
                          setActiveLegIndex(leg.index);
                        },
                      }
                    : undefined
                }
              />
            </React.Fragment>
          );
        })}

        {/* Draggable Waypoint Markers for the active editing leg */}
        {isEditingCustomRoute &&
          activeLeg &&
          activeLegWaypoints.map((wp, wpIdx) => (
            <Marker
              key={`wp-${activeLeg.legKey}-${wpIdx}`}
              position={[wp.lat, wp.lng]}
              icon={activeLegMode === 'freehand' ? freehandWaypointIcon : roadWaypointIcon}
              draggable={true}
              zIndexOffset={1200}
              eventHandlers={{
                dragend: (e) => {
                  const ll = (e.target as L.Marker).getLatLng();
                  updateCustomLegWaypoint(activeLeg.legKey, wpIdx, {
                    lat: Number(ll.lat.toFixed(6)),
                    lng: Number(ll.lng.toFixed(6)),
                  });
                },
                contextmenu: (e) => {
                  L.DomEvent.stopPropagation(e);
                  removeCustomLegWaypoint(activeLeg.legKey, wpIdx);
                },
              }}
            >
              <Popup>
                <div className="flex items-center justify-between gap-3 px-3 py-2 text-[#0F2942]">
                  <span className="text-xs font-bold text-[#0F2942]">
                    Điểm uốn #{wpIdx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeCustomLegWaypoint(activeLeg.legKey, wpIdx)}
                    className="inline-flex items-center gap-1 rounded-full bg-[#F97316] px-2.5 py-1 text-[11px] font-bold text-white transition-colors hover:bg-[#EA580C]"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Xóa</span>
                  </button>
                </div>
              </Popup>
            </Marker>
          ))}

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
              <div className="w-60 p-3.5 text-[#0F2942]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-full bg-[#F97316] px-2.5 py-0.5 text-[10px] font-bold text-white">
                    Xem trước ·{' '}
                    {previewPlace.source === 'wikipedia'
                      ? 'Wikipedia'
                      : previewPlace.source === 'preset'
                      ? 'Gợi ý'
                      : 'Trực tuyến'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewPlace(null)}
                    className="rounded-full p-1 text-[#4A657D] transition-colors hover:bg-[#E0F2FE] hover:text-[#0F2942]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-1.5 text-sm font-bold text-[#0F2942]">
                  {previewPlace.name}
                </div>
                <div className="mt-0.5 text-[11px] text-[#4A657D]">
                  {previewPlace.address}
                </div>
                {activeDay && (
                  <button
                    type="button"
                    onClick={() => {
                      onSearchAddStop(previewPlace);
                      setPreviewPlace(null);
                    }}
                    className="mt-2.5 inline-flex w-full items-center justify-center gap-1 rounded-full bg-[#0284C7] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#0369A1]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>
                      {isModalMapPickActive
                        ? 'Chọn vị trí này'
                        : `Thêm vào Ngày ${activeDay.dayNumber}`}
                    </span>
                  </button>
                )}
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>

      {/* Top-left floating stack: Search bar + Action/Routing controls + Custom Route Editor */}
      <div className="pointer-events-none absolute top-3 left-3 z-[1000] flex max-w-[calc(100%-1.5rem)] flex-col items-start gap-2">
        <PlaceSearchBar
          tourDestination={tour.destination}
          mapCenter={mapCenter}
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
              onClick={handleToggleClickToAdd}
              className={`btn-tactile pointer-events-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold shadow-md backdrop-blur-md ${
                clickToAddMode
                  ? 'border-[#0369A1] bg-[#0284C7] text-white hover:bg-[#0369A1]'
                  : 'border-[#CFE4F5] bg-white/92 text-[#0F2942] hover:bg-white dark:border-[#1E3A5F] dark:bg-[#11253E]/92 dark:text-[#EDF5FF] dark:hover:bg-[#11253E]'
              }`}
            >
              {clickToAddMode && (
                <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FDE68A] opacity-85" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#FDE68A]" />
                </span>
              )}
              <Crosshair className={`h-3.5 w-3.5 ${clickToAddMode ? 'text-white' : 'text-[#0284C7] dark:text-[#38BDF8]'}`} />
              <span>{clickToAddMode ? 'Đang chấm điểm...' : 'Chấm bản đồ'}</span>
              {clickToAddMode && <X className="h-3 w-3" />}
            </button>
          )}

          {/* Famous Places POI toggle + inline compact retry icon when servers are busy */}
          <div
            className={`pointer-events-auto inline-flex items-center rounded-full border shadow-md backdrop-blur-md transition-colors duration-200 ${
              showPois
                ? 'border-[#F59E0B] bg-[#FEF3C7] text-[#92400E] dark:border-amber-400/50 dark:bg-amber-500/20 dark:text-amber-200'
                : 'border-[#CFE4F5] bg-white/92 text-[#0F2942] hover:bg-white dark:border-[#1E3A5F] dark:bg-[#11253E]/92 dark:text-[#EDF5FF] dark:hover:bg-[#11253E]'
            }`}
          >
            <button
              type="button"
              onClick={() => setShowPois((v) => !v)}
              title={
                showPois && poiStatus.error
                  ? `${poiStatus.error} Bấm nút làm mới bên cạnh để thử lại.`
                  : 'Bật/tắt lớp địa điểm nổi tiếng để bấm chọn trực tiếp trên bản đồ'
              }
              className="btn-tactile group inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold"
            >
              {poiStatus.loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#92400E] dark:text-amber-200" />
              ) : (
                <Sparkles
                  className={`h-3.5 w-3.5 transition-transform duration-200 group-hover:scale-115 ${
                    showPois ? 'text-[#D97706] dark:text-amber-300' : 'text-[#F59E0B]'
                  }`}
                />
              )}
              <span>Địa điểm nổi tiếng</span>
              {showPois && !poiStatus.loading && poiStatus.count > 0 && (
                <span className="rounded-full bg-[#92400E]/12 px-1.5 py-0.2 text-[10px] font-extrabold text-[#92400E] dark:bg-amber-300/20 dark:text-amber-200">
                  {poiStatus.count}
                </span>
              )}
            </button>
            {showPois && !poiStatus.loading && poiStatus.error && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPoiRetryNonce((n) => n + 1);
                }}
                aria-label="Thử tải lại địa điểm nổi tiếng"
                title={`${poiStatus.error} — Nhấn để thử lại`}
                className="group mr-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#92400E]/15 text-[#92400E] transition-colors hover:bg-[#F97316] hover:text-white active:scale-95 dark:bg-amber-300/20 dark:text-amber-200"
              >
                <RefreshCw className="h-3 w-3 transition-transform duration-300 group-hover:rotate-180" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFitRequestKey((k) => k + 1)}
            title="Thu phóng vừa tất cả điểm trong ngày"
            className="btn-tactile group pointer-events-auto inline-flex items-center gap-1 rounded-full border border-[#CFE4F5] bg-white/92 px-3 py-1.5 text-[11px] font-bold text-[#0F2942] shadow-md backdrop-blur-md hover:bg-white dark:border-[#1E3A5F] dark:bg-[#11253E]/92 dark:text-[#EDF5FF] dark:hover:bg-[#11253E]"
          >
            <Maximize2 className="h-3.5 w-3.5 text-[#0284C7] transition-transform duration-200 group-hover:scale-110 dark:text-[#38BDF8]" />
            <span className="hidden sm:inline">Vừa khung</span>
          </button>

          {/* 3-Mode Routing Group with layoutId="mapRouteModeCapsule" */}
          <div
            role="group"
            aria-label="Chế độ vẽ tuyến đường"
            className="pointer-events-auto inline-flex items-center rounded-full border border-[#CFE4F5] bg-white/92 p-0.5 shadow-md backdrop-blur-md dark:border-[#1E3A5F] dark:bg-[#11253E]/92"
          >
            <button
              type="button"
              onClick={() => {
                setIsEditingCustomRoute(false);
                setBaseRouteMode('haversine');
              }}
              className={`relative inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors duration-200 active:scale-95 ${
                !isEditingCustomRoute && baseRouteMode === 'haversine'
                  ? 'text-white'
                  : 'text-[#0F2942] hover:text-[#0369A1] dark:text-[#EDF5FF] dark:hover:text-[#38BDF8]'
              }`}
            >
              {!isEditingCustomRoute && baseRouteMode === 'haversine' && (
                <motion.span
                  layoutId="mapRouteModeCapsule"
                  transition={springCrisp}
                  className="absolute inset-0 rounded-full bg-[#0284C7] shadow-xs will-change-transform"
                />
              )}
              <Route className="relative z-10 h-3 w-3" />
              <span className="relative z-10">Đường chim bay</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsEditingCustomRoute(false);
                setBaseRouteMode('osrm');
              }}
              className={`relative inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors duration-200 active:scale-95 ${
                !isEditingCustomRoute && baseRouteMode === 'osrm'
                  ? 'text-white'
                  : 'text-[#0F2942] hover:text-[#0369A1] dark:text-[#EDF5FF] dark:hover:text-[#38BDF8]'
              }`}
            >
              {!isEditingCustomRoute && baseRouteMode === 'osrm' && (
                <motion.span
                  layoutId="mapRouteModeCapsule"
                  transition={springCrisp}
                  className="absolute inset-0 rounded-full bg-[#0369A1] shadow-xs will-change-transform"
                />
              )}
              {osrmLoadingCount > 0 && !isEditingCustomRoute ? (
                <Loader2 className="relative z-10 h-3 w-3 animate-spin" />
              ) : (
                <Navigation className="relative z-10 h-3 w-3" />
              )}
              <span className="relative z-10">Đường bộ (OSRM)</span>
            </button>
            <button
              type="button"
              onClick={handleToggleCustomRouteEdit}
              className={`relative inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors duration-200 active:scale-95 ${
                isEditingCustomRoute
                  ? 'text-white'
                  : 'text-[#0F2942] hover:text-[#F97316] dark:text-[#EDF5FF] dark:hover:text-orange-300'
              }`}
            >
              {isEditingCustomRoute && (
                <motion.span
                  layoutId="mapRouteModeCapsule"
                  transition={springCrisp}
                  className="absolute inset-0 rounded-full bg-[#F97316] shadow-xs will-change-transform"
                />
              )}
              {isEditingCustomRoute && (
                <span className="relative z-10 flex h-2 w-2 shrink-0" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FDE68A] opacity-85" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#FDE68A]" />
                </span>
              )}
              {osrmLoadingCount > 0 && isEditingCustomRoute ? (
                <Loader2 className="relative z-10 h-3 w-3 animate-spin" />
              ) : (
                <PenTool className="relative z-10 h-3 w-3" />
              )}
              <span className="relative z-10">Tự chọn tuyến</span>
            </button>
          </div>
        </div>

        {/* Compact Floating Custom Route Control Bar with AnimatePresence */}
        <AnimatePresence>
          {isEditingCustomRoute && (
            <motion.div
              key="custom-route-bar"
              variants={dropdownVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              data-testid="custom-route-toolbar"
              className="pointer-events-auto w-full max-w-[540px] origin-top-left rounded-2xl border border-[#CFE4F5] bg-white/95 p-3.5 text-[#0F2942] shadow-xl backdrop-blur-md will-change-transform dark:border-[#1E3A5F] dark:bg-[#11253E]/95 dark:text-[#EDF5FF]"
            >
            {legs.length === 0 ? (
              <div className="flex items-center justify-between gap-2 text-xs text-[#4A657D] dark:text-[#94B2CC]">
                <span>Cần ít nhất 2 điểm dừng trong ngày để vẽ tuyến tùy chỉnh.</span>
                <button
                  type="button"
                  onClick={() => setIsEditingCustomRoute(false)}
                  className="rounded-full bg-[#0284C7] px-3 py-1 text-[11px] font-bold text-white transition-colors hover:bg-[#0369A1]"
                >
                  Đóng
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {/* Row 1: Leg selector + Done button */}
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Chọn chặng cần vẽ"
                    value={activeLegIndex}
                    onChange={(e) => setActiveLegIndex(Number(e.target.value))}
                    className="h-8 min-w-0 flex-1 truncate rounded-full border border-[#DCEBF7] bg-[#F3F8FD] px-3 text-xs font-bold text-[#0F2942] outline-none focus:border-[#0284C7] dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
                  >
                    {legs.map((leg) => {
                      const hasCustom = Boolean(
                        leg.customRoute &&
                          (leg.customRoute.waypoints.length > 0 ||
                            leg.customRoute.mode === 'freehand')
                      );
                      return (
                        <option key={leg.legKey} value={leg.index}>
                          {hasCustom ? '★ ' : ''}Chặng {leg.index + 1} → {leg.index + 2} (
                          {leg.from.name} → {leg.to.name})
                        </option>
                      );
                    })}
                  </select>

                  <button
                    type="button"
                    onClick={() => setIsEditingCustomRoute(false)}
                    className="btn-tactile inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#0284C7] px-3.5 text-xs font-bold text-white shadow-xs hover:bg-[#0369A1]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Xong</span>
                  </button>
                </div>

                {/* Row 2: Draw mode toggle (Bám đường bộ / Vẽ tự do) + Undo + Reset leg */}
                {activeLeg && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center rounded-full border border-[#DCEBF7] bg-[#F3F8FD] p-0.5 dark:border-[#1E3A5F] dark:bg-[#16304F]">
                      <button
                        type="button"
                        onClick={() => setCustomLegMode(activeLeg.legKey, 'road')}
                        className={`relative rounded-full px-3 py-1 text-[11px] font-bold transition-colors duration-200 ${
                          activeLegMode === 'road'
                            ? 'text-white'
                            : 'text-[#4A657D] hover:text-[#0F2942] dark:text-[#94B2CC] dark:hover:text-[#EDF5FF]'
                        }`}
                      >
                        {activeLegMode === 'road' && (
                          <motion.span
                            layoutId="customLegDrawModeCapsule"
                            transition={springCrisp}
                            className="absolute inset-0 rounded-full bg-[#F97316] shadow-xs will-change-transform"
                          />
                        )}
                        <span className="relative z-10">Bám đường bộ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomLegMode(activeLeg.legKey, 'freehand')}
                        className={`relative rounded-full px-3 py-1 text-[11px] font-bold transition-colors duration-200 ${
                          activeLegMode === 'freehand'
                            ? 'text-white'
                            : 'text-[#4A657D] hover:text-[#0F2942] dark:text-[#94B2CC] dark:hover:text-[#EDF5FF]'
                        }`}
                      >
                        {activeLegMode === 'freehand' && (
                          <motion.span
                            layoutId="customLegDrawModeCapsule"
                            transition={springCrisp}
                            className="absolute inset-0 rounded-full bg-[#0284C7] shadow-xs will-change-transform"
                          />
                        )}
                        <span className="relative z-10">Vẽ tự do</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={activeLegWaypoints.length === 0}
                        onClick={() => undoCustomLegWaypoint(activeLeg.legKey)}
                        className="btn-tactile inline-flex items-center gap-1 rounded-full border border-[#DCEBF7] bg-white px-3 py-1 text-[11px] font-bold text-[#0F2942] hover:bg-[#F3F8FD] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF] dark:hover:bg-[#1E3A5F]"
                      >
                        <Undo2 className="h-3 w-3" />
                        <span>Hoàn tác</span>
                      </button>

                      <button
                        type="button"
                        disabled={!activeLegCustom}
                        onClick={() => resetCustomLegRoute(activeLeg.legKey)}
                        className="btn-tactile inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-[11px] font-bold text-[#EA580C] hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-orange-500/40 dark:bg-orange-500/15 dark:text-orange-300"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Đặt lại chặng này</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Row 3: Live leg distance + micro instructions */}
                {activeLeg && (
                  <div className="flex flex-wrap items-center justify-between gap-1 border-t border-[#DCEBF7] pt-2 text-[11px] text-[#4A657D] dark:border-[#1E3A5F] dark:text-[#94B2CC]">
                    <span>
                      Click bản đồ để thêm điểm uốn ({activeLegWaypoints.length}) · Kéo chấm để nắn
                      · Chuột phải để xóa
                    </span>
                    <span className="font-extrabold text-[#F97316]">
                      {
                        estimateEffectiveLegTravel(
                          activeLeg.from,
                          activeLeg.to,
                          tour.terrain,
                          tour.customRoutes
                        ).distanceKm
                      }{' '}
                      km
                    </span>
                  </div>
                )}
              </div>
            )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Click-to-add active helper banner */}
        {clickToAddMode && (
          <div className="anim-dropdown-in pointer-events-auto flex max-w-sm items-center justify-between gap-2.5 rounded-2xl border border-[#BAE6FD] bg-white/95 px-3.5 py-2.5 text-xs font-semibold text-[#0F2942] shadow-lg backdrop-blur-md dark:border-[#38BDF8]/40 dark:bg-[#11253E]/95 dark:text-[#EDF5FF]">
            <span>
              {isModalMapPickActive
                ? 'Nhấp vào bản đồ hoặc chọn ghim địa điểm nổi tiếng để khóa vị trí cho điểm dừng (nhấn Esc để quay lại).'
                : 'Nhấp vào vị trí bất kỳ trên bản đồ để mở biểu mẫu thêm điểm dừng (nhấn Esc để hủy).'}
            </span>
            {isModalMapPickActive && onCancelModalMapPick && (
              <button
                type="button"
                onClick={onCancelModalMapPick}
                className="btn-tactile shrink-0 rounded-full border border-[#DCEBF7] bg-[#F3F8FD] px-2.5 py-1 text-[11px] font-bold text-[#0369A1] hover:bg-[#E0F2FE] dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#38BDF8]"
              >
                Quay lại
              </button>
            )}
          </div>
        )}

        {/* Compact POI zoom hint only (busy errors handled inline inside the POI button) */}
        {showPois && !poiStatus.loading && poiStatus.zoomTooLow && (
          <div className="anim-dropdown-in inline-flex items-center gap-1.5 rounded-full border border-[#CFE4F5] bg-white/92 px-3 py-1.5 text-[11px] font-semibold text-[#0F2942] shadow-md backdrop-blur-md dark:border-[#1E3A5F] dark:bg-[#11253E]/92 dark:text-[#EDF5FF]">
            <Sparkles className="h-3.5 w-3.5 text-[#F59E0B]" />
            <span>Phóng to thêm (zoom ≥ {FAMOUS_POI_MIN_ZOOM}) để xem địa điểm nổi tiếng</span>
          </div>
        )}

        {/* OSRM Fallback subtle badge */}
        {osrmFallbackNotice && (
          <div
            data-testid="osrm-fallback-badge"
            className="anim-dropdown-in inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/60 bg-[#FEF3C7]/95 px-3 py-1.5 text-[11px] font-semibold text-[#92400E] shadow-md backdrop-blur-md dark:border-amber-500/50 dark:bg-[#11253E]/95 dark:text-amber-200"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#D97706] dark:text-amber-300" />
            <span>{osrmFallbackNotice} — đang nối thẳng dự phòng.</span>
          </div>
        )}
      </div>

      {/* Top-right floating Map Mode Switcher with layoutId="mapTileModeCapsule" */}
      <div
        role="group"
        aria-label="Chế độ bản đồ Google Maps"
        className="absolute top-3 right-3 z-[1000] flex items-center gap-0.5 rounded-full border border-[#CFE4F5] bg-white/92 p-1 shadow-md backdrop-blur-md dark:border-[#1E3A5F] dark:bg-[#11253E]/92"
      >
        <button
          type="button"
          onClick={() => setTileLayerId('roadmap')}
          className={`relative inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition-colors duration-200 active:scale-95 ${
            tileLayerId === 'roadmap'
              ? 'text-white'
              : 'text-[#0F2942] hover:text-[#0369A1] dark:text-[#EDF5FF] dark:hover:text-[#38BDF8]'
          }`}
        >
          {tileLayerId === 'roadmap' && (
            <motion.span
              layoutId="mapTileModeCapsule"
              transition={springCrisp}
              className="absolute inset-0 rounded-full bg-[#0284C7] shadow-xs will-change-transform"
            />
          )}
          <MapIcon className="relative z-10 h-3.5 w-3.5" />
          <span className="relative z-10">Đường phố</span>
        </button>
        <button
          type="button"
          onClick={() => setTileLayerId('hybrid')}
          className={`relative inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition-colors duration-200 active:scale-95 ${
            tileLayerId === 'hybrid'
              ? 'text-white'
              : 'text-[#0F2942] hover:text-[#0369A1] dark:text-[#EDF5FF] dark:hover:text-[#38BDF8]'
          }`}
        >
          {tileLayerId === 'hybrid' && (
            <motion.span
              layoutId="mapTileModeCapsule"
              transition={springCrisp}
              className="absolute inset-0 rounded-full bg-[#0369A1] shadow-xs will-change-transform"
            />
          )}
          <Satellite className="relative z-10 h-3.5 w-3.5" />
          <span className="relative z-10">Vệ tinh</span>
        </button>
      </div>

      {/* Bottom-left Legend & Route Pill — Syncs Light/Dark Glassmorphism with RollingNumber */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-[1000] hidden flex-wrap items-center gap-2.5 rounded-full border border-[#CFE4F5] bg-white/92 px-3.5 py-1.5 text-[11px] text-[#0F2942] shadow-md backdrop-blur-md sm:flex dark:border-[#1E3A5F] dark:bg-[#11253E]/92 dark:text-[#EDF5FF]">
        <span data-testid="map-route-summary" className="font-bold text-[#0F2942] dark:text-[#EDF5FF]">
          {activeDay ? (
            <>
              Ngày {activeDay.dayNumber}: {stops.length} điểm ·{' '}
              <span
                className={
                  dayRouteTotals.customLegsCount > 0
                    ? 'text-[#F97316]'
                    : dayRouteTotals.osrmDefaultCount > 0
                    ? 'text-[#0369A1] dark:text-[#38BDF8]'
                    : 'text-[#0284C7] dark:text-[#38BDF8]'
                }
              >
                <RollingNumber value={dayRouteTotals.totalKm} format={(v) => `${v} km`} />
                {dayRouteTotals.totalMin > 0
                  ? ` · ~${formatDuration(dayRouteTotals.totalMin)}`
                  : ''}
                {dayRouteTotals.customLegsCount > 0
                  ? ` (${dayRouteTotals.customLegsCount} chặng tùy chỉnh)`
                  : ''}
              </span>
            </>
          ) : (
            'Chưa có ngày lịch trình'
          )}
        </span>
        <span className="h-3.5 w-px bg-[#DCEBF7] dark:bg-[#1E3A5F]" />
        <div className="flex items-center gap-2.5">
          {(Object.keys(CATEGORY_META) as StopCategory[]).map((cat) => (
            <span
              key={cat}
              className="inline-flex items-center gap-1 font-medium text-[#4A657D] dark:text-[#94B2CC]"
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
