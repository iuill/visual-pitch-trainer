import {
  AUDIO_PITCH_ESTIMATORS,
  type AudioPitchEstimator,
  estimateAudioPitch,
  getEstimatorLabel,
} from "./audioAnalysisPipeline";
import { waitForPaint } from "./audioAnalysisProgress";
import { closeAudioContext, getAudioContext } from "./audioContext";
import {
  audioFileBaseName,
  downloadBlob,
  vocalDownloadName,
} from "./audioDownloads";
import { formatMidiRange, getVoiceCoverage } from "./audioFileAnalysis";
import { audioRangeGraphWidth, renderAudioRangeGraph } from "./audioRangeGraph";
import {
  type ComparisonVocalModel,
  extractForComparison,
  isWorkerPreset,
  vocalChoice,
  vocalLabel,
} from "./comparisonExtraction";
import { COMPARISON_MODELS } from "./comparisonModels";
import { createComparisonProgress } from "./comparisonProgress";
import { preferredScrollBehavior, queryElement } from "./dom";
import { getGraphTheme } from "./graphCanvas";
import {
  createMp3BlobFromDecodedAudio,
  type DecodedMediaAudio,
  decodeMediaAudio,
  mixChannelsToMono,
} from "./mediaAudioExtraction";
import { getWebGpuSupportMessage } from "./onnxRuntime";
import { analyzeAudioDataWithSwiftF0 } from "./swiftF0PitchDetection";
import {
  getVocalSeparationSupportMessage,
  VOCAL_SEPARATION_MODELS,
  type VocalSeparationModelId,
} from "./vocalSeparation";
import "../styles/comparison.css";

const COMPARISON_PNG_BACKGROUND = "#f7faf8";
type PitchModel = AudioPitchEstimator | "swiftf0";

const elements = {
  controls: queryElement<HTMLFieldSetElement>("#comparisonControls"),
  file: queryElement<HTMLInputElement>("#comparisonFile"),
  duration: queryElement<HTMLSelectElement>("#comparisonDuration"),
  vocalModel: queryElement<HTMLSelectElement>("#comparisonVocalModel"),
  pitchOptions: queryElement<HTMLFieldSetElement>("#pitchOptions"),
  vocalOptions: queryElement<HTMLFieldSetElement>("#vocalOptions"),
  pitch: queryElement<HTMLButtonElement>("#comparePitch"),
  vocals: queryElement<HTMLButtonElement>("#compareVocals"),
  status: queryElement<HTMLElement>("#comparisonStatus"),
  support: queryElement<HTMLElement>("#comparisonSupport"),
  results: queryElement<HTMLUListElement>("#comparisonResults"),
  preview: queryElement<HTMLElement>("#comparisonPreview"),
  stop: queryElement<HTMLButtonElement>("#stopComparison"),
};

const existingVocalModels = (
  Object.keys(VOCAL_SEPARATION_MODELS) as VocalSeparationModelId[]
).filter((id) => VOCAL_SEPARATION_MODELS[id].isAvailableInBuild);

const vocalModels: ComparisonVocalModel[] = [
  "scnet",
  ...existingVocalModels,
  "mel-roformer",
  "mel-roformer-cpu",
];
const pitchModels: PitchModel[] = ["swiftf0", ...AUDIO_PITCH_ESTIMATORS];
const gpuMessage = getWebGpuSupportMessage("GPUモデルの実行");
const separationMessage = getVocalSeparationSupportMessage();
const resultUrls: string[] = [];
let activeExtraction: AbortController | undefined;

function pitchLabel(id: PitchModel) {
  return id === "swiftf0"
    ? COMPARISON_MODELS.swiftf0.label
    : getEstimatorLabel(id);
}

function addChoice(
  group: HTMLFieldSetElement,
  id: string,
  text: string,
  enabled: boolean,
  checked: boolean,
) {
  const input = document.createElement("input");
  input.type = "checkbox";
  input.value = id;
  input.disabled = !enabled;
  input.checked = enabled && checked;
  const label = document.createElement("label");
  label.append(input, text);
  group.append(label);
  return input;
}

const pitchChoices = pitchModels.map((id) => {
  const cpu = id === "pitchy" || id === "swiftf0";
  const hint = id === "swiftf0" ? "CPU・135 KB" : cpu ? "CPU" : "WebGPU";
  return {
    id,
    input: addChoice(
      elements.pitchOptions,
      id,
      `${pitchLabel(id)}（${hint}）`,
      cpu || !gpuMessage,
      cpu,
    ),
  };
});

