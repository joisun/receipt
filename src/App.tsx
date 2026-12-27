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
import { CATEGORY_MAP } from './constants';
import {
  addRecordsFromDrafts,
  db,
  deleteBillRecord,
  seedDemoRecords,
  updateBillRecord,
} from './db';
import {
  parseBillAudioWithGemini,
  parseBillTextWithLlm,
  supportsDirectAudioInput,
} from './services/llm';
import type { RecordedAudio } from './services/recorder';
import {
  getActiveProvider,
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

  const activeProvider = useMemo(() => getActiveProvider(settings), [settings]);
  const isModelReady = Boolean(
    activeProvider.baseUrl.trim() && activeProvider.apiKey.trim() && activeProvider.model.trim(),
  );
  const preferDirectAudio = useMemo(
    () => isModelReady && supportsDirectAudioInput(activeProvider),
    [activeProvider, isModelReady],
  );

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
    if (!isModelReady) {
      notify('error', '请先在「设置」完成模型接口配置');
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
      const { drafts, latencyMs, model } = await parseBillTextWithLlm(rawText, activeProvider);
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
        notify('success', `已记入 ${saved.length} 笔账单 (${(latencyMs / 1000).toFixed(1)}s)`);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : '解析失败，请重试');
    } finally {
      setPending(null);
    }
  }

  async function handleAudioSubmit(audio: RecordedAudio) {
    if (!isModelReady) {
      notify('error', '请先在「设置」完成模型接口配置');
      setActiveTab('settings');
      return;
    }

    const pendingItem: PendingEntry = {
      id: `pending_${Date.now()}`,
      rawText: `语音 (${(audio.durationMs / 1000).toFixed(1)}s)`,
      startedAt: Date.now(),
    };
    setPending(pendingItem);

    try {
      const { drafts, rawText, latencyMs, model } = await parseBillAudioWithGemini(
        audio,
        activeProvider,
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
        notify('success', `已记入 ${saved.length} 笔账单 (${(latencyMs / 1000).toFixed(1)}s)`);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : '语音解析失败，请重试');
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
    <div className="min-h-dvh bg-[#F7F7F8]">
      <Toast toast={toast} />

      <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col px-4">
        {/* Top Compact Header */}
        <header className="sticky top-0 z-10 -mx-4 flex items-center justify-between bg-[#F7F7F8]/90 px-4 py-3.5 backdrop-blur-lg">
          <div className="flex items-center gap-2.5">
            <BrandLogo size={26} />
            <h1 className="text-[16px] font-semibold tracking-tight text-zinc-900">轻记</h1>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200/80 bg-white px-3 py-1 text-[12px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-900"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${isModelReady ? 'bg-emerald-600' : 'bg-amber-500'}`}
            />
            <span className="max-w-[100px] truncate">
              {isModelReady ? activeProvider.name : '配置模型'}
            </span>
          </button>
        </header>

        <main className={activeTab === 'record' ? 'flex-1 pb-[146px]' : 'flex-1 pb-[80px]'}>
          {activeTab === 'record' && (
            <div className="space-y-3">
              {/* Monthly Glance Strip */}
              <button
                type="button"
                onClick={() => setActiveTab('analytics')}
                className="flex w-full items-center justify-between rounded-2xl border border-zinc-200/80 bg-white px-4 py-3.5 text-left transition-colors hover:bg-zinc-50/70"
              >
                <div className="flex items-start gap-5">
                  <div>
                    <p className="text-[11px] font-medium text-zinc-400">
                      {currentMonthStats.monthNum}月支出
                    </p>
                    <p className="tabular-nums mt-1 text-[22px] font-bold leading-none tracking-tight text-zinc-900">
                      ¥{formatMoney(currentMonthStats.expense)}
                    </p>
                  </div>
                  <div className="border-l border-zinc-100 pl-5">
                    <p className="text-[11px] font-medium text-zinc-400">收入</p>
                    <p className="tabular-nums mt-1 text-[16px] font-semibold leading-none text-[#15803D]">
                      ¥{formatMoney(currentMonthStats.income)}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-0.5 text-[12px] font-medium text-zinc-500">
                  账单
                  <ChevronRight size={14} />
                </span>
              </button>

              <RecordList
                records={records}
                pending={pending}
                hasApiKey={isModelReady}
                onSelectRecord={setEditingRecord}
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
          preferDirectAudio={preferDirectAudio}
          onSubmitText={handleVoiceSubmit}
          onSubmitAudio={handleAudioSubmit}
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
