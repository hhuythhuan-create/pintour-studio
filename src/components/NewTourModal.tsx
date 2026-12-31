import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Compass, X } from 'lucide-react';
import type { TerrainType } from '../types/tour';
import { TERRAIN_META } from '../utils/constants';
import { backdropTransition, modalPanelVariants } from '../utils/motion';
import { useTourStore } from '../store/useTourStore';

interface NewTourModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (title: string) => void;
}

export const NewTourModal: React.FC<NewTourModalProps> = ({ open, onClose, onCreated }) => {
  const createTour = useTourStore((s) => s.createTour);
  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState('');
  const [terrain, setTerrain] = useState<TerrainType>('coastal');
  const [daysCount, setDaysCount] = useState(3);
  const [startDate, setStartDate] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle =
      title.trim() ||
      (daysCount > 0
        ? `Tour ${destination.trim() || 'Việt Nam'} ${daysCount}N${Math.max(0, daysCount - 1)}Đ`
        : `Tour ${destination.trim() || 'Việt Nam'} (Trống)`);
    createTour({
      title: cleanTitle,
      destination: destination.trim() || 'Việt Nam',
      terrain,
      daysCount,
      startDate: startDate || undefined,
    });
    onCreated(cleanTitle);
    setTitle('');
    setDestination('');
    setDaysCount(3);
    setStartDate('');
    onClose();
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="new-tour-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={backdropTransition}
          className="no-print fixed inset-0 z-[2000] flex items-center justify-center bg-[#12303B]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-tour-title"
          onClick={onClose}
        >
          <motion.div
            variants={modalPanelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#D4ECE7] bg-white shadow-2xl will-change-transform dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
        <div className="flex items-center justify-between border-b border-[#D4ECE7] bg-[#F2FAF8]/70 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E6F7F4] text-[#00A886] dark:bg-teal-950 dark:text-teal-400">
              <Compass className="h-4.5 w-4.5" />
            </div>
            <h2 id="new-tour-title" className="text-base font-extrabold text-[#12303B] dark:text-white">
              Tạo tour mới
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#54727D] transition hover:bg-[#E8F5F3] hover:text-[#12303B] dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#12303B] dark:text-slate-300">
              Tên tour *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Phú Quốc 3N2Đ — Nghỉ Dưỡng & Đảo Ngọc"
              className="w-full rounded-xl border border-[#D4ECE7] bg-white px-3 py-2 text-sm text-[#12303B] outline-none focus:border-[#00A886] focus:ring-2 focus:ring-[#00A886]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#12303B] dark:text-slate-300">
                Điểm đến chính
              </label>
              <input
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="VD: Phú Quốc, Kiên Giang"
                className="w-full rounded-xl border border-[#D4ECE7] bg-white px-3 py-2 text-sm text-[#12303B] outline-none focus:border-[#00A886] focus:ring-2 focus:ring-[#00A886]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#12303B] dark:text-slate-300">
                Địa hình di chuyển
              </label>
              <select
                value={terrain}
                onChange={(e) => setTerrain(e.target.value as TerrainType)}
                className="w-full rounded-xl border border-[#D4ECE7] bg-white px-3 py-2 text-sm text-[#12303B] outline-none focus:border-[#00A886] focus:ring-2 focus:ring-[#00A886]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {(Object.keys(TERRAIN_META) as TerrainType[]).map((key) => (
                  <option key={key} value={key}>
                    {TERRAIN_META[key].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#12303B] dark:text-slate-300">
                Số ngày (0 = tour trống)
              </label>
              <input
                type="number"
                min={0}
                max={14}
                aria-label="Số ngày"
                value={daysCount}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  setDaysCount(Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(14, parsed)));
                }}
                className="w-full rounded-xl border border-[#D4ECE7] bg-white px-3 py-2 text-sm text-[#12303B] outline-none focus:border-[#00A886] focus:ring-2 focus:ring-[#00A886]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#12303B] dark:text-slate-300">
                Ngày khởi hành (tùy chọn)
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-[#D4ECE7] bg-white px-3 py-2 text-sm text-[#12303B] outline-none focus:border-[#00A886] focus:ring-2 focus:ring-[#00A886]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-tactile rounded-full border border-[#D4ECE7] bg-white px-4 py-2 text-xs font-bold text-[#54727D] hover:bg-[#F2FAF8] hover:text-[#12303B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="btn-tactile rounded-full bg-[#00A886] px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#008F72]"
            >
              Khởi tạo tour
            </button>
          </div>
        </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
