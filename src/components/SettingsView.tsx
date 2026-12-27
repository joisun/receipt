import {
  Check,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FilePlus2,
  FileSpreadsheet,
  Loader2,
  PlugZap,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  clearAllRecords,
  exportRecordsAsCsv,
  exportRecordsAsJson,
  importRecordsFromJson,
} from '../db';
import {
  fetchProviderModels,
  testProviderConnection,
  type ConnectionTestResult,
} from '../services/llm';
import { createCustomProvider, getActiveProvider } from '../services/storage';
import type { LlmSettings, ModelProvider } from '../types';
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
  const [fetchingModels, setFetchingModels] = useState(false);
  const [showModelList, setShowModelList] = useState(false);
  const [modelFilter, setModelFilter] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const currentProvider = getActiveProvider(settings);

  function selectProvider(id: string) {
    setTestResult(null);
    setShowModelList(false);
    setModelFilter('');
    onUpdateSettings({
      ...settings,
      activeProviderId: id,
    });
  }

  function patchCurrentProvider(patch: Partial<ModelProvider>) {
    setTestResult(null);
    onUpdateSettings({
      ...settings,
      providers: settings.providers.map((p) =>
        p.id === currentProvider.id ? { ...p, ...patch } : p,
      ),
    });
  }

  function handleAddProvider() {
    const nextProvider = createCustomProvider(settings.providers.length);
    setTestResult(null);
    setShowModelList(false);
    setModelFilter('');
    onUpdateSettings({
      activeProviderId: nextProvider.id,
      providers: [...settings.providers, nextProvider],
    });
  }

  function handleDeleteProvider() {
    if (settings.providers.length <= 1) return;
    const remaining = settings.providers.filter((p) => p.id !== currentProvider.id);
    setTestResult(null);
    setShowModelList(false);
    onUpdateSettings({
      activeProviderId: remaining[0].id,
      providers: remaining,
    });
    onNotify('success', `已移除模型配置「${currentProvider.name}」`);
  }

  async function handleFetchModels() {
    setFetchingModels(true);
    try {
      const models = await fetchProviderModels(currentProvider.baseUrl, currentProvider.apiKey);
      patchCurrentProvider({
        fetchedModels: models,
        model: currentProvider.model.trim() || models[0],
      });
      setShowModelList(true);
      setModelFilter('');
      onNotify('success', `已拉取 ${models.length} 个可用模型`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : '拉取模型列表失败');
    } finally {
      setFetchingModels(false);
    }
  }

  async function handleTestConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testProviderConnection(currentProvider);
      setTestResult(result);
    } finally {
      setTesting(false);
    }
  }

  const fetchedModels = currentProvider.fetchedModels ?? [];
  const filteredModels = useMemo(() => {
    const q = modelFilter.trim().toLowerCase();
    if (!q) return fetchedModels;
    return fetchedModels.filter((m) => m.toLowerCase().includes(q));
  }, [fetchedModels, modelFilter]);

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
      {/* Custom Model Provider Card */}
      <section className="rounded-2xl border border-zinc-200/80 bg-white p-5">
        <div className="mb-3.5 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-zinc-900">模型接口配置</h2>
          {currentProvider.consoleUrl && (
            <a
              href={currentProvider.consoleUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[12px] font-medium text-zinc-500 hover:text-zinc-900"
            >
              控制台
              <ExternalLink size={12} />
            </a>
          )}
        </div>

        {/* Dynamic Provider Pills + Add Custom */}
        <div className="flex flex-wrap items-center gap-2">
          {settings.providers.map((p) => {
            const selected = p.id === currentProvider.id;
            const ready = Boolean(p.baseUrl.trim() && p.apiKey.trim() && p.model.trim());
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => selectProvider(p.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors ${
                  selected
                    ? 'border-zinc-900 bg-zinc-900 text-white'
                    : 'border-zinc-200 bg-[#FAFAFA] text-zinc-700 hover:border-zinc-300 hover:text-zinc-900'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    ready
                      ? selected
                        ? 'bg-emerald-400'
                        : 'bg-emerald-600'
                      : selected
                        ? 'bg-zinc-500'
                        : 'bg-zinc-300'
                  }`}
                />
                <span className="max-w-[110px] truncate">{p.name}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={handleAddProvider}
            className="inline-flex items-center gap-1 rounded-full border border-dashed border-zinc-300 px-3 py-1.5 text-[12px] font-medium text-zinc-500 transition-colors hover:border-zinc-500 hover:text-zinc-900"
          >
            <Plus size={13} />
            新增
          </button>
        </div>

        <div className="mt-4 space-y-3.5">
          {/* Provider Name + Delete */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="provider-name-input" className="text-[12px] font-medium text-zinc-500">
                名称
              </label>
              {settings.providers.length > 1 && (
                <button
                  type="button"
                  onClick={handleDeleteProvider}
                  className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-red-600"
                >
                  <Trash2 size={12} />
                  移除
                </button>
              )}
            </div>
            <input
              id="provider-name-input"
              type="text"
              value={currentProvider.name}
              onChange={(e) => patchCurrentProvider({ name: e.target.value })}
              placeholder="例如：DeepSeek / OpenRouter"
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFAFA] px-3.5 py-2 text-[14px] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Base URL (always visible) */}
          <div>
            <label htmlFor="base-url-input" className="mb-1.5 block text-[12px] font-medium text-zinc-500">
              Base URL
            </label>
            <input
              id="base-url-input"
              type="text"
              value={currentProvider.baseUrl}
              onChange={(e) => patchCurrentProvider({ baseUrl: e.target.value })}
              placeholder="https://api.openai.com/v1"
              spellCheck={false}
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFAFA] px-3.5 py-2 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:bg-white focus:outline-none"
            />
          </div>

          {/* API Key */}
          <div>
            <label htmlFor="api-key-input" className="mb-1.5 block text-[12px] font-medium text-zinc-500">
              API Key
            </label>
            <div className="relative">
              <input
                id="api-key-input"
                type={showKey ? 'text' : 'password'}
                value={currentProvider.apiKey}
                onChange={(e) => patchCurrentProvider({ apiKey: e.target.value })}
                placeholder="sk-... / ak-... / AIza..."
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFAFA] py-2 pl-3.5 pr-10 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? '隐藏密钥' : '显示密钥'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700"
              >
                {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          {/* Model ID + Fetch Model List */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="model-input" className="text-[12px] font-medium text-zinc-500">
                Model ID
              </label>
              {fetchedModels.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowModelList((v) => !v)}
                  className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900"
                >
                  {showModelList ? '收起列表' : `已拉取 ${fetchedModels.length} 个`}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                id="model-input"
                type="text"
                value={currentProvider.model}
                onChange={(e) => patchCurrentProvider({ model: e.target.value })}
                placeholder="输入或右侧拉取模型 ID"
                spellCheck={false}
                className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-[#FAFAFA] px-3.5 py-2 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={handleFetchModels}
                disabled={fetchingModels}
                className="inline-flex h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-[12px] font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-900 disabled:opacity-50"
              >
                <RefreshCw size={13} className={fetchingModels ? 'animate-spin' : ''} />
                拉取模型
              </button>
            </div>

            {showModelList && fetchedModels.length > 0 && (
              <div className="mt-2 overflow-hidden rounded-xl border border-zinc-200 bg-[#FAFAFA]">
                {fetchedModels.length > 6 && (
                  <div className="flex items-center gap-2 border-b border-zinc-200/80 bg-white px-3 py-1.5">
                    <Search size={13} className="shrink-0 text-zinc-400" />
                    <input
                      type="text"
                      value={modelFilter}
                      onChange={(e) => setModelFilter(e.target.value)}
                      placeholder="筛选模型…"
                      aria-label="筛选模型"
                      className="w-full bg-transparent text-[12px] text-zinc-800 placeholder:text-zinc-400 focus:outline-none"
                    />
                  </div>
                )}
                <ul className="max-h-[176px] divide-y divide-zinc-100 overflow-y-auto bg-white">
                  {filteredModels.length === 0 ? (
                    <li className="px-3 py-2.5 text-[12px] text-zinc-400">无匹配模型</li>
                  ) : (
                    filteredModels.map((m) => {
                      const active = currentProvider.model === m;
                      return (
                        <li key={m}>
                          <button
                            type="button"
                            onClick={() => {
                              patchCurrentProvider({ model: m });
                              setShowModelList(false);
                            }}
                            className={`flex w-full items-center justify-between px-3 py-2 text-left text-[12px] transition-colors hover:bg-zinc-50 ${
                              active ? 'bg-zinc-50 font-semibold text-zinc-900' : 'text-zinc-700'
                            }`}
                          >
                            <span className="truncate">{m}</span>
                            {active && <Check size={13} className="shrink-0 text-zinc-900" />}
                          </button>
                        </li>
                      );
                    })
                  )}
                </ul>
              </div>
            )}
          </div>

          {/* Thinking toggle + Test Connection */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] text-zinc-600">
              <input
                type="checkbox"
                checked={Boolean(currentProvider.disableThinking)}
                onChange={(e) => patchCurrentProvider({ disableThinking: e.target.checked })}
                className="h-3.5 w-3.5 rounded border-zinc-300 accent-zinc-900"
              />
              关闭思考模式（提速）
            </label>

            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-[12px] font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60"
            >
              {testing ? <Loader2 size={13} className="animate-spin" /> : <PlugZap size={13} />}
              测试连接
            </button>
          </div>

          {testResult && (
            <div
              className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-medium ${
                testResult.ok
                  ? 'bg-emerald-50 text-[#15803D]'
                  : 'bg-red-50 text-red-600'
              }`}
            >
              {testResult.ok ? (
                <Check size={14} className="shrink-0" />
              ) : (
                <XCircle size={14} className="shrink-0" />
              )}
              <span className="break-all">{testResult.message}</span>
            </div>
          )}
        </div>
      </section>

      {/* Local Data Management & Backup */}
      <section className="rounded-2xl border border-zinc-200/80 bg-white p-5">
        <div className="mb-3.5 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-zinc-900">本地数据与备份</h2>
          <span className="tabular-nums inline-flex items-center gap-1 text-[12px] text-zinc-400">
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
            className="flex items-center justify-center gap-2 rounded-xl border border-zinc-200/90 bg-[#FAFAFA] px-3 py-2.5 text-[13px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 disabled:opacity-45"
          >
            <Download size={14} className="text-zinc-600" />
            导出 JSON
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={recordCount === 0}
            className="flex items-center justify-center gap-2 rounded-xl border border-zinc-200/90 bg-[#FAFAFA] px-3 py-2.5 text-[13px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 disabled:opacity-45"
          >
            <FileSpreadsheet size={14} className="text-zinc-600" />
            导出 CSV
          </button>

          <button
            type="button"
            onClick={() => handleOpenImport('merge')}
            className="flex items-center justify-center gap-2 rounded-xl border border-zinc-200/90 bg-[#FAFAFA] px-3 py-2.5 text-[13px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100"
          >
            <Upload size={14} className="text-zinc-600" />
            合并导入 JSON
          </button>

          <button
            type="button"
            onClick={() => handleOpenImport('replace')}
            className="flex items-center justify-center gap-2 rounded-xl border border-zinc-200/90 bg-[#FAFAFA] px-3 py-2.5 text-[13px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100"
          >
            <Upload size={14} className="text-zinc-600" />
            覆盖导入 JSON
          </button>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-100 pt-3">
          <button
            type="button"
            onClick={onSeedDemo}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
          >
            <FilePlus2 size={14} />
            加载多月示例
          </button>

          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            disabled={recordCount === 0}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-40"
          >
            <Trash2 size={14} />
            清空全部
          </button>
        </div>
      </section>

      {!isStandalone && (
        <p className="px-1 text-[12px] leading-relaxed text-zinc-400">
          添加到手机主屏幕作为 PWA 使用，可避免 iPhone Safari 长期未打开自动清理本地 IndexedDB。
        </p>
      )}

      {/* Clear Confirmation Modal */}
      {confirmClear && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-5 backdrop-blur-[1px]"
          onClick={() => setConfirmClear(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="确认清空本地数据"
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up w-full max-w-[340px] rounded-2xl bg-white p-5 shadow-xl"
          >
            <h3 className="text-[16px] font-semibold text-zinc-900">确认清空全部账单？</h3>
            <p className="mt-1.5 text-[13px] text-zinc-500">
              将永久删除本机 IndexedDB 中的 {recordCount} 条记录，建议先导出 JSON 备份。
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="h-10 flex-1 rounded-xl bg-zinc-100 text-[13px] font-medium text-zinc-700 hover:bg-zinc-200"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="h-10 flex-1 rounded-xl bg-red-600 text-[13px] font-semibold text-white hover:bg-red-700"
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
