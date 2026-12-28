import type { StreamingRoute } from '../utils/voice';

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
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

export interface SpeechSessionCallbacks {
  onTranscript: (text: string) => void;
  onError: (message: string) => void;
  onEnd: (hadError: boolean) => void;
}

export interface SpeechSession {
  start: () => void | Promise<void>;
  stop: () => void;
  cancel: () => void;
}

export function createSpeechSession(callbacks: SpeechSessionCallbacks): SpeechSession | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) return null;

  const recognition = new Ctor();
  recognition.lang = 'zh-CN';
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let hadError = false;

  recognition.onresult = (event) => {
    // Rebuild from index 0 to avoid Safari's inconsistent resultIndex / cumulative result quirks
    let combined = '';
    for (let i = 0; i < event.results.length; i += 1) {
      const piece = event.results[i][0]?.transcript ?? '';
      combined += piece;
    }
    const text = combined.trim();
    callbacks.onTranscript(text);
  };

  recognition.onerror = (event) => {
    const errorMap: Record<string, string> = {
      'not-allowed': '未获得麦克风权限，请在浏览器设置中允许麦克风访问',
      'service-not-allowed': 'Safari 未开启系统听写：请在 iPhone「设置 → 通用 → 键盘」开启「启用听写」，或在轻记设置中选择语音模型',
      'no-speech': '未检测到语音，请靠近麦克风重试',
      'audio-capture': '未检测到可用麦克风设备',
      network: '语音识别网络异常，可改用语音模型或键盘听写',
      aborted: '',
    };
    const msg = errorMap[event.error] ?? `语音识别失败（${event.error}）`;
    hadError = true;
    if (msg) {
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
    stop: () => recognition.stop(),
    cancel: () => recognition.abort(),
  };
}

const REALTIME_TIMEOUT_MS = 10000;

