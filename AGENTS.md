# AGENTS.md — Viedit

Instructions and conventions for AI agents working on **Viedit** or using the `viedit` MCP server.

## 1. Git & Commit Policy
- **Always ask the user for confirmation before committing or pushing** any changes in `Viedit` (`git commit`, `git push`). Summarize the modified/created files first and wait for approval.

## 2. Video Editing Workflow (One-Shot Creator Q&A)
When `viedit` is invoked on a video project:
1. Run `prepare_hybrid_pack` (or `prepare_project`) to inspect raw takes, speech segments (`usable`, `skipReason`, `isLastInCluster`), `[START | ZOOM | END]` `contactSheets` (zoomed upper-body mid frames to reject phone/script-reading, rehearsal, and off-camera takes — prefer `*` cluster-final takes), and `hookPlacement` (`recommendedPlacement`: `"top"` vs `"bottom-above-captions"`).
2. **Run a concise one-shot Q&A** with the creator before calling `save_edit_plan`:
   - **Mode:** edit recorded takes, create from scratch (HyperFrames/B-rolls without raw camera cuts), or both
   - **Hook / overlay position:** top safe zone, bottom (above captions), center (scratch), or none
   - **Overlay framing:** `boxed` (dark glass card), `unboxed` (borderless floating), or both
   - **Visual / B-roll style:** `rgb-glitch`, `holo-pixel`, `crt-retro` (`vfx-js` shaders), `stat-counter`, `split-compare`, `quote-highlight` (documentary B-rolls), `stickman` (3-step explainer), `standard` (GSAP only), or none
   - **Caption font:** `playpen` (Playpen Sans Arabic), `cairo` (Cairo), `markazi` (Markazi Text), or `system`
   - **Caption animation & position:** `pop` / `slide-up` / `fade` / `none`, at `bottom` / `center` / `top`
   - **Color preset:** `clean`, `warm`, `cinematic`, `crisp`, `bw`, or `none`
   - **Sound effects (`autoSfx` / `sfx`):** `whoosh-in` / `whoosh-out`, `pop`, `tick`, `thump`, `ding`, `swoosh-soft`, `shimmer`, or none
   - **Extra callouts / B-rolls:** key stats or moments to highlight
3. When `cuts[]` exist, call `verify_cuts` and visually inspect `work/thumbs/verify_cuts.jpg` (`[START | ZOOM | END]` per chosen cut) to confirm every selected cut is an **on-camera acting take** (not holding a phone or reading a script/notes), set `performanceConfirmed: true` on each cut (or `cutsVerified: true` on the plan), render transparent HyperFrames scenes (`data-fps`, `data-duration`, `data-composition-id`, `window.__timelines`), save `work/edit_plan.json` via `save_edit_plan`, and render `output/final.mp4` via `render_video`.

## 3. Repository Layout
- `src/mcp.ts` — MCP stdio server (`prepare_project`, `prepare_hybrid_pack`, `index_brolls`, `render_hyperframe_scene`, `render_stickman_broll`, `render_vfx_overlay`, `render_motion_broll`, `verify_cuts`, `save_edit_plan`, `render_video`)
- `src/cli.ts` — Commander CLI (`viedit`)
- `src/project.ts` — Clip probing, silence detection, audio normalization, hybrid pack generation, EditPlan validation
- `src/hyperframes.ts` — HyperFrames HTML scaffolding & VP9 alpha WebM rendering (`work/overlays/<sceneId>.webm`)
- `src/render.ts` — Remotion bundler/renderer, local HTTP media server, font/SFX resolution
- `src/ffmpeg.ts` — `ffmpeg-static` / `ffprobe-static` resolution & `runBinary`
- `src/types.ts` — Zod schemas for `EditPlan`, `CaptionStyle`, `SfxEvent`, `AutoSfx`, `AudioTrack`
- `src/remotion/` — `Root.tsx`, `Composition.tsx`, `Captions.tsx`
- `assets/fonts/` — Bundled `PlaypenSansArabic[wght].ttf`, `cairo-arabic.woff2`, `MarkaziText[wght].ttf`
- `assets/sfx/` — Bundled `whoosh-in.wav`, `whoosh-out.wav`, `pop.wav`, `shimmer.wav`, `tick.wav`, `thump.wav`, `ding.wav`, `swoosh-soft.wav`
- `assets/vendor/opuscar/` — MIT-licensed `lib.js` (deterministic math/springs) and `crt.js` (WebGL2 CRT/VHS post pass) from `lemomo-ai/lemo-opuscar`

## 4. Windows & Rendering Rules
- **No `spawn EINVAL`:** `hyperframes` is invoked via `process.execPath` + `node_modules/hyperframes/bin/hyperframes.mjs`. Any `.cmd`/`.bat` binary in `runBinary` uses `shell: true`.
- **Bundled FFmpeg on `PATH`:** `runBinary` prepends `ffmpeg-static` and `ffprobe-static` directories to `PATH` so HyperFrames and child tools always find `ffmpeg` / `ffprobe`.
- **Transparent overlays:** HyperFrames renders to `--format webm` (VP9 with alpha) and `Composition.tsx` passes `transparent` on `<OffthreadVideo>`.
- **Local media server + CORS:** `startLocalMediaServer` in `src/render.ts` serves clips, overlays, SFX, and `@font-face` fonts over `http://127.0.0.1` with `Access-Control-Allow-Origin: *` and HTTP `Range` support.
- **Shared Remotion browser:** `resolveBrowserExecutable()` resolves `chrome-headless-shell` from `Viedit/.remotion` (installed via `postinstall`) so project folders stay clean.
- **Bundled `vfx-js` shaders:** `@vfx-js/core` is installed locally and copied by `scaffoldHyperframeScene` into `<sceneDir>/assets/vendor/vfx-core/` so `buildVfxOverlayHtml` runs offline with deterministic GSAP uniforms (`uTime`, `uGlitch`, `uPixel`).
- **Build & test:** Run `npm run build` (`tsc`) after editing `src/` and `npm test` (`vitest run`) to verify. Reload the `viedit` MCP server if `dist/mcp.js` changed.
