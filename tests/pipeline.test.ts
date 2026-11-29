import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  mergeOverlappingSegments,
  parseFps,
  parseSilenceDetectOutput,
} from "../src/ffmpeg.js";
import {
  buildStarterHyperframeHtml,
  buildStickmanBrollHtml,
} from "../src/hyperframes.js";
import { resolveProjectPaths } from "../src/project.js";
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
});
