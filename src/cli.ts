#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { Command } from "commander";
import {
  renderHyperframeScene,
  scaffoldHyperframeScene,
} from "./hyperframes.js";
import { startMcpServer } from "./mcp.js";
import {
  indexBrolls,
  prepareHybridPack,
  prepareProject,
  saveEditPlan,
} from "./project.js";
import { renderProject } from "./render.js";

const program = new Command();

program
  .name("viedit")
  .description(
    "High-quality video editing & rendering pipeline from raw takes (Node.js + Remotion + HyperFrames)"
  )
  .version("0.1.0");

program
  .command("prepare <projectDir>")
  .description("Probe raw clips, detect speech segments, and optionally normalize audio")
  .option("--normalize", "Normalize clip audio to -14 LUFS", false)
  .action(async (projectDir: string, opts: { normalize: boolean }) => {
    const report = await prepareProject(projectDir, {
      normalizeAudio: opts.normalize,
    });
    console.log(JSON.stringify(report, null, 2));
  });

program
  .command("prepare-hybrid <projectDir>")
  .description("Pack speech-only MP3 + midpoint thumbnails for low-token AI planning")
  .action(async (projectDir: string) => {
    const report = await prepareHybridPack(projectDir);
    console.log(JSON.stringify(report, null, 2));
  });

program
  .command("index-brolls <brollsDir>")
  .description("Inspect available B-roll videos and images")
  .action(async (brollsDir: string) => {
    const assets = await indexBrolls(brollsDir);
    console.log(JSON.stringify(assets, null, 2));
  });

program
  .command("hyperframe <projectDir> <sceneId>")
  .description("Scaffold or render a HyperFrames HTML/CSS/GSAP overlay scene")
  .option("--html <path>", "Path to custom HTML file for the scene")
  .option("--scaffold-only", "Only write the starter HTML without rendering", false)
  .action(
    async (
      projectDir: string,
      sceneId: string,
      opts: { html?: string; scaffoldOnly: boolean }
    ) => {
      if (opts.scaffoldOnly) {
        const htmlContent = opts.html
          ? await fs.promises.readFile(path.resolve(opts.html), "utf8")
          : undefined;
        const res = await scaffoldHyperframeScene(projectDir, sceneId, {
          html: htmlContent,
        });
        console.log(JSON.stringify(res, null, 2));
        return;
      }
      const res = await renderHyperframeScene(projectDir, sceneId, {
        htmlPath: opts.html,
      });
      console.log(JSON.stringify(res, null, 2));
    }
  );

program
  .command("apply-plan <projectDir> <planJsonPath>")
  .description("Validate and save an EditPlan JSON into work/edit_plan.json")
  .action(async (projectDir: string, planJsonPath: string) => {
    const raw = JSON.parse(
      await fs.promises.readFile(path.resolve(planJsonPath), "utf8")
    );
    const saved = await saveEditPlan(projectDir, raw);
    console.log(`Saved EditPlan to ${saved.editPlanPath}`);
  });

program
  .command("render <projectDir>")
  .description("Render the final video using Remotion + HyperFrames overlays")
  .option("--out <path>", "Custom output MP4 path")
  .action(async (projectDir: string, opts: { out?: string }) => {
    const res = await renderProject(projectDir, {
      outputPath: opts.out,
      onProgress: (p) => {
        const pct = Math.round(p * 100);
        process.stdout.write(`\rRendering: ${pct}%`);
      },
    });
    process.stdout.write("\n");
    console.log(`Rendered video: ${res.outputPath}`);
  });

program
  .command("mcp")
  .description("Start the Viedit MCP stdio server")
  .action(async () => {
    await startMcpServer();
  });

program.parseAsync(process.argv).catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`Error: ${message}`);
  process.exit(1);
});
