import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { BookingStatus, PlacePreset, Stop, StopCategory } from '../types/tour';
import { BOOKING_STATUS_META, CATEGORY_META } from '../utils/constants';
import { PLACE_PRESETS } from '../data/placePresets';
import {
  buildExactCoordsGoogleMapsUrl,
  buildGoogleMapsUrl,
  parseGoogleMapsUrl,
  reverseGeocodeNominatimVN,
} from '../utils/geo';
import { fetchNearestNamedPoi } from '../utils/overpass';
import { backdropTransition, modalPanelVariants } from '../utils/motion';
import { MorphActionButton } from './MotionPrimitives';
import type { PlaceSelectionPayload } from './Map/PlaceSearchBar';

interface StopModalProps {
  open: boolean;
  mode: 'add' | 'edit';
  tourDestination: string;
  initialStop?: Stop | null;
  initialCoords?: { lat: number; lng: number } | null;
  initialPlace?: PlaceSelectionPayload | null;
  defaultStartTime?: string;
  onClose: () => void;
  onSave: (data: Omit<Stop, 'id'>) => void;
}

const DEFAULT_FORM: Omit<Stop, 'id'> = {
  name: '',
  category: 'attraction',
  address: '',
  lat: 11.9404,
  lng: 108.4426,
  startTime: '08:30',
  durationMin: 60,
  estimatedCostPerPax: 0,
  bookingStatus: 'unbooked',
  notes: '',
  tips: '',
  mapUrl: '',
};

type ReverseGeoState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; detail?: string }
  | { status: 'error'; message: string };

type LinkPasteStatus =
  | { status: 'idle' }
  | { status: 'success'; message: string }
  | { status: 'error'; message: string };

