import { describe, expect, mock, spyOn, test } from "bun:test";
import * as neural from "@audio/neural-separate";
import { Tensor } from "onnxruntime-web";
import * as models from "./comparisonModels";
import * as runtime from "./comparisonRuntime";
import { separateComparisonVocals } from "./comparisonSeparation";

describe("comparison vocal separation", () => {
  for (const [model, device, sources] of [
    ["scnet", "wasm", 4],
    ["mel-roformer", "webgpu", 1],
    ["mel-roformer", "wasm", 1],
  ] as const) {
    test(`${model} on ${device} extracts vocals and frees the session and tensors`, async () => {
      // Exercise the real preset with short segments and no Node model cache.
      const separate = neural.default;
      using _preset = spyOn(neural, "default").mockImplementation(
        (audio, opts) =>
          separate(audio, {
            ...opts,
            weights: "memory://test",
            segment: 64,
            n: 16,
            hop: 4,
            frames: 17,
          }),
      );
      const bytes = new Uint8Array([1]);
      using load = spyOn(models, "loadComparisonModel").mockResolvedValue(
        bytes,
      );
      const release = mock(async () => {});
      const tensors: Tensor[] = [];
      const run = mock(async ({ mix }: { mix: Tensor }) => {
        // The vocals are the last source in both graphs.
        const input = mix.data as Float32Array;
        const data = new Float32Array(input.length * sources);
        data.set(input, data.length - input.length);
        const output = new Tensor("float32", data, [1, 4 * sources, 9, 17]);
        tensors.push(mix, output);
        return { stems: output };
      });
      const create = mock(async () => ({
        inputNames: ["mix"],
        outputNames: ["stems"],
        run,
        release,
      }));
      using getRuntime = spyOn(
        runtime,
        "getComparisonRuntime",
      ).mockResolvedValue({
        Tensor,
        InferenceSession: { create },
      } as unknown as Awaited<ReturnType<typeof runtime.getComparisonRuntime>>);
      const left = Float32Array.of(1, -1, 0, 0);
      const right = Float32Array.of(0, 0, -1, 1);
      const audio = {
        sampleRate: 44_100,
        source: "web-audio" as const,
        durationSec: left.length / 44_100,
        channels: sources === 1 ? [left] : [left, right, left],
      };
      const progress = mock();
      const download = mock();
      const ready = mock(() => {
        expect(create).toHaveBeenCalledTimes(1);
        expect(run).not.toHaveBeenCalled();
      });
      const result = await separateComparisonVocals(
        audio,
        model,
        device,
        progress,
        download,
        ready,
      );

      expect(load).toHaveBeenCalledWith(model, download);
      expect(getRuntime).toHaveBeenCalledWith(device);
      expect(create).toHaveBeenCalledWith(
        bytes,
        expect.objectContaining({ executionProviders: [device] }),
      );
      expect(progress).toHaveBeenCalledWith(1, 1);
      expect(ready).toHaveBeenCalledTimes(1);
      expect(result.channels).toHaveLength(2);
      expect(result.channels[0][0]).toBeCloseTo(1);
      expect(result.channels[1][2]).toBeCloseTo(sources === 1 ? 0 : -1);
      expect(release).toHaveBeenCalledTimes(1);
      expect(tensors.map((t) => t.location)).toEqual(["none", "none"]);

      run.mockRejectedValueOnce(new Error("inference failed"));
      await expect(
        separateComparisonVocals(audio, model, device, progress),
      ).rejects.toThrow("inference failed");
      expect(release).toHaveBeenCalledTimes(2);
      expect(run.mock.calls[1][0].mix.location).toBe("none");
    });
  }
});
