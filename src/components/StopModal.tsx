import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Crosshair,
  ExternalLink,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { BookingStatus, Stop, StopCategory } from '../types/tour';
import { BOOKING_STATUS_META, CATEGORY_META } from '../utils/constants';
import {
  buildExactCoordsGoogleMapsUrl,
  reverseGeocodeNominatimVN,
  searchPlacesOnlineVN,
  type OnlinePlaceSuggestion,
} from '../utils/geo';
import { fetchNearestNamedPoi } from '../utils/overpass';
import { backdropTransition, modalPanelVariants } from '../utils/motion';
import { MorphActionButton } from './MotionPrimitives';
import type { PlaceSelectionPayload } from './Map/PlaceSearchBar';

export interface SyncedLocation {
  placeName: string;
  address: string;
  lat: number;
  lng: number;
  mapUrl: string;
  sourceLabel?: string;
}

export interface StopScheduleDraft {
  name: string;
  category: StopCategory;
  startTime: string;
  durationMin: number;
  estimatedCostPerPax: number;
  bookingStatus: BookingStatus;
  notes: string;
  tips: string;
}

interface StopModalProps {
  open: boolean;
  mode: 'add' | 'edit';
  mapCenter: { lat: number; lng: number };
  initialStop?: Stop | null;
  initialCoords?: { lat: number; lng: number } | null;
  initialPlace?: PlaceSelectionPayload | null;
  restoredDraft?: StopScheduleDraft | null;
  restoredLocation?: SyncedLocation | null;
  defaultStartTime?: string;
  onClose: () => void;
  onRequestMapPick: (draft: StopScheduleDraft, currentLocation: SyncedLocation | null) => void;
  onSave: (data: Omit<Stop, 'id'>) => void;
}

const DEFAULT_SCHEDULE: StopScheduleDraft = {
  name: '',
  category: 'attraction',
  startTime: '08:30',
  durationMin: 60,
  estimatedCostPerPax: 0,
  bookingStatus: 'unbooked',
  notes: '',
  tips: '',
};

type ReverseGeoState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; detail: string }
  | { status: 'error'; message: string };

function formatDistanceLabel(km: number): string {
  if (!Number.isFinite(km)) return '';
  if (km < 0.1) return '< 100 m';
  if (km < 1) return `~${Math.round(km * 1000)} m`;
  return `~${km.toFixed(1)} km`;
}

function getSourceLabel(source: PlaceSelectionPayload['source']): string {
  if (source === 'poi') return 'Địa điểm nổi tiếng';
  if (source === 'wikipedia') return 'Wikipedia VN';
  if (source === 'arcgis' || source === 'nominatim') return 'Tìm kiếm trực tuyến';
  return 'Bản đồ';
}

