const {
  AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig,
  Img, interpolate, spring
} = require('remotion');
const React = require('react');

// ── Constants ─────────────────────────────────────────────────────────────
const BRAND_COLOR  = '#C9A84C';
const TEXT_COLOR   = '#FFFFFF';
const CROSSFADE    = 20; // frames of overlap between sections for smooth blending

// ── Animation hooks — ALL use RELATIVE frames (0 = start of this Sequence) ──
// Remotion resets useCurrentFrame() to 0 at the start of each <Sequence>,
// so startFrame must always be 0 or a small offset within the sequence.

function useFadeIn(durationFrames = 18) {
  const frame = useCurrentFrame();
  return interpolate(frame, [0, durationFrames], [0, 1], {
    extrapolateLeft:  'clamp',
    extrapolateRight: 'clamp',
  });
}

function useFadeOut(sequenceDuration, durationFrames = 18) {
  const frame = useCurrentFrame();
  return interpolate(
    frame,
    [sequenceDuration - durationFrames, sequenceDuration],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );
}

function useCrossfadeOpacity(sequenceDuration, fadeFrames = 18) {
  const fadeIn  = useFadeIn(fadeFrames);
  const fadeOut = useFadeOut(sequenceDuration, fadeFrames);
  return Math.min(fadeIn, fadeOut);
}

function useSlideUp(distance = 40, durationFrames = 25) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = spring({
    frame,
    fps,
    config: { damping: 80, stiffness: 120, mass: 0.8 },
  });
  return interpolate(progress, [0, 1], [distance, 0], { extrapolateRight: 'clamp' });
}

function useZoomIn(scale = 1.06, durationFrames = 90) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = spring({
    frame,
    fps,
    config: { damping: 200, stiffness: 8, mass: 1.2 },
  });
  return interpolate(progress, [0, 1], [scale, 1], { extrapolateRight: 'clamp' });
}

// ── Section components ────────────────────────────────────────────────────

