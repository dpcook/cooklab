// Cook Lab shared React primitives (v2.0 Canonical — Instrument Sans + IBM Plex Sans).

function SpecCard({ theme, title, meta, children, style, padding = 24, height }) {
  return (
    <div style={{
      width: '100%', height: height || '100%',
      background: theme.surface,
      color: theme.text,
      border: `1px solid ${theme.border}`,
      borderRadius: 12,
      padding,
      display: 'flex', flexDirection: 'column',
      fontFamily: theme._fonts?.body || "'IBM Plex Sans',system-ui,sans-serif",
      overflow: 'hidden',
      ...style,
    }}>
      {(title || meta) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 16 }}>
          <div style={{ fontFamily: theme._fonts?.display || "'Instrument Sans',system-ui,sans-serif", fontSize: 14, fontWeight: 600, color: theme.text }}>{title}</div>
          {meta && <div style={{ fontSize: 11.5, fontFamily: theme._fonts?.body, color: theme.textMuted }}>{meta}</div>}
        </div>
      )}
      <div style={{ flex: 1, minHeight: 0 }}>{children}</div>
    </div>
  );
}

function Swatch({ color, label, textColor, size = 'md' }) {
  const h = size === 'lg' ? 38 : size === 'sm' ? 18 : 26;
  return (
    <div style={{ flex: 1, height: h, background: color, position: 'relative' }}>
      {label && (
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 9.5, fontFamily: "'Instrument Sans',system-ui,sans-serif", fontVariantNumeric: 'tabular-nums', color: textColor,
        }}>{label}</div>
      )}
    </div>
  );
}

function ScaleRow({ scale, showHex = false }) {
  const steps = [50,100,200,300,400,500,600,700,800,900];
  return (
    <div style={{ display: 'flex', width: '100%' }}>
      {steps.map((s, i) => (
        <div key={s} style={{ flex: 1, height: 24, background: scale[s], display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {showHex && <span style={{ fontSize: 8.5, fontFamily: "'Instrument Sans',system-ui,sans-serif", fontVariantNumeric: 'tabular-nums', color: i < 5 ? '#0F172A' : '#FFFFFF' }}>{s}</span>}
        </div>
      ))}
    </div>
  );
}

function Numeral({ children, style, size = 14, weight = 600 }) {
  return <span style={{ fontFamily: "'Instrument Sans',system-ui,sans-serif", fontVariantNumeric: 'tabular-nums', fontSize: size, fontWeight: weight, ...style }}>{children}</span>;
}

const MARK_EDGES = [
  ['M18.9 37.88L14.1 30.32L11.39 31.77L15.03 39.96Z', false],
  ['M28.54 44.68L38.36 39.2L37.53 37.28L26.8 40.64Z', false],
  ['M42.89 40.25L52.79 51.72L54.3 50.43L44.47 38.89Z', false],
  ['M43.27 33.55L47.87 19.5L44.48 18.57L41.26 33Z', true],
];
const MARK_STATES = [
  [20.6, 45.7, 8, false],
  [47.8, 13.1, 6.4, true],
  [10.2, 26.3, 5.6, false],
  [41.3, 36.8, 3.8, false],
  [55.8, 53.7, 3.6, false],
];

function CookLabMark({ theme, size = 32, color }) {
  const ramp = theme.palette || {};
  const state = color || (theme.dark ? '#E2E8F0' : (ramp.secondary && ramp.secondary[700]) || '#1E2A44');
  const rust = color || theme.primary;
  const edge = color || (theme.dark ? '#64748B' : '#94A3B8');
  const rustEdge = color || (ramp.primary && ramp.primary[300]) || theme.primary;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" style={{ display: 'block', flexShrink: 0 }}>
      {MARK_EDGES.map(([d, warm], i) => <path key={i} d={d} fill={warm ? rustEdge : edge} />)}
      {MARK_STATES.map(([x, y, r, isRust], i) => <circle key={i} cx={x} cy={y} r={r} fill={isRust ? rust : state} />)}
    </svg>
  );
}

function CookLabWordmark({ theme, size = 22, stacked = false, markSize, color }) {
  const f = theme._fonts?.display || "'Instrument Sans',system-ui,sans-serif";
  const c = color || theme.text;
  if (stacked) {
    return (
      <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-start', gap: 10, color: c }}>
        <CookLabMark theme={theme} size={markSize || size * 1.7} color={color} />
        <div style={{ fontFamily: f, fontWeight: 400, fontSize: size, letterSpacing: '-0.025em', lineHeight: 1 }}>
          cook<span style={{ fontWeight: 600 }}>lab</span>
        </div>
      </div>
    );
  }
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: Math.max(8, size * 0.4), color: c }}>
      <CookLabMark theme={theme} size={markSize || size} color={color} />
      <div style={{ fontFamily: f, fontWeight: 400, fontSize: size, letterSpacing: '-0.025em', lineHeight: 1 }}>
        cook<span style={{ fontWeight: 600 }}>lab</span>
      </div>
    </div>
  );
}

function ArtboardHeader({ theme, sectionNumber, title, description }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
        {sectionNumber && (
          <span style={{ fontFamily: "'Instrument Sans',sans-serif", fontWeight: 600, fontSize: 12, background: '#0F172A', color: '#FFFFFF', padding: '2px 7px', borderRadius: 3, fontVariantNumeric: 'tabular-nums' }}>
            {sectionNumber}
          </span>
        )}
        <div style={{ fontFamily: theme._fonts?.display || "'Instrument Sans',sans-serif", fontWeight: 600, fontSize: 28, letterSpacing: '-0.025em', color: theme.text, lineHeight: 1.12 }}>{title}</div>
      </div>
      {description && <div style={{ fontSize: 13.5, color: theme.textMuted, marginTop: 8, maxWidth: 680, lineHeight: 1.5 }}>{description}</div>}
    </div>
  );
}

function bindFonts(theme, typePairing) {
  return { ...theme, _fonts: typePairing, _radius: theme._radius };
}

if (typeof window !== 'undefined') {
  Object.assign(window, { SpecCard, Swatch, ScaleRow, Numeral, CookLabMark, CookLabWordmark, ArtboardHeader, bindFonts });
}
