// Per-shader metadata: descriptions, param hints, and categories.
// This gives the editor richer context than auto-detection alone.

export type ParamHint = {
  // Human-readable label
  label: string;
  // Description shown in editor tooltip/help
  description: string;
  // Override range (auto-detection uses generic ranges)
  min?: number;
  max?: number;
  step?: number;
  // Semantic type for smarter UI
  semantic?: "speed" | "size" | "intensity" | "angle" | "position" | "color" | "distance";
};

export type ShaderMeta = {
  // Short description of what this shader does
  description: string;
  // Hints per uniform name (overrides generic detection)
  params?: Record<string, ParamHint>;
  // Tags for filtering/search
  tags?: string[];
};

// ─── Dots 3D — Common param hints ─────────────────────────────────
// All Dots 3D shaders share these 10 params with identical semantics.

const DOTS_3D_COMMON_PARAMS: Record<string, ParamHint> = {
  speed: {
    label: "Animation Speed",
    description: "Controls how fast the pattern animates. 0 = frozen, 1 = default, 3 = fast.",
    min: 0, max: 3, step: 0.05,
    semantic: "speed",
  },
  brightness: {
    label: "Brightness",
    description: "Overall brightness multiplier for the dot color. Higher = brighter dots.",
    min: 0.2, max: 3, step: 0.05,
    semantic: "intensity",
  },
  tint: {
    label: "Tint Color",
    description: "Primary color of the dots. RGB values in 0-1 range.",
    semantic: "color",
  },
  background: {
    label: "Background Color",
    description: "Background color behind the dot grid. Usually a dark value.",
    semantic: "color",
  },
  dotSize: {
    label: "Dot Size",
    description: "Radius of each dot. 0.1 = tiny, 1 = default, 3 = large overlap.",
    min: 0.1, max: 3, step: 0.05,
    semantic: "size",
  },
  gridDensity: {
    label: "Grid Density",
    description: "Spacing between dots. Higher = denser grid with more dots.",
    min: 0.1, max: 3, step: 0.05,
    semantic: "size",
  },
  patternScale: {
    label: "Pattern Scale",
    description: "Scales the height pattern. Higher = larger waves/features.",
    min: 0.1, max: 4, step: 0.05,
    semantic: "size",
  },
  vignette: {
    label: "Vignette",
    description: "Edge darkening effect. 0 = no vignette, 1 = default, 2 = heavy.",
    min: 0, max: 2, step: 0.05,
    semantic: "intensity",
  },
  horizon: {
    label: "Horizon Position",
    description: "Vertical position of the horizon line. Negative = lower on screen.",
    min: -0.5, max: 0.3, step: 0.01,
    semantic: "position",
  },
  amplitude: {
    label: "Wave Amplitude",
    description: "Height of the waves/displacement. 0 = flat, 0.8 = default, 2 = extreme.",
    min: 0, max: 2, step: 0.05,
    semantic: "intensity",
  },
  depthFade: {
    label: "Depth Fade",
    description: "How quickly dots fade into the distance. 0 = no fade, 1 = default, 3 = heavy.",
    min: 0, max: 3, step: 0.05,
    semantic: "distance",
  },
};

// ─── Dots Flat — Common param hints ───────────────────────────────
// Most Dots Flat shaders share these 8 params.

const DOTS_FLAT_COMMON_PARAMS: Record<string, ParamHint> = {
  speed: DOTS_3D_COMMON_PARAMS.speed,
  brightness: DOTS_3D_COMMON_PARAMS.brightness,
  tint: {
    label: "Tint Color",
    description: "Primary color of the dots. RGB values in 0-1 range.",
    semantic: "color",
  },
  background: {
    label: "Background Color",
    description: "Background color behind the pattern.",
    semantic: "color",
  },
  dotSize: {
    label: "Dot Size",
    description: "Size of each dot in the flat grid.",
    min: 0.1, max: 3, step: 0.05,
    semantic: "size",
  },
  gridDensity: {
    label: "Grid Density",
    description: "Spacing between dots in the flat grid.",
    min: 0.1, max: 3, step: 0.05,
    semantic: "size",
  },
  patternScale: {
    label: "Pattern Scale",
    description: "Scales the animation pattern.",
    min: 0.1, max: 4, step: 0.05,
    semantic: "size",
  },
  vignette: {
    label: "Vignette",
    description: "Edge darkening. 0 = none, 1 = default, 2 = heavy.",
    min: 0, max: 2, step: 0.05,
    semantic: "intensity",
  },
};

