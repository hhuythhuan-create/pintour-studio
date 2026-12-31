import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Backpack,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileBadge2,
  HeartPulse,
  MapPin,
  Mountain,
  Plus,
  Shirt,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { ChecklistItem, TerrainType, Tour } from '../../types/tour';
import { useTourStore } from '../../store/useTourStore';
import { TERRAIN_META } from '../../utils/constants';
import { springData } from '../../utils/motion';
import { MorphActionButton, RollingNumber } from '../MotionPrimitives';

interface ChecklistViewProps {
  tour: Tour;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const CHECKLIST_GROUPS: {
  id: ChecklistItem['group'];
  label: string;
  icon: React.FC<{ className?: string }>;
  accentClass: string;
}[] = [
  {
    id: 'documents',
    label: 'Giấy tờ',
    icon: FileBadge2,
    accentClass: 'text-[#247BA0] bg-[#EAF4F9] dark:text-sky-400 dark:bg-sky-950/60',
  },
  {
    id: 'clothing',
    label: 'Trang phục',
    icon: Shirt,
    accentClass: 'text-[#008F72] bg-[#E6F7F4] dark:text-teal-400 dark:bg-teal-950/60',
  },
  {
    id: 'health',
    label: 'Sức khỏe & Thuốc',
    icon: HeartPulse,
    accentClass: 'text-[#D94A3B] bg-[#FFF0EE] dark:text-rose-400 dark:bg-rose-950/60',
  },
  {
    id: 'gear',
    label: 'Đồ dùng cá nhân',
    icon: Backpack,
    accentClass: 'text-[#B4690E] bg-[#FFF8E6] dark:text-amber-400 dark:bg-amber-950/60',
  },
];

export const ChecklistView: React.FC<ChecklistViewProps> = ({ tour, onNotify }) => {
  const {
    updateTourMeta,
    addInclusionItem,
    updateInclusionItem,
    deleteInclusionItem,
    addChecklistItem,
    toggleChecklistItem,
    deleteChecklistItem,
    addQuickChecklistTemplate,
  } = useTourStore();

  const [newInclusion, setNewInclusion] = useState('');
  const [newExclusion, setNewExclusion] = useState('');
  const [newCheckLabel, setNewCheckLabel] = useState('');
  const [newCheckGroup, setNewCheckGroup] = useState<ChecklistItem['group']>('documents');

  const checklistStats = useMemo(() => {
    const total = tour.checklist.length;
    const done = tour.checklist.filter((c) => c.checked).length;
    const percent = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, percent };
  }, [tour.checklist]);

