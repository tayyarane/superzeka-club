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
import {
  HOOK_DURATION_FRAMES,
  OUTRO_DURATION_FRAMES,
  STEP_DURATION_FRAMES,
  type AtolyeReelProps,
  type AtolyeReelStep,
} from "./types";

const COLORS = {
  obsidian: "#0B0B0E",
  obsidianCard: "#13131A",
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

// Reels / TikTok / Shorts UI Güvenli Bölgeleri (1080×1920)
const SAFE_PADDING = {
  top: 170,
  right: 140, // Sağdaki beğeni/yorum/paylaşım ikonları için güvenli alan
  bottom: 280, // Alttaki açıklama/ses/kullanıcı adı barı için güvenli alan
  left: 64,
};

function normalizeForOverlap(text: string): string {
  return text
    .toLocaleLowerCase("tr-TR")
    .replace(/[^a-zçğıöşü0-9\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanNoEllipsis(text: string): string {
  return text
    .replace(/\u2026/g, "")
    .replace(/\.{2,}/g, ".")
    .replace(/\s+/g, " ")
    .trim();
}

function isDuplicateOfDetail(detail: string, promptPreview?: string): boolean {
  if (!promptPreview || promptPreview.trim().length < 24) return true;
  const a = normalizeForOverlap(detail);
  const b = normalizeForOverlap(promptPreview);
  if (!a || !b) return true;
  if (a === b || a.includes(b) || b.includes(a)) return true;

  const wordsA = new Set(a.split(" ").filter((w) => w.length >= 3));
  const wordsB = b.split(" ").filter((w) => w.length >= 3);
  if (wordsA.size === 0 || wordsB.length === 0) return false;

  let overlap = 0;
  for (const w of wordsB) {
    if (wordsA.has(w)) overlap += 1;
  }
  return overlap / wordsB.length >= 0.6;
}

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
          height: 12,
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
          padding: `28px ${SAFE_PADDING.right}px 22px ${SAFE_PADDING.left}px`,
          borderBottom: `2px solid ${borderCol}`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ width: 22, height: 22, backgroundColor: COLORS.accent }} />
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
            fontSize: 21,
            fontWeight: 700,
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

/* Görsel `01 — 02 — 03` Adım Çubuğu */
const StepStepperBar: React.FC<{ activeStep: 1 | 2 | 3 }> = ({ activeStep }) => {
  const steps: Array<{ num: 1 | 2 | 3; label: string }> = [
    { num: 1, label: "01" },
    { num: 2, label: "02" },
    { num: 3, label: "03" },
  ];

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        width: "100%",
        marginBottom: 46,
      }}
    >
      {steps.map((s, idx) => {
        const isActive = s.num === activeStep;
        const isDone = s.num < activeStep;
        return (
          <React.Fragment key={s.label}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 82,
                height: 58,
                backgroundColor: isActive
                  ? COLORS.accent
                  : isDone
                    ? COLORS.ink
                    : "transparent",
                border: `3px solid ${
                  isActive ? COLORS.accent : isDone ? COLORS.ink : COLORS.hairlineLight
                }`,
                fontFamily: FONT_MONO,
                fontSize: 28,
                fontWeight: 800,
                color: isActive || isDone ? "#FFFFFF" : COLORS.mutedDark,
                flexShrink: 0,
              }}
            >
              {s.label}
            </div>
            {idx < steps.length - 1 && (
              <div
                style={{
                  flex: 1,
                  height: 4,
                  backgroundColor: isDone ? COLORS.ink : COLORS.hairlineLight,
                  margin: "0 14px",
                }}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};

/* ============================================================================
 * SAHNE 1 (0–4 sn / 120 kare): Güçlü Kanca Başlık + "02 ATÖLYE • 30 SANİYEDE ÖĞREN"
 * ========================================================================== */
const HookScene: React.FC<{
  badge: string;
  headline: string;
  subline: string;
  track: string;
}> = ({ badge, headline, subline, track }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const badgeIn = spring({ frame, fps, config: { damping: 14, stiffness: 150 } });
  const titleIn = spring({ frame: frame - 6, fps, config: { damping: 15, stiffness: 135 } });
  const subIn = spring({ frame: frame - 14, fps, config: { damping: 16, stiffness: 120 } });
  const exitProgress = interpolate(
    frame,
    [HOOK_DURATION_FRAMES - 12, HOOK_DURATION_FRAMES],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.obsidian,
        color: COLORS.linen,
        padding: `${SAFE_PADDING.top}px ${SAFE_PADDING.right}px ${SAFE_PADDING.bottom}px ${SAFE_PADDING.left}px`,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        opacity: 1 - exitProgress,
        transform: `translateY(${exitProgress * -36}px)`,
      }}
    >
      {/* Arka Plan İnce İsviçre Çerçeve */}
      <div
        style={{
          position: "absolute",
          top: 135,
          left: 38,
          right: 112,
          bottom: 245,
          border: `1px solid ${COLORS.hairlineDark}`,
          pointerEvents: "none",
        }}
      />

      <div style={{ zIndex: 2 }}>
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
            transform: `translateY(${interpolate(badgeIn, [0, 1], [24, 0])}px)`,
            opacity: badgeIn,
          }}
        >
          <span>{badge}</span>
        </div>

        <h1
          style={{
            marginTop: 48,
            marginBottom: 0,
            fontFamily: FONT_DISPLAY,
            fontSize: 88,
            fontWeight: 800,
            lineHeight: 1.06,
            letterSpacing: "-0.04em",
            color: COLORS.linen,
            transform: `translateY(${interpolate(titleIn, [0, 1], [44, 0])}px)`,
            opacity: titleIn,
          }}
        >
          {cleanNoEllipsis(headline)}
        </h1>

        <div
          style={{
            marginTop: 42,
            width: 150,
            height: 8,
            backgroundColor: COLORS.accent,
            transform: `scaleX(${titleIn})`,
            transformOrigin: "left center",
          }}
        />

        <p
          style={{
            marginTop: 38,
            marginBottom: 0,
            fontFamily: FONT_SANS,
            fontSize: 42,
            lineHeight: 1.42,
            color: "#D8D7D0",
            transform: `translateY(${interpolate(subIn, [0, 1], [28, 0])}px)`,
            opacity: subIn,
          }}
        >
          {cleanNoEllipsis(subline)}
        </p>

        <div
          style={{
            marginTop: 56,
            display: "inline-flex",
            alignItems: "center",
            gap: 18,
            borderTop: `2px solid ${COLORS.hairlineDark}`,
            paddingTop: 24,
            fontFamily: FONT_MONO,
            fontSize: 24,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: COLORS.mutedLight,
            opacity: subIn,
          }}
        >
          <span>3 SOMUT ADIM</span>
          <span style={{ color: COLORS.accent }}>•</span>
          <span style={{ color: COLORS.accent }}>{track}</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ============================================================================
 * SAHNE 2–4 (Her biri 7.5 sn / 225 kare): Dikey Ortalanmış Güvenli Alan + Adım Çubuğu
 * ========================================================================== */
const StepScene: React.FC<{
  step: AtolyeReelStep;
  activeStep: 1 | 2 | 3;
}> = ({ step, activeStep }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({ frame, fps, config: { damping: 15, stiffness: 145 } });
  const cardIn = spring({ frame: frame - 12, fps, config: { damping: 16, stiffness: 130 } });
  const exitProgress = interpolate(
    frame,
    [STEP_DURATION_FRAMES - 12, STEP_DURATION_FRAMES],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  const showPromptBox =
    step.cardKind === "prompt" && !isDuplicateOfDetail(step.detail, step.promptPreview);
  const promptText = cleanNoEllipsis(step.promptPreview ?? "");
  const cleanStepTitle = cleanNoEllipsis(step.title);
  const cleanStepDetail = cleanNoEllipsis(step.detail);

  // Canlı daktilo efekti + yanıp sönen turuncu imleç
  const revealChars = Math.floor(
    interpolate(frame, [16, 78], [0, promptText.length], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    })
  );
  const visiblePrompt = promptText.slice(0, Math.max(1, revealChars));
  const cursorVisible = Math.floor(frame / 8) % 2 === 0;

  const fallbackTags =
    step.actionTags && step.actionTags.length >= 2
      ? step.actionTags.slice(0, 3)
      : ["Hızlı Kurulum", "Net Çıktı", "Hemen Uygula"];

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.linen,
        color: COLORS.ink,
        padding: `${SAFE_PADDING.top}px ${SAFE_PADDING.right}px ${SAFE_PADDING.bottom}px ${SAFE_PADDING.left}px`,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        opacity: 1 - exitProgress,
        transform: `translateY(${exitProgress * -30}px)`,
      }}
    >
      <div style={{ zIndex: 2, width: "100%" }}>
        {/* 01 — 02 — 03 Görsel Adım Çubuğu */}
        <div
          style={{
            transform: `translateY(${interpolate(enter, [0, 1], [22, 0])}px)`,
            opacity: enter,
          }}
        >
          <StepStepperBar activeStep={activeStep} />
        </div>

        {/* Büyük Başlık + Kısa Tam Cümle Açıklama */}
        <div
          style={{
            transform: `translateY(${interpolate(enter, [0, 1], [36, 0])}px)`,
            opacity: enter,
          }}
        >
          <h2
            style={{
              margin: 0,
              fontFamily: FONT_DISPLAY,
              fontSize: 74,
              fontWeight: 800,
              lineHeight: 1.07,
              letterSpacing: "-0.035em",
              color: COLORS.ink,
            }}
          >
            {cleanStepTitle}
          </h2>
          <p
            style={{
              marginTop: 26,
              marginBottom: 0,
              fontFamily: FONT_SANS,
              fontSize: 40,
              lineHeight: 1.44,
              color: "#2F2D28",
            }}
          >
            {cleanStepDetail}
          </p>
        </div>

        {/* Gerçek ayrı prompt varsa siyah Prompt Kutusu, yoksa 2–3 etiketli Aksiyon / İş Akışı Kartı */}
        {showPromptBox ? (
          <div
            style={{
              marginTop: 46,
              backgroundColor: COLORS.obsidian,
              border: `2px solid ${COLORS.ink}`,
              borderLeft: `12px solid ${COLORS.accent}`,
              padding: "34px 36px",
              transform: `translateY(${interpolate(cardIn, [0, 1], [32, 0])}px) scale(${interpolate(
                cardIn,
                [0, 1],
                [0.97, 1]
              )})`,
              opacity: cardIn,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 20,
                fontFamily: FONT_MONO,
                fontSize: 21,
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
                lineHeight: 1.48,
                color: COLORS.linen,
                whiteSpace: "pre-wrap",
              }}
            >
              &ldquo;{visiblePrompt}
              <span
                style={{
                  display: "inline-block",
                  width: 14,
                  height: 32,
                  marginLeft: 4,
                  verticalAlign: "middle",
                  backgroundColor: COLORS.accent,
                  opacity: cursorVisible ? 1 : 0,
                }}
              />
              &rdquo;
            </p>
          </div>
        ) : (
          <div
            style={{
              marginTop: 46,
              backgroundColor: "#FFFFFF",
              border: `3px solid ${COLORS.ink}`,
              borderTop: `10px solid ${COLORS.accent}`,
              padding: "34px 36px",
              transform: `translateY(${interpolate(cardIn, [0, 1], [32, 0])}px) scale(${interpolate(
                cardIn,
                [0, 1],
                [0.97, 1]
              )})`,
              opacity: cardIn,
            }}
          >
            <div
              style={{
                fontFamily: FONT_MONO,
                fontSize: 21,
                fontWeight: 700,
                letterSpacing: "0.16em",
                textTransform: "uppercase",
                color: COLORS.accent,
                marginBottom: 22,
              }}
            >
              AKSİYON / İŞ AKIŞI KARTI
            </div>

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 14,
                marginBottom: step.workflowNote ? 24 : 0,
              }}
            >
              {fallbackTags.map((tag, idx) => {
                const pillIn = spring({
                  frame: frame - (16 + idx * 6),
                  fps,
                  config: { damping: 15, stiffness: 140 },
                });
                return (
                  <div
                    key={tag}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 10,
                      backgroundColor: COLORS.linenSubtle,
                      border: `2px solid ${COLORS.ink}`,
                      padding: "12px 20px",
                      fontFamily: FONT_MONO,
                      fontSize: 24,
                      fontWeight: 700,
                      color: COLORS.ink,
                      transform: `translateY(${interpolate(pillIn, [0, 1], [16, 0])}px)`,
                      opacity: pillIn,
                    }}
                  >
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        backgroundColor: COLORS.accent,
                      }}
                    />
                    <span>{tag}</span>
                  </div>
                );
              })}
            </div>

            {step.workflowNote && (
              <p
                style={{
                  margin: 0,
                  fontFamily: FONT_SANS,
                  fontSize: 32,
                  fontWeight: 600,
                  lineHeight: 1.42,
                  color: "#2F2D28",
                }}
              >
                {step.workflowNote}
              </p>
            )}
          </div>
        )}

        {/* Alt Kinetik Özet Çizgisi */}
        <div
          style={{
            marginTop: 36,
            backgroundColor: COLORS.linenSubtle,
            borderLeft: `8px solid ${COLORS.ink}`,
            padding: "20px 26px",
            display: "flex",
            alignItems: "center",
            gap: 16,
            opacity: cardIn,
          }}
        >
          <span
            style={{
              fontFamily: FONT_SANS,
              fontSize: 30,
              fontWeight: 600,
              color: COLORS.ink,
            }}
          >
            {step.captionLine || `Adım ${step.stepNumber}: ${step.title}`}
          </span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ============================================================================
 * SAHNE 5 (Son 4 sn / 120 kare): SüperZeka.club/atolye CTA Kapanışı
 * ========================================================================== */
