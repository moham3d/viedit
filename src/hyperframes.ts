import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runBinary } from "./ffmpeg.js";
import { resolveProjectPaths } from "./project.js";

export interface HyperframeSceneOptions {
  width?: number;
  height?: number;
  fps?: number;
  durationSec?: number;
  html?: string;
}

export function buildStarterHyperframeHtml(
  sceneId: string,
  options?: HyperframeSceneOptions
): string {
  const width = options?.width ?? 1080;
  const height = options?.height ?? 1920;
  const fps = options?.fps ?? 30;
  const durationSec = options?.durationSec ?? 3;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=${width}, initial-scale=1.0" />
  <title>${sceneId}</title>
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: ${width}px;
      height: ${height}px;
      overflow: hidden;
      background: transparent;
      font-family: system-ui, -apple-system, sans-serif;
    }
    .card {
      position: absolute;
      left: 50%;
      bottom: 240px;
      transform: translateX(-50%);
      padding: 28px 44px;
      border-radius: 24px;
      background: rgba(15, 23, 42, 0.88);
      color: #f8fafc;
      border: 2px solid rgba(56, 189, 248, 0.55);
      font-size: 46px;
      font-weight: 700;
      text-align: center;
      backdrop-filter: blur(12px);
    }
  </style>
</head>
<body data-fps="${fps}" data-duration="${durationSec}">
  <div class="card" data-start="0" data-duration="${durationSec}">
    ${sceneId}
  </div>
  <script>
    gsap.from(".card", { y: 40, opacity: 0, duration: 0.45, ease: "power3.out" });
  </script>
</body>
</html>
`;
}

export async function scaffoldHyperframeScene(
  projectDir: string,
  sceneId: string,
  options?: HyperframeSceneOptions
): Promise<{ sceneDir: string; htmlPath: string }> {
  const paths = resolveProjectPaths(projectDir);
  const sceneDir = path.join(paths.hyperframesDir, sceneId);
  await fs.promises.mkdir(sceneDir, { recursive: true });

  const htmlPath = path.join(sceneDir, "index.html");
  const content =
    options?.html ?? buildStarterHyperframeHtml(sceneId, options);
  await fs.promises.writeFile(htmlPath, content, "utf8");

  return { sceneDir, htmlPath };
}

function resolveHyperframesBinary(): { bin: string; baseArgs: string[] } {
  const packageMjs = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "node_modules",
    "hyperframes",
    "bin",
    "hyperframes.mjs"
  );
  if (fs.existsSync(packageMjs)) {
    return { bin: process.execPath, baseArgs: [packageMjs] };
  }
  const packageBin = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "node_modules",
    ".bin",
    process.platform === "win32" ? "hyperframes.cmd" : "hyperframes"
  );
  if (fs.existsSync(packageBin)) {
    return { bin: packageBin, baseArgs: [] };
  }
  const localCmd = path.resolve(
    process.cwd(),
    "node_modules",
    ".bin",
    process.platform === "win32" ? "hyperframes.cmd" : "hyperframes"
  );
  if (fs.existsSync(localCmd)) {
    return { bin: localCmd, baseArgs: [] };
  }
  const npxBin = process.platform === "win32" ? "npx.cmd" : "npx";
  return { bin: npxBin, baseArgs: ["hyperframes"] };
}

export async function renderHyperframeScene(
  projectDir: string,
  sceneId: string,
  options?: { htmlPath?: string }
): Promise<{ outputPath: string; sceneDir: string }> {
  const paths = resolveProjectPaths(projectDir);
  const sceneDir = path.join(paths.hyperframesDir, sceneId);
  await fs.promises.mkdir(sceneDir, { recursive: true });
  await fs.promises.mkdir(paths.overlaysDir, { recursive: true });

  const targetHtml = path.join(sceneDir, "index.html");
  if (options?.htmlPath) {
    const resolvedSource = path.isAbsolute(options.htmlPath)
      ? options.htmlPath
      : path.resolve(projectDir, options.htmlPath);
    if (!fs.existsSync(resolvedSource)) {
      throw new Error(`HyperFrames HTML file not found: ${resolvedSource}`);
    }
    if (path.resolve(resolvedSource) !== path.resolve(targetHtml)) {
      await fs.promises.copyFile(resolvedSource, targetHtml);
    }
  } else if (!fs.existsSync(targetHtml)) {
    await scaffoldHyperframeScene(projectDir, sceneId);
  }

  const outputPath = path.join(paths.overlaysDir, `${sceneId}.webm`);
  const { bin, baseArgs } = resolveHyperframesBinary();

  const res = await runBinary(
    bin,
    [...baseArgs, "render", "--format", "webm", "--output", outputPath],
    sceneDir
  );

  if (res.code !== 0) {
    throw new Error(
      `HyperFrames render failed for scene "${sceneId}": ${res.stderr || res.stdout}`
    );
  }

  return { outputPath, sceneDir };
}
