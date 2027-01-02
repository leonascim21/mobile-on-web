const rate = 11025, notes = [0, 4, 7, 9, 7, 4, 2, 4]

/** A tune as samples from -1 to 1, one second after the other, always the same. */
export function tune(from, length, hertz = rate) {
  const samples = new Float32Array(length)
  for (let at = 0; at < length; at++) {
    const time = (from + at) / hertz, step = Math.floor(time / 0.4), since = time - step * 0.4, pitch = 262 * 2 ** (notes[step % notes.length] / 12)
    samples[at] = Math.min(since * 80, 1) * Math.exp(-since * 5) * 0.22 * (Math.sin(2 * Math.PI * pitch * time) + 0.3 * Math.sin(4 * Math.PI * pitch * time))
  }
  return samples
}

/** A file with so many seconds of it. */
export function wav(seconds) {
  const samples = tune(0, Math.max(1, Math.round(seconds * rate))), bytes = new Uint8Array(44 + samples.length * 2), view = new DataView(bytes.buffer)
  const word = (at, text) => bytes.set([...text].map(one => one.charCodeAt(0)), at)
  word(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); word(8, 'WAVEfmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); word(36, 'data'); view.setUint32(40, samples.length * 2, true)
  samples.forEach((one, at) => view.setInt16(44 + at * 2, one * 32767, true))
  return bytes
}
