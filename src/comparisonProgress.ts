import type { AudioAnalysisProgress } from "./audioAnalysisPipeline";
import { createAudioAnalysisReporter } from "./audioAnalysisProgress";

export type ComparisonProgress = ReturnType<typeof createComparisonProgress>;

export function createComparisonProgress(
  status: (message: string) => void,
  now = () => performance.now(),
) {
  const report = createAudioAnalysisReporter(status);
  const start = now();
  let loadingStart: number | undefined;
  let loadingMs = 0;

  // Feature extraction can precede loading. Repeated download events belong
  // to the same interval as runtime and session initialization.
  function setLoading(loading: boolean) {
    if (loading) {
      loadingStart ??= now();
    } else if (loadingStart !== undefined) {
      loadingMs += now() - loadingStart;
      loadingStart = undefined;
    }
  }

  return {
    status,
    setLoading,
    report(event: AudioAnalysisProgress) {
      if (event.kind === "pitch" || event.kind === "vocal") {
        const { phase } = event.progress;
        setLoading(phase === "loading-runtime" || phase === "loading-model");
      }
      report(event);
    },
    formatTime() {
      const analysisMs = now() - start - loadingMs;
      return `読み込み ${(loadingMs / 1000).toFixed(2)}秒 · 解析 ${(analysisMs / 1000).toFixed(2)}秒`;
    },
  };
}
