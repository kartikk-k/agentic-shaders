"use client";

import { useState, useMemo, useEffect, useCallback, useRef, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import ShaderCanvas, { type ShaderCanvasHandle } from "@/components/ShaderCanvas";
import { SHADERS } from "@/components/shaders";
import { parseShader } from "@/components/shaderParams";
import { SHADER_META } from "@/components/shaderMeta";
import { generateCode } from "@/components/generateCode";

function rgbToHex(r: number, g: number, b: number): string {
  const to = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

function hexToRgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)];
}

// Restricted ranges for random — dotSize and gridDensity stay reasonable
const RANDOM_CLAMPS: Record<string, { min: number; max: number }> = {
  dotSize: { min: 0.5, max: 1.8 },
  gridDensity: { min: 0.6, max: 1.6 },
  brightness: { min: 0.8, max: 2.0 },
  speed: { min: 0.3, max: 2.0 },
};

function HomeInner() {
  const searchParams = useSearchParams();
  const initialIdx = (() => {
    const s = searchParams.get("s");
    if (s !== null) {
      const n = parseInt(s, 10);
      if (!isNaN(n) && n >= 0 && n < SHADERS.length) return n;
    }
    return 0;
  })();
  const initialEdit = searchParams.get("s") !== null;

  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [imageStatus, setImageStatus] = useState<"idle" | "copied" | "error">("idle");
  const [svgStatus, setSvgStatus] = useState<"idle" | "copied" | "error">("idle");
  const [activeIdx, setActiveIdx] = useState(initialIdx);
  const [editOpen, setEditOpen] = useState(initialEdit);
  const [listOpen, setListOpen] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, number | number[]>>({});
  // Global across shaders — drops the background and emits premultiplied alpha.
  const [transparent, setTransparent] = useState(false);

  const groups = useMemo(() => {
    const map = new Map<string, number[]>();
    SHADERS.forEach((s, i) => {
      const arr = map.get(s.group) || [];
      arr.push(i);
      map.set(s.group, arr);
    });
    return map;
  }, []);

  const entry = SHADERS[activeIdx];
  const parsed = useMemo(() => parseShader(entry.shader), [entry.shader]);
  const meta = SHADER_META[entry.name];

  const uniforms = useMemo(() => {
    const u: Record<string, number | number[]> = { ...parsed.defaults };
    for (const [k, v] of Object.entries(overrides)) u[k] = v;
    u.transparentBg = transparent ? 1 : 0;
    return u;
  }, [parsed.defaults, overrides, transparent]);

  const colorParams = parsed.params.filter((p) => p.type === "color");
  const floatParams = parsed.params.filter((p) => p.type === "float");

  // Randomize current shader settings
  const randomize = useCallback(() => {
    const rand: Record<string, number | number[]> = {};
    const baseHue = Math.random() * 360;
    const colorUniforms = parsed.params.filter((p) => p.type === "color").map((p) => p.uniform);

    colorUniforms.forEach((name, idx) => {
      const isBg = name === "background" || name.toLowerCase().includes("dark") || name.toLowerCase().includes("dim");
      if (isBg) {
        rand[name] = hslToRgb((baseHue + idx * 30) % 360, 0.3 + Math.random() * 0.3, 0.02 + Math.random() * 0.05);
      } else {
        const hue = (baseHue + idx * 45 + Math.random() * 30) % 360;
        rand[name] = hslToRgb(hue, 0.6 + Math.random() * 0.35, 0.45 + Math.random() * 0.35);
      }
    });

    for (const p of parsed.params) {
      if (p.type !== "float") continue;
      const def = p.default as number;
      const clamp = RANDOM_CLAMPS[p.uniform];
      const lo = clamp?.min ?? (p.min ?? 0);
      const hi = clamp?.max ?? (p.max ?? 2);
      const spread = (hi - lo) * 0.25;
      rand[p.uniform] = Math.max(lo, Math.min(hi, def + (Math.random() - 0.5) * spread * 2));
    }

    setOverrides(rand);
  }, [parsed.params]);

  const randomizeRef = useRef(randomize);
  randomizeRef.current = randomize;

  const handleCopy = useCallback(async (idx: number) => {
    const e = SHADERS[idx];
    const code = generateCode(e.name, e.group, e.shader, uniforms as Record<string, number | [number, number, number]>, SHADER_META[e.name], transparent);
    await navigator.clipboard.writeText(code);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  }, [uniforms, transparent]);

  const handleCopyRef = useRef(() => handleCopy(activeIdx));
  handleCopyRef.current = () => handleCopy(activeIdx);

  const canvasRef = useRef<ShaderCanvasHandle>(null);

  const handleCopyImage = useCallback(async () => {
    try {
      const blob = await canvasRef.current?.capturePNG();
      if (!blob) throw new Error("Failed to capture canvas");
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
      setImageStatus("copied");
    } catch (err) {
      console.error("Copy image failed:", err);
      setImageStatus("error");
    }
    setTimeout(() => setImageStatus("idle"), 2000);
  }, []);

  const handleCopySVG = useCallback(async () => {
    try {
      const svg = canvasRef.current?.captureSVG();
      if (!svg) throw new Error("Failed to capture canvas");
      // Write both an svg+xml flavor and a plain-text fallback so it pastes
      // into vector editors and code editors alike.
      const blob = new Blob([svg], { type: "image/svg+xml" });
      await navigator.clipboard.write([
        new ClipboardItem({
          "image/svg+xml": blob,
          "text/plain": new Blob([svg], { type: "text/plain" }),
        }),
      ]);
      setSvgStatus("copied");
    } catch (err) {
      console.error("Copy SVG failed:", err);
      // Fallback for browsers that reject the svg+xml clipboard type.
      try {
        const svg = canvasRef.current?.captureSVG();
        if (!svg) throw err;
        await navigator.clipboard.writeText(svg);
        setSvgStatus("copied");
      } catch (fallbackErr) {
        console.error("Copy SVG text fallback failed:", fallbackErr);
        setSvgStatus("error");
      }
    }
    setTimeout(() => setSvgStatus("idle"), 2000);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Skip if user is typing in an input
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      if (e.key === "ArrowDown") { e.preventDefault(); setActiveIdx((p) => Math.min(p + 1, SHADERS.length - 1)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setActiveIdx((p) => Math.max(p - 1, 0)); }
      else if ((e.metaKey || e.ctrlKey) && (e.key === "." || e.code === "Period")) { e.preventDefault(); setEditOpen((v) => !v); }
      else if ((e.metaKey || e.ctrlKey) && e.key === "c" && !window.getSelection()?.toString()) { e.preventDefault(); handleCopyRef.current(); }
      else if (e.key === "r" || e.key === "R") { e.preventDefault(); randomizeRef.current(); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => { setOverrides({}); }, [activeIdx]);

  const handleChange = useCallback((uniform: string, value: number | number[]) => {
    setOverrides((prev) => ({ ...prev, [uniform]: value }));
  }, []);

  return (
    <div className="fixed inset-0 flex bg-[#242424]">
      <style>{`
        .hp-slider {
          -webkit-appearance: none; appearance: none;
          width: 100%; height: 5px; border-radius: 3px; outline: none; cursor: pointer;
        }
        .hp-slider::-webkit-slider-thumb {
          -webkit-appearance: none; width: 12px; height: 12px; border-radius: 50%;
          background: #fff; cursor: pointer; box-shadow: 0 0 0 2px rgba(0,0,0,0.3);
        }
        .hp-slider::-moz-range-thumb {
          width: 12px; height: 12px; border-radius: 50%; background: #fff; border: none; cursor: pointer;
        }
        .hp-slider::-moz-range-track { height: 5px; border-radius: 3px; border: none; background: transparent; }
      `}</style>

      {/* Mobile backdrop for shader list */}
      {listOpen && (
        <div
          className="md:hidden fixed inset-0 z-20 bg-black/60"
          onClick={() => setListOpen(false)}
        />
      )}

      {/* Left: shader list */}
      <div
        className={`fixed md:static inset-y-0 left-0 z-30 w-[260px] max-w-[80vw] shrink-0 border-r border-white/5 overflow-y-auto font-mono text-xs bg-[#242424] transition-transform duration-200 md:transition-none ${
          listOpen ? "translate-x-0" : "-translate-x-full"
        } md:translate-x-0`}
      >
        <div className="px-4 pt-6 pb-3 flex items-center justify-between">
          <h1 className="text-sm text-white uppercase tracking-widest">Agentic Shaders</h1>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setListOpen(false)}
            className="md:hidden text-white/40 hover:text-white/80 cursor-pointer text-base leading-none px-1"
          >
            ✕
          </button>
        </div>
        {Array.from(groups.entries()).map(([group, indices]) => (
          <div key={group} className="mb-1">
            <div className="px-4 py-1.5 text-[10px] uppercase tracking-widest text-white/20">{group}</div>
            {indices.map((i) => (
              <div
                key={SHADERS[i].name + "-" + SHADERS[i].group}
                ref={activeIdx === i ? (el) => { el?.scrollIntoView({ block: "nearest", behavior: "smooth" }); } : undefined}
                className={`flex items-center justify-between px-4 py-1.5 md:py-1 cursor-pointer transition-colors ${activeIdx === i ? "bg-white/10 text-white" : "text-white/40 hover:text-white/60 hover:bg-white/3"}`}
                onClick={() => { setActiveIdx(i); setListOpen(false); }}
              >
                <span>{SHADERS[i].name}</span>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); handleCopy(i); }}
                  className="text-[9px] text-white/20 hover:text-white/50 normal-case tracking-normal cursor-pointer"
                >
                  {copiedIdx === i ? "copied" : "copy"}
                </button>
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Center: shader preview */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="h-10 flex items-center justify-between gap-2 pl-3 md:pl-4 pr-2 border-b border-white/5 shrink-0">
          <div className="flex items-center gap-2 font-mono text-xs min-w-0">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setListOpen(true)}
              className="md:hidden flex flex-col justify-center gap-[3px] w-5 h-5 shrink-0 cursor-pointer text-white/60 hover:text-white"
            >
              <span className="block h-px w-4 bg-current" />
              <span className="block h-px w-4 bg-current" />
              <span className="block h-px w-4 bg-current" />
            </button>
            <span className="text-white/30 uppercase tracking-wider shrink-0">{entry.group} /</span>
            <span className="text-white uppercase tracking-wider truncate">{entry.name}</span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[10px] shrink-0">
            <span className="hidden sm:inline text-white/50 mr-1">↑↓</span>
            <button
              type="button"
              onClick={() => handleCopy(activeIdx)}
              className={`px-3 py-1 cursor-pointer transition-colors uppercase tracking-wider ${
                copiedIdx === activeIdx
                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                  : "bg-white/5 border-white/10 text-white/50 hover:bg-white/10 hover:text-white/80"
              }`}
            >
              {copiedIdx === activeIdx ? "Copied!" : "Copy"}
              <span className="hidden sm:inline ml-1.5 text-white/20">⌘C</span>
            </button>
            <button
              type="button"
              onClick={handleCopyImage}
              title="Copy the rendered shader as a PNG image"
              className={`px-3 py-1 cursor-pointer transition-colors uppercase tracking-wider ${
                imageStatus === "copied"
                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                  : imageStatus === "error"
                  ? "bg-red-500/15 border-red-500/30 text-red-400"
                  : "bg-white/5 border-white/10 text-white/50 hover:bg-white/10 hover:text-white/80"
              }`}
            >
              {imageStatus === "copied"
                ? "Copied!"
                : imageStatus === "error"
                ? "Failed"
                : "Copy PNG"}
            </button>
            <button
              type="button"
              onClick={handleCopySVG}
              title="Copy the rendered shader as an SVG (raster frame embedded)"
              className={`px-3 py-1 cursor-pointer transition-colors uppercase tracking-wider ${
                svgStatus === "copied"
                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                  : svgStatus === "error"
                  ? "bg-red-500/15 border-red-500/30 text-red-400"
                  : "bg-white/5 border-white/10 text-white/50 hover:bg-white/10 hover:text-white/80"
              }`}
            >
              {svgStatus === "copied"
                ? "Copied!"
                : svgStatus === "error"
                ? "Failed"
                : "Copy SVG"}
            </button>
            <button
              type="button"
              onClick={() => setEditOpen((v) => !v)}
              className={`px-3 py-1  cursor-pointer transition-colors uppercase tracking-wider ${
                editOpen
                  ? "bg-white/10 border-white/20 text-white"
                  : "bg-white/5 border-white/10 text-white/50 hover:bg-white/10 hover:text-white/80"
              }`}
            >
              Edit
              <span className="hidden sm:inline ml-1.5 text-white/20">⌘.</span>
            </button>
          </div>
        </div>
        <div
          className="flex-1 relative"
          style={
            transparent
              ? {
                  backgroundColor: "#1a1a1a",
                  backgroundImage:
                    "linear-gradient(45deg, #2c2c2c 25%, transparent 25%), linear-gradient(-45deg, #2c2c2c 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #2c2c2c 75%), linear-gradient(-45deg, transparent 75%, #2c2c2c 75%)",
                  backgroundSize: "20px 20px",
                  backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0px",
                }
              : undefined
          }
        >
          <ShaderCanvas ref={canvasRef} key={activeIdx} fragmentShader={parsed.source} uniforms={uniforms} />
        </div>
      </div>

      {/* Mobile backdrop for edit panel */}
      {editOpen && (
        <div
          className="md:hidden fixed inset-0 z-20 bg-black/60"
          onClick={() => setEditOpen(false)}
        />
      )}

      {/* Right: edit sidebar — conditionally rendered */}
      {editOpen && (
        <div className="fixed md:static inset-y-0 right-0 z-30 w-[300px] max-w-[85vw] shrink-0 border-l border-white/5 bg-[#242424] overflow-y-auto font-mono text-xs">
          <div className="px-3 pt-3 pb-2 flex items-center justify-between border-b border-white/5">
            <span className="text-[10px] uppercase tracking-widest text-white/30">Edit</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Close edit panel"
                onClick={() => setEditOpen(false)}
                className="md:hidden text-white/40 hover:text-white/80 cursor-pointer text-base leading-none px-1 mr-0.5"
              >
                ✕
              </button>
              <button type="button" onClick={randomize} className="px-2.5 py-1  border-white/10 bg-white/5 text-[10px] text-white/50 hover:bg-white/10 hover:text-white/80 cursor-pointer uppercase tracking-wider transition-colors">
                Random <span className="text-white/25">R</span>
              </button>
              <button type="button" onClick={() => setOverrides({})} className="px-2.5 py-1 border-white/10 bg-white/5 text-[10px] text-white/50 hover:bg-white/10 hover:text-white/80 cursor-pointer uppercase tracking-wider transition-colors">
                Reset
              </button>
            </div>
          </div>

          {meta?.description && (
            <div className="px-4 py-2 border-b border-white/5">
              <p className="text-[11px] text-white/30 leading-relaxed normal-case tracking-normal">{meta.description}</p>
            </div>
          )}

          <div className="px-4 py-3 border-b border-white/5">
            <div className="text-[9px] uppercase tracking-widest text-white/20 mb-2">Background</div>
            <button
              type="button"
              role="switch"
              aria-checked={transparent}
              onClick={() => setTransparent((v) => !v)}
              className="flex items-center justify-between w-full cursor-pointer group"
            >
              <span className="text-[11px] text-white/50 group-hover:text-white/70">Transparent</span>
              <span
                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                  transparent ? "bg-emerald-500/60" : "bg-white/10"
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                    transparent ? "translate-x-3.5" : "translate-x-0.5"
                  }`}
                />
              </span>
            </button>
          </div>

          {colorParams.length > 0 && (
            <div className="px-4 py-3 border-b border-white/5">
              <div className="text-[9px] uppercase tracking-widest text-white/20 mb-2">Colors</div>
              {colorParams.map((p) => {
                const label = meta?.params?.[p.uniform]?.label || p.name;
                const val = uniforms[p.uniform] as number[] | undefined;
                const rgb = val || (p.default as number[]);
                const hex = rgbToHex(rgb[0], rgb[1], rgb[2]);
                return (
                  <div key={p.uniform} className="mb-2.5">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] text-white/50">{label}</span>
                      <input
                        type="text" value={hex}
                        onChange={(e) => { if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) handleChange(p.uniform, hexToRgb(e.target.value)); }}
                        className="w-16 text-right text-[10px] text-white/40 bg-transparent border border-white/5 rounded px-1 py-0.5 outline-none focus:border-white/20"
                      />
                    </div>
                    <label className="block cursor-pointer relative">
                      <input type="color" value={hex} aria-label={label} onChange={(e) => handleChange(p.uniform, hexToRgb(e.target.value))} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                      <div className="h-7 rounded border border-white/5" style={{ background: hex }} />
                    </label>
                  </div>
                );
              })}
            </div>
          )}

          {floatParams.length > 0 && (
            <div className="px-4 py-3">
              <div className="text-[9px] uppercase tracking-widest text-white/20 mb-2">Settings</div>
              {floatParams.map((p) => {
                const paramMeta = meta?.params?.[p.uniform];
                const label = paramMeta?.label || p.name;
                const val = typeof uniforms[p.uniform] === "number" ? (uniforms[p.uniform] as number) : (p.default as number);
                const min = paramMeta?.min ?? p.min ?? 0;
                const max = paramMeta?.max ?? p.max ?? 2;
                const step = paramMeta?.step ?? p.step ?? 0.01;
                const pct = ((val - min) / (max - min)) * 100;
                return (
                  <div key={p.uniform} className="mb-3">
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="text-[11px] text-white/50">{label}</span>
                      <input
                        type="number" min={min} max={max} step={step} value={parseFloat(val.toFixed(2))}
                        onChange={(e) => { const n = parseFloat(e.target.value); if (!isNaN(n)) handleChange(p.uniform, Math.min(max, Math.max(min, n))); }}
                        className="w-14 text-right text-[10px] text-white/40 bg-transparent border border-white/5 rounded px-1 py-0.5 outline-none focus:border-white/20"
                      />
                    </div>
                    <input
                      type="range" min={min} max={max} step={step} value={val} aria-label={label}
                      onChange={(e) => handleChange(p.uniform, parseFloat(e.target.value))}
                      className="hp-slider"
                      style={{ background: `linear-gradient(to right, rgba(255,255,255,0.3) ${pct}%, rgba(255,255,255,0.06) ${pct}%)` }}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {parsed.params.length === 0 && (
            <div className="text-[11px] text-white/15 text-center py-10 normal-case tracking-normal">No adjustable parameters</div>
          )}
        </div>
      )}
    </div>
  );
}

export default function HomePage() {
  return <Suspense><HomeInner /></Suspense>;
}
