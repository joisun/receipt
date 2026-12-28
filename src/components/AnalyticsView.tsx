import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { BillRecord, BillType, CategoryId } from '../types';
import {
  buildMonthlyAnalytics,
  getAvailableMonths,
  type CategoryBreakdownItem,
} from '../utils/analytics';
import {
  formatMoney, moneyTickerProps,
  formatMonthLabel,
  formatShortMonthLabel,
  getCurrentMonthKey,
  getMonthKey,
  shiftMonthKey,
} from '../utils/format';
import { NumberTicker } from './ui/number-ticker';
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
  const radius = 66;
  const circumference = 2 * Math.PI * radius;
  const gapPx = items.length > 1 ? 2.5 : 0;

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
    <div className="relative mx-auto flex h-[176px] w-[176px] items-center justify-center">
      <svg viewBox="0 0 176 176" className="h-full w-full -rotate-90" aria-label="分类占比环形图">
        <circle
          cx="88"
          cy="88"
          r={radius}
          fill="none"
          stroke="#F4F4F5"
          strokeWidth="18"
        />
        {segments.map((seg) => {
          const isSelected = selectedCategory === seg.category;
          const isDimmed = selectedCategory !== null && !isSelected;
          return (
            <circle
              key={seg.category}
              cx="88"
              cy="88"
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth={isSelected ? 22 : 18}
              strokeDasharray={`${seg.segLen} ${circumference}`}
              strokeDashoffset={seg.offset}
              opacity={isDimmed ? 0.28 : 1}
              className="cursor-pointer transition-all duration-200"
              onClick={() => onSelectCategory(isSelected ? null : seg.category)}
            />
          );
        })}
      </svg>

      <button
        type="button"
        onClick={() => onSelectCategory(null)}
        className="absolute inset-[33px] flex flex-col items-center justify-center rounded-full text-center"
      >
        <span className="text-[11px] font-medium text-zinc-400">
          {activeItem ? activeItem.label : activeType === 'expense' ? '总支出' : '总收入'}
        </span>
        <span className="tabular-nums mt-0.5 inline-flex items-center text-[18px] font-bold leading-[1.15] tracking-tight text-zinc-900">
          <span>¥</span>
          <NumberTicker {...moneyTickerProps} value={activeItem ? activeItem.amount : total} />
        </span>
        {activeItem && (
          <span className="tabular-nums mt-0.5 text-[11px] font-semibold text-zinc-500">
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
  const [categoryFilter, setCategoryFilter] = useState<CategoryId | null>(null);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const analytics = useMemo(
    () => buildMonthlyAnalytics(records, selectedMonth, activeType),
    [records, selectedMonth, activeType],
  );

  const selectedCategory = analytics.breakdown.some((item) => item.category === categoryFilter)
    ? categoryFilter
    : null;
  const monthButton = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const button = monthButton.current;
    const strip = button?.parentElement;
    if (!button || !strip) return;
    strip.scrollTo({ left: button.offsetLeft - (strip.clientWidth - button.offsetWidth) / 2 });
  }, [selectedMonth]);

  const monthChips = useMemo(() => {
    const set = new Set<string>(availableMonths);
    set.add(selectedMonth);
    const [year, month] = currentMonth.split('-').map(Number);
    const [selectedYear, selectedNum] = selectedMonth.split('-').map(Number);
    const monthsBack = Math.max(0, (year - selectedYear) * 12 + month - selectedNum);
    const span = Math.min(Math.max(6, monthsBack + 1), 12);
    for (let i = 0; i < span; i += 1) {
      set.add(shiftMonthKey(currentMonth, -i));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [availableMonths, currentMonth, selectedMonth]);

  const activeTotal = activeType === 'expense' ? analytics.expenseTotal : analytics.incomeTotal;
  const activeCount = activeType === 'expense' ? analytics.expenseCount : analytics.incomeCount;
  const activeDelta = activeType === 'expense' ? analytics.expenseDelta : analytics.incomeDelta;
  const prevTotal = activeType === 'expense' ? analytics.prevExpenseTotal : analytics.prevIncomeTotal;
  const activeBarColor = activeType === 'expense' ? '#18181B' : '#15803D';
  const mutedBarColor = activeType === 'expense' ? '#D4D4D8' : '#BBF7D0';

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
    if (nextMonth === selectedMonth) return;
    setSelectedMonth(nextMonth);
    setCategoryFilter(null);
    setSelectedDay(null);
  }

  function handleSwitchType(nextType: BillType) {
    if (nextType === activeType) return;
    setActiveType(nextType);
    setCategoryFilter(null);
    setSelectedDay(null);
  }

  const avgYRatio = analytics.dailyAverage > 0 ? Math.min(analytics.dailyAverage / maxDaily, 0.9) : 0;

  return (
    <div className="space-y-3.5 pb-6">
      {/* Month selector bar */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => handleSwitchMonth(shiftMonthKey(selectedMonth, -1))}
          aria-label="上个月"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-200/80 bg-white text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-900"
        >
          <ChevronLeft size={15} />
        </button>

        <div className="no-scrollbar scroll-fade-x relative motion-safe:scroll-smooth flex flex-1 items-center gap-1.5 overflow-x-auto py-0.5 pr-4">
          {monthChips.map((mk) => {
            const active = mk === selectedMonth;
            const isCurrentYear = mk.slice(0, 4) === currentMonth.slice(0, 4);
            return (
              <button
                key={mk}
                ref={active ? monthButton : null}
                aria-pressed={active}
                type="button"
                onClick={() => handleSwitchMonth(mk)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                  active
                    ? 'border border-zinc-900 bg-zinc-900 text-white'
                    : 'border border-zinc-200/80 bg-white text-zinc-600 hover:text-zinc-900'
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
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-200/80 bg-white text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-900 disabled:opacity-35"
        >
          <ChevronRight size={15} />
        </button>
      </div>

      {/* Hero Summary Card */}
      <section className="rounded-2xl border border-zinc-200/80 bg-white p-5">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-medium text-zinc-500">
            {formatMonthLabel(selectedMonth)}
          </span>
          <div className="inline-flex rounded-full bg-zinc-100 p-0.5">
            {(['expense', 'income'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleSwitchType(t)}
                className={`rounded-full px-3.5 py-1 text-[12px] font-medium transition-all ${
                  activeType === t
                    ? 'bg-white text-zinc-900 shadow-2xs'
                    : 'text-zinc-500 hover:text-zinc-700'
                }`}
              >
                {t === 'expense' ? '支出' : '收入'}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex items-end gap-1">
          <span className="pb-[4px] text-[19px] font-semibold leading-none text-zinc-400">¥</span>
          <span
            className={`tabular-nums inline-flex items-center text-[34px] font-bold leading-[1.15] tracking-tight ${
              activeType === 'income' ? 'text-[#15803D]' : 'text-zinc-900'
            }`}
          >
            <NumberTicker {...moneyTickerProps} value={activeTotal} />
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12px] text-zinc-500">
          <span className="tabular-nums">{activeCount} 笔</span>
          <span className="text-zinc-300">·</span>
          <span className="tabular-nums">日均 ¥{formatMoney(analytics.dailyAverage)}</span>
          {(prevTotal > 0 || activeDelta !== 0) && (
            <>
              <span className="text-zinc-300">·</span>
              <span className="tabular-nums rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600">
                较上月 {activeDelta >= 0 ? '+' : '-'}¥{formatMoney(Math.abs(activeDelta))}
              </span>
            </>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-zinc-100 pt-3.5">
          <div className="rounded-xl bg-[#F7F7F8] px-3.5 py-2.5">
            <p className="text-[11px] text-zinc-500">
              {activeType === 'expense' ? '本月收入' : '本月支出'}
            </p>
            <p className="tabular-nums mt-0.5 inline-flex items-center text-[15px] font-semibold leading-[1.15] text-zinc-900">
              <span>¥</span>
              <NumberTicker {...moneyTickerProps} value={activeType === 'expense' ? analytics.incomeTotal : analytics.expenseTotal} />
            </p>
          </div>
          <div className="rounded-xl bg-[#F7F7F8] px-3.5 py-2.5">
            <p className="text-[11px] text-zinc-500">本月结余</p>
            <p
              className={`tabular-nums mt-0.5 inline-flex items-center text-[15px] font-semibold leading-[1.15] ${
                analytics.balance >= 0 ? 'text-[#15803D]' : 'text-zinc-900'
              }`}
            >
              <span>{analytics.balance >= 0 ? '+¥' : '-¥'}</span>
              <NumberTicker {...moneyTickerProps} value={Math.abs(analytics.balance)} />
            </p>
          </div>
        </div>
      </section>

      {activeTotal === 0 ? (
        <section className="rounded-2xl border border-zinc-200/80 bg-white px-5 py-10 text-center">
          <p className="text-[14px] text-zinc-500">
            {formatMonthLabel(selectedMonth)}暂无{activeType === 'expense' ? '支出' : '收入'}记录
          </p>
          {records.length === 0 && (
            <button
              type="button"
              onClick={onSeedDemo}
              className="mt-4 rounded-full bg-zinc-900 px-4 py-2 text-[13px] font-medium text-white hover:bg-zinc-800"
            >
              加载多月示例账单
            </button>
          )}
        </section>
      ) : (
        <>
          {/* Category Breakdown Donut + Ranking */}
          <section className="rounded-2xl border border-zinc-200/80 bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-zinc-900">
                {activeType === 'expense' ? '支出分类' : '收入构成'}
              </h3>
              {selectedCategory && (
                <button
                  type="button"
                  onClick={() => setCategoryFilter(null)}
                  className="text-[12px] font-medium text-zinc-500 hover:text-zinc-900"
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
              onSelectCategory={setCategoryFilter}
            />

            <ul className="mt-4 space-y-2">
              {analytics.breakdown.map((item) => {
                const isSelected = selectedCategory === item.category;
                const pct = (item.ratio * 100).toFixed(1);
                return (
                  <li key={item.category}>
                    <button
                      type="button"
                      onClick={() => setCategoryFilter(isSelected ? null : item.category)}
                      className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors ${
                        isSelected ? 'bg-[#F7F7F8]' : 'hover:bg-zinc-50'
                      }`}
                    >
                      <CategoryIcon category={item.category} size="sm" inverted={isSelected} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-[14px] font-medium text-zinc-900">{item.label}</span>
                            <span className="tabular-nums text-[12px] text-zinc-400">{pct}%</span>
                            <span className="tabular-nums text-[11px] text-zinc-400">{item.count}笔</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="tabular-nums text-[14px] font-semibold text-zinc-900">
                              ¥{formatMoney(item.amount)}
                            </span>
                            <ChevronDown
                              size={14}
                              className={`text-zinc-400 transition-transform ${isSelected ? 'rotate-180' : ''}`}
                            />
                          </div>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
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
                      <div className="reveal mt-1.5 ml-11 space-y-1 border-l border-zinc-200 pl-3">
                        {drilldownRecords.map((rec) => (
                          <button
                            key={rec.id}
                            type="button"
                            onClick={() => onSelectRecord(rec)}
                            className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[13px] transition-colors hover:bg-zinc-50"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-zinc-800">{rec.note}</p>
                              <p className="tabular-nums text-[11px] text-zinc-400">
                                {rec.date.slice(5)} {rec.time}
                              </p>
                            </div>
                            <span className="tabular-nums ml-2 shrink-0 font-semibold text-zinc-900">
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
          <section className="rounded-2xl border border-zinc-200/80 bg-white p-5">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <h3 className="text-[15px] font-semibold text-zinc-900">每日趋势</h3>
                <span className="tabular-nums text-[11px] text-zinc-400">
                  日均 ¥{formatCompactYuan(analytics.dailyAverage)}
                </span>
              </div>
              {activeDailyPoint && (
                <span className="tabular-nums rounded-full bg-[#F7F7F8] px-2.5 py-1 text-[12px] font-medium text-zinc-700">
                  {Number(selectedMonth.slice(5))}月{activeDailyPoint.day}日 · ¥
                  {formatMoney(activeDailyPoint.amount)}
                </span>
              )}
            </div>

            <div className="relative h-[126px] w-full pt-1">
              {avgYRatio > 0 && (
                <div
                  className="pointer-events-none absolute inset-x-0 border-t border-dashed border-zinc-300"
                  style={{ bottom: `${22 + avgYRatio * 96}px` }}
                />
              )}

              <div className="flex h-[98px] items-end gap-[3px]">
                {analytics.dailySeries.map((pt) => {
                  const pct = pt.amount > 0 ? Math.max((pt.amount / maxDaily) * 100, 10) : 3;
                  const isFocused = activeDailyPoint?.day === pt.day && pt.amount > 0;
                  return (
                    <button
                      key={pt.day}
                      type="button"
                      onClick={() => setSelectedDay(pt.day)}
                      onMouseEnter={() => pt.amount > 0 && setSelectedDay(pt.day)}
                      aria-label={`${pt.day}日 ¥${pt.amount}`}
                      className="flex h-full flex-1 items-end justify-center focus:outline-none"
                    >
                      <span
                        className="w-full max-w-[10px] rounded-t-sm transition-all duration-200"
                        style={{
                          height: `${pct}%`,
                          backgroundColor:
                            pt.amount === 0
                              ? '#F1F2F4'
                              : isFocused
                                ? activeBarColor
                                : mutedBarColor,
                        }}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="tabular-nums mt-1.5 flex justify-between text-[10px] text-zinc-400">
                <span>1日</span>
                <span>10日</span>
                <span>20日</span>
                <span>{analytics.dailySeries.length}日</span>
              </div>
            </div>
          </section>

          {/* Top Records */}
          {analytics.topRecords.length > 0 && (
            <section className="rounded-2xl border border-zinc-200/80 bg-white p-5">
              <h3 className="mb-3 text-[15px] font-semibold text-zinc-900">
                本月大额{activeType === 'expense' ? '支出' : '收入'}
              </h3>
              <ol className="divide-y divide-zinc-100">
                {analytics.topRecords.map((rec, idx) => (
                  <li key={rec.id}>
                    <button
                      type="button"
                      onClick={() => onSelectRecord(rec)}
                      className="flex w-full items-center gap-3 py-2.5 text-left transition-colors hover:bg-zinc-50/70"
                    >
                      <span
                        className={`tabular-nums flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                          idx === 0
                            ? 'border border-zinc-900 bg-zinc-900 text-white'
                            : 'bg-zinc-100 text-zinc-500'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <CategoryIcon category={rec.category} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-medium text-zinc-900">{rec.note}</p>
                        <p className="tabular-nums text-[11px] text-zinc-400">
                          {rec.date.slice(5)} {rec.time}
                        </p>
                      </div>
                      <span
                        className={`tabular-nums shrink-0 text-[15px] font-semibold ${
                          activeType === 'income' ? 'text-[#15803D]' : 'text-zinc-900'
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

      {/* 6-Month Comparison Chart */}
      <section className="rounded-2xl border border-zinc-200/80 bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-[15px] font-semibold text-zinc-900">近 6 个月对比</h3>
          <span className="text-[11px] text-zinc-400">点击切换月份</span>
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
                  className={`tabular-nums text-[10px] ${
                    isCurrent ? 'font-semibold text-zinc-900' : 'text-zinc-400'
                  }`}
                >
                  {val > 0 ? `¥${formatCompactYuan(val)}` : '0'}
                </span>
                <div className="flex h-[94px] w-full items-end justify-center">
                  <span
                    className="w-6 rounded-t-md transition-all duration-300"
                    style={{
                      height: `${barHeight}px`,
                      backgroundColor:
                        val === 0
                          ? '#F1F2F4'
                          : isCurrent
                            ? activeBarColor
                            : '#D4D4D8',
                    }}
                  />
                </div>
                <span
                  className={`text-[11px] ${
                    isCurrent ? 'font-semibold text-zinc-900' : 'text-zinc-400'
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
