export interface RecordedAudio {
  blob: Blob;
  durationMs: number;
}

export function isAudioRecorderSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  );
}

function pickAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export interface AudioRecorderHandle {
  stop: () => Promise<RecordedAudio>;
  cancel: () => void;
}

export async function startAudioRecording(): Promise<AudioRecorderHandle> {
  if (!isAudioRecorderSupported()) {
    throw new Error('当前浏览器不支持录音功能，请点击输入框使用键盘听写');
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    throw new Error('未获得麦克风权限，请在浏览器设置中允许使用麦克风');
  }

  const chunks: Blob[] = [];
  const startedAt = Date.now();
  let cancelled = false;

  const preferredMime = pickAudioMimeType();
  let recorder: MediaRecorder;
  try {
    recorder = preferredMime
      ? new MediaRecorder(stream, { mimeType: preferredMime })
      : new MediaRecorder(stream);
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        chunks.push(e.data);
      }
    };
    recorder.start();
  } catch {
    cleanupStream();
    throw new Error('无法启动录音，请检查麦克风或切换浏览器识别');
  }

  function cleanupStream() {
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }

  return {
    cancel: () => {
      cancelled = true;
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      cleanupStream();
    },
    stop: () =>
      new Promise<RecordedAudio>((resolve, reject) => {
        if (recorder.state === 'inactive') {
          cleanupStream();
          reject(new Error('录音已结束'));
          return;
        }

        recorder.onerror = () => {
          cleanupStream();
          reject(new Error('录音过程出错，请重试'));
        };

        recorder.onstop = () => {
          cleanupStream();
          if (cancelled) {
            reject(new Error('已取消录音'));
            return;
          }
          const durationMs = Date.now() - startedAt;
          if (durationMs < 350 || chunks.length === 0) {
            reject(new Error('录音时间太短，请按住说完再松开'));
            return;
          }
          const rawMime = recorder.mimeType || preferredMime || 'audio/mp4';
          const blob = new Blob(chunks, { type: rawMime.split(';')[0].trim() });
          resolve({ blob, durationMs });
        };

        recorder.stop();
      }),
  };
}
