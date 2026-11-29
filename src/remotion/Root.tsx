import React from "react";
import { Composition } from "remotion";
import type { EditPlan } from "../types.js";
import {
  VieditComposition,
  type VieditCompositionProps,
} from "./Composition.js";

const DEFAULT_PLAN: EditPlan = {
  width: 1080,
  height: 1920,
  fps: 30,
  backgroundColor: "#000000",
  colorPreset: "none",
  normalizeAudio: true,
  cuts: [{ clip: "sample.mp4", startSec: 0, endSec: 5, volume: 1, speed: 1 }],
  brolls: [],
  hyperframes: [],
  captions: [],
  sfx: [],
};

export function computeTotalFrames(plan: EditPlan): number {
  const cutsFrames = plan.cuts.reduce((acc, cut) => {
    const durSec = Math.max(0.05, (cut.endSec - cut.startSec) / cut.speed);
    return acc + Math.max(1, Math.round(durSec * plan.fps));
  }, 0);
  const maxOverlaySec = Math.max(
    0,
    ...plan.brolls.map((b) => b.endSec),
    ...plan.hyperframes.map((h) => h.endSec),
    ...plan.captions.map((c) => c.endSec)
  );
  const overlayFrames = Math.round(maxOverlaySec * plan.fps);
  return Math.max(1, cutsFrames, overlayFrames);
}

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="VieditMain"
      component={VieditComposition as unknown as React.ComponentType<Record<string, unknown>>}
      durationInFrames={150}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={
        {
          plan: DEFAULT_PLAN,
          resolvedClips: {},
          resolvedBrolls: {},
          resolvedHyperframes: {},
          resolvedSfx: [],
          fontUrls: {},
        } satisfies VieditCompositionProps
      }
      calculateMetadata={({ props }) => {
        const typed = props as unknown as VieditCompositionProps;
        const plan = typed.plan ?? DEFAULT_PLAN;
        return {
          durationInFrames: computeTotalFrames(plan),
          fps: plan.fps,
          width: plan.width,
          height: plan.height,
        };
      }}
    />
  );
};