export const StopModal: React.FC<StopModalProps> = ({
  open,
  mode,
  tourDestination,
  initialStop,
  initialCoords,
  initialPlace,
  defaultStartTime,
  onClose,
  onSave,
}) => {
  const [form, setForm] = useState<Omit<Stop, 'id'>>(DEFAULT_FORM);
  const [presetQuery, setPresetQuery] = useState('');
  const [showPresets, setShowPresets] = useState(false);
  const [reverseGeo, setReverseGeo] = useState<ReverseGeoState>({ status: 'idle' });
  const [quickLinkInput, setQuickLinkInput] = useState('');
  const [linkPasteStatus, setLinkPasteStatus] = useState<LinkPasteStatus>({ status: 'idle' });
  const touchedFieldsRef = useRef<Set<keyof Omit<Stop, 'id'>>>(new Set());

  const updateField = <K extends keyof Omit<Stop, 'id'>>(
    key: K,
    value: Omit<Stop, 'id'>[K]
  ) => {
    touchedFieldsRef.current.add(key);
    setForm((prev) => ({ ...prev, [key]: value }));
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

  // Initialize form & trigger Nominatim Reverse Geocoding + 150m nearest POI on map-click
  useEffect(() => {
    if (!open) return;
    setPresetQuery('');
    setQuickLinkInput('');
    setLinkPasteStatus({ status: 'idle' });
    touchedFieldsRef.current = new Set();
    setReverseGeo({ status: 'idle' });

    if (mode === 'edit' && initialStop) {
      const { id: _id, ...rest } = initialStop;
      setForm({
        ...rest,
        tips: rest.tips ?? '',
        mapUrl: rest.mapUrl ?? '',
      });
      setShowPresets(false);
      return;
    }

    if (initialPlace) {
      setForm({
        ...DEFAULT_FORM,
        name: initialPlace.name,
        category: initialPlace.category,
        address: initialPlace.address,
        lat: Number(initialPlace.lat.toFixed(6)),
        lng: Number(initialPlace.lng.toFixed(6)),
        startTime: defaultStartTime ?? '08:30',
        durationMin: initialPlace.durationMin,
        estimatedCostPerPax: initialPlace.estimatedCostPerPax,
        tips: initialPlace.tips ?? '',
        notes: initialPlace.notes ?? '',
        mapUrl: initialPlace.mapUrl,
      });
      setShowPresets(false);

      // If place came from Wikipedia (or POI) without a street address, silently enrich address via Nominatim
      if (!initialPlace.address.trim()) {
        const controller = new AbortController();
        setReverseGeo({ status: 'loading' });
        reverseGeocodeNominatimVN(initialPlace.lat, initialPlace.lng, controller.signal).then(
          (res) => {
            if (controller.signal.aborted) return;
            if (res.ok && res.data) {
              const d = res.data;
              const touched = touchedFieldsRef.current;
              setForm((prev) => ({
                ...prev,
                address: touched.has('address') ? prev.address : d.address || prev.address,
                tips: touched.has('tips') ? prev.tips : prev.tips || d.tips || '',
              }));
              setReverseGeo({
                status: 'success',
                detail: 'Đã tự động bổ sung địa chỉ từ tọa độ địa điểm.',
              });
            } else {
              setReverseGeo({ status: 'idle' });
            }
          }
        );
        return () => {
          controller.abort();
        };
      }
      return;
    }

    const lat = initialCoords?.lat ?? 11.9404;
    const lng = initialCoords?.lng ?? 108.4426;
    const exactMapUrl = initialCoords ? buildExactCoordsGoogleMapsUrl(lat, lng) : '';

    setForm({
      ...DEFAULT_FORM,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      startTime: defaultStartTime ?? '08:30',
      mapUrl: exactMapUrl,
    });
    setShowPresets(!initialCoords);

    if (!initialCoords) return;

    const controller = new AbortController();
    setReverseGeo({ status: 'loading' });

    // Run Nominatim reverse geocode & Overpass nearest named POI (~150m) in parallel
    Promise.all([
      reverseGeocodeNominatimVN(initialCoords.lat, initialCoords.lng, controller.signal),
      fetchNearestNamedPoi(initialCoords.lat, initialCoords.lng, 150, controller.signal),
    ]).then(([nomRes, nearPoi]) => {
      if (controller.signal.aborted) return;

      const nomData = nomRes.ok ? nomRes.data : undefined;
      if (!nomData && !nearPoi) {
        setReverseGeo({
          status: 'error',
          message:
            'Không thể tự động lấy tên & địa chỉ — tọa độ và link Google Maps vẫn đã được điền sẵn để bạn nhập tay.',
        });
        return;
      }

      // If Nominatim only found a generic road/ward without a named POI, prefer nearest named POI within 150m
      const useNearPoiPrimary = Boolean(nearPoi && (!nomData || !nomData.hasSpecificPoiName));

      const resolvedName = useNearPoiPrimary
        ? nearPoi!.name
        : nomData?.name || nearPoi?.name || '';
      const resolvedAddress = nomData?.address || nearPoi?.address || '';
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

      const touched = touchedFieldsRef.current;

      setForm((prev) => ({
        ...prev,
        name: touched.has('name') ? prev.name : resolvedName || prev.name,
        address: touched.has('address') ? prev.address : resolvedAddress || prev.address,
        category: touched.has('category') ? prev.category : resolvedCategory,
        durationMin: touched.has('durationMin') ? prev.durationMin : resolvedDuration,
        tips: touched.has('tips') ? prev.tips : resolvedTips ?? prev.tips,
        notes: touched.has('notes') ? prev.notes : resolvedNotes ?? prev.notes,
        mapUrl: touched.has('mapUrl') ? prev.mapUrl : exactMapUrl,
      }));

      setReverseGeo({
        status: 'success',
        detail: useNearPoiPrimary
          ? `Đã tự động điền địa điểm gần nhất trong 150m ("${nearPoi!.name}") — bạn có thể chỉnh lại tùy ý.`
          : 'Đã tự động gợi ý tên, địa chỉ & phân loại — bạn có thể chỉnh lại tùy ý.',
      });
    });

    return () => {
      controller.abort();
    };
  }, [open, mode, initialStop, initialCoords, initialPlace, defaultStartTime]);

  const handleParseGoogleMapsLink = (rawInput: string) => {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      setLinkPasteStatus({ status: 'idle' });
      return;
    }

    const parsed = parseGoogleMapsUrl(trimmed);
    if (!parsed.ok || parsed.lat === undefined || parsed.lng === undefined) {
      setLinkPasteStatus({
        status: 'error',
        message: parsed.error ?? 'Link không hợp lệ.',
      });
      return;
    }

    const latFixed = Number(parsed.lat.toFixed(6));
    const lngFixed = Number(parsed.lng.toFixed(6));
    const keptUrl = parsed.originalUrl ?? buildExactCoordsGoogleMapsUrl(latFixed, lngFixed);

    if (parsed.name) touchedFieldsRef.current.add('name');
    touchedFieldsRef.current.add('lat');
    touchedFieldsRef.current.add('lng');
    touchedFieldsRef.current.add('mapUrl');

    setForm((prev) => ({
      ...prev,
      name: parsed.name ? parsed.name : prev.name,
      lat: latFixed,
      lng: lngFixed,
      mapUrl: keptUrl,
    }));

    setLinkPasteStatus({
      status: 'success',
      message: parsed.name
        ? `Đã tách "${parsed.name}" (${latFixed}, ${lngFixed}).`
        : `Đã tách tọa độ (${latFixed}, ${lngFixed}) từ link Google Maps.`,
    });

    // Silently enrich address / category / tips via reverse geocode without overwriting extracted name
    reverseGeocodeNominatimVN(latFixed, lngFixed).then((res) => {
      if (!res.ok || !res.data) return;
      const d = res.data;
      setForm((prev) => ({
        ...prev,
        name: prev.name.trim() ? prev.name : d.name,
        address: prev.address.trim() ? prev.address : d.address,
        category: touchedFieldsRef.current.has('category') ? prev.category : d.category,
        durationMin: touchedFieldsRef.current.has('durationMin') ? prev.durationMin : d.durationMin,
        tips: prev.tips?.trim() ? prev.tips : d.tips ?? prev.tips,
      }));
    });
  };

  const filteredPresets = useMemo(() => {
    const q = presetQuery.trim().toLowerCase();
    const destLower = tourDestination.toLowerCase();
    const list = PLACE_PRESETS.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.region.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const aMatch = destLower.includes(a.region.toLowerCase()) ? 0 : 1;
      const bMatch = destLower.includes(b.region.toLowerCase()) ? 0 : 1;
      return aMatch - bMatch;
    });
  }, [presetQuery, tourDestination]);

  const applyPreset = (preset: PlacePreset) => {
    touchedFieldsRef.current = new Set([
      'name',
      'category',
      'address',
      'lat',
      'lng',
      'durationMin',
      'estimatedCostPerPax',
      'tips',
      'mapUrl',
    ]);
    setForm((prev) => ({
      ...prev,
      name: preset.name,
      category: preset.category,
      address: preset.address,
      lat: preset.lat,
      lng: preset.lng,
      durationMin: preset.defaultDurationMin,
      estimatedCostPerPax: preset.defaultCostPerPax,
      tips: preset.tips ?? prev.tips,
      mapUrl: buildGoogleMapsUrl(preset.lat, preset.lng, preset.name),
    }));
    setShowPresets(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const latNum = Number(form.lat);
    const lngNum = Number(form.lng);
    if (!form.name.trim() || Number.isNaN(latNum) || Number.isNaN(lngNum)) return;

    onSave({
      ...form,
      name: form.name.trim(),
      address: form.address.trim(),
      lat: latNum,
      lng: lngNum,
      durationMin: Math.max(5, Number(form.durationMin) || 30),
      estimatedCostPerPax: Math.max(0, Number(form.estimatedCostPerPax) || 0),
      notes: form.notes.trim(),
      tips: form.tips?.trim() || undefined,
      mapUrl: form.mapUrl?.trim() || buildExactCoordsGoogleMapsUrl(latNum, lngNum),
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
                {initialCoords && mode === 'add' && (
                  <p className="text-[11px] font-semibold text-[#0369A1] dark:text-[#38BDF8]">
                    Đã chọn tọa độ từ bản đồ: {initialCoords.lat.toFixed(5)},{' '}
                    {initialCoords.lng.toFixed(5)}
                  </p>
                )}

                {/* Non-blocking Reverse Geocoding status indicator */}
                {reverseGeo.status === 'loading' && (
                  <div
                    data-testid="reverse-geo-loading"
                    className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0369A1] dark:text-[#38BDF8]"
                  >
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>Đang tự động lấy tên &amp; địa chỉ...</span>
                  </div>
                )}
                {reverseGeo.status === 'success' && (
                  <div
                    data-testid="reverse-geo-success"
                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0284C7] dark:text-[#38BDF8]"
                  >
                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                    <span>{reverseGeo.detail}</span>
                  </div>
                )}
                {reverseGeo.status === 'error' && (
                  <div
                    data-testid="reverse-geo-error"
                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#B45309] dark:text-amber-300"
                  >
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    <span>{reverseGeo.message}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {mode === 'add' && (
                <button
                  type="button"
                  onClick={() => setShowPresets((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
                    showPresets
                      ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0369A1] dark:border-[#38BDF8] dark:bg-[#0284C7]/25 dark:text-[#38BDF8]'
                      : 'border-[#DCEBF7] bg-white text-[#4A657D] hover:bg-[#E0F2FE] hover:text-[#0F2942] dark:border-[#1E3A5F] dark:bg-[#11253E] dark:text-[#94B2CC] dark:hover:bg-[#1E3A5F]'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Chọn địa điểm gợi ý</span>
                </button>
              )}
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
        </div>

        {/* Form wraps scrollable body + pinned footer */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          {/* Scrollable Body */}
          <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto p-5">
            {/* Quick-Paste Google Maps Link Box */}
            <div className="rounded-2xl border border-[#BAE6FD] bg-[#E0F2FE]/55 p-3 dark:border-[#1E3A5F] dark:bg-[#16304F]/80">
              <label
                htmlFor="quick-gmaps-paste"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#0369A1] dark:text-[#38BDF8]"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>Dán link Google Maps để tự điền</span>
              </label>
              <div className="flex gap-2">
                <input
                  id="quick-gmaps-paste"
                  type="text"
                  value={quickLinkInput}
                  onChange={(e) => setQuickLinkInput(e.target.value)}
                  onPaste={(e) => {
                    const pasted = e.clipboardData.getData('text');
                    if (pasted) {
                      window.setTimeout(() => handleParseGoogleMapsLink(pasted), 0);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleParseGoogleMapsLink(quickLinkInput);
                    }
                  }}
                  placeholder="Dán link google.com/maps/place/.../@lat,lng hoặc ?q=lat,lng..."
                  className="flex-1 rounded-xl border border-[#BAE6FD] bg-white px-3 py-1.5 text-xs text-[#0F2942] outline-none focus:border-[#0284C7] dark:border-[#1E3A5F] dark:bg-[#11253E] dark:text-[#EDF5FF] dark:focus:border-[#38BDF8]"
                />
                <button
                  type="button"
                  onClick={() => handleParseGoogleMapsLink(quickLinkInput)}
                  className="shrink-0 rounded-full bg-[#0284C7] px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#0369A1]"
                >
                  Tự điền
                </button>
              </div>
              {linkPasteStatus.status === 'success' && (
                <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-[#0369A1] dark:text-[#38BDF8]">
                  <CheckCircle2 className="h-3 w-3 shrink-0" />
                  <span>{linkPasteStatus.message}</span>
                </p>
              )}
              {linkPasteStatus.status === 'error' && (
                <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-[#B45309] dark:text-amber-300">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  <span>{linkPasteStatus.message}</span>
                </p>
              )}
            </div>

            {/* Offline Place Presets Drawer */}
            {showPresets && (
              <div className="rounded-2xl border border-[#DCEBF7] bg-[#F3F8FD] p-3 dark:border-[#1E3A5F] dark:bg-[#16304F]">
                <div className="mb-2 flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#0284C7] dark:text-[#38BDF8]" />
                    <input
                      type="text"
                      value={presetQuery}
                      onChange={(e) => setPresetQuery(e.target.value)}
                      placeholder="Tìm nhanh địa điểm gợi ý (Đà Lạt, Đà Nẵng, Hội An...)"
                      className="w-full rounded-xl border border-[#DCEBF7] bg-white py-1.5 pr-3 pl-8 text-xs text-[#0F2942] outline-none focus:border-[#0284C7] dark:border-[#1E3A5F] dark:bg-[#11253E] dark:text-[#EDF5FF]"
                    />
                  </div>
                </div>
                <div className="custom-scrollbar grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                  {filteredPresets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className="flex flex-col items-start rounded-xl border border-[#DCEBF7] bg-white p-2 text-left transition-colors hover:border-[#0284C7] hover:bg-[#E0F2FE]/60 dark:border-[#1E3A5F] dark:bg-[#11253E] dark:hover:border-[#38BDF8] dark:hover:bg-[#1E3A5F]"
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <span className="truncate text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                          {preset.name}
                        </span>
                        <span className="shrink-0 rounded-full bg-[#E0F2FE] px-1.5 py-0.5 text-[10px] font-bold text-[#0369A1] dark:bg-[#0284C7]/25 dark:text-[#38BDF8]">
                          {preset.region}
                        </span>
                      </div>
                      <span className="mt-0.5 line-clamp-1 text-[11px] text-[#4A657D] dark:text-[#94B2CC]">
                        {preset.address}
                      </span>
                    </button>
                  ))}
                  {filteredPresets.length === 0 && (
                    <div className="col-span-full py-3 text-center text-xs text-[#4A657D] dark:text-[#94B2CC]">
                      Không tìm thấy địa điểm phù hợp. Bạn có thể tự nhập bên dưới.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Name & Category */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                  Tên điểm dừng *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  placeholder="VD: Thác Datanla, Chợ Đêm Đà Lạt..."
                  className="w-full rounded-xl border border-[#DCEBF7] bg-white px-3 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF] dark:focus:border-[#38BDF8]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                  Phân loại
                </label>
                <select
                  value={form.category}
                  onChange={(e) => updateField('category', e.target.value as StopCategory)}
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

            {/* Address */}
            <div>
              <label className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                Địa chỉ
              </label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => updateField('address', e.target.value)}
                placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố"
                className="w-full rounded-xl border border-[#DCEBF7] bg-white px-3 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF] dark:focus:border-[#38BDF8]"
              />
            </div>

            {/* Lat / Lng / Time / Duration */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                  Vĩ độ (Lat) *
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={form.lat}
                  onChange={(e) => updateField('lat', Number(e.target.value))}
                  className="w-full rounded-xl border border-[#DCEBF7] bg-white px-2.5 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                  Kinh độ (Lng) *
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={form.lng}
                  onChange={(e) => updateField('lng', Number(e.target.value))}
                  className="w-full rounded-xl border border-[#DCEBF7] bg-white px-2.5 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                  Giờ bắt đầu
                </label>
                <input
                  type="time"
                  value={form.startTime}
                  onChange={(e) => updateField('startTime', e.target.value)}
                  className="w-full rounded-xl border border-[#DCEBF7] bg-white px-2.5 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                  Thời lượng (phút)
                </label>
                <input
                  type="number"
                  min={5}
                  step={5}
                  value={form.durationMin}
                  onChange={(e) => updateField('durationMin', Number(e.target.value))}
                  className="w-full rounded-xl border border-[#DCEBF7] bg-white px-2.5 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
                />
              </div>
            </div>

            {/* Cost & Booking Status */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                  Chi phí dự kiến / khách (VNĐ)
                </label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={form.estimatedCostPerPax}
                  onChange={(e) => updateField('estimatedCostPerPax', Number(e.target.value))}
                  className="w-full rounded-xl border border-[#DCEBF7] bg-white px-3 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                  Trạng thái đặt dịch vụ
                </label>
                <select
                  value={form.bookingStatus}
                  onChange={(e) => updateField('bookingStatus', e.target.value as BookingStatus)}
                  className="w-full rounded-xl border border-[#DCEBF7] bg-white px-3 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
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
              <label className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                Ghi chú lịch trình
              </label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => updateField('notes', e.target.value)}
                placeholder="Nội dung tham quan, hoạt động chính, điểm tập trung..."
                className="w-full rounded-xl border border-[#DCEBF7] bg-white px-3 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
              />
            </div>

            {/* Tips */}
            <div>
              <label className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                Mẹo &amp; Lưu ý (giờ mở cửa, trang phục, món nên thử)
              </label>
              <input
                type="text"
                value={form.tips ?? ''}
                onChange={(e) => updateField('tips', e.target.value)}
                placeholder="VD: Giờ mở cửa 7:00–17:30, mang giày thể thao..."
                className="w-full rounded-xl border border-[#DCEBF7] bg-white px-3 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
              />
            </div>

            {/* Google Maps Link */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                  Liên kết Google Maps
                </label>
                <button
                  type="button"
                  onClick={() =>
                    updateField(
                      'mapUrl',
                      buildExactCoordsGoogleMapsUrl(Number(form.lat) || 0, Number(form.lng) || 0)
                    )
                  }
                  className="text-[11px] font-bold text-[#0284C7] hover:underline dark:text-[#38BDF8]"
                >
                  Tạo link từ tọa độ chính xác
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={form.mapUrl ?? ''}
                  onChange={(e) => updateField('mapUrl', e.target.value)}
                  placeholder="https://www.google.com/maps/..."
                  className="flex-1 rounded-xl border border-[#DCEBF7] bg-white px-3 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
                />
                {form.mapUrl && (
                  <>
                    <MorphActionButton
                      onClick={() => {
                        if (form.mapUrl && navigator.clipboard?.writeText) {
                          navigator.clipboard.writeText(form.mapUrl).catch(() => undefined);
                        }
                      }}
                      autoDoneMs={1500}
                      title="Sao chép liên kết Google Maps"
                      idleIcon={<Copy className="h-3.5 w-3.5" />}
                      doneIcon={<Check className="h-3.5 w-3.5" />}
                      idleLabel="Chép"
                      doneLabel="Đã chép"
                      className="inline-flex items-center gap-1 rounded-xl border border-[#DCEBF7] bg-[#F3F8FD] px-3 text-xs font-bold text-[#0369A1] hover:bg-[#E0F2FE] dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#38BDF8]"
                      doneClassName="inline-flex items-center gap-1 rounded-xl border border-[#0284C7] bg-[#0284C7] px-3 text-xs font-bold text-white"
                    />
                    <a
                      href={form.mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl border border-[#DCEBF7] bg-[#F3F8FD] px-3 text-xs font-bold text-[#0369A1] transition-colors hover:bg-[#E0F2FE] dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#38BDF8]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Mở</span>
                    </a>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Pinned Footer — always visible and never obscured */}
          <div className="flex shrink-0 justify-end gap-2 border-t border-[#DCEBF7] bg-[#F3F8FD] px-5 py-3.5 dark:border-[#1E3A5F] dark:bg-[#16304F]">
            <button
              type="button"
              onClick={onClose}
              className="btn-tactile rounded-full border border-[#DCEBF7] bg-white px-4 py-2 text-xs font-bold text-[#4A657D] hover:bg-[#E0F2FE] hover:text-[#0F2942] dark:border-[#1E3A5F] dark:bg-[#11253E] dark:text-[#94B2CC] dark:hover:bg-[#1E3A5F]"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="btn-tactile rounded-full bg-[#0284C7] px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#0369A1]"
            >
              {mode === 'edit' ? 'Lưu thay đổi' : 'Thêm vào lịch trình'}
            </button>
          </div>
        </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return createPortal(modalContent, document.body);
};
