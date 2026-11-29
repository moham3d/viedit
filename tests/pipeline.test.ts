import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  classifySpeechSegments,
  mergeOverlappingSegments,
  parseFps,
  parseSilenceDetectOutput,
} from "../src/ffmpeg.js";
import {
  buildMotionBrollHtml,
  buildStarterHyperframeHtml,
  buildStickmanBrollHtml,
  buildVfxOverlayHtml,
} from "../src/hyperframes.js";
import { CREATOR_QA_CHECKLIST } from "../src/mcp.js";
import {
  computeMinReadableSec,
  resolveProjectPaths,
  saveEditPlan,
} from "../src/project.js";
import { computeTotalFrames } from "../src/remotion/Root.js";
import { EditPlanSchema } from "../src/types.js";

describe("Viedit core pipeline", () => {
  it("parses fractional and integer FPS strings", () => {
    expect(parseFps("30000/1001")).toBe(29.97);
    expect(parseFps("60/1")).toBe(60);
    expect(parseFps(undefined)).toBe(30);
  });

  it("extracts speech segments from FFmpeg silencedetect stderr", () => {
    const stderr = [
      "[silencedetect @ 0x1] silence_start: 0.0",
      "[silencedetect @ 0x1] silence_end: 1.0 | silence_duration: 1.0",
      "[silencedetect @ 0x1] silence_start: 3.5",
      "[silencedetect @ 0x1] silence_end: 4.5 | silence_duration: 1.0",
    ].join("\n");

    const segments = parseSilenceDetectOutput(stderr, 6.0, 0.05);
    expect(segments.length).toBe(2);
    expect(segments[0].startSec).toBeCloseTo(0.95, 2);
    expect(segments[0].endSec).toBeCloseTo(3.55, 2);
    expect(segments[1].startSec).toBeCloseTo(4.45, 2);
    expect(segments[1].endSec).toBeCloseTo(6.0, 2);
  });

  it("merges overlapping or nearly-touching speech segments", () => {
    const merged = mergeOverlappingSegments(
      [
        { startSec: 1.0, endSec: 2.0 },
        { startSec: 2.1, endSec: 3.5 },
        { startSec: 5.0, endSec: 6.0 },
      ],
      0.15
    );
    expect(merged).toEqual([
      { startSec: 1.0, endSec: 3.5 },
      { startSec: 5.0, endSec: 6.0 },
    ]);
  });

  it("resolves existing folder structure conventions", () => {
    const p = resolveProjectPaths("/tmp/demo-reel");
    expect(p.clipsDir).toBe(path.resolve("/tmp/demo-reel", "clips"));
    expect(p.brollsDir).toBe(path.resolve("/tmp/demo-reel", "brolls"));
    expect(p.workDir).toBe(path.resolve("/tmp/demo-reel", "work"));
    expect(p.overlaysDir).toBe(path.resolve("/tmp/demo-reel", "work", "overlays"));
    expect(p.outputVideoPath).toBe(
      path.resolve("/tmp/demo-reel", "output", "final.mp4")
    );
  });

  it("validates EditPlanSchema and computes total frames", () => {
    const plan = EditPlanSchema.parse({
      cuts: [
        { clip: "take1.mp4", startSec: 1, endSec: 4 },
        { clip: "take2.mp4", startSec: 0, endSec: 4, speed: 2 },
      ],
      captions: [
        { startSec: 0, endSec: 2, text: "مرحبا بكم", rtl: true },
      ],
    });
    expect(plan.width).toBe(1080);
    expect(plan.height).toBe(1920);
    expect(plan.fps).toBe(30);
    // 3s at 1x (90 frames) + 2s at 2x (60 frames) = 150 frames
    expect(computeTotalFrames(plan)).toBe(150);
  });

  it("generates valid starter HyperFrames HTML with GSAP and timing attributes", () => {
    const html = buildStarterHyperframeHtml("intro-badge", {
      width: 1080,
      height: 1920,
      fps: 30,
      durationSec: 4,
    });
    expect(html).toContain('data-fps="30"');
    expect(html).toContain('data-duration="4"');
    expect(html).toContain("gsap.min.js");
    expect(html).toContain("intro-badge");
  });

  it("generates transparent 3-step Stickman B-roll HTML with RTL Cairo support", () => {
    const html = buildStickmanBrollHtml("stickman_broll", {
      title: "رحلة البلاستيك",
      beats: [
        { label: "فرم", icon: "bottle" },
        { label: "تسييح", icon: "pot" },
        { label: "ملابس", icon: "shorts" },
      ],
      placement: "top",
      durationSec: 4.5,
    });
    expect(html).toContain('data-composition-id="stickman_broll"');
    expect(html).toContain('data-motion-blur="on"');
    expect(html).toContain("window.__timelines");
    expect(html).toContain("رحلة البلاستيك");
    expect(html).toContain("تسييح");
    expect(html).toContain('dir="rtl"');
  });

  it("generates transparent vfx-js overlays in boxed and unboxed framing", () => {
    const unboxed = buildVfxOverlayHtml("vfx_glitch", {
      title: "معلومة سريعة",
      effect: "rgb-glitch",
      style: "unboxed",
      icon: "spark",
      durationSec: 3.5,
    });
    expect(unboxed).toContain('data-composition-id="vfx_glitch"');
    expect(unboxed).toContain("./assets/vendor/vfx-core/index.js");
    expect(unboxed).toContain("uGlitch");
    expect(unboxed).toContain("background: transparent;");
    expect(unboxed).toContain('dir="rtl"');

    const crt = buildVfxOverlayHtml("vfx_crt", {
      title: "Retro CRT",
      effect: "crt-retro",
      style: "unboxed",
    });
    expect(crt).toContain("uCrt");

    const boxed = buildVfxOverlayHtml("vfx_holo", {
      title: "Shader Reveal",
      effect: "holo-pixel",
      style: "boxed",
      placement: "bottom-above-captions",
      icon: "chart",
      durationSec: 3.2,
    });
    expect(boxed).toContain('data-composition-id="vfx_holo"');
    expect(boxed).toContain("uPixel");
    expect(boxed).toContain("bottom: 380px;");
    expect(boxed).toContain("border-radius: 26px;");
  });

  it("includes overlay framing and vfx-js shader options in creator Q&A checklist", () => {
    const joined = CREATOR_QA_CHECKLIST.join("\n");
    expect(joined).toContain("boxed");
    expect(joined).toContain("unboxed");
    expect(joined).toContain("rgb-glitch");
    expect(joined).toContain("holo-pixel");
  });

  it("classifies short fragments and marks the last take in each retake cluster", () => {
    const classified = classifySpeechSegments([
      { startSec: 26.7, endSec: 30.5 }, // reading take
      { startSec: 31.2, endSec: 31.6 }, // 0.4s cue fragment
      { startSec: 32.5, endSec: 33.9 }, // rehearsal (gap 2.0s from 30.5)
      { startSec: 35.8, endSec: 39.1 }, // final acted take in cluster 1
      { startSec: 52.5, endSec: 54.8 }, // cluster 2
    ]);
    expect(classified[0].usable).toBe(true);
    expect(classified[0].isLastInCluster).toBe(false);
    expect(classified[1].usable).toBe(false);
    expect(classified[1].skipReason).toBe("short_fragment");
    expect(classified[3].isLastInCluster).toBe(true);
    expect(classified[4].isLastInCluster).toBe(true);
  });

  it("blocks saveEditPlan when strict verification is requested without acting confirmation", async () => {
    const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "viedit-strict-"));
    try {
      await expect(
        saveEditPlan(
          tmpDir,
          {
            cuts: [{ clip: "missing.mp4", startSec: 1.0, endSec: 1.4 }],
          },
          { strict: true }
        )
      ).rejects.toThrow(/Strict cut verification blocked saveEditPlan/);
    } finally {
      await fs.promises.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("supports create-from-scratch plans without cuts and computes overlay duration", () => {
    const plan = EditPlanSchema.parse({
      backgroundColor: "#0f172a",
      hyperframes: [{ sceneId: "intro_stat", startSec: 0, endSec: 4.5 }],
      captions: [{ startSec: 0.5, endSec: 4.0, text: "أهلا بكم", rtl: true }],
    });
    expect(plan.cuts).toEqual([]);
    expect(computeTotalFrames(plan)).toBe(135);
    expect(() => EditPlanSchema.parse({})).toThrow();
  });

  it("generates documentary motion B-rolls and computes reading-time minimums", () => {
    const stat = buildMotionBrollHtml("stat_90", {
      kind: "stat-counter",
      title: "نسبة القطن المطلوبة",
      value: 90,
      suffix: "%",
      sourceTag: "نصيحة طبية",
      placement: "center",
    });
    expect(stat).toContain('data-composition-id="stat_90"');
    expect(stat).toContain("statNum");
    expect(stat).toContain('dir="rtl"');

    const split = buildMotionBrollHtml("cmp_1", {
      kind: "split-compare",
      title: "Comparison",
      leftLabel: "Polyester",
      leftValue: "High Heat",
      rightLabel: "Cotton",
      rightValue: "Breathable",
    });
    expect(split).toContain("halfBad");
    expect(split).toContain("halfGood");

    const quote = buildMotionBrollHtml("qt_1", {
      kind: "quote-highlight",
      title: "Study",
      quote: "Fine particles reach deep into the lungs",
      highlightText: "deep into the lungs",
    });
    expect(quote).toContain("hlBar");

    expect(computeMinReadableSec("Hello world")).toBeGreaterThanOrEqual(1.2);
    expect(computeMinReadableSec("这是一个长一点的中文字幕测试句子")).toBeGreaterThan(3.0);
  });
});