export const StopModal: React.FC<StopModalProps> = ({
  open,
  mode,
  mapCenter,
  initialStop,
  initialCoords,
  initialPlace,
  restoredDraft,
  restoredLocation,
  defaultStartTime,
  onClose,
  onRequestMapPick,
  onSave,
}) => {
  const [schedule, setSchedule] = useState<StopScheduleDraft>(DEFAULT_SCHEDULE);
  const [selectedLocation, setSelectedLocation] = useState<SyncedLocation | null>(null);
  const [isPickingLocation, setIsPickingLocation] = useState<boolean>(true);
  const [reverseGeo, setReverseGeo] = useState<ReverseGeoState>({ status: 'idle' });

  // Inline 3-source online search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<OnlinePlaceSuggestion[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const touchedFieldsRef = useRef<Set<keyof StopScheduleDraft>>(new Set());
  const enrichAbortRef = useRef<AbortController | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const updateScheduleField = <K extends keyof StopScheduleDraft>(
    key: K,
    value: StopScheduleDraft[K]
  ) => {
    touchedFieldsRef.current.add(key);
    setSchedule((prev) => ({ ...prev, [key]: value }));
  };

  // Close modal on Escape key
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Cleanup any in-flight reverse geocode on unmount or close
  useEffect(() => {
    if (!open && enrichAbortRef.current) {
      enrichAbortRef.current.abort();
      enrichAbortRef.current = null;
    }
  }, [open]);

  // Initialize modal state cleanly whenever opened
  useEffect(() => {
    if (!open) return;

    if (enrichAbortRef.current) {
      enrichAbortRef.current.abort();
      enrichAbortRef.current = null;
    }

    setSearchQuery('');
    setSearchResults([]);
    setSearchError(null);
    setSearchLoading(false);
    setReverseGeo({ status: 'idle' });
    touchedFieldsRef.current = new Set();

    // Helper: decide whether display name should auto-update to a newly picked place
    const shouldReplaceDisplayName = (
      existingName: string,
      prevLoc: SyncedLocation | null | undefined
    ): boolean => {
      const trimmed = existingName.trim();
      if (!trimmed) return true;
      if (prevLoc && trimmed === prevLoc.placeName.trim()) return true;
      return false;
    };

    // Case 1: User picked a coordinate directly on the map (standalone or returning from "Chấm trực tiếp trên bản đồ")
    if (initialCoords) {
      const latFixed = Number(initialCoords.lat.toFixed(6));
      const lngFixed = Number(initialCoords.lng.toFixed(6));
      const exactMapUrl = buildExactCoordsGoogleMapsUrl(latFixed, lngFixed);

      const baseSchedule: StopScheduleDraft = restoredDraft
        ? { ...restoredDraft }
        : mode === 'edit' && initialStop
        ? {
            name: initialStop.name,
            category: initialStop.category,
            startTime: initialStop.startTime,
            durationMin: initialStop.durationMin,
            estimatedCostPerPax: initialStop.estimatedCostPerPax,
            bookingStatus: initialStop.bookingStatus,
            notes: initialStop.notes,
            tips: initialStop.tips ?? '',
          }
        : {
            ...DEFAULT_SCHEDULE,
            startTime: defaultStartTime ?? '08:30',
          };

      const prevLoc =
        restoredLocation ??
        (mode === 'edit' && initialStop
          ? {
              placeName: initialStop.name,
              address: initialStop.address,
              lat: initialStop.lat,
              lng: initialStop.lng,
              mapUrl: buildExactCoordsGoogleMapsUrl(initialStop.lat, initialStop.lng),
            }
          : null);

      setSchedule(baseSchedule);
      setSelectedLocation({
        placeName: 'Đang xác định địa danh...',
        address: '',
        lat: latFixed,
        lng: lngFixed,
        mapUrl: exactMapUrl,
        sourceLabel: 'Chấm trên bản đồ',
      });
      setIsPickingLocation(false);

      const controller = new AbortController();
      enrichAbortRef.current = controller;
      setReverseGeo({ status: 'loading' });

      Promise.all([
        reverseGeocodeNominatimVN(latFixed, lngFixed, controller.signal),
        fetchNearestNamedPoi(latFixed, lngFixed, 150, controller.signal),
      ]).then(([nomRes, nearPoi]) => {
        if (controller.signal.aborted) return;

        const nomData = nomRes.ok ? nomRes.data : undefined;
        if (!nomData && !nearPoi) {
          setSelectedLocation((prev) =>
            prev
              ? {
                  ...prev,
                  placeName: 'Vị trí đã chọn trên bản đồ',
                  address: 'Theo tọa độ bản đồ',
                }
              : prev
          );
          setReverseGeo({
            status: 'error',
            message:
              'Không thể lấy tên đường tự động — vị trí bản đồ vẫn đã được khóa chính xác, bạn hãy đặt tên hiển thị bên dưới.',
          });
          return;
        }

        const useNearPoiPrimary = Boolean(nearPoi && (!nomData || !nomData.hasSpecificPoiName));
        const resolvedName = useNearPoiPrimary
          ? nearPoi!.name
          : nomData?.name || nearPoi?.name || 'Vị trí đã chọn trên bản đồ';
        const resolvedAddress = nomData?.address || nearPoi?.address || 'Theo tọa độ bản đồ';
        const resolvedCategory = useNearPoiPrimary
          ? nearPoi!.category
          : nomData?.category ?? nearPoi?.category ?? 'attraction';
        const resolvedDuration = useNearPoiPrimary
          ? nearPoi!.durationMin
          : nomData?.durationMin ?? nearPoi?.durationMin ?? 60;
        const resolvedTips = nomData?.tips || nearPoi?.tips;
        const resolvedNotes = useNearPoiPrimary
          ? nearPoi?.notes || nomData?.notes
          : nomData?.notes || nearPoi?.notes;

        setSelectedLocation({
          placeName: resolvedName,
          address: resolvedAddress,
          lat: latFixed,
          lng: lngFixed,
          mapUrl: exactMapUrl,
          sourceLabel: useNearPoiPrimary ? 'Địa điểm gần điểm chấm' : 'Chấm trên bản đồ',
        });

        const touched = touchedFieldsRef.current;
        setSchedule((prev) => ({
          ...prev,
          name: touched.has('name')
            ? prev.name
            : shouldReplaceDisplayName(prev.name, prevLoc) || mode === 'add'
            ? resolvedName
            : prev.name,
          category:
            mode === 'add' && !restoredDraft && !touched.has('category')
              ? resolvedCategory
              : prev.category,
          durationMin:
            mode === 'add' && !restoredDraft && !touched.has('durationMin')
              ? resolvedDuration
              : prev.durationMin,
          tips: !touched.has('tips') && !prev.tips.trim() && resolvedTips ? resolvedTips : prev.tips,
          notes:
            !touched.has('notes') && !prev.notes.trim() && resolvedNotes
              ? resolvedNotes
              : prev.notes,
        }));

        setReverseGeo({
          status: 'success',
          detail: useNearPoiPrimary
            ? `Đã đồng bộ địa điểm gần nhất ("${nearPoi!.name}") theo tọa độ bản đồ.`
            : 'Đã đồng bộ tên địa danh và địa chỉ thật từ bản đồ.',
        });
      });

      return () => {
        controller.abort();
      };
    }

    // Case 2: User picked a real place from Famous POI pin or Map Search Bar
    if (initialPlace) {
      const latFixed = Number(initialPlace.lat.toFixed(6));
      const lngFixed = Number(initialPlace.lng.toFixed(6));
      const exactMapUrl = buildExactCoordsGoogleMapsUrl(latFixed, lngFixed);

      const prevLoc =
        restoredLocation ??
        (mode === 'edit' && initialStop
          ? {
              placeName: initialStop.name,
              address: initialStop.address,
              lat: initialStop.lat,
              lng: initialStop.lng,
              mapUrl: buildExactCoordsGoogleMapsUrl(initialStop.lat, initialStop.lng),
            }
          : null);

      const baseSchedule: StopScheduleDraft = restoredDraft
        ? {
            ...restoredDraft,
            name: shouldReplaceDisplayName(restoredDraft.name, prevLoc)
              ? initialPlace.name
              : restoredDraft.name,
            tips: restoredDraft.tips.trim() ? restoredDraft.tips : initialPlace.tips ?? '',
            notes: restoredDraft.notes.trim() ? restoredDraft.notes : initialPlace.notes ?? '',
          }
        : {
            ...DEFAULT_SCHEDULE,
            name: initialPlace.name,
            category: initialPlace.category,
            startTime: defaultStartTime ?? '08:30',
            durationMin: initialPlace.durationMin,
            estimatedCostPerPax: initialPlace.estimatedCostPerPax,
            tips: initialPlace.tips ?? '',
            notes: initialPlace.notes ?? '',
          };

      setSchedule(baseSchedule);
      setSelectedLocation({
        placeName: initialPlace.name,
        address: initialPlace.address,
        lat: latFixed,
        lng: lngFixed,
        mapUrl: exactMapUrl,
        sourceLabel: getSourceLabel(initialPlace.source),
      });
      setIsPickingLocation(false);

      // Silently enrich street address if Wikipedia/POI item lacked one
      if (!initialPlace.address.trim()) {
        const controller = new AbortController();
        enrichAbortRef.current = controller;
        setReverseGeo({ status: 'loading' });
        reverseGeocodeNominatimVN(latFixed, lngFixed, controller.signal).then((res) => {
          if (controller.signal.aborted) return;
          if (res.ok && res.data) {
            const d = res.data;
            setSelectedLocation((prev) =>
              prev ? { ...prev, address: d.address || prev.address } : prev
            );
            const touched = touchedFieldsRef.current;
            setSchedule((prev) => ({
              ...prev,
              tips: !touched.has('tips') && !prev.tips.trim() && d.tips ? d.tips : prev.tips,
            }));
            setReverseGeo({
              status: 'success',
              detail: 'Đã tự động bổ sung địa chỉ thật từ tọa độ địa điểm.',
            });
          } else {
            setReverseGeo({ status: 'idle' });
          }
        });
        return () => {
          controller.abort();
        };
      }
      return;
    }

    // Case 3: Cancelled map-pick session returning to modal with preserved draft + previous location
    if (restoredDraft) {
      setSchedule({ ...restoredDraft });
      setSelectedLocation(restoredLocation ?? null);
      setIsPickingLocation(!restoredLocation);
      return;
    }

    // Case 4: Editing an existing stop
    if (mode === 'edit' && initialStop) {
      const latFixed = Number(initialStop.lat.toFixed(6));
      const lngFixed = Number(initialStop.lng.toFixed(6));
      setSchedule({
        name: initialStop.name,
        category: initialStop.category,
        startTime: initialStop.startTime,
        durationMin: initialStop.durationMin,
        estimatedCostPerPax: initialStop.estimatedCostPerPax,
        bookingStatus: initialStop.bookingStatus,
        notes: initialStop.notes,
        tips: initialStop.tips ?? '',
      });
      setSelectedLocation({
        placeName: initialStop.name,
        address: initialStop.address,
        lat: latFixed,
        lng: lngFixed,
        mapUrl: buildExactCoordsGoogleMapsUrl(latFixed, lngFixed),
        sourceLabel: 'Vị trí hiện tại',
      });
      setIsPickingLocation(false);
      return;
    }

    // Case 5: Brand-new blank Add Stop -> location MUST start as null (no fake default coordinates)
    setSchedule({
      ...DEFAULT_SCHEDULE,
      startTime: defaultStartTime ?? '08:30',
    });
    setSelectedLocation(null);
    setIsPickingLocation(true);
  }, [
    open,
    mode,
    initialStop,
    initialCoords,
    initialPlace,
    restoredDraft,
    restoredLocation,
    defaultStartTime,
  ]);

  // Live 3-source online place search inside modal (ArcGIS + Nominatim VN + Wikipedia VN)
  useEffect(() => {
    if (!open || !isPickingLocation) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearchError(null);
      setSearchLoading(false);
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSearchResults([]);
      setSearchLoading(false);
      setSearchError('Thiết bị đang ngoại tuyến — hãy dùng nút "Chấm trực tiếp trên bản đồ".');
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
        setSearchResults(res.items);
        setSearchError(null);
      } else if (res.error !== 'aborted') {
        setSearchResults([]);
        setSearchError(res.error ?? 'Không thể kết nối tìm kiếm trực tuyến.');
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, isPickingLocation, searchQuery, mapCenter]);

  const handleSelectSearchSuggestion = (item: OnlinePlaceSuggestion) => {
    if (enrichAbortRef.current) {
      enrichAbortRef.current.abort();
      enrichAbortRef.current = null;
    }

    const latFixed = Number(item.lat.toFixed(6));
    const lngFixed = Number(item.lng.toFixed(6));
    const exactMapUrl = buildExactCoordsGoogleMapsUrl(latFixed, lngFixed);

    const nextLoc: SyncedLocation = {
      placeName: item.name,
      address: item.address,
      lat: latFixed,
      lng: lngFixed,
      mapUrl: exactMapUrl,
      sourceLabel: item.source === 'wikipedia' ? 'Wikipedia VN' : 'Tìm kiếm trực tuyến',
    };

    setSelectedLocation(nextLoc);
    setIsPickingLocation(false);
    setSearchQuery('');
    setSearchResults([]);
    setSearchError(null);

    // Sync itinerary display name & helpful defaults from the picked place (user can still customize below)
    const touched = touchedFieldsRef.current;
    setSchedule((prev) => ({
      ...prev,
      name: item.name,
      category: mode === 'add' && !touched.has('category') ? item.category : prev.category,
      durationMin:
        mode === 'add' && !touched.has('durationMin') ? item.durationMin : prev.durationMin,
      notes:
        !touched.has('notes') && !prev.notes.trim() && item.description
          ? `${item.description}.`
          : prev.notes,
    }));

    // If result had no street address (e.g. Wikipedia landmark), silently enrich address from real coords
    if (!item.address.trim()) {
      const controller = new AbortController();
      enrichAbortRef.current = controller;
      setReverseGeo({ status: 'loading' });
      reverseGeocodeNominatimVN(latFixed, lngFixed, controller.signal).then((res) => {
        if (controller.signal.aborted) return;
        if (res.ok && res.data) {
          const d = res.data;
          setSelectedLocation((prev) =>
            prev && prev.lat === latFixed && prev.lng === lngFixed
              ? { ...prev, address: d.address || prev.address }
              : prev
          );
          setReverseGeo({
            status: 'success',
            detail: 'Đã tự động bổ sung địa chỉ thật theo tọa độ địa điểm.',
          });
        } else {
          setReverseGeo({ status: 'idle' });
        }
      });
    } else {
      setReverseGeo({
        status: 'success',
        detail: 'Đã đồng bộ vị trí chính xác từ kết quả tìm kiếm trực tuyến.',
      });
    }
  };

  const canSave = Boolean(
    selectedLocation &&
      Number.isFinite(selectedLocation.lat) &&
      Number.isFinite(selectedLocation.lng) &&
      schedule.name.trim().length > 0
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLocation || !schedule.name.trim()) return;

    const exactMapUrl = buildExactCoordsGoogleMapsUrl(selectedLocation.lat, selectedLocation.lng);

    onSave({
      name: schedule.name.trim(),
      category: schedule.category,
      address: selectedLocation.address.trim(),
      lat: selectedLocation.lat,
      lng: selectedLocation.lng,
      startTime: schedule.startTime,
      durationMin: Math.max(5, Number(schedule.durationMin) || 30),
      estimatedCostPerPax: Math.max(0, Number(schedule.estimatedCostPerPax) || 0),
      bookingStatus: schedule.bookingStatus,
      notes: schedule.notes.trim(),
      tips: schedule.tips.trim() || undefined,
      mapUrl: exactMapUrl,
    });
    onClose();
  };

  const modalContent = (
    <AnimatePresence>
      {open && (
        <motion.div
          key="stop-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={backdropTransition}
          className="no-print fixed inset-0 z-[2000] flex items-center justify-center bg-[#0B192C]/60 p-3 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="stop-modal-title"
          onClick={onClose}
        >
          <motion.div
            variants={modalPanelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#DCEBF7] bg-white shadow-2xl will-change-transform dark:border-[#1E3A5F] dark:bg-[#11253E]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sticky Header */}
            <div className="shrink-0 border-b border-[#DCEBF7] bg-[#F3F8FD] px-5 py-3.5 dark:border-[#1E3A5F] dark:bg-[#16304F]">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0284C7] dark:bg-[#0284C7]/20 dark:text-[#38BDF8]">
                    <MapPin className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h2
                      id="stop-modal-title"
                      className="text-base font-extrabold text-[#0F2942] dark:text-[#EDF5FF]"
                    >
                      {mode === 'edit' ? 'Chỉnh sửa điểm dừng' : 'Thêm điểm dừng mới'}
                    </h2>
                    <p className="text-[11px] font-medium text-[#4A657D] dark:text-[#94B2CC]">
                      Chọn vị trí từ tìm kiếm trực tuyến hoặc chấm trực tiếp trên bản đồ để đồng bộ tọa độ chính xác 100%.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Đóng biểu mẫu"
                  className="rounded-full p-1.5 text-[#4A657D] transition-colors hover:bg-[#E0F2FE] hover:text-[#0F2942] dark:text-[#94B2CC] dark:hover:bg-[#1E3A5F] dark:hover:text-[#EDF5FF]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Form wraps scrollable body + pinned footer */}
            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
              {/* Scrollable Body */}
              <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto p-5">
                {/* STEP 1: Mandatory Map-Synced Location Block */}
                <section className="rounded-2xl border border-[#BAE6FD] bg-[#F3F8FD] p-3.5 dark:border-[#1E3A5F] dark:bg-[#16304F]/85">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-extrabold text-[#0F2942] dark:text-[#EDF5FF]">
                        Vị trí trên bản đồ <span className="text-[#F97316]">*</span>
                      </span>
                      {selectedLocation && !isPickingLocation && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E0F2FE] px-2 py-0.5 text-[10px] font-bold text-[#0369A1] dark:bg-[#0284C7]/25 dark:text-[#38BDF8]">
                          <CheckCircle2 className="h-3 w-3" />
                          Đã đồng bộ
                        </span>
                      )}
                    </div>

                    {selectedLocation && !isPickingLocation && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsPickingLocation(true);
                          window.setTimeout(() => searchInputRef.current?.focus(), 40);
                        }}
                        className="btn-tactile inline-flex items-center gap-1 rounded-full border border-[#BAE6FD] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0369A1] hover:bg-[#E0F2FE] dark:border-[#1E3A5F] dark:bg-[#11253E] dark:text-[#38BDF8] dark:hover:bg-[#1E3A5F]"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Đổi vị trí</span>
                      </button>
                    )}

                    {selectedLocation && isPickingLocation && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsPickingLocation(false);
                          setSearchQuery('');
                          setSearchResults([]);
                          setSearchError(null);
                        }}
                        className="text-[11px] font-bold text-[#4A657D] hover:text-[#0F2942] dark:text-[#94B2CC] dark:hover:text-[#EDF5FF]"
                      >
                        Giữ vị trí đã chọn
                      </button>
                    )}
                  </div>

                  {/* Mode A: Locked Read-Only Synced Location Card */}
                  {selectedLocation && !isPickingLocation ? (
                    <div
                      data-testid="synced-location-card"
                      className="rounded-xl border border-[#DCEBF7] bg-white p-3 shadow-xs dark:border-[#1E3A5F] dark:bg-[#11253E]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0284C7] dark:text-[#38BDF8]" />
                            <span className="truncate text-sm font-extrabold text-[#0F2942] dark:text-[#EDF5FF]">
                              {selectedLocation.placeName}
                            </span>
                          </div>
                          <p className="mt-1 pl-5 text-xs leading-relaxed text-[#4A657D] dark:text-[#94B2CC]">
                            {selectedLocation.address
                              ? selectedLocation.address
                              : reverseGeo.status === 'loading'
                              ? 'Đang lấy địa chỉ chi tiết...'
                              : 'Theo tọa độ bản đồ'}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <MorphActionButton
                            onClick={() => {
                              if (navigator.clipboard?.writeText) {
                                navigator.clipboard
                                  .writeText(selectedLocation.mapUrl)
                                  .catch(() => undefined);
                              }
                            }}
                            autoDoneMs={1500}
                            title="Sao chép liên kết Google Maps theo tọa độ thật"
                            idleIcon={<Copy className="h-3 w-3" />}
                            doneIcon={<Check className="h-3 w-3" />}
                            idleLabel="Copy link Maps"
                            doneLabel="Đã chép"
                            className="inline-flex items-center gap-1 rounded-full border border-[#DCEBF7] bg-[#F3F8FD] px-2.5 py-1 text-[11px] font-bold text-[#0369A1] hover:bg-[#E0F2FE] dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#38BDF8]"
                            doneClassName="inline-flex items-center gap-1 rounded-full border border-[#0284C7] bg-[#0284C7] px-2.5 py-1 text-[11px] font-bold text-white"
                          />
                          <a
                            href={selectedLocation.mapUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Mở vị trí này trên Google Maps"
                            className="inline-flex items-center gap-1 rounded-full border border-[#DCEBF7] bg-[#F3F8FD] px-2.5 py-1 text-[11px] font-bold text-[#0369A1] transition-colors hover:bg-[#E0F2FE] dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#38BDF8]"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>Mở</span>
                          </a>
                        </div>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#DCEBF7]/75 pt-2 pl-5 text-[11px] dark:border-[#1E3A5F]">
                        <span className="font-mono font-semibold tabular-nums text-[#4A657D] dark:text-[#94B2CC]">
                          Tọa độ khóa: {selectedLocation.lat.toFixed(5)},{' '}
                          {selectedLocation.lng.toFixed(5)}
                        </span>
                        {selectedLocation.sourceLabel && (
                          <span className="rounded-full bg-[#F3F8FD] px-2 py-0.5 text-[10px] font-semibold text-[#4A657D] dark:bg-[#16304F] dark:text-[#94B2CC]">
                            {selectedLocation.sourceLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    /* Mode B: Location Picker (Inline 3-Source Online Search + Pick Directly on Map) */
                    <div className="space-y-2.5">
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <div className="relative flex-1">
                          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#0284C7] dark:text-[#38BDF8]" />
                          <input
                            ref={searchInputRef}
                            type="text"
                            autoFocus
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Tìm địa điểm trực tuyến (VD: Núi Bà Đen, Cầu Rồng, Chợ Bến Thành)..."
                            aria-label="Tìm kiếm địa điểm trực tuyến để đồng bộ bản đồ"
                            className="w-full rounded-xl border border-[#BAE6FD] bg-white py-2 pr-8 pl-9 text-xs font-medium text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#11253E] dark:text-[#EDF5FF] dark:focus:border-[#38BDF8]"
                          />
                          {searchLoading ? (
                            <Loader2 className="absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[#0284C7] dark:text-[#38BDF8]" />
                          ) : (
                            searchQuery && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSearchQuery('');
                                  setSearchResults([]);
                                  setSearchError(null);
                                }}
                                aria-label="Xóa từ khóa tìm kiếm"
                                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-0.5 text-[#4A657D] hover:bg-[#E0F2FE] hover:text-[#0F2942] dark:text-[#94B2CC] dark:hover:bg-[#1E3A5F]"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onRequestMapPick(schedule, selectedLocation)}
                          className="btn-tactile inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0284C7] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#0369A1]"
                        >
                          <Crosshair className="h-3.5 w-3.5" />
                          <span>Chấm trực tiếp trên bản đồ</span>
                        </button>
                      </div>

                      {/* Live Online Search Results */}
                      {searchQuery.trim().length === 1 && (
                        <p className="px-1 text-[11px] text-[#4A657D] dark:text-[#94B2CC]">
                          Nhập ít nhất 2 ký tự để tìm kiếm trực tuyến...
                        </p>
                      )}

                      {searchError && (
                        <div className="flex items-start gap-1.5 rounded-xl border border-[#F59E0B]/50 bg-[#FEF3C7] px-3 py-2 text-[11px] font-semibold text-[#92400E] dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706] dark:text-amber-300" />
                          <span>{searchError}</span>
                        </div>
                      )}

                      {searchQuery.trim().length >= 2 &&
                        !searchLoading &&
                        !searchError &&
                        searchResults.length === 0 && (
                          <div className="rounded-xl border border-dashed border-[#DCEBF7] bg-white/80 px-3 py-2.5 text-xs text-[#4A657D] dark:border-[#1E3A5F] dark:bg-[#11253E]/60 dark:text-[#94B2CC]">
                            Không tìm thấy địa điểm khớp &ldquo;{searchQuery.trim()}&rdquo;. Bạn có
                            thể thử từ khóa khác kèm tỉnh/thành hoặc bấm{' '}
                            <strong className="text-[#0369A1] dark:text-[#38BDF8]">
                              Chấm trực tiếp trên bản đồ
                            </strong>
                            .
                          </div>
                        )}

                      {searchResults.length > 0 && (
                        <div
                          data-testid="modal-location-results"
                          className="custom-scrollbar max-h-52 space-y-1 overflow-y-auto rounded-xl border border-[#DCEBF7] bg-white p-1.5 shadow-sm dark:border-[#1E3A5F] dark:bg-[#11253E]"
                        >
                          {searchResults.map((item) => {
                            const catMeta = CATEGORY_META[item.category];
                            const dist = formatDistanceLabel(item.distanceKm);
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => handleSelectSearchSuggestion(item)}
                                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[#E0F2FE]/70 dark:hover:bg-[#16304F]"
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
                                  <div className="mt-0.5 truncate pl-4 text-[11px] text-[#4A657D] dark:text-[#94B2CC]">
                                    {item.address
                                      ? `${item.address}${dist ? ' · ' : ''}`
                                      : item.description
                                      ? `${item.description}${dist ? ' · ' : ''}`
                                      : ''}
                                    {dist && (
                                      <span className="font-bold text-[#0369A1] dark:text-[#38BDF8]">
                                        {dist}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <span className="shrink-0 rounded-full bg-[#E0F2FE] px-2.5 py-1 text-[10px] font-bold text-[#0369A1] dark:bg-[#0284C7]/25 dark:text-[#38BDF8]">
                                  Chọn
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Non-blocking Reverse Geocoding status indicator */}
                  {reverseGeo.status === 'loading' && (
                    <div
                      data-testid="reverse-geo-loading"
                      className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0369A1] dark:text-[#38BDF8]"
                    >
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>Đang tự động lấy tên &amp; địa chỉ thật từ bản đồ...</span>
                    </div>
                  )}
                  {reverseGeo.status === 'success' && (
                    <div
                      data-testid="reverse-geo-success"
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0284C7] dark:text-[#38BDF8]"
                    >
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      <span>{reverseGeo.detail}</span>
                    </div>
                  )}
                  {reverseGeo.status === 'error' && (
                    <div
                      data-testid="reverse-geo-error"
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#B45309] dark:text-amber-300"
                    >
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      <span>{reverseGeo.message}</span>
                    </div>
                  )}
                </section>

                {/* STEP 2: Itinerary Schedule Details (Freely customizable without changing real coordinates) */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="stop-display-name"
                      className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]"
                    >
                      Tên hiển thị trong lịch trình <span className="text-[#F97316]">*</span>
                    </label>
                    <input
                      id="stop-display-name"
                      type="text"
                      required
                      value={schedule.name}
                      onChange={(e) => updateScheduleField('name', e.target.value)}
                      placeholder="Tự điền theo vị trí đã chọn — có thể rút gọn nếu muốn"
                      className="w-full rounded-xl border border-[#DCEBF7] bg-white px-3 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF] dark:focus:border-[#38BDF8]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="stop-category"
                      className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]"
                    >
                      Phân loại
                    </label>
                    <select
                      id="stop-category"
                      value={schedule.category}
                      onChange={(e) =>
                        updateScheduleField('category', e.target.value as StopCategory)
                      }
                      className="w-full rounded-xl border border-[#DCEBF7] bg-white px-3 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF] dark:focus:border-[#38BDF8]"
                    >
                      {(Object.keys(CATEGORY_META) as StopCategory[]).map((cat) => (
                        <option key={cat} value={cat}>
                          {CATEGORY_META[cat].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Time / Duration / Cost / Booking Status */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label
                      htmlFor="stop-start-time"
                      className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]"
                    >
                      Giờ bắt đầu
                    </label>
                    <input
                      id="stop-start-time"
                      type="time"
                      value={schedule.startTime}
                      onChange={(e) => updateScheduleField('startTime', e.target.value)}
                      className="w-full rounded-xl border border-[#DCEBF7] bg-white px-2.5 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="stop-duration"
                      className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]"
                    >
                      Thời lượng (phút)
                    </label>
                    <input
                      id="stop-duration"
                      type="number"
                      min={5}
                      step={5}
                      value={schedule.durationMin}
                      onChange={(e) => updateScheduleField('durationMin', Number(e.target.value))}
                      className="w-full rounded-xl border border-[#DCEBF7] bg-white px-2.5 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="stop-cost"
                      className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]"
                    >
                      Chi phí / khách (VNĐ)
                    </label>
                    <input
                      id="stop-cost"
                      type="number"
                      min={0}
                      step={10000}
                      value={schedule.estimatedCostPerPax}
                      onChange={(e) =>
                        updateScheduleField('estimatedCostPerPax', Number(e.target.value))
                      }
                      className="w-full rounded-xl border border-[#DCEBF7] bg-white px-2.5 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="stop-booking-status"
                      className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]"
                    >
                      Đặt dịch vụ
                    </label>
                    <select
                      id="stop-booking-status"
                      value={schedule.bookingStatus}
                      onChange={(e) =>
                        updateScheduleField('bookingStatus', e.target.value as BookingStatus)
                      }
                      className="w-full rounded-xl border border-[#DCEBF7] bg-white px-2.5 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
                    >
                      {(Object.keys(BOOKING_STATUS_META) as BookingStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {BOOKING_STATUS_META[st].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label
                    htmlFor="stop-notes"
                    className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]"
                  >
                    Ghi chú lịch trình
                  </label>
                  <textarea
                    id="stop-notes"
                    rows={2}
                    value={schedule.notes}
                    onChange={(e) => updateScheduleField('notes', e.target.value)}
                    placeholder="Nội dung tham quan, hoạt động chính, điểm tập trung..."
                    className="w-full rounded-xl border border-[#DCEBF7] bg-white px-3 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
                  />
                </div>

                {/* Tips */}
                <div>
                  <label
                    htmlFor="stop-tips"
                    className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]"
                  >
                    Mẹo &amp; Lưu ý (giờ mở cửa, trang phục, món nên thử)
                  </label>
                  <input
                    id="stop-tips"
                    type="text"
                    value={schedule.tips}
                    onChange={(e) => updateScheduleField('tips', e.target.value)}
                    placeholder="VD: Giờ mở cửa 7:00–17:30, mang giày thể thao..."
                    className="w-full rounded-xl border border-[#DCEBF7] bg-white px-3 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
                  />
                </div>
              </div>

              {/* Pinned Footer — disables Save until a map-synced location is chosen */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-t border-[#DCEBF7] bg-[#F3F8FD] px-5 py-3.5 dark:border-[#1E3A5F] dark:bg-[#16304F]">
                <div className="min-w-0 flex-1">
                  {!selectedLocation && (
                    <p
                      data-testid="location-required-hint"
                      className="flex items-center gap-1.5 text-[11px] font-semibold text-[#B45309] dark:text-amber-300"
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                      <span>
                        Vui lòng chọn địa điểm từ kết quả tìm kiếm hoặc bản đồ để đồng bộ vị trí
                      </span>
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="btn-tactile rounded-full border border-[#DCEBF7] bg-white px-4 py-2 text-xs font-bold text-[#4A657D] hover:bg-[#E0F2FE] hover:text-[#0F2942] dark:border-[#1E3A5F] dark:bg-[#11253E] dark:text-[#94B2CC] dark:hover:bg-[#1E3A5F]"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={!canSave}
                    className="btn-tactile rounded-full bg-[#0284C7] px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#0369A1] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {mode === 'edit' ? 'Lưu thay đổi' : 'Thêm vào lịch trình'}
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return createPortal(modalContent, document.body);
};
