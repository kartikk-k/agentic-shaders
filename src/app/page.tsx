"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { SHADERS } from "./shader/shaders";

// Extract tweakable params from shader source (same regex as shaderParams.ts)
function extractParams(glsl: string) {
  const floats: { name: string; value: string }[] = [];
  const vec3s: { name: string; r: string; g: string; b: string }[] = [];

  const mainIdx = glsl.search(
    /\b(void\s+main|float\s+\w+\s*\(|vec[234]\s+\w+\s*\()/
  );
  const global = mainIdx > 0 ? glsl.substring(0, mainIdx) : "";

  let m: RegExpExecArray | null;
  const fRe = /const\s+float\s+(\w+)\s*=\s*([-\d.]+)\s*;/g;
  while ((m = fRe.exec(global)) !== null) {
    floats.push({ name: m[1], value: m[2] });
  }
  const vRe =
    /const\s+vec3\s+(\w+)\s*=\s*vec3\s*\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)\s*;/g;
  while ((m = vRe.exec(global)) !== null) {
    vec3s.push({ name: m[1], r: m[2], g: m[3], b: m[4] });
  }
  return { floats, vec3s };
}

function generateCopyCode(
  shaderName: string,
  group: string,
  shaderIdx: number
) {
  const entry = SHADERS[shaderIdx];
  const params = extractParams(entry.shader);

  const paramComments = [
    ...params.floats.map(
      (p) => `//   ${p.name}: ${p.value} — adjust to change ${p.name}`
    ),
    ...params.vec3s.map(
      (p) =>
        `//   ${p.name}: [${p.r}, ${p.g}, ${p.b}] — RGB color (0-1 range)`
    ),
  ];

  const uniformProps =
    params.floats.length + params.vec3s.length > 0
      ? [
          "      uniforms={{",
          ...params.floats.map(
            (p) => `        ${p.name}: ${p.value},`
          ),
          ...params.vec3s.map(
            (p) => `        ${p.name}: [${p.r}, ${p.g}, ${p.b}],`
          ),
          "      }}",
        ].join("\n")
      : "";

  return `// ${group} / ${shaderName} — WebGL Shader Component
// Usage: Drop this into any React/Next.js project.
//
// Tweakable settings (pass via uniforms prop):
${paramComments.length > 0 ? paramComments.join("\n") : "//   (no tweakable params)"}

"use client";

import { useEffect, useRef } from "react";

const VERTEX_SHADER = \`
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
\`;

const FRAGMENT_SHADER = ${JSON.stringify(entry.shader)};

interface ShaderCanvasProps {
  uniforms?: Record<string, number | number[]>;
  className?: string;
}

export default function ${shaderName.replace(/[^a-zA-Z0-9]/g, "")}Shader({ uniforms, className }: ShaderCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const uniformsRef = useRef(uniforms);
  uniformsRef.current = uniforms;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { antialias: false });
    if (!gl) return;

    function compile(type: number, source: string) {
      const s = gl!.createShader(type)!;
      gl!.shaderSource(s, source);
      gl!.compileShader(s);
      if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) {
        console.error(gl!.getShaderInfoLog(s));
        gl!.deleteShader(s);
        return null;
      }
      return s;
    }

    // Parse shader: replace "const float x = 1.0;" with "uniform float x;"
    // so values can be controlled via the uniforms prop.
    let shaderSource = FRAGMENT_SHADER;
    const mainIdx = shaderSource.search(/\\b(void\\s+main|float\\s+\\w+\\s*\\(|vec[234]\\s+\\w+\\s*\\()/);
    const globalSection = mainIdx > 0 ? shaderSource.substring(0, mainIdx) : "";
    const floatRe = /const\\s+float\\s+(\\w+)\\s*=\\s*[-\\d.]+\\s*;/g;
    const vec3Re = /const\\s+vec3\\s+(\\w+)\\s*=\\s*vec3\\s*\\([^)]+\\)\\s*;/g;
    let fm;
    while ((fm = floatRe.exec(globalSection)) !== null) {
      shaderSource = shaderSource.replace(fm[0], \`uniform float \${fm[1]};\`);
    }
    while ((fm = vec3Re.exec(globalSection)) !== null) {
      shaderSource = shaderSource.replace(fm[0], \`uniform vec3 \${fm[1]};\`);
    }

    const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compile(gl.FRAGMENT_SHADER, shaderSource);
    if (!vs || !fs) return;

    const program = gl.createProgram()!;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(program));
      return;
    }
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(program, "u_resolution");
    const uTime = gl.getUniformLocation(program, "u_time");

    function resize() {
      const dpr = window.devicePixelRatio || 1;
      canvas!.width = canvas!.clientWidth * dpr;
      canvas!.height = canvas!.clientHeight * dpr;
      gl!.viewport(0, 0, canvas!.width, canvas!.height);
    }
    resize();
    window.addEventListener("resize", resize);

    const start = performance.now();
    function render() {
      gl!.uniform2f(uRes, canvas!.width, canvas!.height);
      gl!.uniform1f(uTime, (performance.now() - start) / 1000);
      const u = uniformsRef.current;
      if (u) {
        for (const [name, value] of Object.entries(u)) {
          const loc = gl!.getUniformLocation(program, name);
          if (!loc) continue;
          if (typeof value === "number") gl!.uniform1f(loc, value);
          else if (value.length === 2) gl!.uniform2f(loc, value[0], value[1]);
          else if (value.length === 3) gl!.uniform3f(loc, value[0], value[1], value[2]);
          else if (value.length === 4) gl!.uniform4f(loc, value[0], value[1], value[2], value[3]);
        }
      }
      gl!.drawArrays(gl!.TRIANGLES, 0, 6);
      rafRef.current = requestAnimationFrame(render);
    }
    rafRef.current = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener("resize", resize);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buffer);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} style={{ width: "100%", height: "100%" }} />;
}

// Example usage:
// <${shaderName.replace(/[^a-zA-Z0-9]/g, "")}Shader />
//
// With custom settings:
// <${shaderName.replace(/[^a-zA-Z0-9]/g, "")}Shader
${uniformProps ? uniformProps : "//   uniforms={{}}"}
// />
`;
}

export default function HomePage() {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const groups = useMemo(() => {
    const map = new Map<string, number[]>();
    SHADERS.forEach((s, i) => {
      const arr = map.get(s.group) || [];
      arr.push(i);
      map.set(s.group, arr);
    });
    return map;
  }, []);

  const handleCopy = async (idx: number) => {
    const entry = SHADERS[idx];
    const code = generateCopyCode(entry.name, entry.group, idx);
    await navigator.clipboard.writeText(code);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  return (
    <div className="font-mono text-xs uppercase tracking-wider">
      <div className="max-w-xl mx-auto py-20">
        <h1>Agentic Shaders</h1>

        <div className="pt-6 flex flex-col gap-2">
          <Link href="/editor" className="text-white/70 hover:text-blue-600">
            - Editor
          </Link>
          <Link href="/shader" className="text-white/70 hover:text-blue-600">
            - Preview
          </Link>
        </div>

        <div className="pt-8 flex flex-col gap-4">
          {Array.from(groups.entries()).map(([group, indices]) => (
            <div key={group}>
              <div className="text-white/30 mb-1">{group}</div>
              <div className="flex flex-col gap-1">
                {indices.map((i) => {
                  const entry = SHADERS[i];
                  const isCopied = copiedIdx === i;

                  return (
                    <div key={i} className="flex items-center gap-3">
                      <Link
                        href={`/editor?s=${i}`}
                        className="text-white/70 hover:text-blue-600"
                      >
                        - {entry.name}
                      </Link>
                      <button
                        onClick={() => handleCopy(i)}
                        className="text-white/30 hover:text-blue-600 cursor-pointer normal-case tracking-normal"
                      >
                        {isCopied ? "[copied]" : "[copy code]"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