// ─── Per-shader metadata ──────────────────────────────────────────

export const SHADER_META: Record<string, ShaderMeta> = {
  // ── Dots 3D ──────────────────────────────────────
  Ocean: {
    description: "Gentle rolling ocean waves with foam-like dot highlights on the crests.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["water", "waves", "calm", "nature"],
  },
  Wavy: {
    description: "Smooth sinusoidal waves flowing across the dot grid.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["waves", "smooth", "minimal"],
  },
  Mountains: {
    description: "Layered mountain ridges with depth parallax, resembling a terrain flyover.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["terrain", "landscape", "nature", "3d"],
  },
  Standing: {
    description: "Standing wave interference pattern — dots vibrate in place creating node patterns.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["physics", "interference", "vibration"],
  },
  Pulse: {
    description: "Radial pulse expanding outward from center, like a heartbeat on the grid.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["radial", "pulse", "expanding"],
  },
  Terrain: {
    description: "Procedural terrain with rolling hills generated from layered noise.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["terrain", "noise", "procedural", "landscape"],
  },
  Helix: {
    description: "Double helix spiral pattern rotating through the dot field.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["spiral", "helix", "dna", "rotation"],
  },
  Breathe: {
    description: "Slow breathing expansion and contraction — ambient and meditative.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["ambient", "calm", "breathing", "meditation"],
  },
  Heartbeat: {
    description: "Sharp cardiac pulse pattern with systole/diastole rhythm.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["heart", "medical", "pulse", "sharp"],
  },
  Glitch: {
    description: "Digital glitch artifacts — random displacement bands and jitter.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["glitch", "digital", "error", "cyberpunk"],
  },
  Eruption: {
    description: "Volcanic eruption — dots blast upward from a central vent.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["explosion", "volcanic", "dramatic", "particles"],
  },
  Ripsaw: {
    description: "Sawtooth wave pattern creating sharp ridges across the grid.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["sawtooth", "sharp", "industrial"],
  },
  Cascade: {
    description: "Cascading waterfall steps — dots tumble down in terraced layers.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["waterfall", "cascade", "steps", "layers"],
  },
  Shockwave: {
    description: "Expanding shockwave ring that ripples through the dot field.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["shockwave", "ring", "explosion", "radial"],
  },
  DNA: {
    description: "Double helix DNA strand with two-tone coloring for each strand.",
    params: {
      ...DOTS_3D_COMMON_PARAMS,
      tint2: {
        label: "Second Strand Color",
        description: "Color of the second DNA strand. Creates the two-tone helix effect.",
        semantic: "color",
      },
    },
    tags: ["dna", "biology", "helix", "two-tone"],
  },
  "Pixel Cross": {
    description: "Pixelated cross/plus pattern creating a retro grid overlay.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["pixel", "retro", "cross", "grid"],
  },
  Crystal: {
    description: "Crystalline facets with sharp angular displacement patterns.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["crystal", "geometric", "faceted", "sharp"],
  },
  "Neon Grid": {
    description: "Cyberpunk neon grid lines glowing against the dot field.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["neon", "cyberpunk", "grid", "glow"],
  },
  Towers: {
    description: "City skyline towers — dots form vertical columns of varying heights.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["city", "towers", "skyline", "vertical"],
  },
  "Neon Lines": {
    description: "Flowing neon light trails across the dot surface.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["neon", "lines", "flow", "glow"],
  },
  Wires: {
    description: "Wire mesh surface with interconnected grid lines.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["wireframe", "mesh", "technical", "grid"],
  },
  Vortex: {
    description: "Swirling vortex pulling dots inward in a spiral.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["vortex", "spiral", "swirl", "pull"],
  },
  Equalizer: {
    description: "Audio equalizer bars bouncing to a simulated beat.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["audio", "music", "equalizer", "bars"],
  },
  Fibers: {
    description: "Organic fiber strands weaving through the dot field.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["organic", "fibers", "weave", "texture"],
  },
  "Hex Grid": {
    description: "Hexagonal grid with honeycomb displacement pattern.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["hexagon", "honeycomb", "grid", "geometric"],
  },
  Neural: {
    description: "Neural network-like connections pulsing between dot nodes.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["neural", "network", "ai", "connections"],
  },
  "Pin Art": {
    description: "Pin art toy — dots push up like metal pins pressed from below.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["pin-art", "tactile", "toy", "push"],
  },
  Corridor: {
    description: "Infinite corridor perspective with vanishing point depth.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["corridor", "tunnel", "perspective", "depth"],
  },
  Starburst: {
    description: "Radial starburst rays expanding from center.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["starburst", "radial", "rays", "explosion"],
  },
  Hourglass: {
    description: "Hourglass shape with dots flowing through a narrow waist.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["hourglass", "time", "flow", "shape"],
  },
  "Chip Layers": {
    description: "Circuit board layers — stepped terraces like a microchip die.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["circuit", "chip", "tech", "layers"],
  },
  Gallery: {
    description: "Art gallery wall perspective with framed grid sections.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["gallery", "art", "frames", "perspective"],
  },
  Hologram: {
    description: "Holographic projection effect with scan lines and flicker.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["hologram", "sci-fi", "scan", "flicker"],
  },
  Cellular: {
    description: "Cellular automata-inspired growth patterns on the dot grid.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["cellular", "automata", "growth", "organic"],
  },
  "Ice Cubes": {
    description: "Frozen ice cube facets with crystalline light refraction.",
    params: DOTS_3D_COMMON_PARAMS,
    tags: ["ice", "frozen", "crystal", "cold"],
  },

  // ── Dots Flat ────────────────────────────────────
  Flow: {
    description: "Fluid flow field — dots follow directional currents across the screen.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["flow", "fluid", "directional", "smooth"],
  },
  "Plasma Dots": {
    description: "Classic plasma effect rendered through the dot grid.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["plasma", "retro", "colorful", "classic"],
  },
  Snake: {
    description: "Snake-like trail winding through the dot grid.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["snake", "trail", "path", "game"],
  },
  Ripple: {
    description: "Concentric ripples expanding from random impact points.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["ripple", "water", "concentric", "impact"],
  },
  Matrix: {
    description: "Matrix rain — green characters falling in vertical columns.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["matrix", "rain", "code", "cyberpunk"],
  },
  Checker: {
    description: "Animated checkerboard with alternating dot activation.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["checker", "grid", "alternating", "pattern"],
  },
  Spiral: {
    description: "Spiral arms rotating outward from center.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["spiral", "rotation", "radial"],
  },
  Wave: {
    description: "Simple sine wave passing through the flat dot grid.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["wave", "sine", "simple", "minimal"],
  },
  Pulsar: {
    description: "Pulsating radial beacon — dots flash in expanding rings.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["pulsar", "beacon", "radial", "flash"],
  },
  Conway: {
    description: "Conway's Game of Life cellular automaton on the dot grid.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["conway", "life", "automata", "cellular"],
  },
  Lightning: {
    description: "Electric lightning bolts branching across the grid.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["lightning", "electric", "bolt", "energy"],
  },
  Radar: {
    description: "Rotating radar sweep with blip detection highlights.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["radar", "sweep", "military", "scan"],
  },
  "Hex Flat": {
    description: "Flat hexagonal tiling with animated color fill.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["hexagon", "flat", "tiling", "geometric"],
  },
  Orbit: {
    description: "Dots orbiting around multiple center points.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["orbit", "circular", "planets", "rotation"],
  },
  Magnetic: {
    description: "Magnetic field lines visualized through dot alignment.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["magnetic", "field", "physics", "lines"],
  },
  Audio: {
    description: "Audio waveform visualization on the flat dot grid.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["audio", "waveform", "music", "sound"],
  },
  Droplets: {
    description: "Rain droplets creating circular ripples on a dot surface.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["rain", "droplets", "water", "ripple"],
  },
  Diamond: {
    description: "Diamond-shaped expansion pattern radiating from center.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["diamond", "geometric", "radial", "expansion"],
  },
  Crosshatch: {
    description: "Cross-hatching pen strokes animated on the dot grid.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["crosshatch", "drawing", "sketch", "lines"],
  },
  Heart: {
    description: "Heart shape pulsing on the flat dot grid.",
    params: DOTS_FLAT_COMMON_PARAMS,
    tags: ["heart", "love", "shape", "pulse"],
  },
};
