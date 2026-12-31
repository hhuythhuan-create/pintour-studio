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
    pinColor: '#0284C7', // Ocean Azure Primary
    pillClass: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]',
    darkPillClass: 'dark:bg-[#0284C7]/20 dark:text-[#38BDF8] dark:border-[#38BDF8]/30',
  },
  food: {
    label: 'Ẩm thực',
    shortLabel: 'Ăn uống',
    pinColor: '#F97316', // Warm Travel Coral-Orange
    pillClass: 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]',
    darkPillClass: 'dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-400/30',
  },
  hotel: {
    label: 'Lưu trú',
    shortLabel: 'Khách sạn',
    pinColor: '#6366F1', // Indigo
    pillClass: 'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]',
    darkPillClass: 'dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-400/30',
  },
  transport: {
    label: 'Di chuyển',
    shortLabel: 'Di chuyển',
    pinColor: '#0EA5E9', // Sky Azure
    pillClass: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]',
    darkPillClass: 'dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/30',
  },
  activity: {
    label: 'Trải nghiệm',
    shortLabel: 'Hoạt động',
    pinColor: '#8B5CF6', // Violet
    pillClass: 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]',
    darkPillClass: 'dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-400/30',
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
    dotClass: 'bg-[#8AA6C0]',
    badgeClass:
      'bg-[#F3F8FD] text-[#4A657D] border-[#DCEBF7] dark:bg-[#16304F] dark:text-[#94B2CC] dark:border-[#1E3A5F]',
  },
  inquiring: {
    label: 'Đang hỏi giá',
    dotClass: 'bg-[#F59E0B]',
    badgeClass:
      'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A] dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/30',
  },
  deposited: {
    label: 'Đã cọc',
    dotClass: 'bg-[#0284C7]',
    badgeClass:
      'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD] dark:bg-[#0284C7]/20 dark:text-[#38BDF8] dark:border-[#38BDF8]/30',
  },
  confirmed: {
    label: 'Đã xác nhận',
    dotClass: 'bg-[#10B981]',
    badgeClass:
      'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0] dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/30',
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