const OutroCtaScene: React.FC<{
  ctaUrl: string;
  ctaHeadline: string;
  ctaSubline: string;
}> = ({ ctaUrl, ctaHeadline, ctaSubline }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const mainIn = spring({ frame, fps, config: { damping: 14, stiffness: 140 } });
  const pillIn = spring({ frame: frame - 10, fps, config: { damping: 15, stiffness: 130 } });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.obsidian,
        color: COLORS.linen,
        padding: `${SAFE_PADDING.top}px ${SAFE_PADDING.right}px ${SAFE_PADDING.bottom}px ${SAFE_PADDING.left}px`,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "flex-start",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 135,
          left: 38,
          right: 112,
          bottom: 245,
          border: `1px solid ${COLORS.hairlineDark}`,
          pointerEvents: "none",
        }}
      />

      <div
        style={{
          zIndex: 2,
          width: "100%",
          transform: `translateY(${interpolate(mainIn, [0, 1], [34, 0])}px)`,
          opacity: mainIn,
        }}
      >
        <div
          style={{
            width: 82,
            height: 82,
            backgroundColor: COLORS.obsidianCard,
            border: `2px solid ${COLORS.hairlineDark}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 40,
          }}
        >
          <div style={{ width: 34, height: 34, backgroundColor: COLORS.accent }} />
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
            marginTop: 24,
            marginBottom: 0,
            fontFamily: FONT_DISPLAY,
            fontSize: 80,
            fontWeight: 800,
            lineHeight: 1.07,
            letterSpacing: "-0.04em",
            color: COLORS.linen,
          }}
        >
          {ctaHeadline}
        </h2>

        <div
          style={{
            marginTop: 48,
            display: "inline-block",
            backgroundColor: COLORS.accent,
            color: "#FFFFFF",
            padding: "26px 40px",
            fontFamily: FONT_MONO,
            fontSize: 40,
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
            marginTop: 42,
            marginBottom: 0,
            fontFamily: FONT_SANS,
            fontSize: 34,
            lineHeight: 1.44,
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

  const step1Start = HOOK_DURATION_FRAMES; // 120
  const step2Start = step1Start + STEP_DURATION_FRAMES; // 345
  const step3Start = step2Start + STEP_DURATION_FRAMES; // 570
  const outroStart = step3Start + STEP_DURATION_FRAMES; // 795

  const isDarkSurface = frame < step1Start || frame >= outroStart;
  const sceneLabel =
    frame < step1Start
      ? "GİRİŞ"
      : frame < step2Start
        ? "ADIM 01"
        : frame < step3Start
          ? "ADIM 02"
          : frame < outroStart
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

      <Sequence from={0} durationInFrames={HOOK_DURATION_FRAMES} name="Scene-01-Hook">
        <HookScene
          badge={props.hookBadge}
          headline={props.hookHeadline}
          subline={props.hookSubline}
          track={props.track}
        />
      </Sequence>

      <Sequence from={step1Start} durationInFrames={STEP_DURATION_FRAMES} name="Scene-02-Step-01">
        <StepScene step={props.steps[0]} activeStep={1} />
      </Sequence>

      <Sequence from={step2Start} durationInFrames={STEP_DURATION_FRAMES} name="Scene-03-Step-02">
        <StepScene step={props.steps[1]} activeStep={2} />
      </Sequence>

      <Sequence from={step3Start} durationInFrames={STEP_DURATION_FRAMES} name="Scene-04-Step-03">
        <StepScene step={props.steps[2]} activeStep={3} />
      </Sequence>

      <Sequence from={outroStart} durationInFrames={OUTRO_DURATION_FRAMES} name="Scene-05-CTA">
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
