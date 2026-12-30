import gpuWasm from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";
import cpuWasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import { onnxRuntimeWasmPaths } from "./onnxRuntime";

type ComparisonDevice = "wasm" | "webgpu";

export function comparisonThreadCount(
  device: ComparisonDevice,
  hardwareConcurrency = navigator.hardwareConcurrency,
  isolated = globalThis.crossOriginIsolated,
  sharedMemory = typeof SharedArrayBuffer !== "undefined",
) {
  if (device !== "wasm" || !isolated || !sharedMemory) return 1;
  return Math.max(1, Math.min(4, hardwareConcurrency || 1));
}

export async function getComparisonRuntime(device: ComparisonDevice) {
  const ort =
    device === "wasm"
      ? await import("onnxruntime-web/wasm")
      : await import("onnxruntime-web/webgpu");
  const numThreads = comparisonThreadCount(device);
  ort.env.wasm.numThreads = numThreads;
  ort.env.wasm.wasmPaths = import.meta.env.DEV
    ? {
        wasm: new URL(device === "wasm" ? cpuWasm : gpuWasm, import.meta.url)
          .href,
      }
    : onnxRuntimeWasmPaths(device, numThreads);
  return ort;
}
