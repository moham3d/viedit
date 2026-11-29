# Viedit

High-quality video editing and rendering pipeline from raw takes, built on **Node.js (TypeScript)**, **Remotion**, **HyperFrames**, and **MCP**.

## Features

- **Low-Token Hybrid Prep & Strict Acting Verification:** Probes raw takes, removes dead air (`silencedetect`), filters short fragments (`< 0.75s`), marks retake-cluster keepers (`*` / `isLastInCluster`), renders zoomed `[START | ZOOM | END]` contact sheets (`contactSheets`), detects safe hook placement, and enforces `verify_cuts` (`work/thumbs/verify_cuts.jpg` + `performanceConfirmed`) before saving `EditPlan` so phone/script-reading takes aren't mixed into final cuts.
- **Transparent HyperFrames Overlays & Stickman/VFX B-Rolls:** Renders agent-authored HTML/CSS/GSAP motion-graphic scenes, built-in 3-step animated stickman explainer B-rolls (`render_stickman_broll`), and `vfx-js` WebGL shader overlays in `boxed` or `unboxed` framing (`render_vfx_overlay`) to **WebM with VP9 alpha** (`work/overlays/<sceneId>.webm`), compositing them directly over talking-head footage.
- **Animated RTL/LTR Captions & Bundled Fonts:** Includes `Playpen Sans Arabic`, `Cairo`, and `Markazi Text` in `assets/fonts/` with spring `pop`, `slide-up`, and `fade` animations.
- **Hook & B-roll Sound Effects:** Built-in `whoosh-in`, `whoosh-out`, `pop`, and `shimmer` WAVs in `assets/sfx/` with `autoSfx` and timeline `sfx` events.
- **One-Shot Creator Q&A:** MCP server instructions + checklist prompt the agent to align on hook position, overlay framing (`boxed` vs `unboxed`), `vfx-js` shader FX (`rgb-glitch` / `holo-pixel`), caption font/animation, color preset, and SFX in one turn.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Full pipeline architecture, `EditPlan` schema, HyperFrames authoring rules, safe placement detection, and internals
- [CLI.md](CLI.md) — Complete `viedit` CLI command reference
- [AGENTS.md](AGENTS.md) — Agent workflow, conventions, and Windows/rendering rules

## Easy First-Time Installation

**Prerequisites:** Node.js `>= 22.0.0`

```bash
git clone https://github.com/moham3d/viedit.git
cd viedit
npm install
```

`npm install` automatically:
1. Installs all dependencies (including bundled `ffmpeg-static` and `ffprobe-static`).
2. Downloads Remotion's `chrome-headless-shell` once into `viedit/.remotion` (via `postinstall`) so it never clutters your video project folders.
3. Compiles TypeScript into `dist/`.

*(Optional)* Run tests:
```bash
npm test
```

## MCP Setup (Antigravity / Claude / Cursor)

Add `viedit` to your `mcp_config.json` (replace the path with your cloned folder):

```json
{
  "mcpServers": {
    "viedit": {
      "command": "node",
      "args": ["/absolute/path/to/viedit/dist/mcp.js"]
    }
  }
}
```

On Windows, if `node` is not on your IDE's `PATH`, use `"C:\\Program Files\\nodejs\\node.exe"`.

## CLI Usage

```bash
npx viedit prepare <projectDir>
npx viedit prepare-hybrid <projectDir>
npx viedit hyperframe <projectDir> <sceneId> --html <scene.html>
npx viedit stickman-broll <projectDir> <sceneId> --title "How It Works" --beats "Step 1,Step 2,Step 3"
npx viedit vfx-overlay <projectDir> <sceneId> --title "Key Insight" --effect holo-pixel --style unboxed
npx viedit render <projectDir>
npm run studio
```
