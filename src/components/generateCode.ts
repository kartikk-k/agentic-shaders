// Generates a self-contained React component from a shader source + current param values.
// The output is a single .tsx file that can be dropped into any Next.js/React project.

import type { ShaderMeta } from "./shaderMeta";

type ParamValue = number | [number, number, number];

export function generateCode(
  shaderName: string,
  group: string,
  shaderSource: string,
  currentValues: Record<string, ParamValue>,
  meta?: ShaderMeta,
  transparent = false
): string {
  // Extract const floats and vec3s from global scope
  const mainIdx = shaderSource.search(
    /\b(void\s+main|float\s+\w+\s*\(|vec[234]\s+\w+\s*\()/
  );
  const global = mainIdx > 0 ? shaderSource.substring(0, mainIdx) : "";

  const floats: { name: string; value: number }[] = [];
  const vec3s: { name: string; value: [number, number, number] }[] = [];

  let m: RegExpExecArray | null;
  const fRe = /const\s+float\s+(\w+)\s*=\s*([-\d.]+)\s*;/g;
  while ((m = fRe.exec(global)) !== null) {
    const name = m[1];
    const val = currentValues[name];
    floats.push({ name, value: typeof val === "number" ? val : parseFloat(m[2]) });
  }
  const vRe =
    /const\s+vec3\s+(\w+)\s*=\s*vec3\s*\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)\s*;/g;
  while ((m = vRe.exec(global)) !== null) {
    const name = m[1];
    const val = currentValues[name];
    vec3s.push({
      name,
      value: Array.isArray(val)
        ? (val as [number, number, number])
        : [parseFloat(m[2]), parseFloat(m[3]), parseFloat(m[4])],
    });
  }

  // Build the modified shader source with current values baked in
  // Use single-pass replacements to avoid creating RegExp inside loops
  const floatMap = new Map(floats.map((f) => [f.name, f]));
  const vec3Map = new Map(vec3s.map((v) => [v.name, v]));

  let bakedSource = shaderSource;
  if (floatMap.size > 0) {
    bakedSource = bakedSource.replace(
      /const\s+float\s+(\w+)\s*=\s*[-\d.]+\s*;/g,
      (match, name: string) => {
        const f = floatMap.get(name);
        return f ? `const float ${f.name} = ${f.value.toFixed(4)};` : match;
      }
    );
  }
  if (vec3Map.size > 0) {
    bakedSource = bakedSource.replace(
      /const\s+vec3\s+(\w+)\s*=\s*vec3\s*\([^)]+\)\s*;/g,
      (match, name: string) => {
        const v = vec3Map.get(name);
        return v
          ? `const vec3 ${v.name} = vec3(${v.value[0].toFixed(4)}, ${v.value[1].toFixed(4)}, ${v.value[2].toFixed(4)});`
          : match;
      }
    );
  }

  const componentName = shaderName.replace(/[^a-zA-Z0-9]/g, "") + "Shader";
  const paramHints = meta?.params || {};

  // Build param comments
  const paramLines: string[] = [];
  for (const f of floats) {
    const hint = paramHints[f.name];
    const desc = hint?.description || `Controls ${f.name}`;
    paramLines.push(`//   ${f.name}: ${f.value.toFixed(2)} — ${desc}`);
  }
  for (const v of vec3s) {
    const hint = paramHints[v.name];
    const desc = hint?.description || `RGB color (0-1 range)`;
    paramLines.push(`//   ${v.name}: [${v.value.map((n) => n.toFixed(2)).join(", ")}] — ${desc}`);
  }

  // Build uniforms prop example
  const uniformLines: string[] = [];
  for (const f of floats) {
    uniformLines.push(`    ${f.name}: ${f.value.toFixed(2)},`);
  }
  for (const v of vec3s) {
    uniformLines.push(`    ${v.name}: [${v.value.map((n) => n.toFixed(2)).join(", ")}],`);
  }
  // Transparent background toggle (1 = drop background, emit premultiplied alpha).
  uniformLines.push(`    transparentBg: ${transparent ? "1" : "0"},`);

  return `// ${group} / ${shaderName}
// ${meta?.description || "WebGL shader component"}
//
// Settings (baked into shader source, or pass via uniforms prop to override):
${paramLines.length > 0 ? paramLines.join("\n") : "//   (no adjustable params)"}

"use client";

import { useEffect, useRef } from "react";

const VERTEX_SHADER = \`
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
\`;

const FRAGMENT_SHADER = ${JSON.stringify(bakedSource)};

interface Props {
  // Override any param at runtime. Keys match the const float/vec3 names in the shader.
  // Example: { speed: 2.0, tint: [1.0, 0.5, 0.0] }
  uniforms?: Record<string, number | number[]>;
  className?: string;
}

export default function ${componentName}({ uniforms, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const uniformsRef = useRef(uniforms);
  uniformsRef.current = uniforms;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { antialias: false });
    if (!gl) return;

    function compile(type: number, src: string) {
      const s = gl!.createShader(type)!;
      gl!.shaderSource(s, src);
      gl!.compileShader(s);
      if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) {
        console.error(gl!.getShaderInfoLog(s));
        gl!.deleteShader(s);
        return null;
      }
      return s;
    }

    // Replace const declarations with uniforms so they can be overridden at runtime
    let src = FRAGMENT_SHADER;
    const preambleEnd = src.search(/\\b(void\\s+main|float\\s+\\w+\\s*\\(|vec[234]\\s+\\w+\\s*\\()/);
    const preamble = preambleEnd > 0 ? src.substring(0, preambleEnd) : "";
    let fm;
    const fRe = /const\\s+float\\s+(\\w+)\\s*=\\s*[-\\d.]+\\s*;/g;
    while ((fm = fRe.exec(preamble)) !== null) src = src.replace(fm[0], "uniform float " + fm[1] + ";");
    const vRe = /const\\s+vec3\\s+(\\w+)\\s*=\\s*vec3\\s*\\([^)]+\\)\\s*;/g;
    while ((fm = vRe.exec(preamble)) !== null) src = src.replace(fm[0], "uniform vec3 " + fm[1] + ";");

    const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compile(gl.FRAGMENT_SHADER, src);
    if (!vs || !fs) return;

    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(prog)); return; }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, "a_position");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, "u_resolution");
    const uTime = gl.getUniformLocation(prog, "u_time");

    // Default uniform values (baked from editor settings)
    const defaults: Record<string, number | number[]> = {
${uniformLines.join("\n")}
    };

    function resize() {
      const dpr = window.devicePixelRatio || 1;
      canvas!.width = canvas!.clientWidth * dpr;
      canvas!.height = canvas!.clientHeight * dpr;
      gl!.viewport(0, 0, canvas!.width, canvas!.height);
    }
    resize();
    window.addEventListener("resize", resize);

    const t0 = performance.now();
    function render() {
      gl!.uniform2f(uRes, canvas!.width, canvas!.height);
      gl!.uniform1f(uTime, (performance.now() - t0) / 1000);

      // Merge defaults with runtime overrides
      const merged = { ...defaults, ...(uniformsRef.current || {}) };
      for (const [k, v] of Object.entries(merged)) {
        const loc = gl!.getUniformLocation(prog, k);
        if (!loc) continue;
        if (typeof v === "number") gl!.uniform1f(loc, v);
        else if (v.length === 3) gl!.uniform3f(loc, v[0], v[1], v[2]);
      }

      gl!.drawArrays(gl!.TRIANGLES, 0, 6);
      rafRef.current = requestAnimationFrame(render);
    }
    rafRef.current = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener("resize", resize);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buf);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} style={{ width: "100%", height: "100%" }} />;
}

// Usage (fullscreen background):
//   <${componentName} className="w-screen h-screen fixed top-0 left-0" />
//
// With custom settings:
//   <${componentName} uniforms={{ speed: 2.0, brightness: 1.5 }} className="w-screen h-screen fixed top-0 left-0" />
`;
}
