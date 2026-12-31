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
import {
  StopModal,
  type StopScheduleDraft,
  type SyncedLocation,
} from './components/StopModal';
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
    setActiveTab,
    setClickToAddMode,
    setSelectedStopId,
    resetToSeed,
  } = useTourStore();

  const [newTourOpen, setNewTourOpen] = useState(false);
  const [stopModalState, setStopModalState] = useState<{
    open: boolean;
    mode: 'add' | 'edit';
    stop?: Stop | null;
    coords?: { lat: number; lng: number } | null;
    place?: PlaceSelectionPayload | null;
    restoredDraft?: StopScheduleDraft | null;
    restoredLocation?: SyncedLocation | null;
  }>({ open: false, mode: 'add' });
  const [mapPickSession, setMapPickSession] = useState<{
    mode: 'add' | 'edit';
    stop?: Stop | null;
    draft: StopScheduleDraft;
    previousLocation: SyncedLocation | null;
  } | null>(null);
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number }>({
    lat: 14.0583,
    lng: 108.2772,
  });
  const [mapFocusTarget, setMapFocusTarget] = useState<{
    lat: number;
    lng: number;
    nonce: number;
  } | null>(null);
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
    setMapPickSession(null);
    setStopModalState({
      open: true,
      mode: 'add',
      stop: null,
      coords: null,
      place: null,
      restoredDraft: null,
      restoredLocation: null,
    });
  };

  const handleRequestMapPick = (
    draft: StopScheduleDraft,
    currentLocation: SyncedLocation | null
  ) => {
    setMapPickSession({
      mode: stopModalState.mode,
      stop: stopModalState.stop ?? null,
      draft,
      previousLocation: currentLocation,
    });
    setStopModalState((prev) => ({ ...prev, open: false }));
    if (activeTab !== 'itinerary') {
      setActiveTab('itinerary');
    }
    setClickToAddMode(true);
  };

  const handleCancelMapPick = useCallback(() => {
    if (!mapPickSession) return;
    setClickToAddMode(false);
    setStopModalState({
      open: true,
      mode: mapPickSession.mode,
      stop: mapPickSession.stop ?? null,
      coords: null,
      place: null,
      restoredDraft: mapPickSession.draft,
      restoredLocation: mapPickSession.previousLocation,
    });
    setMapPickSession(null);
  }, [mapPickSession, setClickToAddMode]);

  const handleMapAddStop = (coords: { lat: number; lng: number }) => {
    if (!activeDay) return;
    if (mapPickSession) {
      setStopModalState({
        open: true,
        mode: mapPickSession.mode,
        stop: mapPickSession.stop ?? null,
        coords,
        place: null,
        restoredDraft: mapPickSession.draft,
        restoredLocation: mapPickSession.previousLocation,
      });
      setMapPickSession(null);
      return;
    }
    setStopModalState({
      open: true,
      mode: 'add',
      stop: null,
      coords,
      place: null,
      restoredDraft: null,
      restoredLocation: null,
    });
  };

  const handleSearchAddStop = (place: PlaceSelectionPayload) => {
    if (!activeDay) {
      notify('info', 'Hãy tạo Ngày 1 trước khi thêm điểm từ tìm kiếm.');
      return;
    }
    if (mapPickSession) {
      setClickToAddMode(false);
      setStopModalState({
        open: true,
        mode: mapPickSession.mode,
        stop: mapPickSession.stop ?? null,
        coords: null,
        place,
        restoredDraft: mapPickSession.draft,
        restoredLocation: mapPickSession.previousLocation,
      });
      setMapPickSession(null);
      return;
    }
    setStopModalState({
      open: true,
      mode: 'add',
      stop: null,
      coords: null,
      place,
      restoredDraft: null,
      restoredLocation: null,
    });
  };

  const handleOpenEditStop = (stop: Stop) => {
    setMapPickSession(null);
    setStopModalState({
      open: true,
      mode: 'edit',
      stop,
      coords: null,
      place: null,
      restoredDraft: null,
      restoredLocation: null,
    });
  };

  const handleSaveStop = (data: Omit<Stop, 'id'>) => {
    if (!activeDay) return;
    if (stopModalState.mode === 'edit' && stopModalState.stop) {
      updateStop(activeDay.id, stopModalState.stop.id, data);
      setSelectedStopId(stopModalState.stop.id);
      notify('success', `Đã cập nhật điểm "${data.name}".`);
    } else {
      addStop(activeDay.id, data);
      notify('success', `Đã thêm "${data.name}" vào Ngày ${activeDay.dayNumber}.`);
    }
    // Smoothly fly map to the newly added or relocated stop
    setMapFocusTarget({ lat: data.lat, lng: data.lng, nonce: Date.now() });
  };

  const handleLoadSeedTours = () => {
    resetToSeed();
    notify('success', 'Đã tải lại 2 tour mẫu (Đà Lạt 3N2Đ & Đà Nẵng – Hội An 4N3Đ).');
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="app-shell-root flex min-h-screen flex-col bg-[#F3F8FD] text-[#0F2942] lg:h-screen lg:overflow-hidden dark:bg-[#0B192C] dark:text-[#EDF5FF]">
        <TopBar
          activeTour={activeTour}
          onOpenNewTour={() => setNewTourOpen(true)}
          onNotify={notify}
        />

      {!activeTour ? (
        <main className="anim-tab-enter flex flex-1 items-center justify-center p-6">
          <div
            data-testid="empty-tours-workspace"
            className="w-full max-w-lg rounded-3xl border border-[#DCEBF7] bg-white p-8 text-center shadow-sm dark:border-[#1E3A5F] dark:bg-[#11253E]"
          >
            <TravelIllustration isDark={darkMode} className="mx-auto h-40 w-56" />
            <h1 className="mt-3 text-xl font-extrabold text-[#0F2942] dark:text-[#EDF5FF]">
              Chưa có tour nào trong danh sách
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#4A657D] dark:text-[#94B2CC]">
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
                className="inline-flex items-center gap-2 rounded-full bg-[#F97316] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors duration-200 hover:bg-[#EA580C]"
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
                className="btn-tactile group inline-flex items-center gap-1.5 rounded-full border border-[#DCEBF7] bg-[#F3F8FD] px-4 py-2.5 text-xs font-semibold text-[#0369A1] hover:border-[#0284C7] hover:bg-[#E0F2FE] hover:text-[#075985] dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#38BDF8] dark:hover:border-[#38BDF8] dark:hover:bg-[#1E3A5F]"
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
          <div className="anim-tab-enter w-full border-r border-[#DCEBF7] lg:h-full lg:min-h-0 lg:w-[42%] lg:min-w-[410px] lg:overflow-hidden dark:border-[#1E3A5F]">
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
            <div className="relative h-full w-full overflow-hidden rounded-2xl border border-[#DCEBF7] shadow-sm dark:border-[#1E3A5F]">
              <MapPanel
                tour={activeTour}
                activeDay={activeDay}
                focusTarget={mapFocusTarget}
                isModalMapPickActive={Boolean(mapPickSession)}
                onCancelModalMapPick={handleCancelMapPick}
                onMapCenterChange={setMapCenter}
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
        mapCenter={mapCenter}
        initialStop={stopModalState.stop}
        initialCoords={stopModalState.coords}
        initialPlace={stopModalState.place}
        restoredDraft={stopModalState.restoredDraft}
        restoredLocation={stopModalState.restoredLocation}
        defaultStartTime={suggestedNextStartTime}
        onClose={() => {
          setMapPickSession(null);
          setStopModalState((s) => ({ ...s, open: false }));
        }}
        onRequestMapPick={handleRequestMapPick}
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
            className="no-print fixed right-4 bottom-4 z-[2100] flex max-w-sm items-center gap-2.5 rounded-2xl border border-[#DCEBF7] bg-white px-4 py-3 text-xs font-semibold text-[#0F2942] shadow-xl will-change-transform dark:border-[#1E3A5F] dark:bg-[#11253E] dark:text-[#EDF5FF]"
          >
            {toast.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0284C7] dark:text-[#38BDF8]" />}
            {toast.type === 'error' && <AlertCircle className="h-4 w-4 shrink-0 text-[#F97316]" />}
            {toast.type === 'info' && <Info className="h-4 w-4 shrink-0 text-[#0EA5E9] dark:text-[#38BDF8]" />}
            <span className="leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-1 rounded-full p-0.5 text-[#4A657D] transition-colors hover:bg-[#F3F8FD] hover:text-[#0F2942] dark:text-[#94B2CC] dark:hover:bg-[#16304F] dark:hover:text-[#EDF5FF]"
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
