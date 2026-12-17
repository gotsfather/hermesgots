/**
 * The on-device transcription models Settings › Dictation offers: the Fluid Speech Pro files from
 * `litert-community/fluid-speech-pro`, their sizes and SHA-256 checksums, and which one this phone
 * should download. Import-free so the unit tier pins the choice without a phone.
 */

export type LocalModelId = "full" | "lite"

export interface LocalModelFile {
  name: string
  bytes: number
  sha256: string
}

export interface LocalModel {
  id: LocalModelId
  title: string
  /** What the phone runs it on, in the reader's words. */
  detail: string
  sizeLabel: string
  files: LocalModelFile[]
}

const TOKENIZER: LocalModelFile = {
  name: "tokenizer.json",
  bytes: 1_159_960,
  sha256: "45a7f44c5e012cfd09e72b333274370ba7785740d27fb1486364e0bb7bbf8b1a",
}
const DECODER: LocalModelFile = {
  name: "fluid_speech_pro_decoder_i8.tflite",
  bytes: 17_866_768,
  sha256: "f33850b82dc81f16978b13158027d1be708129db09115a4300b76cac68f594be",
}
const MEL: LocalModelFile[] = [
  {
    name: "fluid_speech_pro_mel_10s.tflite",
    bytes: 1_608_068,
    sha256: "89cdd51d80f1fb829584b6d8d24e188a8f0c880b1aefae070245b71dc8977ccd",
  },
  {
    name: "fluid_speech_pro_mel_20s.tflite",
    bytes: 2_252_068,
    sha256: "7684c1444fd4d1dfd6bf51c33d9548312fd2322ead7bcfd269ee3218f45ba28a",
  },
  {
    name: "fluid_speech_pro_mel_30s.tflite",
    bytes: 2_896_076,
    sha256: "7deaca292363096375bcf1a64904dd1891ca9409ddba2e067a88e121803f10cc",
  },
]
const ENCODERS_I8: LocalModelFile[] = [
  {
    name: "fluid_speech_pro_encoder_10s_i8.tflite",
    bytes: 616_306_528,
    sha256: "1769f48f6f5d8523faf56529aa460a45984b78d1380ecbb681aa9153e4e04a74",
  },
  {
    name: "fluid_speech_pro_encoder_20s_i8.tflite",
    bytes: 640_882_528,
    sha256: "4706e10d44c457ad0135e3ac42f73371cea72aeb9fa4122da36ca664f299adcd",
  },
  {
    name: "fluid_speech_pro_encoder_30s_i8.tflite",
    bytes: 665_458_528,
    sha256: "35dbae8e711bd24fcbfd9c648bebe4b05d01030047c5921a49df5738bc41c1f4",
  },
]
const ENCODERS_F16: LocalModelFile[] = [
  {
    name: "fluid_speech_pro_encoder_10s_f16.tflite",
    bytes: 1_194_680_704,
    sha256: "21048424b2b5758d1226a27282881687b87dfc074c8a043b78d1e1ca4246edac",
  },
  {
    name: "fluid_speech_pro_encoder_20s_f16.tflite",
    bytes: 1_219_256_704,
    sha256: "b11618955cf618bb2a4f6a04bca1bee88db1af50f881fb76f3816d2f3a3ec3cc",
  },
  {
    name: "fluid_speech_pro_encoder_30s_f16.tflite",
    bytes: 1_243_832_704,
    sha256: "ec8367ef3a4ed3786c7126cd46176df5af7134e928054b7c57145d330d0c08b3",
  },
]

/** The two model sets the Fluid Speech Pro repository ships, full for GPU/NPU and lite for CPU. */
export const LOCAL_MODELS: LocalModel[] = [
  {
    id: "full",
    title: "Fluid Speech Pro",
    detail: "Full model for newer phones. Runs on the GPU or NPU.",
    sizeLabel: "3.7 GB",
    files: [...MEL, ...ENCODERS_F16, DECODER, TOKENIZER],
  },
  {
    id: "lite",
    title: "Fluid Speech Pro Lite",
    detail: "Lite model for older phones. Runs on the CPU.",
    sizeLabel: "1.9 GB",
    files: [...MEL, ...ENCODERS_I8, DECODER, TOKENIZER],
  },
]

/** Phones under 8 GB of RAM get the smaller CPU set, which needs far less memory to load. */
export const LITE_UNDER_BYTES = 8 * 1024 ** 3

export function recommendedModelId(totalMemoryBytes: number): LocalModelId {
  return totalMemoryBytes > 0 && totalMemoryBytes < LITE_UNDER_BYTES ? "lite" : "full"
}

export function localModel(id: string | undefined): LocalModel | undefined {
  return LOCAL_MODELS.find((one) => one.id === id)
}

/** Every file's byte count summed: what a download's progress bar runs to. */
export function modelBytes(model: LocalModel): number {
  return model.files.reduce((sum, file) => sum + file.bytes, 0)
}

export type LocalModelPhase = "missing" | "downloading" | "ready" | "error"

/** One model's state on the phone, as the card draws it. */
export interface LocalModelStatus {
  id: LocalModelId
  phase: LocalModelPhase
  /** 0–100 while downloading. */
  progress?: number
  error?: string
}

/** What the phone reports to the model card: this phone's pick, its recommendation and each state. */
export interface LocalModelsState {
  recommended: LocalModelId
  /** The model this phone has chosen, or null where none is chosen or its files are gone. */
  selected: LocalModelId | null
  models: LocalModelStatus[]
}

export function statusOf(state: LocalModelsState | undefined, id: LocalModelId) {
  return state?.models.find((one) => one.id === id)
}

/** The model the phone has chosen and that is downloaded; null until one is. */
export function chosenModelId(state?: LocalModelsState): LocalModelId | null {
  const id = state?.selected
  if (!id) return null
  return statusOf(state, id)?.phase === "ready" ? id : null
}

/** Whether a model can be chosen: only one already downloaded can be selected. */
export function selectableModel(state: LocalModelsState | undefined, id: LocalModelId): boolean {
  return statusOf(state, id)?.phase === "ready"
}

/** The one line under a model's name on the card: its size and what the set runs on. */
export function cardDetail(model: LocalModel): string {
  return `${model.sizeLabel} · ${model.detail}`
}

/**
 * The line under a model's name in the picker: its size, then “Recommended” for this phone's
 * set or the other set's one-line reason. The recommendation flips on older phones.
 */
export function pickerDetail(model: LocalModel, recommended: boolean): string {
  const line = recommended
    ? "Recommended"
    : model.id === "full"
      ? "Pro model for newer phones"
      : "Lite model for older phones"
  return `${model.sizeLabel} · ${line}`
}
