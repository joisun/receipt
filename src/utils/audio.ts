export function blobToBase64(blob: Blob): Promise<string> {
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

// Convert Safari MP4 / arbitrary browser audio into mono 16 kHz 16-bit PCM WAV.
export async function toMonoWav(blob: Blob): Promise<Blob> {
  const targetRate = 16000;
  const raw = await blob.arrayBuffer();
  const decoder = new OfflineAudioContext(1, 1, targetRate);
  const decoded = await decoder.decodeAudioData(raw);

  let rendered: AudioBuffer;
  if (decoded.sampleRate === targetRate && decoded.numberOfChannels === 1) {
    rendered = decoded;
  } else {
    const length = Math.max(1, Math.ceil(decoded.duration * targetRate));
    const resampler = new OfflineAudioContext(1, length, targetRate);
    const source = resampler.createBufferSource();
    source.buffer = decoded;
    source.connect(resampler.destination);
    source.start(0);
    rendered = await resampler.startRendering();
  }

  const sampleRate = rendered.sampleRate;
  const samples = rendered.getChannelData(0);
  const byteLength = samples.length * 2;
  const wav = new DataView(new ArrayBuffer(44 + byteLength));
  const writeTag = (offset: number, tag: string) => {
    for (let i = 0; i < tag.length; i++) wav.setUint8(offset + i, tag.charCodeAt(i));
  };
  writeTag(0, 'RIFF');
  wav.setUint32(4, 36 + byteLength, true);
  writeTag(8, 'WAVEfmt ');
  wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true); // PCM
  wav.setUint16(22, 1, true); // mono
  wav.setUint32(24, sampleRate, true);
  wav.setUint32(28, sampleRate * 2, true);
  wav.setUint16(32, 2, true);
  wav.setUint16(34, 16, true);
  writeTag(36, 'data');
  wav.setUint32(40, byteLength, true);
  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    wav.setInt16(44 + 2 * i, Math.round(sample * 32767), true);
  }
  return new Blob([wav], { type: 'audio/wav' });
}
