export interface RecordedAudio {
  base64: string;
  mimeType: string;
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
    'audio/mp4',
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('音频编码失败'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error('读取录音数据失败'));
    reader.readAsDataURL(blob);
  });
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

  const preferredMime = pickAudioMimeType();
  const recorder = preferredMime
    ? new MediaRecorder(stream, { mimeType: preferredMime })
    : new MediaRecorder(stream);

  const chunks: Blob[] = [];
  const startedAt = Date.now();
  let cancelled = false;

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  function cleanupStream() {
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }

  recorder.start();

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

        recorder.onstop = async () => {
          cleanupStream();
          if (cancelled) {
            reject(new Error('已取消录音'));
            return;
          }
          const durationMs = Date.now() - startedAt;
          if (durationMs < 350 || chunks.length === 0) {
            reject(new Error('录音时间太短，请说完一句话后再点完成'));
            return;
          }
          const rawMime = recorder.mimeType || preferredMime || 'audio/mp4';
          // Strip codec suffix (e.g. "audio/webm;codecs=opus" -> "audio/webm") for Gemini API
          const cleanMime = rawMime.split(';')[0].trim() || 'audio/mp4';
          const blob = new Blob(chunks, { type: rawMime });
          try {
            const base64 = await blobToBase64(blob);
            resolve({ base64, mimeType: cleanMime, durationMs });
          } catch (err) {
            reject(err);
          }
        };

        recorder.stop();
      }),
  };
}