  const handleAddInclusion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInclusion.trim()) return;
    addInclusionItem('inclusions', newInclusion);
    setNewInclusion('');
  };

  const handleAddExclusion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExclusion.trim()) return;
    addInclusionItem('exclusions', newExclusion);
    setNewExclusion('');
  };

  const handleAddChecklist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCheckLabel.trim()) return;
    addChecklistItem(newCheckLabel, newCheckGroup);
    setNewCheckLabel('');
  };

  const handleQuickTemplate = () => {
    const added = addQuickChecklistTemplate();
    if (added === 0) {
      onNotify('info', 'Tất cả các mục trong mẫu chuẩn bị nhanh đã có sẵn trong checklist.');
    } else {
      onNotify('success', `Đã thêm ${added} mục chuẩn bị nhanh phù hợp với địa hình tour.`);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 p-4 lg:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-[#12303B] dark:text-white">
            Thông tin Tour &amp; Checklist chuẩn bị
          </h1>
          <p className="text-xs text-[#54727D] dark:text-slate-400">
            Chỉnh sửa thông tin chương trình, danh mục Bao gồm / Không bao gồm và theo dõi tiến độ chuẩn bị hành lý.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-[#00A886]/40 bg-[#E6F7F4] px-3.5 py-1.5 text-xs font-bold text-[#008F72] shadow-xs dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-300">
          <ClipboardCheck className="h-4 w-4 text-[#00A886]" />
          <span>
            Checklist: {checklistStats.done}/{checklistStats.total} (
            <RollingNumber value={checklistStats.percent} format={(v) => `${v}%`} />)
          </span>
        </div>
      </div>

      {/* Section 1: Editable Tour Metadata */}
      <section className="rounded-2xl border border-[#D4ECE7] bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-4 text-sm font-extrabold text-[#12303B] dark:text-white">
          Thông tin tổng quan chương trình
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="md:col-span-2">
            <label
              htmlFor="meta-tour-title"
              className="mb-1 block text-xs font-bold text-[#12303B] dark:text-slate-300"
            >
              Tên chương trình tour
            </label>
            <input
              id="meta-tour-title"
              type="text"
              value={tour.title}
              onChange={(e) => updateTourMeta({ title: e.target.value })}
              className="w-full rounded-xl border border-[#D4ECE7] bg-white px-3 py-2 text-sm font-bold text-[#12303B] outline-none focus:border-[#00A886] focus:ring-2 focus:ring-[#00A886]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="meta-tour-dest"
              className="mb-1 flex items-center gap-1 text-xs font-bold text-[#12303B] dark:text-slate-300"
            >
              <MapPin className="h-3.5 w-3.5 text-[#00A886] dark:text-teal-400" />
              Điểm đến chính
            </label>
            <input
              id="meta-tour-dest"
              type="text"
              value={tour.destination}
              onChange={(e) => updateTourMeta({ destination: e.target.value })}
              className="w-full rounded-xl border border-[#D4ECE7] bg-white px-3 py-2 text-sm text-[#12303B] outline-none focus:border-[#00A886] focus:ring-2 focus:ring-[#00A886]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="meta-tour-start"
                className="mb-1 flex items-center gap-1 text-xs font-bold text-[#12303B] dark:text-slate-300"
              >
                <Calendar className="h-3.5 w-3.5 text-[#00A886] dark:text-teal-400" />
                Khởi hành
              </label>
              <input
                id="meta-tour-start"
                type="date"
                value={tour.startDate ?? ''}
                onChange={(e) => updateTourMeta({ startDate: e.target.value })}
                className="w-full rounded-xl border border-[#D4ECE7] bg-white px-2.5 py-2 text-xs font-semibold text-[#12303B] outline-none focus:border-[#00A886] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="meta-tour-terrain"
                className="mb-1 flex items-center gap-1 text-xs font-bold text-[#12303B] dark:text-slate-300"
              >
                <Mountain className="h-3.5 w-3.5 text-[#00A886] dark:text-teal-400" />
                Địa hình
              </label>
              <select
                id="meta-tour-terrain"
                value={tour.terrain}
                onChange={(e) => updateTourMeta({ terrain: e.target.value as TerrainType })}
                className="w-full rounded-xl border border-[#D4ECE7] bg-white px-2.5 py-2 text-xs font-semibold text-[#12303B] outline-none focus:border-[#00A886] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {(Object.keys(TERRAIN_META) as TerrainType[]).map((key) => (
                  <option key={key} value={key}>
                    {TERRAIN_META[key].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="md:col-span-2 lg:col-span-4">
            <label
              htmlFor="meta-cover-note"
              className="mb-1 block text-xs font-bold text-[#12303B] dark:text-slate-300"
            >
              Mô tả nổi bật / Lời giới thiệu bìa Brochure
            </label>
            <textarea
              id="meta-cover-note"
              rows={2}
              value={tour.coverNote}
              onChange={(e) => updateTourMeta({ coverNote: e.target.value })}
              placeholder="Tóm tắt điểm nhấn của hành trình để hiển thị trên trang bìa Brochure..."
              className="w-full rounded-xl border border-[#D4ECE7] bg-white px-3 py-2 text-sm text-[#12303B] outline-none focus:border-[#00A886] focus:ring-2 focus:ring-[#00A886]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>
      </section>

      {/* Section 2: Editable Inclusions & Exclusions */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Inclusions */}
        <section className="rounded-2xl border border-[#D4ECE7] bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4.5 w-4.5 text-[#00A886]" />
              <h2 className="text-sm font-extrabold text-[#12303B] dark:text-white">
                Bao gồm (Inclusions) — {tour.inclusions.length}
              </h2>
            </div>
          </div>

          <div className="space-y-2">
            {tour.inclusions.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#D4ECE7] py-4 text-center text-xs text-[#54727D] dark:border-slate-800">
                Chưa có mục nào trong danh sách Bao gồm.
              </p>
            ) : (
              tour.inclusions.map((item, idx) => (
                <div
                  key={`inc-${idx}`}
                  className="flex items-center gap-2 rounded-xl border border-[#BEEBE2] bg-[#E6F7F4]/50 px-3 py-1.5 dark:border-emerald-900/50 dark:bg-emerald-950/20"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#00A886]" />
                  <input
                    type="text"
                    value={item}
                    onChange={(e) => updateInclusionItem('inclusions', idx, e.target.value)}
                    aria-label={`Mục bao gồm ${idx + 1}`}
                    className="flex-1 bg-transparent text-xs font-semibold text-[#12303B] outline-none dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => deleteInclusionItem('inclusions', idx)}
                    title="Xóa mục này"
                    className="rounded-md p-1 text-[#54727D] hover:bg-[#FFF0EE] hover:text-[#FF6B5B] dark:hover:bg-rose-950/60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAddInclusion} className="mt-3 flex gap-2">
            <input
              type="text"
              value={newInclusion}
              onChange={(e) => setNewInclusion(e.target.value)}
              placeholder="Thêm mục bao gồm (VD: Nước suối 2 chai/ngày)..."
              aria-label="Thêm mục bao gồm"
              className="flex-1 rounded-full border border-[#D4ECE7] bg-[#F2FAF8] px-3.5 py-2 text-xs text-[#12303B] outline-none focus:border-[#00A886] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <button
              type="submit"
              className="btn-tactile group inline-flex items-center gap-1 rounded-full bg-[#00A886] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#008F72] hover:shadow-md"
            >
              <Plus className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90" />
              <span>Thêm</span>
            </button>
          </form>
        </section>

        {/* Exclusions */}
        <section className="rounded-2xl border border-[#D4ECE7] bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <XCircle className="h-4.5 w-4.5 text-[#FF6B5B]" />
              <h2 className="text-sm font-extrabold text-[#12303B] dark:text-white">
                Không bao gồm (Exclusions) — {tour.exclusions.length}
              </h2>
            </div>
          </div>

          <div className="space-y-2">
            {tour.exclusions.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#D4ECE7] py-4 text-center text-xs text-[#54727D] dark:border-slate-800">
                Chưa có mục nào trong danh sách Không bao gồm.
              </p>
            ) : (
              tour.exclusions.map((item, idx) => (
                <div
                  key={`exc-${idx}`}
                  className="flex items-center gap-2 rounded-xl border border-[#FFD3CE] bg-[#FFF0EE]/55 px-3 py-1.5 dark:border-rose-900/50 dark:bg-rose-950/20"
                >
                  <XCircle className="h-3.5 w-3.5 shrink-0 text-[#FF6B5B]" />
                  <input
                    type="text"
                    value={item}
                    onChange={(e) => updateInclusionItem('exclusions', idx, e.target.value)}
                    aria-label={`Mục không bao gồm ${idx + 1}`}
                    className="flex-1 bg-transparent text-xs font-semibold text-[#12303B] outline-none dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => deleteInclusionItem('exclusions', idx)}
                    title="Xóa mục này"
                    className="rounded-md p-1 text-[#54727D] hover:bg-[#FFF0EE] hover:text-[#FF6B5B] dark:hover:bg-rose-950/60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAddExclusion} className="mt-3 flex gap-2">
            <input
              type="text"
              value={newExclusion}
              onChange={(e) => setNewExclusion(e.target.value)}
              placeholder="Thêm mục không bao gồm (VD: Tiền tip HDV & tài xế)..."
              aria-label="Thêm mục không bao gồm"
              className="flex-1 rounded-full border border-[#D4ECE7] bg-[#F2FAF8] px-3.5 py-2 text-xs text-[#12303B] outline-none focus:border-[#FF6B5B] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <button
              type="submit"
              className="btn-tactile group inline-flex items-center gap-1 rounded-full bg-[#FF6B5B] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#e55a4b] hover:shadow-md"
            >
              <Plus className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90" />
              <span>Thêm</span>
            </button>
          </form>
        </section>
      </div>

      {/* Section 3: Grouped Packing & Prep Checklist */}
      <section className="rounded-2xl border border-[#D4ECE7] bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-[#12303B] dark:text-white">
              Checklist chuẩn bị &amp; Hành lý theo nhóm
            </h2>
            <p className="text-xs text-[#54727D] dark:text-slate-400">
              Hoàn thành{' '}
              <strong className="text-[#00A886] dark:text-teal-400">
                {checklistStats.done}/{checklistStats.total}
              </strong>{' '}
              mục ({checklistStats.percent}%)
            </p>
          </div>

          <MorphActionButton
            onClick={handleQuickTemplate}
            autoDoneMs={1500}
            idleIcon={<Sparkles className="h-3.5 w-3.5" />}
            doneIcon={<Check className="h-3.5 w-3.5" />}
            idleLabel="Thêm mẫu chuẩn bị nhanh"
            doneLabel="Đã áp dụng mẫu"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#F0BC42] bg-[#FFD166]/35 px-3.5 py-2 text-xs font-bold text-[#8A5A00] hover:bg-[#FFD166]/55 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
            doneClassName="inline-flex items-center gap-1.5 rounded-full border border-[#00A886] bg-[#00A886] px-3.5 py-2 text-xs font-bold text-white"
          />
        </div>

        {/* GPU-only Progress Bar (scaleX transform via springData — zero width layout animation) */}
        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#E8F5F3] dark:bg-slate-800">
          <motion.div
            data-testid="checklist-progress-bar"
            initial={false}
            animate={{ scaleX: checklistStats.percent / 100 }}
            transition={springData}
            style={{
              originX: 0,
              background: 'linear-gradient(90deg, #00A886 0%, #247BA0 100%)',
            }}
            className="h-full w-full rounded-full will-change-transform"
          />
        </div>

        {/* Quick Add Checklist Item Form */}
        <form onSubmit={handleAddChecklist} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <select
            aria-label="Nhóm checklist"
            value={newCheckGroup}
            onChange={(e) => setNewCheckGroup(e.target.value as ChecklistItem['group'])}
            className="rounded-full border border-[#D4ECE7] bg-[#F2FAF8] px-3.5 py-2 text-xs font-bold text-[#12303B] outline-none focus:border-[#00A886] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {CHECKLIST_GROUPS.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={newCheckLabel}
            onChange={(e) => setNewCheckLabel(e.target.value)}
            placeholder="Nhập vật dụng / đầu việc cần chuẩn bị..."
            aria-label="Nội dung checklist mới"
            className="flex-1 rounded-full border border-[#D4ECE7] bg-[#F2FAF8] px-3.5 py-2 text-xs text-[#12303B] outline-none focus:border-[#00A886] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />

          <button
            type="submit"
            className="btn-tactile group inline-flex items-center justify-center gap-1 rounded-full bg-[#00A886] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#008F72] hover:shadow-md"
          >
            <Plus className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90" />
            <span>Thêm mục</span>
          </button>
        </form>

        {/* 4 Grouped Checklist Columns */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {CHECKLIST_GROUPS.map((group) => {
            const Icon = group.icon;
            const items = tour.checklist.filter((c) => c.group === group.id);
            const doneCount = items.filter((c) => c.checked).length;

            return (
              <div
                key={group.id}
                className="rounded-2xl border border-[#D4ECE7]/80 bg-[#F2FAF8]/65 p-3.5 dark:border-slate-800 dark:bg-slate-800/35"
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-xl ${group.accentClass}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <h3 className="text-xs font-extrabold text-[#12303B] dark:text-slate-100">
                      {group.label}
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-[#54727D]">
                    {doneCount}/{items.length}
                  </span>
                </div>

                {items.length === 0 ? (
                  <p className="py-3 text-center text-[11px] text-[#54727D]">
                    Chưa có mục nào trong nhóm {group.label.toLowerCase()}.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#D4ECE7]/80 bg-white px-2.5 py-2 transition hover:border-[#00A886] dark:border-slate-700/80 dark:bg-slate-900"
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={item.checked}
                            onChange={() => toggleChecklistItem(item.id)}
                            className="h-4 w-4 shrink-0 accent-[#00A886]"
                          />
                          <span
                            className={`text-xs leading-snug ${
                              item.checked
                                ? 'text-[#54727D]/60 line-through dark:text-slate-500'
                                : 'font-semibold text-[#12303B] dark:text-slate-100'
                            }`}
                          >
                            {item.label}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() => deleteChecklistItem(item.id)}
                          title="Xóa mục checklist"
                          className="shrink-0 rounded p-1 text-[#54727D] hover:bg-[#FFF0EE] hover:text-[#FF6B5B] dark:hover:bg-rose-950/60"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
