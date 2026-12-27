import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnalyticsView } from './components/AnalyticsView';
import { BottomNav } from './components/BottomNav';
import { BrandLogo } from './components/BrandLogo';
import { RecordEditModal } from './components/RecordEditModal';
import { RecordList } from './components/RecordList';
import { SettingsView } from './components/SettingsView';
import { Toast, type ToastState } from './components/Toast';
import { VoiceComposer } from './components/VoiceComposer';
import { CATEGORY_MAP, PROVIDER_PRESETS } from './constants';
import {
  addRecordsFromDrafts,
  db,
  deleteBillRecord,
  seedDemoRecords,
  updateBillRecord,
} from './db';
import { parseBillTextWithLlm } from './services/llm';
import {
  getActiveProviderConfig,
  loadLlmSettings,
  requestPersistentStorage,
  saveLlmSettings,
} from './services/storage';
import type { AppTab, BillRecord, LlmSettings, PendingEntry } from './types';
import { formatMoney, getCurrentMonthKey, getMonthKey } from './utils/format';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('record');
  const [settings, setSettings] = useState<LlmSettings>(() => loadLlmSettings());
  const [pending, setPending] = useState<PendingEntry | null>(null);
  const [editingRecord, setEditingRecord] = useState<BillRecord | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const records = useLiveQuery(() => db.records.toArray(), [], [] as BillRecord[]);

  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  function notify(kind: 'success' | 'error', text: string) {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), kind, text });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }

  function handleUpdateSettings(next: LlmSettings) {
    setSettings(next);
    saveLlmSettings(next);
  }

  const activeConfig = useMemo(() => getActiveProviderConfig(settings), [settings]);
  const activePreset = PROVIDER_PRESETS[activeConfig.providerId];
  const hasApiKey = activeConfig.apiKey.length > 0;

  const currentMonthStats = useMemo(() => {
    const mk = getCurrentMonthKey();
    let expense = 0;
    let income = 0;
    for (const r of records) {
      if (getMonthKey(r.date) !== mk) continue;
      if (r.type === 'expense') expense += r.amount;
      else income += r.amount;
    }
    return {
      monthNum: Number(mk.slice(5)),
      expense: Math.round(expense * 100) / 100,
      income: Math.round(income * 100) / 100,
    };
  }, [records]);

  async function handleVoiceSubmit(rawText: string) {
    if (!hasApiKey) {
      notify('error', '请先在「设置」填入 AI 模型 API Key');
      setActiveTab('settings');
      return;
    }

    const pendingItem: PendingEntry = {
      id: `pending_${Date.now()}`,
      rawText,
      startedAt: Date.now(),
    };
    setPending(pendingItem);

    try {
      const { drafts, latencyMs, model } = await parseBillTextWithLlm(
        rawText,
        activeConfig.providerId,
        {
          baseUrl: activeConfig.baseUrl,
          apiKey: activeConfig.apiKey,
          model: activeConfig.model,
        },
      );
      const saved = await addRecordsFromDrafts(drafts, rawText, {
        modelUsed: model,
        parseMs: latencyMs,
      });

      if (saved.length === 1) {
        const rec = saved[0];
        const sign = rec.type === 'income' ? '+' : '-';
        notify(
          'success',
          `已记账 · ${CATEGORY_MAP[rec.category].label} ${sign}¥${formatMoney(rec.amount)} (${(latencyMs / 1000).toFixed(1)}s)`,
        );
      } else {
        notify('success', `已拆解记入 ${saved.length} 笔账单 (${(latencyMs / 1000).toFixed(1)}s)`);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'AI 解析失败，请重试');
    } finally {
      setPending(null);
    }
  }

  async function handleSeedDemo() {
    const count = await seedDemoRecords();
    notify('success', `已载入 ${count} 条多月示例账单`);
  }

  async function handleQuickDelete(id: string) {
    await deleteBillRecord(id);
    notify('success', '已删除该条账单');
  }

  async function handleSaveEdit(
    id: string,
    patch: Partial<Omit<BillRecord, 'id' | 'createdAt'>>,
  ) {
    await updateBillRecord(id, patch);
    notify('success', '账单已更新');
  }

  return (
    <div className="min-h-dvh bg-[#F6F7F9]">
      <Toast toast={toast} />

      <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col px-4">
        {/* Top Compact Header */}
        <header className="sticky top-0 z-10 -mx-4 flex items-center justify-between bg-[#F6F7F9]/90 px-4 py-3.5 backdrop-blur-lg">
          <div className="flex items-center gap-2.5">
            <BrandLogo size={28} />
            <h1 className="text-[17px] font-bold tracking-tight text-slate-900">轻记</h1>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/[0.06] bg-white px-3 py-1.5 text-[12px] font-medium text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
          >
            <span
              className={`h-2 w-2 rounded-full ${hasApiKey ? 'bg-emerald-500' : 'bg-amber-400'}`}
            />
            <span>{hasApiKey ? activePreset.shortName : '配置模型'}</span>
          </button>
        </header>

        <main className={activeTab === 'record' ? 'flex-1 pb-[148px]' : 'flex-1 pb-[82px]'}>
          {activeTab === 'record' && (
            <div className="space-y-3.5">
              {/* Monthly Glance Strip */}
              <button
                type="button"
                onClick={() => setActiveTab('analytics')}
                className="flex w-full items-center justify-between rounded-[22px] border border-slate-900/[0.06] bg-white px-4 py-3.5 text-left transition-colors hover:bg-slate-50/70"
              >
                <div className="flex items-baseline gap-4">
                  <div>
                    <p className="text-[11px] font-medium text-slate-400">
                      {currentMonthStats.monthNum}月支出
                    </p>
                    <p className="tabular-nums mt-0.5 text-[22px] font-bold tracking-tight text-slate-900">
                      ¥{formatMoney(currentMonthStats.expense)}
                    </p>
                  </div>
                  <div className="border-l border-slate-100 pl-4">
                    <p className="text-[11px] font-medium text-slate-400">收入</p>
                    <p className="tabular-nums mt-0.5 text-[15px] font-semibold text-emerald-600">
                      ¥{formatMoney(currentMonthStats.income)}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-0.5 text-[12px] font-medium text-[#1677FF]">
                  月度分析
                  <ChevronRight size={15} />
                </span>
              </button>

              <RecordList
                records={records}
                pending={pending}
                hasApiKey={hasApiKey}
                onSelectRecord={setEditingRecord}
                onQuickDelete={handleQuickDelete}
                onExampleClick={(text) => void handleVoiceSubmit(text)}
                onSeedDemo={() => void handleSeedDemo()}
                onGoSettings={() => setActiveTab('settings')}
              />
            </div>
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView
              records={records}
              onSelectRecord={setEditingRecord}
              onSeedDemo={() => void handleSeedDemo()}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              recordCount={records.length}
              onUpdateSettings={handleUpdateSettings}
              onSeedDemo={handleSeedDemo}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {activeTab === 'record' && (
        <VoiceComposer
          isSubmitting={pending !== null}
          onSubmitText={handleVoiceSubmit}
          onNotify={notify}
        />
      )}

      <BottomNav activeTab={activeTab} onChange={setActiveTab} />

      {editingRecord && (
        <RecordEditModal
          record={editingRecord}
          onClose={() => setEditingRecord(null)}
          onSave={handleSaveEdit}
          onDelete={handleQuickDelete}
        />
      )}
    </div>
  );
}
