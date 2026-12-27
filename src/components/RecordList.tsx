import { Sparkles, Trash2 } from 'lucide-react';
import { CATEGORY_MAP, QUICK_EXAMPLES } from '../constants';
import type { BillRecord, PendingEntry } from '../types';
import { formatMoney, formatSignedMoney, groupRecordsByDate } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface RecordListProps {
  records: BillRecord[];
  pending: PendingEntry | null;
  hasApiKey: boolean;
  onSelectRecord: (record: BillRecord) => void;
  onQuickDelete: (id: string) => void;
  onExampleClick: (text: string) => void;
  onSeedDemo: () => void;
  onGoSettings: () => void;
}

export function RecordList({
  records,
  pending,
  hasApiKey,
  onSelectRecord,
  onQuickDelete,
  onExampleClick,
  onSeedDemo,
  onGoSettings,
}: RecordListProps) {
  const groups = groupRecordsByDate(records);

  if (records.length === 0 && !pending) {
    return (
      <div className="mt-4 rounded-3xl border border-slate-900/[0.06] bg-white px-5 py-7 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#1677FF]">
          <Sparkles size={22} />
        </div>
        <h2 className="text-[16px] font-semibold text-slate-900">说一句话即可记账</h2>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {QUICK_EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => onExampleClick(example)}
              className="rounded-full border border-slate-200/80 bg-[#F6F7F9] px-3 py-1.5 text-[12px] text-slate-600 transition-colors hover:border-[#1677FF]/40 hover:bg-[#EFF6FF] hover:text-[#1677FF]"
            >
              “{example}”
            </button>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-center gap-3">
          {!hasApiKey && (
            <button
              type="button"
              onClick={onGoSettings}
              className="rounded-full bg-[#1677FF] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#0958D9]"
            >
              配置 AI 模型密钥
            </button>
          )}
          <button
            type="button"
            onClick={onSeedDemo}
            className="rounded-full border border-slate-200 bg-white px-4 py-2 text-[13px] font-medium text-slate-600 transition-colors hover:bg-slate-50"
          >
            加载示例账单
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {pending && (
        <div className="animate-sheet-up flex items-center gap-3 rounded-2xl border border-[#1677FF]/20 bg-[#EFF6FF]/70 px-4 py-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1677FF]/10">
            <span className="flex h-3.5 items-center gap-[2.5px]">
              <span className="animate-voice-bar-1 h-3.5 w-[2.5px] rounded-full bg-[#1677FF]" />
              <span className="animate-voice-bar-2 h-3.5 w-[2.5px] rounded-full bg-[#1677FF]" />
              <span className="animate-voice-bar-3 h-3.5 w-[2.5px] rounded-full bg-[#1677FF]" />
            </span>
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-medium text-slate-900">{pending.rawText}</p>
            <p className="text-[12px] text-[#1677FF]">AI 正在提取金额与分类…</p>
          </div>
        </div>
      )}

      {groups.map((group) => (
        <section key={group.date} className="overflow-hidden rounded-[22px] border border-slate-900/[0.06] bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 text-[12px] text-slate-500">
            <span className="font-medium text-slate-600">{group.label}</span>
            <div className="tabular-nums flex items-center gap-3">
              {group.expenseTotal > 0 && (
                <span>支 ¥{formatMoney(group.expenseTotal)}</span>
              )}
              {group.incomeTotal > 0 && (
                <span className="text-emerald-600">收 ¥{formatMoney(group.incomeTotal)}</span>
              )}
            </div>
          </div>

          <ul className="divide-y divide-slate-100/90">
            {group.records.map((record) => {
              const cat = CATEGORY_MAP[record.category];
              const isIncome = record.type === 'income';
              return (
                <li
                  key={record.id}
                  className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50/70"
                >
                  <button
                    type="button"
                    onClick={() => onSelectRecord(record)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <CategoryIcon category={record.category} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[15px] font-medium text-slate-900">
                          {record.note}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-slate-400">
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
                        isIncome ? 'text-emerald-600' : 'text-slate-900'
                      }`}
                    >
                      {formatSignedMoney(record.amount, record.type)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onQuickDelete(record.id)}
                    aria-label={`删除 ${record.note}`}
                    className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-300 transition-colors hover:bg-rose-50 hover:text-rose-500 group-hover:flex"
                  >
                    <Trash2 size={15} />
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
