#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  buildMotionBrollHtml,
  buildStickmanBrollHtml,
  buildVfxOverlayHtml,
  renderHyperframeScene,
  scaffoldHyperframeScene,
} from "./hyperframes.js";
import {
  indexBrolls,
  prepareHybridPack,
  prepareProject,
  saveEditPlan,
  verifyProjectCuts,
} from "./project.js";
import { renderProject } from "./render.js";
import { EditPlanSchema, TakeCutSchema } from "./types.js";

const STICKMAN_ICON_VALUES = [
  "bottle",
  "shredder",
  "pot",
  "shorts",
  "chart",
  "check",
  "alert",
  "spark",
] as const;

export const CREATOR_QA_CHECKLIST = [
  "Mode: edit recorded takes or create a motion video from scratch (or combine both)?",
  "Hook/overlay position: top safe zone, bottom (above captions), center (scratch), or none?",
  "Overlay framing: boxed (dark glass card), unboxed (borderless floating), or both?",
  "Visual / B-roll style: rgb-glitch, holo-pixel, crt-retro (vfx-js shaders), stat-counter, split-compare, quote-highlight (documentary B-rolls), stickman (3-step explainer), standard (GSAP only), or none?",
  "Caption font: playpen (casual Arabic), cairo (modern geometric), markazi (editorial), or system?",
  "Caption animation & position: pop / slide-up / fade, at bottom / center / top?",
  "Color preset: clean, warm, cinematic, crisp, bw, or none?",
  "Sound effects (autoSfx / sfx): whoosh-in / whoosh-out, pop, tick (counters), thump (comparisons), ding (highlights), shimmer, or none?",
  "Extra stat/topic callout overlays or B-rolls to highlight key moments?",
];

async function scaffoldAndRenderMcp(
  projectDir: string,
  sceneId: string,
  html: string,
  durationSec?: number
) {
  await scaffoldHyperframeScene(projectDir, sceneId, { html, durationSec });
  const rendered = await renderHyperframeScene(projectDir, sceneId);
  return {
    content: [{ type: "text" as const, text: JSON.stringify(rendered, null, 2) }],
  };
}

