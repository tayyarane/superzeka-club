import React from "react";
import {
  AbsoluteFill,
  Audio,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { AtolyeReelProps, AtolyeReelStep } from "./types";

const COLORS = {
  obsidian: "#0B0B0E",
  obsidianCard: "#131319",
  linen: "#F7F6F2",
  linenSubtle: "#EAE7DE",
  ink: "#0D0D0D",
  mutedLight: "#A1A1AA",
  mutedDark: "#52504A",
  accent: "#FF4500",
  hairlineDark: "rgba(247, 246, 242, 0.14)",
  hairlineLight: "#D5D0C3",
};

const FONT_DISPLAY =
  '"Space Grotesk", "Inter", "Noto Sans", "DejaVu Sans", system-ui, -apple-system, sans-serif';
const FONT_SANS =
  '"Inter", "Noto Sans", "DejaVu Sans", system-ui, -apple-system, sans-serif';
const FONT_MONO =
  '"JetBrains Mono", "DejaVu Sans Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

const SceneProgressHeader: React.FC<{
  track: string;
  sceneLabel: string;
  darkSurface: boolean;
}> = ({ track, sceneLabel, darkSurface }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const progress = Math.min(1, Math.max(0, frame / Math.max(1, durationInFrames - 1)));

  const borderCol = darkSurface ? COLORS.hairlineDark : COLORS.hairlineLight;
  const textCol = darkSurface ? COLORS.linen : COLORS.ink;
  const subCol = darkSurface ? COLORS.mutedLight : COLORS.mutedDark;

  return (
    <div
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 30,
      }}
    >
      {/* Üst Akıcı İlerleme Çubuğu */}
      <div
        style={{
          width: "100%",
          height: 10,
          backgroundColor: darkSurface ? "rgba(255,255,255,0.12)" : "rgba(13,13,13,0.10)",
        }}
      >
        <div
          style={{
            width: `${progress * 100}%`,
            height: "100%",
            backgroundColor: COLORS.accent,
          }}
        />
      </div>

      {/* İsviçre Dergi Üst Şeridi */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "32px 64px 26px 64px",
          borderBottom: `2px solid ${borderCol}`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 22,
              height: 22,
              backgroundColor: COLORS.accent,
            }}
          />
          <span
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 34,
              fontWeight: 800,
              letterSpacing: "-0.03em",
              color: textCol,
            }}
          >
            SüperZeka
            <span style={{ fontFamily: FONT_MONO, fontSize: 26, color: COLORS.accent }}>
              .club
            </span>
          </span>
        </div>

        <div
          style={{
            fontFamily: FONT_MONO,
            fontSize: 22,
            fontWeight: 600,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: subCol,
          }}
        >
          {track} • {sceneLabel}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * SAHNE 1 (0–6 sn / 180 kare): Güçlü Kanca Başlık + "02 ATÖLYE • 60 SANİYEDE ÖĞREN"
 * ========================================================================== */
const HookScene: React.FC<{
  badge: string;
  headline: string;
  subline: string;
  track: string;
}> = ({ badge, headline, subline, track }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const badgeIn = spring({ frame, fps, config: { damping: 16, stiffness: 120 } });
  const titleIn = spring({ frame: frame - 8, fps, config: { damping: 16, stiffness: 110 } });
  const subIn = spring({ frame: frame - 20, fps, config: { damping: 18, stiffness: 100 } });
  const exitOpacity = interpolate(frame, [160, 180], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.obsidian,
        color: COLORS.linen,
        padding: "210px 68px 140px 68px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        opacity: exitOpacity,
      }}
    >
      {/* Arka Plan İnce İsviçre Izgara Çizgisi */}
      <div
        style={{
          position: "absolute",
          inset: "150px 44px 72px 44px",
          border: `1px solid ${COLORS.hairlineDark}`,
          pointerEvents: "none",
        }}
      />

      <div style={{ zIndex: 2, marginTop: 48 }}>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 14,
            backgroundColor: COLORS.accent,
            color: "#FFFFFF",
            padding: "14px 26px",
            fontFamily: FONT_MONO,
            fontSize: 25,
            fontWeight: 700,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            transform: `translateY(${interpolate(badgeIn, [0, 1], [28, 0])}px)`,
            opacity: badgeIn,
          }}
        >
          <span>{badge}</span>
        </div>

        <h1
          style={{
            marginTop: 52,
            marginBottom: 0,
            fontFamily: FONT_DISPLAY,
            fontSize: 82,
            fontWeight: 800,
            lineHeight: 1.07,
            letterSpacing: "-0.04em",
            color: COLORS.linen,
            transform: `translateY(${interpolate(titleIn, [0, 1], [48, 0])}px)`,
            opacity: titleIn,
          }}
        >
          {headline}
        </h1>

        <div
          style={{
            marginTop: 44,
            width: 140,
            height: 8,
            backgroundColor: COLORS.accent,
            transform: `scaleX(${titleIn})`,
            transformOrigin: "left center",
          }}
        />

        <p
          style={{
            marginTop: 42,
            fontFamily: FONT_SANS,
            fontSize: 40,
            lineHeight: 1.45,
            color: "#D4D3CC",
            maxWidth: 900,
            transform: `translateY(${interpolate(subIn, [0, 1], [32, 0])}px)`,
            opacity: subIn,
          }}
        >
          {subline}
        </p>
      </div>

      <div
        style={{
          zIndex: 2,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderTop: `2px solid ${COLORS.hairlineDark}`,
          paddingTop: 30,
          fontFamily: FONT_MONO,
          fontSize: 24,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          color: COLORS.mutedLight,
        }}
      >
        <span>3 ADIMDA UYGULA</span>
        <span style={{ color: COLORS.accent }}>{track}</span>
      </div>
    </AbsoluteFill>
  );
};

