import separate, { models, type Session } from "@audio/neural-separate";
import type { InferenceSession } from "onnxruntime-web";
import { loadComparisonModel } from "./comparisonModels";
import { getComparisonRuntime } from "./comparisonRuntime";
import type { DecodedMediaAudio } from "./mediaAudioExtraction";
import { disposeTensors } from "./onnxRuntime";

export async function separateComparisonVocals(
  audio: DecodedMediaAudio,
  model: "scnet" | "mel-roformer",
  device: "wasm" | "webgpu",
  onProgress: (chunk: number, total: number) => void,
  onDownload?: (loaded: number, total: number) => void,
  onReady?: () => void,
): Promise<DecodedMediaAudio> {
  const ort = await getComparisonRuntime(device);
  const session = await ort.InferenceSession.create(
    await loadComparisonModel(model, onDownload),
    {
      executionProviders: [device],
      enableCpuMemArena: false,
      enableMemPattern: false,
    },
  );
  try {
    onReady?.();
    // Both presets take one stereo spectrum and return all sources in one tensor.
    const adapter = spectrumSession(ort, session, models[model].targets.length);
    const { stems, sampleRate } = await separate(audio.channels.slice(0, 2), {
      sampleRate: audio.sampleRate,
      model,
      targets: ["vocals"],
      device,
      session: () => adapter,
      progress: ({ chunk, totalChunks }) => onProgress(chunk, totalChunks),
    });
    const channels = stems.vocals;
    if (
      channels?.length !== 2 ||
      channels.some(
        (channel) =>
          channel.length !== audio.channels[0].length ||
          !channel.every(Number.isFinite),
      )
    ) {
      throw new Error(`${model} のボーカル抽出結果が不正です。`);
    }
    return { ...audio, sampleRate, channels };
  } finally {
    await session.release();
  }
}

function spectrumSession(
  ort: typeof import("onnxruntime-web"),
  session: InferenceSession,
  sourceCount: number,
): Session {
  const [inputName] = session.inputNames;
  const [outputName] = session.outputNames;
  return {
    inputs: [{ name: inputName }],
    outputs: [{ name: outputName }],
    async run(feeds) {
      const { data, dims } = feeds[inputName];
      const input = new ort.Tensor("float32", data, dims);
      let outputs: InferenceSession.ReturnType = {};
      try {
        outputs = await session.run({ [inputName]: input });
        const output = outputs[outputName];
        if (
          !(output?.data instanceof Float32Array) ||
          output.data.length !== data.length * sourceCount
        ) {
          throw new Error("ボーカル抽出モデルの出力形式が想定外です。");
        }
        return {
          [outputName]: { data: output.data, dims: [...output.dims] },
        };
      } finally {
        disposeTensors(input, ...Object.values(outputs));
      }
    },
  };
}
