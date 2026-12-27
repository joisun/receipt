import { ArrowUp, Loader2, Mic, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createSpeechSession, isSpeechRecognitionSupported } from '../services/speech';

interface VoiceComposerProps {
  isSubmitting: boolean;
  onSubmitText: (text: string) => Promise<void>;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

export function VoiceComposer({
  isSubmitting,
  onSubmitText,
  onNotify,
}: VoiceComposerProps) {
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const speechRef = useRef<{ start: () => void; stop: () => void } | null>(null);
  const latestTranscriptRef = useRef('');
  const autoSubmittedRef = useRef(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const speechSupported = isSpeechRecognitionSupported();

  useEffect(() => {
    return () => {
      speechRef.current?.stop();
    };
  }, []);

  async function submitValue(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed || isSubmitting) return;
    setText('');
    latestTranscriptRef.current = '';
    await onSubmitText(trimmed);
  }

  function handleMicToggle() {
    if (isSubmitting) return;

    if (listening) {
      speechRef.current?.stop();
      setListening(false);
      return;
    }

    if (!speechSupported) {
      onNotify('error', '当前浏览器不支持网页语音，请点输入框用手机键盘听写');
      inputRef.current?.focus();
      return;
    }

    latestTranscriptRef.current = '';
    autoSubmittedRef.current = false;

    const session = createSpeechSession({
      onTranscript: (transcript, isFinal) => {
        latestTranscriptRef.current = transcript;
        setText(transcript);
        if (isFinal && transcript.trim() && !autoSubmittedRef.current) {
          autoSubmittedRef.current = true;
          setListening(false);
          void submitValue(transcript);
        }
      },
      onError: (msg) => {
        setListening(false);
        onNotify('error', msg);
      },
      onEnd: () => {
        setListening(false);
        const pending = latestTranscriptRef.current.trim();
        if (pending && !autoSubmittedRef.current) {
          autoSubmittedRef.current = true;
          void submitValue(pending);
        }
      },
    });

    if (!session) return;
    speechRef.current = session;
    try {
      session.start();
      setListening(true);
    } catch {
      setListening(false);
      onNotify('error', '无法启动麦克风，请检查浏览器权限');
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (listening) {
      autoSubmittedRef.current = true;
      speechRef.current?.stop();
      setListening(false);
    }
    void submitValue(text);
  }

  const hasText = text.trim().length > 0;

  return (
    <div
      className="fixed inset-x-0 z-20 px-4"
      style={{ bottom: 'calc(66px + env(safe-area-inset-bottom))' }}
    >
      <div className="mx-auto max-w-[448px]">
        {listening && (
          <div className="animate-sheet-up mb-2 flex items-center justify-between rounded-2xl bg-[#0F172A] px-4 py-2.5 text-white shadow-lg">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <span className="flex h-4 items-center gap-[3px]" aria-hidden="true">
                <span className="animate-voice-bar-1 h-4 w-[3px] rounded-full bg-[#60A5FA]" />
                <span className="animate-voice-bar-2 h-4 w-[3px] rounded-full bg-[#3B82F6]" />
                <span className="animate-voice-bar-3 h-4 w-[3px] rounded-full bg-[#60A5FA]" />
                <span className="animate-voice-bar-4 h-4 w-[3px] rounded-full bg-[#93C5FD]" />
              </span>
              <span className="truncate text-[13px] font-medium">
                {text || '正在聆听，说完自动入账…'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleMicToggle}
              className="ml-2 shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/25"
            >
              完成
            </button>
          </div>
        )}

        <form
          onSubmit={handleFormSubmit}
          className="flex items-center gap-2 rounded-[26px] border border-slate-900/[0.08] bg-white/95 p-1.5 pl-4 shadow-[0_8px_28px_rgba(15,23,42,0.08)] backdrop-blur-xl transition-shadow focus-within:border-[#1677FF]/40 focus-within:shadow-[0_8px_32px_rgba(22,119,255,0.14)]"
        >
          <input
            ref={inputRef}
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="说一句话，如：今天吃饭 25 元"
            maxLength={300}
            enterKeyHint="send"
            disabled={isSubmitting}
            aria-label="语音或文字记账输入框"
            className="min-w-0 flex-1 bg-transparent py-2 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
          />

          <button
            type="button"
            onClick={handleMicToggle}
            disabled={isSubmitting}
            aria-label={listening ? '停止录音' : '开始语音记账'}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all active:scale-95 ${
              listening
                ? 'bg-rose-500 text-white shadow-[0_4px_14px_rgba(239,68,68,0.38)]'
                : hasText
                  ? 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  : 'bg-[#1677FF] text-white shadow-[0_4px_14px_rgba(22,119,255,0.36)] hover:bg-[#0958D9]'
            }`}
          >
            {listening ? <Square size={15} fill="currentColor" /> : <Mic size={19} strokeWidth={2.2} />}
          </button>

          {hasText && (
            <button
              type="submit"
              disabled={isSubmitting}
              aria-label="发送记账"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1677FF] text-white shadow-[0_4px_14px_rgba(22,119,255,0.34)] transition-all hover:bg-[#0958D9] active:scale-95 disabled:opacity-60"
            >
              {isSubmitting ? <Loader2 size={18} className="animate-spin" /> : <ArrowUp size={19} strokeWidth={2.4} />}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
