import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { CaptionSegment, CaptionStyle } from "../types.js";

const ARABIC_RE = /[\u0600-\u06FF]/;

const FONT_FAMILIES: Record<string, string> = {
  playpen: "'Playpen Sans Arabic', 'Cairo', system-ui, sans-serif",
  cairo: "'Cairo', 'Playpen Sans Arabic', system-ui, sans-serif",
  markazi: "'Markazi Text', 'Cairo', serif",
  system: "'Segoe UI', 'Tahoma', system-ui, sans-serif",
};

export interface CaptionsProps {
  captions: CaptionSegment[];
  captionStyle?: CaptionStyle;
  fontUrls?: Record<string, string>;
}

export const Captions: React.FC<CaptionsProps> = ({
  captions,
  captionStyle,
  fontUrls = {},
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const nowSec = frame / fps;

  const active = captions.find(
    (c) => nowSec >= c.startSec && nowSec <= c.endSec
  );

  const fontCss = [
    fontUrls.playpen
      ? `@font-face { font-family: 'Playpen Sans Arabic'; src: url('${fontUrls.playpen}') format('truetype'); font-weight: 100 900; }`
      : "",
    fontUrls.cairo
      ? `@font-face { font-family: 'Cairo'; src: url('${fontUrls.cairo}') format('woff2'); font-weight: 200 1000; }`
      : "",
    fontUrls.markazi
      ? `@font-face { font-family: 'Markazi Text'; src: url('${fontUrls.markazi}') format('truetype'); font-weight: 400 700; }`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  if (!active) {
    return fontCss ? <style>{fontCss}</style> : null;
  }

  const isRtl = active.rtl ?? ARABIC_RE.test(active.text);
  const styleCfg = {
    font: captionStyle?.font ?? "playpen",
    animation: captionStyle?.animation ?? "pop",
    position: captionStyle?.position ?? "bottom",
    fontSize: captionStyle?.fontSize ?? 54,
    highlightColor: captionStyle?.highlightColor ?? "#FACC15",
    keywordColor: captionStyle?.keywordColor ?? "#FF3030",
    highlightKeywords: captionStyle?.highlightKeywords ?? [],
    backgroundColor: captionStyle?.backgroundColor ?? "rgba(10, 12, 18, 0.72)",
  };

  const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const sortedKeywords = [...styleCfg.highlightKeywords]
    .map((k) => k.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const keywordRegex =
    sortedKeywords.length > 0
      ? new RegExp(`(?<![\\p{L}\\p{N}])(${sortedKeywords.map(escapeRegex).join("|")})(?![\\p{L}\\p{N}])`, "giu")
      : null;

  const renderKeywordText = (text: string) => {
    if (!keywordRegex) return <span>{text}</span>;
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    keywordRegex.lastIndex = 0;
    let match: RegExpExecArray | null;
    let partIdx = 0;
    while ((match = keywordRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push(
          <span key={`t-${partIdx++}`}>{text.slice(lastIndex, match.index)}</span>
        );
      }
      parts.push(
        <span
          key={`kw-${partIdx++}`}
          style={{
            color: styleCfg.keywordColor,
            fontWeight: 900,
          }}
        >
          {match[0]}
        </span>
      );
      lastIndex = match.index + match[0].length;
    }
    if (lastIndex < text.length) {
      parts.push(<span key={`t-${partIdx++}`}>{text.slice(lastIndex)}</span>);
    }
    return parts.length > 0 ? <>{parts}</> : <span>{text}</span>;
  };

  const startFrame = Math.round(active.startSec * fps);
  const endFrame = Math.max(startFrame + 1, Math.round(active.endSec * fps));
  const localFrame = Math.max(0, frame - startFrame);
  const remainingFrames = Math.max(0, endFrame - frame);

  const exitOpacity = interpolate(remainingFrames, [0, 3], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  let animTransform = "none";
  let animOpacity = 1;

  if (styleCfg.animation === "pop") {
    const s = spring({
      frame: localFrame,
      fps,
      config: { damping: 14, stiffness: 220, mass: 0.7 },
    });
    const scale = interpolate(s, [0, 1], [0.86, 1]);
    const y = interpolate(s, [0, 1], [16, 0]);
    animTransform = `translateY(${y.toFixed(2)}px) scale(${scale.toFixed(4)})`;
    animOpacity = Math.min(1, localFrame / 3) * exitOpacity;
  } else if (styleCfg.animation === "slide-up") {
    const s = spring({
      frame: localFrame,
      fps,
      config: { damping: 18, stiffness: 180, mass: 0.8 },
    });
    const y = interpolate(s, [0, 1], [28, 0]);
    animTransform = `translateY(${y.toFixed(2)}px)`;
    animOpacity = Math.min(1, localFrame / 4) * exitOpacity;
  } else if (styleCfg.animation === "fade") {
    animOpacity = Math.min(1, localFrame / 5) * exitOpacity;
  }

  const positionStyle: React.CSSProperties =
    styleCfg.position === "top"
      ? { top: 180 }
      : styleCfg.position === "center"
        ? { top: "50%", transform: "translateY(-50%)" }
        : { bottom: 180 };

  return (
    <>
      {fontCss ? <style>{fontCss}</style> : null}
      <div
        style={{
          position: "absolute",
          left: 64,
          right: 64,
          display: "flex",
          justifyContent: "center",
          pointerEvents: "none",
          ...positionStyle,
        }}
      >
        <div
          dir={isRtl ? "rtl" : "ltr"}
          style={{
            background: styleCfg.backgroundColor,
            backdropFilter: "blur(8px)",
            borderRadius: 20,
            padding: "14px 26px",
            textAlign: "center",
            fontSize: styleCfg.fontSize,
            fontWeight: 800,
            lineHeight: 1.35,
            color: "#FFFFFF",
            textShadow: "0 2px 10px rgba(0, 0, 0, 0.65)",
            fontFamily: FONT_FAMILIES[styleCfg.font] ?? FONT_FAMILIES.playpen,
            maxWidth: "100%",
            wordBreak: "break-word",
            transform: animTransform,
            opacity: animOpacity,
          }}
        >
          {active.words && active.words.length > 0 ? (
            active.words.map((w, idx) => {
              const isHighlighted = nowSec >= w.startSec && nowSec <= w.endSec;
              const isKeyword =
                keywordRegex !== null &&
                new RegExp(`^(${sortedKeywords.map(escapeRegex).join("|")})$`, "i").test(
                  w.text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")
                );
              return (
                <span
                  key={`${idx}-${w.text}`}
                  style={{
                    color: isKeyword
                      ? styleCfg.keywordColor
                      : isHighlighted
                        ? styleCfg.highlightColor
                        : "#FFFFFF",
                    fontWeight: isKeyword ? 900 : 800,
                    transition: "color 80ms linear",
                  }}
                >
                  {w.text}
                  {idx < active.words!.length - 1 ? " " : ""}
                </span>
              );
            })
          ) : (
            renderKeywordText(active.text)
          )}
        </div>
      </div>
    </>
  );
};