export function createRealtimeSession(
  route: StreamingRoute,
  apiKey: string,
  callbacks: SpeechSessionCallbacks,
): SpeechSession {
  const key = apiKey.trim();
  if (!/^[\w.-]+$/.test(key)) throw new Error('请检查语音 API Key');
  if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) {
    throw new Error('当前浏览器无法实时录音，请切换识别方式');
  }

  let stream: MediaStream | undefined;
  let context: AudioContext | undefined;
  let processor: AudioWorkletNode | undefined;
  let socket: WebSocket | undefined;
  let timeout = 0;
  let closed = false;
  let ready = false;
  let eventId = 0;
  const inference = route.protocol === 'inference';
  const taskId = inference ? crypto.randomUUID() : '';
  const pending: (string | ArrayBuffer)[] = [];
  const segments = new Map<string, { text: string; final: boolean }>();

  function releaseMicrophone() {
    stream?.getTracks().forEach((track) => track.stop());
    processor?.disconnect();
    processor?.port.close();
    void context?.close();
    context = undefined;
  }

  function cancel() {
    closed = true;
    window.clearTimeout(timeout);
    releaseMicrophone();
    socket?.close();
  }

  function fail(message: string) {
    if (closed) return;
    cancel();
    callbacks.onError(message);
  }

  function armTimeout() {
    window.clearTimeout(timeout);
    timeout = window.setTimeout(() => fail('实时转写超时，请检查网络'), REALTIME_TIMEOUT_MS);
  }

  function realtimeEvent(type: string, fields = {}) {
    return JSON.stringify({ event_id: 'event_' + ++eventId, type, ...fields });
  }

  function taskEvent(action: 'run-task' | 'finish-task') {
    const parameters = {
      format: 'pcm',
      sample_rate: 16000,
      ...(route.model.includes('-message') && { intermediate_result_enabled: true }),
    };
    return JSON.stringify({
      header: { action, task_id: taskId, streaming: 'duplex' },
      payload: action === 'finish-task' ? { input: {} } : {
        task_group: 'audio', task: 'asr', function: 'recognition', model: route.model,
        parameters, input: {},
      },
    });
  }

  function sendAudio({ data }: MessageEvent<ArrayBuffer | null>) {
    if (closed) return;
    let message: string | ArrayBuffer;
    if (data === null) {
      releaseMicrophone();
      message = inference ? taskEvent('finish-task') : realtimeEvent('session.finish');
    } else {
      message = inference ? data : realtimeEvent('input_audio_buffer.append', {
        audio: btoa(String.fromCharCode(...new Uint8Array(data))),
      });
    }
    // Preserve the first words and even a quick release during the handshake.
    if (!ready) pending.push(message);
    else socket?.send(message);
  }

  function updateSegment(id: string, text: string, final: boolean) {
    segments.set(id, { text, final });
    callbacks.onTranscript([...segments.values()].map((item) => item.text).join('').trim());
  }

  function handleMessage(event: MessageEvent) {
    if (closed || typeof event.data !== 'string') return;
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(event.data) as Record<string, unknown>;
    } catch {
      return;
    }

    const header = data.header as { event?: string } | undefined;
    const eventName = inference ? header?.event : (data.type as string | undefined);
    switch (eventName) {
      case 'session.created':
        socket?.send(realtimeEvent('session.update', {
          session: {
            modalities: ['text'],
            input_audio_format: 'pcm',
            sample_rate: 16000,
            turn_detection: { type: 'server_vad', threshold: 0, silence_duration_ms: 400 },
          },
        }));
        break;
      case 'task-started':
      case 'session.updated':
        ready = true;
        window.clearTimeout(timeout);
        pending.forEach((message) => socket?.send(message));
        pending.length = 0;
        if (!context) armTimeout();
        break;
      case 'result-generated': {
        const payload = data.payload as {
          output?: {
            sentence?: {
              heartbeat?: boolean;
              sentence_id?: string | number;
              text?: string;
              sentence_end?: boolean;
            };
          };
        } | undefined;
        const sentence = payload?.output?.sentence;
        if (sentence && !sentence.heartbeat) {
          updateSegment(
            String(sentence.sentence_id ?? 0),
            typeof sentence.text === 'string' ? sentence.text : '',
            Boolean(sentence.sentence_end),
          );
        }
        break;
      }
      case 'conversation.item.input_audio_transcription.text': {
        const itemId = String(data.item_id ?? '0');
        const text = typeof data.text === 'string' ? data.text : '';
        const stash = typeof data.stash === 'string' ? data.stash : '';
        updateSegment(itemId, text + stash, false);
        break;
      }
      case 'conversation.item.input_audio_transcription.completed': {
        const itemId = String(data.item_id ?? '0');
        const transcript = typeof data.transcript === 'string' ? data.transcript : '';
        updateSegment(itemId, transcript, true);
        break;
      }
      case 'task-finished':
      case 'session.finished':
        if ([...segments.values()].some((item) => !item.final)) {
          fail('转写未完成，请核对文字后发送');
          break;
        }
        cancel();
        callbacks.onEnd(false);
        break;
      case 'conversation.item.input_audio_transcription.failed':
      case 'task-failed':
      case 'error':
        fail('实时转写失败，请检查语音模型和密钥');
        break;
    }
  }

  async function start() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
      if (closed) return releaseMicrophone();
      try {
        context = new AudioContext({ sampleRate: 16000 });
      } catch {
        context = new AudioContext();
      }
      armTimeout();
      await Promise.all([context.resume(), context.audioWorklet.addModule('/asr-pcm.js')]);
      if (closed) return;
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const path = inference ? 'inference' : 'realtime?model=' + encodeURIComponent(route.model);
      const url = `${protocol}//${location.host}/proxy/asr/${route.host}/${path}`;
      socket = new WebSocket(url, ['asr', 'auth.' + key]);
      if (inference) socket.onopen = () => socket?.send(taskEvent('run-task'));
      socket.onmessage = handleMessage;
      socket.onclose = () => fail('实时连接中断，请检查网络、代理和语音密钥');
      processor = new AudioWorkletNode(context, 'asr-pcm');
      processor.port.onmessage = sendAudio;
      context.createMediaStreamSource(stream).connect(processor).connect(context.destination);
    } catch {
      fail(stream ? '无法启动实时转写，请检查浏览器和网络' : '无法打开麦克风，请检查系统权限');
    }
  }

  function stop() {
    if (closed) return;
    if (!processor) return fail('麦克风尚未就绪，请授权后重新按住说话');
    armTimeout();
    processor.port.postMessage('flush');
  }

  return { start, stop, cancel };
}
