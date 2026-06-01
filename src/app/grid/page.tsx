'use client';

import { useRef, useEffect, useCallback, useState } from 'react';

type ShapeType = 'plus' | 'triangle' | 'diamond' | 'star' | 'circle' | 'hexagon';

interface ShaderParams {
  shape: ShapeType;
  gridSpacing: number;
  crossScale: number;
  armThickness: number;
  highlightThreshold: number;
  gridDriftSpeed: number;
  focalSpeed: number;
  mouseRadius: number;
  glowIntensity: number;
  sweepSpeed: number;
  vignetteStrength: number;
  grainIntensity: number;
  baseAlphaMin: number;
  baseAlphaMax: number;
  twinkleSpeed: number;
  colorR: number;
  colorG: number;
  colorB: number;
  bgBrightness: number;
  wireframeOpacity: number;
  gridLineOpacity: number;
}

const defaults: ShaderParams = {
  shape: 'plus',
  gridSpacing: 38,
  crossScale: 3.5,
  armThickness: 0.32,
  highlightThreshold: 0.85,
  gridDriftSpeed: 1.0,
  focalSpeed: 1.0,
  mouseRadius: 0.2,
  glowIntensity: 0.15,
  sweepSpeed: 1.0,
  vignetteStrength: 0.3,
  grainIntensity: 0.015,
  baseAlphaMin: 0.08,
  baseAlphaMax: 0.35,
  twinkleSpeed: 1.5,
  colorR: 0.2,
  colorG: 0.85,
  colorB: 0.85,
  bgBrightness: 1.0,
  wireframeOpacity: 0.3,
  gridLineOpacity: 0.04,
};

const VERT = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const shapeSDF: Record<ShapeType, string> = {
  plus: `
float shapeSDF(vec2 p, float size, float thick) {
  vec2 q = abs(p);
  float h = max(q.x - size, q.y - thick);
  float v = max(q.x - thick, q.y - size);
  return min(h, v);
}`,
  triangle: `
float shapeSDF(vec2 p, float size, float thick) {
  vec2 q = p / size;
  float k = sqrt(3.0);
  q.x = abs(q.x) - 1.0;
  q.y = q.y + 1.0 / k;
  if (q.x + k * q.y > 0.0) q = vec2(q.x - k * q.y, -k * q.x - q.y) / 2.0;
  q.x -= clamp(q.x, -2.0, 0.0);
  return -length(q) * sign(q.y) * size - thick * 0.3;
}`,
  diamond: `
float shapeSDF(vec2 p, float size, float thick) {
  vec2 q = abs(p);
  float d = (q.x + q.y - size) * 0.707;
  return d - thick * 0.3;
}`,
  star: `
float shapeSDF(vec2 p, float size, float thick) {
  vec2 q = abs(p);
  float a = atan(q.y, q.x) / 1.047;
  float s1 = cos(floor(a + 0.5) * 1.047 - atan(q.y, q.x));
  float d = length(q) * s1 - size * 0.5;
  float cross_h = max(q.x - size, q.y - thick);
  float cross_v = max(q.x - thick, q.y - size);
  return min(d, min(cross_h, cross_v));
}`,
  circle: `
float shapeSDF(vec2 p, float size, float thick) {
  return length(p) - size * 0.5;
}`,
  hexagon: `
float shapeSDF(vec2 p, float size, float thick) {
  vec2 q = abs(p);
  float d = max(q.x * 0.866 + q.y * 0.5, q.y) - size * 0.6;
  return d - thick * 0.15;
}`,
};

