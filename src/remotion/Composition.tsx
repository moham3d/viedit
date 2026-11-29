import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  useVideoConfig,
} from "remotion";
import type { ColorPreset, EditPlan } from "../types.js";
import { Captions } from "./Captions.js";

export interface ResolvedSfx {
  url: string;
  atSec: number;
  volume: number;
}

export interface VieditCompositionProps {
  plan: EditPlan;
  resolvedClips: Record<string, string>;
  resolvedBrolls: Record<string, string>;
  resolvedHyperframes: Record<string, string>;
  resolvedSfx?: ResolvedSfx[];
  resolvedAudioTrack?: { url: string; startSec: number; volume: number } | null;
  fontUrls?: Record<string, string>;
}

const COLOR_FILTERS: Record<ColorPreset, string> = {
  none: "none",
  clean: "contrast(1.06) saturate(1.08) brightness(1.02)",
  warm: "sepia(0.12) saturate(1.12) brightness(1.03)",
  cinematic: "contrast(1.14) saturate(0.94) brightness(0.98)",
  crisp: "contrast(1.18) saturate(1.05)",
  bw: "grayscale(1) contrast(1.22)",
};

const IMAGE_EXTS = [".png", ".jpg", ".jpeg", ".webp"];

function isImagePath(p: string): boolean {
  const lower = p.toLowerCase();
  return IMAGE_EXTS.some((ext) => lower.endsWith(ext));
}

export const VieditComposition: React.FC<VieditCompositionProps> = ({
  plan,
  resolvedClips,
  resolvedBrolls,
  resolvedHyperframes,
  resolvedSfx = [],
  resolvedAudioTrack = null,
  fontUrls = {},
}) => {
  const { fps } = useVideoConfig();

  let cursorFrame = 0;
  const scheduledCuts = plan.cuts.map((cut) => {
    const rawDurationSec = Math.max(0.05, (cut.endSec - cut.startSec) / cut.speed);
    const durationInFrames = Math.max(1, Math.round(rawDurationSec * fps));
    const from = cursorFrame;
    cursorFrame += durationInFrames;
    return { cut, from, durationInFrames };
  });

  const filterCss = COLOR_FILTERS[plan.colorPreset] ?? "none";

  return (
    <AbsoluteFill style={{ background: plan.backgroundColor ?? "#000000" }}>
      {/* Main talking-head cuts (omitted in create-from-scratch mode when cuts is empty) */}
      {scheduledCuts.length > 0 ? (
        <AbsoluteFill style={{ filter: filterCss }}>
          {scheduledCuts.map(({ cut, from, durationInFrames }, idx) => {
            const src = resolvedClips[cut.clip] ?? cut.clip;
            return (
              <Sequence
                key={`cut-${idx}-${cut.clip}`}
                from={from}
                durationInFrames={durationInFrames}
              >
                <OffthreadVideo
                  src={src}
                  startFrom={Math.round(cut.startSec * fps)}
                  endAt={Math.round(cut.endSec * fps)}
                  playbackRate={cut.speed}
                  volume={cut.volume}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                  }}
                />
              </Sequence>
            );
          })}
        </AbsoluteFill>
      ) : null}

      {/* B-roll overlays */}
      {plan.brolls.map((broll, idx) => {
        const from = Math.max(0, Math.round(broll.startSec * fps));
        const durationInFrames = Math.max(
          1,
          Math.round((broll.endSec - broll.startSec) * fps)
        );
        const src = resolvedBrolls[broll.asset] ?? broll.asset;
        const isPip = broll.mode === "pip";

        const containerStyle: React.CSSProperties = isPip
          ? {
              position: "absolute",
              top: 120,
              right: 48,
              width: "42%",
              height: "28%",
              borderRadius: 24,
              overflow: "hidden",
              boxShadow: "0 18px 40px rgba(0, 0, 0, 0.55)",
              border: "3px solid rgba(255, 255, 255, 0.25)",
              opacity: broll.opacity,
            }
          : {
              width: "100%",
              height: "100%",
              opacity: broll.opacity,
            };

        return (
          <Sequence
            key={`broll-${idx}-${broll.asset}`}
            from={from}
            durationInFrames={durationInFrames}
          >
            <div style={containerStyle}>
              {isImagePath(src) ? (
                <Img
                  src={src}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                <OffthreadVideo
                  src={src}
                  muted
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              )}
            </div>
          </Sequence>
        );
      })}

      {/* HyperFrames overlays (below captions) */}
      {plan.hyperframes
        .filter((h) => h.layer !== "above")
        .map((hf, idx) => {
          const src = hf.renderedPath ?? resolvedHyperframes[hf.sceneId];
          if (!src) return null;
          const from = Math.max(0, Math.round(hf.startSec * fps));
          const durationInFrames = Math.max(
            1,
            Math.round((hf.endSec - hf.startSec) * fps)
          );
          return (
            <Sequence
              key={`hf-below-${idx}-${hf.sceneId}`}
              from={from}
              durationInFrames={durationInFrames}
            >
              <OffthreadVideo
                src={src}
                transparent
                muted
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            </Sequence>
          );
        })}

      {/* Captions */}
      <Captions
        captions={plan.captions}
        captionStyle={plan.captionStyle}
        fontUrls={fontUrls}
      />

      {/* HyperFrames overlays (above captions) */}
      {plan.hyperframes
        .filter((h) => h.layer === "above")
        .map((hf, idx) => {
          const src = hf.renderedPath ?? resolvedHyperframes[hf.sceneId];
          if (!src) return null;
          const from = Math.max(0, Math.round(hf.startSec * fps));
          const durationInFrames = Math.max(
            1,
            Math.round((hf.endSec - hf.startSec) * fps)
          );
          return (
            <Sequence
              key={`hf-above-${idx}-${hf.sceneId}`}
              from={from}
              durationInFrames={durationInFrames}
            >
              <OffthreadVideo
                src={src}
                transparent
                muted
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            </Sequence>
          );
        })}

      {/* Optional full audio track (voiceover/music bed for create-from-scratch videos) */}
      {resolvedAudioTrack ? (
        <Sequence from={Math.max(0, Math.round(resolvedAudioTrack.startSec * fps))}>
          <Audio src={resolvedAudioTrack.url} volume={resolvedAudioTrack.volume} />
        </Sequence>
      ) : null}

      {/* Sound effects (hooks, B-rolls, custom) */}
      {resolvedSfx.map((fx, idx) => {
        const from = Math.max(0, Math.round(fx.atSec * fps));
        return (
          <Sequence key={`sfx-${idx}-${fx.atSec}`} from={from}>
            <Audio src={fx.url} volume={fx.volume} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
