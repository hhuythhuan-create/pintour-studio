import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Download,
  FileText,
  Info,
  Map,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useTourStore } from '../store/useTourStore';
import type { AppTab, PacingWarning, Tour } from '../types/tour';
import type { TourPacingReport } from '../utils/pacing';

interface TopBarProps {
  activeTour: Tour | null;
  pacingReport: TourPacingReport;
  onOpenNewTour: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const TABS: {
  id: AppTab;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'itinerary', label: 'Lịch trình & Bản đồ', shortLabel: 'Lịch trình', icon: Map },
  { id: 'costing', label: 'Ngân sách & Chiết tính', shortLabel: 'Chiết tính', icon: Calculator },
  { id: 'info', label: 'Thông tin & Checklist', shortLabel: 'Thông tin', icon: ClipboardCheck },
  { id: 'brochure', label: 'Brochure', shortLabel: 'Brochure', icon: FileText },
];

const WARNING_CODE_LABEL: Record<PacingWarning['code'], string> = {
  OVERLOADED_DAY: 'Quá tải ngày',
  LONG_JUMP: 'Chặng dài',
  TIME_CONFLICT: 'Trùng giờ',
  MISSING_MEAL: 'Thiếu bữa ăn',
  MISSING_HOTEL: 'Thiếu lưu trú',
};

