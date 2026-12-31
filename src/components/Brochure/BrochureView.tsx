import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Backpack,
  Calendar,
  CheckCircle2,
  Compass,
  Lightbulb,
  MapPin,
  Moon,
  Printer,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  XCircle,
} from 'lucide-react';
import type { ChecklistItem, Stop, Tour } from '../../types/tour';
import { CATEGORY_META, TERRAIN_META } from '../../utils/constants';
import { calculateCostingForGroup, formatCurrencyVnd } from '../../utils/costing';
import { formatDuration, getEndTime, parseTimeToMin } from '../../utils/geo';
import { springMorph } from '../../utils/motion';
import { RollingNumber } from '../MotionPrimitives';

interface BrochureViewProps {
  tour: Tour;
}

type DayPeriod = 'morning' | 'noon' | 'afternoon' | 'evening';

const PERIOD_META: Record<
  DayPeriod,
  { label: string; range: string; icon: React.FC<{ className?: string }> }
> = {
  morning: { label: 'Buổi sáng', range: 'Trước 11:30', icon: Sunrise },
  noon: { label: 'Buổi trưa', range: '11:30 – 13:59', icon: Sun },
  afternoon: { label: 'Buổi chiều', range: '14:00 – 17:59', icon: Sunset },
  evening: { label: 'Buổi tối', range: 'Từ 18:00', icon: Moon },
};

const PERIOD_ORDER: DayPeriod[] = ['morning', 'noon', 'afternoon', 'evening'];

function getStopPeriod(startTime: string): DayPeriod {
  const mins = parseTimeToMin(startTime);
  if (mins < 11 * 60 + 30) return 'morning';
  if (mins < 14 * 60) return 'noon';
  if (mins < 18 * 60) return 'afternoon';
  return 'evening';
}

const CHECKLIST_GROUP_LABELS: Record<ChecklistItem['group'], string> = {
  documents: 'Giấy tờ cần thiết',
  clothing: 'Trang phục gợi ý',
  health: 'Sức khỏe & Y tế',
  gear: 'Đồ dùng cá nhân',
};

const STACK_CARD_GRADIENTS = [
  'linear-gradient(135deg, #00A886 0%, #198EA0 100%)',
  'linear-gradient(135deg, #247BA0 0%, #155B7A 100%)',
  'linear-gradient(135deg, #FF6B5B 0%, #E04F40 100%)',
  'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
];

