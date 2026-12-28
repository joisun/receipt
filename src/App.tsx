import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnalyticsView } from './components/AnalyticsView';
import { BottomNav } from './components/BottomNav';
import { BrandLogo } from './components/BrandLogo';
import { RecordEditModal } from './components/RecordEditModal';
import { NumberTicker } from './components/ui/number-ticker';
import { RecordList } from './components/RecordList';
import { SettingsView } from './components/SettingsView';
import { Toast, TOAST_DURATION_MS, type ToastState } from './components/Toast';
import { VoiceComposer } from './components/VoiceComposer';
import { CATEGORY_MAP } from './constants';
import { resolveVoiceRoute } from './utils/voice';
import {
  addRecordsFromDrafts,
  db,
  deleteBillRecord,
  seedDemoRecords,
  updateBillRecord,
} from './db';
import {
  TranscriptError,
  parseBillAudioWithGemini,
  parseBillTextWithLlm,
  transcribeAudio,
  type ParseResult,
} from './services/llm';
import type { RecordedAudio } from './services/recorder';
import {
  getActiveProvider,
  loadLlmSettings,
  loadVoiceSettings,
  saveVoiceSettings,
  requestPersistentStorage,
  saveLlmSettings,
} from './services/storage';
import type { AppTab, BillRecord, LlmSettings, PendingEntry, VoiceSettings } from './types';
import { formatMoney, moneyTickerProps, getCurrentMonthKey, getMonthKey } from './utils/format';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('record');
  const [settings, setSettings] = useState<LlmSettings>(() => loadLlmSettings());
  const [typing, setTyping] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [voiceEdit, setVoiceEdit] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingEntry | null>(null);
  const [editingRecord, setEditingRecord] = useState<BillRecord | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const records = useLiveQuery(() => db.records.toArray(), [], [] as BillRecord[]);

  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);

  function notify(kind: 'success' | 'error', text: string) {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), kind, text });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, TOAST_DURATION_MS);
  }

  function handleUpdateSettings(next: LlmSettings) {
    setSettings(next);
    saveLlmSettings(next);
  }

  const activeProvider = useMemo(() => getActiveProvider(settings), [settings]);
  const isModelReady = Boolean(
    activeProvider.baseUrl.trim() && activeProvider.apiKey.trim() && activeProvider.model.trim(),
  );
  const [voice, setVoice] = useState(() => loadVoiceSettings(settings));
  function handleVoiceSettings(next: VoiceSettings) {
    saveVoiceSettings(next);
    setVoice(next);
  }

  const voiceRoute = resolveVoiceRoute(voice);
  const geminiDirect = voiceRoute.protocol === 'gemini';
  function allowVoiceInput() {
    if (voice.mode === 'browser') return true;
    let error = '';
    if (!voice.apiKey.trim() || !voice.baseUrl.trim() || !voice.model.trim()) {
      error = '请先填完整语音模型配置';
    } else if (voiceRoute.protocol === 'unsupported') {
      error = '当前地址与模型没有匹配的语音识别接口，请重新选择';
    } else if (!geminiDirect && !isModelReady) {
      error = '请先配置转写后使用的记账模型';
    }
    if (!error) return true;
    notify('error', error);
    setActiveTab('settings');
    return false;
  }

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

  function keepTranscript(transcript: string) {
    if (!transcript) return;
    setVoiceEdit(transcript);
    setTyping(true);
  }

  function handleTypingChange(next: boolean) {
    setTyping(next);
    if (!next && voiceEdit === '') {
      setVoiceEdit(null);
    }
  }

  async function handleSubmit(input: string | RecordedAudio, source: 'text' | 'voice' | 'edit' | 'example') {
    if (source === 'edit' && typeof input === 'string') {
      keepTranscript(input);
      return;
    }
    let transcript = source === 'voice' && typeof input === 'string' ? input : '';
    const direct = typeof input !== 'string' && geminiDirect;
    if (!direct && !isModelReady) {
      if (source === 'text') setTyping(true);
      else keepTranscript(transcript);
      notify('error', '请先在「设置」完成模型接口配置');
      setActiveTab('settings');
      return;
    }

    const pendingItem: PendingEntry = {
      id: `pending_${Date.now()}`,
      rawText: typeof input === 'string' ? input : `语音 (${(input.durationMs / 1000).toFixed(1)}s)`,
      startedAt: Date.now(),
    };
    setPending(pendingItem);

    try {
      let result: ParseResult;
      if (typeof input === 'string') {
        result = await parseBillTextWithLlm(input, activeProvider);
      } else if (geminiDirect) {
        if (source === 'edit') {
          const { rawText } = await parseBillAudioWithGemini(input.blob, voice, { transcribeOnly: true });
          return keepTranscript(rawText);
        }
        result = await parseBillAudioWithGemini(input.blob, voice);
      } else {
        transcript = await transcribeAudio(input.blob, voice);
        if (source === 'edit') return keepTranscript(transcript);
        setPending({ ...pendingItem, rawText: transcript });
        result = await parseBillTextWithLlm(transcript, activeProvider);
        result.latencyMs = Date.now() - pendingItem.startedAt;
      }
      const { drafts, rawText, latencyMs, model } = result;
      const saved = await addRecordsFromDrafts(drafts, rawText, {
        modelUsed: model,
        parseMs: latencyMs,
      });

      if (source === 'text') {
        if (voiceEdit !== null) setVoiceEdit(null);
        else setDraftText('');
        setTyping(false);
      }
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
      const recovered = err instanceof TranscriptError ? err.transcript : transcript;
      if (source === 'text') setTyping(true);
      else keepTranscript(recovered);
      notify('error', err instanceof Error ? err.message : '解析失败，请重试');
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

        <main key={activeTab} className={activeTab === 'record' ? 'flex-1 pb-[calc(178px+env(safe-area-inset-bottom))]' : 'flex-1 pb-[80px]'}>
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
                    <p className="tabular-nums mt-1 inline-flex items-center text-[22px] font-bold leading-[1.15] tracking-tight text-zinc-900">
                      <span>¥</span>
                      <NumberTicker {...moneyTickerProps} value={currentMonthStats.expense} />
                    </p>
                  </div>
                  <div className="border-l border-zinc-100 pl-5">
                    <p className="text-[11px] font-medium text-zinc-400">收入</p>
                    <p className="tabular-nums mt-1 inline-flex items-center text-[16px] font-semibold leading-[1.15] text-[#15803D]">
                      <span>¥</span>
                      <NumberTicker {...moneyTickerProps} value={currentMonthStats.income} />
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
                onExampleClick={(text) => void handleSubmit(text, 'example')}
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
              voice={voice}
              onChangeVoice={handleVoiceSettings}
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
          voiceRoute={voiceRoute}
          apiKey={voice.apiKey}
          allowVoiceInput={allowVoiceInput}
          text={voiceEdit ?? draftText}
          setText={voiceEdit !== null ? setVoiceEdit : setDraftText}
          typing={typing}
          setTyping={handleTypingChange}
          onSubmit={handleSubmit}
          onSpeechError={keepTranscript}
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
