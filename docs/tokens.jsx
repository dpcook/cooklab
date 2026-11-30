// Cook Lab design tokens (v2.0 Canonical).
// Typography: Instrument Sans (headers & all numerals) + IBM Plex Sans (prose & labels) + Arial (manuscript figures).
// Exposed on window.TOKENS / window.getPalette(name, dark) etc.

const PALETTES = {
  rustNavy: {
    name: 'Rust + Navy',
    desc: 'Canonical lab palette. Rust primary (#C2410C) against deep navy (#0F172A) on pure white (#FFFFFF).',
    primary:   { 50:'#FEF3EE', 100:'#FDE2D1', 200:'#FABEA0', 300:'#F59065', 400:'#F07143', 500:'#C2410C', 600:'#9C3409', 700:'#7A2A09', 800:'#5C210A', 900:'#3E1806', hex:'#C2410C' },
    secondary: { 50:'#F8FAFC', 100:'#E2E8F0', 200:'#CBD5E1', 300:'#94A3B8', 400:'#64748B', 500:'#334155', 600:'#1E293B', 700:'#0F172A', 800:'#0A1120', 900:'#050813', hex:'#0F172A' },
    tertiary:  { 50:'#FFFFFF', 100:'#FDFEFE', 200:'#F8FAFC', 300:'#F1F5F9', 400:'#E2E8F0', 500:'#CBD5E1', 600:'#94A3B8', 700:'#64748B', 800:'#334155', 900:'#0F172A', hex:'#F8FAFC' },
    neutral:   { 50:'#F1F4F8', 100:'#E0E5EC', 200:'#C1CBD6', 300:'#A3B0BE', 400:'#8794A5', 500:'#64748B', 600:'#4F5E72', 700:'#334155', 800:'#1E293B', 900:'#0F172A', hex:'#334155' },
    accent:    { hex:'#0D9488', name:'Teal (subtle ovarian accent)' },
  },
  rustTeal: {
    name: 'Rust + Teal',
    desc: 'Rust stays primary; teal plays a larger secondary role for ovarian-cancer thematic moments.',
    primary:   { 50:'#FEF3EE', 100:'#FDE2D1', 200:'#FABEA0', 300:'#F59065', 400:'#F07143', 500:'#C2410C', 600:'#9C3409', 700:'#7A2A09', 800:'#5C210A', 900:'#3E1806', hex:'#C2410C' },
    secondary: { 50:'#ECFDF5', 100:'#D1FAE8', 200:'#A2F1D5', 300:'#5EDDB9', 400:'#2BC09A', 500:'#0D9488', 600:'#0B7A70', 700:'#0A5F58', 800:'#0A4541', 900:'#08302D', hex:'#0D9488' },
    tertiary:  { 50:'#FFFFFF', 100:'#FDFEFE', 200:'#F7FBFA', 300:'#EDF5F2', 400:'#D6E4DF', 500:'#B3C6C0', 600:'#879A94', 700:'#5D6F69', 800:'#394843', 900:'#161F1C', hex:'#F7FBFA' },
    neutral:   { 50:'#F2F5F4', 100:'#E2E7E5', 200:'#C6CFCC', 300:'#A8B4B0', 400:'#8A9893', 500:'#667671', 600:'#4F5D58', 700:'#3B4641', 800:'#28312D', 900:'#171C1A', hex:'#4F5D58' },
    accent:    { hex:'#0F172A', name:'Navy (accent)' },
  },
  warmResearch: {
    name: 'Warm Research',
    desc: 'Softer terracotta with muted sage-teal for patient-facing or outreach materials.',
    primary:   { 50:'#FDF4EF', 100:'#FAE6D9', 200:'#F2C9AD', 300:'#E7A47C', 400:'#D87F55', 500:'#B95A36', 600:'#9A4726', 700:'#78371E', 800:'#582818', 900:'#3B1B10', hex:'#B95A36' },
    secondary: { 50:'#F2F6F5', 100:'#DFE9E7', 200:'#BCD0CC', 300:'#93B4AE', 400:'#6F9690', 500:'#527974', 600:'#425F5B', 700:'#344A46', 800:'#233331', 900:'#131D1B', hex:'#527974' },
    tertiary:  { 50:'#FDFBF7', 100:'#F7F1E6', 200:'#ECE2CC', 300:'#D9C9A9', 400:'#BFAB85', 500:'#9D8A64', 600:'#7A6B4D', 700:'#5A4F39', 800:'#3C3426', 900:'#211D15', hex:'#FDFBF7' },
    neutral:   { 50:'#F3F1ED', 100:'#E3DFD7', 200:'#C7C0B2', 300:'#A9A08D', 400:'#8D8370', 500:'#6F6656', 600:'#574F43', 700:'#413B31', 800:'#2B2721', 900:'#171410', hex:'#574F43' },
    accent:    { hex:'#B95A36', name:'Terracotta' },
  },
};

