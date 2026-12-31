import React, { useEffect, useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import {
  ArrowRight,
  CheckCircle2,
  Plus,
  Receipt,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { Expense, Tour } from '../../types/tour';
import { useTourStore } from '../../store/useTourStore';
import { formatCurrencyVnd } from '../../utils/costing';
import { calculateSplitBill, EXPENSE_CATEGORY_META } from '../../utils/splitBill';
import { RollingNumber } from '../MotionPrimitives';

interface SplitBillTabProps {
  tour: Tour;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const SplitBillTab: React.FC<SplitBillTabProps> = ({ tour, onNotify }) => {
  const {
    darkMode,
    settledTransfers,
    addTraveler,
    deleteTraveler,
    addExpense,
    deleteExpense,
    toggleTransferSettled,
  } = useTourStore();

  const [newTravelerName, setNewTravelerName] = useState('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<Expense['category']>('food');
  const [paidById, setPaidById] = useState(tour.travelers[0]?.id ?? '');
  const [splitAmongIds, setSplitAmongIds] = useState<string[]>(tour.travelers.map((t) => t.id));

  // Keep payer & split participants synced when travelers list changes or tour switches
  useEffect(() => {
    const ids = tour.travelers.map((t) => t.id);
    if (!ids.includes(paidById)) {
      setPaidById(ids[0] ?? '');
    }
    setSplitAmongIds((prev) => {
      const valid = prev.filter((id) => ids.includes(id));
      return valid.length > 0 ? valid : ids;
    });
  }, [tour.id, tour.travelers, paidById]);

  const report = useMemo(
    () => calculateSplitBill(tour.travelers, tour.expenses),
    [tour.travelers, tour.expenses]
  );

  const travelerNameMap = useMemo(
    () => new Map(tour.travelers.map((t) => [t.id, t.name])),
    [tour.travelers]
  );

  const tourSettledMap = settledTransfers[tour.id] ?? {};

  const handleAddTraveler = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTravelerName.trim();
    if (!clean) return;
    addTraveler(clean);
    setNewTravelerName('');
    onNotify('success', `Đã thêm thành viên "${clean}".`);
  };

  const toggleParticipant = (id: string) => {
    setSplitAmongIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.round(Number(amount));
    if (!title.trim()) {
      onNotify('error', 'Vui lòng nhập tên khoản chi.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      onNotify('error', 'Số tiền phải lớn hơn 0.');
      return;
    }
    if (!paidById) {
      onNotify('error', 'Cần có ít nhất 1 thành viên làm người chi trả.');
      return;
    }
    if (splitAmongIds.length === 0) {
      onNotify('error', 'Chọn ít nhất 1 thành viên tham gia chia khoản chi này.');
      return;
    }

    addExpense({
      title: title.trim(),
      amount: amt,
      paidById,
      splitAmongIds: [...splitAmongIds],
      category,
    });
    setTitle('');
    setAmount('');
    onNotify('success', `Đã ghi nhận khoản chi "${title.trim()}".`);
  };

  const tooltipStyle: React.CSSProperties = {
    backgroundColor: darkMode ? '#11253E' : '#ffffff',
    borderColor: darkMode ? '#1E3A5F' : '#DCEBF7',
    color: darkMode ? '#EDF5FF' : '#0F2942',
    borderRadius: '12px',
    fontSize: '12px',
  };

  const previewPerPerson =
    Number(amount) > 0 && splitAmongIds.length > 0
      ? Math.round(Number(amount) / splitAmongIds.length)
      : 0;

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Left column: Travelers + Add Expense + Expense History */}
      <div className="space-y-5 xl:col-span-7">
        {/* Travelers Manager */}
        <div className="rounded-2xl border border-[#DCEBF7] bg-white p-4 shadow-sm dark:border-[#1E3A5F] dark:bg-[#11253E]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" />
              <h3 className="text-sm font-extrabold text-[#0F2942] dark:text-[#EDF5FF]">
                Thành viên nhóm ({tour.travelers.length})
              </h3>
            </div>

            <form onSubmit={handleAddTraveler} className="flex items-center gap-1.5">
              <input
                type="text"
                value={newTravelerName}
                onChange={(e) => setNewTravelerName(e.target.value)}
                placeholder="Tên thành viên mới..."
                aria-label="Tên thành viên mới"
                className="h-8 w-44 rounded-full border border-[#DCEBF7] bg-[#F3F8FD] px-3 text-xs text-[#0F2942] outline-none focus:border-[#0284C7] focus:bg-white dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
              />
              <button
                type="submit"
                className="btn-tactile inline-flex h-8 items-center gap-1 rounded-full bg-[#0284C7] px-3.5 text-xs font-bold text-white shadow-xs hover:bg-[#0369A1]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Thêm</span>
              </button>
            </form>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {tour.travelers.length === 0 ? (
              <p className="text-xs text-[#4A657D] dark:text-[#94B2CC]">
                Chưa có thành viên nào. Hãy thêm thành viên để bắt đầu chia tiền nhóm.
              </p>
            ) : (
              tour.travelers.map((t) => (
                <span
                  key={t.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#DCEBF7] bg-[#F3F8FD] px-3 py-1 text-xs font-bold text-[#0F2942] dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
                >
                  <span>{t.name}</span>
                  <button
                    type="button"
                    onClick={() => deleteTraveler(t.id)}
                    aria-label={`Xóa thành viên ${t.name}`}
                    className="rounded-full p-0.5 text-[#4A657D] transition-colors hover:bg-orange-50 hover:text-[#F97316] dark:text-[#94B2CC] dark:hover:bg-orange-500/15 dark:hover:text-orange-300"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))
            )}
          </div>
        </div>

        {/* Log New Expense Form */}
        <div className="rounded-2xl border border-[#DCEBF7] bg-white p-4 shadow-sm dark:border-[#1E3A5F] dark:bg-[#11253E]">
          <div className="mb-3 flex items-center gap-2">
            <Receipt className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" />
            <h3 className="text-sm font-extrabold text-[#0F2942] dark:text-[#EDF5FF]">
              Ghi nhận khoản chi mới
            </h3>
          </div>

          <form onSubmit={handleAddExpense} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label className="mb-1 block text-[11px] font-bold text-[#4A657D] dark:text-[#94B2CC]">
                  Nội dung chi tiêu *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="VD: Hải sản tối, Taxi, Vé cáp treo..."
                  className="w-full rounded-xl border border-[#DCEBF7] bg-white px-3 py-2 text-xs text-[#0F2942] outline-none focus:border-[#0284C7] dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="mb-1 block text-[11px] font-bold text-[#4A657D] dark:text-[#94B2CC]">
                  Số tiền (VNĐ) *
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="VD: 450000"
                  className="w-full rounded-xl border border-[#DCEBF7] bg-white px-3 py-2 text-xs font-bold text-[#0F2942] outline-none focus:border-[#0284C7] dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="mb-1 block text-[11px] font-bold text-[#4A657D] dark:text-[#94B2CC]">
                  Hạng mục
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as Expense['category'])}
                  className="w-full rounded-xl border border-[#DCEBF7] bg-white px-2.5 py-2 text-xs text-[#0F2942] outline-none focus:border-[#0284C7] dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
                >
                  {(Object.keys(EXPENSE_CATEGORY_META) as Expense['category'][]).map((cat) => (
                    <option key={cat} value={cat}>
                      {EXPENSE_CATEGORY_META[cat].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label className="mb-1 block text-[11px] font-bold text-[#4A657D] dark:text-[#94B2CC]">
                  Người đã trả tiền
                </label>
                <select
                  aria-label="Người đã trả tiền"
                  value={paidById}
                  onChange={(e) => setPaidById(e.target.value)}
                  disabled={tour.travelers.length === 0}
                  className="w-full rounded-xl border border-[#DCEBF7] bg-white px-2.5 py-2 text-xs font-bold text-[#0F2942] outline-none focus:border-[#0284C7] disabled:opacity-50 dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#EDF5FF]"
                >
                  {tour.travelers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-8">
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11px] font-bold text-[#4A657D] dark:text-[#94B2CC]">
                    Chia cho thành viên ({splitAmongIds.length}/{tour.travelers.length})
                  </label>
                  <div className="flex gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSplitAmongIds(tour.travelers.map((t) => t.id))}
                      className="font-bold text-[#0284C7] hover:underline dark:text-[#38BDF8]"
                    >
                      Tất cả
                    </button>
                    <button
                      type="button"
                      onClick={() => setSplitAmongIds([])}
                      className="font-semibold text-[#4A657D] hover:underline dark:text-[#94B2CC]"
                    >
                      Bỏ chọn
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {tour.travelers.map((t) => {
                    const checked = splitAmongIds.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => toggleParticipant(t.id)}
                        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                          checked
                            ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0369A1] dark:border-[#38BDF8] dark:bg-[#0284C7]/25 dark:text-[#38BDF8]'
                            : 'border-[#DCEBF7] bg-white text-[#4A657D] hover:bg-[#F3F8FD] dark:border-[#1E3A5F] dark:bg-[#16304F] dark:text-[#94B2CC]'
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            checked ? 'bg-[#0284C7] dark:bg-[#38BDF8]' : 'bg-[#BAE6FD] dark:bg-[#1E3A5F]'
                          }`}
                        />
                        {t.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCEBF7] pt-3 dark:border-[#1E3A5F]">
              <span className="text-xs text-[#4A657D] dark:text-[#94B2CC]">
                {previewPerPerson > 0
                  ? `Mỗi người tham gia: ~${formatCurrencyVnd(previewPerPerson)}`
                  : 'Chọn số tiền và người chia để xem mức đóng mỗi người'}
              </span>
              <button
                type="submit"
                disabled={tour.travelers.length === 0}
                className="btn-tactile group inline-flex items-center gap-1.5 rounded-full bg-[#0284C7] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#0369A1] disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90" />
                <span>Lưu khoản chi</span>
              </button>
            </div>
          </form>
        </div>

        {/* Expense History */}
        <div className="rounded-2xl border border-[#DCEBF7] bg-white p-4 shadow-sm dark:border-[#1E3A5F] dark:bg-[#11253E]">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#0F2942] dark:text-[#EDF5FF]">
              Danh sách khoản chi ({tour.expenses.length})
            </h3>
            <span className="text-xs font-extrabold text-[#0369A1] dark:text-[#38BDF8]">
              Tổng: <RollingNumber value={report.totalSpent} format={formatCurrencyVnd} />
            </span>
          </div>

          {tour.expenses.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DCEBF7] py-8 text-center text-xs text-[#4A657D] dark:border-[#1E3A5F] dark:text-[#94B2CC]">
              Chưa có khoản chi nào được ghi nhận cho tour này.
            </div>
          ) : (
            <div className="space-y-2">
              {tour.expenses.map((exp) => {
                const catMeta = EXPENSE_CATEGORY_META[exp.category];
                const payerName = travelerNameMap.get(exp.paidById) ?? 'Không rõ';
                const splitNames = exp.splitAmongIds
                  .map((id) => travelerNameMap.get(id))
                  .filter(Boolean);
                return (
                  <div
                    key={exp.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[#DCEBF7] bg-[#F3F8FD] p-3 dark:border-[#1E3A5F] dark:bg-[#16304F]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${catMeta.pillClass}`}
                        >
                          {catMeta.label}
                        </span>
                        <span className="text-xs font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                          {exp.title}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-[#4A657D] dark:text-[#94B2CC]">
                        <strong className="text-[#0F2942] dark:text-[#EDF5FF]">{payerName}</strong> đã
                        trả · Chia cho{' '}
                        {splitNames.length === tour.travelers.length
                          ? `cả nhóm (${splitNames.length} người)`
                          : splitNames.join(', ')}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-sm font-extrabold tabular-nums text-[#0F2942] dark:text-[#EDF5FF]">
                        {formatCurrencyVnd(exp.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteExpense(exp.id)}
                        title="Xóa khoản chi"
                        className="rounded-lg p-1.5 text-[#4A657D] transition-colors hover:bg-orange-50 hover:text-[#F97316] dark:text-[#94B2CC] dark:hover:bg-orange-500/15 dark:hover:text-orange-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right column: Greedy Settlement + Member Balances + Category Breakdown Chart */}
      <div className="space-y-5 xl:col-span-5">
        {/* Greedy Debt Settlement Card */}
        <div className="rounded-2xl border border-[#BAE6FD] bg-white p-4 shadow-sm dark:border-[#0284C7]/40 dark:bg-[#11253E]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" />
              <h3 className="text-sm font-extrabold text-[#0F2942] dark:text-[#EDF5FF]">
                Tất toán tối thiểu (Greedy Settlement)
              </h3>
            </div>
            <span className="rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[11px] font-bold text-[#0369A1] dark:bg-[#0284C7]/20 dark:text-[#38BDF8]">
              {report.transfers.length} giao dịch
            </span>
          </div>

          <p className="mt-1 text-xs text-[#4A657D] dark:text-[#94B2CC]">
            Thuật toán tối ưu số lần chuyển khoản ít nhất để cân bằng công nợ toàn nhóm.
          </p>

          <div className="mt-3 space-y-2">
            {report.transfers.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-[#BAE6FD] bg-[#E0F2FE]/65 p-3 text-xs font-semibold text-[#0369A1] dark:border-[#0284C7]/40 dark:bg-[#0284C7]/15 dark:text-[#38BDF8]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0284C7] dark:text-[#38BDF8]" />
                <span>Hiện tại không có khoản công nợ nào cần chuyển khoản!</span>
              </div>
            ) : (
              report.transfers.map((tr) => {
                const isSettled = Boolean(tourSettledMap[tr.key]);
                return (
                  <label
                    key={tr.key}
                    data-transfer-item="true"
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-3 transition-colors ${
                      isSettled
                        ? 'border-[#BAE6FD] bg-[#E0F2FE]/55 dark:border-[#0284C7]/40 dark:bg-[#0284C7]/15'
                        : 'border-[#DCEBF7] bg-[#F3F8FD] hover:border-[#0284C7] dark:border-[#1E3A5F] dark:bg-[#16304F]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={isSettled}
                        onChange={() => toggleTransferSettled(tr.key)}
                        className="h-4 w-4 shrink-0 accent-[#0284C7]"
                      />
                      <div className={`min-w-0 text-xs ${isSettled ? 'line-through opacity-60' : ''}`}>
                        <span className="font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                          {tr.fromName}
                        </span>
                        <ArrowRight className="mx-1.5 inline h-3.5 w-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
                        <span className="font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                          {tr.toName}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={`text-sm font-extrabold tabular-nums ${
                          isSettled
                            ? 'text-[#0284C7] dark:text-[#38BDF8]'
                            : 'text-[#0369A1] dark:text-[#38BDF8]'
                        }`}
                      >
                        <RollingNumber value={tr.amount} format={formatCurrencyVnd} />
                      </span>
                      {isSettled && (
                        <span className="rounded-full bg-[#0284C7]/15 px-2 py-0.5 text-[10px] font-bold text-[#0369A1] dark:bg-[#0284C7]/25 dark:text-[#38BDF8]">
                          Đã trả
                        </span>
                      )}
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </div>

        {/* Member Balances Table */}
        <div className="rounded-2xl border border-[#DCEBF7] bg-white p-4 shadow-sm dark:border-[#1E3A5F] dark:bg-[#11253E]">
          <h3 className="mb-2.5 text-sm font-extrabold text-[#0F2942] dark:text-[#EDF5FF]">
            Bảng cân đối từng thành viên
          </h3>
          {report.balances.length === 0 ? (
            <p className="text-xs text-[#4A657D] dark:text-[#94B2CC]">Chưa có dữ liệu thành viên.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DCEBF7] text-[#4A657D] dark:border-[#1E3A5F] dark:text-[#94B2CC]">
                    <th className="py-1.5 font-bold">Thành viên</th>
                    <th className="py-1.5 text-right font-bold">Đã chi</th>
                    <th className="py-1.5 text-right font-bold">Phần phải trả</th>
                    <th className="py-1.5 text-right font-bold">Chênh lệch</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCEBF7]/70 dark:divide-[#1E3A5F]">
                  {report.balances.map((b) => (
                    <tr key={b.travelerId}>
                      <td className="py-2 font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                        {b.name}
                      </td>
                      <td className="py-2 text-right tabular-nums text-[#4A657D] dark:text-[#94B2CC]">
                        <RollingNumber value={Math.round(b.paid)} format={formatCurrencyVnd} />
                      </td>
                      <td className="py-2 text-right tabular-nums text-[#4A657D] dark:text-[#94B2CC]">
                        <RollingNumber value={Math.round(b.share)} format={formatCurrencyVnd} />
                      </td>
                      <td
                        className={`py-2 text-right font-extrabold tabular-nums ${
                          b.net > 1
                            ? 'text-[#0284C7] dark:text-[#38BDF8]'
                            : b.net < -1
                            ? 'text-[#F97316] dark:text-orange-300'
                            : 'text-[#4A657D] dark:text-[#94B2CC]'
                        }`}
                      >
                        <RollingNumber
                          value={Math.round(b.net)}
                          format={(v) => `${v > 1 ? '+' : ''}${formatCurrencyVnd(v)}`}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Category Breakdown Recharts Chart */}
        <div className="rounded-2xl border border-[#DCEBF7] bg-white p-4 shadow-sm dark:border-[#1E3A5F] dark:bg-[#11253E]">
          <h3 className="text-sm font-extrabold text-[#0F2942] dark:text-[#EDF5FF]">
            Phân bổ chi tiêu nhóm theo hạng mục
          </h3>
          {report.categoryBreakdown.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#4A657D] dark:text-[#94B2CC]">
              Thêm khoản chi để hiển thị biểu đồ phân bổ hạng mục.
            </div>
          ) : (
            <>
              <div className="mt-2 h-[210px] w-full min-w-0">
                <ResponsiveContainer width="100%" height={210} minWidth={0}>
                  <PieChart>
                    <Pie
                      data={report.categoryBreakdown}
                      dataKey="amount"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {report.categoryBreakdown.map((entry) => (
                        <Cell key={entry.category} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) => formatCurrencyVnd(Number(val ?? 0))}
                      contentStyle={tooltipStyle}
                      itemStyle={{ color: darkMode ? '#EDF5FF' : '#0F2942' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 space-y-1.5 border-t border-[#DCEBF7] pt-2.5 dark:border-[#1E3A5F]">
                {report.categoryBreakdown.map((cat) => {
                  const pct =
                    report.totalSpent > 0
                      ? Math.round((cat.amount / report.totalSpent) * 1000) / 10
                      : 0;
                  return (
                    <div key={cat.category} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="text-[#4A657D] dark:text-[#94B2CC]">{cat.label}</span>
                      </div>
                      <div className="flex items-center gap-2 tabular-nums">
                        <span className="font-bold text-[#0F2942] dark:text-[#EDF5FF]">
                          {formatCurrencyVnd(cat.amount)}
                        </span>
                        <span className="w-10 text-right text-[11px] text-[#4A657D] dark:text-[#94B2CC]">{pct}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
