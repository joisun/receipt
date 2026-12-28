import {
  Check,
  Database,
  Download,
  FilePlus2,
  FileSpreadsheet,
  PlugZap,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  clearAllRecords,
  exportRecordsAsCsv,
  exportRecordsAsJson,
  importRecordsFromJson,
} from '../db';
import {
  fetchProviderModels,
  fetchVoiceModels,
  testProviderConnection,
  type ConnectionTestResult,
} from '../services/llm';
import { createCustomProvider, getActiveProvider } from '../services/storage';
import type { LlmSettings, ModelProvider, VoiceSettings } from '../types';
import { getTodayDateStr } from '../utils/format';
import { Button } from './ui/button-clean';
import { Checkbox } from './ui/checkbox-clean';
import { Select } from './ui/select-clean';
import { TextField } from './ui/text-field-clean';

type ModelTarget = 'voice' | 'bill';

interface SettingsViewProps {
  settings: LlmSettings;
  voice: VoiceSettings;
  onChangeVoice: (next: VoiceSettings) => void;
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
  voice,
  onChangeVoice,
  recordCount,
  onUpdateSettings,
  onSeedDemo,
  onNotify,
}: SettingsViewProps) {
  const [fetching, setFetching] = useState<ModelTarget | null>(null);
  const [openList, setOpenList] = useState<ModelTarget | null>(null);
  const modelRequest = useRef<AbortController | null>(null);
  const [modelFilter, setModelFilter] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const currentProvider = getActiveProvider(settings);

  function selectProvider(id: string) {
    setTestResult(null);
    setOpenList(null);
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
    setOpenList(null);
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
    setOpenList(null);
    onUpdateSettings({
      activeProviderId: remaining[0].id,
      providers: remaining,
    });
    onNotify('success', `已移除模型配置「${currentProvider.name}」`);
  }

  // Discard a slow response if the user edits the configuration or leaves Settings.
  useEffect(() => {
    return () => modelRequest.current?.abort();
  }, [settings, voice]);

  function patchModel(target: ModelTarget, patch: Partial<Omit<VoiceSettings, 'mode'>>) {
    if (target === 'voice') onChangeVoice({ ...voice, ...patch });
    else patchCurrentProvider(patch);
    setOpenList(null);
  }

  async function handleFetchModels(target: ModelTarget) {
    const request = new AbortController();
    modelRequest.current = request;
    setFetching(target);
    setOpenList(null);
    try {
      const models = target === 'voice'
        ? await fetchVoiceModels(voice, request.signal)
        : await fetchProviderModels(currentProvider.baseUrl, currentProvider.apiKey, request.signal);
      if (!models.length) {
        onNotify(
          'error',
          target === 'voice'
            ? '未找到匹配的语音模型，可手动填写 Model ID'
            : '接口未返回可用模型，可手动填写 Model ID',
        );
        return;
      }
      const current = target === 'voice' ? voice : currentProvider;
      patchModel(target, { fetchedModels: models, model: current.model.trim() || models[0] });
      setOpenList(target);
      setModelFilter('');
    } catch (err) {
      if (!request.signal.aborted) onNotify('error', err instanceof Error ? err.message : '拉取模型列表失败');
    } finally {
      modelRequest.current = null;
      setFetching(null);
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

  function renderModelFields(target: ModelTarget) {
    const config = target === 'voice' ? voice : currentProvider;
    const prefix = target === 'voice' ? 'voice-' : '';
    const id = prefix + 'model-input';
    const { model: value, fetchedModels: models = [] } = config;
    const expanded = openList === target;
    const filtered = models.filter((m) => m.toLowerCase().includes(modelFilter.trim().toLowerCase()));

    return (
      <>
        <TextField
          id={prefix + 'base-url-input'} label="Base URL" size="lg"
          value={config.baseUrl} autoCapitalize="none" spellCheck={false}
          onChange={(e) => patchModel(target, { baseUrl: e.target.value, fetchedModels: [] })}
        />
        <TextField
          id={prefix + 'api-key-input'} label="API Key" size="lg" type="password"
          value={config.apiKey} autoComplete="off" autoCapitalize="none" spellCheck={false}
          onChange={(e) => patchModel(target, { apiKey: e.target.value, fetchedModels: [] })}
        />
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor={id} className="text-[13px] font-medium">Model ID</label>
            {models.length > 0 && (
              <Button size="sm" variant="ghost" aria-expanded={expanded}
                onClick={() => { setOpenList(expanded ? null : target); setModelFilter(''); }}>
                {expanded ? '收起列表' : `已拉取 ${models.length} 个`}
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <TextField
              id={id} aria-label="Model ID" size="lg" className="min-w-0 flex-1"
              inputClassName="text-[13px]!" value={value} autoCapitalize="none" spellCheck={false}
              onChange={(e) => patchModel(target, { model: e.target.value })}
            />
            <Button
              size="lg" variant="secondary" icon={<RefreshCw />}
              className="px-2! [--h:36px]! pointer-coarse:[--h:40px]!"
              loading={fetching === target} disabled={fetching !== null}
              onClick={() => handleFetchModels(target)}
            >
              拉取模型
            </Button>
          </div>
          {expanded && models.length > 0 && (
            <div className="mt-2 space-y-1">
              {models.length > 6 && (
                <TextField value={modelFilter} placeholder="筛选模型" aria-label="筛选模型"
                  onChange={(e) => setModelFilter(e.target.value)} />
              )}
              <ul className="max-h-[176px] overflow-y-auto rounded-xl border border-zinc-200 p-1">
                {filtered.length === 0 && <li className="p-2 text-xs text-zinc-500">无匹配模型</li>}
                {filtered.map((model) => (
                  <li key={model}>
                    <Button
                      variant="ghost" size="lg" className="w-full justify-between!"
                      aria-pressed={value === model}
                      iconRight={value === model ? <Check /> : undefined}
                      onClick={() => patchModel(target, { model })}
                    >
                      {model}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </>
    );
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

  return (
    <div className="space-y-4 pb-8">
      <section aria-label="语音输入" className="space-y-3.5 rounded-2xl border border-zinc-200/80 bg-white p-5">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="voice-mode" className="text-[15px] font-semibold text-zinc-900">语音输入</label>
          <Select
            id="voice-mode"
            aria-label="语音输入"
            size="lg"
            className="w-36"
            value={voice.mode}
            options={[
              { value: 'browser', label: '浏览器识别' },
              { value: 'model', label: '语音模型' },
            ]}
            onChange={(mode) => onChangeVoice({ ...voice, mode: mode as VoiceSettings['mode'] })}
          />
        </div>
        {voice.mode === 'model' && renderModelFields('voice')}
      </section>

      <section aria-label="记账模型" className="rounded-2xl border border-zinc-200/80 bg-white p-5">
        <h2 className="mb-3.5 text-[15px] font-semibold text-zinc-900">记账模型</h2>

        <div className="flex flex-wrap items-center gap-2">
          {settings.providers.map((provider) => (
            <Button
              key={provider.id}
              variant={provider.id === currentProvider.id ? 'primary' : 'secondary'}
              aria-pressed={provider.id === currentProvider.id}
              onClick={() => selectProvider(provider.id)}
            >
              <span className="max-w-[110px] truncate">{provider.name}</span>
            </Button>
          ))}
          <Button variant="ghost" icon={<Plus />} onClick={handleAddProvider}>新增</Button>
        </div>

        <div key={currentProvider.id} className="mt-4 space-y-3.5">
          <div className="flex items-end gap-2">
            <TextField
              id="provider-name-input" label="名称" size="lg" className="min-w-0 flex-1"
              value={currentProvider.name}
              onChange={(e) => patchCurrentProvider({ name: e.target.value })}
            />
            {settings.providers.length > 1 && (
              <Button
                size="lg" variant="ghost" icon={<Trash2 />}
                className="[--h:36px]! pointer-coarse:[--h:40px]!"
                onClick={handleDeleteProvider}
              >
                移除
              </Button>
            )}
          </div>
          {renderModelFields('bill')}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Checkbox
              label="关闭思考模式"
              checked={Boolean(currentProvider.disableThinking)}
              onChange={(e) => patchCurrentProvider({ disableThinking: e.target.checked })}
            />
            <Button icon={<PlugZap />} loading={testing} onClick={handleTestConnection}>测试连接</Button>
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
          <Button
            variant="secondary"
            size="lg"
            icon={<Download />}
            disabled={recordCount === 0}
            className="w-full [--h:36px]! pointer-coarse:[--h:40px]!"
            onClick={handleExportJson}
          >
            导出 JSON
          </Button>

          <Button
            variant="secondary"
            size="lg"
            icon={<FileSpreadsheet />}
            disabled={recordCount === 0}
            className="w-full [--h:36px]! pointer-coarse:[--h:40px]!"
            onClick={handleExportCsv}
          >
            导出 CSV
          </Button>

          <Button
            variant="secondary"
            size="lg"
            icon={<Upload />}
            className="w-full [--h:36px]! pointer-coarse:[--h:40px]!"
            onClick={() => handleOpenImport('merge')}
          >
            合并导入 JSON
          </Button>

          <Button
            variant="secondary"
            size="lg"
            icon={<Upload />}
            className="w-full [--h:36px]! pointer-coarse:[--h:40px]!"
            onClick={() => handleOpenImport('replace')}
          >
            覆盖导入 JSON
          </Button>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-100 pt-3">
          <Button variant="ghost" size="lg" icon={<FilePlus2 />} onClick={onSeedDemo}>
            加载多月示例
          </Button>

          <Button
            variant="destructive"
            size="lg"
            icon={<Trash2 />}
            disabled={recordCount === 0}
            onClick={() => setConfirmClear(true)}
          >
            清空全部
          </Button>
        </div>
      </section>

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
              <Button
                variant="secondary"
                size="lg"
                className="flex-1 [--h:38px]! pointer-coarse:[--h:42px]!"
                onClick={() => setConfirmClear(false)}
              >
                取消
              </Button>
              <Button
                variant="destructive"
                size="lg"
                className="flex-1 [--h:38px]! pointer-coarse:[--h:42px]!"
                onClick={handleClearAll}
              >
                确认清空
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
