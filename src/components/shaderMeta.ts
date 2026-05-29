// Per-shader metadata: descriptions, param hints, and tags.
// Each shader has its OWN specific color params — no generic shared "tint".

export type ParamHint = {
  label: string;
  description: string;
  min?: number;
  max?: number;
  step?: number;
  semantic?: "speed" | "size" | "intensity" | "angle" | "position" | "color" | "distance";
};

export type ShaderMeta = {
  description: string;
  params?: Record<string, ParamHint>;
  tags?: string[];
};

// ─── Common float param hints ─────────────────────────────────────

const SPEED: ParamHint = { label: "Speed", description: "Animation speed. 0 = frozen, 1 = default.", min: 0, max: 3, step: 0.05, semantic: "speed" };
const BRIGHTNESS: ParamHint = { label: "Brightness", description: "Dot brightness multiplier.", min: 0.2, max: 3, step: 0.05, semantic: "intensity" };
const DOT_SIZE: ParamHint = { label: "Dot Size", description: "Radius of each dot.", min: 0.1, max: 3, step: 0.05, semantic: "size" };
const GRID_DENSITY: ParamHint = { label: "Grid Density", description: "Dot spacing. Higher = denser.", min: 0.1, max: 3, step: 0.05, semantic: "size" };
const PATTERN_SCALE: ParamHint = { label: "Pattern Scale", description: "Scales the wave pattern.", min: 0.1, max: 4, step: 0.05, semantic: "size" };
const VIGNETTE: ParamHint = { label: "Vignette", description: "Edge darkening strength.", min: 0, max: 2, step: 0.05, semantic: "intensity" };
const HORIZON: ParamHint = { label: "Horizon", description: "Vertical horizon position.", min: -0.5, max: 0.3, step: 0.01, semantic: "position" };
const AMPLITUDE: ParamHint = { label: "Amplitude", description: "Wave height.", min: 0, max: 2, step: 0.05, semantic: "intensity" };
const DEPTH_FADE: ParamHint = { label: "Depth Fade", description: "Distance fade strength.", min: 0, max: 3, step: 0.05, semantic: "distance" };
const BG: ParamHint = { label: "Background", description: "Background color.", semantic: "color" };

function dots3DFloats(): Record<string, ParamHint> {
  return { speed: SPEED, brightness: BRIGHTNESS, dotSize: DOT_SIZE, gridDensity: GRID_DENSITY, patternScale: PATTERN_SCALE, vignette: VIGNETTE, horizon: HORIZON, amplitude: AMPLITUDE, depthFade: DEPTH_FADE };
}

function dotsFlatFloats(): Record<string, ParamHint> {
  return { speed: SPEED, brightness: BRIGHTNESS, dotSize: DOT_SIZE, gridDensity: GRID_DENSITY, patternScale: PATTERN_SCALE, vignette: VIGNETTE };
}

function simpleTint(desc: string, tags: string[]): ShaderMeta {
  return { description: desc, params: { ...dots3DFloats(), background: BG, tint: { label: "Dot Color", description: "Primary dot color.", semantic: "color" } }, tags };
}

function flatTint(desc: string, tags: string[], tintLabel = "Dot Color"): ShaderMeta {
  return { description: desc, params: { ...dotsFlatFloats(), background: BG, tint: { label: tintLabel, description: "Primary dot color.", semantic: "color" } }, tags };
}

// ─── Per-shader metadata ──────────────────────────────────────────

