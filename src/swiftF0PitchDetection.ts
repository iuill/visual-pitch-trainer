import type { InferenceSession } from "onnxruntime-web";
import {
  type AudioFileAnalysis,
  type AudioPitchPoint,
  refineAudioPitchPoints,
  summarizeVoiceRange,
} from "./audioFileAnalysis";
import { loadComparisonModel } from "./comparisonModels";
import { getComparisonRuntime } from "./comparisonRuntime";
import { resampleAudioForPitchModel } from "./crepePitchDetection";
import { disposeTensors } from "./onnxRuntime";
import { hzToMidi } from "./pitchMath";

const SAMPLE_RATE = 16_000;
const HOP = 256;
// Keep SwiftF0 v0.3.0's receptive field on both sides of each four-second
// block. Only the central frames count towards the track and progress.
const BLOCK_FRAMES = 250;
const LEFT_FRAMES = 11;
const LOOKAHEAD_FRAMES = 10;
const MIN_RMS = 0.004;
const MIN_CONFIDENCE = 0.5;
const SILENCE_PEAK = 0.001;
const MIN_FREQUENCY = 82;
const MAX_FREQUENCY = 1047;

type Progress = (done: number, total: number) => void;
type Prediction = { pitch: Float64Array; confidence: Float32Array };

export async function analyzeAudioDataWithSwiftF0(
  audioData: Float32Array,
  options: {
    sampleRate: number;
    onProgress?: Progress;
    onLoading?: (loading: boolean) => void;
  },
): Promise<AudioFileAnalysis> {
  const signal = await resampleAudioForPitchModel(
    audioData,
    options.sampleRate,
    SAMPLE_RATE,
  );
  if (!signal.length) throw new Error("SwiftF0で解析する音声がありません。");

  options.onLoading?.(true);
  const ort = await getComparisonRuntime("wasm");
  const session = await ort.InferenceSession.create(
    await loadComparisonModel("swiftf0"),
    { executionProviders: ["wasm"] },
  );
  const fmin = new ort.Tensor("float32", Float32Array.of(MIN_FREQUENCY), []);
  const fmax = new ort.Tensor("float32", Float32Array.of(MAX_FREQUENCY), []);

  async function predict(samples: Float32Array): Promise<Prediction> {
    const audio = new ort.Tensor("float32", samples, [1, samples.length]);
    let output: InferenceSession.ReturnType = {};
    try {
      output = await session.run({ audio, fmin, fmax });
      const pitch = output.pitch?.data;
      const confidence = output.confidence?.data;
      if (
        !(pitch instanceof Float64Array) ||
        !(confidence instanceof Float32Array)
      ) {
        throw new Error(
          "SwiftF0モデルから音程と信頼度を取得できませんでした。",
        );
      }
      return { pitch: pitch.slice(), confidence: confidence.slice() };
    } finally {
      disposeTensors(audio, ...Object.values(output));
    }
  }

  try {
    options.onLoading?.(false);
    const points = refineAudioPitchPoints(
      await estimateSwiftF0Points(signal, predict, options.onProgress),
    );
    return {
      points,
      summary: summarizeVoiceRange(
        points,
        audioData.length / options.sampleRate,
        HOP / SAMPLE_RATE,
      ),
    };
  } finally {
    disposeTensors(fmin, fmax);
    await session.release();
  }
}

export async function estimateSwiftF0Points(
  signal: Float32Array,
  predict: (samples: Float32Array) => Promise<Prediction>,
  onProgress?: Progress,
): Promise<AudioPitchPoint[]> {
  const total = Math.max(1, Math.floor(signal.length / HOP));
  const points: AudioPitchPoint[] = [];
  let previousPower = 0;
  onProgress?.(0, total);

  for (let start = 0; start < total; start += BLOCK_FRAMES) {
    const end = Math.min(start + BLOCK_FRAMES, total);
    const left = Math.max(0, start - LEFT_FRAMES);
    const samples = signal.subarray(
      left * HOP,
      end === total ? signal.length : (end + LOOKAHEAD_FRAMES) * HOP,
    );
    const { pitch, confidence } = await predict(samples);
    const expected = Math.max(1, Math.floor(samples.length / HOP));
    if (pitch.length !== expected || confidence.length !== expected) {
      throw new Error("SwiftF0の推定結果のフレーム数が音声と一致しません。");
    }

    for (let frame = start; frame < end; frame++) {
      // The model's silence gate uses one hop, but its RMS spans two hops
      // centered on the timestamp, including across block boundaries.
      let peak = 0;
      let power = 0;
      const stop = Math.min(signal.length, (frame + 1) * HOP);
      for (let i = frame * HOP; i < stop; i++) {
        peak = Math.max(peak, Math.abs(signal[i]));
        power += signal[i] * signal[i];
      }
      const volume = Math.sqrt((previousPower + power) / (2 * HOP));
      previousPower = power;
      const frequency = pitch[frame - left];
      const clarity = peak < SILENCE_PEAK ? 0 : confidence[frame - left];
      const accepted =
        volume >= MIN_RMS &&
        clarity >= MIN_CONFIDENCE &&
        frequency >= MIN_FREQUENCY &&
        frequency <= MAX_FREQUENCY;
      points.push({
        timeMs: frame * ((HOP * 1000) / SAMPLE_RATE),
        frequency: accepted ? frequency : null,
        midi: accepted ? hzToMidi(frequency) : null,
        clarity,
        volume,
      });
    }
    onProgress?.(end, total);
    if (end < total) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return points;
}
