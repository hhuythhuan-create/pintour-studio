import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, MapPin, Plus, Trash2 } from 'lucide-react';
import type { Tour } from '../types/tour';
import { springCrisp, springMorph } from '../utils/motion';

interface TourSelectorProps {
  tours: Tour[];
  activeTour: Tour | null;
  onSelectTour: (tourId: string) => void;
  onRequestDeleteTour: (tour: Tour) => void;
  onOpenNewTour: () => void;
}

interface MenuCoords {
  top: number;
  left: number;
}

export const TourSelector: React.FC<TourSelectorProps> = ({
  tours,
  activeTour,
  onSelectTour,
  onRequestDeleteTour,
  onOpenNewTour,
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords>({ top: 56, left: 16 });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = Math.min(324, window.innerWidth - 24);
    const maxLeft = Math.max(12, window.innerWidth - menuWidth - 12);
    const left = Math.min(Math.max(12, rect.left), maxLeft);
    const top = rect.bottom + 8;
    setCoords({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleResize = () => {
      setOpen(false);
    };

    const handleScroll = (e: Event) => {
      // Allow scrolling inside the dropdown list itself without closing it
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      setOpen(false);
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, true);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [open]);

  const handleChooseTour = (tourId: string) => {
    onSelectTour(tourId);
    setOpen(false);
  };

  const handleDeleteClick = (e: React.MouseEvent, tour: Tour) => {
    e.stopPropagation();
    setOpen(false);
    onRequestDeleteTour(tour);
  };

  const handleCreateClick = () => {
    setOpen(false);
    onOpenNewTour();
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Chọn tour"
        onClick={() => setOpen((v) => !v)}
        className="btn-tactile inline-flex h-8.5 shrink-0 items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition-colors duration-200 hover:bg-white/25 focus:border-white focus:outline-none focus:ring-2 focus:ring-white/30"
      >
        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#FDE68A]" />
        <span className="max-w-[140px] truncate sm:max-w-[160px] xl:max-w-[210px]">
          {activeTour ? activeTour.title : 'Chưa có tour nào'}
        </span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={springCrisp}
          className="inline-flex shrink-0 items-center text-white/85 will-change-transform"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </motion.span>
      </button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              ref={menuRef}
              key="tour-selector-menu"
              role="listbox"
              aria-label="Danh sách tour"
              initial={{ opacity: 0, scale: 0.96, y: -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: -4 }}
              transition={springMorph}
              style={{ top: coords.top, left: coords.left }}
              className="no-print fixed z-[1500] w-[min(324px,calc(100vw-24px))] min-w-[290px] max-w-[340px] origin-top-left overflow-hidden rounded-2xl border border-[#DCEBF7] bg-white text-[#0F2942] shadow-xl will-change-transform dark:border-[#1E3A5F] dark:bg-[#11253E] dark:text-[#EDF5FF]"
            >
              {/* Menu Header */}
              <div className="flex items-center justify-between border-b border-[#DCEBF7] bg-[#F3F8FD] px-3.5 py-2.5 dark:border-[#1E3A5F] dark:bg-[#16304F]/80">
                <span className="text-[10.5px] font-extrabold tracking-wider text-[#4A657D] uppercase dark:text-[#94B2CC]">
                  Danh sách tour ({tours.length})
                </span>
                {activeTour && (
                  <span className="truncate pl-2 text-[10px] font-semibold text-[#0369A1] dark:text-[#38BDF8]">
                    Đang mở
                  </span>
                )}
              </div>

              {/* Scrollable Tour List */}
              <div className="custom-scrollbar max-h-72 overflow-y-auto p-1.5">
                {tours.length === 0 ? (
                  <div className="px-3 py-5 text-center text-xs text-[#4A657D] dark:text-[#94B2CC]">
                    Chưa có tour nào. Hãy tạo tour mới bên dưới.
                  </div>
                ) : (
                  <div className="space-y-1">
                    {tours.map((tour) => {
                      const isSelected = activeTour?.id === tour.id;
                      const stopsCount = tour.days.reduce((sum, d) => sum + d.stops.length, 0);

                      return (
                        <div
                          key={tour.id}
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => handleChooseTour(tour.id)}
                          className={`group flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 transition-colors duration-150 ${
                            isSelected
                              ? 'bg-[#E0F2FE] text-[#0369A1] dark:bg-[#0284C7]/20 dark:text-[#38BDF8]'
                              : 'text-[#0F2942] hover:bg-[#F3F8FD] dark:text-[#EDF5FF] dark:hover:bg-[#16304F]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start gap-1.5">
                              {isSelected && (
                                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0284C7] dark:text-[#38BDF8]" />
                              )}
                              <span className="line-clamp-2 text-xs font-bold leading-snug">
                                {tour.title}
                              </span>
                            </div>
                            <div
                              className={`mt-0.5 truncate text-[10.5px] font-medium ${
                                isSelected
                                  ? 'pl-5 text-[#0369A1]/80 dark:text-[#38BDF8]/80'
                                  : 'text-[#4A657D] dark:text-[#94B2CC]'
                              }`}
                            >
                              {tour.days.length} ngày · {stopsCount} điểm dừng
                              {tour.destination ? ` · ${tour.destination}` : ''}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => handleDeleteClick(e, tour)}
                            title="Xóa tour này"
                            aria-label={`Xóa tour ${tour.title}`}
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#7E9AB4] transition-colors duration-150 hover:bg-[#F97316]/12 hover:text-[#F97316] active:scale-95 dark:text-[#94B2CC] dark:hover:bg-[#F97316]/15 dark:hover:text-[#F97316]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Quick Create Footer */}
              <div className="border-t border-[#DCEBF7] bg-[#F3F8FD]/70 p-1.5 dark:border-[#1E3A5F] dark:bg-[#16304F]/50">
                <button
                  type="button"
                  onClick={handleCreateClick}
                  className="btn-tactile group flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-[#0369A1] transition-colors hover:bg-[#E0F2FE] dark:text-[#38BDF8] dark:hover:bg-[#0284C7]/20"
                >
                  <Plus className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90" />
                  <span>Tạo tour mới</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
};