export const BrochureView: React.FC<BrochureViewProps> = ({ tour }) => {
  const [highlightsFanned, setHighlightsFanned] = useState(false);

  const activeCosting = useMemo(() => {
    const groupSize =
      tour.costing.activeGroupSize > 0
        ? tour.costing.activeGroupSize
        : tour.costing.groupSizes[0] ?? 16;
    return calculateCostingForGroup(tour.costing, groupSize);
  }, [tour.costing]);

  const totalStops = useMemo(
    () => tour.days.reduce((sum, d) => sum + d.stops.length, 0),
    [tour.days]
  );

  const durationLabel =
    tour.days.length > 0
      ? `${tour.days.length} Ngày ${Math.max(0, tour.days.length - 1)} Đêm`
      : 'Chưa thiết lập ngày';

  const groupedChecklist = useMemo(() => {
    return (Object.keys(CHECKLIST_GROUP_LABELS) as ChecklistItem['group'][])
      .map((group) => ({
        group,
        label: CHECKLIST_GROUP_LABELS[group],
        items: tour.checklist.filter((c) => c.group === group),
      }))
      .filter((g) => g.items.length > 0);
  }, [tour.checklist]);

  // Top 4 featured stops for the interactive stacked-card fan showcase
  const highlightCards = useMemo(() => {
    const items: { stop: Stop; dayNumber: number }[] = [];
    for (const day of tour.days) {
      for (const stop of day.stops) {
        if (stop.category === 'attraction' || stop.category === 'activity' || stop.category === 'food') {
          items.push({ stop, dayNumber: day.dayNumber });
        }
        if (items.length >= 4) break;
      }
      if (items.length >= 4) break;
    }
    return items;
  }, [tour.days]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex-1 bg-[#E8F5F3]/80 py-6 px-3 sm:px-6 dark:bg-slate-950 print:bg-white print:p-0">
      {/* Action toolbar — hidden when printing */}
      <div className="no-print mx-auto mb-5 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D4ECE7] bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="text-sm font-extrabold text-[#12303B] dark:text-white">
            Xem trước Brochure A4 (Bản in &amp; Xuất PDF)
          </h1>
          <p className="text-xs text-[#54727D] dark:text-slate-400">
            Tự động ẩn thanh công cụ, tối ưu ngắt trang A4 và lấy giá bán tham khảo từ Chiết tính ({activeCosting.groupSize} khách).
          </p>
        </div>

        <button
          type="button"
          onClick={handlePrint}
          className="btn-tactile inline-flex items-center gap-2 rounded-full bg-[#00A886] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#008F72] hover:shadow-md"
        >
          <Printer className="h-4 w-4" />
          <span>In / Xuất PDF</span>
        </button>
      </div>

      {/* A4 Magazine Sheet */}
      <article
        data-testid="brochure-sheet"
        className="brochure-sheet mx-auto max-w-[210mm] overflow-hidden rounded-2xl border border-[#D4ECE7] bg-white text-[#12303B] shadow-xl dark:border-slate-700 print:max-w-none print:rounded-none print:border-0 print:shadow-none"
      >
        {/* Cover Header — Tropical Teal Ocean Gradient */}
        <header
          className="brochure-cover relative overflow-hidden px-8 py-9 text-white"
          style={{
            background: 'linear-gradient(135deg, #00A886 0%, #198EA0 58%, #247BA0 100%)',
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/18 px-3 py-1 text-[11px] font-bold tracking-wide text-white uppercase">
                <Compass className="h-3.5 w-3.5 text-[#FFD166]" />
                <span>PinTour Studio · Chương trình du lịch</span>
              </div>

              <h2 className="mt-3 text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">
                {tour.title}
              </h2>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-white/90">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[#FFD166]" />
                  {tour.destination}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[#FFD166]" />
                  {durationLabel} ({totalStops} điểm dừng)
                </span>
                {tour.startDate && <span>Khởi hành: {tour.startDate}</span>}
                <span>Địa hình: {TERRAIN_META[tour.terrain].label.split(' (')[0]}</span>
              </div>
            </div>

            {/* Dynamic Reference Selling Price Card */}
            <div
              data-testid="brochure-ref-price"
              className="min-w-[205px] rounded-2xl border border-white/30 bg-white/16 px-4 py-3 text-right backdrop-blur-xs"
            >
              <div className="text-[10px] font-bold tracking-wider text-[#FFD166] uppercase">
                Giá tham khảo / khách
              </div>
              <div className="mt-1 text-2xl font-extrabold tracking-tight text-white tabular-nums">
                {activeCosting.finalPrice > 0 ? (
                  <RollingNumber value={activeCosting.finalPrice} format={formatCurrencyVnd} />
                ) : (
                  'Liên hệ báo giá'
                )}
              </div>
              <div className="mt-0.5 text-[11px] text-white/90">
                Áp dụng đoàn {activeCosting.groupSize} khách ·{' '}
                {tour.costing.vatEnabled ? `Gồm VAT ${tour.costing.vatPercent}%` : 'Chưa gồm VAT'}
              </div>
            </div>
          </div>

          {tour.coverNote && (
            <p className="mt-5 border-t border-white/25 pt-4 text-sm leading-relaxed text-white/95">
              {tour.coverNote}
            </p>
          )}
        </header>

        {/* Body Content */}
        <div className="space-y-7 p-8">
          {/* Interactive Stacked Highlight Cards — fans out smoothly on hover */}
          {highlightCards.length >= 2 && (
            <section className="brochure-block">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#008F72] uppercase">
                  <Sparkles className="h-3.5 w-3.5 text-[#F59E0B]" />
                  <span>Điểm nhấn hành trình nổi bật</span>
                </h3>
                <span className="no-print text-[11px] font-medium text-[#54727D]">
                  Di chuột vào bộ thẻ để xòe quạt
                </span>
              </div>

              {/* Screen interactive stacked deck */}
              <div
                onMouseEnter={() => setHighlightsFanned(true)}
                onMouseLeave={() => setHighlightsFanned(false)}
                onClick={() => setHighlightsFanned((v) => !v)}
                className="no-print relative flex h-44 cursor-pointer items-center justify-center rounded-2xl border border-[#D4ECE7] bg-[#F2FAF8]/70 px-4 py-3"
              >
                {highlightCards.map((item, idx) => {
                  const mid = (highlightCards.length - 1) / 2;
                  const offset = idx - mid;
                  const restRotate = offset * 4.5;
                  const restX = offset * 28;
                  const restY = Math.abs(offset) * 4;

                  const fanRotate = offset * 6;
                  const fanX = offset * 145;
                  const fanY = Math.abs(offset) * 6 - 4;

                  const cat = CATEGORY_META[item.stop.category];
                  return (
                    <motion.div
                      key={item.stop.id}
                      initial={false}
                      animate={{
                        x: highlightsFanned ? fanX : restX,
                        y: highlightsFanned ? fanY : restY,
                        rotate: highlightsFanned ? fanRotate : restRotate,
                        scale: highlightsFanned ? 1.02 : 0.96,
                      }}
                      whileHover={{ y: fanY - 8, scale: 1.06, zIndex: 30 }}
                      transition={springMorph}
                      style={{
                        zIndex: idx + 1,
                        background: STACK_CARD_GRADIENTS[idx % STACK_CARD_GRADIENTS.length],
                      }}
                      className="absolute flex h-34 w-44 flex-col justify-between rounded-2xl border-2 border-white p-3.5 text-white shadow-lg will-change-transform select-none"
                    >
                      <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
                        <span className="rounded-full bg-white/22 px-2 py-0.5">
                          Ngày {item.dayNumber}
                        </span>
                        <span className="text-white/90">{item.stop.startTime}</span>
                      </div>
                      <div>
                        <div className="text-[10px] font-semibold tracking-wide text-[#FFD166] uppercase">
                          {cat.label}
                        </div>
                        <div className="mt-0.5 line-clamp-2 text-xs font-extrabold leading-snug">
                          {item.stop.name}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {/* Clean flat grid for A4 Print */}
              <div className="hidden grid-cols-4 gap-2.5 print:grid">
                {highlightCards.map((item, idx) => (
                  <div
                    key={`print-${item.stop.id}`}
                    style={{ background: STACK_CARD_GRADIENTS[idx % STACK_CARD_GRADIENTS.length] }}
                    className="rounded-xl p-2.5 text-white"
                  >
                    <div className="text-[9px] font-bold text-[#FFD166] uppercase">
                      Ngày {item.dayNumber} · {item.stop.startTime}
                    </div>
                    <div className="mt-1 line-clamp-2 text-[11px] font-extrabold leading-snug">
                      {item.stop.name}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Day-by-Day Timeline grouped by Sáng / Trưa / Chiều / Tối */}
          <section>
            <div className="mb-4 flex items-center justify-between border-b-2 border-[#00A886] pb-2">
              <h3 className="text-base font-extrabold tracking-tight text-[#12303B] uppercase">
                Lịch trình chi tiết từng ngày
              </h3>
              <span className="text-xs font-bold text-[#008F72]">{durationLabel}</span>
            </div>

            {tour.days.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D4ECE7] bg-[#F2FAF8] p-6 text-center text-xs text-[#54727D]">
                Chưa có ngày lịch trình nào trong tour này. Hãy thêm ngày và điểm dừng ở tab Lịch trình &amp; Bản đồ.
              </div>
            ) : (
              <div className="space-y-5">
                {tour.days.map((day) => {
                  const byPeriod: Record<DayPeriod, Stop[]> = {
                    morning: [],
                    noon: [],
                    afternoon: [],
                    evening: [],
                  };
                  for (const st of day.stops) {
                    byPeriod[getStopPeriod(st.startTime)].push(st);
                  }

                  return (
                    <div
                      key={day.id}
                      className="brochure-block rounded-2xl border border-[#D4ECE7] bg-[#F2FAF8]/50 p-4"
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#D4ECE7] pb-2">
                        <div className="flex items-center gap-2.5">
                          <span className="inline-flex h-7 items-center rounded-full bg-[#00A886] px-3 text-xs font-bold text-white">
                            Ngày {day.dayNumber}
                          </span>
                          <h4 className="text-sm font-extrabold text-[#12303B]">{day.title}</h4>
                        </div>
                        {day.date && (
                          <span className="text-xs font-semibold text-[#54727D]">{day.date}</span>
                        )}
                      </div>

                      {day.stops.length === 0 ? (
                        <p className="py-2 text-xs italic text-[#54727D]">
                          Ngày tự do / chưa có điểm dừng cụ thể.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {PERIOD_ORDER.map((period) => {
                            const periodStops = byPeriod[period];
                            if (periodStops.length === 0) return null;
                            const pMeta = PERIOD_META[period];
                            const PIcon = pMeta.icon;

                            return (
                              <div key={period} className="space-y-1.5">
                                <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide text-[#247BA0] uppercase">
                                  <PIcon className="h-3.5 w-3.5" />
                                  <span>{pMeta.label}</span>
                                </div>

                                <div className="space-y-2 border-l-2 border-[#00A886]/35 pl-3.5">
                                  {periodStops.map((stop) => {
                                    const cat = CATEGORY_META[stop.category];
                                    return (
                                      <div key={stop.id} className="text-xs">
                                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                          <span className="font-bold tabular-nums text-[#008F72]">
                                            {stop.startTime} – {getEndTime(stop.startTime, stop.durationMin)}
                                          </span>
                                          <span className="font-extrabold text-[#12303B]">
                                            {stop.name}
                                          </span>
                                          <span className="rounded-full bg-[#E8F5F3] px-2 py-0.5 text-[10px] font-bold text-[#247BA0]">
                                            {cat.label}
                                          </span>
                                          <span className="text-[11px] text-[#54727D]">
                                            ({formatDuration(stop.durationMin)})
                                          </span>
                                        </div>

                                        {stop.notes && (
                                          <p className="mt-0.5 leading-relaxed text-[#54727D]">
                                            {stop.notes}
                                          </p>
                                        )}

                                        {stop.tips && (
                                          <p className="mt-0.5 inline-flex items-start gap-1 text-[11px] font-medium text-[#8A5A00]">
                                            <Lightbulb className="mt-0.5 h-3 w-3 shrink-0 text-[#D9820B]" />
                                            <span>Lưu ý: {stop.tips}</span>
                                          </p>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Inclusions & Exclusions */}
          <section className="brochure-block grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#BEEBE2] bg-[#E6F7F4]/45 p-4">
              <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#008F72] uppercase">
                <CheckCircle2 className="h-4 w-4 text-[#00A886]" />
                Giá tour bao gồm
              </h3>
              {tour.inclusions.length === 0 ? (
                <p className="text-xs italic text-[#54727D]">Chưa cập nhật danh mục bao gồm.</p>
              ) : (
                <ul className="space-y-1.5 text-xs leading-relaxed text-[#12303B]">
                  {tour.inclusions.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#00A886]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-[#FFD3CE] bg-[#FFF0EE]/50 p-4">
              <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#D94A3B] uppercase">
                <XCircle className="h-4 w-4 text-[#FF6B5B]" />
                Không bao gồm
              </h3>
              {tour.exclusions.length === 0 ? (
                <p className="text-xs italic text-[#54727D]">Chưa cập nhật danh mục không bao gồm.</p>
              ) : (
                <ul className="space-y-1.5 text-xs leading-relaxed text-[#12303B]">
                  {tour.exclusions.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#FF6B5B]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Key Packing & Prep Notes */}
          {groupedChecklist.length > 0 && (
            <section className="brochure-block rounded-2xl border border-[#D4ECE7] bg-[#F2FAF8]/70 p-4">
              <h3 className="mb-3 flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#12303B] uppercase">
                <Backpack className="h-4 w-4 text-[#00A886]" />
                Lưu ý chuẩn bị hành lý &amp; giấy tờ
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {groupedChecklist.map((g) => (
                  <div key={g.group}>
                    <div className="mb-1 text-[11px] font-bold text-[#247BA0]">{g.label}</div>
                    <ul className="space-y-1 text-xs text-[#12303B]">
                      {g.items.map((item) => (
                        <li key={item.id} className="flex items-start gap-1.5">
                          <span className="text-[#00A886]">•</span>
                          <span>{item.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Print Footer */}
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#D4ECE7] pt-3 text-[11px] text-[#54727D]">
            <span>Biên soạn bằng PinTour Studio — Lịch trình &amp; Chiết tính Tour</span>
            <span>Cập nhật: {new Date(tour.updatedAt).toLocaleDateString('vi-VN')}</span>
          </footer>
        </div>
      </article>
    </div>
  );
};
