import { describe, expect, test } from "bun:test";
import { estimateSwiftF0Points } from "./swiftF0PitchDetection";

const HOP = 256;

describe("SwiftF0 pitch detection", () => {
  test("keeps context for inference but reports each frame just once", async () => {
    const signal = new Float32Array(503 * HOP + 17);
    for (let i = 0; i < signal.length; i++) {
      signal[i] = (100 + Math.floor(i / HOP)) / 1024;
    }
    const windows: number[][] = [];
    const progress: number[][] = [];
    const points = await estimateSwiftF0Points(
      signal,
      async (samples) => {
        const count = Math.floor(samples.length / HOP);
        windows.push([samples.byteOffset / 4 / HOP, samples.length]);
        return {
          pitch: Float64Array.from(
            { length: count },
            (_, i) => samples[i * HOP] * 1024,
          ),
          confidence: new Float32Array(count).fill(1),
        };
      },
      (done, total) => progress.push([done, total]),
    );

    expect(windows).toEqual([
      [0, 260 * HOP],
      [239, (503 - 239) * HOP + 17],
      [489, 14 * HOP + 17],
    ]);
    expect(progress).toEqual([
      [0, 503],
      [250, 503],
      [500, 503],
      [503, 503],
    ]);
    expect(points).toHaveLength(503);
    expect(
      points.every((p, i) => p.timeMs === i * 16 && p.frequency === 100 + i),
    ).toBe(true);
    expect(points[250].volume).toBeCloseTo(
      Math.hypot(349, 350) / 1024 / Math.SQRT2,
    );
  });

  test("rejects silence after a loud hop, quiet signals, uncertain and out-of-range pitches", async () => {
    const signal = new Float32Array(7 * HOP).fill(0.2);
    signal.fill(0, HOP, 2 * HOP);
    signal.fill(0.002, 2 * HOP, 3 * HOP);
    const points = await estimateSwiftF0Points(signal, async () => ({
      pitch: Float64Array.of(440, 440, 440, 440, 81, 1048, 220),
      confidence: Float32Array.of(0.5, 1, 1, 0.49, 1, 1, 1),
    }));

    expect(points.map((point) => point.midi)).toEqual([
      69,
      null,
      null,
      null,
      null,
      null,
      57,
    ]);
    expect(points[1].volume).toBeGreaterThan(0.1);
    expect(points[1].clarity).toBe(0);
  });

  test("handles less than one hop and rejects inconsistent model output", async () => {
    const signal = new Float32Array(32);
    const points = await estimateSwiftF0Points(signal, async () => ({
      pitch: Float64Array.of(220),
      confidence: Float32Array.of(1),
    }));
    expect(points).toEqual([
      { timeMs: 0, frequency: null, midi: null, clarity: 0, volume: 0 },
    ]);

    await expect(
      estimateSwiftF0Points(signal, async () => ({
        pitch: Float64Array.of(220),
        confidence: new Float32Array(),
      })),
    ).rejects.toThrow("フレーム数");
  });
});
