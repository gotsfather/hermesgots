/** Counts the sources Tonette starts, without a speaker or a real microphone. */
export let started = 0
/** Stands in for every node and parameter: anything read is itself, and a source's start counts. */
const node: unknown = new Proxy(function () {}, {
  get: (_, key) => {
    if (key === Symbol.toPrimitive) return () => 0
    if (key === "then") return undefined
    if (key === "state") return "running"
    if (key === "sampleRate") return 48_000
    if (key === "currentTime" || key === "length") return 0
    if (key === "getChannelData") return () => new Float32Array(48_000)
    if (key === "start")
      return () => {
        started += 1
      }
    return node
  },
  set: () => true,
  apply: () => node,
  construct: () => node as object,
})
for (const at of [globalThis, window] as unknown as Record<string, unknown>[])
  for (const name of ["AudioContext", "OfflineAudioContext", "AudioBuffer"]) at[name] = node
