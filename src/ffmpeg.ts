import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import ffmpegStatic from "ffmpeg-static";
import ffprobeStatic from "ffprobe-static";
import type { SpeechSegment } from "./types.js";

export interface ExecResult {
  code: number;
  stdout: string;
  stderr: string;
}

export function resolveFfmpegPath(): string {
  const envPath = process.env.VIEDIT_FFMPEG_PATH?.trim();
  if (envPath && fs.existsSync(envPath)) return envPath;
  if (typeof ffmpegStatic === "string" && fs.existsSync(ffmpegStatic)) {
    return ffmpegStatic;
  }
  return "ffmpeg";
}

export function resolveFfprobePath(): string {
  const envPath = process.env.VIEDIT_FFPROBE_PATH?.trim();
  if (envPath && fs.existsSync(envPath)) return envPath;
  if (ffprobeStatic?.path && fs.existsSync(ffprobeStatic.path)) {
    return ffprobeStatic.path;
  }
  return "ffprobe";
}

export function runBinary(
  bin: string,
  args: string[],
  cwd?: string
): Promise<ExecResult> {
  return new Promise((resolve, reject) => {
    const extraDirs = [
      path.dirname(resolveFfmpegPath()),
      path.dirname(resolveFfprobePath()),
    ].filter((d) => d && d !== ".");
    const pathKey =
      Object.keys(process.env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
    const currentPath = process.env[pathKey] ?? "";
    const env = {
      ...process.env,
      [pathKey]: [...extraDirs, currentPath].filter(Boolean).join(path.delimiter),
    };
    const isWinCmd = process.platform === "win32" && /\.(cmd|bat)$/i.test(bin);
    const child = spawn(bin, args, {
      cwd,
      env,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      shell: isWinCmd,
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", (err) => reject(err));
    child.on("close", (code) => {
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}

export interface RawMediaProbe {
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
}

export function parseFps(rateStr: string | undefined): number {
  if (!rateStr) return 30;
  const parts = rateStr.split("/");
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (den > 0 && Number.isFinite(num / den)) {
      return Math.round((num / den) * 100) / 100;
    }
  }
  const val = Number(rateStr);
  return Number.isFinite(val) && val > 0 ? val : 30;
}

export async function probeMedia(filePath: string): Promise<RawMediaProbe> {
  const ffprobe = resolveFfprobePath();
  const res = await runBinary(ffprobe, [
    "-v",
    "quiet",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
    filePath,
  ]);

  if (res.code !== 0) {
    throw new Error(`ffprobe failed for ${filePath}: ${res.stderr}`);
  }

  const parsed = JSON.parse(res.stdout) as {
    format?: { duration?: string };
    streams?: Array<{
      codec_type?: string;
      width?: number;
      height?: number;
      avg_frame_rate?: string;
      r_frame_rate?: string;
      duration?: string;
    }>;
  };

  const streams = parsed.streams ?? [];
  const video = streams.find((s) => s.codec_type === "video");
  const audio = streams.find((s) => s.codec_type === "audio");

  const durationSec = Number(
    parsed.format?.duration ?? video?.duration ?? audio?.duration ?? 0
  );

  return {
    durationSec: Number.isFinite(durationSec) ? durationSec : 0,
    width: video?.width ?? 0,
    height: video?.height ?? 0,
    fps: parseFps(video?.avg_frame_rate ?? video?.r_frame_rate),
    hasAudio: Boolean(audio),
  };
}

export function parseSilenceDetectOutput(
  stderr: string,
  totalDurationSec: number,
  paddingSec = 0.08
): SpeechSegment[] {
  if (totalDurationSec <= 0) return [];

  const silenceStarts: number[] = [];
  const silenceEnds: number[] = [];

  for (const line of stderr.split(/\r?\n/)) {
    const startMatch = line.match(/silence_start:\s*([0-9.]+)/);
    if (startMatch) {
      silenceStarts.push(Number(startMatch[1]));
    }
    const endMatch = line.match(/silence_end:\s*([0-9.]+)/);
    if (endMatch) {
      silenceEnds.push(Number(endMatch[1]));
    }
  }

  if (silenceStarts.length === 0 && silenceEnds.length === 0) {
    return [{ startSec: 0, endSec: totalDurationSec }];
  }

  const silences: Array<{ start: number; end: number }> = [];
  for (let i = 0; i < silenceStarts.length; i++) {
    const start = silenceStarts[i];
    const end = silenceEnds[i] ?? totalDurationSec;
    if (end > start) {
      silences.push({ start, end });
    }
  }

  const speech: SpeechSegment[] = [];
  let cursor = 0;

  for (const s of silences) {
    if (s.start > cursor) {
      const startSec = Math.max(0, cursor - paddingSec);
      const endSec = Math.min(totalDurationSec, s.start + paddingSec);
      if (endSec - startSec >= 0.15) {
        speech.push({
          startSec: Number(startSec.toFixed(3)),
          endSec: Number(endSec.toFixed(3)),
        });
      }
    }
    cursor = Math.max(cursor, s.end);
  }

  if (cursor < totalDurationSec) {
    const startSec = Math.max(0, cursor - paddingSec);
    if (totalDurationSec - startSec >= 0.15) {
      speech.push({
        startSec: Number(startSec.toFixed(3)),
        endSec: Number(totalDurationSec.toFixed(3)),
      });
    }
  }

  return mergeOverlappingSegments(speech);
}

export function mergeOverlappingSegments(
  segments: SpeechSegment[],
  gapThresholdSec = 0.15
): SpeechSegment[] {
  if (segments.length === 0) return [];
  const sorted = [...segments].sort((a, b) => a.startSec - b.startSec);
  const merged: SpeechSegment[] = [{ ...sorted[0] }];

  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = sorted[i];
    if (curr.startSec <= prev.endSec + gapThresholdSec) {
      prev.endSec = Math.max(prev.endSec, curr.endSec);
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

export async function detectSpeechSegments(
  filePath: string,
  durationSec: number,
  options?: { noiseDb?: number; minSilenceSec?: number; paddingSec?: number }
): Promise<SpeechSegment[]> {
  const ffmpeg = resolveFfmpegPath();
  const noiseDb = options?.noiseDb ?? -32;
  const minSilenceSec = options?.minSilenceSec ?? 0.35;
  const paddingSec = options?.paddingSec ?? 0.08;

  const res = await runBinary(ffmpeg, [
    "-i",
    filePath,
    "-af",
    `silencedetect=noise=${noiseDb}dB:d=${minSilenceSec}`,
    "-f",
    "null",
    "-",
  ]);

  if (res.code !== 0 && !res.stderr.includes("silence_")) {
    return [{ startSec: 0, endSec: durationSec }];
  }

  return parseSilenceDetectOutput(res.stderr, durationSec, paddingSec);
}

export async function normalizeClipAudio(
  inputPath: string,
  outputPath: string
): Promise<void> {
  await fs.promises.mkdir(path.dirname(outputPath), { recursive: true });
  const ffmpeg = resolveFfmpegPath();
  const res = await runBinary(ffmpeg, [
    "-y",
    "-i",
    inputPath,
    "-c:v",
    "copy",
    "-af",
    "afftdn=nf=-25,loudnorm=I=-14:TP=-1.5:LRA=11",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    outputPath,
  ]);
  if (res.code !== 0) {
    throw new Error(`Audio normalization failed for ${inputPath}: ${res.stderr}`);
  }
}

export async function extractThumbnail(
  inputPath: string,
  timeSec: number,
  outputPath: string
): Promise<void> {
  await fs.promises.mkdir(path.dirname(outputPath), { recursive: true });
  const ffmpeg = resolveFfmpegPath();
  const res = await runBinary(ffmpeg, [
    "-y",
    "-ss",
    String(Math.max(0, timeSec)),
    "-i",
    inputPath,
    "-frames:v",
    "1",
    "-vf",
    "scale=360:-2",
    "-q:v",
    "4",
    outputPath,
  ]);
  if (res.code !== 0) {
    throw new Error(`Thumbnail extraction failed for ${inputPath}: ${res.stderr}`);
  }
}

export async function extractAudioSegmentMp3(
  inputPath: string,
  startSec: number,
  endSec: number,
  outputPath: string
): Promise<void> {
  await fs.promises.mkdir(path.dirname(outputPath), { recursive: true });
  const ffmpeg = resolveFfmpegPath();
  const res = await runBinary(ffmpeg, [
    "-y",
    "-ss",
    String(startSec),
    "-to",
    String(endSec),
    "-i",
    inputPath,
    "-vn",
    "-ac",
    "1",
    "-ar",
    "16000",
    "-b:a",
    "48k",
    outputPath,
  ]);
  if (res.code !== 0) {
    throw new Error(`Audio segment extraction failed: ${res.stderr}`);
  }
}

export async function concatMp3Segments(
  segmentPaths: string[],
  outputPath: string
): Promise<void> {
  if (segmentPaths.length === 0) {
    throw new Error("No audio segments to concatenate.");
  }
  await fs.promises.mkdir(path.dirname(outputPath), { recursive: true });
  const listPath = `${outputPath}.concat.txt`;
  const lines = segmentPaths.map(
    (p) => `file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`
  );
  await fs.promises.writeFile(listPath, lines.join("\n"), "utf8");

  const ffmpeg = resolveFfmpegPath();
  const res = await runBinary(ffmpeg, [
    "-y",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    listPath,
    "-c",
    "copy",
    outputPath,
  ]);
  await fs.promises.rm(listPath, { force: true });

  if (res.code !== 0) {
    throw new Error(`MP3 concatenation failed: ${res.stderr}`);
  }
}
