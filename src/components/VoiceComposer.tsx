import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { startAudioRecording, type AudioRecorderHandle, type RecordedAudio } from '../services/recorder';
import { createRealtimeSession, createSpeechSession, type SpeechSession, type SpeechSessionCallbacks } from '../services/speech';
import { isStreamingRoute, type VoiceRoute } from '../utils/voice';

interface VoiceComposerProps {
  text: string;
  setText: (value: string) => void;
  isSubmitting: boolean;
  voiceRoute: VoiceRoute;
  apiKey: string;
  allowVoiceInput: () => boolean;
  typing: boolean;
  setTyping: (typing: boolean) => void;
  onSubmit: (input: string | RecordedAudio, source: 'text' | 'voice' | 'edit') => Promise<void>;
  onSpeechError: (transcript: string) => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

const HOLD_MS = 260;
const SWIPE_DISTANCE = 56;
type ReleaseAction = 'voice' | 'edit' | 'cancel';

interface Press {
  id: number;
  startX: number;
  startY: number;
  timer: number;
  action: ReleaseAction;
  speech?: SpeechSession;
  recorder?: AudioRecorderHandle;
  released?: boolean;
  ended?: boolean;
  transcript: string;
}

function releaseAction(press: Press, event: PointerEvent): ReleaseAction {
  const left = press.startX - event.clientX;
  const up = press.startY - event.clientY;
  if (up >= SWIPE_DISTANCE && up >= left) return 'edit';
  if (left >= SWIPE_DISTANCE) return 'cancel';
  return 'voice';
}

export function VoiceComposer({
  text, setText, typing, setTyping, isSubmitting, voiceRoute, apiKey, allowVoiceInput, onSubmit, onSpeechError, onNotify,
}: VoiceComposerProps) {
  const [phase, setPhase] = useState<'idle' | 'starting' | 'listening' | 'ended' | 'finishing'>('idle');
  const [action, setAction] = useState<ReleaseAction>('voice');
  const [preview, setPreview] = useState('');
  const [seconds, setSeconds] = useState(0);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const previewRef = useRef<HTMLSpanElement>(null);
  const press = useRef<Press | null>(null);
  const held = useRef(false);

  function reset() {
    press.current = null;
    setPhase('idle');
    setAction('voice');
    setPreview('');
    setSeconds(0);
  }

  function cancel() {
    const current = press.current;
    if (!current) return;
    window.clearTimeout(current.timer);
    reset();
    current.speech?.cancel();
    current.recorder?.cancel();
  }

  useLayoutEffect(() => {
    const field = inputRef.current;
    if (!field) return;
    field.style.height = 'auto';
    if (typing) field.style.height = field.scrollHeight + 'px';
  }, [typing, text]);

  useEffect(() => {
    if (typing && !isSubmitting) inputRef.current?.focus();
  }, [typing, isSubmitting]);

  useEffect(() => {
    const element = previewRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [preview]);

  useEffect(() => {
    function onVisibilityChange() {
      if (document.hidden) cancel();
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      cancel();
    };
  }, []);

  useEffect(() => {
    if (phase !== 'listening') return;
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  function submitTranscript(current: Press) {
    reset();
    if (!current.transcript) {
      onNotify('error', '未识别到文字，请重试或在设置中切换语音模型');
      return;
    }
    void onSubmit(current.transcript, current.action === 'edit' ? 'edit' : 'voice');
  }

  async function begin(current: Press) {
    held.current = true;
    if (!allowVoiceInput()) {
      reset();
      return;
    }
    setPhase('starting');
    try {
      if (voiceRoute.protocol !== 'browser' && !isStreamingRoute(voiceRoute)) {
        const recorder = await startAudioRecording();
        // The user may release while the browser is asking for permission.
        if (press.current !== current) {
          recorder.cancel();
          return;
        }
        current.recorder = recorder;
      } else {
        const callbacks: SpeechSessionCallbacks = {
          onTranscript(value) {
            if (press.current !== current) return;
            current.transcript = value;
            setPreview(value);
          },
          onError(message) {
            if (press.current !== current) return;
            reset();
            if (current.action !== 'cancel') {
              onSpeechError(current.transcript);
              onNotify('error', message);
            }
          },
          onEnd(hadError) {
            if (press.current !== current) return;
            current.ended = true;
            if (hadError) reset();
            else if (current.released) submitTranscript(current);
            else setPhase('ended');
          },
        };
        const session = isStreamingRoute(voiceRoute)
          ? createRealtimeSession(voiceRoute, apiKey, callbacks)
          : createSpeechSession(callbacks);
        if (!session) throw new Error('浏览器不支持听写，请切换语音模型或轻点打字');
        current.speech = session;
        await session.start();
        if (press.current !== current || current.released || current.ended) return;
      }
      setPhase('listening');
    } catch (error) {
      if (press.current !== current) return;
      reset();
      onNotify('error', error instanceof Error ? error.message : '无法启动录音');
    }
  }

  function handleDown(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0 || press.current || isSubmitting) return;
    held.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    const current: Press = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      timer: window.setTimeout(() => void begin(current), HOLD_MS),
      action: 'voice',
      transcript: '',
    };
    press.current = current;
  }

  function handleMove(e: PointerEvent<HTMLButtonElement>) {
    const current = press.current;
    if (!current || e.pointerId !== current.id || current.released) return;
    current.action = releaseAction(current, e);
    setAction(current.action);
  }

  async function handleUp(e: PointerEvent<HTMLButtonElement>) {
    const current = press.current;
    if (!current || e.pointerId !== current.id || current.released) return;
    window.clearTimeout(current.timer);
    current.action = releaseAction(current, e);
    if (current.action === 'cancel') {
      held.current = true;
      cancel();
      return;
    }
    if (!held.current) {
      reset();
      return;
    }
    current.released = true;
    setPhase('finishing');
    if (current.speech) {
      if (current.ended) submitTranscript(current);
      else current.speech.stop();
    } else if (current.recorder) {
      try {
        const audio = await current.recorder.stop();
        if (press.current !== current) return;
        reset();
        void onSubmit(audio, current.action);
      } catch (error) {
        if (press.current !== current) return;
        reset();
        onNotify('error', error instanceof Error ? error.message : '录音失败，请重试');
      }
    } else {
      // Permission hasn't been granted yet. Never start recording after release.
      reset();
      onNotify('error', '麦克风尚未就绪，请授权后重新按住说话');
    }
  }

  const recording = phase !== 'idle';
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const hint = phase === 'starting' ? '正在打开麦克风…'
    : phase === 'finishing' ? '正在识别…'
    : action === 'cancel' ? '松开取消'
    : action === 'edit' ? '松开编辑'
    : '松手记账 · 上滑编辑 · 左滑取消';

  return (
    <div className="fixed inset-x-0 z-20 px-4" style={{ bottom: 'calc(86px + env(safe-area-inset-bottom))' }}>
      <form
        className="relative mx-auto flex min-h-16 max-w-[448px] items-center rounded-[32px] border border-zinc-200 bg-white px-5 py-3 shadow-[0_6px_24px_rgba(0,0,0,0.09)] focus-within:border-zinc-400"
        onSubmit={(event) => {
          event.preventDefault();
          if (typing && text.trim() && !isSubmitting) {
            inputRef.current?.blur();
            void onSubmit(text.trim(), 'text');
          }
        }}
      >
        {(phase === 'listening' || (recording && preview)) && (
          <div
            role="status"
            className={`animate-sheet-up absolute inset-x-0 bottom-full mb-3 flex items-center gap-3 rounded-2xl px-4 py-3 text-white transition-colors ${
              action === 'cancel' ? 'bg-red-600' : 'bg-zinc-900'
            }`}
          >
            <span className="flex h-5 items-center gap-[3px]" aria-hidden="true">
              {['animate-voice-bar-1', 'animate-voice-bar-2', 'animate-voice-bar-3', 'animate-voice-bar-4'].map((animation) => (
                <span
                  key={animation}
                  className={
                    phase === 'listening'
                      ? `${animation} h-full w-[3px] rounded-full bg-white`
                      : 'h-2 w-[3px] rounded-full bg-white/70'
                  }
                />
              ))}
            </span>
            <span ref={previewRef} className="max-h-32 min-w-0 flex-1 overflow-y-auto wrap-anywhere text-base">
              {preview || (action === 'cancel' ? '松开取消' : '正在聆听…')}
            </span>
            <span className="tabular-nums text-sm text-white/75">{clock}</span>
          </div>
        )}
        <textarea
          ref={inputRef}
          rows={1}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key !== 'Enter' ||
              event.shiftKey ||
              event.nativeEvent.isComposing ||
              event.keyCode === 229
            ) {
              return;
            }
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }}
          onFocus={() => setTyping(true)}
          onBlur={() => setTyping(false)}
          tabIndex={typing ? 0 : -1}
          placeholder="例如，今天吃饭 25 元"
          maxLength={300}
          enterKeyHint="send"
          disabled={isSubmitting || recording}
          aria-label="语音或文字记账输入框"
          className={`max-h-32 min-w-0 flex-1 resize-none bg-transparent text-base outline-none ${typing ? '' : 'pointer-events-none opacity-0'}`}
        />
        {!typing && (
          <button
            type="button"
            disabled={isSubmitting}
            aria-label="按住说话，轻点打字"
            onPointerDown={handleDown}
            onPointerMove={handleMove}
            onPointerUp={handleUp}
            onPointerCancel={(event) => { if (press.current?.id === event.pointerId) cancel(); }}
            onLostPointerCapture={(event) => {
              const current = press.current;
              if (current?.id === event.pointerId && !current.released) cancel();
            }}
            onContextMenu={(event) => event.preventDefault()}
            onClick={(event) => {
              if (!recording && (!held.current || event.detail === 0)) inputRef.current?.focus();
            }}
            className={`absolute inset-0 flex touch-none select-none items-center justify-center rounded-full text-[17px] font-semibold transition-colors [-webkit-touch-callout:none] ${
              recording ? action === 'cancel' ? 'bg-red-600 text-white' : 'bg-zinc-900 text-white' : 'active:bg-zinc-100'
            }`}
          >
            {isSubmitting ? '正在记账…' : recording ? <span className="text-[15px]">{hint}</span> : '按住说话，轻点打字'}
          </button>
        )}
      </form>
    </div>
  );
}