elements.vocalModel.add(new Option("抽出せずに比較", ""));
const vocalChoices = vocalModels.map((id) => {
  const { text, enabled } = vocalChoice(id, !gpuMessage, !separationMessage);
  const option = new Option(text, id);
  option.disabled = !enabled;
  elements.vocalModel.add(option);
  return {
    id,
    input: addChoice(elements.vocalOptions, id, text, enabled, id === "scnet"),
  };
});
if (gpuMessage || separationMessage) {
  elements.support.hidden = false;
  elements.support.textContent =
    gpuMessage ||
    `この配信環境では ${existingVocalModels.map(vocalLabel).join(" / ")} を使えません。ボーカル抽出には SCNet または Mel-Band RoFormer を選んでください。`;
}

function selected<T>(choices: { id: T; input: HTMLInputElement }[]) {
  return choices
    .filter(({ input }) => input.checked && !input.disabled)
    .map(({ id }) => id);
}

function updateButtons() {
  const noFile = !elements.file.files?.length;
  elements.pitch.disabled = noFile || !selected(pitchChoices).length;
  elements.vocals.disabled = noFile || !selected(vocalChoices).length;
}

function clearResults() {
  for (const url of resultUrls) URL.revokeObjectURL(url);
  resultUrls.length = 0;
  for (const audio of elements.results.querySelectorAll("audio")) audio.pause();
  elements.results.replaceChildren();
  elements.preview.replaceChildren();
}

elements.controls.addEventListener("change", updateButtons);
elements.file.addEventListener("change", () => {
  clearResults();
  status(
    elements.file.files?.length
      ? "比較するモデルを選んで実行してください。"
      : "音源または動画を選んでください。",
  );
});
elements.pitch.addEventListener("click", () => void runComparison("pitch"));
elements.vocals.addEventListener("click", () => void runComparison("vocals"));
elements.stop.addEventListener("click", () => activeExtraction?.abort());
window.addEventListener("pagehide", (event) => {
  if (!event.persisted) {
    activeExtraction?.abort();
    clearResults();
    closeAudioContext();
  }
});

function status(message: string) {
  elements.status.textContent = message;
}

function result(message: string) {
  const item = document.createElement("li");
  item.textContent = message;
  elements.results.append(item);
  return item;
}

function resultUrl(blob: Blob) {
  const url = URL.createObjectURL(blob);
  resultUrls.push(url);
  return url;
}

function failure(error: unknown) {
  console.error(error);
  return error instanceof Error ? error.message : "比較に失敗しました。";
}

async function runComparison(kind: "pitch" | "vocals") {
  const file = elements.file.files?.[0];
  if (!file || elements.controls.disabled) return;
  clearResults();
  elements.controls.disabled = true;
  const vocalModel = vocalModels.find((id) => id === elements.vocalModel.value);
  try {
    status("比較用の音源を読み込んでいます。");
    elements.status.scrollIntoView({
      block: "nearest",
      behavior: preferredScrollBehavior(),
    });
    await waitForPaint();
    const audio = await decodeMediaAudio(file, getAudioContext());
    const seconds = Number(elements.duration.value);
    if (seconds && audio.durationSec > seconds) {
      audio.channels = audio.channels.map((channel) =>
        channel.slice(0, seconds * audio.sampleRate),
      );
      audio.durationSec = seconds;
    }
    result(
      `${file.name} · ${audio.durationSec.toFixed(1)}秒 · 読み込みにはモデルの取得と初期化、解析には音声の前後処理を含みます。`,
    );
    if (kind === "pitch") {
      await comparePitch(file, audio, vocalModel);
    } else {
      await compareVocals(file, audio);
    }
  } catch (error) {
    status(
      error instanceof DOMException && error.name === "AbortError"
        ? "抽出を中止しました。"
        : failure(error),
    );
  } finally {
    elements.controls.disabled = false;
  }
}

async function extract(audio: DecodedMediaAudio, model: ComparisonVocalModel) {
  activeExtraction = new AbortController();
  elements.stop.hidden = !isWorkerPreset(model);
  try {
    const progress = createComparisonProgress(status);
    const vocals = await extractForComparison(
      audio,
      model,
      progress,
      activeExtraction.signal,
    );
    return { vocals, time: progress.formatTime() };
  } finally {
    activeExtraction = undefined;
    elements.stop.hidden = true;
  }
}

