import { separateComparisonVocals } from "./comparisonSeparation";
import type { DecodedMediaAudio } from "./mediaAudioExtraction";

export type SeparationRequest = {
  audio: DecodedMediaAudio;
  model: "scnet" | "mel-roformer";
  device: "wasm" | "webgpu";
};

export type SeparationResponse =
  | { kind: "download"; percent: number }
  | { kind: "ready" }
  | { kind: "progress"; chunk: number; total: number }
  | { kind: "result"; audio: DecodedMediaAudio }
  | { kind: "error"; message: string };

function send(message: SeparationResponse, transfer: Transferable[] = []) {
  postMessage(message, { transfer });
}

// A dedicated worker per run keeps CPU inference off the UI thread and lets
// the browser reclaim the large WASM heap when the worker is terminated.
addEventListener(
  "message",
  async ({ data }: MessageEvent<SeparationRequest>) => {
    let lastPercent = -1;
    try {
      const audio = await separateComparisonVocals(
        data.audio,
        data.model,
        data.device,
        (chunk, total) => send({ kind: "progress", chunk, total }),
        (loaded, total) => {
          const percent = Math.floor((loaded * 100) / total);
          if (percent === lastPercent) return;
          lastPercent = percent;
          send({ kind: "download", percent });
        },
        () => send({ kind: "ready" }),
      );
      send(
        { kind: "result", audio },
        audio.channels.map((channel) => channel.buffer),
      );
    } catch (error) {
      send({
        kind: "error",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  },
);
