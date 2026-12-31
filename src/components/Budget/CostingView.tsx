import React, { useState } from 'react';
import { Calculator, Users } from 'lucide-react';
import type { Tour } from '../../types/tour';
import { TourCostingTab } from './TourCostingTab';
import { SplitBillTab } from './SplitBillTab';

interface CostingViewProps {
  tour: Tour;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

type BudgetSubTab = 'costing' | 'split';

export const CostingView: React.FC<CostingViewProps> = ({ tour, onNotify }) => {
  const [subTab, setSubTab] = useState<BudgetSubTab>('costing');

  return (
    <div className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-6">
      {/* Header + Sub-tab Switcher */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-[#12303B] dark:text-white">
            Ngân sách &amp; Chiết tính — {tour.title}
          </h1>
          <p className="text-xs text-[#54727D] dark:text-slate-400">
            Tính giá bán tour chuyên nghiệp theo quy mô đoàn hoặc chia tiền nhóm tự động.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Chế độ ngân sách"
          className="inline-flex rounded-full border border-[#D4ECE7] bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'costing'}
            onClick={() => setSubTab('costing')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-all duration-200 active:scale-95 ${
              subTab === 'costing'
                ? 'bg-[#00A886] text-white shadow-xs'
                : 'text-[#54727D] hover:bg-[#F2FAF8] hover:text-[#12303B] dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Calculator className="h-3.5 w-3.5" />
            <span>Chiết tính Tour</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'split'}
            onClick={() => setSubTab('split')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-all duration-200 active:scale-95 ${
              subTab === 'split'
                ? 'bg-[#00A886] text-white shadow-xs'
                : 'text-[#54727D] hover:bg-[#F2FAF8] hover:text-[#12303B] dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Chia tiền nhóm ({tour.travelers.length})</span>
          </button>
        </div>
      </div>

      <div key={subTab} className="anim-tab-enter">
        {subTab === 'costing' ? (
          <TourCostingTab tour={tour} onNotify={onNotify} />
        ) : (
          <SplitBillTab tour={tour} onNotify={onNotify} />
        )}
      </div>
    </div>
  );
};