const TYPE_PAIRINGS = {
  instrumentPlex: {
    name: 'Instrument Sans + IBM Plex Sans (Canonical)',
    display:  "'Instrument Sans', system-ui, sans-serif",
    numeral:  "'Instrument Sans', system-ui, sans-serif",
    body:     "'IBM Plex Sans', system-ui, sans-serif",
    mono:     "'JetBrains Mono', ui-monospace, monospace",
    displayWeight: 600,
    titleSlideBaseWeight: 400, // T3 title slide: 400 base + 600 pure white emphasis
    displayTracking: '-0.025em',
  },
  journalArial: {
    name: 'Arial (Strict Nature & Cell Press Manuscripts)',
    display:  'Arial, Helvetica, sans-serif',
    numeral:  'Arial, Helvetica, sans-serif',
    body:     'Arial, Helvetica, sans-serif',
    mono:     "'JetBrains Mono', ui-monospace, monospace",
    displayWeight: 400, // Nature policy: bold ONLY on panel letters (a-i)
    displayTracking: '0',
  },
};

function makeTheme(paletteName, dark) {
  const p = PALETTES[paletteName] || PALETTES.rustNavy;
  if (dark) {
    return {
      palette: p,
      name: p.name,
      dark: true,
      bg:            p.secondary[800] || '#0A1120',
      surface:       p.secondary[700] || '#0F172A',
      surfaceAlt:    p.secondary[600] || '#1E293B',
      elevated:      p.secondary[600] || '#1E293B',
      border:        'rgba(255,255,255,0.10)',
      borderStrong:  'rgba(255,255,255,0.20)',
      text:          '#F8FAFC',
      textSecondary: '#E2E8F0',
      textMuted:     '#CBD5E1',
      textFaint:     '#94A3B8',
      primary:       p.primary[400],
      primaryHover:  p.primary[300],
      primarySoft:   p.primary[900],
      onPrimary:     '#FFFFFF',
      secondary:     p.secondary[100],
      onSecondary:   p.secondary[900],
      success: '#10B981', warning: '#F59E0B', danger: '#EF4444', info: '#3B82F6',
    };
  }
  return {
    palette: p,
    name: p.name,
    dark: false,
    bg:            '#FFFFFF',
    surface:       '#FFFFFF',
    surfaceAlt:    p.tertiary[200] || '#F8FAFC',
    elevated:      '#FFFFFF',
    border:        '#E2E8F0',
    borderStrong:  '#CBD5E1',
    text:          '#0F172A',
    textSecondary: '#1E293B',
    textMuted:     '#334155',
    textFaint:     '#475569',
    primary:       p.primary[500],
    primaryHover:  p.primary[600],
    primarySoft:   p.primary[50],
    onPrimary:     '#FFFFFF',
    secondary:     p.secondary[700],
    onSecondary:   '#FFFFFF',
    success: '#10B981', warning: '#B45309', danger: '#B91C1C', info: '#1D4ED8',
  };
}

