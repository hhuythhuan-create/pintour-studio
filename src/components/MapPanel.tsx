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
  Crosshair,
  ExternalLink,
  Loader2,
  Map as MapIcon,
  Maximize2,
  Navigation,
  Pencil,
  Plus,
  Route,
  Satellite,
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
  type OsrmRouteResult,
} from '../utils/geo';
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