function HeroSection({ screenshot, businessName, tagline, accentColor }) {
  const DURATION = 90;
  const opacity  = useCrossfadeOpacity(DURATION, 20);
  const scale    = useZoomIn(1.06, DURATION);
  const titleY   = useSlideUp(35, 30);

  return (
    <AbsoluteFill style={{ opacity }}>
      <AbsoluteFill>
        <Img
          src={screenshot}
          style={{
            width: '100%', height: '100%',
            objectFit: 'cover',
            transform: `scale(${scale})`,
            transformOrigin: 'center center',
          }}
        />
      </AbsoluteFill>

      {/* Dark gradient overlay */}
      <AbsoluteFill style={{
        background: 'linear-gradient(to bottom, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.75) 100%)',
      }} />

      {/* Business name + tagline */}
      <AbsoluteFill style={{
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'flex-end',
        paddingBottom: 130,
        transform: `translateY(${titleY}px)`,
      }}>
        <div style={{
          fontFamily:   "'Syne', 'Archivo Black', sans-serif",
          fontSize:     54,
          fontWeight:   800,
          color:        TEXT_COLOR,
          letterSpacing: -1,
          textAlign:    'center',
          lineHeight:   1.1,
          textShadow:   '0 2px 24px rgba(0,0,0,0.6)',
          padding:      '0 40px',
        }}>
          {businessName}
        </div>
        <div style={{
          fontFamily:    "'DM Sans', sans-serif",
          fontSize:      20,
          fontWeight:    300,
          color:         accentColor || BRAND_COLOR,
          marginTop:     14,
          letterSpacing: 3,
          textTransform: 'uppercase',
        }}>
          {tagline}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

function ScreenSection({ screenshot, sequenceDuration, direction = 'up' }) {
  const opacity = useCrossfadeOpacity(sequenceDuration, 20);
  const slideY  = useSlideUp(direction === 'up' ? 45 : -45, 28);

  return (
    <AbsoluteFill style={{
      opacity,
      transform: `translateY(${slideY}px)`,
    }}>
      <Img
        src={screenshot}
        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
      />
    </AbsoluteFill>
  );
}

function CTASection({ screenshot, accentColor }) {
  const DURATION   = 110;
  const opacity    = useCrossfadeOpacity(DURATION, 20);
  const frame      = useCurrentFrame();
  const { fps }    = useVideoConfig();

  const badgeScale = spring({
    frame: Math.max(0, frame - 15), // delay badge pop by 15 frames
    fps,
    config: { damping: 60, stiffness: 200, mass: 0.5 },
  });

  return (
    <AbsoluteFill style={{ opacity }}>
      <AbsoluteFill>
        <Img
          src={screenshot}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      </AbsoluteFill>

      {/* Bottom gradient */}
      <AbsoluteFill style={{
        background: 'linear-gradient(to top, rgba(0,0,0,0.92) 0%, transparent 55%)',
      }} />

      {/* CTA badge */}
      <AbsoluteFill style={{
        display:        'flex',
        flexDirection:  'column',
        alignItems:     'center',
        justifyContent: 'flex-end',
        paddingBottom:  110,
        transform:      `scale(${badgeScale})`,
      }}>
        <div style={{
          background:    accentColor || BRAND_COLOR,
          color:         '#000',
          fontFamily:    "'Syne', 'Archivo Black', sans-serif",
          fontSize:      28,
          fontWeight:    800,
          padding:       '20px 52px',
          borderRadius:  4,
          letterSpacing: 1,
          textTransform: 'uppercase',
        }}>
          Get a Site Like This
        </div>
        <div style={{
          fontFamily: "'DM Sans', sans-serif",
          fontSize:   18,
          color:      'rgba(255,255,255,0.55)',
          marginTop:  18,
        }}>
          DexterLabs · dexterlabs.co
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

// ── Main composition ──────────────────────────────────────────────────────

function DemoComposition({ screenshots, businessName, tagline, accentColor }) {

  // Read dataUrl — renderer.js encodes screenshots as base64 data URLs
  const get = (label) => {
    const found = screenshots.find(s => s.label === label);
    return found?.dataUrl || screenshots[0]?.dataUrl;
  };

  // Section durations
  const D_HERO    = 90;
  const D_ABOUT   = 100;
  const D_MENU    = 110;
  const D_GALLERY = 100;
  const D_CTA     = 110;

  // Start frames — sections overlap by CROSSFADE frames for smooth blending
  const F_HERO    = 0;
  const F_ABOUT   = F_HERO    + D_HERO    - CROSSFADE;  // 70
  const F_MENU    = F_ABOUT   + D_ABOUT   - CROSSFADE;  // 150
  const F_GALLERY = F_MENU    + D_MENU    - CROSSFADE;  // 240
  const F_CTA     = F_GALLERY + D_GALLERY - CROSSFADE;  // 320

  return (
    <AbsoluteFill style={{ background: '#0A0A0A' }}>

      {/* Hero — 0 to 90 (3s) */}
      <Sequence from={F_HERO} durationInFrames={D_HERO}>
        <HeroSection
          screenshot={get('hero')}
          businessName={businessName}
          tagline={tagline}
          accentColor={accentColor}
        />
      </Sequence>

      {/* About — 70 to 170 (2.3s–5.7s), fades in over Hero fade-out */}
      <Sequence from={F_ABOUT} durationInFrames={D_ABOUT}>
        <ScreenSection
          screenshot={get('about') || get('stats')}
          sequenceDuration={D_ABOUT}
          direction="up"
        />
      </Sequence>

      {/* Menu — 150 to 260 (5s–8.7s) */}
      <Sequence from={F_MENU} durationInFrames={D_MENU}>
        <ScreenSection
          screenshot={get('menu')}
          sequenceDuration={D_MENU}
          direction="up"
        />
      </Sequence>

      {/* Gallery — 240 to 340 (8s–11.3s) */}
      <Sequence from={F_GALLERY} durationInFrames={D_GALLERY}>
        <ScreenSection
          screenshot={get('gallery') || get('testimonials')}
          sequenceDuration={D_GALLERY}
          direction="up"
        />
      </Sequence>

      {/* CTA — 320 to 430 (10.7s–14.3s) */}
      <Sequence from={F_CTA} durationInFrames={D_CTA}>
        <CTASection
          screenshot={get('contact') || get('hero')}
          accentColor={accentColor}
        />
      </Sequence>

    </AbsoluteFill>
  );
}

module.exports = { DemoComposition };