/** The same host capabilities gate first-time setup and voluntary replay. */
export function offersHostSttGuide(features?: readonly string[]) {
  return ["stt_page", "speech_model", "stt_settings"].every((key) => features?.includes(key))
}
