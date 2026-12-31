import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, Plane, RotateCcw, X } from 'lucide-react';
import { useTourStore } from './store/useTourStore';
import type { Stop } from './types/tour';
import { getEndTime } from './utils/geo';
import { analyzeTourPacing, type TourPacingReport } from './utils/pacing';
import { springCrisp, toastVariants } from './utils/motion';
import { TopBar } from './components/TopBar';
import { TimelinePanel } from './components/TimelinePanel';
import { MapPanel } from './components/MapPanel';
import { StopModal } from './components/StopModal';
import { NewTourModal } from './components/NewTourModal';
import { CostingView } from './components/Budget/CostingView';
import { ChecklistView } from './components/Checklist/ChecklistView';
import { BrochureView } from './components/Brochure/BrochureView';
import { TravelIllustration } from './components/TravelIllustration';
import type { PlaceSelectionPayload } from './components/Map/PlaceSearchBar';

interface ToastState {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

const EMPTY_PACING_REPORT: TourPacingReport = {
  warnings: [],
  byDay: {},
  byStop: {},
  legWarnings: {},
  counts: { total: 0, danger: 0, warning: 0, info: 0 },
};

export const App: React.FC = () => {
  const {
    tours,
    activeTourId,
    activeDayId,
    activeTab,
    darkMode,
    addStop,
    updateStop,
    resetToSeed,
  } = useTourStore();

  const [newTourOpen, setNewTourOpen] = useState(false);
  const [stopModalState, setStopModalState] = useState<{
    open: boolean;
    mode: 'add' | 'edit';
    stop?: Stop | null;
    coords?: { lat: number; lng: number } | null;
    place?: PlaceSelectionPayload | null;
  }>({ open: false, mode: 'add' });
  const [toast, setToast] = useState<ToastState | null>(null);

  // Sync Tailwind dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const notify = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    const id = Date.now();
    setToast({ id, type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((curr) => (curr?.id === toast.id ? null : curr));
    }, 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const activeTour = useMemo(
    () => tours.find((t) => t.id === activeTourId) ?? tours[0] ?? null,
    [tours, activeTourId]
  );

  const activeDay = useMemo(
    () =>
      activeTour
        ? activeTour.days.find((d) => d.id === activeDayId) ?? activeTour.days[0]
        : undefined,
    [activeTour, activeDayId]
  );

  const pacingReport = useMemo(
    () => (activeTour ? analyzeTourPacing(activeTour) : EMPTY_PACING_REPORT),
    [activeTour]
  );

  const suggestedNextStartTime = useMemo(() => {
    if (!activeDay || activeDay.stops.length === 0) return '08:30';
    const last = activeDay.stops[activeDay.stops.length - 1];
    return getEndTime(last.startTime, last.durationMin + 15);
  }, [activeDay]);

  const handleOpenAddStop = () => {
    if (!activeDay) {
      notify('info', 'Hãy tạo ít nhất 1 ngày trước khi thêm điểm dừng.');
      return;
    }
    setStopModalState({
      open: true,
      mode: 'add',
      stop: null,
      coords: null,
      place: null,
    });
  };

  const handleMapAddStop = (coords: { lat: number; lng: number }) => {
    if (!activeDay) return;
    setStopModalState({
      open: true,
      mode: 'add',
      stop: null,
      coords,
      place: null,
    });
  };

  const handleSearchAddStop = (place: PlaceSelectionPayload) => {
    if (!activeDay) {
      notify('info', 'Hãy tạo Ngày 1 trước khi thêm điểm từ tìm kiếm.');
      return;
    }
    setStopModalState({
      open: true,
      mode: 'add',
      stop: null,
      coords: null,
      place,
    });
  };

  const handleOpenEditStop = (stop: Stop) => {
    setStopModalState({
      open: true,
      mode: 'edit',
      stop,
      coords: null,
      place: null,
    });
  };

  const handleSaveStop = (data: Omit<Stop, 'id'>) => {
    if (!activeDay) return;
    if (stopModalState.mode === 'edit' && stopModalState.stop) {
      updateStop(activeDay.id, stopModalState.stop.id, data);
      notify('success', `Đã cập nhật điểm "${data.name}".`);
    } else {
      addStop(activeDay.id, data);
      notify('success', `Đã thêm "${data.name}" vào Ngày ${activeDay.dayNumber}.`);
    }
  };

  const handleLoadSeedTours = () => {
    resetToSeed();
    notify('success', 'Đã tải lại 2 tour mẫu (Đà Lạt 3N2Đ & Đà Nẵng – Hội An 4N3Đ).');
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="app-shell-root flex min-h-screen flex-col bg-[#F2FAF8] text-[#12303B] lg:h-screen lg:overflow-hidden dark:bg-slate-950 dark:text-slate-100">
        <TopBar
          activeTour={activeTour}
          pacingReport={pacingReport}
          onOpenNewTour={() => setNewTourOpen(true)}
          onNotify={notify}
        />

      {!activeTour ? (
        <main className="anim-tab-enter flex flex-1 items-center justify-center p-6">
          <div
            data-testid="empty-tours-workspace"
            className="w-full max-w-lg rounded-3xl border border-[#D4ECE7] bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <TravelIllustration className="mx-auto h-40 w-56" />
            <h1 className="mt-3 text-xl font-extrabold text-[#12303B] dark:text-white">
              Chưa có tour nào trong danh sách
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#54727D] dark:text-slate-400">
              Bắt đầu lên lịch trình, bản đồ tuyến đường, chiết tính giá tour và xuất Brochure bằng
              cách tạo một tour mới hoặc tải lại 2 tour mẫu có sẵn.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <motion.button
                type="button"
                onClick={() => setNewTourOpen(true)}
                initial="rest"
                whileHover="hover"
                whileTap={{ scale: 0.95 }}
                transition={springCrisp}
                className="inline-flex items-center gap-2 rounded-full bg-[#00A886] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors duration-200 hover:bg-[#FF6B5B]"
              >
                <motion.span
                  variants={{
                    rest: { x: 0, y: 0, rotate: 0 },
                    hover: {
                      x: [0, 3, 5],
                      y: [0, -3.5, -1.5],
                      rotate: [0, -14, -6],
                      transition: { duration: 0.36, ease: [0.22, 1, 0.36, 1] },
                    },
                  }}
                  className="inline-flex items-center will-change-transform"
                >
                  <Plane className="h-4 w-4" />
                </motion.span>
                <span>+ Tạo tour mới</span>
              </motion.button>

              <button
                type="button"
                onClick={handleLoadSeedTours}
                className="btn-tactile group inline-flex items-center gap-1.5 rounded-full border border-[#D4ECE7] bg-[#F2FAF8] px-4 py-2.5 text-xs font-semibold text-[#247BA0] hover:border-[#00A886] hover:bg-[#E6F7F4] hover:text-[#008F72] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-600 dark:hover:bg-teal-950/50 dark:hover:text-teal-300"
              >
                <RotateCcw className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-rotate-180" />
                <span>Tải lại 2 tour mẫu</span>
              </button>
            </div>
          </div>
        </main>
      ) : activeTab === 'itinerary' ? (
        /* IMPORTANT: Never place a CSS transform on the Leaflet ancestor container to keep map clicks pixel-accurate */
        <main key="tab-itinerary" className="flex flex-1 flex-col lg:min-h-0 lg:flex-row lg:overflow-hidden">
          {/* Timeline Pane: 42% on desktop (smooth fade + subtle rise) */}
          <div className="anim-tab-enter w-full border-r border-[#D4ECE7] lg:h-full lg:min-h-0 lg:w-[42%] lg:min-w-[410px] lg:overflow-hidden dark:border-slate-800">
            <TimelinePanel
              tour={activeTour}
              activeDay={activeDay}
              pacingReport={pacingReport}
              onAddStopClick={handleOpenAddStop}
              onEditStopClick={handleOpenEditStop}
              onNotify={notify}
            />
          </div>

          {/* Map Pane: 58% on desktop (opacity-only fade, zero transform!) */}
          <div className="anim-fade-in relative h-[460px] w-full shrink-0 p-2.5 lg:h-full lg:min-h-0 lg:w-[58%] lg:p-3">
            <div className="relative h-full w-full overflow-hidden rounded-2xl border border-[#D4ECE7] shadow-sm dark:border-slate-800">
              <MapPanel
                tour={activeTour}
                activeDay={activeDay}
                onMapAddStop={handleMapAddStop}
                onSearchAddStop={handleSearchAddStop}
                onEditStop={handleOpenEditStop}
              />
            </div>
          </div>
        </main>
      ) : activeTab === 'costing' ? (
        <main key="tab-costing" className="custom-scrollbar flex flex-1 flex-col overflow-y-auto">
          <div className="anim-tab-enter flex flex-1 flex-col">
            <CostingView tour={activeTour} onNotify={notify} />
          </div>
        </main>
      ) : activeTab === 'info' ? (
        <main key="tab-info" className="custom-scrollbar flex flex-1 flex-col overflow-y-auto">
          <div className="anim-tab-enter flex flex-1 flex-col">
            <ChecklistView tour={activeTour} onNotify={notify} />
          </div>
        </main>
      ) : (
        <main
          key="tab-brochure"
          className="custom-scrollbar flex flex-1 flex-col overflow-y-auto print:overflow-visible"
        >
          <div className="anim-tab-enter flex flex-1 flex-col print:animate-none">
            <BrochureView tour={activeTour} />
          </div>
        </main>
      )}

      {/* Modals */}
      <NewTourModal
        open={newTourOpen}
        onClose={() => setNewTourOpen(false)}
        onCreated={(title) => notify('success', `Đã tạo tour "${title}".`)}
      />

      <StopModal
        open={stopModalState.open}
        mode={stopModalState.mode}
        tourDestination={activeTour?.destination ?? ''}
        initialStop={stopModalState.stop}
        initialCoords={stopModalState.coords}
        initialPlace={stopModalState.place}
        defaultStartTime={suggestedNextStartTime}
        onClose={() => setStopModalState((s) => ({ ...s, open: false }))}
        onSave={handleSaveStop}
      />

      {/* Floating Toast with AnimatePresence */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            role="status"
            variants={toastVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="no-print fixed right-4 bottom-4 z-[2100] flex max-w-sm items-center gap-2.5 rounded-2xl border border-[#D4ECE7] bg-white px-4 py-3 text-xs font-semibold text-[#12303B] shadow-xl will-change-transform dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            {toast.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#00A886]" />}
            {toast.type === 'error' && <AlertCircle className="h-4 w-4 shrink-0 text-[#FF6B5B]" />}
            {toast.type === 'info' && <Info className="h-4 w-4 shrink-0 text-[#247BA0]" />}
            <span className="leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-1 rounded-full p-0.5 text-[#54727D] transition-colors hover:bg-[#F2FAF8] hover:text-[#12303B] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </MotionConfig>
  );
};

export default App;
