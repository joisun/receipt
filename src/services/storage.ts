import { DEFAULT_LLM_SETTINGS, GEMINI_API_ROOT, INITIAL_PROVIDERS } from '../constants';
import type { LlmSettings, ModelProvider, VoiceSettings } from '../types';

const SETTINGS_KEY_V2 = 'bills_llm_settings_v2';
const SETTINGS_KEY_V1 = 'bills_llm_settings_v1';

function normalizeFetchedModels(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.filter((m): m is string => typeof m === 'string' && m.trim().length > 0);
}

function normalizeProvider(raw: Partial<ModelProvider>, idx: number): ModelProvider {
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `provider_${Date.now()}_${idx}`,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : `模型 ${idx + 1}`,
    baseUrl: typeof raw.baseUrl === 'string' ? raw.baseUrl.trim() : '',
    apiKey: typeof raw.apiKey === 'string' ? raw.apiKey.trim() : '',
    model: typeof raw.model === 'string' ? raw.model.trim() : '',
    disableThinking: Boolean(raw.disableThinking),
    useJsonResponseFormat: Boolean(raw.useJsonResponseFormat),
    fetchedModels: normalizeFetchedModels(raw.fetchedModels),
  };
}

function migrateFromV1(): LlmSettings | null {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY_V1);
    if (!raw) return null;
    const v1 = JSON.parse(raw) as {
      activeProvider?: string;
      providers?: Record<string, { baseUrl?: string; apiKey?: string; model?: string }>;
    };
    const providers = INITIAL_PROVIDERS.map((preset) => {
      const saved = v1.providers?.[preset.id];
      if (!saved) return structuredClone(preset);
      return {
        ...preset,
        baseUrl: saved.baseUrl?.trim() || preset.baseUrl,
        apiKey: saved.apiKey?.trim() || preset.apiKey,
        model: saved.model?.trim() || preset.model,
      };
    });
    const customSaved = v1.providers?.custom;
    if (customSaved?.apiKey?.trim()) {
      providers.push({
        id: 'custom',
        name: '自定义',
        baseUrl: customSaved.baseUrl?.trim() || '',
        apiKey: customSaved.apiKey.trim(),
        model: customSaved.model?.trim() || '',
      });
    }
    const activeProviderId =
      v1.activeProvider && providers.some((p) => p.id === v1.activeProvider)
        ? v1.activeProvider
        : providers[0].id;
    return { activeProviderId, providers };
  } catch {
    return null;
  }
}

export function loadLlmSettings(): LlmSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY_V2);
    if (!raw) {
      const migrated = migrateFromV1();
      if (migrated) {
        saveLlmSettings(migrated);
        return migrated;
      }
      return structuredClone(DEFAULT_LLM_SETTINGS);
    }

    const parsed = JSON.parse(raw) as Partial<LlmSettings>;
    const rawList = Array.isArray(parsed.providers) ? parsed.providers : [];
    const providers =
      rawList.length > 0
        ? rawList.map((item, idx) => normalizeProvider(item, idx))
        : structuredClone(INITIAL_PROVIDERS);

    const activeProviderId =
      typeof parsed.activeProviderId === 'string' &&
      providers.some((p) => p.id === parsed.activeProviderId)
        ? parsed.activeProviderId
        : providers[0].id;

    return { activeProviderId, providers };
  } catch {
    return structuredClone(DEFAULT_LLM_SETTINGS);
  }
}

export function saveLlmSettings(settings: LlmSettings): void {
  localStorage.setItem(SETTINGS_KEY_V2, JSON.stringify(settings));
}

export function getActiveProvider(settings: LlmSettings): ModelProvider {
  return (
    settings.providers.find((p) => p.id === settings.activeProviderId) ??
    settings.providers[0]
  );
}

export function createCustomProvider(existingCount: number): ModelProvider {
  return {
    id: `custom_${Date.now().toString(36)}`,
    name: `自定义 ${existingCount + 1}`,
    baseUrl: '',
    apiKey: '',
    model: '',
    disableThinking: false,
    useJsonResponseFormat: false,
  };
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

const VOICE_SETTINGS_KEY = 'bills_voice_settings';

type LegacyVoiceSettings = Omit<VoiceSettings, 'model'> & { service: 'qwen' | 'gemini' };

export function loadVoiceSettings(settings: LlmSettings): VoiceSettings {
  let saved: (Partial<VoiceSettings> & { service?: 'qwen' | 'gemini' }) | null = null;
  try {
    const raw = localStorage.getItem(VOICE_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object') {
        saved = parsed as Partial<VoiceSettings> & { service?: 'qwen' | 'gemini' };
      }
    }
  } catch {
    saved = null;
  }

  if (saved && typeof saved.model === 'string') {
    return {
      mode: saved.mode === 'model' ? 'model' : 'browser',
      baseUrl: typeof saved.baseUrl === 'string' ? saved.baseUrl.trim() : '',
      apiKey: typeof saved.apiKey === 'string' ? saved.apiKey.trim() : '',
      model: saved.model.trim(),
      fetchedModels: normalizeFetchedModels(saved.fetchedModels),
    };
  }

  const legacy = saved as Partial<LegacyVoiceSettings> | null;
  const active = getActiveProvider(settings);
  const isGemini = (p: ModelProvider) => p.baseUrl.trim().startsWith(GEMINI_API_ROOT);
  if (legacy ? legacy.service === 'gemini' : isGemini(active)) {
    const gemini = isGemini(active) ? active : settings.providers.find(isGemini);
    if (gemini) {
      const { baseUrl, apiKey, model } = gemini;
      return { mode: legacy?.mode === 'browser' ? 'browser' : 'model', baseUrl, apiKey, model };
    }
  }
  const qwen = legacy?.service === 'qwen' ? legacy : null;
  return {
    mode: legacy?.mode === 'model' ? 'model' : 'browser',
    baseUrl: typeof qwen?.baseUrl === 'string' ? qwen.baseUrl.trim() : '',
    apiKey: typeof qwen?.apiKey === 'string' ? qwen.apiKey.trim() : '',
    model: qwen?.baseUrl ? 'qwen3-asr-flash' : '',
  };
}

export function saveVoiceSettings(settings: VoiceSettings) {
  localStorage.setItem(VOICE_SETTINGS_KEY, JSON.stringify(settings));
}