/* ============================================================================
 * SAHNE 2–4: Adım 01 / 02 / 03 Kinetik Kart + Kopyalanabilir Türkçe Prompt
 * ========================================================================== */
const StepScene: React.FC<{
  step: AtolyeReelStep;
  durationFrames: number;
}> = ({ step, durationFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const cardIn = spring({ frame, fps, config: { damping: 16, stiffness: 115 } });
  const promptIn = spring({ frame: frame - 18, fps, config: { damping: 18, stiffness: 105 } });
  const fadeOut = interpolate(frame, [durationFrames - 18, durationFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Kinetik yazma efekti: prompt metnini ilk ~55 karede pürüzsüz aç
  const revealChars = Math.floor(
    interpolate(frame, [24, 90], [0, step.promptPreview.length], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    })
  );
  const visiblePrompt = step.promptPreview.slice(0, Math.max(1, revealChars));

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.linen,
        color: COLORS.ink,
        padding: "190px 64px 110px 64px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        opacity: fadeOut,
      }}
    >
      <div style={{ zIndex: 2 }}>
        {/* Büyük İsviçre Adım Numarası + Çizgi */}
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            justifyContent: "space-between",
            borderBottom: `3px solid ${COLORS.ink}`,
            paddingBottom: 24,
            transform: `translateY(${interpolate(cardIn, [0, 1], [32, 0])}px)`,
            opacity: cardIn,
          }}
        >
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: 30,
              fontWeight: 700,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: COLORS.accent,
            }}
          >
            ADIM {step.stepNumber} / 03
          </span>
          <span
            style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 120,
              fontWeight: 800,
              lineHeight: 0.85,
              letterSpacing: "-0.05em",
              color: COLORS.ink,
            }}
          >
            {step.stepNumber}
          </span>
        </div>

        {/* Adım Başlığı ve Somut Açıklama */}
        <div
          style={{
            marginTop: 46,
            transform: `translateY(${interpolate(cardIn, [0, 1], [44, 0])}px)`,
            opacity: cardIn,
          }}
        >
          <h2
            style={{
              margin: 0,
              fontFamily: FONT_DISPLAY,
              fontSize: 70,
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.035em",
              color: COLORS.ink,
            }}
          >
            {step.title}
          </h2>
          <p
            style={{
              marginTop: 28,
              marginBottom: 0,
              fontFamily: FONT_SANS,
              fontSize: 38,
              lineHeight: 1.48,
              color: "#32302B",
            }}
          >
            {step.detail}
          </p>
        </div>

        {/* Kopyalanabilir Türkçe Prompt Kutusu */}
        <div
          style={{
            marginTop: 54,
            backgroundColor: COLORS.obsidian,
            border: `2px solid ${COLORS.ink}`,
            borderLeft: `12px solid ${COLORS.accent}`,
            padding: "36px 40px",
            transform: `translateY(${interpolate(promptIn, [0, 1], [40, 0])}px)`,
            opacity: promptIn,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 22,
              fontFamily: FONT_MONO,
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: COLORS.accent,
            }}
          >
            <span>KOPYALANABİLİR TÜRKÇE PROMPT</span>
            <span style={{ color: COLORS.mutedLight }}>CTRL+C</span>
          </div>

          <p
            style={{
              margin: 0,
              fontFamily: FONT_MONO,
              fontSize: 33,
              lineHeight: 1.5,
              color: COLORS.linen,
              whiteSpace: "pre-wrap",
            }}
          >
            &ldquo;{visiblePrompt}&rdquo;
          </p>
        </div>
      </div>

      {/* Alt Kinetik Altyazı Şeridi */}
      <div
        style={{
          backgroundColor: COLORS.linenSubtle,
          border: `2px solid ${COLORS.hairlineLight}`,
          padding: "24px 32px",
          display: "flex",
          alignItems: "center",
          gap: 18,
        }}
      >
        <div
          style={{
            width: 14,
            height: 14,
            backgroundColor: COLORS.accent,
            flexShrink: 0,
          }}
        />
        <span
          style={{
            fontFamily: FONT_SANS,
            fontSize: 30,
            fontWeight: 600,
            color: COLORS.ink,
          }}
        >
          {step.captionLine || `Adım ${step.stepNumber} • ${step.title}`}
        </span>
      </div>
    </AbsoluteFill>
  );
};

