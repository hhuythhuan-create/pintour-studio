export type StopCategory = 'attraction' | 'food' | 'hotel' | 'transport' | 'activity';
export type BookingStatus = 'unbooked' | 'inquiring' | 'deposited' | 'confirmed';
export type TerrainType = 'urban' | 'mountain' | 'coastal';

export interface Stop {
  id: string;
  name: string;
  category: StopCategory;
  address: string;
  lat: number;
  lng: number;
  startTime: string;          // "HH:mm"
  durationMin: number;        // phút
  estimatedCostPerPax: number;// VNĐ
  bookingStatus: BookingStatus;
  notes: string;
  tips?: string;              // giờ mở cửa, trang phục, món nên thử
  mapUrl?: string;
}

export interface DayPlan {
  id: string;
  dayNumber: number;
  title: string;              // VD: "Khám phá trung tâm & Hoàng hôn"
  date?: string;              // "YYYY-MM-DD"
  stops: Stop[];
}

export interface CostItem {
  id: string;
  name: string;
  amount: number;             // VNĐ
  unitLabel: string;          // "trọn gói", "xe/3 ngày", "phòng/đêm", "khách"...
  quantity: number;
  source?: 'manual' | 'timeline';
  category: 'transport' | 'guide' | 'hotel' | 'food' | 'ticket' | 'insurance' | 'other';
}

export interface CostingConfig {
  groupSizes: number[];       // VD: [10, 16, 25, 40]
  activeGroupSize: number;
  customGroupSize?: number;   // Số khách tùy chỉnh (1–999, mặc định 20)
  activeColumnKey?: 'preset' | 'custom';
  markupPercent: number;      // % lợi nhuận
  commissionPercent: number;  // % hoa hồng đại lý (0–30)
  vatEnabled: boolean;
  vatPercent: number;         // thường 8 hoặc 10
  focEnabled: boolean;
  focThreshold: number;       // cứ N khách thì 1 FOC (VD: 15)
  roundingStep: 1000 | 10000;
  fixedCosts: CostItem[];
  variableCosts: CostItem[];
}

export interface Traveler {
  id: string;
  name: string;
}

export interface Expense {
  id: string;
  title: string;
  amount: number;
  paidById: string;
  splitAmongIds: string[];
  category: 'food' | 'hotel' | 'transport' | 'ticket' | 'other';
  settled?: boolean;
}

export interface ChecklistItem {
  id: string;
  label: string;
  group: 'documents' | 'clothing' | 'health' | 'gear';
  checked: boolean;
}

export interface PacingWarning {
  id: string;
  dayId: string;
  stopId?: string;
  code: 'OVERLOADED_DAY' | 'LONG_JUMP' | 'TIME_CONFLICT' | 'MISSING_MEAL' | 'MISSING_HOTEL';
  severity: 'info' | 'warning' | 'danger';
  message: string;
}

export type CustomRouteMode = 'road' | 'freehand';

export interface RouteWaypoint {
  lat: number;
  lng: number;
}

export interface CustomLegRoute {
  mode: CustomRouteMode;
  waypoints: RouteWaypoint[];
  distanceKm?: number;
  durationMin?: number;
}

export interface Tour {
  schemaVersion: 1;
  id: string;
  title: string;
  destination: string;
  terrain: TerrainType;
  startDate?: string;
  coverNote: string;
  inclusions: string[];
  exclusions: string[];
  days: DayPlan[];
  costing: CostingConfig;
  travelers: Traveler[];
  expenses: Expense[];
  checklist: ChecklistItem[];
  customRoutes?: Record<string, CustomLegRoute>;
  updatedAt: string;
}

export interface PlacePreset {
  id: string;
  name: string;
  region: string;
  category: StopCategory;
  address: string;
  lat: number;
  lng: number;
  defaultDurationMin: number;
  defaultCostPerPax: number;
  tips?: string;
}

export type AppTab = 'itinerary' | 'costing' | 'info' | 'brochure';
