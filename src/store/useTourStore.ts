import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { arrayMove } from '@dnd-kit/sortable';
import type {
  AppTab,
  ChecklistItem,
  CostItem,
  CostingConfig,
  CustomLegRoute,
  CustomRouteMode,
  DayPlan,
  Expense,
  RouteWaypoint,
  Stop,
  TerrainType,
  Tour,
} from '../types/tour';
import { createSeedTours } from '../data/seedTours';
import { autoScheduleStops, createId } from '../utils/geo';
import { validateImportedJson, type ExportPayload } from '../utils/validation';

interface NewTourInput {
  title: string;
  destination: string;
  terrain: TerrainType;
  daysCount: number;
  startDate?: string;
}

interface SyncTimelineResult {
  syncedCount: number;
  totalPerPax: number;
}

interface TourStoreState {
  schemaVersion: 1;
  tours: Tour[];
  activeTourId: string;
  activeDayId: string;
  darkMode: boolean;
  settledTransfers: Record<string, Record<string, boolean>>;

  // Transient UI states
  activeTab: AppTab;
  hoveredStopId: string | null;
  selectedStopId: string | null;
  scrollRequestId: number;
  clickToAddMode: boolean;
  pendingMapCoords: { lat: number; lng: number } | null;

  // Navigation & UI actions
  setActiveTour: (tourId: string) => void;
  setActiveDay: (dayId: string) => void;
  setActiveTab: (tab: AppTab) => void;
  toggleDarkMode: () => void;
  setHoveredStopId: (stopId: string | null) => void;
  setSelectedStopId: (stopId: string | null) => void;
  selectStopFromMap: (stopId: string) => void;
  jumpToWarning: (dayId: string, stopId?: string) => void;
  setClickToAddMode: (enabled: boolean) => void;
  setPendingMapCoords: (coords: { lat: number; lng: number } | null) => void;

  // Tour CRUD
  createTour: (input: NewTourInput) => void;
  updateTourMeta: (
    partial: Partial<Pick<Tour, 'title' | 'destination' | 'startDate' | 'terrain' | 'coverNote'>>
  ) => void;
  deleteTour: (tourId: string) => void;

  // Phase 3: Inclusions / Exclusions & Checklist
  addInclusionItem: (kind: 'inclusions' | 'exclusions', text: string) => void;
  updateInclusionItem: (kind: 'inclusions' | 'exclusions', index: number, text: string) => void;
  deleteInclusionItem: (kind: 'inclusions' | 'exclusions', index: number) => void;
  addChecklistItem: (label: string, group: ChecklistItem['group']) => void;
  toggleChecklistItem: (itemId: string) => void;
  deleteChecklistItem: (itemId: string) => void;
  addQuickChecklistTemplate: () => number;

  // Day CRUD
  addDay: () => void;
  renameDay: (dayId: string, title: string) => void;
  deleteDay: (dayId: string) => void;

  // Stop CRUD & ordering
  addStop: (dayId: string, stopData: Omit<Stop, 'id'>) => void;
  updateStop: (dayId: string, stopId: string, updates: Partial<Omit<Stop, 'id'>>) => void;
  deleteStop: (dayId: string, stopId: string) => void;
  reorderStops: (dayId: string, activeId: string, overId: string) => void;
  moveStopToDay: (fromDayId: string, toDayId: string, stopId: string) => void;
  autoScheduleDay: (dayId: string) => void;

  // Phase 3+: Custom per-leg map routing
  addCustomLegWaypoint: (legKey: string, waypoint: RouteWaypoint, defaultMode?: CustomRouteMode) => void;
  updateCustomLegWaypoint: (legKey: string, index: number, waypoint: RouteWaypoint) => void;
  removeCustomLegWaypoint: (legKey: string, index: number) => void;
  undoCustomLegWaypoint: (legKey: string) => void;
  setCustomLegMode: (legKey: string, mode: CustomRouteMode) => void;
  updateCustomLegMetrics: (legKey: string, distanceKm: number, durationMin: number) => void;
  resetCustomLegRoute: (legKey: string) => void;

  // Phase 2: Tour Costing actions
  updateCostingConfig: (partial: Partial<CostingConfig>) => void;
  addCostItem: (kind: 'fixed' | 'variable', item: Omit<CostItem, 'id'>) => void;
  updateCostItem: (
    kind: 'fixed' | 'variable',
    itemId: string,
    updates: Partial<Omit<CostItem, 'id'>>
  ) => void;
  deleteCostItem: (kind: 'fixed' | 'variable', itemId: string) => void;
  syncTimelineCostsToVariable: () => SyncTimelineResult;

