// WAV 읽기(16 · 24 · 32비트 정수, 32비트 실수)와 쓰기(32비트 실수 스테레오)
import fs from 'node:fs';

export function readWav(file) {
  const b = fs.readFileSync(file);
  let p = 12;
  let fmt = null;
  let data = null;
  while (p + 8 <= b.length) {
    const id = b.toString('latin1', p, p + 4);
    const size = Math.min(b.readUInt32LE(p + 4), b.length - p - 8);
    if (id === 'fmt ') {
      let tag = b.readUInt16LE(p + 8);
      if (tag === 0xfffe) tag = b.readUInt16LE(p + 32);
      fmt = { tag, channels: b.readUInt16LE(p + 10), rate: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22) };
    } else if (id === 'data') {
      data = b.subarray(p + 8, p + 8 + size);
      break;
    }
    p += 8 + size + (size & 1);
  }
  if (!fmt || !data) throw new Error(`WAV 를 읽지 못했다: ${file}`);
  const bytes = fmt.bits / 8;
  const frames = Math.floor(data.length / bytes / fmt.channels);
  const get = fmt.tag === 3
    ? (o) => data.readFloatLE(o)
    : bytes === 2 ? (o) => data.readInt16LE(o) / 32768
      : bytes === 3 ? (o) => data.readIntLE(o, 3) / 8388608
        : (o) => data.readInt32LE(o) / 2147483648;
  const ch = Array.from({ length: Math.min(2, fmt.channels) }, () => new Float32Array(frames));
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < ch.length; c++) ch[c][i] = get((i * fmt.channels + c) * bytes);
  }
  return { rate: fmt.rate, L: ch[0], R: ch[1] ?? ch[0], frames };
}

export function writeWav(file, L, R, rate = 48000) {
  const n = L.length;
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + n * 8, 4); h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 8, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34);
  h.write('data', 36); h.writeUInt32LE(n * 8, 40);
  const d = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { d[i * 2] = L[i]; d[i * 2 + 1] = R[i]; }
  fs.writeFileSync(file, Buffer.concat([h, Buffer.from(d.buffer)]));
}
