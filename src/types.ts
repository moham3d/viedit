import { z } from "zod";

export const ColorPresetSchema = z.enum([
  "none",
  "clean",
  "warm",
  "cinematic",
  "crisp",
  "bw",
]);

export type ColorPreset = z.infer<typeof ColorPresetSchema>;

export const CaptionWordSchema = z.object({
  text: z.string(),
  startSec: z.number().nonnegative(),
  endSec: z.number().nonnegative(),
});

export type CaptionWord = z.infer<typeof CaptionWordSchema>;

export const CaptionSegmentSchema = z.object({
  startSec: z.number().nonnegative(),
  endSec: z.number().nonnegative(),
  text: z.string(),
  rtl: z.boolean().optional(),
  words: z.array(CaptionWordSchema).optional(),
});

export type CaptionSegment = z.infer<typeof CaptionSegmentSchema>;

export const TakeCutSchema = z.object({
  clip: z.string().min(1),
  startSec: z.number().nonnegative(),
  endSec: z.number().positive(),
  volume: z.number().min(0).max(2).default(1),
  speed: z.number().min(0.25).max(4).default(1),
  performanceConfirmed: z.boolean().optional(),
  allowShortFragment: z.boolean().optional(),
  allowOffCamera: z.boolean().optional(),
});

export type TakeCut = z.infer<typeof TakeCutSchema>;

export const BrollOverlaySchema = z.object({
  asset: z.string().min(1),
  startSec: z.number().nonnegative(),
  endSec: z.number().positive(),
  mode: z.enum(["fullscreen", "pip"]).default("fullscreen"),
  opacity: z.number().min(0).max(1).default(1),
});

export type BrollOverlay = z.infer<typeof BrollOverlaySchema>;

export const HyperframeOverlaySchema = z.object({
  sceneId: z.string().min(1),
  htmlPath: z.string().optional(),
  renderedPath: z.string().optional(),
  startSec: z.number().nonnegative(),
  endSec: z.number().positive(),
  layer: z.enum(["above", "below-captions"]).default("below-captions"),
});

export type HyperframeOverlay = z.infer<typeof HyperframeOverlaySchema>;

export const CaptionFontSchema = z.enum([
  "playpen",
  "cairo",
  "markazi",
  "system",
]);

export type CaptionFont = z.infer<typeof CaptionFontSchema>;

export const CaptionAnimationSchema = z.enum([
  "pop",
  "slide-up",
  "fade",
  "none",
]);

export type CaptionAnimation = z.infer<typeof CaptionAnimationSchema>;

export const CaptionStyleSchema = z.object({
  font: CaptionFontSchema.default("playpen"),
  animation: CaptionAnimationSchema.default("pop"),
  position: z.enum(["bottom", "center", "top"]).default("bottom"),
  fontSize: z.number().int().positive().default(54),
  highlightColor: z.string().default("#FACC15"),
  keywordColor: z.string().optional(),
  highlightKeywords: z.array(z.string()).optional(),
  backgroundColor: z.string().default("rgba(10, 12, 18, 0.72)"),
});

export type CaptionStyle = z.infer<typeof CaptionStyleSchema>;

export const SfxEventSchema = z.object({
  asset: z.string().min(1),
  atSec: z.number().nonnegative(),
  volume: z.number().min(0).max(2).default(0.35),
});

export type SfxEvent = z.infer<typeof SfxEventSchema>;

export const AutoSfxSchema = z.object({
  hookIn: z.string().optional(),
  hookOut: z.string().optional(),
  brollIn: z.string().optional(),
  volume: z.number().min(0).max(2).default(0.35),
});

export type AutoSfx = z.infer<typeof AutoSfxSchema>;

export const AudioTrackSchema = z.object({
  asset: z.string().min(1),
  startSec: z.number().nonnegative().default(0),
  volume: z.number().min(0).max(2).default(1),
});

export type AudioTrack = z.infer<typeof AudioTrackSchema>;

export const EditPlanSchema = z
  .object({
    width: z.number().int().positive().default(1080),
    height: z.number().int().positive().default(1920),
    fps: z.number().int().positive().default(30),
    backgroundColor: z.string().default("#000000"),
    colorPreset: ColorPresetSchema.default("none"),
    normalizeAudio: z.boolean().default(true),
    cuts: z.array(TakeCutSchema).default([]),
    brolls: z.array(BrollOverlaySchema).default([]),
    hyperframes: z.array(HyperframeOverlaySchema).default([]),
    captions: z.array(CaptionSegmentSchema).default([]),
    captionStyle: CaptionStyleSchema.optional(),
    sfx: z.array(SfxEventSchema).default([]),
    autoSfx: AutoSfxSchema.optional(),
    audioTrack: AudioTrackSchema.optional(),
    qrUrl: z.string().url().optional(),
    cutsVerified: z.boolean().optional(),
  })
  .refine(
    (p) => p.cuts.length > 0 || p.brolls.length > 0 || p.hyperframes.length > 0,
    {
      message:
        "EditPlan must include at least one cut, broll, or hyperframe scene.",
    }
  );

export type EditPlan = z.infer<typeof EditPlanSchema>;

export type TakeSkipReason =
  | "short_fragment"
  | "no_subject"
  | "head_down_or_reading";

export interface SpeechSegment {
  startSec: number;
  endSec: number;
  durationSec?: number;
  usable?: boolean;
  skipReason?: TakeSkipReason;
  subjectScore?: number;
  upperFaceScore?: number;
  isLastInCluster?: boolean;
}

export interface CutVerificationItem {
  index: number;
  clip: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  ok: boolean;
  errors: string[];
  warnings: string[];
  minSubjectScore: number;
  minUpperFaceScore: number;
}

export interface CutVerificationReport {
  ok: boolean;
  verifySheetPath: string | null;
  errors: string[];
  warnings: string[];
  cuts: CutVerificationItem[];
}

export interface ClipMetadata {
  filename: string;
  path: string;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  speechSegments: SpeechSegment[];
}

export interface BrollAsset {
  filename: string;
  path: string;
  kind: "video" | "image";
  durationSec?: number;
  width: number;
  height: number;
}

export interface ProjectPaths {
  rootDir: string;
  clipsDir: string;
  brollsDir: string;
  scriptPath: string;
  workDir: string;
  overlaysDir: string;
  hyperframesDir: string;
  thumbsDir: string;
  normalizedDir: string;
  editPlanPath: string;
  prepJsonPath: string;
  hybridAudioPath: string;
  outputDir: string;
  outputVideoPath: string;
}

export interface ProjectPrepReport {
  projectDir: string;
  clips: ClipMetadata[];
  brolls: BrollAsset[];
  scriptText: string | null;
  totalSpeechSec: number;
}

export interface HybridPackReport {
  prep: ProjectPrepReport;
  hybridAudioPath: string;
  thumbnails: string[];
  contactSheets?: string[];
  hookPlacement?: {
    recommendedPlacement: "top" | "bottom-above-captions";
    topSubjectScore: number;
    bottomSubjectScore: number;
  };
}
