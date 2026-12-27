import { DEFAULT_LLM_SETTINGS, PROVIDER_ORDER } from '../constants';
import type { LlmSettings, ProviderId } from '../types';

const SETTINGS_KEY = 'bills_llm_settings_v1';

export function loadLlmSettings(): LlmSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return structuredClone(DEFAULT_LLM_SETTINGS);
    const parsed = JSON.parse(raw) as Partial<LlmSettings>;
    const merged: LlmSettings = structuredClone(DEFAULT_LLM_SETTINGS);

    if (parsed.activeProvider && PROVIDER_ORDER.includes(parsed.activeProvider)) {
      merged.activeProvider = parsed.activeProvider;
    }

    if (parsed.providers && typeof parsed.providers === 'object') {
      for (const id of PROVIDER_ORDER) {
        const saved = parsed.providers[id];
        if (!saved) continue;
        merged.providers[id] = {
          baseUrl: typeof saved.baseUrl === 'string' && saved.baseUrl.trim()
            ? saved.baseUrl.trim()
            : merged.providers[id].baseUrl,
          apiKey: typeof saved.apiKey === 'string' ? saved.apiKey.trim() : '',
          model: typeof saved.model === 'string' && saved.model.trim()
            ? saved.model.trim()
            : merged.providers[id].model,
        };
      }
    }

    return merged;
  } catch {
    return structuredClone(DEFAULT_LLM_SETTINGS);
  }
}

export function saveLlmSettings(settings: LlmSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function getActiveProviderConfig(settings: LlmSettings): {
  providerId: ProviderId;
  baseUrl: string;
  apiKey: string;
  model: string;
} {
  const providerId = settings.activeProvider;
  const cfg = settings.providers[providerId];
  return {
    providerId,
    baseUrl: cfg.baseUrl.trim(),
    apiKey: cfg.apiKey.trim(),
    model: cfg.model.trim(),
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