export const TopBar: React.FC<TopBarProps> = ({
  activeTour,
  pacingReport,
  onOpenNewTour,
  onNotify,
}) => {
  const {
    tours,
    activeTourId,
    activeTab,
    darkMode,
    setActiveTour,
    setActiveTab,
    toggleDarkMode,
    jumpToWarning,
    deleteTour,
    exportJson,
    importJson,
    resetToSeed,
  } = useTourStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [warningsOpen, setWarningsOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const canDeleteTour = Boolean(activeTour);

  useEffect(() => {
    if (!deleteModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDeleteModalOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [deleteModalOpen]);

  const handleConfirmDeleteTour = () => {
    if (!activeTour) return;
    const deletedTitle = activeTour.title;
    deleteTour(activeTour.id);
    setDeleteModalOpen(false);
    onNotify('info', `Đã xóa tour "${deletedTitle}".`);
  };

  useEffect(() => {
    if (!warningsOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setWarningsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setWarningsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [warningsOpen]);

  const handleExport = () => {
    const content = exportJson();
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `pintour-studio-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify('success', 'Đã xuất file JSON lịch trình thành công.');
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = importJson(text);
      onNotify(res.ok ? 'success' : 'error', res.message);
    };
    reader.onerror = () => {
      onNotify('error', 'Không thể đọc file đã chọn.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      window.setTimeout(() => setConfirmReset(false), 3500);
      return;
    }
    resetToSeed();
    setConfirmReset(false);
    onNotify('info', 'Đã khôi phục dữ liệu 2 tour mẫu ban đầu.');
  };

  const { counts } = pacingReport;
  const warningBtnTone =
    counts.danger > 0
      ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300'
      : counts.warning > 0
      ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300'
      : counts.info > 0
      ? 'border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300'
      : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300';

  return (
    <>
    <header className="app-topbar sticky top-0 z-[1200] border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
      <div className="flex h-14 items-center justify-between gap-2 px-3 lg:px-4">
        {/* Left: Brand + Tour Switcher + Create Tour */}
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-sm">
              <Compass className="h-4.5 w-4.5" />
            </div>
            <div className="hidden leading-tight sm:block">
              <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                PinTour <span className="text-teal-600 dark:text-teal-400">Studio</span>
              </div>
              <div className="hidden text-[10px] font-medium text-slate-500 xl:block dark:text-slate-400">
                Thiết kế & Chiết tính tour
              </div>
            </div>
          </div>

          <div className="hidden h-5 w-px bg-slate-200 sm:block dark:bg-slate-700" />

          <select
            aria-label="Chọn tour"
            value={activeTourId}
            disabled={tours.length === 0}
            onChange={(e) => setActiveTour(e.target.value)}
            className="h-8 max-w-[155px] truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 outline-none transition hover:border-teal-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 disabled:cursor-not-allowed disabled:opacity-60 sm:max-w-[205px] xl:max-w-[255px] xl:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {tours.length === 0 ? (
              <option value="">Chưa có tour nào</option>
            ) : (
              tours.map((tour) => (
                <option key={tour.id} value={tour.id}>
                  {tour.title}
                </option>
              ))
            )}
          </select>

          <button
            type="button"
            onClick={onOpenNewTour}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-teal-600 px-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-700 active:scale-[0.98]"
            title="Tạo tour mới"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Tạo tour mới</span>
          </button>

          <button
            type="button"
            disabled={!canDeleteTour}
            onClick={() => setDeleteModalOpen(true)}
            aria-label="Xóa tour"
            title={activeTour ? `Xóa tour "${activeTour.title}"` : 'Chưa có tour nào để xóa'}
            className="inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-600 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-200 disabled:hover:bg-white disabled:hover:text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-rose-800 dark:hover:bg-rose-950/60 dark:hover:text-rose-400 dark:disabled:hover:border-slate-700 dark:disabled:hover:bg-slate-800 dark:disabled:hover:text-slate-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span className="hidden 2xl:inline">Xóa tour</span>
          </button>
        </div>

        {/* Center: 4 Main Navigation Tabs (desktop) */}
        <nav
          aria-label="Chuyển mục chính"
          className="hidden items-center gap-1 rounded-xl bg-slate-100 p-1 lg:flex dark:bg-slate-800/80"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition xl:px-3 ${
                  isActive
                    ? 'bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Global Warning Popover + JSON Export / Import / Reset / Dark Mode */}
        <div className="flex shrink-0 items-center gap-1">
          {/* Global Pacing Warning Popover */}
          <div ref={popoverRef} className="relative">
            <button
              type="button"
              onClick={() => setWarningsOpen((v) => !v)}
              aria-label="Cảnh báo lịch trình"
              title="Kiểm tra sức khỏe & cảnh báo lịch trình"
              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-semibold transition ${warningBtnTone}`}
            >
              {counts.total === 0 ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : counts.danger > 0 ? (
                <AlertCircle className="h-3.5 w-3.5" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" />
              )}
              <span>{counts.total}</span>
            </button>

            {warningsOpen && (
              <div className="absolute right-0 z-[1300] mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:w-96 dark:border-slate-700 dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Cảnh báo nhịp độ & hợp lý lịch trình
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {counts.total === 0
                        ? 'Lịch trình cân đối, không phát hiện cảnh báo.'
                        : `${counts.danger} nghiêm trọng · ${counts.warning} lưu ý · ${counts.info} gợi ý`}
                    </div>
                  </div>
                </div>

                <div className="custom-scrollbar max-h-80 overflow-y-auto p-2.5">
                  {counts.total === 0 ? (
                    <div className="flex flex-col items-center py-6 text-center">
                      <CheckCircle2 className="h-8 w-8 text-emerald-500" />
                      <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Lịch trình hoàn hảo!
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Không có ngày quá tải, chặng quá dài hay trùng giờ.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {(activeTour?.days ?? []).map((day) => {
                        const dayWarnings = pacingReport.byDay[day.id]?.warnings ?? [];
                        if (dayWarnings.length === 0) return null;
                        return (
                          <div key={day.id} className="space-y-1">
                            <div className="px-1.5 text-[11px] font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                              Ngày {day.dayNumber}: {day.title}
                            </div>
                            {dayWarnings.map((w) => (
                              <button
                                key={w.id}
                                type="button"
                                onClick={() => {
                                  jumpToWarning(w.dayId, w.stopId);
                                  setWarningsOpen(false);
                                }}
                                className="flex w-full items-start gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-left transition hover:border-teal-300 hover:bg-teal-50/40 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-teal-700"
                              >
                                {w.severity === 'danger' ? (
                                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                                ) : w.severity === 'warning' ? (
                                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                                ) : (
                                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-500" />
                                )}
                                <div className="min-w-0 flex-1">
                                  <span
                                    className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                      w.severity === 'danger'
                                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                        : w.severity === 'warning'
                                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                                        : 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300'
                                    }`}
                                  >
                                    {WARNING_CODE_LABEL[w.code]} ({w.code})
                                  </span>
                                  <p className="mt-1 text-xs leading-snug text-slate-700 dark:text-slate-200">
                                    {w.message}
                                  </p>
                                </div>
                              </button>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleFileChange}
          />

          <button
            type="button"
            onClick={handleExport}
            title="Xuất JSON (Backup)"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden 2xl:inline">Xuất JSON</span>
          </button>

          <button
            type="button"
            onClick={handleImportClick}
            title="Nhập JSON"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Upload className="h-3.5 w-3.5" />
            <span className="hidden 2xl:inline">Nhập JSON</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            title={
              confirmReset
                ? 'Nhấn lại để xác nhận khôi phục dữ liệu mẫu'
                : 'Khôi phục dữ liệu mẫu'
            }
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-medium transition ${
              confirmReset
                ? 'border-rose-500 bg-rose-600 text-white hover:bg-rose-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {confirmReset ? (
              <span>Xác nhận?</span>
            ) : (
              <span className="hidden 2xl:inline">Khôi phục mẫu</span>
            )}
          </button>

          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label={darkMode ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
            title={darkMode ? 'Chế độ sáng' : 'Chế độ tối'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300 dark:hover:bg-slate-700"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile / Tablet tab bar */}
      <div className="flex items-center gap-1 overflow-x-auto border-t border-slate-200 bg-slate-50 px-2 py-1.5 lg:hidden dark:border-slate-800 dark:bg-slate-900">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                isActive
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </header>

    {/* Confirmation Dialog for Deleting Active Tour — rendered via Portal above Leaflet */}
    {deleteModalOpen &&
      activeTour &&
      createPortal(
        <div
          className="no-print fixed inset-0 z-[2000] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-tour-modal-title"
          onClick={() => setDeleteModalOpen(false)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400">
                  <Trash2 className="h-4 w-4" />
                </div>
                <h2
                  id="delete-tour-modal-title"
                  className="text-base font-bold text-slate-900 dark:text-white"
                >
                  Xác nhận xóa tour
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                aria-label="Đóng hộp thoại"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5">
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Bạn có chắc chắn muốn xóa tour{' '}
                <strong className="text-slate-900 dark:text-white">
                  &ldquo;{activeTour.title}&rdquo;
                </strong>{' '}
                không?
              </p>
              <p className="mt-2 rounded-xl border border-rose-200/80 bg-rose-50/70 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-300">
                Toàn bộ lịch trình ({activeTour.days.length} ngày), bảng chiết tính, chia tiền nhóm và
                checklist của tour này sẽ bị xóa khỏi trình duyệt và không thể hoàn tác.
                {tours.length === 1 &&
                  ' Đây là tour cuối cùng — sau khi xóa bạn có thể tạo tour mới hoặc tải lại tour mẫu bất cứ lúc nào.'}
              </p>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteTour}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Xóa tour này</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
