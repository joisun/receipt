import { DEFAULT_LLM_SETTINGS, INITIAL_PROVIDERS } from '../constants';
import type { LlmSettings, ModelProvider } from '../types';

const SETTINGS_KEY_V2 = 'bills_llm_settings_v2';
const SETTINGS_KEY_V1 = 'bills_llm_settings_v1';

function normalizeProvider(raw: Partial<ModelProvider>, idx: number): ModelProvider {
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `provider_${Date.now()}_${idx}`,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : `模型 ${idx + 1}`,
    baseUrl: typeof raw.baseUrl === 'string' ? raw.baseUrl.trim() : '',
    apiKey: typeof raw.apiKey === 'string' ? raw.apiKey.trim() : '',
    model: typeof raw.model === 'string' ? raw.model.trim() : '',
    disableThinking: Boolean(raw.disableThinking),
    useJsonResponseFormat: Boolean(raw.useJsonResponseFormat),
    consoleUrl: typeof raw.consoleUrl === 'string' ? raw.consoleUrl : undefined,
    fetchedModels: Array.isArray(raw.fetchedModels)
      ? raw.fetchedModels.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
      : undefined,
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
