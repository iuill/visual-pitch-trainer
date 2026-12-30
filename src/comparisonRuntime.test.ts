import { describe, expect, test } from "bun:test";
import { comparisonThreadCount } from "./comparisonRuntime";

describe("comparison runtime threads", () => {
  test("uses up to four CPU threads on isolated pages and workers", () => {
    expect(comparisonThreadCount("wasm", 0, true, true)).toBe(1);
    expect(comparisonThreadCount("wasm", 2, true, true)).toBe(2);
    expect(comparisonThreadCount("wasm", 8, true, true)).toBe(4);
  });

  test("requires both isolation and shared memory for CPU threading", () => {
    expect(comparisonThreadCount("wasm", 8, false, true)).toBe(1);
    expect(comparisonThreadCount("wasm", 8, true, false)).toBe(1);
  });

  test("keeps WebGPU on one thread", () => {
    expect(comparisonThreadCount("webgpu", 8, true, true)).toBe(1);
  });
});
