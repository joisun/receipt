import { ChevronDown, ChevronLeft, ChevronRight, TrendingDown, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { BillRecord, BillType, CategoryId } from '../types';
import {
  buildMonthlyAnalytics,
  getAvailableMonths,
  type CategoryBreakdownItem,
} from '../utils/analytics';
import {
  formatMoney,
  formatMonthLabel,
  formatShortMonthLabel,
  getCurrentMonthKey,
  getMonthKey,
  shiftMonthKey,
} from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface AnalyticsViewProps {
  records: BillRecord[];
  onSelectRecord: (record: BillRecord) => void;
  onSeedDemo: () => void;
}

function formatCompactYuan(amount: number): string {
  if (amount <= 0) return '0';
  if (amount >= 10000) return `${(amount / 10000).toFixed(1)}w`;
  if (amount >= 1000) return `${(amount / 1000).toFixed(1)}k`;
  return String(Math.round(amount));
}

interface DonutChartProps {
  items: CategoryBreakdownItem[];
  total: number;
  activeType: BillType;
  selectedCategory: CategoryId | null;
  onSelectCategory: (cat: CategoryId | null) => void;
}

function CategoryDonutChart({
  items,
  total,
  activeType,
  selectedCategory,
  onSelectCategory,
}: DonutChartProps) {
  const radius = 68;
  const circumference = 2 * Math.PI * radius;
  const gapPx = items.length > 1 ? 3 : 0;

  let cumulativeOffset = 0;
  const segments = items.map((item) => {
    const rawLen = item.ratio * circumference;
    const segLen = Math.max(rawLen - gapPx, 2);
    const offset = -cumulativeOffset;
    cumulativeOffset += rawLen;
    return {
      ...item,
      segLen,
      offset,
    };
  });

  const activeItem = selectedCategory
    ? items.find((i) => i.category === selectedCategory) ?? null
    : null;

  return (
    <div className="relative mx-auto flex h-[184px] w-[184px] items-center justify-center">
      <svg viewBox="0 0 184 184" className="h-full w-full -rotate-90" aria-label="分类占比环形图">
        <circle
          cx="92"
          cy="92"
          r={radius}
          fill="none"
          stroke="#F1F5F9"
          strokeWidth="20"
        />
        {segments.map((seg) => {
          const isSelected = selectedCategory === seg.category;
          const isDimmed = selectedCategory !== null && !isSelected;
          return (
            <circle
              key={seg.category}
              cx="92"
              cy="92"
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth={isSelected ? 24 : 20}
              strokeDasharray={`${seg.segLen} ${circumference}`}
              strokeDashoffset={seg.offset}
              opacity={isDimmed ? 0.35 : 1}
              className="cursor-pointer transition-all duration-200"
              onClick={() => onSelectCategory(isSelected ? null : seg.category)}
            />
          );
        })}
      </svg>

      <button
        type="button"
        onClick={() => onSelectCategory(null)}
        className="absolute inset-0 flex flex-col items-center justify-center rounded-full px-5 text-center"
      >
        <span className="text-[11px] font-medium text-slate-400">
          {activeItem ? activeItem.label : activeType === 'expense' ? '总支出' : '总收入'}
        </span>
        <span className="tabular-nums mt-0.5 text-[18px] font-bold tracking-tight text-slate-900">
          ¥{formatMoney(activeItem ? activeItem.amount : total)}
        </span>
        {activeItem && (
          <span
            className="tabular-nums mt-0.5 text-[11px] font-semibold"
            style={{ color: activeItem.color }}
          >
            {(activeItem.ratio * 100).toFixed(1)}%
          </span>
        )}
      </button>
    </div>
  );
}

export function AnalyticsView({
  records,
  onSelectRecord,
  onSeedDemo,
}: AnalyticsViewProps) {
  const currentMonth = getCurrentMonthKey();
  const availableMonths = useMemo(() => getAvailableMonths(records), [records]);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [activeType, setActiveType] = useState<BillType>('expense');
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | null>(null);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const analytics = useMemo(
    () => buildMonthlyAnalytics(records, selectedMonth, activeType),
    [records, selectedMonth, activeType],
  );

  const monthChips = useMemo(() => {
    const set = new Set<string>(availableMonths);
    set.add(selectedMonth);
    for (let i = 0; i < 6; i += 1) {
      set.add(shiftMonthKey(currentMonth, -i));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [availableMonths, currentMonth, selectedMonth]);

  const activeTotal = activeType === 'expense' ? analytics.expenseTotal : analytics.incomeTotal;
  const activeCount = activeType === 'expense' ? analytics.expenseCount : analytics.incomeCount;
  const activeDelta = activeType === 'expense' ? analytics.expenseDelta : analytics.incomeDelta;
  const prevTotal = activeType === 'expense' ? analytics.prevExpenseTotal : analytics.prevIncomeTotal;
  const accentColor = activeType === 'expense' ? '#1677FF' : '#059669';

  const drilldownRecords = useMemo(() => {
    if (!selectedCategory) return [];
    return records
      .filter(
        (r) =>
          getMonthKey(r.date) === selectedMonth &&
          r.type === activeType &&
          r.category === selectedCategory,
      )
      .sort((a, b) => (a.date !== b.date ? b.date.localeCompare(a.date) : b.amount - a.amount));
  }, [records, selectedMonth, activeType, selectedCategory]);

  const maxDaily = useMemo(
    () => Math.max(...analytics.dailySeries.map((d) => d.amount), 1),
    [analytics.dailySeries],
  );

  const peakDay = useMemo(() => {
    let best = analytics.dailySeries[0];
    for (const d of analytics.dailySeries) {
      if (d.amount > (best?.amount ?? 0)) best = d;
    }
    return best && best.amount > 0 ? best : null;
  }, [analytics.dailySeries]);

  const activeDailyPoint =
    selectedDay !== null
      ? analytics.dailySeries.find((d) => d.day === selectedDay) ?? null
      : peakDay;

  const maxTrend = useMemo(() => {
    const values = analytics.sixMonthTrend.map((m) =>
      activeType === 'expense' ? m.expense : m.income,
    );
    return Math.max(...values, 1);
  }, [analytics.sixMonthTrend, activeType]);

  function handleSwitchMonth(nextMonth: string) {
    setSelectedMonth(nextMonth);
    setSelectedCategory(null);
    setSelectedDay(null);
  }

  function handleSwitchType(nextType: BillType) {
    setActiveType(nextType);
    setSelectedCategory(null);
    setSelectedDay(null);
  }

  const avgYRatio = analytics.dailyAverage > 0 ? Math.min(analytics.dailyAverage / maxDaily, 0.92) : 0;

  return (
    <div className="space-y-3.5 pb-6">
      {/* Month selector bar */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => handleSwitchMonth(shiftMonthKey(selectedMonth, -1))}
          aria-label="上个月"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-900/[0.06] bg-white text-slate-600 transition-colors hover:bg-slate-50"
        >
          <ChevronLeft size={16} />
        </button>

        <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
          {monthChips.map((mk) => {
            const active = mk === selectedMonth;
            const isCurrentYear = mk.slice(0, 4) === currentMonth.slice(0, 4);
            return (
              <button
                key={mk}
                type="button"
                onClick={() => handleSwitchMonth(mk)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-all ${
                  active
                    ? 'bg-[#0F172A] text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-900/[0.06] hover:text-slate-900'
                }`}
              >
                {isCurrentYear ? formatShortMonthLabel(mk) : formatMonthLabel(mk)}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => handleSwitchMonth(shiftMonthKey(selectedMonth, 1))}
          disabled={selectedMonth >= currentMonth}
          aria-label="下个月"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-900/[0.06] bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-35"
        >
          <ChevronRight size={16} />
        </button>
      </div>

      {/* Hero Summary Card */}
      <section className="rounded-[24px] border border-slate-900/[0.06] bg-white p-5">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-medium text-slate-500">
            {formatMonthLabel(selectedMonth)}
          </span>
          <div className="inline-flex rounded-full bg-[#F6F7F9] p-0.5">
            {(['expense', 'income'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleSwitchType(t)}
                className={`rounded-full px-3.5 py-1 text-[12px] font-semibold transition-all ${
                  activeType === t
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {t === 'expense' ? '支出' : '收入'}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex items-baseline gap-1">
          <span className="text-[20px] font-semibold text-slate-400">¥</span>
          <span
            className={`tabular-nums text-[34px] font-bold leading-none tracking-tight ${
              activeType === 'income' ? 'text-emerald-600' : 'text-slate-900'
            }`}
          >
            {formatMoney(activeTotal)}
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12px] text-slate-500">
          <span className="tabular-nums">共 {activeCount} 笔</span>
          <span className="text-slate-300">·</span>
          <span className="tabular-nums">日均 ¥{formatMoney(analytics.dailyAverage)}</span>
          {(prevTotal > 0 || activeDelta !== 0) && (
            <>
              <span className="text-slate-300">·</span>
              <span
                className={`tabular-nums inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  activeDelta > 0
                    ? activeType === 'expense'
                      ? 'bg-orange-50 text-orange-600'
                      : 'bg-emerald-50 text-emerald-700'
                    : activeType === 'expense'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {activeDelta > 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                较上月 {activeDelta >= 0 ? '+' : '-'}¥{formatMoney(Math.abs(activeDelta))}
              </span>
            </>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3.5">
          <div className="rounded-2xl bg-[#F6F7F9] px-3.5 py-2.5">
            <p className="text-[11px] text-slate-400">
              {activeType === 'expense' ? '本月收入' : '本月支出'}
            </p>
            <p className="tabular-nums mt-0.5 text-[15px] font-semibold text-slate-900">
              ¥{formatMoney(activeType === 'expense' ? analytics.incomeTotal : analytics.expenseTotal)}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F6F7F9] px-3.5 py-2.5">
            <p className="text-[11px] text-slate-400">本月结余</p>
            <p
              className={`tabular-nums mt-0.5 text-[15px] font-semibold ${
                analytics.balance >= 0 ? 'text-emerald-600' : 'text-rose-500'
              }`}
            >
              {analytics.balance >= 0 ? '+' : '-'}¥{formatMoney(Math.abs(analytics.balance))}
            </p>
          </div>
        </div>
      </section>

      {activeTotal === 0 ? (
        <section className="rounded-[24px] border border-slate-900/[0.06] bg-white px-5 py-10 text-center">
          <p className="text-[14px] font-medium text-slate-500">
            {formatMonthLabel(selectedMonth)}暂无{activeType === 'expense' ? '支出' : '收入'}记录
          </p>
          {records.length === 0 && (
            <button
              type="button"
              onClick={onSeedDemo}
              className="mt-4 rounded-full bg-[#1677FF] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0958D9]"
            >
              加载多月示例账单
            </button>
          )}
        </section>
      ) : (
        <>
          {/* Category Breakdown Donut + Ranking */}
          <section className="rounded-[24px] border border-slate-900/[0.06] bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-slate-900">
                {activeType === 'expense' ? '支出分类' : '收入构成'}
              </h3>
              {selectedCategory && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory(null)}
                  className="text-[12px] font-medium text-[#1677FF]"
                >
                  查看全部
                </button>
              )}
            </div>

            <CategoryDonutChart
              items={analytics.breakdown}
              total={activeTotal}
              activeType={activeType}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
            />

            <ul className="mt-4 space-y-2.5">
              {analytics.breakdown.map((item) => {
                const isSelected = selectedCategory === item.category;
                const pct = (item.ratio * 100).toFixed(1);
                return (
                  <li key={item.category}>
                    <button
                      type="button"
                      onClick={() => setSelectedCategory(isSelected ? null : item.category)}
                      className={`flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left transition-colors ${
                        isSelected ? 'bg-[#F6F7F9]' : 'hover:bg-slate-50'
                      }`}
                    >
                      <CategoryIcon category={item.category} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-[14px] font-medium text-slate-900">{item.label}</span>
                            <span className="tabular-nums text-[12px] text-slate-400">{pct}%</span>
                            <span className="tabular-nums text-[11px] text-slate-400">{item.count}笔</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="tabular-nums text-[14px] font-semibold text-slate-900">
                              ¥{formatMoney(item.amount)}
                            </span>
                            <ChevronDown
                              size={14}
                              className={`text-slate-400 transition-transform ${isSelected ? 'rotate-180' : ''}`}
                            />
                          </div>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.max(item.ratio * 100, 2)}%`,
                              backgroundColor: item.color,
                            }}
                          />
                        </div>
                      </div>
                    </button>

                    {isSelected && drilldownRecords.length > 0 && (
                      <div className="mt-1.5 ml-11 space-y-1 border-l-2 border-slate-100 pl-3">
                        {drilldownRecords.map((rec) => (
                          <button
                            key={rec.id}
                            type="button"
                            onClick={() => onSelectRecord(rec)}
                            className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-left text-[13px] transition-colors hover:bg-slate-50"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-slate-800">{rec.note}</p>
                              <p className="tabular-nums text-[11px] text-slate-400">
                                {rec.date.slice(5)} {rec.time}
                              </p>
                            </div>
                            <span className="tabular-nums ml-2 shrink-0 font-semibold text-slate-900">
                              ¥{formatMoney(rec.amount)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Daily Trend Bar Chart */}
          <section className="rounded-[24px] border border-slate-900/[0.06] bg-white p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold text-slate-900">每日趋势</h3>
              {activeDailyPoint && (
                <span className="tabular-nums rounded-full bg-[#F6F7F9] px-2.5 py-1 text-[12px] font-medium text-slate-700">
                  {Number(selectedMonth.slice(5))}月{activeDailyPoint.day}日 · ¥
                  {formatMoney(activeDailyPoint.amount)}
                </span>
              )}
            </div>

            <div className="relative h-[132px] w-full pt-2">
              {avgYRatio > 0 && (
                <div
                  className="pointer-events-none absolute inset-x-0 flex items-center"
                  style={{ bottom: `${22 + avgYRatio * 96}px` }}
                >
                  <div className="w-full border-t border-dashed border-slate-300/90" />
                  <span className="tabular-nums ml-1 shrink-0 rounded bg-white/90 px-1 text-[10px] text-slate-400">
                    日均 {formatCompactYuan(analytics.dailyAverage)}
                  </span>
                </div>
              )}

              <div className="flex h-[98px] items-end gap-[3px]">
                {analytics.dailySeries.map((pt) => {
                  const pct = pt.amount > 0 ? Math.max((pt.amount / maxDaily) * 100, 6) : 3;
                  const isFocused = activeDailyPoint?.day === pt.day && pt.amount > 0;
                  return (
                    <button
                      key={pt.day}
                      type="button"
                      onClick={() => setSelectedDay(pt.day)}
                      onMouseEnter={() => pt.amount > 0 && setSelectedDay(pt.day)}
                      aria-label={`${pt.day}日 ¥${pt.amount}`}
                      className="group flex h-full flex-1 items-end justify-center focus:outline-none"
                    >
                      <span
                        className="w-full max-w-[10px] rounded-t-full transition-all duration-200"
                        style={{
                          height: `${pct}%`,
                          backgroundColor:
                            pt.amount === 0
                              ? '#EEF2F6'
                              : isFocused
                                ? accentColor
                                : activeType === 'expense'
                                  ? '#93C5FD'
                                  : '#6EE7B7',
                        }}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="tabular-nums mt-1.5 flex justify-between text-[10px] text-slate-400">
                <span>1日</span>
                <span>10日</span>
                <span>20日</span>
                <span>{analytics.dailySeries.length}日</span>
              </div>
            </div>
          </section>

          {/* Top Records */}
          {analytics.topRecords.length > 0 && (
            <section className="rounded-[24px] border border-slate-900/[0.06] bg-white p-5">
              <h3 className="mb-3 text-[15px] font-semibold text-slate-900">
                本月大额{activeType === 'expense' ? '支出' : '收入'}
              </h3>
              <ol className="divide-y divide-slate-100">
                {analytics.topRecords.map((rec, idx) => (
                  <li key={rec.id}>
                    <button
                      type="button"
                      onClick={() => onSelectRecord(rec)}
                      className="flex w-full items-center gap-3 py-2.5 text-left transition-colors hover:bg-slate-50/70"
                    >
                      <span
                        className={`tabular-nums flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                          idx === 0
                            ? 'bg-[#1677FF] text-white'
                            : idx < 3
                              ? 'bg-[#EFF6FF] text-[#1677FF]'
                              : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <CategoryIcon category={rec.category} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-medium text-slate-900">{rec.note}</p>
                        <p className="tabular-nums text-[11px] text-slate-400">
                          {rec.date.slice(5)} {rec.time}
                        </p>
                      </div>
                      <span
                        className={`tabular-nums shrink-0 text-[15px] font-semibold ${
                          activeType === 'income' ? 'text-emerald-600' : 'text-slate-900'
                        }`}
                      >
                        ¥{formatMoney(rec.amount)}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      )}

      {/* 6-Month Comparison Chart (always visible to jump across historical months) */}
      <section className="rounded-[24px] border border-slate-900/[0.06] bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-[15px] font-semibold text-slate-900">近 6 个月对比</h3>
          <span className="text-[11px] text-slate-400">点击柱子切换月份</span>
        </div>

        <div className="grid h-[142px] grid-cols-6 items-end gap-2">
          {analytics.sixMonthTrend.map((pt) => {
            const val = activeType === 'expense' ? pt.expense : pt.income;
            const isCurrent = pt.monthKey === selectedMonth;
            const barHeight = val > 0 ? Math.max((val / maxTrend) * 92, 8) : 4;
            return (
              <button
                key={pt.monthKey}
                type="button"
                onClick={() => handleSwitchMonth(pt.monthKey)}
                className="flex h-full flex-col items-center justify-end gap-1.5 focus:outline-none"
              >
                <span
                  className={`tabular-nums text-[10px] font-medium ${
                    isCurrent ? 'text-slate-900 font-semibold' : 'text-slate-400'
                  }`}
                >
                  {val > 0 ? `¥${formatCompactYuan(val)}` : '0'}
                </span>
                <div className="flex h-[94px] w-full items-end justify-center">
                  <span
                    className="w-6 rounded-t-lg transition-all duration-300"
                    style={{
                      height: `${barHeight}px`,
                      backgroundColor:
                        val === 0
                          ? '#EEF2F6'
                          : isCurrent
                            ? accentColor
                            : '#CBD5E1',
                    }}
                  />
                </div>
                <span
                  className={`text-[11px] ${
                    isCurrent ? 'font-semibold text-slate-900' : 'text-slate-400'
                  }`}
                >
                  {pt.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
