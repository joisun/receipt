import { GEMINI_API_ROOT } from '../constants';
import type { VoiceSettings } from '../types';

export type StreamingRoute = {
  protocol: 'realtime' | 'inference';
  host: string;
  model: string;
};

export type VoiceRoute = StreamingRoute | {
  protocol: 'browser' | 'gemini' | 'dashscope' | 'chat' | 'transcriptions' | 'unsupported';
};

export function isStreamingRoute(route: VoiceRoute): route is StreamingRoute {
  return route.protocol === 'realtime' || route.protocol === 'inference';
}

// Match Bailian workspace endpoints supported by the /proxy/asr/ WebSocket relay.
const workspace = /^https:\/\/(ws-[a-z0-9]+\.(?:cn-beijing|ap-southeast-1)\.maas\.aliyuncs\.com)\/compatible-mode\/v1\/?$/;
const streamingEndpoint = /^wss:\/\/(ws-[a-z0-9]+\.(?:cn-beijing|ap-southeast-1)\.maas\.aliyuncs\.com)\/api-ws\/v1\/(realtime|inference)\/?$/;
const localHttp = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)/;
const geminiNonDictation = /(?:^|-)(?:tts|image|embedding|aqa|live|native-audio|computer-use|robotics)(?:-|$)/i;
const nonTranscriptionToken = /(?:^|-)(?:realtime|streaming|filetrans|message|tts|embedding|dall-e|image|moderation)(?:-|$)/i;

export function isAllowedVoiceHttpBase(base: string): boolean {
  return base.startsWith('https://') || base.startsWith('/proxy/') || localHttp.test(base);
}

export function voiceCatalogBase(base: string): string {
  const endpoint = base.match(streamingEndpoint);
  return endpoint ? `https://${endpoint[1]}/compatible-mode/v1` : base;
}

export function resolveVoiceRoute(voice: VoiceSettings): VoiceRoute {
  if (voice.mode === 'browser') return { protocol: 'browser' };
  const base = voice.baseUrl.trim();
  const model = voice.model.trim();
  const unsupported = { protocol: 'unsupported' } as const;

  if (!base || !model) return unsupported;

  const endpoint = base.match(streamingEndpoint);
  if (endpoint && /^[\w.-]+$/.test(model)) {
    return {
      protocol: endpoint[2] === 'realtime' ? 'realtime' : 'inference',
      host: endpoint[1],
      model,
    };
  }

  if (!isAllowedVoiceHttpBase(base)) return unsupported;

  if (base.startsWith(GEMINI_API_ROOT)) {
    return model.startsWith('gemini-') && !geminiNonDictation.test(model)
      ? { protocol: 'gemini' }
      : unsupported;
  }

  const host = base.match(workspace)?.[1];
  const family = model.replace(/-\d{4}-\d{2}-\d{2}$/, '');
  if (host && /^[\w.-]+$/.test(model) && !family.includes('-8k')) {
    if (/^qwen[\w.-]*-asr[\w.-]*-realtime$/.test(family)) {
      return { protocol: 'realtime', host, model };
    }
    if (
      /^qwen-audio[\w.-]*-asr[\w.-]*-(?:streaming|message)$/.test(family) ||
      /^(?:fun-asr|paraformer|sensevoice)[\w.-]*-realtime[\w.-]*$/.test(family)
    ) {
      return { protocol: 'inference', host, model };
    }
  }

  if (nonTranscriptionToken.test(family)) return unsupported;

  if (!/^https:\/\/[^/]+\.aliyuncs\.com\//.test(base)) {
    return { protocol: 'transcriptions' };
  }

  // Bailian / DashScope sync HTTP ASR families (-flash); bare fun-asr is async file_url only.
  if (/^(?:qwen-audio[\w.-]*-asr|fun-asr)[\w.-]*-flash(?:-[\w.-]+)?$/.test(family)) {
    return { protocol: 'dashscope' };
  }
  if (/^qwen[\d.]*-asr[\w.-]*-flash(?:-[\w.-]+)?$/.test(family)) {
    return { protocol: 'chat' };
  }
  return unsupported;
}
