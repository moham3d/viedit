#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  buildStickmanBrollHtml,
  renderHyperframeScene,
  scaffoldHyperframeScene,
} from "./hyperframes.js";
import {
  indexBrolls,
  prepareHybridPack,
  prepareProject,
  saveEditPlan,
} from "./project.js";
import { renderProject } from "./render.js";
import { EditPlanSchema } from "./types.js";

const CREATOR_QA_CHECKLIST = [
  "Hook/overlay position: top safe zone, bottom (above captions), or none?",
  "Caption font: playpen (casual Arabic), cairo (modern geometric), markazi (editorial), or system?",
  "Caption animation & position: pop / slide-up / fade, at bottom / center / top?",
  "Color preset: clean, warm, cinematic, crisp, bw, or none?",
  "Sound effects (autoSfx): whoosh-in / whoosh-out on hooks, pop on B-rolls, or none?",
  "Extra stat/topic callout overlays or B-rolls to highlight key moments?",
];

export function createVieditMcpServer(): McpServer {
  const server = new McpServer(
    {
      name: "viedit",
      version: "0.1.0",
    },
    {
      instructions:
        "When editing a video with viedit, after prepare_project or prepare_hybrid_pack, run a concise one-shot Q&A with the creator (using ask_question or a single grouped message) covering hook position, caption font/animation, color preset, SFX on hooks/B-rolls, and any extra callouts before calling save_edit_plan and render_video.",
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
            icon: z
              .enum([
                "bottle",
                "shredder",
                "pot",
                "shorts",
                "chart",
                "check",
                "alert",
                "spark",
              ])
              .optional(),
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
      await scaffoldHyperframeScene(projectDir, sceneId, {
        html,
        durationSec,
      });
      const rendered = await renderHyperframeScene(projectDir, sceneId);
      return {
        content: [{ type: "text", text: JSON.stringify(rendered, null, 2) }],
      };
    }
  );

  server.tool(
    "save_edit_plan",
    "Validate and save an EditPlan JSON to work/edit_plan.json.",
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