/* ============================================================================
 * SAHNE 5 (Son 6 sn / 180 kare): SüperZeka.club/atolye CTA Kapanışı
 * ========================================================================== */
const OutroCtaScene: React.FC<{
  ctaUrl: string;
  ctaHeadline: string;
  ctaSubline: string;
}> = ({ ctaUrl, ctaHeadline, ctaSubline }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const mainIn = spring({ frame, fps, config: { damping: 15, stiffness: 120 } });
  const pillIn = spring({ frame: frame - 14, fps, config: { damping: 16, stiffness: 110 } });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.obsidian,
        color: COLORS.linen,
        padding: "200px 68px 140px 68px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "flex-start",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: "150px 44px 72px 44px",
          border: `1px solid ${COLORS.hairlineDark}`,
          pointerEvents: "none",
        }}
      />

      <div
        style={{
          zIndex: 2,
          width: "100%",
          transform: `translateY(${interpolate(mainIn, [0, 1], [40, 0])}px)`,
          opacity: mainIn,
        }}
      >
        <div
          style={{
            width: 84,
            height: 84,
            backgroundColor: COLORS.obsidianCard,
            border: `2px solid ${COLORS.hairlineDark}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 44,
          }}
        >
          <div style={{ width: 36, height: 36, backgroundColor: COLORS.accent }} />
        </div>

        <p
          style={{
            margin: 0,
            fontFamily: FONT_MONO,
            fontSize: 26,
            fontWeight: 700,
            letterSpacing: "0.18em",
            textTransform: "uppercase",
            color: COLORS.accent,
          }}
        >
          02 / ATÖLYE REHBERİ
        </p>

        <h2
          style={{
            marginTop: 26,
            marginBottom: 0,
            fontFamily: FONT_DISPLAY,
            fontSize: 78,
            fontWeight: 800,
            lineHeight: 1.08,
            letterSpacing: "-0.04em",
            color: COLORS.linen,
          }}
        >
          {ctaHeadline}
        </h2>

        <div
          style={{
            marginTop: 54,
            display: "inline-block",
            backgroundColor: COLORS.accent,
            color: "#FFFFFF",
            padding: "28px 44px",
            fontFamily: FONT_MONO,
            fontSize: 42,
            fontWeight: 700,
            letterSpacing: "-0.01em",
            transform: `scale(${interpolate(pillIn, [0, 1], [0.92, 1])})`,
            opacity: pillIn,
          }}
        >
          {ctaUrl}
        </div>

        <p
          style={{
            marginTop: 46,
            fontFamily: FONT_SANS,
            fontSize: 34,
            lineHeight: 1.45,
            color: COLORS.mutedLight,
          }}
        >
          {ctaSubline}
        </p>
      </div>
    </AbsoluteFill>
  );
};

export const AtolyeReel: React.FC<AtolyeReelProps> = (props) => {
  const frame = useCurrentFrame();

  // Sahne 1 (0-180) ve Sahne 5 (1320-1500) koyu obsidian, Sahne 2-4 (180-1320) keten krem
  const isDarkSurface = frame < 180 || frame >= 1320;
  const sceneLabel =
    frame < 180
      ? "GİRİŞ"
      : frame < 540
        ? "ADIM 01"
        : frame < 900
          ? "ADIM 02"
          : frame < 1320
            ? "ADIM 03"
            : "TAM REHBER";

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.obsidian }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=JetBrains+Mono:wght@500;700&family=Space+Grotesk:wght@700&display=swap&subset=latin-ext');
      `}</style>

      {props.audioSrc ? (
        <Audio
          src={
            /^https?:\/\//i.test(props.audioSrc)
              ? props.audioSrc
              : staticFile(props.audioSrc)
          }
        />
      ) : null}

      <Sequence from={0} durationInFrames={180} name="Scene-01-Hook">
        <HookScene
          badge={props.hookBadge}
          headline={props.hookHeadline}
          subline={props.hookSubline}
          track={props.track}
        />
      </Sequence>

      <Sequence from={180} durationInFrames={360} name="Scene-02-Step-01">
        <StepScene step={props.steps[0]} durationFrames={360} />
      </Sequence>

      <Sequence from={540} durationInFrames={360} name="Scene-03-Step-02">
        <StepScene step={props.steps[1]} durationFrames={360} />
      </Sequence>

      <Sequence from={900} durationInFrames={420} name="Scene-04-Step-03">
        <StepScene step={props.steps[2]} durationFrames={420} />
      </Sequence>

      <Sequence from={1320} durationInFrames={180} name="Scene-05-CTA">
        <OutroCtaScene
          ctaUrl={props.ctaUrl}
          ctaHeadline={props.ctaHeadline}
          ctaSubline={props.ctaSubline}
        />
      </Sequence>

      <SceneProgressHeader
        track={props.track}
        sceneLabel={sceneLabel}
        darkSurface={isDarkSurface}
      />
    </AbsoluteFill>
  );
};
