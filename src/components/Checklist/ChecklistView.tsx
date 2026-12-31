import React, { useMemo, useState } from 'react';
import {
  Backpack,
  Calendar,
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
    accentClass: 'text-sky-600 bg-sky-50 dark:text-sky-400 dark:bg-sky-950/60',
  },
  {
    id: 'clothing',
    label: 'Trang phục',
    icon: Shirt,
    accentClass: 'text-indigo-600 bg-indigo-50 dark:text-indigo-400 dark:bg-indigo-950/60',
  },
  {
    id: 'health',
    label: 'Sức khỏe & Thuốc',
    icon: HeartPulse,
    accentClass: 'text-rose-600 bg-rose-50 dark:text-rose-400 dark:bg-rose-950/60',
  },
  {
    id: 'gear',
    label: 'Đồ dùng cá nhân',
    icon: Backpack,
    accentClass: 'text-amber-600 bg-amber-50 dark:text-amber-400 dark:bg-amber-950/60',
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
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Thông tin Tour & Checklist chuẩn bị
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Chỉnh sửa thông tin chương trình, danh mục Bao gồm / Không bao gồm và theo dõi tiến độ chuẩn bị hành lý.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-700 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-300">
          <ClipboardCheck className="h-4 w-4" />
          <span>
            Checklist: {checklistStats.done}/{checklistStats.total} ({checklistStats.percent}%)
          </span>
        </div>
      </div>

      {/* Section 1: Editable Tour Metadata */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-4 text-sm font-bold text-slate-900 dark:text-white">
          Thông tin tổng quan chương trình
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="md:col-span-2">
            <label
              htmlFor="meta-tour-title"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Tên chương trình tour
            </label>
            <input
              id="meta-tour-title"
              type="text"
              value={tour.title}
              onChange={(e) => updateTourMeta({ title: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="meta-tour-dest"
              className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              <MapPin className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              Điểm đến chính
            </label>
            <input
              id="meta-tour-dest"
              type="text"
              value={tour.destination}
              onChange={(e) => updateTourMeta({ destination: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="meta-tour-start"
                className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                <Calendar className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                Khởi hành
              </label>
              <input
                id="meta-tour-start"
                type="date"
                value={tour.startDate ?? ''}
                onChange={(e) => updateTourMeta({ startDate: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="meta-tour-terrain"
                className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                <Mountain className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                Địa hình
              </label>
              <select
                id="meta-tour-terrain"
                value={tour.terrain}
                onChange={(e) => updateTourMeta({ terrain: e.target.value as TerrainType })}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Mô tả nổi bật / Lời giới thiệu bìa Brochure
            </label>
            <textarea
              id="meta-cover-note"
              rows={2}
              value={tour.coverNote}
              onChange={(e) => updateTourMeta({ coverNote: e.target.value })}
              placeholder="Tóm tắt điểm nhấn của hành trình để hiển thị trên trang bìa Brochure..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>
      </section>

      {/* Section 2: Editable Inclusions & Exclusions */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Inclusions */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4.5 w-4.5 text-emerald-500" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Bao gồm (Inclusions) — {tour.inclusions.length}
              </h2>
            </div>
          </div>

          <div className="space-y-2">
            {tour.inclusions.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 py-4 text-center text-xs text-slate-400 dark:border-slate-800">
                Chưa có mục nào trong danh sách Bao gồm.
              </p>
            ) : (
              tour.inclusions.map((item, idx) => (
                <div
                  key={`inc-${idx}`}
                  className="flex items-center gap-2 rounded-xl border border-emerald-200/70 bg-emerald-50/40 px-2.5 py-1.5 dark:border-emerald-900/50 dark:bg-emerald-950/20"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <input
                    type="text"
                    value={item}
                    onChange={(e) => updateInclusionItem('inclusions', idx, e.target.value)}
                    aria-label={`Mục bao gồm ${idx + 1}`}
                    className="flex-1 bg-transparent text-xs font-medium text-slate-800 outline-none dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => deleteInclusionItem('inclusions', idx)}
                    title="Xóa mục này"
                    className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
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
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Thêm</span>
            </button>
          </form>
        </section>

        {/* Exclusions */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <XCircle className="h-4.5 w-4.5 text-rose-500" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Không bao gồm (Exclusions) — {tour.exclusions.length}
              </h2>
            </div>
          </div>

          <div className="space-y-2">
            {tour.exclusions.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 py-4 text-center text-xs text-slate-400 dark:border-slate-800">
                Chưa có mục nào trong danh sách Không bao gồm.
              </p>
            ) : (
              tour.exclusions.map((item, idx) => (
                <div
                  key={`exc-${idx}`}
                  className="flex items-center gap-2 rounded-xl border border-rose-200/70 bg-rose-50/40 px-2.5 py-1.5 dark:border-rose-900/50 dark:bg-rose-950/20"
                >
                  <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                  <input
                    type="text"
                    value={item}
                    onChange={(e) => updateInclusionItem('exclusions', idx, e.target.value)}
                    aria-label={`Mục không bao gồm ${idx + 1}`}
                    className="flex-1 bg-transparent text-xs font-medium text-slate-800 outline-none dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => deleteInclusionItem('exclusions', idx)}
                    title="Xóa mục này"
                    className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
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
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-rose-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-rose-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Thêm</span>
            </button>
          </form>
        </section>
      </div>

      {/* Section 3: Grouped Packing & Prep Checklist */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Checklist chuẩn bị & Hành lý theo nhóm
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hoàn thành{' '}
              <strong className="text-teal-600 dark:text-teal-400">
                {checklistStats.done}/{checklistStats.total}
              </strong>{' '}
              mục ({checklistStats.percent}%)
            </p>
          </div>

          <button
            type="button"
            onClick={handleQuickTemplate}
            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-700 transition hover:bg-teal-100 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Thêm mẫu chuẩn bị nhanh</span>
          </button>
        </div>

        {/* Progress Bar */}
        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            data-testid="checklist-progress-bar"
            className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all duration-300"
            style={{ width: `${checklistStats.percent}%` }}
          />
        </div>

        {/* Quick Add Checklist Item Form */}
        <form
          onSubmit={handleAddChecklist}
          className="mt-4 flex flex-col gap-2 sm:flex-row"
        >
          <select
            aria-label="Nhóm checklist"
            value={newCheckGroup}
            onChange={(e) => setNewCheckGroup(e.target.value as ChecklistItem['group'])}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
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
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-teal-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
          >
            <Plus className="h-3.5 w-3.5" />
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
                className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/35"
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-lg ${group.accentClass}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {group.label}
                    </h3>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-400">
                    {doneCount}/{items.length}
                  </span>
                </div>

                {items.length === 0 ? (
                  <p className="py-3 text-center text-[11px] text-slate-400">
                    Chưa có mục nào trong nhóm {group.label.toLowerCase()}.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-2.5 py-2 transition hover:border-teal-300 dark:border-slate-700/80 dark:bg-slate-900"
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={item.checked}
                            onChange={() => toggleChecklistItem(item.id)}
                            className="h-4 w-4 shrink-0 accent-teal-600"
                          />
                          <span
                            className={`text-xs leading-snug ${
                              item.checked
                                ? 'text-slate-400 line-through dark:text-slate-500'
                                : 'font-medium text-slate-800 dark:text-slate-100'
                            }`}
                          >
                            {item.label}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() => deleteChecklistItem(item.id)}
                          title="Xóa mục checklist"
                          className="shrink-0 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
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
