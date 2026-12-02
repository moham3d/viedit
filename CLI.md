# CLI.md — Viedit CLI Reference

`viedit` is the command-line interface defined in `src/cli.ts` (`dist/cli.js`).

## Invocation

```bash
npx viedit <command> [options]
# or directly via Node:
node dist/cli.js <command> [options]
```

## Commands

### `prepare <projectDir>`
Probe raw clips, detect speech segments, and optionally normalize audio.

- `--normalize` — Normalize clip audio to `-14 LUFS` (default: `false`)

```bash
npx viedit prepare "./my-video" --normalize
```

### `prepare-hybrid <projectDir>`
Pack speech-only `work/hybrid_speech.mp3` and 360p midpoint thumbnails for low-token AI planning.

```bash
npx viedit prepare-hybrid "./my-video"
```

### `index-brolls <brollsDir>`
Inspect available B-roll videos and images in a directory.

```bash
npx viedit index-brolls "./my-video/brolls"
```

### `hyperframe <projectDir> <sceneId>`
Scaffold or render a HyperFrames HTML/CSS/GSAP overlay scene into `work/overlays/<sceneId>.webm` (VP9 with alpha).

- `--html <path>` — Path to custom HTML file for the scene
- `--scaffold-only` — Only write the starter HTML without rendering (default: `false`)

```bash
npx viedit hyperframe "./my-video" intro_hook --html "./intro.html"
npx viedit hyperframe "./my-video" intro_hook --scaffold-only
```

### `stickman-broll <projectDir> <sceneId>`
Generate and render a 3-step transparent animated stickman explainer B-roll overlay into `work/overlays/<sceneId>.webm`.

- `--title <title>` — Header badge title (required)
- `--beats <items>` — Comma-separated labels, up to 3 (required)
- `--icons <items>` — Comma-separated icons (`bottle,shredder,pot,shorts,chart,check,alert,spark`)
- `--placement <pos>` — `top` or `bottom-above-captions` (default: `top`)
- `--duration <sec>` — Duration in seconds (default: `4.5`)

```bash
npx viedit stickman-broll "./my-video" stickman_broll --title "How It Works" --beats "Step 1,Step 2,Step 3" --icons "bottle,pot,shorts"
```

### `vfx-overlay <projectDir> <sceneId>`
Generate and render a transparent `vfx-js` WebGL shader visual overlay (`boxed` or `unboxed`) into `work/overlays/<sceneId>.webm`.

- `--title <title>` — Headline text (required)
- `--kicker <text>` — Optional eyebrow label
- `--subtitle <text>` — Optional subtitle text
- `--icon <name>` — Icon name (`bottle,shredder,pot,shorts,chart,check,alert,spark`, default: `spark`)
- `--effect <preset>` — `rgb-glitch`, `holo-pixel`, or `crt-retro` (default: `rgb-glitch`)
- `--style <framing>` — `boxed` or `unboxed` (default: `unboxed`)
- `--placement <pos>` — `top` or `bottom-above-captions` (default: `top`)
- `--duration <sec>` — Duration in seconds (default: `3.5`)

```bash
npx viedit vfx-overlay "./my-video" vfx_hook --title "Key Insight" --effect "holo-pixel" --style "unboxed" --icon "spark"
```

### `motion-broll <projectDir> <sceneId>`
Generate and render documentary motion B-roll or scratch-film scenes (`stat-counter`, `split-compare`, `quote-highlight`) into `work/overlays/<sceneId>.webm`.

- `--kind <kind>` — `stat-counter`, `split-compare`, or `quote-highlight` (required)
- `--title <title>` — Primary headline or stat label (required)
- `--style <framing>` — `boxed` or `unboxed` (default: `boxed`)
- `--placement <pos>` — `top`, `center`, or `bottom-above-captions` (default: `top`)
- `--duration <sec>` — Duration in seconds (default: `4.0`)
- `--source <tag>` — Optional source chip (for `stat-counter` / `quote-highlight`)
- `--value <num>`, `--prefix <text>`, `--suffix <text>` — Number formatting for `stat-counter`
- `--left-label`, `--left-value`, `--right-label`, `--right-value` — Panels for `split-compare`
- `--quote <text>`, `--highlight <text>` — Quote & swept phrase for `quote-highlight`

```bash
npx viedit motion-broll "./my-video" stat_90 --kind stat-counter --title "Minimum Cotton" --value 90 --suffix "%" --source "Study"
```

### `motion-copy <projectDir> <sceneId>`
Generate and render high-craft Motion-Copy / `system-project` scenes (`whip-blur`, `morph-orbit`, `node-journey`, `blobs-reveal`, `glass-card`, `word-bars`, `liquid-shape`, `scramble-title`, `end-card`, `manifesto-reel`) into `work/overlays/<sceneId>.webm`.

```bash
npx viedit motion-copy "./my-video" hero_whip --preset whip-blur --title "فكرة بتتحرك" --subtitle "بنظام واضح"
npx viedit motion-copy "./my-video" full_manifesto --preset manifesto-reel --title "يلا نبدأ" --items "ابدأ بالهيكل,اعمل إيقاع,ادّي معنى" --solid --duration 9
```

### `frame-sheet <videoPath> <outPath>`
Extract a timestamped contact sheet grid from a reference reel or rendered video (`--start`, `--step`, `--cols`, `--rows`, `--width`).

```bash
npx viedit frame-sheet "./ref.mp4" "./work/thumbs/ref_sheet.jpg" --start 0 --step 0.2 --cols 4 --rows 4
```

### `capabilities`
Print all available Remotion transitions, camera motions, Remotion video/visual effects, color presets, caption styles, SFX presets, and Motion-Copy moves.

```bash
npx viedit capabilities
```

### `verify-cuts <projectDir> <planJsonPath>`
Extract zoomed `[START | ZOOM | END]` verification frames into `work/thumbs/verify_cuts.jpg` and check cuts for short fragments, off-camera framing, and earlier multi-take cluster overlaps.

```bash
npx viedit verify-cuts "./my-video" "./plan.json"
```

### `apply-plan <projectDir> <planJsonPath>`
Validate, strictly verify acting cuts, and save an `EditPlan` JSON file into `work/edit_plan.json`.

- `--skip-verify` — Bypass strict cut verification (default: `false`)

```bash
npx viedit apply-plan "./my-video" "./plan.json"
```

### `render <projectDir>`
Render the final video using Remotion + HyperFrames overlays + captions + SFX.

- `--out <path>` — Custom output MP4 path (default: `<projectDir>/output/final.mp4`)

```bash
npx viedit render "./my-video"
npx viedit render "./my-video" --out "./my-video/output/cut_v2.mp4"
```

### `mcp`
Start the Viedit MCP stdio server.

```bash
npx viedit mcp
```
