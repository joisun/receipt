import { Mic } from 'lucide-react';
import { CATEGORY_MAP, QUICK_EXAMPLES } from '../constants';
import type { BillRecord, PendingEntry } from '../types';
import { formatMoney, moneyTickerProps, formatSignedMoney, getTodayDateStr, groupRecordsByDate } from '../utils/format';
import { NumberTicker } from './ui/number-ticker';
import { CategoryIcon } from './CategoryIcon';

interface RecordListProps {
  records: BillRecord[];
  pending: PendingEntry | null;
  hasApiKey: boolean;
  onSelectRecord: (record: BillRecord) => void;
  onExampleClick: (text: string) => void;
  onSeedDemo: () => void;
  onGoSettings: () => void;
}

export function RecordList({
  records,
  pending,
  hasApiKey,
  onSelectRecord,
  onExampleClick,
  onSeedDemo,
  onGoSettings,
}: RecordListProps) {
  const groups = groupRecordsByDate(records);
  const today = getTodayDateStr();
  function dailyTotal(date: string, amount: number) {
    return date === today ? <NumberTicker {...moneyTickerProps} value={amount} /> : formatMoney(amount);
  }

  if (records.length === 0 && !pending) {
    return (
      <div className="rounded-2xl border border-zinc-200/80 bg-white px-5 py-7 text-center">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-zinc-100 text-zinc-700">
          <Mic size={20} strokeWidth={1.85} />
        </div>
        <h2 className="text-[15px] font-semibold text-zinc-900">说一句话即可记账</h2>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {QUICK_EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => onExampleClick(example)}
              className="rounded-full border border-zinc-200 bg-[#FAFAFA] px-3 py-1.5 text-[12px] text-zinc-600 transition-colors hover:border-zinc-400 hover:text-zinc-900"
            >
              “{example}”
            </button>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-center gap-2.5">
          {!hasApiKey && (
            <button
              type="button"
              onClick={onGoSettings}
              className="rounded-full bg-zinc-900 px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-zinc-800"
            >
              配置模型接口
            </button>
          )}
          <button
            type="button"
            onClick={onSeedDemo}
            className="rounded-full border border-zinc-200 bg-white px-4 py-2 text-[13px] font-medium text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-900"
          >
            加载示例账单
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {pending && (
        <div className="animate-sheet-up flex items-center gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100">
            <span className="flex h-3.5 items-center gap-[2.5px]">
              <span className="animate-voice-bar-1 h-3.5 w-[2.5px] rounded-full bg-zinc-800" />
              <span className="animate-voice-bar-2 h-3.5 w-[2.5px] rounded-full bg-zinc-600" />
              <span className="animate-voice-bar-3 h-3.5 w-[2.5px] rounded-full bg-zinc-800" />
            </span>
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-medium text-zinc-900">{pending.rawText}</p>
            <p className="text-[12px] text-zinc-500">正在解析…</p>
          </div>
        </div>
      )}

      {groups.map((group) => (
        <section
          key={group.date}
          className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white"
        >
          <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-2.5 text-[12px] text-zinc-500">
            <span className="font-medium text-zinc-600">{group.label}</span>
            <div className="tabular-nums flex items-center gap-3">
              {group.expenseTotal > 0 && (
                <span className="inline-flex items-center leading-[1.15]">
                  <span>支 ¥</span>
                  {dailyTotal(group.date, group.expenseTotal)}
                </span>
              )}
              {group.incomeTotal > 0 && (
                <span className="inline-flex items-center leading-[1.15] text-[#15803D]">
                  <span>收 ¥</span>
                  {dailyTotal(group.date, group.incomeTotal)}
                </span>
              )}
            </div>
          </div>

          <ul className="divide-y divide-zinc-100">
            {group.records.map((record) => {
              const cat = CATEGORY_MAP[record.category];
              const isIncome = record.type === 'income';
              return (
                <li key={record.id}>
                  <button
                    type="button"
                    onClick={() => onSelectRecord(record)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-zinc-50/80 active:bg-zinc-100/70"
                  >
                    <CategoryIcon category={record.category} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-medium text-zinc-900">
                        {record.note}
                      </p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-zinc-400">
                        <span>{cat.label}</span>
                        <span>·</span>
                        <span className="tabular-nums">{record.time}</span>
                        {record.parseMs ? (
                          <>
                            <span>·</span>
                            <span className="tabular-nums">{(record.parseMs / 1000).toFixed(1)}s</span>
                          </>
                        ) : null}
                      </div>
                    </div>
                    <span
                      className={`tabular-nums shrink-0 text-[16px] font-semibold tracking-tight ${
                        isIncome ? 'text-[#15803D]' : 'text-zinc-900'
                      }`}
                    >
                      {formatSignedMoney(record.amount, record.type)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
