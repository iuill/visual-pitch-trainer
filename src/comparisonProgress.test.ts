import { describe, expect, test } from "bun:test";
import { createComparisonProgress } from "./comparisonProgress";

describe("comparison timing", () => {
  test("counts feature extraction and inference separately from repeated loading events", () => {
    let now = 0;
    const progress = createComparisonProgress(
      () => {},
      () => now,
    );
    const pitch = { kind: "pitch", estimator: "rmvpe" } as const;
    progress.report({ ...pitch, progress: { phase: "extracting-features" } });
    now = 500;
    progress.report({ ...pitch, progress: { phase: "loading-runtime" } });
    now = 750;
    progress.report({ ...pitch, progress: { phase: "loading-model" } });
    now = 1500;
    progress.report({ ...pitch, progress: { phase: "analyzing" } });
    now = 2000;
    progress.report({ ...pitch, progress: { phase: "analyzing" } });
    now = 2200;
    expect(progress.formatTime()).toBe("読み込み 1.00秒 · 解析 1.20秒");
  });

  test("stops counting loading before the first separation chunk", () => {
    let now = 0;
    const progress = createComparisonProgress(
      () => {},
      () => now,
    );
    progress.report({ kind: "vocal", progress: { phase: "loading-runtime" } });
    now = 1200;
    progress.report({
      kind: "vocal",
      progress: { phase: "separating", progress: 0 },
    });
    now = 3350;
    expect(progress.formatTime()).toBe("読み込み 1.20秒 · 解析 2.15秒");
  });

  test("keeps separate measurements for model loading and pitchy", () => {
    let now = 0;
    const start = () =>
      createComparisonProgress(
        () => {},
        () => now,
      );
    const model = start();
    model.setLoading(true);
    now = 800;
    model.setLoading(false);
    now = 990;
    expect(model.formatTime()).toBe("読み込み 0.80秒 · 解析 0.19秒");

    const pitchy = start();
    now = 1020;
    expect(pitchy.formatTime()).toBe("読み込み 0.00秒 · 解析 0.03秒");
  });
});
