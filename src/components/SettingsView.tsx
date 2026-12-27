import {
  CheckCircle2,
  ChevronDown,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Loader2,
  PlugZap,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { PROVIDER_ORDER, PROVIDER_PRESETS } from '../constants';
import {
  clearAllRecords,
  exportRecordsAsCsv,
  exportRecordsAsJson,
  importRecordsFromJson,
} from '../db';
import { testProviderConnection, type ConnectionTestResult } from '../services/llm';
import type { LlmSettings, ProviderId } from '../types';
import { getTodayDateStr } from '../utils/format';

interface SettingsViewProps {
  settings: LlmSettings;
  recordCount: number;
  onUpdateSettings: (next: LlmSettings) => void;
  onSeedDemo: () => Promise<void>;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

function triggerDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function SettingsView({
  settings,
  recordCount,
  onUpdateSettings,
  onSeedDemo,
  onNotify,
}: SettingsViewProps) {
  const [showKey, setShowKey] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeId = settings.activeProvider;
  const preset = PROVIDER_PRESETS[activeId];
  const currentCfg = settings.providers[activeId];

  function selectProvider(id: ProviderId) {
    setTestResult(null);
    onUpdateSettings({
      ...settings,
      activeProvider: id,
    });
  }

  function patchCurrentProvider(patch: Partial<{ baseUrl: string; apiKey: string; model: string }>) {
    setTestResult(null);
    onUpdateSettings({
      ...settings,
      providers: {
        ...settings.providers,
        [activeId]: {
          ...currentCfg,
          ...patch,
        },
      },
    });
  }

  async function handleTestConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testProviderConnection(activeId, currentCfg);
      setTestResult(result);
    } finally {
      setTesting(false);
    }
  }

  async function handleExportJson() {
    const json = await exportRecordsAsJson();
    triggerDownload(json, `bills-backup-${getTodayDateStr()}.json`, 'application/json;charset=utf-8');
    onNotify('success', `已导出 ${recordCount} 条账单 (JSON)`);
  }

  async function handleExportCsv() {
    const csv = await exportRecordsAsCsv();
    triggerDownload(csv, `bills-${getTodayDateStr()}.csv`, 'text/csv;charset=utf-8');
    onNotify('success', `已导出 ${recordCount} 条账单 (CSV)`);
  }

  function handleOpenImport(mode: 'merge' | 'replace') {
    setImportMode(mode);
    fileInputRef.current?.click();
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const { importedCount, skippedCount } = await importRecordsFromJson(text, importMode);
      const skippedHint = skippedCount > 0 ? `，忽略 ${skippedCount} 条无效项` : '';
      onNotify(
        'success',
        `${importMode === 'replace' ? '覆盖' : '合并'}导入 ${importedCount} 条账单${skippedHint}`,
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '导入失败');
    }
  }

  async function handleClearAll() {
    await clearAllRecords();
    setConfirmClear(false);
    onNotify('success', '已清空全部本地账单');
  }

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true);

  return (
    <div className="space-y-4 pb-8">
      {/* LLM Provider Card */}
      <section className="rounded-[24px] border border-slate-900/[0.06] bg-white p-5">
        <div className="mb-3.5 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-slate-900">AI 模型接入</h2>
          {preset.consoleUrl && (
            <a
              href={preset.consoleUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[12px] font-medium text-[#1677FF] hover:underline"
            >
              获取 Key
              <ExternalLink size={12} />
            </a>
          )}
        </div>

        {/* 4 Provider Pills */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {PROVIDER_ORDER.map((id) => {
            const p = PROVIDER_PRESETS[id];
            const selected = id === activeId;
            const configured = settings.providers[id].apiKey.trim().length > 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectProvider(id)}
                className={`flex items-center justify-between rounded-2xl border px-3 py-2.5 text-left transition-all ${
                  selected
                    ? 'border-[#1677FF] bg-[#EFF6FF]/75 text-[#0958D9]'
                    : 'border-slate-200/80 bg-[#F6F7F9]/70 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="truncate text-[13px] font-semibold">{p.shortName}</span>
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    configured ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                  title={configured ? '已配置密钥' : '未配置密钥'}
                />
              </button>
            );
          })}
        </div>

        <div className="mt-4 space-y-3.5">
          {/* API Key */}
          <div>
            <label htmlFor="api-key-input" className="mb-1.5 block text-[12px] font-medium text-slate-500">
              {preset.name} API Key
            </label>
            <div className="relative">
              <input
                id="api-key-input"
                type={showKey ? 'text' : 'password'}
                value={currentCfg.apiKey}
                onChange={(e) => patchCurrentProvider({ apiKey: e.target.value })}
                placeholder={preset.keyPlaceholder}
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-xl border border-slate-200 bg-[#F6F7F9]/80 py-2.5 pl-3.5 pr-10 text-[14px] text-slate-900 placeholder:text-slate-400 focus:border-[#1677FF] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? '隐藏密钥' : '显示密钥'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
              >
                {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {/* Model */}
          <div>
            <label htmlFor="model-input" className="mb-1.5 block text-[12px] font-medium text-slate-500">
              模型 ID
            </label>
            <input
              id="model-input"
              type="text"
              value={currentCfg.model}
              onChange={(e) => patchCurrentProvider({ model: e.target.value })}
              placeholder={preset.defaultModel}
              spellCheck={false}
              className="w-full rounded-xl border border-slate-200 bg-[#F6F7F9]/80 px-3.5 py-2.5 text-[14px] text-slate-900 placeholder:text-slate-400 focus:border-[#1677FF] focus:bg-white focus:outline-none"
            />
            {preset.suggestedModels.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {preset.suggestedModels.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => patchCurrentProvider({ model: m })}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      currentCfg.model === m
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Progressive Disclosure: Base URL */}
          <div>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-slate-500 hover:text-slate-700"
            >
              接口地址 (Base URL)
              <ChevronDown
                size={14}
                className={`transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
              />
            </button>

            {showAdvanced && (
              <div className="mt-2 space-y-2">
                <input
                  type="text"
                  value={currentCfg.baseUrl}
                  onChange={(e) => patchCurrentProvider({ baseUrl: e.target.value })}
                  aria-label="Base URL"
                  spellCheck={false}
                  className="w-full rounded-xl border border-slate-200 bg-[#F6F7F9]/80 px-3.5 py-2 text-[13px] text-slate-800 focus:border-[#1677FF] focus:bg-white focus:outline-none"
                />
                {preset.altBaseUrl && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => patchCurrentProvider({ baseUrl: preset.defaultBaseUrl })}
                      className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-slate-600 hover:bg-slate-200"
                    >
                      默认端点
                    </button>
                    <button
                      type="button"
                      onClick={() => patchCurrentProvider({ baseUrl: preset.altBaseUrl! })}
                      className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-slate-600 hover:bg-slate-200"
                    >
                      备用端点
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Test Connection */}
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
            >
              {testing ? <Loader2 size={14} className="animate-spin" /> : <PlugZap size={14} />}
              测试连接
            </button>

            {testResult && (
              <span
                className={`inline-flex min-w-0 items-center gap-1 text-[12px] font-medium ${
                  testResult.ok ? 'text-emerald-600' : 'text-rose-500'
                }`}
              >
                {testResult.ok ? (
                  <CheckCircle2 size={14} className="shrink-0" />
                ) : (
                  <XCircle size={14} className="shrink-0" />
                )}
                <span className="truncate">{testResult.message}</span>
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Local Data Management & Backup */}
      <section className="rounded-[24px] border border-slate-900/[0.06] bg-white p-5">
        <div className="mb-3.5 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-slate-900">本地数据与备份</h2>
          <span className="tabular-nums inline-flex items-center gap-1 text-[12px] text-slate-400">
            <Database size={12} />
            {recordCount} 条记录
          </span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleExportJson}
            disabled={recordCount === 0}
            className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200/80 bg-[#F6F7F9]/70 px-3 py-3 text-[13px] font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-45"
          >
            <Download size={15} className="text-[#1677FF]" />
            导出 JSON
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={recordCount === 0}
            className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200/80 bg-[#F6F7F9]/70 px-3 py-3 text-[13px] font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-45"
          >
            <FileSpreadsheet size={15} className="text-emerald-600" />
            导出 CSV
          </button>

          <button
            type="button"
            onClick={() => handleOpenImport('merge')}
            className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200/80 bg-[#F6F7F9]/70 px-3 py-3 text-[13px] font-medium text-slate-800 transition-colors hover:bg-slate-100"
          >
            <Upload size={15} className="text-slate-600" />
            合并导入 JSON
          </button>

          <button
            type="button"
            onClick={() => handleOpenImport('replace')}
            className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200/80 bg-[#F6F7F9]/70 px-3 py-3 text-[13px] font-medium text-slate-800 transition-colors hover:bg-slate-100"
          >
            <Upload size={15} className="text-amber-600" />
            覆盖导入 JSON
          </button>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={onSeedDemo}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-medium text-slate-600 transition-colors hover:bg-slate-100"
          >
            <Sparkles size={14} className="text-[#1677FF]" />
            加载多月示例数据
          </button>

          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            disabled={recordCount === 0}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-medium text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-40"
          >
            <Trash2 size={14} />
            清空全部
          </button>
        </div>
      </section>

      {!isStandalone && (
        <div className="rounded-2xl border border-slate-900/[0.05] bg-white/80 px-4 py-3 text-[12px] leading-relaxed text-slate-500">
          提示：在手机浏览器点「添加到主屏幕」作为 PWA 使用，可避免 iPhone Safari 长期未打开自动清理本地 IndexedDB。
        </div>
      )}

      {/* Clear Confirmation Modal */}
      {confirmClear && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-5 backdrop-blur-[2px]"
          onClick={() => setConfirmClear(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="确认清空本地数据"
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up w-full max-w-[340px] rounded-[24px] bg-white p-5 shadow-2xl"
          >
            <h3 className="text-[16px] font-semibold text-slate-900">确认清空全部账单？</h3>
            <p className="mt-1.5 text-[13px] text-slate-500">
              将永久删除本机 IndexedDB 中的 {recordCount} 条记录，建议先导出 JSON 备份。
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="h-10 flex-1 rounded-xl bg-slate-100 text-[13px] font-medium text-slate-700 hover:bg-slate-200"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="h-10 flex-1 rounded-xl bg-rose-500 text-[13px] font-semibold text-white hover:bg-rose-600"
              >
                确认清空
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
