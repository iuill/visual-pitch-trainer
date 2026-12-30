import { separateAudio } from "./audioAnalysisPipeline";
import { COMPARISON_MODELS } from "./comparisonModels";
import type { ComparisonProgress } from "./comparisonProgress";
import type {
  SeparationRequest,
  SeparationResponse,
} from "./comparisonSeparationWorker";
import type { DecodedMediaAudio } from "./mediaAudioExtraction";
import { assertWebGpuSupported } from "./onnxRuntime";
import {
  VOCAL_SEPARATION_MODELS,
  type VocalSeparationModelId,
} from "./vocalSeparation";

const workerPresets = {
  scnet: { model: "scnet", device: "wasm" },
  "mel-roformer": { model: "mel-roformer", device: "webgpu" },
  "mel-roformer-cpu": { model: "mel-roformer", device: "wasm" },
} as const;

export type ComparisonVocalModel =
  VocalSeparationModelId | keyof typeof workerPresets;

export function isWorkerPreset(
  id: ComparisonVocalModel,
): id is keyof typeof workerPresets {
  return Object.hasOwn(workerPresets, id);
}

export function vocalLabel(id: ComparisonVocalModel) {
  if (!isWorkerPreset(id)) return VOCAL_SEPARATION_MODELS[id].label;
  const { model, device } = workerPresets[id];
  const label = COMPARISON_MODELS[model].label;
  return model === "scnet"
    ? label
    : `${label} (${device === "wasm" ? "CPU" : "WebGPU"})`;
}

export function vocalChoice(
  id: ComparisonVocalModel,
  supportsGpu: boolean,
  supportsExistingModels: boolean,
) {
  if (!isWorkerPreset(id)) {
    return {
      text: `${vocalLabel(id)}（WebGPU・${VOCAL_SEPARATION_MODELS[id].sizeLabel}）`,
      enabled: supportsExistingModels,
    };
  }
  const { model, device } = workerPresets[id];
  const size = Math.round(COMPARISON_MODELS[model].bytes / 1e6);
  const hint =
    id === "mel-roformer-cpu"
      ? "CPU・低速"
      : device === "wasm"
        ? "CPU"
        : "WebGPU";
  return {
    text: `${COMPARISON_MODELS[model].label}（${hint}・約${size} MB）`,
    enabled: device === "wasm" || supportsGpu,
  };
}

export async function extractForComparison(
  audio: DecodedMediaAudio,
  model: ComparisonVocalModel,
  progress: ComparisonProgress,
  signal: AbortSignal,
): Promise<DecodedMediaAudio> {
  signal.throwIfAborted();
  const { status } = progress;
  const label = vocalLabel(model);
  status(`${label} の準備中です。`);
  if (!isWorkerPreset(model)) {
    const vocals = await separateAudio(audio, model, progress.report);
    signal.throwIfAborted();
    return vocals;
  }
  const preset = workerPresets[model];
  if (preset.device === "webgpu") await assertWebGpuSupported(label);
  signal.throwIfAborted();
  progress.setLoading(true);
  const worker = new Worker(
    new URL("./comparisonSeparationWorker.ts", import.meta.url),
    { type: "module" },
  );
  let onAbort: (() => void) | undefined;
  try {
    return await new Promise<DecodedMediaAudio>((resolve, reject) => {
      onAbort = () => reject(signal.reason);
      signal.addEventListener("abort", onAbort, { once: true });
      worker.onerror = () =>
        reject(
          new Error(
            `${label} の処理に失敗しました。ブラウザのメモリと端末の対応状況を確認してください。`,
          ),
        );
      worker.onmessage = ({ data }: MessageEvent<SeparationResponse>) => {
        switch (data.kind) {
          case "download":
            status(
              data.percent === 100
                ? `${label} を検証・初期化しています。`
                : `${label} を取得中（${data.percent}%）`,
            );
            break;
          case "ready":
            progress.setLoading(false);
            break;
          case "progress":
            status(
              `${label} でボーカルを抽出中（区間 ${data.chunk} / ${data.total}）`,
            );
            break;
          case "result":
            resolve(data.audio);
            break;
          case "error":
            reject(
              new Error(`${label} の抽出に失敗しました。 ${data.message}`),
            );
        }
      };
      // Preserve the original channels for the remaining models.
      worker.postMessage({
        audio: { ...audio, channels: audio.channels.slice(0, 2) },
        ...preset,
      } satisfies SeparationRequest);
    });
  } finally {
    if (onAbort) signal.removeEventListener("abort", onAbort);
    worker.terminate();
  }
}
