import fs from "node:fs";
import path from "node:path";
import {
  concatMp3Segments,
  detectSafeHookPlacement,
  detectSpeechSegments,
  extractAudioSegmentMp3,
  extractSpeechContactSheets,
  extractThumbnail,
  normalizeClipAudio,
  probeMedia,
  type HookPlacementSuggestion,
} from "./ffmpeg.js";
import {
  EditPlanSchema,
  type BrollAsset,
  type ClipMetadata,
  type EditPlan,
  type HybridPackReport,
  type ProjectPaths,
  type ProjectPrepReport,
} from "./types.js";

const VIDEO_EXTS = new Set([".mp4", ".mov", ".mkv", ".webm", ".m4v", ".avi"]);
const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp"]);

export function resolveProjectPaths(projectDir: string): ProjectPaths {
  const rootDir = path.resolve(projectDir);
  const workDir = path.join(rootDir, "work");
  const outputDir = path.join(rootDir, "output");
  return {
    rootDir,
    clipsDir: path.join(rootDir, "clips"),
    brollsDir: path.join(rootDir, "brolls"),
    scriptPath: path.join(rootDir, "script.txt"),
    workDir,
    overlaysDir: path.join(workDir, "overlays"),
    hyperframesDir: path.join(workDir, "hyperframes"),
    thumbsDir: path.join(workDir, "thumbs"),
    normalizedDir: path.join(workDir, "normalized"),
    editPlanPath: path.join(workDir, "edit_plan.json"),
    prepJsonPath: path.join(workDir, "prep.json"),
    hybridAudioPath: path.join(workDir, "hybrid_speech.mp3"),
    outputDir,
    outputVideoPath: path.join(outputDir, "final.mp4"),
  };
}

