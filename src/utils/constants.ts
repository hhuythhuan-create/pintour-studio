import type { BookingStatus, StopCategory, TerrainType } from '../types/tour';

export const CATEGORY_META: Record<
  StopCategory,
  {
    label: string;
    shortLabel: string;
    pinColor: string;
    pillClass: string;
    darkPillClass: string;
  }
> = {
  attraction: {
    label: 'Tham quan',
    shortLabel: 'Tham quan',
    pinColor: '#00A886', // Tropical Teal
    pillClass: 'bg-[#E6F7F4] text-[#007E64] border-[#B6E6DC]',
    darkPillClass: 'dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70',
  },
  food: {
    label: 'Ẩm thực',
    shortLabel: 'Ăn uống',
    pinColor: '#FF6B5B', // Energetic Coral
    pillClass: 'bg-[#FFF0EE] text-[#D94636] border-[#FFC7C0]',
    darkPillClass: 'dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
  },
  hotel: {
    label: 'Lưu trú',
    shortLabel: 'Khách sạn',
    pinColor: '#247BA0', // Ocean Blue
    pillClass: 'bg-[#EAF4F9] text-[#1D6483] border-[#BDE0EE]',
    darkPillClass: 'dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70',
  },
  transport: {
    label: 'Di chuyển',
    shortLabel: 'Di chuyển',
    pinColor: '#F59E0B', // Warm Amber Sun
    pillClass: 'bg-[#FFF8E6] text-[#B4690E] border-[#FDE29B]',
    darkPillClass: 'dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
  },
  activity: {
    label: 'Trải nghiệm',
    shortLabel: 'Hoạt động',
    pinColor: '#8B5CF6', // Vibrant Violet
    pillClass: 'bg-[#F3EEFF] text-[#6D3CE0] border-[#D8C7FE]',
    darkPillClass: 'dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/70',
  },
};

export const BOOKING_STATUS_META: Record<
  BookingStatus,
  {
    label: string;
    dotClass: string;
    badgeClass: string;
  }
> = {
  unbooked: {
    label: 'Chưa đặt',
    dotClass: 'bg-[#8AA6AF]',
    badgeClass:
      'bg-[#F2FAF8] text-[#54727D] border-[#D4ECE7] dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  inquiring: {
    label: 'Đang hỏi giá',
    dotClass: 'bg-[#F59E0B]',
    badgeClass:
      'bg-[#FFF8E6] text-[#A86207] border-[#FDE29B] dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
  },
  deposited: {
    label: 'Đã cọc',
    dotClass: 'bg-[#247BA0]',
    badgeClass:
      'bg-[#EAF4F9] text-[#1D6483] border-[#BDE0EE] dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70',
  },
  confirmed: {
    label: 'Đã xác nhận',
    dotClass: 'bg-[#00A886]',
    badgeClass:
      'bg-[#E6F7F4] text-[#007E64] border-[#B6E6DC] dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
  },
};

export const TERRAIN_META: Record<
  TerrainType,
  {
    label: string;
    speedKmh: number;
    detourFactor: number;
  }
> = {
  mountain: {
    label: 'Đồi núi (~25 km/h)',
    speedKmh: 25,
    detourFactor: 1.32,
  },
  coastal: {
    label: 'Ven biển (~32 km/h)',
    speedKmh: 32,
    detourFactor: 1.22,
  },
  urban: {
    label: 'Đô thị (~32 km/h)',
    speedKmh: 32,
    detourFactor: 1.25,
  },
};