  // Phase 2: Split Bill actions
  addTraveler: (name: string) => void;
  deleteTraveler: (travelerId: string) => void;
  addExpense: (expense: Omit<Expense, 'id'>) => void;
  deleteExpense: (expenseId: string) => void;
  toggleTransferSettled: (transferKey: string) => void;

  // Import / Export / Reset
  exportJson: () => string;
  importJson: (jsonText: string) => { ok: boolean; message: string; count?: number };
  resetToSeed: () => void;
}

const initialSeed = createSeedTours();

function touchTour(tour: Tour): Tour {
  return { ...tour, updatedAt: new Date().toISOString() };
}

function addDaysToIsoDate(isoDate: string | undefined, offset: number): string | undefined {
  if (!isoDate) return undefined;
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return undefined;
  parsed.setDate(parsed.getDate() + offset);
  return parsed.toISOString().slice(0, 10);
}

export const useTourStore = create<TourStoreState>()(
  persist(
    (set, get) => ({
      schemaVersion: 1,
      tours: initialSeed,
      activeTourId: initialSeed[0].id,
      activeDayId: initialSeed[0].days[0].id,
      darkMode: false,
      settledTransfers: {},

      activeTab: 'itinerary',
      hoveredStopId: null,
      selectedStopId: null,
      scrollRequestId: 0,
      clickToAddMode: false,
      pendingMapCoords: null,

      setActiveTour: (tourId) => {
        const target = get().tours.find((t) => t.id === tourId);
        if (!target) return;
        set({
          activeTourId: target.id,
          activeDayId: target.days[0]?.id ?? '',
          hoveredStopId: null,
          selectedStopId: null,
          clickToAddMode: false,
        });
      },

      setActiveDay: (dayId) => {
        set({
          activeDayId: dayId,
          hoveredStopId: null,
          selectedStopId: null,
        });
      },

      setActiveTab: (tab) => set({ activeTab: tab }),

      toggleDarkMode: () => set((s) => ({ darkMode: !s.darkMode })),

      setHoveredStopId: (stopId) => set({ hoveredStopId: stopId }),

      setSelectedStopId: (stopId) => set({ selectedStopId: stopId }),

      selectStopFromMap: (stopId) =>
        set((s) => ({
          selectedStopId: stopId,
          scrollRequestId: s.scrollRequestId + 1,
        })),

      jumpToWarning: (dayId, stopId) =>
        set((s) => ({
          activeTab: 'itinerary',
          activeDayId: dayId,
          selectedStopId: stopId ?? null,
          scrollRequestId: stopId ? s.scrollRequestId + 1 : s.scrollRequestId,
        })),

      setClickToAddMode: (enabled) => set({ clickToAddMode: enabled }),

      setPendingMapCoords: (coords) => set({ pendingMapCoords: coords }),

      createTour: ({ title, destination, terrain, daysCount, startDate }) => {
        const count = Math.max(0, Math.min(14, Number.isFinite(daysCount) ? Math.floor(daysCount) : 0));
        const days: DayPlan[] = Array.from({ length: count }, (_, idx) => ({
          id: createId('day'),
          dayNumber: idx + 1,
          title: idx === 0 ? 'Ngày khởi hành & khám phá' : `Lịch trình ngày ${idx + 1}`,
          date: addDaysToIsoDate(startDate, idx),
          stops: [],
        }));

        const newTour: Tour = {
          schemaVersion: 1,
          id: createId('tour'),
          title: title.trim() || 'Tour mới chưa đặt tên',
          destination: destination.trim() || 'Việt Nam',
          terrain,
          startDate: startDate || undefined,
          coverNote:
            count > 0
              ? `Hành trình ${count} ngày khám phá ${destination.trim() || 'điểm đến mới'}.`
              : `Hành trình mới tại ${destination.trim() || 'Việt Nam'}.`,
          inclusions: [
            'Xe du lịch đời mới đưa đón theo chương trình',
            'Lưu trú khách sạn tiêu chuẩn 2 khách/phòng',
            'Hướng dẫn viên tiếng Việt & bảo hiểm du lịch',
          ],
          exclusions: ['Chi phí cá nhân ngoài chương trình', 'Thuế VAT (nếu xuất hóa đơn)'],
          days,
          costing: {
            groupSizes: [10, 16, 25, 40],
            activeGroupSize: 16,
            markupPercent: 15,
            commissionPercent: 5,
            vatEnabled: true,
            vatPercent: 8,
            focEnabled: true,
            focThreshold: 15,
            roundingStep: 10000,
            fixedCosts: [],
            variableCosts: [],
          },
          travelers: [],
          expenses: [],
          checklist: [
            {
              id: createId('chk'),
              label: 'CCCD / Hộ chiếu & giấy tờ tùy thân',
              group: 'documents',
              checked: false,
            },
          ],
          updatedAt: new Date().toISOString(),
        };

        set((s) => ({
          tours: [newTour, ...s.tours],
          activeTourId: newTour.id,
          activeDayId: days[0]?.id ?? '',
          activeTab: 'itinerary',
          hoveredStopId: null,
          selectedStopId: null,
        }));
      },

      updateTourMeta: (partial) => {
        set((s) => ({
          tours: s.tours.map((tour) => {
            if (tour.id !== s.activeTourId) return tour;
            const nextStartDate =
              'startDate' in partial ? partial.startDate || undefined : tour.startDate;
            const nextDays =
              'startDate' in partial
                ? tour.days.map((d, idx) => ({
                    ...d,
                    date: nextStartDate ? addDaysToIsoDate(nextStartDate, idx) : undefined,
                  }))
                : tour.days;
            return touchTour({
              ...tour,
              ...partial,
              startDate: nextStartDate,
              days: nextDays,
            });
          }),
        }));
      },

      addInclusionItem: (kind, text) => {
        const clean = text.trim();
        if (!clean) return;
        set((s) => ({
          tours: s.tours.map((tour) =>
            tour.id === s.activeTourId
              ? touchTour({ ...tour, [kind]: [...tour[kind], clean] })
              : tour
          ),
        }));
      },

      updateInclusionItem: (kind, index, text) => {
        set((s) => ({
          tours: s.tours.map((tour) => {
            if (tour.id !== s.activeTourId) return tour;
            const next = tour[kind].map((item, i) => (i === index ? text : item));
            return touchTour({ ...tour, [kind]: next });
          }),
        }));
      },

      deleteInclusionItem: (kind, index) => {
        set((s) => ({
          tours: s.tours.map((tour) => {
            if (tour.id !== s.activeTourId) return tour;
            return touchTour({
              ...tour,
              [kind]: tour[kind].filter((_, i) => i !== index),
            });
          }),
        }));
      },

      addChecklistItem: (label, group) => {
        const clean = label.trim();
        if (!clean) return;
        const newItem: ChecklistItem = {
          id: createId('chk'),
          label: clean,
          group,
          checked: false,
        };
        set((s) => ({
          tours: s.tours.map((tour) =>
            tour.id === s.activeTourId
              ? touchTour({ ...tour, checklist: [...tour.checklist, newItem] })
              : tour
          ),
        }));
      },

      toggleChecklistItem: (itemId) => {
        set((s) => ({
          tours: s.tours.map((tour) =>
            tour.id === s.activeTourId
              ? touchTour({
                  ...tour,
                  checklist: tour.checklist.map((item) =>
                    item.id === itemId ? { ...item, checked: !item.checked } : item
                  ),
                })
              : tour
          ),
        }));
      },

      deleteChecklistItem: (itemId) => {
        set((s) => ({
          tours: s.tours.map((tour) =>
            tour.id === s.activeTourId
              ? touchTour({
                  ...tour,
                  checklist: tour.checklist.filter((item) => item.id !== itemId),
                })
              : tour
          ),
        }));
      },

      addQuickChecklistTemplate: () => {
        const state = get();
        const activeTour = state.tours.find((t) => t.id === state.activeTourId);
        if (!activeTour) return 0;

        const baseTemplates: { label: string; group: ChecklistItem['group'] }[] = [
          { label: 'CCCD / Hộ chiếu & mã đặt chỗ vé máy bay/khách sạn', group: 'documents' },
          { label: 'Tiền mặt lẻ, thẻ ATM/Visa & bảo hiểm du lịch', group: 'documents' },
          { label: 'Giày thể thao êm chân cho lịch trình đi bộ nhiều', group: 'clothing' },
          { label: 'Thuốc say xe, đau đầu, tiêu hóa & băng cá nhân', group: 'health' },
          { label: 'Kem chống nắng SPF 50+ & thuốc xịt côn trùng', group: 'health' },
          { label: 'Sạc dự phòng 10.000mAh, dây sạc & ô/áo mưa gấp gọn', group: 'gear' },
        ];

        const terrainTemplates: Record<TerrainType, { label: string; group: ChecklistItem['group'] }[]> = {
          mountain: [
            { label: 'Áo khoác gió / áo len giữ ấm buổi tối vùng núi', group: 'clothing' },
            { label: 'Dầu gió, miếng dán giữ nhiệt & khăn choàng cổ', group: 'health' },
          ],
          coastal: [
            { label: 'Đồ bơi, kính râm, nón rộng vành & dép đi biển', group: 'clothing' },
            { label: 'Túi chống nước điện thoại & khăn microfiber', group: 'gear' },
          ],
          urban: [
            { label: 'Trang phục lịch sự khi vào đền chùa / di tích', group: 'clothing' },
            { label: 'Bình nước cá nhân & túi tote đựng đồ mua sắm', group: 'gear' },
          ],
        };

        const existingLabels = new Set(
          activeTour.checklist.map((item) => item.label.trim().toLowerCase())
        );
        const candidates = [...baseTemplates, ...terrainTemplates[activeTour.terrain]];
        const toAdd: ChecklistItem[] = candidates
          .filter((c) => !existingLabels.has(c.label.trim().toLowerCase()))
          .map((c) => ({
            id: createId('chk'),
            label: c.label,
            group: c.group,
            checked: false,
          }));

        if (toAdd.length === 0) return 0;

        set((s) => ({
          tours: s.tours.map((tour) =>
            tour.id === s.activeTourId
              ? touchTour({ ...tour, checklist: [...tour.checklist, ...toAdd] })
              : tour
          ),
        }));
        return toAdd.length;
      },

      deleteTour: (tourId) => {
        set((s) => {
          const remaining = s.tours.filter((t) => t.id !== tourId);
          const nextActive =
            remaining.length === 0
              ? null
              : s.activeTourId === tourId
              ? remaining[0]
              : remaining.find((t) => t.id === s.activeTourId) ?? remaining[0];
          const { [tourId]: _removedSettled, ...restSettled } = s.settledTransfers;
          const nextActiveDayId =
            !nextActive
              ? ''
              : s.activeTourId === tourId
              ? nextActive.days[0]?.id ?? ''
              : s.activeDayId;
          return {
            tours: remaining,
            activeTourId: nextActive?.id ?? '',
            activeDayId: nextActiveDayId,
            settledTransfers: restSettled,
            hoveredStopId: null,
            selectedStopId: null,
            clickToAddMode: false,
          };
        });
      },

      addDay: () => {
        const state = get();
        const activeTour = state.tours.find((t) => t.id === state.activeTourId);
        if (!activeTour) return;

        const nextNumber = activeTour.days.length + 1;
        const newDay: DayPlan = {
          id: createId('day'),
          dayNumber: nextNumber,
          title: `Lịch trình ngày ${nextNumber}`,
          date: addDaysToIsoDate(activeTour.startDate, nextNumber - 1),
          stops: [],
        };

        set((s) => ({
          tours: s.tours.map((tour) =>
            tour.id === s.activeTourId ? touchTour({ ...tour, days: [...tour.days, newDay] }) : tour
          ),
          activeDayId: newDay.id,
          hoveredStopId: null,
          selectedStopId: null,
        }));
      },

      renameDay: (dayId, title) => {
        const trimmed = title.trim();
        if (!trimmed) return;
        set((s) => ({
          tours: s.tours.map((tour) =>
            tour.id === s.activeTourId
              ? touchTour({
                  ...tour,
                  days: tour.days.map((d) => (d.id === dayId ? { ...d, title: trimmed } : d)),
                })
              : tour
          ),
        }));
      },

      deleteDay: (dayId) => {
        set((s) => {
          const activeTour = s.tours.find((t) => t.id === s.activeTourId);
          if (!activeTour || activeTour.days.length <= 1) return s;

          const filtered = activeTour.days
            .filter((d) => d.id !== dayId)
            .map((d, idx) => ({
              ...d,
              dayNumber: idx + 1,
              date: addDaysToIsoDate(activeTour.startDate, idx) ?? d.date,
            }));

          const nextActiveDayId = s.activeDayId === dayId ? filtered[0].id : s.activeDayId;

          return {
            tours: s.tours.map((tour) =>
              tour.id === s.activeTourId ? touchTour({ ...tour, days: filtered }) : tour
            ),
            activeDayId: nextActiveDayId,
            hoveredStopId: null,
            selectedStopId: null,
          };
        });
      },

      addStop: (dayId, stopData) => {
        const newStop: Stop = {
          ...stopData,
          id: createId('stop'),
        };
        set((s) => ({
          tours: s.tours.map((tour) =>
            tour.id === s.activeTourId
              ? touchTour({
                  ...tour,
                  days: tour.days.map((d) =>
                    d.id === dayId ? { ...d, stops: [...d.stops, newStop] } : d
                  ),
                })
              : tour
          ),
          selectedStopId: newStop.id,
          pendingMapCoords: null,
        }));
      },

      updateStop: (dayId, stopId, updates) => {
        set((s) => ({
          tours: s.tours.map((tour) =>
            tour.id === s.activeTourId
              ? touchTour({
                  ...tour,
                  days: tour.days.map((d) =>
                    d.id === dayId
                      ? {
                          ...d,
                          stops: d.stops.map((st) =>
                            st.id === stopId ? { ...st, ...updates } : st
                          ),
                        }
                      : d
                  ),
                })
              : tour
          ),
        }));
      },

      deleteStop: (dayId, stopId) => {
        set((s) => ({
          tours: s.tours.map((tour) =>
            tour.id === s.activeTourId
              ? touchTour({
                  ...tour,
                  days: tour.days.map((d) =>
                    d.id === dayId ? { ...d, stops: d.stops.filter((st) => st.id !== stopId) } : d
                  ),
                })
              : tour
          ),
          hoveredStopId: s.hoveredStopId === stopId ? null : s.hoveredStopId,
          selectedStopId: s.selectedStopId === stopId ? null : s.selectedStopId,
        }));
      },

      reorderStops: (dayId, activeId, overId) => {
        if (activeId === overId) return;
        set((s) => ({
          tours: s.tours.map((tour) => {
            if (tour.id !== s.activeTourId) return tour;
            return touchTour({
              ...tour,
              days: tour.days.map((d) => {
                if (d.id !== dayId) return d;
                const oldIndex = d.stops.findIndex((st) => st.id === activeId);
                const newIndex = d.stops.findIndex((st) => st.id === overId);
                if (oldIndex === -1 || newIndex === -1) return d;
                return {
                  ...d,
                  stops: arrayMove(d.stops, oldIndex, newIndex),
                };
              }),
            });
          }),
        }));
      },

      moveStopToDay: (fromDayId, toDayId, stopId) => {
        if (fromDayId === toDayId) return;
        set((s) => ({
          tours: s.tours.map((tour) => {
            if (tour.id !== s.activeTourId) return tour;
            const sourceDay = tour.days.find((d) => d.id === fromDayId);
            const targetStop = sourceDay?.stops.find((st) => st.id === stopId);
            if (!targetStop) return tour;

            return touchTour({
              ...tour,
              days: tour.days.map((d) => {
                if (d.id === fromDayId) {
                  return { ...d, stops: d.stops.filter((st) => st.id !== stopId) };
                }
                if (d.id === toDayId) {
                  return { ...d, stops: [...d.stops, targetStop] };
                }
                return d;
              }),
            });
          }),
          hoveredStopId: s.hoveredStopId === stopId ? null : s.hoveredStopId,
          selectedStopId: s.selectedStopId === stopId ? null : s.selectedStopId,
        }));
      },

      autoScheduleDay: (dayId) => {
        set((s) => ({
          tours: s.tours.map((tour) => {
            if (tour.id !== s.activeTourId) return tour;
            return touchTour({
              ...tour,
              days: tour.days.map((d) =>
                d.id === dayId
                  ? { ...d, stops: autoScheduleStops(d.stops, tour.terrain, tour.customRoutes) }
                  : d
              ),
            });
          }),
        }));
      },

      // Phase 3+: Custom per-leg map routing
      addCustomLegWaypoint: (legKey, waypoint, defaultMode = 'road') => {
        set((s) => ({
          tours: s.tours.map((tour) => {
            if (tour.id !== s.activeTourId) return tour;
            const prevMap = tour.customRoutes ?? {};
            const existing: CustomLegRoute = prevMap[legKey] ?? {
              mode: defaultMode,
              waypoints: [],
            };
            return touchTour({
              ...tour,
              customRoutes: {
                ...prevMap,
                [legKey]: {
                  ...existing,
                  waypoints: [...existing.waypoints, waypoint],
                },
              },
            });
          }),
        }));
      },

      updateCustomLegWaypoint: (legKey, index, waypoint) => {
        set((s) => ({
          tours: s.tours.map((tour) => {
            if (tour.id !== s.activeTourId) return tour;
            const prevMap = tour.customRoutes ?? {};
            const existing = prevMap[legKey];
            if (!existing || index < 0 || index >= existing.waypoints.length) return tour;
            const nextWaypoints = existing.waypoints.map((wp, i) => (i === index ? waypoint : wp));
            return touchTour({
              ...tour,
              customRoutes: {
                ...prevMap,
                [legKey]: {
                  ...existing,
                  waypoints: nextWaypoints,
                },
              },
            });
          }),
        }));
      },

      removeCustomLegWaypoint: (legKey, index) => {
        set((s) => ({
          tours: s.tours.map((tour) => {
            if (tour.id !== s.activeTourId) return tour;
            const prevMap = tour.customRoutes ?? {};
            const existing = prevMap[legKey];
            if (!existing) return tour;
            const nextWaypoints = existing.waypoints.filter((_, i) => i !== index);
            // If road mode and no waypoints remain, clean up the custom route entry back to default
            if (nextWaypoints.length === 0 && existing.mode === 'road') {
              const { [legKey]: _removed, ...rest } = prevMap;
              return touchTour({ ...tour, customRoutes: rest });
            }
            return touchTour({
              ...tour,
              customRoutes: {
                ...prevMap,
                [legKey]: {
                  ...existing,
                  waypoints: nextWaypoints,
                },
              },
            });
          }),
        }));
      },

      undoCustomLegWaypoint: (legKey) => {
        set((s) => ({
          tours: s.tours.map((tour) => {
            if (tour.id !== s.activeTourId) return tour;
            const prevMap = tour.customRoutes ?? {};
            const existing = prevMap[legKey];
            if (!existing || existing.waypoints.length === 0) return tour;
            const nextWaypoints = existing.waypoints.slice(0, -1);
            if (nextWaypoints.length === 0 && existing.mode === 'road') {
              const { [legKey]: _removed, ...rest } = prevMap;
              return touchTour({ ...tour, customRoutes: rest });
            }
            return touchTour({
              ...tour,
              customRoutes: {
                ...prevMap,
                [legKey]: {
                  ...existing,
                  waypoints: nextWaypoints,
                },
              },
            });
          }),
        }));
      },

      setCustomLegMode: (legKey, mode) => {
        set((s) => ({
          tours: s.tours.map((tour) => {
            if (tour.id !== s.activeTourId) return tour;
            const prevMap = tour.customRoutes ?? {};
            const existing: CustomLegRoute = prevMap[legKey] ?? {
              mode,
              waypoints: [],
            };
            return touchTour({
              ...tour,
              customRoutes: {
                ...prevMap,
                [legKey]: {
                  ...existing,
                  mode,
                },
              },
            });
          }),
        }));
      },

      updateCustomLegMetrics: (legKey, distanceKm, durationMin) => {
        set((s) => ({
          tours: s.tours.map((tour) => {
            if (tour.id !== s.activeTourId) return tour;
            const prevMap = tour.customRoutes;
            const existing = prevMap?.[legKey];
            if (!existing) return tour;
            if (existing.distanceKm === distanceKm && existing.durationMin === durationMin) {
              return tour;
            }
            return {
              ...tour,
              customRoutes: {
                ...prevMap,
                [legKey]: {
                  ...existing,
                  distanceKm,
                  durationMin,
                },
              },
            };
          }),
        }));
      },

      resetCustomLegRoute: (legKey) => {
        set((s) => ({
          tours: s.tours.map((tour) => {
            if (tour.id !== s.activeTourId) return tour;
            const prevMap = tour.customRoutes ?? {};
            if (!(legKey in prevMap)) return tour;
            const { [legKey]: _removed, ...rest } = prevMap;
            return touchTour({ ...tour, customRoutes: rest });
          }),
        }));
      },

      // Phase 2: Tour Costing
      updateCostingConfig: (partial) => {
        set((s) => ({
          tours: s.tours.map((tour) =>
            tour.id === s.activeTourId
              ? touchTour({
                  ...tour,
                  costing: { ...tour.costing, ...partial },
                })
              : tour
          ),
        }));
      },

      addCostItem: (kind, item) => {
        const newItem: CostItem = {
          ...item,
          id: createId(kind === 'fixed' ? 'fc' : 'vc'),
          source: item.source ?? 'manual',
        };
        set((s) => ({
          tours: s.tours.map((tour) => {
            if (tour.id !== s.activeTourId) return tour;
            const key = kind === 'fixed' ? 'fixedCosts' : 'variableCosts';
            return touchTour({
              ...tour,
              costing: {
                ...tour.costing,
                [key]: [...tour.costing[key], newItem],
              },
            });
          }),
        }));
      },

      updateCostItem: (kind, itemId, updates) => {
        set((s) => ({
          tours: s.tours.map((tour) => {
            if (tour.id !== s.activeTourId) return tour;
            const key = kind === 'fixed' ? 'fixedCosts' : 'variableCosts';
            return touchTour({
              ...tour,
              costing: {
                ...tour.costing,
                [key]: tour.costing[key].map((it) =>
                  it.id === itemId ? { ...it, ...updates } : it
                ),
              },
            });
          }),
        }));
      },

      deleteCostItem: (kind, itemId) => {
        set((s) => ({
          tours: s.tours.map((tour) => {
            if (tour.id !== s.activeTourId) return tour;
            const key = kind === 'fixed' ? 'fixedCosts' : 'variableCosts';
            return touchTour({
              ...tour,
              costing: {
                ...tour.costing,
                [key]: tour.costing[key].filter((it) => it.id !== itemId),
              },
            });
          }),
        }));
      },

      syncTimelineCostsToVariable: () => {
        const state = get();
        const activeTour = state.tours.find((t) => t.id === state.activeTourId);
        if (!activeTour) return { syncedCount: 0, totalPerPax: 0 };

        let ticketSum = 0;
        let ticketCount = 0;
        let foodSum = 0;
        let foodCount = 0;
        let hotelSum = 0;
        let hotelCount = 0;
        let transportSum = 0;
        let transportCount = 0;

        for (const day of activeTour.days) {
          for (const stop of day.stops) {
            const cost = Math.max(0, Number(stop.estimatedCostPerPax) || 0);
            if (cost <= 0) continue;
            if (stop.category === 'attraction' || stop.category === 'activity') {
              ticketSum += cost;
              ticketCount += 1;
            } else if (stop.category === 'food') {
              foodSum += cost;
              foodCount += 1;
            } else if (stop.category === 'hotel') {
              hotelSum += cost;
              hotelCount += 1;
            } else if (stop.category === 'transport') {
              transportSum += cost;
              transportCount += 1;
            }
          }
        }

        const syncedItems: CostItem[] = [];
        if (ticketSum > 0) {
          syncedItems.push({
            id: `tl-ticket-${activeTour.id}`,
            name: `Vé tham quan & trải nghiệm (${ticketCount} điểm từ Timeline)`,
            amount: ticketSum,
            unitLabel: 'khách',
            quantity: 1,
            source: 'timeline',
            category: 'ticket',
          });
        }
        if (foodSum > 0) {
          syncedItems.push({
            id: `tl-food-${activeTour.id}`,
            name: `Ẩm thực & bữa ăn (${foodCount} điểm từ Timeline)`,
            amount: foodSum,
            unitLabel: 'khách',
            quantity: 1,
            source: 'timeline',
            category: 'food',
          });
        }
        if (hotelSum > 0) {
          syncedItems.push({
            id: `tl-hotel-${activeTour.id}`,
            name: `Lưu trú theo lịch trình (${hotelCount} điểm từ Timeline)`,
            amount: hotelSum,
            unitLabel: 'khách',
            quantity: 1,
            source: 'timeline',
            category: 'hotel',
          });
        }
        if (transportSum > 0) {
          syncedItems.push({
            id: `tl-transport-${activeTour.id}`,
            name: `Di chuyển tính theo khách (${transportCount} điểm từ Timeline)`,
            amount: transportSum,
            unitLabel: 'khách',
            quantity: 1,
            source: 'timeline',
            category: 'transport',
          });
        }

        set((s) => ({
          tours: s.tours.map((tour) => {
            if (tour.id !== s.activeTourId) return tour;
            // Remove previous timeline-synced items first to prevent double-counting
            const manualItems = tour.costing.variableCosts.filter(
              (item) => item.source !== 'timeline'
            );
            return touchTour({
              ...tour,
              costing: {
                ...tour.costing,
                variableCosts: [...syncedItems, ...manualItems],
              },
            });
          }),
        }));

        return {
          syncedCount: syncedItems.length,
          totalPerPax: ticketSum + foodSum + hotelSum + transportSum,
        };
      },

      // Phase 2: Split Bill
      addTraveler: (name) => {
        const clean = name.trim();
        if (!clean) return;
        const newTraveler = { id: createId('trav'), name: clean };
        set((s) => ({
          tours: s.tours.map((tour) =>
            tour.id === s.activeTourId
              ? touchTour({ ...tour, travelers: [...tour.travelers, newTraveler] })
              : tour
          ),
        }));
      },

      deleteTraveler: (travelerId) => {
        set((s) => ({
          tours: s.tours.map((tour) => {
            if (tour.id !== s.activeTourId) return tour;
            return touchTour({
              ...tour,
              travelers: tour.travelers.filter((t) => t.id !== travelerId),
              expenses: tour.expenses
                .filter((e) => e.paidById !== travelerId)
                .map((e) => ({
                  ...e,
                  splitAmongIds: e.splitAmongIds.filter((id) => id !== travelerId),
                })),
            });
          }),
        }));
      },

      addExpense: (expense) => {
        const newExp: Expense = {
          ...expense,
          id: createId('exp'),
        };
        set((s) => ({
          tours: s.tours.map((tour) =>
            tour.id === s.activeTourId
              ? touchTour({ ...tour, expenses: [newExp, ...tour.expenses] })
              : tour
          ),
        }));
      },

      deleteExpense: (expenseId) => {
        set((s) => ({
          tours: s.tours.map((tour) =>
            tour.id === s.activeTourId
              ? touchTour({
                  ...tour,
                  expenses: tour.expenses.filter((e) => e.id !== expenseId),
                })
              : tour
          ),
        }));
      },

      toggleTransferSettled: (transferKey) => {
        set((s) => {
          const tourId = s.activeTourId;
          const prevTourMap = s.settledTransfers[tourId] ?? {};
          return {
            settledTransfers: {
              ...s.settledTransfers,
              [tourId]: {
                ...prevTourMap,
                [transferKey]: !prevTourMap[transferKey],
              },
            },
          };
        });
      },

      exportJson: () => {
        const payload: ExportPayload = {
          app: 'PinTour Studio',
          schemaVersion: 1,
          exportedAt: new Date().toISOString(),
          tours: get().tours,
        };
        return JSON.stringify(payload, null, 2);
      },

      importJson: (jsonText) => {
        const result = validateImportedJson(jsonText);
        if (!result.valid || !result.tours) {
          return { ok: false, message: result.error ?? 'Dữ liệu JSON không hợp lệ.' };
        }
        const imported = result.tours;
        set((s) => {
          const existingMap = new Map(s.tours.map((t) => [t.id, t]));
          for (const t of imported) {
            existingMap.set(t.id, t);
          }
          const merged = Array.from(existingMap.values());
          const first = imported[0];
          return {
            tours: merged,
            activeTourId: first.id,
            activeDayId: first.days[0]?.id ?? '',
            hoveredStopId: null,
            selectedStopId: null,
          };
        });
        return {
          ok: true,
          count: imported.length,
          message: `Đã nhập thành công ${imported.length} tour.`,
        };
      },

      resetToSeed: () => {
        const fresh = createSeedTours();
        set({
          schemaVersion: 1,
          tours: fresh,
          activeTourId: fresh[0].id,
          activeDayId: fresh[0].days[0].id,
          settledTransfers: {},
          hoveredStopId: null,
          selectedStopId: null,
          clickToAddMode: false,
          pendingMapCoords: null,
        });
      },
    }),
    {
      name: 'pintour-studio-v1',
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        schemaVersion: state.schemaVersion,
        tours: state.tours,
        activeTourId: state.activeTourId,
        activeDayId: state.activeDayId,
        darkMode: state.darkMode,
        settledTransfers: state.settledTransfers,
      }),
      migrate: (persistedState: unknown, version: number) => {
        const st = persistedState as Partial<TourStoreState> | undefined;
        if (!st || st.schemaVersion !== 1 || !Array.isArray(st.tours)) {
          const fresh = createSeedTours();
          return {
            schemaVersion: 1 as const,
            tours: fresh,
            activeTourId: fresh[0].id,
            activeDayId: fresh[0].days[0].id,
            darkMode: false,
            settledTransfers: {},
          };
        }
        // Migrate pre-Tropical-Teal sessions to default Light Mode cleanly once while preserving all tour data
        if (version < 2) {
          return {
            ...(st as TourStoreState),
            darkMode: false,
          };
        }
        return st as TourStoreState;
      },
    }
  )
);
