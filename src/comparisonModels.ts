// Only the development comparison page uses these remote weights.
export const COMPARISON_MODELS = {
  swiftf0: {
    label: "SwiftF0",
    url: "https://raw.githubusercontent.com/lars76/swift-f0/d1ba77fe5331310b778ebe126b6cb3656d41d24f/swift_f0/model.onnx",
    bytes: 135_090,
    sha256: "6385e8c2ebc3872e82c9ff5946228de44cd3be77a750ea53698b7dbfe94b0a22",
  },
  scnet: {
    label: "SCNet",
    url: "https://huggingface.co/audiojs/scnet/resolve/e71bcdb42bce1d62b7fae25ba90fcbcf90f73f46/scnet.int8.onnx",
    bytes: 12_900_277,
    sha256: "98228931494151762a1c4ab1ec7899a894b1f81fd4a509921a9d2f9bacc50845",
  },
  "mel-roformer": {
    label: "Mel-Band RoFormer",
    url: "https://huggingface.co/audiojs/mel-roformer/resolve/c1aba02c00a0bee852d6754fe6ede8164f90a4b3/mel-roformer.fp16.onnx",
    bytes: 464_050_097,
    sha256: "adcbbb826f12453fbb86652b503242d565a9c81cdef1bca2fe0e54752eba91ef",
  },
};

export async function loadComparisonModel(
  id: keyof typeof COMPARISON_MODELS,
  onDownload?: (loaded: number, total: number) => void,
) {
  const { label, url, bytes, sha256 } = COMPARISON_MODELS[id];
  if (!globalThis.crypto?.subtle) {
    throw new Error("モデルの検証には HTTPS または localhost が必要です。");
  }
  const response = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok || !response.body) {
    throw new Error(
      `${label} の取得に失敗しました（HTTP ${response.status}）。`,
    );
  }

  // Allocate once, particularly for the 464 MB Mel-Band RoFormer model.
  const data = new Uint8Array(bytes);
  const reader = response.body.getReader();
  let offset = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (offset + value.length > bytes) {
      await reader.cancel();
      throw new Error(`${label} のファイルサイズが想定を超えています。`);
    }
    data.set(value, offset);
    offset += value.length;
    onDownload?.(offset, bytes);
  }
  if (offset !== bytes) {
    throw new Error(`${label} のファイルが不完全です。再度お試しください。`);
  }
  const digest = await crypto.subtle.digest("SHA-256", data);
  const hash = Array.from(new Uint8Array(digest), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  if (hash !== sha256) {
    throw new Error(`${label} の SHA-256 が一致しません。推論を中止しました。`);
  }
  return data;
}