export const SHADER_META: Record<string, ShaderMeta> = {
  // ── Dots 3D — Simple (tint + background) ──
  Ocean: simpleTint("Gentle rolling ocean waves with foam-like dot highlights.", ["water", "waves", "calm"]),
  Wavy: simpleTint("Smooth sinusoidal waves flowing across the grid.", ["waves", "smooth", "minimal"]),
  Mountains: simpleTint("Layered mountain ridges with depth parallax.", ["terrain", "landscape", "nature"]),
  Standing: simpleTint("Standing wave interference — dots vibrate creating nodes.", ["physics", "interference"]),
  Pulse: simpleTint("Radial pulse expanding outward from center.", ["radial", "pulse", "expanding"]),
  Terrain: simpleTint("Procedural terrain with rolling hills from noise.", ["terrain", "noise", "procedural"]),
  Helix: simpleTint("Double helix spiral rotating through the dot field.", ["spiral", "helix", "rotation"]),
  Breathe: simpleTint("Slow breathing expansion and contraction.", ["ambient", "calm", "meditation"]),
  Heartbeat: simpleTint("Sharp cardiac pulse pattern.", ["heart", "pulse", "sharp"]),
  Glitch: simpleTint("Digital glitch artifacts with random displacement.", ["glitch", "digital", "cyberpunk"]),
  Eruption: simpleTint("Volcanic eruption — dots blast upward.", ["explosion", "volcanic", "dramatic"]),
  Ripsaw: simpleTint("Sawtooth wave creating sharp ridges.", ["sawtooth", "sharp", "industrial"]),
  Cascade: simpleTint("Cascading waterfall steps in terraced layers.", ["waterfall", "cascade", "steps"]),
  Shockwave: simpleTint("Expanding shockwave ring through the field.", ["shockwave", "ring", "explosion"]),
  "Ice Cubes": simpleTint("Frozen ice cube facets with crystalline refraction.", ["ice", "frozen", "crystal"]),

  // ── Dots 3D — Dual color (DNA) ──
  DNA: {
    description: "Double helix DNA strand with two-tone coloring.",
    params: { ...dots3DFloats(), background: BG, tint: { label: "Strand A", description: "First strand color.", semantic: "color" }, tint2: { label: "Strand B", description: "Second strand color.", semantic: "color" } },
    tags: ["dna", "biology", "helix", "two-tone"],
  },

  // ── Dots 3D — Multi-color (shader-specific params) ──
  "Pixel Cross": {
    description: "Pixelated cross pattern with temperature gradient.",
    params: { ...dots3DFloats(), background: BG, coldColor: { label: "Cold", description: "Low elevation color.", semantic: "color" }, midColor: { label: "Mid", description: "Medium elevation.", semantic: "color" }, hotColor: { label: "Hot", description: "Peak elevation.", semantic: "color" } },
    tags: ["pixel", "retro", "cross"],
  },
  Crystal: {
    description: "Crystalline facets with prismatic color shifts.",
    params: { ...dots3DFloats(), background: BG, prismBase: { label: "Base", description: "Crystal base color.", semantic: "color" }, prismHighlight: { label: "Highlight", description: "Crystal specular.", semantic: "color" } },
    tags: ["crystal", "geometric", "prismatic"],
  },
  "Neon Grid": {
    description: "Cyberpunk neon grid with 6-color procedural palette.",
    params: { ...dots3DFloats(), background: BG, neonLime: { label: "Lime", description: "Neon lime.", semantic: "color" }, neonYellow: { label: "Yellow", description: "Neon yellow.", semantic: "color" }, neonOrange: { label: "Orange", description: "Neon orange.", semantic: "color" }, neonPink: { label: "Pink", description: "Neon pink.", semantic: "color" }, neonPurple: { label: "Purple", description: "Neon purple.", semantic: "color" }, neonBlue: { label: "Blue", description: "Neon blue.", semantic: "color" }, neonDimColor: { label: "Dim", description: "Off-tile color.", semantic: "color" } },
    tags: ["neon", "cyberpunk", "multicolor"],
  },
  Towers: {
    description: "City skyline towers of varying heights.",
    params: { ...dots3DFloats(), background: BG, deepBlue: { label: "Deep", description: "Tower base shadow.", semantic: "color" }, brightBlue: { label: "Bright", description: "Tower body.", semantic: "color" }, amber: { label: "Peak", description: "Tower cap glow.", semantic: "color" } },
    tags: ["city", "towers", "skyline"],
  },
  "Neon Lines": {
    description: "Flowing neon light trails.",
    params: { ...dots3DFloats(), background: BG, cyanColor: { label: "Cyan", description: "Primary neon.", semantic: "color" }, greenColor: { label: "Green", description: "Secondary neon.", semantic: "color" } },
    tags: ["neon", "lines", "glow"],
  },
  Wires: {
    description: "Wire mesh surface with interconnected lines.",
    params: { ...dots3DFloats(), background: BG, dimColor: { label: "Dim", description: "Dark wire.", semantic: "color" }, cyanColor: { label: "Wire", description: "Main wire color.", semantic: "color" }, whiteColor: { label: "Highlight", description: "Wire highlight.", semantic: "color" } },
    tags: ["wireframe", "mesh", "technical"],
  },
  Vortex: {
    description: "Swirling vortex pulling dots inward.",
    params: { ...dots3DFloats(), background: BG, deep: { label: "Deep", description: "Darkest depth.", semantic: "color" }, mid: { label: "Mid", description: "Mid-depth.", semantic: "color" }, bright: { label: "Bright", description: "Near-surface.", semantic: "color" }, hot: { label: "Hot", description: "Center peak.", semantic: "color" } },
    tags: ["vortex", "spiral", "swirl"],
  },
  Equalizer: {
    description: "Audio equalizer bars bouncing to a beat.",
    params: { ...dots3DFloats(), background: BG, slabColor: { label: "Slab", description: "Bar body color.", semantic: "color" }, brightColor: { label: "Bright", description: "Bar peak.", semantic: "color" }, wireColor: { label: "Wire", description: "Floor wireframe.", semantic: "color" } },
    tags: ["audio", "music", "equalizer"],
  },
  Fibers: {
    description: "Organic fiber strands weaving through the field.",
    params: { ...dots3DFloats(), background: BG, dark: { label: "Dark", description: "Fiber shadow.", semantic: "color" }, steel: { label: "Steel", description: "Fiber body.", semantic: "color" }, edgeLight: { label: "Edge", description: "Edge highlight.", semantic: "color" }, sparkle: { label: "Sparkle", description: "Specular tip.", semantic: "color" } },
    tags: ["organic", "fibers", "weave"],
  },
  "Hex Grid": {
    description: "Hexagonal honeycomb displacement.",
    params: { ...dots3DFloats(), background: BG, darkBlue: { label: "Dark", description: "Deep shadow.", semantic: "color" }, cyan: { label: "Cyan", description: "Mid-tone.", semantic: "color" }, brightCyan: { label: "Bright", description: "Highlight.", semantic: "color" }, white: { label: "White", description: "Peak.", semantic: "color" } },
    tags: ["hexagon", "honeycomb", "geometric"],
  },
  Neural: {
    description: "Neural network connections pulsing between nodes.",
    params: { ...dots3DFloats(), background: BG, darkWire: { label: "Dark Wire", description: "Deep connection.", semantic: "color" }, midWire: { label: "Mid Wire", description: "Mid connection.", semantic: "color" }, nodeGlow: { label: "Node Glow", description: "Active node.", semantic: "color" }, brightNode: { label: "Bright Node", description: "Peak node.", semantic: "color" } },
    tags: ["neural", "network", "ai"],
  },
  "Pin Art": {
    description: "Pin art toy — dots push up like metal pins.",
    params: { ...dots3DFloats(), background: BG, darkPin: { label: "Dark", description: "Pin base.", semantic: "color" }, midPin: { label: "Mid", description: "Pin body.", semantic: "color" }, brightPin: { label: "Bright", description: "Pin tip.", semantic: "color" }, highlight: { label: "Highlight", description: "Specular.", semantic: "color" } },
    tags: ["pin-art", "tactile", "metallic"],
  },
  Corridor: {
    description: "Infinite corridor with red neon glow.",
    params: { ...dots3DFloats(), background: BG, darkRed: { label: "Dark Red", description: "Deep shadow.", semantic: "color" }, red: { label: "Red", description: "Main neon.", semantic: "color" }, hotRed: { label: "Hot Red", description: "Intense glow.", semantic: "color" }, white: { label: "White", description: "Center glow.", semantic: "color" } },
    tags: ["corridor", "tunnel", "neon", "red"],
  },
  Starburst: {
    description: "Radial starburst rays from center.",
    params: { ...dots3DFloats(), background: BG, darkOrange: { label: "Dark", description: "Ray shadow.", semantic: "color" }, orange: { label: "Orange", description: "Main ray.", semantic: "color" }, hotOrange: { label: "Hot", description: "Ray tip.", semantic: "color" }, white: { label: "White", description: "Center glow.", semantic: "color" } },
    tags: ["starburst", "radial", "rays"],
  },
  Hourglass: {
    description: "Hourglass shape with flowing dots.",
    params: { ...dots3DFloats(), background: BG, dim: { label: "Dim", description: "Darkest.", semantic: "color" }, mid: { label: "Mid", description: "Mid-tone.", semantic: "color" }, bright: { label: "Bright", description: "Highlight.", semantic: "color" }, white: { label: "White", description: "Peak.", semantic: "color" } },
    tags: ["hourglass", "time", "monochrome"],
  },
  "Chip Layers": {
    description: "Circuit board layers — stepped terraces.",
    params: { ...dots3DFloats(), background: BG, chipDark: { label: "Dark", description: "Deep shadow.", semantic: "color" }, chipMid: { label: "Mid", description: "Mid layer.", semantic: "color" }, chipLight: { label: "Light", description: "Upper layer.", semantic: "color" }, chipWhite: { label: "White", description: "Top surface.", semantic: "color" } },
    tags: ["circuit", "chip", "tech"],
  },
  Gallery: {
    description: "Art gallery wall with warm lighting.",
    params: { ...dots3DFloats(), background: BG, galleryDark: { label: "Dark", description: "Deep shadow.", semantic: "color" }, galleryWarm: { label: "Warm", description: "Mid-tone.", semantic: "color" }, galleryCream: { label: "Cream", description: "Cream highlight.", semantic: "color" }, galleryWhite: { label: "White", description: "Spotlight.", semantic: "color" } },
    tags: ["gallery", "art", "warm"],
  },
  Hologram: {
    description: "Holographic projection with scan lines.",
    params: { ...dots3DFloats(), background: BG, wireCol: { label: "Wire", description: "Wireframe.", semantic: "color" }, baseCol: { label: "Base", description: "Base projection.", semantic: "color" }, pyramidCol: { label: "Pyramid", description: "Pyramid zone.", semantic: "color" }, beamCol: { label: "Beam", description: "Bright beam.", semantic: "color" } },
    tags: ["hologram", "sci-fi", "scan"],
  },
  Cellular: {
    description: "Cellular automata growth patterns.",
    params: { ...dots3DFloats(), background: BG, darkBody: { label: "Dark Body", description: "Cell shadow.", semantic: "color" }, edgeGlow: { label: "Edge Glow", description: "Cell edge.", semantic: "color" }, hotEdge: { label: "Hot Edge", description: "Active edge.", semantic: "color" }, coreColor: { label: "Core", description: "Cell core.", semantic: "color" } },
    tags: ["cellular", "automata", "organic"],
  },

  // ── Dots Flat ──
  Flow: flatTint("Fluid flow field with directional currents.", ["flow", "fluid", "smooth"]),
  "Plasma Dots": flatTint("Classic plasma effect through a dot grid.", ["plasma", "retro", "colorful"]),
  Snake: flatTint("Snake trail winding through the grid.", ["snake", "trail", "game"]),
  Ripple: flatTint("Concentric ripples from impact points.", ["ripple", "water", "concentric"]),
  Matrix: flatTint("Matrix rain — characters falling in columns.", ["matrix", "rain", "cyberpunk"]),
  Checker: flatTint("Animated checkerboard pattern.", ["checker", "grid", "pattern"]),
  Spiral: flatTint("Spiral arms rotating outward.", ["spiral", "rotation", "radial"]),
  Wave: flatTint("Sine wave through the flat grid.", ["wave", "sine", "minimal"]),
  Pulsar: flatTint("Pulsating radial beacon.", ["pulsar", "beacon", "radial"]),
  Conway: flatTint("Conway's Game of Life on the grid.", ["conway", "life", "automata"]),
  Lightning: flatTint("Electric lightning bolts across the grid.", ["lightning", "electric", "energy"]),
  Radar: flatTint("Rotating radar sweep with blips.", ["radar", "sweep", "scan"]),
  "Hex Flat": flatTint("Flat hexagonal tiling with animated fill.", ["hexagon", "flat", "geometric"]),
  Orbit: flatTint("Dots orbiting around center points.", ["orbit", "circular", "rotation"]),
  Magnetic: flatTint("Magnetic field lines through dot alignment.", ["magnetic", "field", "physics"]),
  Audio: flatTint("Audio waveform on the flat dot grid.", ["audio", "waveform", "music"]),
  Droplets: flatTint("Rain droplets creating ripples.", ["rain", "droplets", "water"]),
  Diamond: flatTint("Diamond expansion from center.", ["diamond", "geometric", "radial"]),
  Crosshatch: flatTint("Cross-hatching pen strokes animated.", ["crosshatch", "drawing", "sketch"]),
  Heart: flatTint("Heart shape pulsing on the flat grid.", ["heart", "love", "pulse"]),
};