const buildFrag = (p: ShaderParams) => `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform vec2 u_mouse;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

${shapeSDF[p.shape]}

float boxSDF(vec2 p, vec2 b, float r) {
  vec2 d = abs(p) - b + r;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 center = u_resolution * 0.5;
  float distC = length(px - center) / length(u_resolution * 0.5);

  vec3 col = mix(
    vec3(0.055, 0.065, 0.08) * ${p.bgBrightness.toFixed(4)},
    vec3(0.03, 0.035, 0.045) * ${p.bgBrightness.toFixed(4)},
    smoothstep(0.0, 1.2, distC)
  );

  float sp = ${p.gridSpacing.toFixed(1)};
  vec2 gOff = vec2(sin(u_time * 0.02 * ${p.gridDriftSpeed.toFixed(4)}) * 5.0, cos(u_time * 0.015 * ${p.gridDriftSpeed.toFixed(4)}) * 5.0);
  vec2 guv = px + gOff;
  vec2 cid = floor(guv / sp);
  vec2 cuv = mod(guv, sp) - sp * 0.5;

  float r1 = hash(cid);
  float r2 = hash(cid + 99.0);
  float r3 = hash(cid + 237.0);

  float hi = step(${p.highlightThreshold.toFixed(4)}, r2);
  float cSize = ${p.crossScale.toFixed(4)} * mix(0.5, 1.8, r1) * (1.0 + hi * 1.2);
  float armT = cSize * ${p.armThickness.toFixed(4)};
  float d = shapeSDF(cuv, cSize, armT);

  vec2 f1 = center + vec2(sin(u_time * 0.3 * ${p.focalSpeed.toFixed(4)}) * u_resolution.x * 0.25, cos(u_time * 0.2 * ${p.focalSpeed.toFixed(4)}) * u_resolution.y * 0.2);
  vec2 f2 = u_resolution * vec2(0.3, 0.6) + vec2(cos(u_time * 0.25 * ${p.focalSpeed.toFixed(4)} + 2.0) * u_resolution.x * 0.15, sin(u_time * 0.18 * ${p.focalSpeed.toFixed(4)} + 1.0) * u_resolution.y * 0.15);
  vec2 cc = (cid + 0.5) * sp - gOff;
  float fb = max(
    smoothstep(1.0, 0.0, length(cc - f1) / (u_resolution.x * 0.4)),
    smoothstep(1.0, 0.0, length(cc - f2) / (u_resolution.x * 0.35)) * 0.7
  );

  float mb = smoothstep(1.0, 0.0, length(cc - u_mouse) / (u_resolution.x * ${p.mouseRadius.toFixed(4)})) * 0.5;

  float alpha = mix(${p.baseAlphaMin.toFixed(4)}, ${p.baseAlphaMax.toFixed(4)}, r3) + fb * 0.65 + mb;
  alpha *= (1.0 + hi * 0.8);
  alpha *= 0.8 + (sin(u_time * ${p.twinkleSpeed.toFixed(4)} + r1 * 6.28) * 0.5 + 0.5) * 0.2;

  vec3 cCol = mix(vec3(${p.colorR.toFixed(4)}, ${p.colorG.toFixed(4)}, ${p.colorB.toFixed(4)}), vec3(${(p.colorR + 0.1).toFixed(4)}, ${(p.colorG + 0.05).toFixed(4)}, ${(p.colorB - 0.05).toFixed(4)}), r1 * 0.3);
  cCol = mix(cCol, vec3(0.5, 1.0, 1.0), hi * 0.5);

  float cMask = 1.0 - smoothstep(-1.0, 0.5, d);
  col += cCol * alpha * cMask;

  float glow = 1.0 - smoothstep(0.0, cSize * 3.0, max(d, 0.0));
  col += cCol * glow * alpha * ${p.glowIntensity.toFixed(4)} * (hi + 0.2);

  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    vec2 bc = u_resolution * vec2(0.15 + hash(vec2(fi * 13.7, 7.3)) * 0.65, 0.15 + hash(vec2(fi * 23.1, 17.9)) * 0.65);
    bc += vec2(sin(u_time * 0.1 + fi * 2.0) * 20.0, cos(u_time * 0.08 + fi * 1.5) * 15.0);
    float bw = mix(40.0, 120.0, hash(vec2(fi * 5.1, 3.3)));
    float bh = mix(30.0, 80.0, hash(vec2(fi * 7.7, 11.1)));
    float bd = boxSDF(px - bc, vec2(bw, bh), 1.0);
    float bl = 1.0 - smoothstep(0.0, 1.5, abs(bd));
    float ba = smoothstep(1.0, 0.3, length(bc - f1) / (u_resolution.x * 0.5)) * ${p.wireframeOpacity.toFixed(4)};
    ba *= 0.5 + step(0.3, sin(u_time * 2.0 + fi * 4.0) * 0.5 + 0.5) * 0.5;
    col += vec3(0.25, 0.65, 0.7) * bl * ba;

    vec2 lp = px - (bc + vec2(-bw + 15.0, bh - 11.0));
    float lw = bw * 0.6;
    float ld = boxSDF(lp - vec2(lw * 0.5, 3.0), vec2(lw * 0.5, 3.0), 1.0);
    col += vec3(0.3, 0.75, 0.8) * (1.0 - smoothstep(-0.5, 0.5, ld)) * ba * 0.6;
  }

  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float ly = u_resolution.y * (0.2 + fi * 0.2) + sin(u_time * 0.1 + fi) * 30.0;
    col += vec3(0.2, 0.6, 0.65) * (1.0 - smoothstep(0.0, 0.8, abs(px.y - ly))) * ${p.gridLineOpacity.toFixed(4)} * (0.5 + 0.5 * sin(u_time * 0.5 + fi * 1.5));
  }
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float lx = u_resolution.x * (0.25 + fi * 0.25) + cos(u_time * 0.08 + fi) * 25.0;
    col += vec3(0.2, 0.6, 0.65) * (1.0 - smoothstep(0.0, 0.8, abs(px.x - lx))) * ${p.gridLineOpacity.toFixed(4)} * (0.5 + 0.5 * cos(u_time * 0.4 + fi * 2.0));
  }

  vec2 sd = vec2(cos(0.6), sin(0.6));
  float sp1 = dot(px - center, sd);
  float sc1 = sin(u_time * 0.15 * ${p.sweepSpeed.toFixed(4)}) * u_resolution.x * 0.6;
  col += vec3(0.15, 0.2, 0.25) * exp(-(sp1 - sc1) * (sp1 - sc1) / (u_resolution.x * 15.0)) * 0.4;

  float sp2 = dot(px - u_resolution * 0.4, vec2(cos(0.3), sin(0.3)));
  float sc2 = cos(u_time * 0.1 * ${p.sweepSpeed.toFixed(4)} + 1.5) * u_resolution.x * 0.5;
  col += vec3(0.1, 0.15, 0.18) * exp(-(sp2 - sc2) * (sp2 - sc2) / (u_resolution.x * 25.0)) * 0.25;

  col *= 0.7 + (1.0 - smoothstep(0.5, 1.4, distC)) * ${p.vignetteStrength.toFixed(4)};
  col += (hash(px + u_time * 100.0) - 0.5) * ${p.grainIntensity.toFixed(4)};

  gl_FragColor = vec4(col, 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGLRenderingContext, vert: string, frag: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vert);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, frag);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(prog));
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function Slider({ label, value, onChange, min, max, step = 0.01 }: {
  label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="flex flex-col gap-0.5">
      <div className="flex justify-between text-[11px]">
        <span className="text-white/40">{label}</span>
        <span className="text-white/25">{value.toFixed(step < 0.01 ? 3 : 2)}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full h-1 rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
        style={{
          background: `linear-gradient(to right, rgba(255,255,255,0.5) ${pct}%, rgba(255,255,255,0.1) ${pct}%)`,
        }}
      />
    </label>
  );
}

function Toggle({ label, checked, onChange }: {
  label: string; checked: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between cursor-pointer py-0.5">
      <span className="text-[11px] text-white/40">{label}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-white w-3 h-3" />
    </label>
  );
}

export default function GridShaderPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouseRef = useRef({ x: 0, y: 0 });
  const frameRef = useRef(0);
  const [params, setParams] = useState<ShaderParams>(defaults);
  const [panelOpen, setPanelOpen] = useState(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.metaKey && e.key === '.') { e.preventDefault(); setPanelOpen((v) => !v); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    mouseRef.current = { x: e.clientX, y: e.clientY };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false });
    if (!gl) return;

    const program = createProgram(gl, VERT, buildFrag(params));
    if (!program) return;

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(program, 'a_position');
    const uRes = gl.getUniformLocation(program, 'u_resolution');
    const uTime = gl.getUniformLocation(program, 'u_time');
    const uMouse = gl.getUniformLocation(program, 'u_mouse');

    gl.useProgram(program);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', handleMouseMove);

    const t0 = performance.now();
    const render = () => {
      const dpr = window.devicePixelRatio || 1;
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, (performance.now() - t0) / 1000);
      gl.uniform2f(uMouse, mouseRef.current.x * dpr, canvas.height - mouseRef.current.y * dpr);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      frameRef.current = requestAnimationFrame(render);
    };
    render();

    return () => {
      cancelAnimationFrame(frameRef.current);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
      gl.deleteProgram(program);
      gl.deleteBuffer(buffer);
    };
  }, [handleMouseMove, params]);

  const update = <K extends keyof ShaderParams>(key: K, value: ShaderParams[K]) => {
    setParams((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <>
      <canvas ref={canvasRef} style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', display: 'block' }} />

      {!panelOpen && (
        <div className="fixed bottom-4 right-4 text-[11px] text-white/30 font-mono pointer-events-none z-50">
          ⌘ + . to open controls
        </div>
      )}

      {panelOpen && (
        <div className="fixed top-4 right-4 w-72 bg-black border border-white/10 rounded-md font-mono text-xs text-white overflow-hidden z-50">
          <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
            <span className="text-[11px] uppercase tracking-wider text-white/50">Controls</span>
            <button type="button" onClick={() => setPanelOpen(false)} className="text-white/30 hover:text-white text-[10px] cursor-pointer">close</button>
          </div>

          <div className="p-3 flex flex-col gap-2 max-h-[80vh] overflow-y-auto">
            <div className="text-[10px] uppercase tracking-wider text-white/25">Shape</div>
            <div className="grid grid-cols-3 gap-1">
              {(['plus', 'triangle', 'diamond', 'star', 'circle', 'hexagon'] as const).map((s) => (
                <button
                  type="button"
                  key={s}
                  onClick={() => update('shape', s)}
                  className={`py-1 text-[10px] rounded border transition-colors capitalize cursor-pointer ${params.shape === s ? 'bg-white/10 border-white/30 text-white' : 'bg-transparent border-white/8 text-white/30 hover:text-white/50'}`}
                >
                  {s}
                </button>
              ))}
            </div>

            <div className="text-[10px] uppercase tracking-wider text-white/25 mt-2">Grid</div>
            <Slider label="Spacing" value={params.gridSpacing} onChange={(v) => update('gridSpacing', v)} min={10} max={80} step={1} />
            <Slider label="Scale" value={params.crossScale} onChange={(v) => update('crossScale', v)} min={0.5} max={10} step={0.1} />
            <Slider label="Thickness" value={params.armThickness} onChange={(v) => update('armThickness', v)} min={0.05} max={0.8} />
            <Slider label="Highlights" value={params.highlightThreshold} onChange={(v) => update('highlightThreshold', v)} min={0.5} max={1.0} />
            <Toggle label="Grid Drift" checked={params.gridDriftSpeed > 0} onChange={(on) => update('gridDriftSpeed', on ? 1.0 : 0)} />
            {params.gridDriftSpeed > 0 && <Slider label="Drift Speed" value={params.gridDriftSpeed} onChange={(v) => update('gridDriftSpeed', v)} min={0.1} max={5} step={0.1} />}

            <div className="text-[10px] uppercase tracking-wider text-white/25 mt-2">Lighting</div>
            <Slider label="Focal Speed" value={params.focalSpeed} onChange={(v) => update('focalSpeed', v)} min={0} max={5} step={0.1} />
            <Slider label="Mouse Radius" value={params.mouseRadius} onChange={(v) => update('mouseRadius', v)} min={0.05} max={0.8} />
            <Slider label="Glow" value={params.glowIntensity} onChange={(v) => update('glowIntensity', v)} min={0} max={0.5} />
            <Toggle label="Sweep" checked={params.sweepSpeed > 0} onChange={(on) => update('sweepSpeed', on ? 1.0 : 0)} />
            {params.sweepSpeed > 0 && <Slider label="Sweep Speed" value={params.sweepSpeed} onChange={(v) => update('sweepSpeed', v)} min={0.1} max={5} step={0.1} />}
            <Toggle label="Vignette" checked={params.vignetteStrength > 0} onChange={(on) => update('vignetteStrength', on ? 0.3 : 0)} />
            {params.vignetteStrength > 0 && <Slider label="Strength" value={params.vignetteStrength} onChange={(v) => update('vignetteStrength', v)} min={0.01} max={1} />}
            <Toggle label="Grain" checked={params.grainIntensity > 0} onChange={(on) => update('grainIntensity', on ? 0.015 : 0)} />
            {params.grainIntensity > 0 && <Slider label="Amount" value={params.grainIntensity} onChange={(v) => update('grainIntensity', v)} min={0.001} max={0.05} step={0.001} />}
            <Slider label="BG Brightness" value={params.bgBrightness} onChange={(v) => update('bgBrightness', v)} min={0} max={3} step={0.1} />

            <div className="text-[10px] uppercase tracking-wider text-white/25 mt-2">Alpha</div>
            <Slider label="Min" value={params.baseAlphaMin} onChange={(v) => update('baseAlphaMin', v)} min={0} max={1} />
            <Slider label="Max" value={params.baseAlphaMax} onChange={(v) => update('baseAlphaMax', v)} min={0} max={1} />
            <Slider label="Twinkle" value={params.twinkleSpeed} onChange={(v) => update('twinkleSpeed', v)} min={0} max={5} step={0.1} />

            <div className="text-[10px] uppercase tracking-wider text-white/25 mt-2">Color</div>
            <div className="flex gap-2">
              <div className="flex-1"><Slider label="R" value={params.colorR} onChange={(v) => update('colorR', v)} min={0} max={1} /></div>
              <div className="flex-1"><Slider label="G" value={params.colorG} onChange={(v) => update('colorG', v)} min={0} max={1} /></div>
              <div className="flex-1"><Slider label="B" value={params.colorB} onChange={(v) => update('colorB', v)} min={0} max={1} /></div>
            </div>

            <div className="text-[10px] uppercase tracking-wider text-white/25 mt-2">Elements</div>
            <Toggle label="Wireframes" checked={params.wireframeOpacity > 0} onChange={(on) => update('wireframeOpacity', on ? 0.3 : 0)} />
            {params.wireframeOpacity > 0 && <Slider label="Opacity" value={params.wireframeOpacity} onChange={(v) => update('wireframeOpacity', v)} min={0.01} max={1} />}
            <Toggle label="Grid Lines" checked={params.gridLineOpacity > 0} onChange={(on) => update('gridLineOpacity', on ? 0.04 : 0)} />
            {params.gridLineOpacity > 0 && <Slider label="Opacity" value={params.gridLineOpacity} onChange={(v) => update('gridLineOpacity', v)} min={0.005} max={0.2} step={0.005} />}

            <button
              type="button"
              onClick={() => setParams(defaults)}
              className="mt-3 w-full py-1.5 text-[10px] text-white/30 border border-white/10 rounded hover:text-white/60 hover:border-white/20 transition-colors cursor-pointer"
            >
              Reset All
            </button>
          </div>
        </div>
      )}
    </>
  );
}