export function createVieditMcpServer(): McpServer {
  const server = new McpServer(
    {
      name: "viedit",
      version: "0.1.0",
    },
    {
      instructions:
        "When editing recorded takes or creating a video from scratch with viedit: (1) For recorded footage, run prepare_hybrid_pack, visually inspect [START | ZOOM | END] contactSheets, and prefer cluster-final takes (* / isLastInCluster) — strictly reject phone/script-reading, rehearsal, or off-camera takes. For scratch motion videos, cuts[] may be empty when hyperframes[] or brolls[] are supplied. (2) Run a concise one-shot Q&A covering mode, hook/overlay position, overlay framing (boxed vs unboxed), visual/B-roll preset (rgb-glitch, holo-pixel, crt-retro, stat-counter, split-compare, quote-highlight, stickman, standard, or none), caption font/animation, color preset, SFX, and extra callouts. (3) Call verify_cuts and inspect work/thumbs/verify_cuts.jpg before save_edit_plan when cuts[] exist, setting performanceConfirmed: true on each verified acting cut (or cutsVerified: true on the plan).",
    }
  );

  server.tool(
    "prepare_project",
    "Probe raw takes in clips/, detect speech segments, and index brolls/.",
    {
      projectDir: z.string().describe("Path to the video project directory"),
      normalizeAudio: z
        .boolean()
        .optional()
        .describe("Whether to normalize clip audio to -14 LUFS"),
    },
    async ({ projectDir, normalizeAudio }) => {
      const report = await prepareProject(projectDir, { normalizeAudio });
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              { ...report, creatorQuestions: CREATOR_QA_CHECKLIST },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  server.tool(
    "prepare_hybrid_pack",
    "Create speech-only work/hybrid_speech.mp3 and 360p midpoint thumbnails for low-token AI planning.",
    {
      projectDir: z.string().describe("Path to the video project directory"),
    },
    async ({ projectDir }) => {
      const report = await prepareHybridPack(projectDir);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              { ...report, creatorQuestions: CREATOR_QA_CHECKLIST },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  server.tool(
    "index_brolls",
    "List and probe B-roll videos and images in a directory.",
    {
      brollsDir: z.string().describe("Path to the brolls directory"),
    },
    async ({ brollsDir }) => {
      const assets = await indexBrolls(brollsDir);
      return {
        content: [{ type: "text", text: JSON.stringify(assets, null, 2) }],
      };
    }
  );

  server.tool(
    "render_hyperframe_scene",
    "Write (optional) HTML/CSS/GSAP and render a transparent WebM HyperFrames overlay scene into work/overlays/<sceneId>.webm.",
    {
      projectDir: z.string().describe("Path to the video project directory"),
      sceneId: z.string().describe("Unique identifier for the overlay scene"),
      html: z
        .string()
        .optional()
        .describe("Complete HTML/CSS/GSAP document for HyperFrames"),
      durationSec: z.number().positive().optional(),
      width: z.number().int().positive().optional(),
      height: z.number().int().positive().optional(),
      fps: z.number().int().positive().optional(),
    },
    async ({ projectDir, sceneId, html, durationSec, width, height, fps }) => {
      if (html) {
        await scaffoldHyperframeScene(projectDir, sceneId, {
          html,
          durationSec,
          width,
          height,
          fps,
        });
      }
      const rendered = await renderHyperframeScene(projectDir, sceneId);
      return {
        content: [{ type: "text", text: JSON.stringify(rendered, null, 2) }],
      };
    }
  );

  server.tool(
    "render_stickman_broll",
    "Generate and render a 3-step transparent animated stickman explainer B-roll overlay into work/overlays/<sceneId>.webm.",
    {
      projectDir: z.string().describe("Path to the video project directory"),
      sceneId: z.string().describe("Unique identifier for the B-roll scene"),
      title: z.string().describe("Header badge title on the B-roll card"),
      beats: z
        .array(
          z.object({
            label: z.string(),
            stepText: z.string().optional(),
            icon: z.enum(STICKMAN_ICON_VALUES).optional(),
          })
        )
        .min(1)
        .max(3)
        .describe("Up to 3 sequential visual beats with labels and icons"),
      placement: z
        .enum(["top", "bottom-above-captions"])
        .optional()
        .describe("Card placement over the talking-head video"),
      durationSec: z.number().positive().optional(),
      rtl: z.boolean().optional(),
      accentColor: z.string().optional(),
    },
    async ({
      projectDir,
      sceneId,
      title,
      beats,
      placement,
      durationSec,
      rtl,
      accentColor,
    }) => {
      const html = buildStickmanBrollHtml(sceneId, {
        title,
        beats,
        placement,
        durationSec,
        rtl,
        accentColor,
      });
      return scaffoldAndRenderMcp(projectDir, sceneId, html, durationSec);
    }
  );

  server.tool(
    "render_vfx_overlay",
    "Generate and render a transparent vfx-js WebGL shader visual overlay (boxed or unboxed) into work/overlays/<sceneId>.webm.",
    {
      projectDir: z.string().describe("Path to the video project directory"),
      sceneId: z.string().describe("Unique identifier for the overlay scene"),
      title: z.string().describe("Headline text on the overlay"),
      kicker: z.string().optional().describe("Short uppercase/eyebrow label"),
      subtitle: z.string().optional().describe("Optional supporting line"),
      icon: z.enum(STICKMAN_ICON_VALUES).optional(),
      effect: z
        .enum(["rgb-glitch", "holo-pixel", "crt-retro"])
        .optional()
        .describe("WebGL shader preset: rgb-glitch, holo-pixel, or crt-retro"),
      style: z
        .enum(["boxed", "unboxed"])
        .optional()
        .describe("Container framing: boxed (dark glass card) or unboxed (borderless floating)"),
      placement: z
        .enum(["top", "bottom-above-captions"])
        .optional()
        .describe("Overlay placement over the talking-head video"),
      durationSec: z.number().positive().optional(),
      rtl: z.boolean().optional(),
      accentColor: z.string().optional(),
    },
    async ({
      projectDir,
      sceneId,
      title,
      kicker,
      subtitle,
      icon,
      effect,
      style,
      placement,
      durationSec,
      rtl,
      accentColor,
    }) => {
      const html = buildVfxOverlayHtml(sceneId, {
        title,
        kicker,
        subtitle,
        icon,
        effect,
        style,
        placement,
        durationSec,
        rtl,
        accentColor,
      });
      return scaffoldAndRenderMcp(projectDir, sceneId, html, durationSec);
    }
  );

  server.tool(
    "render_motion_broll",
    "Generate and render documentary-style motion B-roll / scratch scenes (stat-counter, split-compare, quote-highlight) into work/overlays/<sceneId>.webm.",
    {
      projectDir: z.string().describe("Path to the video project directory"),
      sceneId: z.string().describe("Unique identifier for the overlay scene"),
      kind: z
        .enum(["stat-counter", "split-compare", "quote-highlight"])
        .describe("Motion B-roll template"),
      title: z.string().describe("Primary label or card title"),
      style: z.enum(["boxed", "unboxed"]).optional(),
      placement: z.enum(["top", "center", "bottom-above-captions"]).optional(),
      durationSec: z.number().positive().optional(),
      rtl: z.boolean().optional(),
      accentColor: z.string().optional(),
      sourceTag: z.string().optional().describe("Optional source chip (e.g. study or report)"),
      value: z.number().optional().describe("Target number for stat-counter"),
      prefix: z.string().optional(),
      suffix: z.string().optional(),
      decimals: z.number().int().min(0).max(4).optional(),
      leftLabel: z.string().optional(),
      leftValue: z.string().optional(),
      rightLabel: z.string().optional(),
      rightValue: z.string().optional(),
      quote: z.string().optional(),
      highlightText: z.string().optional(),
    },
    async (args) => {
      const { projectDir, sceneId, durationSec, ...opts } = args;
      const html = buildMotionBrollHtml(sceneId, { ...opts, durationSec });
      return scaffoldAndRenderMcp(projectDir, sceneId, html, durationSec);
    }
  );

  server.tool(
    "verify_cuts",
    "Extract zoomed [START | ZOOM | END] frames into work/thumbs/verify_cuts.jpg and run strict duration, off-camera, and multi-take cluster checks on proposed cuts.",
    {
      projectDir: z.string().describe("Path to the video project directory"),
      cuts: z.array(TakeCutSchema).min(1).describe("Proposed timeline cuts to verify"),
    },
    async ({ projectDir, cuts }) => {
      const report = await verifyProjectCuts(projectDir, cuts);
      return {
        content: [{ type: "text", text: JSON.stringify(report, null, 2) }],
      };
    }
  );

  server.tool(
    "save_edit_plan",
    "Validate, strictly verify acting cuts (requires performanceConfirmed: true or cutsVerified: true when raw clips exist), and save EditPlan JSON to work/edit_plan.json.",
    {
      projectDir: z.string().describe("Path to the video project directory"),
      plan: EditPlanSchema.describe("Validated EditPlan object"),
    },
    async ({ projectDir, plan }) => {
      const saved = await saveEditPlan(projectDir, plan);
      return {
        content: [{ type: "text", text: JSON.stringify(saved, null, 2) }],
      };
    }
  );

  server.tool(
    "render_video",
    "Render the final video using Remotion + HyperFrames overlays into output/final.mp4.",
    {
      projectDir: z.string().describe("Path to the video project directory"),
      outputPath: z.string().optional().describe("Optional custom output MP4 path"),
    },
    async ({ projectDir, outputPath }) => {
      const result = await renderProject(projectDir, { outputPath });
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ outputPath: result.outputPath }, null, 2),
          },
        ],
      };
    }
  );

  return server;
}

export async function startMcpServer(): Promise<void> {
  const server = createVieditMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

const isMain =
  process.argv[1]?.endsWith("mcp.js") || process.argv[1]?.endsWith("mcp.ts");
if (isMain) {
  startMcpServer().catch((err) => {
    console.error("MCP server error:", err);
    process.exit(1);
  });
}
