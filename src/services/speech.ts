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

export interface SpeechSessionCallbacks {
  onTranscript: (text: string, isFinal: boolean) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}

export function createSpeechSession(callbacks: SpeechSessionCallbacks): {
  start: () => void;
  stop: () => void;
} | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) return null;

  const recognition = new Ctor();
  recognition.lang = 'zh-CN';
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let finalTranscript = '';

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const piece = event.results[i][0]?.transcript ?? '';
      if (event.results[i].isFinal) {
        finalTranscript += piece;
      } else {
        interim += piece;
      }
    }
    const combined = (finalTranscript + interim).trim();
    callbacks.onTranscript(combined, interim === '' && finalTranscript.length > 0);
  };

  recognition.onerror = (event) => {
    const errorMap: Record<string, string> = {
      'not-allowed': '未获得麦克风权限，请在浏览器设置中允许访问麦克风',
      'no-speech': '未听到语音，请靠近麦克风重试',
      'audio-capture': '未检测到可用麦克风设备',
      network: '语音识别网络异常，可直接使用手机键盘听写输入',
      aborted: '',
    };
    const msg = errorMap[event.error] ?? `语音识别失败（${event.error}）`;
    if (msg) callbacks.onError(msg);
  };

  recognition.onend = () => {
    callbacks.onEnd();
  };

  return {
    start: () => {
      finalTranscript = '';
      recognition.start();
    },
    stop: () => {
      recognition.stop();
    },
  };
}
