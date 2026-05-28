import type { ParamDef } from "./ShaderControlPanel";

type ParsedShader = {
  source: string;
  params: ParamDef[];
  defaults: Record<string, number | number[]>;
};

const FLOAT_RE =
  /const\s+float\s+(\w+)\s*=\s*([-\d.]+)\s*;/g;
const VEC3_RE =
  /const\s+vec3\s+(\w+)\s*=\s*vec3\s*\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)\s*;/g;

const PARAM_RANGES: Record<string, { min: number; max: number; step: number }> = {
  speed: { min: 0, max: 3, step: 0.05 },
  brightness: { min: 0, max: 3, step: 0.05 },
  dotSize: { min: 0.1, max: 3, step: 0.05 },
  gridDensity: { min: 0.1, max: 3, step: 0.05 },
  patternScale: { min: 0.1, max: 4, step: 0.05 },
  vignette: { min: 0, max: 2, step: 0.05 },
  horizon: { min: -0.5, max: 0.3, step: 0.01 },
  amplitude: { min: 0, max: 2, step: 0.05 },
  depthFade: { min: 0, max: 3, step: 0.05 },
};

const LABEL_MAP: Record<string, string> = {
  speed: "Speed",
  brightness: "Brightness",
  dotSize: "Dot Size",
  gridDensity: "Grid Density",
  patternScale: "Pattern Scale",
  vignette: "Vignette",
  horizon: "Horizon",
  amplitude: "Amplitude",
  depthFade: "Depth Fade",
  tint: "Tint",
  tint2: "Tint 2",
  background: "Background",
};

export function parseShader(glsl: string): ParsedShader {
  const params: ParamDef[] = [];
  const defaults: Record<string, number | number[]> = {};

  // Only parse the global scope (before first function body)
  // Split at "void main" or first function definition to get the global preamble
  const mainIdx = glsl.search(/\b(void\s+main|float\s+\w+\s*\(|vec[234]\s+\w+\s*\()/);
  const globalSection = mainIdx > 0 ? glsl.substring(0, mainIdx) : "";

  let source = glsl;

  // Extract and replace vec3 consts from global scope only
  let m: RegExpExecArray | null;
  const vec3Re = new RegExp(VEC3_RE.source, "g");
  while ((m = vec3Re.exec(globalSection)) !== null) {
    const full = m[0], name = m[1];
    const def: [number, number, number] = [parseFloat(m[2]), parseFloat(m[3]), parseFloat(m[4])];
    source = source.replace(full, `uniform vec3 ${name};`);
    defaults[name] = def;
    params.push({
      name: LABEL_MAP[name] || name,
      uniform: name,
      type: "color",
      default: def,
    });
  }

  // Extract and replace float consts from global scope only
  const floatRe = new RegExp(FLOAT_RE.source, "g");
  while ((m = floatRe.exec(globalSection)) !== null) {
    const full = m[0], name = m[1], value = parseFloat(m[2]);
    source = source.replace(full, `uniform float ${name};`);
    defaults[name] = value;
    const range = PARAM_RANGES[name] || {
      min: Math.min(0, value * 0.5),
      max: Math.max(value * 3, 1),
      step: 0.01,
    };
    params.push({
      name: LABEL_MAP[name] || name,
      uniform: name,
      type: "float",
      min: range.min,
      max: range.max,
      step: range.step,
      default: value,
    });
  }

  return { source, params, defaults };
}
