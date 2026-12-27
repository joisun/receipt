interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: {
        transcript: string;
      };
    };
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function isIosSafariDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iP(hone|ad|od)/i.test(navigator.userAgent);
}

export interface SpeechSessionCallbacks {
  onTranscript: (text: string, isFinal: boolean) => void;
  onError: (message: string) => void;
  onEnd: (hadError: boolean) => void;
}

export function createSpeechSession(callbacks: SpeechSessionCallbacks): {
  start: () => void;
  stop: () => void;
} | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) return null;

  const recognition = new Ctor();
  const isIos = isIosSafariDevice();
  recognition.lang = 'zh-CN';
  // iOS Safari handles continuous=true better so it doesn't cut off before delivering results
  recognition.continuous = isIos;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let hadError = false;

  recognition.onresult = (event) => {
    // Rebuild from index 0 to avoid Safari's inconsistent resultIndex / cumulative result quirks
    let combined = '';
    let allFinal = event.results.length > 0;
    for (let i = 0; i < event.results.length; i += 1) {
      const piece = event.results[i][0]?.transcript ?? '';
      combined += piece;
      if (!event.results[i].isFinal) {
        allFinal = false;
      }
    }
    const text = combined.trim();
    if (text) {
      // On iOS Safari, wait for explicit stop/end instead of prematurely cutting on first chunk
      callbacks.onTranscript(text, !isIos && allFinal);
    }
  };

  recognition.onerror = (event) => {
    const errorMap: Record<string, string> = {
      'not-allowed': '未获得麦克风权限，请在浏览器设置中允许麦克风访问',
      'service-not-allowed': 'Safari 未开启系统听写：请在 iPhone「设置 → 通用 → 键盘」开启「启用听写」，或切换 Gemini 使用录音直传',
      'no-speech': '未检测到语音，请靠近麦克风重试',
      'audio-capture': '未检测到可用麦克风设备',
      network: '语音识别网络异常，可切换 Gemini 录音直传或用键盘听写',
      aborted: '',
    };
    const msg = errorMap[event.error] ?? `语音识别失败（${event.error}）`;
    if (msg) {
      hadError = true;
      callbacks.onError(msg);
    }
  };

  recognition.onend = () => {
    callbacks.onEnd(hadError);
  };

  return {
    start: () => {
      hadError = false;
      recognition.start();
    },
    stop: () => {
      recognition.stop();
    },
  };
}
