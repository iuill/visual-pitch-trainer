import { describe, expect, spyOn, test } from "bun:test";
import { models, REVISIONS } from "@audio/neural-separate";
import { COMPARISON_MODELS, loadComparisonModel } from "./comparisonModels";

describe("comparison model downloads", () => {
  test("the separation weights match the installed presets", () => {
    for (const name of ["scnet", "mel-roformer"] as const) {
      const preset = models[name];
      expect(preset.sha256).toBe(COMPARISON_MODELS[name].sha256);
      expect(COMPARISON_MODELS[name].url).toBe(
        `https://huggingface.co/${preset.repo}/resolve/${REVISIONS[name]}/${preset.file}`,
      );
    }
  });

  test("rejects incomplete, oversized and altered model responses", async () => {
    const { bytes } = COMPARISON_MODELS.swiftf0;
    using request = spyOn(globalThis, "fetch");
    for (const [size, message] of [
      [bytes - 1, "不完全"],
      [bytes + 1, "ファイルサイズ"],
      [bytes, "SHA-256"],
    ] as const) {
      request.mockResolvedValueOnce(new Response(new Uint8Array(size)));
      await expect(loadComparisonModel("swiftf0")).rejects.toThrow(message);
    }
  });
});
