import React, { useMemo } from 'react';
import {
  Backpack,
  Calendar,
  CheckCircle2,
  Compass,
  Lightbulb,
  MapPin,
  Moon,
  Printer,
  Sun,
  Sunrise,
  Sunset,
  XCircle,
} from 'lucide-react';
import type { ChecklistItem, Stop, Tour } from '../../types/tour';
import { CATEGORY_META, TERRAIN_META } from '../../utils/constants';
import { calculateCostingForGroup, formatCurrencyVnd } from '../../utils/costing';
import { formatDuration, getEndTime, parseTimeToMin } from '../../utils/geo';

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

export const BrochureView: React.FC<BrochureViewProps> = ({ tour }) => {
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

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex-1 bg-slate-100/80 py-6 px-3 sm:px-6 dark:bg-slate-950 print:bg-white print:p-0">
      {/* Action toolbar — hidden when printing */}
      <div className="no-print mx-auto mb-5 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="text-sm font-bold text-slate-900 dark:text-white">
            Xem trước Brochure A4 (Bản in & Xuất PDF)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tự động ẩn thanh công cụ, tối ưu ngắt trang A4 và lấy giá bán tham khảo từ Chiết tính ({activeCosting.groupSize} khách).
          </p>
        </div>

        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700 active:scale-[0.98]"
        >
          <Printer className="h-4 w-4" />
          <span>In / Xuất PDF</span>
        </button>
      </div>

      {/* A4 Magazine Sheet */}
      <article
        data-testid="brochure-sheet"
        className="brochure-sheet mx-auto max-w-[210mm] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xl dark:border-slate-700 print:max-w-none print:rounded-none print:border-0 print:shadow-none"
      >
        {/* Cover Header */}
        <header className="brochure-cover relative overflow-hidden bg-gradient-to-br from-slate-900 via-teal-950 to-emerald-900 px-8 py-9 text-white print:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold tracking-wide text-teal-200 uppercase">
                <Compass className="h-3.5 w-3.5" />
                <span>PinTour Studio · Chương trình du lịch</span>
              </div>

              <h2 className="mt-3 text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
                {tour.title}
              </h2>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-teal-100">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-teal-300" />
                  {tour.destination}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-teal-300" />
                  {durationLabel} ({totalStops} điểm dừng)
                </span>
                {tour.startDate && <span>Khởi hành: {tour.startDate}</span>}
                <span>Địa hình: {TERRAIN_META[tour.terrain].label.split(' (')[0]}</span>
              </div>
            </div>

            {/* Dynamic Reference Selling Price Card */}
            <div
              data-testid="brochure-ref-price"
              className="min-w-[205px] rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-right backdrop-blur-xs"
            >
              <div className="text-[10px] font-semibold tracking-wider text-teal-200 uppercase">
                Giá tham khảo / khách
              </div>
              <div className="mt-1 text-2xl font-bold tracking-tight text-white tabular-nums">
                {activeCosting.finalPrice > 0
                  ? formatCurrencyVnd(activeCosting.finalPrice)
                  : 'Liên hệ báo giá'}
              </div>
              <div className="mt-0.5 text-[11px] text-teal-100/90">
                Áp dụng đoàn {activeCosting.groupSize} khách ·{' '}
                {tour.costing.vatEnabled ? `Gồm VAT ${tour.costing.vatPercent}%` : 'Chưa gồm VAT'}
              </div>
            </div>
          </div>

          {tour.coverNote && (
            <p className="mt-5 border-t border-white/15 pt-4 text-sm leading-relaxed text-slate-200">
              {tour.coverNote}
            </p>
          )}
        </header>

        {/* Body Content */}
        <div className="space-y-7 p-8">
          {/* Day-by-Day Timeline grouped by Sáng / Trưa / Chiều / Tối */}
          <section>
            <div className="mb-4 flex items-center justify-between border-b-2 border-teal-600 pb-2">
              <h3 className="text-base font-bold tracking-tight text-slate-900 uppercase">
                Lịch trình chi tiết từng ngày
              </h3>
              <span className="text-xs font-semibold text-teal-700">{durationLabel}</span>
            </div>

            {tour.days.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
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
                      className="brochure-block rounded-2xl border border-slate-200 bg-slate-50/40 p-4"
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                        <div className="flex items-center gap-2.5">
                          <span className="inline-flex h-7 items-center rounded-lg bg-teal-600 px-2.5 text-xs font-bold text-white">
                            Ngày {day.dayNumber}
                          </span>
                          <h4 className="text-sm font-bold text-slate-900">{day.title}</h4>
                        </div>
                        {day.date && (
                          <span className="text-xs font-medium text-slate-500">{day.date}</span>
                        )}
                      </div>

                      {day.stops.length === 0 ? (
                        <p className="py-2 text-xs italic text-slate-400">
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
                                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-teal-700 uppercase">
                                  <PIcon className="h-3.5 w-3.5" />
                                  <span>{pMeta.label}</span>
                                </div>

                                <div className="space-y-2 border-l-2 border-teal-200 pl-3.5">
                                  {periodStops.map((stop) => {
                                    const cat = CATEGORY_META[stop.category];
                                    return (
                                      <div key={stop.id} className="text-xs">
                                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                          <span className="font-bold tabular-nums text-teal-700">
                                            {stop.startTime} – {getEndTime(stop.startTime, stop.durationMin)}
                                          </span>
                                          <span className="font-bold text-slate-900">
                                            {stop.name}
                                          </span>
                                          <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                                            {cat.label}
                                          </span>
                                          <span className="text-[11px] text-slate-500">
                                            ({formatDuration(stop.durationMin)})
                                          </span>
                                        </div>

                                        {stop.notes && (
                                          <p className="mt-0.5 leading-relaxed text-slate-600">
                                            {stop.notes}
                                          </p>
                                        )}

                                        {stop.tips && (
                                          <p className="mt-0.5 inline-flex items-start gap-1 text-[11px] text-amber-800">
                                            <Lightbulb className="mt-0.5 h-3 w-3 shrink-0 text-amber-600" />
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
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
              <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold tracking-wide text-emerald-800 uppercase">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Giá tour bao gồm
              </h3>
              {tour.inclusions.length === 0 ? (
                <p className="text-xs italic text-slate-400">Chưa cập nhật danh mục bao gồm.</p>
              ) : (
                <ul className="space-y-1.5 text-xs leading-relaxed text-slate-700">
                  {tour.inclusions.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4">
              <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold tracking-wide text-rose-800 uppercase">
                <XCircle className="h-4 w-4 text-rose-600" />
                Không bao gồm
              </h3>
              {tour.exclusions.length === 0 ? (
                <p className="text-xs italic text-slate-400">Chưa cập nhật danh mục không bao gồm.</p>
              ) : (
                <ul className="space-y-1.5 text-xs leading-relaxed text-slate-700">
                  {tour.exclusions.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Key Packing & Prep Notes */}
          {groupedChecklist.length > 0 && (
            <section className="brochure-block rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
              <h3 className="mb-3 flex items-center gap-1.5 text-xs font-bold tracking-wide text-slate-800 uppercase">
                <Backpack className="h-4 w-4 text-teal-600" />
                Lưu ý chuẩn bị hành lý &amp; giấy tờ
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {groupedChecklist.map((g) => (
                  <div key={g.group}>
                    <div className="mb-1 text-[11px] font-bold text-teal-700">{g.label}</div>
                    <ul className="space-y-1 text-xs text-slate-700">
                      {g.items.map((item) => (
                        <li key={item.id} className="flex items-start gap-1.5">
                          <span className="text-teal-600">•</span>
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
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-400">
            <span>Biên soạn bằng PinTour Studio — Lịch trình &amp; Chiết tính Tour</span>
            <span>Cập nhật: {new Date(tour.updatedAt).toLocaleDateString('vi-VN')}</span>
          </footer>
        </div>
      </article>
    </div>
  );
};