// Lab data-viz palettes (v2.0). Full 256-step maps & colour-blind metrics live in tokens/dataviz.json.
const LAB_DATAVIZ = {
  simple: { highlight: '#C2410C', dark: '#475569', slate: '#64748B', slateLight: '#94A3B8', grey: '#CBD5E1', background: '#E2E8F0', ink: '#0F172A' },
  categorical: {
    muted8:  ['#C2410C', '#4870A5', '#E0BC69', '#4F9B9A', '#75525F', '#B2D0E1', '#758B6A', '#222A51'],
    muted12: ['#C2410C', '#3B689E', '#EBD792', '#458F86', '#6E5064', '#A6D6ED', '#92A36F', '#272A4E', '#EEB2B8', '#857157', '#8C8AC7', '#314D33'],
    paired:  ['#DEB49B', '#C2410C', '#B2DAF9', '#3D6EA4', '#BCD8D3', '#498782', '#F9DAA1', '#AB8A4C', '#D5B0D0', '#795671', '#D0DCC4', '#6C7B58'],
    pale:    ['#E8B494', '#CADDF2', '#F5DC98', '#94CCB7', '#C8B3C6', '#DEEBC6', '#B9BDE8', '#E9E4DD'],
    dark:    ['#F07143', '#649DD3', '#F3D178', '#8AC6B7', '#A57591', '#D2E8FB', '#9BAC80', '#7265AD'],
  },
  // Lineage-grouped 13-compartment palette for complex whole-atlas UMAPs (replaces tab20 rainbows)
  atlasLineages: {
    Epithelial:    '#E0A458',
    'T/NK cell':   '#487AA1', 'B cell': '#7BA9CC', 'Plasma cell': '#214266',
    Macrophage:    '#5B8E7D', DC: '#2F6B57', 'Mast cell': '#8CB5A0', Neutrophil: '#A7BEAF',
    Fibroblast:    '#9B8793', Mesothelial: '#C2A898', 'Smooth muscle': '#735F6D',
    Pericyte:      '#B3948B', Endothelial: '#6E859B',
    Ciliated:      '#C2410C',
  },
  epithelialStates: { SecA: '#E6A141', Intermediate: '#C4904C', SecB: '#8C7352', Ciliated: '#C2410C' },
  ovcanHistotypes:  { HGS: '#C2410C', LGS: '#E89A6F', CC: '#2A8C82', EC: '#6D5A8E', MC: '#C4972C', MMMT: '#3B6E9C', SCCOHT: '#475569' },
  batchWarmNeutral: ['#4A443C', '#9A9082', '#D6CFC4'],
  cellTypes: { Epi_Secretory: '#E6A141', Epi_Secretory_Polar: '#8C7352', Epi_Ciliated: '#C2410C', Mesothelial: '#D4A574', Fibroblast: '#DDD5CA', Smooth_Muscle: '#D17A8C', Pericyte: '#B88A8A', Endothelial: '#7D4E4E', T_cell: '#7FAED4', NK_cell: '#56AFC4', B_cell: '#6C79B8', Plasma_cell: '#8A68AC', Macrophage: '#87AD87', DC: '#4D8B68', Neutrophil: '#7D964B', Mast: '#94A17C', Erythrocyte: '#CD5C5C', Other: '#CBD5E1' },
  vibrant: {
    mosaic: ['#E63A2E', '#F6B93B', '#1FAF7A', '#1E8FE0', '#7E57C2', '#D9478F', '#F28A30', '#2F6FA0'],
    warm:   ['#F6B93B', '#F28A30', '#EB6235', '#C2410C', '#9F1D4F', '#5B2A86', '#21508F'],
    cool:   ['#21508F', '#1E8FE0', '#2BC09A', '#1FAF7A', '#9ED8F0', '#EAF2F6', '#E63A2E'],
  },
  maps: {
    rust:        ['#FDF5EF', '#F8DFCD', '#F1C6A9', '#E9A984', '#E18B5E', '#D86D39', '#CA5116', '#B53E00', '#962E02', '#7A2204', '#5B2010'],
    spatialRust: ['#FDECE0', '#F6B48E', '#E3743D', '#C2410C', '#7A2204'],
    slate:       ['#F4F7FB', '#D3DEEA', '#B4C5D7', '#98ADC4', '#7F97B2', '#6983A1', '#587292', '#485F80', '#374B6A', '#263652', '#16213A'],
    ember:       ['#FDF5DF', '#FADDA5', '#F3B769', '#E78F39', '#D76821', '#C14F2E', '#A7403E', '#873548', '#622A4D', '#372148', '#101934'],
    slateRust:   ['#244877', '#456B95', '#6689AD', '#90ABC7', '#C4D2E1', '#F7F6F5', '#F4D3C2', '#E1A07F', '#C26E45', '#A14013', '#7D2604'],
  },
};

const RADIUS_MODES = {
  sharp: { xs:2, sm:4, md:6,  lg:10, xl:14, pill:999 },
  soft:  { xs:3, sm:6, md:10, lg:14, xl:20, pill:999 },
  round: { xs:6, sm:10, md:16, lg:22, xl:28, pill:999 },
};
const SPACING = [0,2,4,6,8,12,16,20,24,32,40,48,64,80,96,128];
const SHADOWS = {
  none: 'none',
  xs:  '0 1px 2px rgba(15,23,42,0.05)',
  sm:  '0 2px 6px rgba(15,23,42,0.07)',
  md:  '0 6px 18px rgba(15,23,42,0.09)',
  lg:  '0 12px 32px rgba(15,23,42,0.12)',
  xl:  '0 24px 64px rgba(15,23,42,0.16)',
};

if (typeof window !== 'undefined') {
  Object.assign(window, { PALETTES, TYPE_PAIRINGS, LAB_DATAVIZ, RADIUS_MODES, SPACING, SHADOWS, makeTheme });
}
