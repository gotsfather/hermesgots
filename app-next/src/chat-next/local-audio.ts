/**
 * The composer's on-device take: 16 kHz mono audio for the phone's model. Import-free, so the unit
 * tier pins the resampling, the WAV bytes and the base64 the plugin reads without a browser.
 */

/** The rate the phone's model hears: 16 kHz. */
export const LOCAL_RATE = 16_000

/** One piece's length: the model's 20 s window. */
export const LOCAL_PIECE_SAMPLES = 20 * LOCAL_RATE

/** How a stream at another rate is carried down to 16 kHz across chunks. */
export interface Resampler {
  /** The stream's rate over 16 kHz. */
  ratio: number
  /** Where the next output sample falls, in this chunk's own indices (-1 is the last one before it). */
  pos: number
  /** The last sample of the chunk before this one. */
  last: number
  /** Whether the first chunk has primed `last`. */
  primed: boolean
}

export function resamplerFor(rate: number): Resampler {
  return { ratio: rate / LOCAL_RATE, pos: 0, last: 0, primed: false }
}

/**
 * Resamples one chunk of a mono stream to 16 kHz by linear interpolation, carrying the last sample
 * and the fractional position so two chunks in a row make the same signal as one long one.
 */
export function resample(input: Float32Array, state: Resampler): Float32Array {
  if (!input.length) return new Float32Array(0)
  if (!state.primed) {
    state.last = input[0]
    state.pos = 0
    state.primed = true
  }
  if (state.ratio === 1) {
    state.last = input[input.length - 1]
    return Float32Array.from(input)
  }
  const out: number[] = []
  let pos = state.pos
  while (pos < input.length - 1) {
    const i0 = Math.floor(pos)
    const frac = pos - i0
    const a = i0 < 0 ? state.last : input[i0]
    const b = input[i0 + 1]
    out.push(a + (b - a) * frac)
    pos += state.ratio
  }
  state.last = input[input.length - 1]
  state.pos = pos - input.length
  return Float32Array.from(out)
}

/** A 16 kHz mono 16-bit WAV holding these samples: the bytes the phone's model reads. */
export function wavBytes(samples: Float32Array, rate = LOCAL_RATE): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const view = new DataView(bytes.buffer)
  const ascii = (at: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) bytes[at + i] = text.charCodeAt(i)
  }
  ascii(0, "RIFF")
  view.setUint32(4, 36 + samples.length * 2, true)
  ascii(8, "WAVE")
  ascii(12, "fmt ")
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  ascii(36, "data")
  view.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true)
  }
  return bytes
}

/** The bytes as base64, built in blocks so a long take's string does not overflow the stack. */
export function base64Of(bytes: Uint8Array): string {
  let binary = ""
  const step = 0x8000
  for (let at = 0; at < bytes.length; at += step) {
    binary += String.fromCharCode(...bytes.subarray(at, at + step))
  }
  return btoa(binary)
}