async function listFilesByExt(
  dir: string,
  allowedExts: Set<string>
): Promise<string[]> {
  if (!fs.existsSync(dir)) return [];
  const entries = await fs.promises.readdir(dir, { withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && allowedExts.has(path.extname(e.name).toLowerCase()))
    .map((e) => path.join(dir, e.name))
    .sort((a, b) => a.localeCompare(b));
}

export async function discoverRawClips(paths: ProjectPaths): Promise<string[]> {
  const inClipsDir = await listFilesByExt(paths.clipsDir, VIDEO_EXTS);
  if (inClipsDir.length > 0) return inClipsDir;
  return listFilesByExt(paths.rootDir, VIDEO_EXTS);
}

export async function indexBrolls(brollsDir: string): Promise<BrollAsset[]> {
  const allExts = new Set([...VIDEO_EXTS, ...IMAGE_EXTS]);
  const files = await listFilesByExt(brollsDir, allExts);
  const assets: BrollAsset[] = [];

  for (const filePath of files) {
    const ext = path.extname(filePath).toLowerCase();
    const kind = VIDEO_EXTS.has(ext) ? "video" : "image";
    const probe = await probeMedia(filePath);
    assets.push({
      filename: path.basename(filePath),
      path: filePath,
      kind,
      durationSec: kind === "video" ? probe.durationSec : undefined,
      width: probe.width,
      height: probe.height,
    });
  }

  return assets;
}

export async function prepareProject(
  projectDir: string,
  options?: { normalizeAudio?: boolean }
): Promise<ProjectPrepReport> {
  const paths = resolveProjectPaths(projectDir);
  await fs.promises.mkdir(paths.workDir, { recursive: true });
  await fs.promises.mkdir(paths.outputDir, { recursive: true });

  const clipFiles = await discoverRawClips(paths);
  if (clipFiles.length === 0) {
    throw new Error(
      `No video clips found in ${paths.clipsDir} or ${paths.rootDir}`
    );
  }

  const clips: ClipMetadata[] = [];
  let totalSpeechSec = 0;

  for (const clipPath of clipFiles) {
    const probe = await probeMedia(clipPath);
    const speechSegments = probe.hasAudio
      ? await detectSpeechSegments(clipPath, probe.durationSec)
      : [{ startSec: 0, endSec: probe.durationSec }];

    for (const seg of speechSegments) {
      totalSpeechSec += Math.max(0, seg.endSec - seg.startSec);
    }

    let finalClipPath = clipPath;
    if (options?.normalizeAudio && probe.hasAudio) {
      const normalizedPath = path.join(
        paths.normalizedDir,
        path.basename(clipPath)
      );
      await normalizeClipAudio(clipPath, normalizedPath);
      finalClipPath = normalizedPath;
    }

    clips.push({
      filename: path.basename(clipPath),
      path: finalClipPath,
      durationSec: probe.durationSec,
      width: probe.width,
      height: probe.height,
      fps: probe.fps,
      hasAudio: probe.hasAudio,
      speechSegments,
    });
  }

  const brolls = await indexBrolls(paths.brollsDir);
  const scriptText = fs.existsSync(paths.scriptPath)
    ? await fs.promises.readFile(paths.scriptPath, "utf8")
    : null;

  const report: ProjectPrepReport = {
    projectDir: paths.rootDir,
    clips,
    brolls,
    scriptText,
    totalSpeechSec: Number(totalSpeechSec.toFixed(2)),
  };

  await fs.promises.writeFile(
    paths.prepJsonPath,
    JSON.stringify(report, null, 2),
    "utf8"
  );

  return report;
}

export async function prepareHybridPack(
  projectDir: string
): Promise<HybridPackReport> {
  const paths = resolveProjectPaths(projectDir);
  const prep = await prepareProject(projectDir, { normalizeAudio: false });

  const tempAudioDir = path.join(paths.workDir, "hybrid_segments");
  await fs.promises.mkdir(tempAudioDir, { recursive: true });
  await fs.promises.mkdir(paths.thumbsDir, { recursive: true });

  const segmentMp3s: string[] = [];
  const thumbnails: string[] = [];
  const contactSheets: string[] = [];
  let hookPlacement: HookPlacementSuggestion | undefined;

  for (const clip of prep.clips) {
    const stem = path.parse(clip.filename).name;
    const midpoint = clip.durationSec / 2;
    const thumbPath = path.join(paths.thumbsDir, `${stem}.jpg`);
    await extractThumbnail(clip.path, midpoint, thumbPath);
    thumbnails.push(thumbPath);

    if (clip.speechSegments.length > 0) {
      const sheets = await extractSpeechContactSheets(
        clip.path,
        clip.speechSegments,
        paths.thumbsDir,
        stem
      );
      contactSheets.push(...sheets);
    }

    if (!hookPlacement) {
      const hookTime = clip.speechSegments[0]?.startSec ?? midpoint;
      hookPlacement = await detectSafeHookPlacement(clip.path, hookTime);
    }

    if (!clip.hasAudio) continue;

    for (let idx = 0; idx < clip.speechSegments.length; idx++) {
      const seg = clip.speechSegments[idx];
      const segPath = path.join(tempAudioDir, `${stem}_seg${idx}.mp3`);
      await extractAudioSegmentMp3(clip.path, seg.startSec, seg.endSec, segPath);
      segmentMp3s.push(segPath);
    }
  }

  if (segmentMp3s.length > 0) {
    await concatMp3Segments(segmentMp3s, paths.hybridAudioPath);
  }
  await fs.promises.rm(tempAudioDir, { recursive: true, force: true });

  return {
    prep,
    hybridAudioPath: paths.hybridAudioPath,
    thumbnails,
    contactSheets,
    hookPlacement,
  };
}

export async function saveEditPlan(
  projectDir: string,
  rawPlan: unknown
): Promise<{ editPlanPath: string; plan: EditPlan }> {
  const paths = resolveProjectPaths(projectDir);
  await fs.promises.mkdir(paths.workDir, { recursive: true });

  const plan = EditPlanSchema.parse(rawPlan);
  await fs.promises.writeFile(
    paths.editPlanPath,
    JSON.stringify(plan, null, 2),
    "utf8"
  );

  return { editPlanPath: paths.editPlanPath, plan };
}

export async function loadEditPlan(projectDir: string): Promise<EditPlan> {
  const paths = resolveProjectPaths(projectDir);
  if (!fs.existsSync(paths.editPlanPath)) {
    throw new Error(`EditPlan not found at ${paths.editPlanPath}`);
  }
  const raw = JSON.parse(await fs.promises.readFile(paths.editPlanPath, "utf8"));
  return EditPlanSchema.parse(raw);
}
