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
    accentClass: 'text-[#0369A1] bg-[#E0F2FE] dark:text-[#38BDF8] dark:bg-[#0284C7]/20',
  },
  {
    id: 'clothing',
    label: 'Trang phục',
    icon: Shirt,
    accentClass: 'text-[#4F46E5] bg-indigo-50 dark:text-indigo-300 dark:bg-indigo-500/20',
  },
  {
    id: 'health',
    label: 'Sức khỏe & Thuốc',
    icon: HeartPulse,
    accentClass: 'text-[#C2410C] bg-orange-50 dark:text-orange-300 dark:bg-orange-500/20',
  },
  {
    id: 'gear',
    label: 'Đồ dùng cá nhân',
    icon: Backpack,
    accentClass: 'text-[#92400E] bg-[#FEF3C7] dark:text-amber-200 dark:bg-amber-500/20',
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
          <h1 className="text-lg font-extrabold text-[#0F2942] dark:text-[#EDF5FF]">
            Thông tin Tour &amp; Checklist chuẩn bị
          </h1>
          <p className="text-xs text-[#4A657D] dark:text-[#94B2CC]">
            Chỉnh sửa thông tin chương trình, danh mục Bao gồm / Không bao gồm và theo dõi tiến độ chuẩn bị hành lý.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-3.5 py-1.5 text-xs font-bold text-[#0369A1] shadow-xs dark:border-[#0284C7]/40 dark:bg-[#0284C7]/20 dark:text-[#38BDF8]">
          <ClipboardCheck className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" />
          <span>
            Checklist: {checklistStats.done}/{checklistStats.total} (
            <RollingNumber value={checklistStats.percent} format={(v) => `${v}%`} />)
          </span>
        </div>
      </div>

      {/* Section 1: Editable Tour Metadata */}
      <section className="rounded-2xl border border-[#DCEBF7] bg-white p-5 shadow-sm dark:border-[#1E3A5F] dark:bg-[#11253E]">
        <h2 className="mb-4 text-sm font-extrabold text-[#0F2942] dark:text-[#EDF5FF]">
          Thông tin tổng quan chương trình
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="md:col-span-2">
            <label
              htmlFor="meta-tour-title"
              className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]"
            >
              Tên chương trình tour
            </label>
            <input
              id="meta-tour-title"
              type="text"
              value={tour.title}
              onChange={(e) => updateTourMeta({ title: e.target.value })}
              className="w-full rounded-xl border border-[#DCEBF7] bg-white px-3 py-2 text-sm font-bold text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
            />
          </div>

          <div>
            <label
              htmlFor="meta-tour-dest"
              className="mb-1 flex items-center gap-1 text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]"
            >
              <MapPin className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
              Điểm đến chính
            </label>
            <input
              id="meta-tour-dest"
              type="text"
              value={tour.destination}
              onChange={(e) => updateTourMeta({ destination: e.target.value })}
              className="w-full rounded-xl border border-[#DCEBF7] bg-white px-3 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="meta-tour-start"
                className="mb-1 flex items-center gap-1 text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]"
              >
                <Calendar className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
                Khởi hành
              </label>
              <input
                id="meta-tour-start"
                type="date"
                value={tour.startDate ?? ''}
                onChange={(e) => updateTourMeta({ startDate: e.target.value })}
                className="w-full rounded-xl border border-[#DCEBF7] bg-white px-2.5 py-2 text-xs font-semibold text-[#0F2942] outline-none focus:border-[#0284C7] dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
              />
            </div>

            <div>
              <label
                htmlFor="meta-tour-terrain"
                className="mb-1 flex items-center gap-1 text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]"
              >
                <Mountain className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
                Địa hình
              </label>
              <select
                id="meta-tour-terrain"
                value={tour.terrain}
                onChange={(e) => updateTourMeta({ terrain: e.target.value as TerrainType })}
                className="w-full rounded-xl border border-[#DCEBF7] bg-white px-2.5 py-2 text-xs font-semibold text-[#0F2942] outline-none focus:border-[#0284C7] dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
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
              className="mb-1 block text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]"
            >
              Mô tả nổi bật / Lời giới thiệu bìa Brochure
            </label>
            <textarea
              id="meta-cover-note"
              rows={2}
              value={tour.coverNote}
              onChange={(e) => updateTourMeta({ coverNote: e.target.value })}
              placeholder="Tóm tắt điểm nhấn của hành trình để hiển thị trên trang bìa Brochure..."
              className="w-full rounded-xl border border-[#DCEBF7] bg-white px-3 py-2 text-sm text-[#0F2942] outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
            />
          </div>
        </div>
      </section>

      {/* Section 2: Editable Inclusions & Exclusions */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Inclusions */}
        <section className="rounded-2xl border border-[#DCEBF7] bg-white p-5 shadow-sm dark:border-[#1E3A5F] dark:bg-[#11253E]">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4.5 w-4.5 text-[#0284C7] dark:text-[#38BDF8]" />
              <h2 className="text-sm font-extrabold text-[#0F2942] dark:text-[#EDF5FF]">
                Bao gồm (Inclusions) — {tour.inclusions.length}
              </h2>
            </div>
          </div>

          <div className="space-y-2">
            {tour.inclusions.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#DCEBF7] py-4 text-center text-xs text-[#4A657D] dark:border-[#1E3A5F] dark:text-[#94B2CC]">
                Chưa có mục nào trong danh sách Bao gồm.
              </p>
            ) : (
              tour.inclusions.map((item, idx) => (
                <div
                  key={`inc-${idx}`}
                  className="flex items-center gap-2 rounded-xl border border-[#BAE6FD] bg-[#E0F2FE]/55 px-3 py-1.5 dark:border-[#0284C7]/40 dark:bg-[#0284C7]/15"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0284C7] dark:text-[#38BDF8]" />
                  <input
                    type="text"
                    value={item}
                    onChange={(e) => updateInclusionItem('inclusions', idx, e.target.value)}
                    aria-label={`Mục bao gồm ${idx + 1}`}
                    className="flex-1 bg-transparent text-xs font-semibold text-[#0F2942] outline-none dark:text-[#EDF5FF]"
                  />
                  <button
                    type="button"
                    onClick={() => deleteInclusionItem('inclusions', idx)}
                    title="Xóa mục này"
                    className="rounded-md p-1 text-[#4A657D] transition-colors hover:bg-orange-50 hover:text-[#F97316] dark:text-[#94B2CC] dark:hover:bg-orange-500/15 dark:hover:text-orange-300"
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
              className="flex-1 rounded-full border border-[#DCEBF7] bg-[#F3F8FD] px-3.5 py-2 text-xs text-[#0F2942] outline-none focus:border-[#0284C7] focus:bg-white dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
            />
            <button
              type="submit"
              className="btn-tactile group inline-flex items-center gap-1 rounded-full bg-[#0284C7] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#0369A1]"
            >
              <Plus className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90" />
              <span>Thêm</span>
            </button>
          </form>
        </section>

        {/* Exclusions */}
        <section className="rounded-2xl border border-[#DCEBF7] bg-white p-5 shadow-sm dark:border-[#1E3A5F] dark:bg-[#11253E]">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <XCircle className="h-4.5 w-4.5 text-[#F97316]" />
              <h2 className="text-sm font-extrabold text-[#0F2942] dark:text-[#EDF5FF]">
                Không bao gồm (Exclusions) — {tour.exclusions.length}
              </h2>
            </div>
          </div>

          <div className="space-y-2">
            {tour.exclusions.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#DCEBF7] py-4 text-center text-xs text-[#4A657D] dark:border-[#1E3A5F] dark:text-[#94B2CC]">
                Chưa có mục nào trong danh sách Không bao gồm.
              </p>
            ) : (
              tour.exclusions.map((item, idx) => (
                <div
                  key={`exc-${idx}`}
                  className="flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50/70 px-3 py-1.5 dark:border-orange-500/35 dark:bg-orange-500/12"
                >
                  <XCircle className="h-3.5 w-3.5 shrink-0 text-[#F97316]" />
                  <input
                    type="text"
                    value={item}
                    onChange={(e) => updateInclusionItem('exclusions', idx, e.target.value)}
                    aria-label={`Mục không bao gồm ${idx + 1}`}
                    className="flex-1 bg-transparent text-xs font-semibold text-[#0F2942] outline-none dark:text-[#EDF5FF]"
                  />
                  <button
                    type="button"
                    onClick={() => deleteInclusionItem('exclusions', idx)}
                    title="Xóa mục này"
                    className="rounded-md p-1 text-[#4A657D] transition-colors hover:bg-orange-100 hover:text-[#EA580C] dark:text-[#94B2CC] dark:hover:bg-orange-500/20 dark:hover:text-orange-300"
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
              className="flex-1 rounded-full border border-[#DCEBF7] bg-[#F3F8FD] px-3.5 py-2 text-xs text-[#0F2942] outline-none focus:border-[#F97316] focus:bg-white dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
            />
            <button
              type="submit"
              className="btn-tactile group inline-flex items-center gap-1 rounded-full bg-[#F97316] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#EA580C]"
            >
              <Plus className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90" />
              <span>Thêm</span>
            </button>
          </form>
        </section>
      </div>

      {/* Section 3: Grouped Packing & Prep Checklist */}
      <section className="rounded-2xl border border-[#DCEBF7] bg-white p-5 shadow-sm dark:border-[#1E3A5F] dark:bg-[#11253E]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-[#0F2942] dark:text-[#EDF5FF]">
              Checklist chuẩn bị &amp; Hành lý theo nhóm
            </h2>
            <p className="text-xs text-[#4A657D] dark:text-[#94B2CC]">
              Hoàn thành{' '}
              <strong className="text-[#0284C7] dark:text-[#38BDF8]">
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
            className="inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B] bg-[#FEF3C7] px-3.5 py-2 text-xs font-bold text-[#92400E] hover:bg-[#FDE68A] dark:border-amber-400/50 dark:bg-amber-500/20 dark:text-amber-200 dark:hover:bg-amber-500/30"
            doneClassName="inline-flex items-center gap-1.5 rounded-full border border-[#0284C7] bg-[#0284C7] px-3.5 py-2 text-xs font-bold text-white"
          />
        </div>

        {/* GPU-only Progress Bar (scaleX transform via springData — zero width layout animation) */}
        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#E0F2FE] dark:bg-[#16304F]">
          <motion.div
            data-testid="checklist-progress-bar"
            initial={false}
            animate={{ scaleX: checklistStats.percent / 100 }}
            transition={springData}
            style={{
              originX: 0,
              background: 'linear-gradient(90deg, #0369A1 0%, #0EA5E9 100%)',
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
            className="rounded-full border border-[#DCEBF7] bg-[#F3F8FD] px-3.5 py-2 text-xs font-bold text-[#0F2942] outline-none focus:border-[#0284C7] dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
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
            className="flex-1 rounded-full border border-[#DCEBF7] bg-[#F3F8FD] px-3.5 py-2 text-xs text-[#0F2942] outline-none focus:border-[#0284C7] focus:bg-white dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
          />

          <button
            type="submit"
            className="btn-tactile group inline-flex items-center justify-center gap-1 rounded-full bg-[#0284C7] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#0369A1]"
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
                className="rounded-2xl border border-[#DCEBF7] bg-[#F3F8FD] p-3.5 dark:border-[#1E3A5F] dark:bg-[#16304F]/70"
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-xl ${group.accentClass}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <h3 className="text-xs font-extrabold text-[#0F2942] dark:text-[#EDF5FF]">
                      {group.label}
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-[#4A657D] dark:text-[#94B2CC]">
                    {doneCount}/{items.length}
                  </span>
                </div>

                {items.length === 0 ? (
                  <p className="py-3 text-center text-[11px] text-[#4A657D] dark:text-[#94B2CC]">
                    Chưa có mục nào trong nhóm {group.label.toLowerCase()}.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#DCEBF7] bg-white px-2.5 py-2 transition-colors hover:border-[#0284C7] dark:border-[#1E3A5F] dark:bg-[#11253E]"
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={item.checked}
                            onChange={() => toggleChecklistItem(item.id)}
                            className="h-4 w-4 shrink-0 accent-[#0284C7]"
                          />
                          <span
                            className={`text-xs leading-snug ${
                              item.checked
                                ? 'text-[#4A657D]/60 line-through dark:text-[#94B2CC]/55'
                                : 'font-semibold text-[#0F2942] dark:text-[#EDF5FF]'
                            }`}
                          >
                            {item.label}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() => deleteChecklistItem(item.id)}
                          title="Xóa mục checklist"
                          className="shrink-0 rounded p-1 text-[#4A657D] transition-colors hover:bg-orange-50 hover:text-[#F97316] dark:text-[#94B2CC] dark:hover:bg-orange-500/15 dark:hover:text-orange-300"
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
