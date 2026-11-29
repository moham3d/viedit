# Viedit

High-quality video editing and rendering pipeline from raw takes, built on **Node.js (TypeScript)**, **Remotion**, **HyperFrames**, and **MCP**.

## Features

- **Low-Token Hybrid Prep & Strict Acting Verification:** Probes raw takes, removes dead air (`silencedetect`), filters short fragments (`< 0.75s`), marks retake-cluster keepers (`*` / `isLastInCluster`), renders zoomed `[START | ZOOM | END]` contact sheets (`contactSheets`), detects safe hook placement, and enforces `verify_cuts` (`work/thumbs/verify_cuts.jpg` + `performanceConfirmed`) before saving `EditPlan` so phone/script-reading takes aren't mixed into final cuts.
- **Transparent HyperFrames Overlays, Documentary B-Rolls & Scratch Mode:** Renders agent-authored HTML/CSS/GSAP scenes, 3-step stickman explainers (`render_stickman_broll`), documentary motion B-rolls (`render_motion_broll`: `stat-counter`, `split-compare`, `quote-highlight`), and `vfx-js` WebGL shader overlays (`render_vfx_overlay`: `rgb-glitch`, `holo-pixel`, `crt-retro`) to **WebM with VP9 alpha** (`work/overlays/<sceneId>.webm`) — usable both over recorded takes and in zero-footage create-from-scratch videos (`cuts: []`).
- **Animated RTL/LTR Captions & Bundled Fonts:** Includes `Playpen Sans Arabic`, `Cairo`, and `Markazi Text` in `assets/fonts/` with spring `pop`, `slide-up`, and `fade` animations plus reading-time pacing warnings.
- **Two-Pass Loudnorm & Procedural SFX:** Two-pass `-14 LUFS` audio mastering with true-peak limiting (`-1.6 dBFS`) plus 8 bundled WAVs in `assets/sfx/` (`whoosh-in`, `whoosh-out`, `pop`, `shimmer`, `tick`, `thump`, `ding`, `swoosh-soft`).
- **One-Shot Creator Q&A:** MCP server instructions + checklist prompt the agent to align on mode (recorded vs scratch), hook position, overlay framing (`boxed` vs `unboxed`), B-roll/`vfx-js` presets, caption font/animation, color preset, and SFX in one turn.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Full pipeline architecture, `EditPlan` schema, HyperFrames authoring rules, safe placement detection, and internals
- [CLI.md](CLI.md) — Complete `viedit` CLI command reference
- [AGENTS.md](AGENTS.md) — Agent workflow, conventions, and Windows/rendering rules

## Direct Install from GitHub URL (Any AI Agent)

**Prerequisites:** Node.js `>= 22.0.0` and Git

You can connect **Viedit** as an MCP server directly from its GitHub repository URL without manually cloning it.

### Option A — Zero-Clone `npx` MCP Config (Antigravity / Cursor / Windsurf / Claude Desktop)

**macOS / Linux:**

```json
{
  "mcpServers": {
    "viedit": {
      "command": "npx",
      "args": ["-y", "-p", "git+https://github.com/moham3d/viedit.git", "viedit-mcp"]
    }
  }
}
```

**Windows:**

```json
{
  "mcpServers": {
    "viedit": {
      "command": "cmd",
      "args": ["/c", "npx", "-y", "-p", "git+https://github.com/moham3d/viedit.git", "viedit-mcp"]
    }
  }
}
```

*(First run compiles TypeScript, installs dependencies including `ffmpeg-static`/`ffprobe-static`, and downloads Remotion's `chrome-headless-shell` into the package's `.remotion` cache so your video folders stay clean.)*

**Claude Code (one-liner):**

```bash
# macOS / Linux
claude mcp add viedit -- npx -y -p git+https://github.com/moham3d/viedit.git viedit-mcp

# Windows
claude mcp add viedit -- cmd /c npx -y -p git+https://github.com/moham3d/viedit.git viedit-mcp
```

### Option B — Global Install from GitHub URL

Install once globally so `viedit-mcp` and `viedit` are available everywhere without `npx` cold starts:

```bash
npm install -g git+https://github.com/moham3d/viedit.git
```

Then point any MCP client to `viedit-mcp`:

```json
{
  "mcpServers": {
    "viedit": {
      "command": "viedit-mcp"
    }
  }
}
```

On Windows, if your IDE cannot find `viedit-mcp` on `PATH`, use `"command": "cmd"` with `"args": ["/c", "viedit-mcp"]`.

### Option C — Local Clone (Development & Offline Use)

```bash
git clone https://github.com/moham3d/viedit.git
cd viedit
npm install
```

`npm install` automatically:
1. Installs all dependencies (including bundled `ffmpeg-static` and `ffprobe-static`).
2. Compiles TypeScript into `dist/` (via `prepare`).
3. Downloads Remotion's `chrome-headless-shell` once into `viedit/.remotion` (via `postinstall`) so it never clutters your video project folders.

*(Optional)* Run tests:
```bash
npm test
```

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
