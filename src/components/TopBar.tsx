import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calculator,
  Check,
  ClipboardCheck,
  Compass,
  Download,
  FileText,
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
import type { AppTab, Tour } from '../types/tour';
import {
  backdropTransition,
  modalPanelVariants,
  springCrisp,
} from '../utils/motion';
import { MorphActionButton } from './MotionPrimitives';
import { TourSelector } from './TourSelector';

interface TopBarProps {
  activeTour: Tour | null;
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

export const TopBar: React.FC<TopBarProps> = ({
  activeTour,
  onOpenNewTour,
  onNotify,
}) => {
  const {
    tours,
    activeTab,
    darkMode,
    setActiveTour,
    setActiveTab,
    toggleDarkMode,
    deleteTour,
    exportJson,
    importJson,
    resetToSeed,
  } = useTourStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [tourPendingDelete, setTourPendingDelete] = useState<Tour | null>(null);

  useEffect(() => {
    if (!tourPendingDelete) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTourPendingDelete(null);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [tourPendingDelete]);

  const handleConfirmDeleteTour = () => {
    if (!tourPendingDelete) return;
    const deletedTitle = tourPendingDelete.title;
    deleteTour(tourPendingDelete.id);
    setTourPendingDelete(null);
    onNotify('info', `Đã xóa tour "${deletedTitle}".`);
  };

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

  return (
    <>
      <header className="app-topbar tropical-header sticky top-0 z-[1200] shadow-md">
        {/* Subtle ocean wave & gentle sunlight sheen in header background */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="absolute -top-12 right-1/4 h-36 w-72 rounded-full bg-[#FDE68A]/18 blur-2xl dark:bg-[#38BDF8]/10" />
          <svg
            className="absolute bottom-0 left-0 h-8 w-full opacity-15 dark:opacity-10"
            viewBox="0 0 1440 60"
            preserveAspectRatio="none"
          >
            <path
              d="M0,34 C240,62 480,6 720,34 C960,62 1200,8 1440,34 L1440,60 L0,60 Z"
              fill="#FFFFFF"
            />
          </svg>
        </div>

        {/* Row 1: Brand + Tour Switcher + Create + (Tabs >= 1280px) + Compact Tools */}
        <div className="relative flex h-14 items-center justify-between gap-2 px-3 lg:px-4">
          {/* Left: Brand + Tour Switcher + Create Tour */}
          <div className="flex shrink-0 items-center gap-2">
            <div className="group flex shrink-0 items-center gap-2">
              <div className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl bg-white/20 text-white ring-1 ring-white/30 backdrop-blur-sm transition-transform duration-200 group-hover:scale-105">
                <Compass className="h-5 w-5 text-[#FDE68A] transition-transform duration-300 group-hover:rotate-45" />
              </div>
              <div className="hidden shrink-0 leading-tight sm:block">
                <div className="text-sm font-extrabold tracking-tight whitespace-nowrap text-white">
                  PinTour <span className="text-[#FDE68A]">Studio</span>
                </div>
                <div className="hidden text-[10px] font-medium whitespace-nowrap text-[#E0F2FE] 2xl:block">
                  Thiết kế &amp; Chiết tính tour
                </div>
              </div>
            </div>

            <div className="hidden h-5 w-px shrink-0 bg-white/25 sm:block" />

            <TourSelector
              tours={tours}
              activeTour={activeTour}
              onSelectTour={setActiveTour}
              onRequestDeleteTour={(tour) => setTourPendingDelete(tour)}
              onOpenNewTour={onOpenNewTour}
            />

            <motion.button
              type="button"
              onClick={onOpenNewTour}
              initial="rest"
              whileHover="hover"
              whileTap={{ scale: 0.95 }}
              transition={springCrisp}
              className="inline-flex h-8.5 shrink-0 items-center gap-1.5 rounded-full bg-[#F97316] px-3 text-xs font-bold whitespace-nowrap text-white shadow-sm transition-colors duration-200 hover:bg-[#EA580C] will-change-transform"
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
                className="inline-flex shrink-0 items-center will-change-transform"
              >
                <Plane className="h-3.5 w-3.5" />
              </motion.span>
              <span className="hidden sm:inline">+ Tạo tour mới</span>
              <span className="sm:hidden">+ Mới</span>
            </motion.button>
          </div>

          {/* Center: 4 Main Navigation Tabs — inline on >= 1280px (xl:flex), drops to clean Row 2 below 1280px */}
          <nav
            aria-label="Chuyển mục chính"
            className="hidden shrink-0 items-center gap-0.5 rounded-full bg-white/15 p-1 ring-1 ring-white/20 backdrop-blur-md xl:flex"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors duration-200 active:scale-95 2xl:px-3.5 2xl:text-[13px] ${
                    isActive
                      ? 'text-[#0369A1] dark:text-[#38BDF8]'
                      : 'text-white/90 hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="activeHeaderTab"
                      transition={springCrisp}
                      className="absolute inset-0 rounded-full bg-white shadow-sm will-change-transform dark:bg-[#11253E]"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right: Compact Icon-Only Utility Group (Export JSON / Import JSON / Reset / Theme) */}
          <div className="flex shrink-0 items-center gap-1.5">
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
              title="Xuất JSON"
              aria-label="Xuất JSON"
              idleIcon={<Download className="h-3.5 w-3.5" />}
              doneIcon={<Check className="h-3.5 w-3.5" />}
              className="inline-flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-sm hover:bg-white/25"
              doneClassName="inline-flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full border border-white bg-white text-[#0369A1] shadow-sm"
            />

            <button
              type="button"
              onClick={handleImportClick}
              title="Nhập JSON"
              aria-label="Nhập JSON"
              className="btn-tactile inline-flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-sm hover:bg-white/25"
            >
              <Upload className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleReset}
              aria-label="Khôi phục dữ liệu mẫu"
              title={
                confirmReset
                  ? 'Nhấn lại để xác nhận khôi phục dữ liệu mẫu'
                  : 'Khôi phục dữ liệu mẫu'
              }
              className={`btn-tactile group inline-flex h-8.5 shrink-0 items-center justify-center gap-1 rounded-full border text-xs font-semibold ${
                confirmReset
                  ? 'border-[#F97316] bg-[#F97316] px-2.5 text-white hover:bg-[#EA580C]'
                  : 'w-8.5 border-white/25 bg-white/15 text-white backdrop-blur-sm hover:bg-white/25'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-rotate-180" />
              {confirmReset && <span className="whitespace-nowrap">Xác nhận?</span>}
            </button>

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={
                darkMode
                  ? 'Đang ở chế độ tối — Bấm để chuyển sang sáng'
                  : 'Đang ở chế độ sáng — Bấm để chuyển sang tối'
              }
              title={
                darkMode
                  ? 'Đang ở chế độ tối — Bấm để chuyển sang sáng'
                  : 'Đang ở chế độ sáng — Bấm để chuyển sang tối'
              }
              className={`btn-tactile group relative inline-flex h-8.5 w-8.5 shrink-0 items-center justify-center overflow-hidden rounded-full border backdrop-blur-sm transition-colors duration-200 ${
                darkMode
                  ? 'border-[#BAE6FD]/60 bg-white/22 text-white ring-1 ring-[#38BDF8]/35 hover:bg-white/30'
                  : 'border-white/25 bg-white/15 text-white hover:bg-white/25'
              }`}
            >
              <AnimatePresence mode="wait" initial={false}>
                {darkMode ? (
                  <motion.span
                    key="theme-icon-dark"
                    initial={{ opacity: 0, scale: 0.6, rotate: -35 }}
                    animate={{ opacity: 1, scale: 1, rotate: 0 }}
                    exit={{ opacity: 0, scale: 0.6, rotate: 35 }}
                    transition={springCrisp}
                    className="relative inline-flex items-center justify-center will-change-transform"
                  >
                    <Moon className="h-4 w-4 text-white transition-transform duration-300 group-hover:-rotate-12" />
                    <span
                      aria-hidden="true"
                      className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-[#BAE6FD]"
                    />
                  </motion.span>
                ) : (
                  <motion.span
                    key="theme-icon-light"
                    initial={{ opacity: 0, scale: 0.6, rotate: 35 }}
                    animate={{ opacity: 1, scale: 1, rotate: 0 }}
                    exit={{ opacity: 0, scale: 0.6, rotate: -35 }}
                    transition={springCrisp}
                    className="inline-flex items-center justify-center will-change-transform"
                  >
                    <Sun className="h-4 w-4 text-[#FDE68A] transition-transform duration-300 group-hover:rotate-45" />
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          </div>
        </div>

        {/* Row 2 (< 1280px): 4 Main Tabs cleanly centered without crowding Row 1 */}
        <div className="relative flex items-center justify-start gap-1 overflow-x-auto border-t border-white/15 bg-black/10 px-3 py-1.5 sm:justify-center xl:hidden">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors duration-200 active:scale-95 ${
                  isActive
                    ? 'text-[#0369A1] dark:text-[#38BDF8]'
                    : 'text-white/90 hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="activeSubRowHeaderTab"
                    transition={springCrisp}
                    className="absolute inset-0 rounded-full bg-white shadow-xs will-change-transform dark:bg-[#11253E]"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                <span className="relative z-10 hidden sm:inline">{tab.label}</span>
                <span className="relative z-10 sm:hidden">{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Confirmation Dialog for Deleting Selected Tour — rendered via Portal + AnimatePresence */}
      {createPortal(
        <AnimatePresence>
          {tourPendingDelete && (
            <motion.div
              key="delete-tour-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={backdropTransition}
              className="no-print fixed inset-0 z-[2000] flex items-center justify-center bg-[#0B192C]/60 p-4 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-tour-modal-title"
              onClick={() => setTourPendingDelete(null)}
            >
              <motion.div
                variants={modalPanelVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="w-full max-w-md overflow-hidden rounded-2xl border border-[#DCEBF7] bg-white shadow-2xl will-change-transform dark:border-[#1E3A5F] dark:bg-[#11253E]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-[#DCEBF7] bg-[#F3F8FD] px-5 py-3.5 dark:border-[#1E3A5F] dark:bg-[#16304F]">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFF7ED] text-[#F97316] dark:bg-orange-500/15 dark:text-orange-300">
                      <Trash2 className="h-4 w-4" />
                    </div>
                    <h2
                      id="delete-tour-modal-title"
                      className="text-base font-bold text-[#0F2942] dark:text-[#EDF5FF]"
                    >
                      Xác nhận xóa tour
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTourPendingDelete(null)}
                    aria-label="Đóng hộp thoại"
                    className="rounded-full p-1.5 text-[#4A657D] transition-colors hover:bg-[#E0F2FE] hover:text-[#0F2942] dark:text-[#94B2CC] dark:hover:bg-[#1E3A5F] dark:hover:text-[#EDF5FF]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="p-5">
                  <p className="text-sm leading-relaxed text-[#4A657D] dark:text-[#94B2CC]">
                    Bạn có chắc chắn muốn xóa tour{' '}
                    <strong className="text-[#0F2942] dark:text-[#EDF5FF]">
                      &ldquo;{tourPendingDelete.title}&rdquo;
                    </strong>{' '}
                    không?
                  </p>
                  <p className="mt-2.5 rounded-xl border border-[#FED7AA] bg-[#FFF7ED] px-3 py-2.5 text-xs text-[#C2410C] dark:border-orange-400/30 dark:bg-orange-500/10 dark:text-orange-300">
                    Toàn bộ lịch trình ({tourPendingDelete.days.length} ngày), bảng chiết tính, chia
                    tiền nhóm và checklist của tour này sẽ bị xóa khỏi trình duyệt và không thể hoàn
                    tác.
                    {tours.length === 1 &&
                      ' Đây là tour cuối cùng — sau khi xóa bạn có thể tạo tour mới hoặc tải lại tour mẫu bất cứ lúc nào.'}
                  </p>

                  <div className="mt-5 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setTourPendingDelete(null)}
                      className="btn-tactile rounded-full border border-[#DCEBF7] px-4 py-2 text-xs font-semibold text-[#4A657D] hover:bg-[#F3F8FD] dark:border-[#1E3A5F] dark:text-[#94B2CC] dark:hover:bg-[#16304F]"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmDeleteTour}
                      className="btn-tactile inline-flex items-center gap-1.5 rounded-full bg-[#F97316] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#EA580C]"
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
