// Vite serves the matching local binaries to the development page and its worker.

import gpuWasm from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";
import cpuWasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";

export async function getComparisonRuntime(device: "wasm" | "webgpu") {
  const ort =
    device === "wasm"
      ? await import("onnxruntime-web/wasm")
      : await import("onnxruntime-web/webgpu");
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = {
    wasm: new URL(device === "wasm" ? cpuWasm : gpuWasm, import.meta.url).href,
  };
  return ort;
}