async function comparePitch(
  file: File,
  source: DecodedMediaAudio,
  vocalModel: ComparisonVocalModel | undefined,
) {
  let audio = source;
  if (vocalModel) {
    const { vocals, time } = await extract(source, vocalModel);
    audio = vocals;
    result(`${vocalLabel(vocalModel)} で抽出 · ${time}`);
  }
  const mono = mixChannelsToMono(audio.channels);
  const estimators = selected(pitchChoices);
  const width = audioRangeGraphWidth(mono.length / audio.sampleRate, 960);
  const graphHeight = 260;
  const titleHeight = 52;
  const rowHeight = graphHeight + titleHeight;

  const combined = createCanvas(width, rowHeight * estimators.length);
  const graph = createCanvas(width, graphHeight);
  combined.fillStyle = COMPARISON_PNG_BACKGROUND;
  combined.fillRect(0, 0, combined.canvas.width, combined.canvas.height);

  let completed = 0;
  for (const [index, estimator] of estimators.entries()) {
    const label = pitchLabel(estimator);
    status(`${label}の比較用グラフを作成しています。`);
    await waitForPaint();
    const top = index * rowHeight;
    combined.fillStyle = getGraphTheme().text;
    combined.font = "18px system-ui, sans-serif";
    try {
      const progress = createComparisonProgress(status);
      const analysis =
        estimator === "swiftf0"
          ? await analyzeAudioDataWithSwiftF0(mono, {
              sampleRate: audio.sampleRate,
              onLoading: progress.setLoading,
              onProgress: (done, total) =>
                status(
                  `SwiftF0 で推定中（${Math.floor((done / total) * 100)}%）`,
                ),
            })
          : await estimateAudioPitch(
              estimator,
              mono,
              audio.sampleRate,
              progress.report,
            );
      const time = progress.formatTime();
      const { summary } = analysis;
      const range = formatMidiRange(
        summary.robustLowestMidi,
        summary.robustHighestMidi,
      );
      const line = `${label} · 推定声域 ${range} · 検出率 ${(getVoiceCoverage(summary) * 100).toFixed(1)}% · ${time}`;
      renderAudioRangeGraph(graph, {
        analysis,
        durationSec: summary.durationSec,
        pixelRatio: 1,
      });
      combined.fillText(line, 18, top + 32, width - 36);
      combined.drawImage(graph.canvas, 0, top + titleHeight);
      result(line);
      completed++;
    } catch (error) {
      result(`${label} · 失敗 · ${failure(error)}`);
      combined.fillText(`${label} · 推定失敗`, 18, top + 32);
    }
  }

  if (!completed) throw new Error("選んだモデルで音程を推定できませんでした。");
  const blob = await new Promise<Blob>((resolve, reject) => {
    combined.canvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error("グラフPNGを作成できませんでした。"));
    }, "image/png");
  });
  const preview = new Image();
  preview.alt =
    "モデルごとの声の高さの推移。推定声域と検出率は上の一覧で確認できます。";
  preview.src = resultUrl(blob);
  elements.preview.append(preview);
  downloadBlob(
    blob,
    `${audioFileBaseName(file)}-${vocalModel ?? "original"}-comparison.png`,
  );
  status(
    `ピッチ推定 ${completed} / ${estimators.length} 件成功。比較PNGを出力しました。`,
  );
}

async function compareVocals(file: File, audio: DecodedMediaAudio) {
  const models = selected(vocalChoices);
  let completed = 0;
  for (const id of models) {
    const label = vocalLabel(id);
    try {
      status(`${label}でボーカルを抽出しています。`);
      await waitForPaint();
      const { vocals, time } = await extract(audio, id);
      status(`${label}の抽出ボーカルをMP3に変換しています。`);
      const blob = await createMp3BlobFromDecodedAudio(vocals);
      const name = vocalDownloadName(file, id);
      downloadBlob(blob, name);
      const item = result(`${label} · ${time} · `);
      const link = document.createElement("a");
      link.href = resultUrl(blob);
      link.download = name;
      link.textContent = "MP3を保存";
      const player = document.createElement("audio");
      player.src = link.href;
      player.controls = true;
      player.setAttribute("aria-label", `${label} の抽出ボーカル`);
      item.append(link, player);
      completed++;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError")
        throw error;
      result(`${label} · 失敗 · ${failure(error)}`);
    }
  }
  status(`ボーカル抽出・MP3出力 ${completed} / ${models.length} 件成功。`);
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("比較用グラフを作成できませんでした。");
  return context;
}
