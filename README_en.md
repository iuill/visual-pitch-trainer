# Visual Pitch Trainer

[![HTML](https://img.shields.io/badge/HTML-5-E34F26?logo=html5&logoColor=white)](https://developer.mozilla.org/docs/Web/HTML)
[![CSS](https://img.shields.io/badge/CSS-3-1572B6?logo=css&logoColor=white)](https://developer.mozilla.org/docs/Web/CSS)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0.2-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.4.4-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Bun](https://img.shields.io/badge/Bun-1.4.5-000000?logo=bun&logoColor=white)](https://bun.sh/)

A web app that visually supports vocal pitch practice and vocal-range checks for people who are deaf or hard of hearing.

The app analyzes the user's voice through the microphone in real time while practicing against a reference tone such as Do-Re-Mi, then displays the pitch difference from the target note and the pitch movement over time. It can also estimate voice-like pitch ranges from local audio or video files, and in WebGPU-capable browsers it can run vocal extraction in the browser before estimating the range of a mixed song.

## Goals

- Help users understand pitch through visual feedback
- Support vocal practice with a reference tone
- Show pitch movement in real time while the user is vocalizing
- Help users check voice-like ranges from audio or video files for song selection and review
- Support playback and saving of vocals extracted from mixed songs
- Work in desktop, tablet, and smartphone browsers

## Basic Approach

Visual Pitch Trainer is a static web app that runs without an application server.

Audio analysis, reference tone playback, vocal extraction, pitch estimation, graph rendering, and practice feedback all run inside the browser. This keeps latency low and avoids sending microphone input or local audio files to a server.

The UI uses Google Fonts. The browser loads WASM files and models as needed for audio analysis and MP3 export. The GitHub Pages build includes the RMVPE and CREPE models. Microphone input, local audio files, extracted vocals, and analyzed pitch data are not sent to external services.

```text
Browser
  ├─ Web Audio API
  ├─ Reference Tone Playback
  ├─ Microphone Input
  ├─ Pitch Detection
  ├─ Realtime Visualization
  └─ Practice Summary
```

## Main Features

On narrow screens, you can stop single-note practice, melody practice, and the voice range check from the bottom of the screen while viewing the graph.

Switch modes using the top menu. Single-note practice opens shared settings directly, and rhythm practice opens its own settings. In melody practice and games, open settings and switch between the mode-specific tab and the Shared tab in the same dialog. The voice range check offers a microphone settings dialog with the shared microphone and sensitivity controls.

The shared range, instrument, volume, microphone and tolerance settings apply immediately to single-note practice, melody practice and games. The practice screens show the current range, instrument, volume and tolerance. The default instrument is piano. Choose single-note targets on the practice screen. Use the Melody tab to change the melody or note duration. Audio range analysis has its own controls. Switching views stops playback and releases the microphone while retaining audio analysis results and melody review.

- Select and play reference tones across one chromatic octave
- Choose vocal ranges with voice range guides: C3-C4 / C4-C5 / C5-C6
- Adjust reference tone volume
- Detect the current pitch from microphone input
- Display the pitch difference from the target note in real time
- Show whether the voice is high, low, or in tune using visual feedback
- Display pitch movement over time in a graph
- Show volume, detection confidence, continuous in-range time, and a practice summary
- Estimate a rough vocal range from local audio or video files
- Extract vocals before analysis in WebGPU-capable browsers
- Save extracted vocals as an MP3 file
- Estimate audio-file pitch with RMVPE / CREPE ONNX models in WebGPU-capable browsers
- [Compare audio analysis models](#compare-audio-analysis-models) and export SwiftF0, pitchy, CREPE and RMVPE pitch graphs in one PNG
- Play either the analyzed audio file or a separately selected playback audio file while following the current position on the vocal range graph
- Responsive UI for desktop, tablet, and smartphone browsers

## Rhythm Practice

Keep the beat with your foot and tap the screen or press Space, F, or J as notes reach the judgment line. The course has 36 steps. The first practice chapter has 11 arrangements, and the second adds five original pieces, including a 180 BPM symphonic rock ballad, that run for three to four minutes each. You can preview and practice each original piece in full or by section. You can also review each tap, calibrate timing, and save your progress in the browser. See the [design notes](docs/design.md#リズム練習) for the practice flow and scoring rules.

You can also tap with a standard gamepad using A, B, X, or Y on an Xbox controller. Choose 「リズム練習の設定を開く」 to open rhythm practice settings, then enable 「足レーンも判定する」 to score foot taps. You can use the on-screen foot button or map a foot controller to the K key or to LB, RB, LT, or RT on a standard gamepad.

Chapter 2 starts with a 4/4 review, introduces 2/4 and 3/4, and ends with a 150 BPM challenge in 4/4.

Chapter 3, Within the Beat, covers offbeats and runs of eighth notes. It includes notes held across the beat in 3/4 and a 130 BPM offbeat challenge in 4/4. The last two steps return to 60 BPM in 4/4 and teach three evenly spaced taps per beat with triplets and four with sixteenth notes. The last step also practices the dotted-eighth and sixteenth note pair used in the next chapter.

## Voice Range Check

Sustain comfortable low and high notes to view the confirmed range in solfege, scientific and karaoke notation alongside a pitch graph. After stopping, individual incorrect notes can be removed. The hold duration is provisional; real-voice and iOS evaluation is still pending. See the [implementation notes](docs/implementation-notes.md#自分の声域チェック) for notation and detection details.

## PWA and Offline Use

On HTTPS, use a supported browser's install or home-screen menu. The basic app and the comparison page open offline after initial online preparation. The app does not precache models or WASM files, so analysis may still require a connection. Used reference recordings remain cached across app updates while the audio assets are unchanged. Chromium behavior is tested. Actual OS installation and iOS devices are unverified.

Updates never reload an active practice. Close all app tabs/windows and reopen to apply an available update. Test production behavior with `bun run build` and `bun run preview`; see the [implementation notes](docs/implementation-notes.md#pwa) for cache scope and limits.

## Documentation

- [Design](docs/design.md) (Japanese)
- [Implementation notes](docs/implementation-notes.md) (Japanese)

## Local Development

This app is built with Bun + Vite + TypeScript. After a production build, it can be served as a static web app using only the generated `dist/` directory.

### Dev Container

The development service is configured with Docker Compose. Install Docker Compose on the host, open this repository in VS Code, and run `Dev Containers: Reopen in Container`.

The Debian Bookworm container includes Node.js 26 LTS, Bun, GitHub CLI (`gh`), and uv. The expected Bun version is defined in `.bun-version` and the `packageManager` field in `package.json`.

GitHub CLI shares the host's `~/.config/gh` read-write at `/home/node/.config/gh`, which is set as `GH_CONFIG_DIR`. Sign in with `gh auth login` on the host before starting the container. The container uses the same GitHub authentication as the host.

Codex CLI uses the host's standalone installation. Before starting the container, make sure `~/.codex/packages/standalone/current/bin/codex` is executable on the host and sign in with `codex login`. Container initialization checks that the host installation exists and can run.

The entire `~/.codex/packages/standalone` directory is mounted read-only at the same path, and `.devcontainer/bin/codex` runs `HOST_CODEX_BIN`. Codex is not installed separately inside the container; it uses host updates. The host's `~/.codex/auth.json` is shared read-write at `/home/node/.codex/auth.json`. Configuration and conversation history are not shared.

If `dc` is installed on the host, run `dc codex` from the root of this checkout. Run `dc rebuild codex` to apply these settings to an existing container. The host must run Linux compatible with the container's `linux/amd64` platform.

If a development container created before the Compose migration is running, stop it before the first rebuild to free host port `35173`.

This repository is set up with Codex as the AI coding agent used during development. Repository-specific agent instructions are documented in `AGENTS.md`, and Codex Agent Skills are placed under `.agents/skills/`.

Dependencies are managed with Bun. If a lockfile exists, run `bun install --frozen-lockfile`; otherwise run `bun install`.

`minimumReleaseAge = 1209600` in `bunfig.toml` limits dependency updates and new resolutions to versions published at least 14 days ago. Use `bun update` for updates and check compatibility before major upgrades. Explicit version pins and existing lockfiles can bypass the age filter, so verify publication dates for transitive dependencies as well when updating.

Start the Vite development server with:

```sh
bun run dev
```

In the Dev Container, the Vite development server runs on port 5173 inside the container and is available from the host at `http://localhost:35173/`. Docker binds the host port to `127.0.0.1`. The Vite dev server and `bun run preview` return Cross-Origin-Opener-Policy / Cross-Origin-Embedder-Policy headers required by browser-based vocal extraction.

Basic verification commands:

```sh
bun run lint
bun run test
bun run typecheck
bun run build
```

To publish the app without a server, configure GitHub Pages or Cloudflare Pages to serve the `dist/` directory. If you want RMVPE / CREPE to work in a manually served `dist/` build or on Cloudflare Pages, run `bun run download:pitch-models` before building so the ONNX models are placed under `public/models/`. The GitHub Pages deployment workflow downloads those models automatically and includes them in the Pages artifact.

### CI

GitHub Actions runs CI for:

- Pushes to `main`
- Pushes to SemVer tags such as `v1.2.3`
- Pull requests
- Manual runs through `workflow_dispatch`

CI uses the Bun version from `.bun-version`, installs dependencies from the lockfile, and runs:

```sh
bun run lint
bun run test
bun run typecheck
bun run build
```

On pushes to `main` or SemVer tags, the app is deployed to GitHub Pages after verification passes. For the first deployment, set the GitHub Pages Build and deployment source to `GitHub Actions` in the repository settings.

The deployed app shows a build version and short commit hash in the footer. Regular GitHub Pages deployments display `Version v0.2 · Build N (commit hash)` and read `N` from `GITHUB_RUN_NUMBER`. `N` is the CI workflow run number and may include gaps from pull requests or manual runs. Tag deployments display the SemVer tag name, such as `v1.2.3`.

To update Pages manually, select Actions → `Deploy Pages` → `Run workflow` on `main`. It audits dependencies, runs lint, tests and typechecking, downloads models, builds and deploys. Other branches are skipped. Manual `CI` runs only verify the app.

Version run numbers are scoped to each workflow and may overlap or go backwards between automatic and manual deployments. Use the commit hash to identify the code.

### Melody Practice

The dedicated melody graph shows the whole reference as stepped bars before practice starts. Green bars/bands show the reference, a blue line shows microphone pitch, and a black dashed line marks the current position. Pitch bounds and timeline cover one lap. The voice trace resets each lap, retaining the whole current lap even beyond 12 seconds. Stopping preserves that lap for review. Long melodies scroll horizontally and follow playback; after finishing, scroll freely to review. A collapsible text list provides the note sequence.

Melody Practice defaults to a two-tone scale (do–re). Its settings also offer three-tone and five-tone scales, ascending and descending major scales, do–mi–sol–mi–do, chromatic scales, and custom sequences.

The three-tone scale loops do–re–mi–re, and the five-tone scale loops do–re–mi–fa–sol–fa–mi–re. Both return to do at the start of the next lap.

The two-, three-, and five-tone scales use the shared range by default. To practice across octave boundaries, choose a custom practice range on the Melody tab and set the lowest and highest notes, such as A2 and A4. The picker lists white-key notes and shows solfege with octave, scientific pitch, and karaoke notation together. The browser saves this choice for the three tone-scale exercises. Each scale starts on the lowest scale note in its range. Move the starting note up or down by one scale step on the practice screen. Random mode is off by default. Turning it on returns the starting note to the bottom of the scale. Press **Next pattern** to change the intervals or directions between notes. Each move can go up or down by up to one, two, or three scale steps, depending on the setting. Three- and five-tone patterns retrace their notes on the way back to the start. Every note stays within the selected practice range. The up and down buttons and **Next pattern** also work during practice. The queued pattern or starting note appears with its lap, and playback, the graph, and scoring switch together at the start of that lap. A change made during the countdown applies to the first lap. The tone-scale graph uses the selected range so each pitch stays at the same height across changes.

For a custom sequence, enter 2–32 Japanese solfege tokens separated by spaces, including sharps such as ド# and upper do (高ド). Notes stay within the selected voice range and have equal durations. Rests and per-note rhythms are unsupported.

After microphone permission and instrument loading, prepare during a three-second visual countdown, then sing with reference audio and live pitch feedback. The melody loops until stopped, without further countdowns or breaks. Each note lasts 0.5 seconds or 1–5 seconds (default 2) for both playback and singing. Only the first 0.4 seconds of each lap are excluded from scoring. Later note changes are scored immediately. After stopping, per-note results aggregate all laps, including a partial final lap: in-tune time, percentage of practiced assessment time (including silence/undetected input), and detected-pitch time. If the starting note changed during practice, results are shown for each section. Notes with no assessment time show “—”.

Use headphones: reference audio leaking into the microphone can be scored as singing. Training effectiveness for people with hearing loss has not been evaluated. Cancellation, target/range/instrument changes, or leaving the tab stop playback and the microphone.

### Reference Instruments

In Shared Settings, select an instrument and press **試聴** (Preview) to hear about five seconds of “Twinkle, Twinkle, Little Star” in the selected range at the reference volume. To end the preview early, press **試聴を停止** (Stop preview), change the instrument or range, leave the Shared tab, or close the dialog. Starting a preview stops active practice and voice measurements and pauses audio file playback. Previewing requires no microphone permission. The app plays the public-domain French folk melody using its own instrument sounds. [Score of Mozart’s variations on the same tune](https://imslp.org/wiki/12_Variations_on_%27Ah%2C_vous_dirai-je_maman%27%2C_K.265%2F300e_%28Mozart%2C_Wolfgang_Amadeus%29)

Harmonium, organ, violin and flute are available alongside sine and piano. The four added timbres use crossfaded sustain loops from CC0 recordings, held until stop or the end of each melody note, without piano-style retriggering. Small variations in the original performance remain.

Organ recordings are from VCSL; violin and flute from VSCO 2 CE; harmonium from Donya Quick on Freesound (HQ MP3 preview). The additions total about 2 MB and load from the app's origin on first use of each timbre. Playback rate compensates for measured tuning. Violin below G3, flute below C4 and harmonium above D5 use transposition beyond their recorded ranges. Each instrument directory under public/audio/ includes provenance, checksums, processing notes and the full CC0 license. Optional regeneration uses Bun and ffmpeg via bun run prepare:reference-sustains; regular builds do not download recordings.

Sine sustains continuously; piano repeats a naturally decaying strike approximately every 2.5 seconds. The selected instrument also applies to melody practice. Changing instruments cancels melody practice and switches an active reference tone.

Piano uses acoustic grand piano recordings from Versilian Studios' [VCSL](https://github.com/sgossner/VCSL), released under CC0-1.0. Commercial use, modification and redistribution are permitted without royalties or mandatory attribution. Source information and the license are included in `public/THIRD_PARTY_NOTICES.txt` and `public/audio/piano/`; the recordings have a separate license from this application's MIT license.

The ten recordings (about 3.5 MB total) are loaded from the application's own origin on first playback and reused for that page. No external sound service or additional npm dependency is required. Assets are committed, so normal installation and builds do not download them. Optional regeneration requires ffmpeg and `bun run prepare:reference-piano`, which verifies the pinned source recordings with SHA256.

### Microphone Input

Microphone access depends on the browser and how the page is opened. If the microphone does not work in the VS Code preview, open the Dev Container host URL, such as `http://localhost:35173/`, in an external browser such as Chrome, Edge, or Safari.

This repository's `index.html` loads TypeScript through Vite, so use `bun run dev` or `bun run preview` instead of opening the file directly. For local microphone testing, open the app on a secure context such as `http://localhost` or `http://127.0.0.1`.

For deployed sites, microphone access generally requires a secure context such as HTTPS.

### Audio File Voice Range Estimation

The app can load local audio files or video files and estimate a rough range from voice-like pitch. Audio files are decoded with `AudioContext.decodeAudioData()`. Video files, and formats the browser cannot decode through Web Audio, are handled through Mediabunny when browser WebCodecs support allows it. DRM-protected audio, such as tracks from Apple Music, cannot be analyzed.

If a normal mixed song is loaded directly, bass, guitar, synth, backing vocals, and other pitched sounds can be detected as well, which makes the estimated range and graph unreliable. In WebGPU-capable browsers, enable vocal extraction to try Demucs v4 or BS-RoFormer in the browser before pitch analysis. The first run may take time because ONNX Runtime Web and large model files are loaded.

After vocal extraction, playback can use either the original audio or the extracted vocal generated in the browser. The extracted vocal can also be saved as an MP3 file.

Demucs v4 and BS-RoFormer require WebGPU, cross-origin isolation and SharedArrayBuffer. Cloudflare Pages sets the Cross-Origin-Opener-Policy and Cross-Origin-Embedder-Policy headers through `public/_headers`. These models are unavailable on GitHub Pages. You can use SCNet on the [comparison page](#compare-audio-analysis-models) to extract vocals there.

BS-RoFormer is an experimental higher-quality option. In development it uses `public/models/bs-roformer-fp16-webgpu.onnx`, generated with:

```sh
bun run prepare:bs-roformer-webgpu
```

For production builds, set `VITE_BS_ROFORMER_FP16_MODEL_URL` to a hosted model URL. Without that env var, production builds hide the BS-RoFormer option so the app does not request a missing local model.

Demucs v4 uses one ONNX Runtime session by default. For experiments, `VITE_DEMUCS_PARALLEL_SEGMENTS=2` tries two parallel segments, but this increases VRAM and memory usage and may fail on some WebGPU environments.

If browser-based vocal extraction is unavailable, separate the vocal with an external tool first and load the extracted vocal file into the app. In a Windows host environment with Docker Desktop and a GPU available, run the command from PowerShell in the directory that contains the source audio file. This example is intended for Windows host PowerShell, not CMD or inside WSL2:

```powershell
docker run --rm -it --gpus all -v ${PWD}:/workdir beveradb/audio-separator:gpu "input.mp3" --model_filename model_bs_roformer_ep_317_sdr_12.9755.ckpt --output_format MP3
```

Pitch estimation can use the default RMVPE model, lightweight pitchy, or CREPE small / medium / large / full for comparison. The default RMVPE option is intended for gaming-PC-class machines; on typical PCs and smartphones, choose lightweight pitchy. Real-time microphone pitch detection still uses pitchy. Runtime model URLs can be customized with `VITE_RMVPE_MODEL_URL`, `VITE_DEMUCS_MODEL_URL`, and `VITE_BS_ROFORMER_FP16_MODEL_URL`; `VITE_CREPE_MODEL_URL` currently affects only CREPE small. For local development or non-GitHub Pages builds, fetch the bundled pitch models with `bun run download:pitch-models`. The model download script uses size-specific source env vars such as `CREPE_SMALL_MODEL_SOURCE_URL`.

After analysis, the app shows the estimated vocal range, the commonly used range, the center area, and the percentage of audio where voice-like pitch was detected. The result is still an approximation because breaths, consonants, reverb, backing vocals, and separation artifacts may remain.

### Compare audio analysis models

Open the [comparison page](https://iuill.github.io/visual-pitch-trainer/model-comparison.html) by selecting “音源解析モデルの比較” under “開発者向け機能” at the bottom of the home page. Select “練習画面へ戻る” to return to practice.

Choose the entire recording or its first 8, 10 (default) or 30 seconds. The tool decodes the entire file before trimming. The default comparison runs SwiftF0 (135 KB, monophonic) and pitchy on CPU and exports a PNG with pitch ranges, detection coverage and graphs. Coverage counts frames with detected pitch and does not measure accuracy. Loading time includes model downloads and initialization. Analysis time includes audio preprocessing and postprocessing. For accompanied recordings you can extract vocals before pitch comparison.

Choose SCNet (CPU, 13 MB) or Mel-Band RoFormer (WebGPU or CPU, 464 MB) to preview and save a separate vocal MP3 for each selected model. Demucs v4 and BS-RoFormer are also available in supported environments. Multiple downloads may require permission. Use a PC with ample memory. For Mel-Band RoFormer try 8 seconds first (one inference pass). A 10-second clip takes four passes and can take several minutes on CPU, sometimes over 10 minutes. The WebGPU option has yet to be tested on a hardware GPU.

The browser fetches SwiftF0, SCNet and Mel-Band RoFormer on demand. The public site also loads the required WASM files from jsDelivr. Repeat runs may require internet access. Audio stays in the browser. CPU inference for these models uses one thread on GitHub Pages and up to four locally when cross-origin isolation and SharedArrayBuffer are available.

In the Dev Container, run `bun run dev` and open the [local comparison page](http://localhost:35173/model-comparison.html). For local CREPE and RMVPE comparisons, run `bun run download:pitch-models` first. For BS-RoFormer run `bun run prepare:bs-roformer-webgpu`. See the [model sources and implementation notes](docs/implementation-notes.md#音源解析モデルの比較).

## Technology Stack

- HTML
- CSS
- TypeScript
- Vite
- Bun
- pitchy
- Mediabunny
- demucs-web
- ONNX Runtime Web
- CREPE / onnxcrepe
- RMVPE
- Web Audio API
- WebCodecs
- WebGPU
- Canvas
- Google Fonts
- localStorage or IndexedDB, if practice history is added later

See [docs/design.md](docs/design.md) for more details. The detailed design and implementation documents are currently written in Japanese.
