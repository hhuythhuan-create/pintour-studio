import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, MapPin, Search, Sparkles, X } from 'lucide-react';
import type { BookingStatus, PlacePreset, Stop, StopCategory } from '../types/tour';
import { BOOKING_STATUS_META, CATEGORY_META } from '../utils/constants';
import { PLACE_PRESETS } from '../data/placePresets';
import { buildGoogleMapsUrl } from '../utils/geo';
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

  // Close modal on Escape key
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    setPresetQuery('');
    if (mode === 'edit' && initialStop) {
      const { id: _id, ...rest } = initialStop;
      setForm({
        ...rest,
        tips: rest.tips ?? '',
        mapUrl: rest.mapUrl ?? '',
      });
      setShowPresets(false);
    } else if (initialPlace) {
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
        mapUrl: initialPlace.mapUrl,
      });
      setShowPresets(false);
    } else {
      const lat = initialCoords?.lat ?? 11.9404;
      const lng = initialCoords?.lng ?? 108.4426;
      setForm({
        ...DEFAULT_FORM,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        startTime: defaultStartTime ?? '08:30',
        mapUrl: initialCoords ? buildGoogleMapsUrl(lat, lng) : '',
      });
      setShowPresets(!initialCoords);
    }
  }, [open, mode, initialStop, initialCoords, initialPlace, defaultStartTime]);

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
    // Sort matching destination region first
    return [...list].sort((a, b) => {
      const aMatch = destLower.includes(a.region.toLowerCase()) ? 0 : 1;
      const bMatch = destLower.includes(b.region.toLowerCase()) ? 0 : 1;
      return aMatch - bMatch;
    });
  }, [presetQuery, tourDestination]);

  if (!open) return null;

  const applyPreset = (preset: PlacePreset) => {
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
      mapUrl: form.mapUrl?.trim() || buildGoogleMapsUrl(latNum, lngNum, form.name.trim()),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stop-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-600 dark:bg-teal-950 dark:text-teal-400">
              <MapPin className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 id="stop-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                {mode === 'edit' ? 'Chỉnh sửa điểm dừng' : 'Thêm điểm dừng mới'}
              </h2>
              {initialCoords && mode === 'add' && (
                <p className="text-[11px] font-medium text-teal-600 dark:text-teal-400">
                  Đã chọn tọa độ từ bản đồ: {initialCoords.lat.toFixed(5)}, {initialCoords.lng.toFixed(5)}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {mode === 'add' && (
              <button
                type="button"
                onClick={() => setShowPresets((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                  showPresets
                    ? 'border-teal-500 bg-teal-50 text-teal-700 dark:border-teal-600 dark:bg-teal-950/60 dark:text-teal-300'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Chọn địa điểm gợi ý</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <form onSubmit={handleSubmit} className="custom-scrollbar flex-1 space-y-4 overflow-y-auto p-5">
          {/* Offline Place Presets Drawer */}
          {showPresets && (
            <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3 dark:border-teal-900/70 dark:bg-teal-950/25">
              <div className="mb-2 flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={presetQuery}
                    onChange={(e) => setPresetQuery(e.target.value)}
                    placeholder="Tìm nhanh địa điểm gợi ý (Đà Lạt, Đà Nẵng, Hội An...)"
                    className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-800 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              <div className="custom-scrollbar grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                {filteredPresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="flex flex-col items-start rounded-lg border border-slate-200/80 bg-white p-2 text-left transition hover:border-teal-400 hover:bg-teal-50/50 dark:border-slate-700/80 dark:bg-slate-900 dark:hover:border-teal-600 dark:hover:bg-slate-800"
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {preset.name}
                      </span>
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {preset.region}
                      </span>
                    </div>
                    <span className="mt-0.5 line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {preset.address}
                    </span>
                  </button>
                ))}
                {filteredPresets.length === 0 && (
                  <div className="col-span-full py-3 text-center text-xs text-slate-500">
                    Không tìm thấy địa điểm phù hợp. Bạn có thể tự nhập bên dưới.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Name & Category */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Tên điểm dừng *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="VD: Thác Datanla, Chợ Đêm Đà Lạt..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Phân loại
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as StopCategory })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Địa chỉ
            </label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Số nhà, đường, phường/xã, tỉnh/thành phố"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          {/* Lat / Lng / Time / Duration */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Vĩ độ (Lat) *
              </label>
              <input
                type="number"
                step="any"
                required
                value={form.lat}
                onChange={(e) => setForm({ ...form, lat: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Kinh độ (Lng) *
              </label>
              <input
                type="number"
                step="any"
                required
                value={form.lng}
                onChange={(e) => setForm({ ...form, lng: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Giờ bắt đầu
              </label>
              <input
                type="time"
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Thời lượng (phút)
              </label>
              <input
                type="number"
                min={5}
                step={5}
                value={form.durationMin}
                onChange={(e) => setForm({ ...form, durationMin: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Cost & Booking Status */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Chi phí dự kiến / khách (VNĐ)
              </label>
              <input
                type="number"
                min={0}
                step={10000}
                value={form.estimatedCostPerPax}
                onChange={(e) => setForm({ ...form, estimatedCostPerPax: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Trạng thái đặt dịch vụ
              </label>
              <select
                value={form.bookingStatus}
                onChange={(e) => setForm({ ...form, bookingStatus: e.target.value as BookingStatus })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Ghi chú lịch trình
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Nội dung tham quan, hoạt động chính, điểm tập trung..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          {/* Tips */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Mẹo & Lưu ý (giờ mở cửa, trang phục, món nên thử)
            </label>
            <input
              type="text"
              value={form.tips ?? ''}
              onChange={(e) => setForm({ ...form, tips: e.target.value })}
              placeholder="VD: Mang giày thể thao, đi sớm tránh đông..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          {/* Google Maps Link */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Liên kết Google Maps
              </label>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    mapUrl: buildGoogleMapsUrl(Number(prev.lat) || 0, Number(prev.lng) || 0, prev.name),
                  }))
                }
                className="text-[11px] font-semibold text-teal-600 hover:underline dark:text-teal-400"
              >
                Tạo link từ tọa độ
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="url"
                value={form.mapUrl ?? ''}
                onChange={(e) => setForm({ ...form, mapUrl: e.target.value })}
                placeholder="https://www.google.com/maps/..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              {form.mapUrl && (
                <a
                  href={form.mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Mở</span>
                </a>
              )}
            </div>
          </div>

          {/* Footer actions */}
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-700"
            >
              {mode === 'edit' ? 'Lưu thay đổi' : 'Thêm vào lịch trình'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
