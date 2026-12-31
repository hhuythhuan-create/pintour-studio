import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  Calculator,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Download,
  FileText,
  Info,
  Map,
  Moon,
  Plane,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useTourStore } from '../store/useTourStore';
import type { AppTab, PacingWarning, Tour } from '../types/tour';
import type { TourPacingReport } from '../utils/pacing';
import {
  backdropTransition,
  dropdownVariants,
  modalPanelVariants,
  springCrisp,
} from '../utils/motion';
import { MorphActionButton } from './MotionPrimitives';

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
      ? 'border-[#FF6B5B] bg-[#FF6B5B] text-white hover:bg-[#F05444]'
      : counts.warning > 0
      ? 'border-[#FFD166] bg-[#FFD166] text-[#12303B] hover:bg-[#F8C44D]'
      : 'border-white/25 bg-white/15 text-white hover:bg-white/25';

  return (
    <>
      <header className="app-topbar tropical-header sticky top-0 z-[1200] shadow-md">
        {/* Subtle tropical wave & warm sunlight sheen in header background */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="absolute -top-12 right-1/4 h-36 w-72 rounded-full bg-[#FFD166]/18 blur-2xl" />
          <svg
            className="absolute bottom-0 left-0 h-8 w-full opacity-15"
            viewBox="0 0 1440 60"
            preserveAspectRatio="none"
          >
            <path
              d="M0,34 C240,62 480,6 720,34 C960,62 1200,8 1440,34 L1440,60 L0,60 Z"
              fill="#FFFFFF"
            />
          </svg>
        </div>

        <div className="relative flex h-14 items-center justify-between gap-2 px-3 lg:px-4">
          {/* Left: Brand + Tour Switcher + Create/Delete Tour */}
          <div className="flex min-w-0 items-center gap-2">
            <div className="group flex shrink-0 items-center gap-2">
              <div className="flex h-8.5 w-8.5 items-center justify-center rounded-xl bg-white/20 text-white ring-1 ring-white/30 backdrop-blur-sm transition-transform duration-200 group-hover:scale-105">
                <Compass className="h-5 w-5 text-[#FFD166] transition-transform duration-300 group-hover:rotate-45" />
              </div>
              <div className="hidden leading-tight sm:block">
                <div className="text-sm font-extrabold tracking-tight text-white">
                  PinTour <span className="text-[#FFD166]">Studio</span>
                </div>
                <div className="hidden text-[10px] font-medium text-white/80 xl:block">
                  Thiết kế &amp; Chiết tính tour
                </div>
              </div>
            </div>

            <div className="hidden h-5 w-px bg-white/25 sm:block" />

            <select
              aria-label="Chọn tour"
              value={activeTourId}
              disabled={tours.length === 0}
              onChange={(e) => setActiveTour(e.target.value)}
              className="h-8.5 max-w-[155px] truncate rounded-full border border-white/30 bg-white/15 px-3 text-xs font-semibold text-white outline-none backdrop-blur-sm transition hover:bg-white/20 focus:border-white focus:ring-2 focus:ring-white/30 disabled:cursor-not-allowed disabled:opacity-60 sm:max-w-[205px] xl:max-w-[250px] xl:text-sm"
            >
              {tours.length === 0 ? (
                <option value="" className="bg-white text-[#12303B]">
                  Chưa có tour nào
                </option>
              ) : (
                tours.map((tour) => (
                  <option key={tour.id} value={tour.id} className="bg-white text-[#12303B]">
                    {tour.title}
                  </option>
                ))
              )}
            </select>

            <motion.button
              type="button"
              onClick={onOpenNewTour}
              initial="rest"
              whileHover="hover"
              whileTap={{ scale: 0.95 }}
              transition={springCrisp}
              className="inline-flex h-8.5 shrink-0 items-center gap-1.5 rounded-full bg-[#FF6B5B] px-3.5 text-xs font-bold text-white shadow-sm transition-colors duration-200 hover:bg-[#007C63] will-change-transform"
              title="Tạo tour mới"
            >
              <motion.span
                variants={{
                  rest: { x: 0, y: 0, rotate: 0 },
                  hover: {
                    x: [0, 2.5, 4],
                    y: [0, -3, -1],
                    rotate: [0, -14, -6],
                    transition: { duration: 0.36, ease: [0.22, 1, 0.36, 1] },
                  },
                }}
                className="inline-flex items-center will-change-transform"
              >
                <Plane className="h-3.5 w-3.5" />
              </motion.span>
              <span className="hidden md:inline">+ Tạo tour mới</span>
            </motion.button>

            <button
              type="button"
              disabled={!canDeleteTour}
              onClick={() => setDeleteModalOpen(true)}
              aria-label="Xóa tour"
              title={activeTour ? `Xóa tour "${activeTour.title}"` : 'Chưa có tour nào để xóa'}
              className="btn-tactile inline-flex h-8.5 shrink-0 items-center justify-center gap-1 rounded-full border border-white/25 bg-white/15 px-2.5 text-xs font-semibold text-white backdrop-blur-sm hover:border-[#FF6B5B] hover:bg-[#FF6B5B] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-white/25 disabled:hover:bg-white/15"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden 2xl:inline">Xóa tour</span>
            </button>
          </div>

          {/* Center: 4 Main Navigation Tabs (layoutId Sliding White Capsule) */}
          <nav
            aria-label="Chuyển mục chính"
            className="hidden items-center gap-1 rounded-full bg-white/15 p-1 ring-1 ring-white/20 backdrop-blur-md lg:flex"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors duration-200 active:scale-95 xl:px-3.5 ${
                    isActive ? 'text-[#008F72]' : 'text-white/90 hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="activeHeaderTab"
                      transition={springCrisp}
                      className="absolute inset-0 rounded-full bg-white shadow-sm will-change-transform"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right: Global Warning Popover + JSON Export / Import / Reset / Dark Mode */}
          <div className="flex shrink-0 items-center gap-1.5">
            {/* Global Pacing Warning Popover */}
            <div ref={popoverRef} className="relative">
              <button
                type="button"
                onClick={() => setWarningsOpen((v) => !v)}
                aria-label="Cảnh báo lịch trình"
                title="Kiểm tra sức khỏe & cảnh báo lịch trình"
                className={`btn-tactile inline-flex h-8.5 items-center gap-1 rounded-full border px-2.5 text-xs font-bold shadow-xs ${warningBtnTone}`}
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

              <AnimatePresence>
                {warningsOpen && (
                  <motion.div
                    variants={dropdownVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    className="absolute right-0 z-[1300] mt-2 w-80 origin-top-right overflow-hidden rounded-2xl border border-[#D4ECE7] bg-white shadow-2xl will-change-transform sm:w-96 dark:border-slate-700 dark:bg-slate-900"
                  >
                  <div className="flex items-center justify-between border-b border-[#E8F5F3] bg-[#F2FAF8] px-4 py-3 dark:border-slate-800 dark:bg-slate-800/70">
                    <div>
                      <div className="text-xs font-bold text-[#12303B] dark:text-white">
                        Cảnh báo nhịp độ &amp; hợp lý lịch trình
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#54727D] dark:text-slate-400">
                        {counts.total === 0
                          ? 'Lịch trình cân đối, không phát hiện cảnh báo.'
                          : `${counts.danger} nghiêm trọng · ${counts.warning} lưu ý · ${counts.info} gợi ý`}
                      </div>
                    </div>
                  </div>

                  <div className="custom-scrollbar max-h-80 overflow-y-auto p-2.5">
                    {counts.total === 0 ? (
                      <div className="flex flex-col items-center py-6 text-center">
                        <CheckCircle2 className="h-8 w-8 text-[#00A886]" />
                        <p className="mt-2 text-xs font-bold text-[#12303B] dark:text-slate-200">
                          Lịch trình hoàn hảo!
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#54727D] dark:text-slate-400">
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
                              <div className="px-1.5 text-[11px] font-bold tracking-wide text-[#54727D] uppercase dark:text-slate-400">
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
                                  className="flex w-full items-start gap-2 rounded-xl border border-[#E8F5F3] bg-[#F2FAF8]/70 p-2.5 text-left transition hover:border-[#00A886] hover:bg-[#E6F7F4] dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-teal-700"
                                >
                                  {w.severity === 'danger' ? (
                                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF6B5B]" />
                                  ) : w.severity === 'warning' ? (
                                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                                  ) : (
                                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#247BA0]" />
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <span
                                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                        w.severity === 'danger'
                                          ? 'bg-[#FFF0EE] text-[#D94636] dark:bg-rose-950 dark:text-rose-300'
                                          : w.severity === 'warning'
                                          ? 'bg-[#FFF8E6] text-[#A86207] dark:bg-amber-950 dark:text-amber-300'
                                          : 'bg-[#EAF4F9] text-[#1D6483] dark:bg-sky-950 dark:text-sky-300'
                                      }`}
                                    >
                                      {WARNING_CODE_LABEL[w.code]} ({w.code})
                                    </span>
                                    <p className="mt-1 text-xs leading-snug text-[#12303B] dark:text-slate-200">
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
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleFileChange}
            />

            <MorphActionButton
              onClick={handleExport}
              autoDoneMs={1500}
              title="Xuất JSON (Backup)"
              idleIcon={<Download className="h-3.5 w-3.5" />}
              doneIcon={<Check className="h-3.5 w-3.5" />}
              idleLabel="Xuất JSON"
              doneLabel="Đã lưu"
              labelClassName="hidden 2xl:inline-flex"
              className="inline-flex h-8.5 items-center gap-1 rounded-full border border-white/25 bg-white/15 px-2.5 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/25"
              doneClassName="inline-flex h-8.5 items-center gap-1 rounded-full border border-[#00A886] bg-[#00A886] px-2.5 text-xs font-bold text-white shadow-sm"
            />

            <button
              type="button"
              onClick={handleImportClick}
              title="Nhập JSON"
              className="btn-tactile inline-flex h-8.5 items-center gap-1 rounded-full border border-white/25 bg-white/15 px-2.5 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/25"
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
              className={`btn-tactile group inline-flex h-8.5 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold ${
                confirmReset
                  ? 'border-[#FF6B5B] bg-[#FF6B5B] text-white hover:bg-[#F05444]'
                  : 'border-white/25 bg-white/15 text-white backdrop-blur-sm hover:bg-white/25'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-rotate-180" />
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
              title={darkMode ? 'Chế độ sáng (Tropical Teal)' : 'Chế độ tối'}
              className="btn-tactile group inline-flex h-8.5 w-8.5 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-sm hover:bg-white/25"
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-[#FFD166] transition-transform duration-300 group-hover:rotate-45" />
              ) : (
                <Moon className="h-4 w-4 transition-transform duration-300 group-hover:-rotate-12" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet tab bar with layoutId capsule */}
        <div className="relative flex items-center gap-1 overflow-x-auto border-t border-white/15 bg-black/10 px-2 py-1.5 lg:hidden">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors duration-200 active:scale-95 ${
                  isActive ? 'text-[#008F72]' : 'text-white/90 hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="activeMobileHeaderTab"
                    transition={springCrisp}
                    className="absolute inset-0 rounded-full bg-white shadow-xs will-change-transform"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Confirmation Dialog for Deleting Active Tour — rendered via Portal + AnimatePresence */}
      {createPortal(
        <AnimatePresence>
          {deleteModalOpen && activeTour && (
            <motion.div
              key="delete-tour-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={backdropTransition}
              className="no-print fixed inset-0 z-[2000] flex items-center justify-center bg-[#12303B]/55 p-4 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-tour-modal-title"
              onClick={() => setDeleteModalOpen(false)}
            >
              <motion.div
                variants={modalPanelVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="w-full max-w-md overflow-hidden rounded-2xl border border-[#D4ECE7] bg-white shadow-2xl will-change-transform dark:border-slate-800 dark:bg-slate-900"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-[#E8F5F3] bg-[#F2FAF8] px-5 py-3.5 dark:border-slate-800 dark:bg-slate-800/70">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFF0EE] text-[#FF6B5B] dark:bg-rose-950/70 dark:text-rose-400">
                      <Trash2 className="h-4 w-4" />
                    </div>
                    <h2
                      id="delete-tour-modal-title"
                      className="text-base font-bold text-[#12303B] dark:text-white"
                    >
                      Xác nhận xóa tour
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteModalOpen(false)}
                    aria-label="Đóng hộp thoại"
                    className="rounded-full p-1.5 text-[#54727D] transition-colors hover:bg-[#E8F5F3] hover:text-[#12303B] dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="p-5">
                  <p className="text-sm leading-relaxed text-[#54727D] dark:text-slate-300">
                    Bạn có chắc chắn muốn xóa tour{' '}
                    <strong className="text-[#12303B] dark:text-white">
                      &ldquo;{activeTour.title}&rdquo;
                    </strong>{' '}
                    không?
                  </p>
                  <p className="mt-2.5 rounded-xl border border-[#FFC7C0] bg-[#FFF0EE] px-3 py-2.5 text-xs text-[#C63B2C] dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-300">
                    Toàn bộ lịch trình ({activeTour.days.length} ngày), bảng chiết tính, chia tiền
                    nhóm và checklist của tour này sẽ bị xóa khỏi trình duyệt và không thể hoàn tác.
                    {tours.length === 1 &&
                      ' Đây là tour cuối cùng — sau khi xóa bạn có thể tạo tour mới hoặc tải lại tour mẫu bất cứ lúc nào.'}
                  </p>

                  <div className="mt-5 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setDeleteModalOpen(false)}
                      className="btn-tactile rounded-full border border-[#D4ECE7] px-4 py-2 text-xs font-semibold text-[#54727D] hover:bg-[#F2FAF8] dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmDeleteTour}
                      className="btn-tactile inline-flex items-center gap-1.5 rounded-full bg-[#FF6B5B] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#F05444]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Xóa tour này</span>
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
};
