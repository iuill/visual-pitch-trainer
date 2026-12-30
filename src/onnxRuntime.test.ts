import { describe, expect, test } from "bun:test";
import { onnxRuntimeWasmPaths } from "./onnxRuntime";

describe("ONNX Runtime Web worker modules", () => {
  test("pairs each threaded runtime with its standalone module", () => {
    for (const [device, name] of [
      ["wasm", "ort-wasm-simd-threaded"],
      ["webgpu", "ort-wasm-simd-threaded.asyncify"],
    ] as const) {
      const paths = onnxRuntimeWasmPaths(device, 2);
      expect(paths.wasm).toEndWith(`/${name}.wasm`);
      expect(paths.mjs).toEndWith(`/${name}.mjs`);
    }
  });

  test("keeps the embedded module for a single thread", () => {
    expect(onnxRuntimeWasmPaths("wasm", 1).mjs).toBeUndefined();
    expect(onnxRuntimeWasmPaths("webgpu", 1).mjs).toBeUndefined();
  });
});
