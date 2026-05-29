"use client";

import { useState, useMemo, useCallback, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import ShaderCanvas from "@/components/ShaderCanvas";
import { SHADERS } from "@/components/shaders";
import { parseShader } from "@/components/shaderParams";
import { SHADER_META } from "@/components/shaderMeta";
import { generateCode } from "@/components/generateCode";

function rgbToHex(r: number, g: number, b: number): string {
  const to = (v: number) =>
    Math.round(Math.min(1, Math.max(0, v)) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

function hexToRgb(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16) / 255,
    parseInt(hex.slice(3, 5), 16) / 255,
    parseInt(hex.slice(5, 7), 16) / 255,
  ];
}

function sliderFillBackground(value: number, min: number, max: number): string {
  const pct = ((value - min) / (max - min)) * 100;
  return `linear-gradient(to right, rgba(255,255,255,0.25) 0%, rgba(255,255,255,0.25) ${pct}%, rgba(255,255,255,0.06) ${pct}%, rgba(255,255,255,0.06) 100%)`;
}

function EditorInner() {
  const searchParams = useSearchParams();
  const initialIdx = (() => {
    const s = searchParams.get("s");
    if (s !== null) {
      const n = parseInt(s, 10);
      if (!isNaN(n) && n >= 0 && n < SHADERS.length) return n;
    }
    return 0;
  })();

  const [active, setActive] = useState(initialIdx);
  const [overrides, setOverrides] = useState<Record<string, number | number[]>>({});
  const [copied, setCopied] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [sidebarVisible, setSidebarVisible] = useState(true);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ".") {
        e.preventDefault();
        setSidebarVisible((v) => !v);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  const filteredGroups = useMemo(() => {
    const map = new Map<string, number[]>();
    SHADERS.forEach((s, i) => {
      const arr = map.get(s.group) || [];
      arr.push(i);
      map.set(s.group, arr);
    });
    return map;
  }, []);

  const entry = SHADERS[active];
  const parsed = useMemo(() => parseShader(entry.shader), [entry.shader]);
  const meta = SHADER_META[entry.name];

  const uniforms = useMemo(() => {
    const u: Record<string, number | number[]> = { ...parsed.defaults };
    for (const [k, v] of Object.entries(overrides)) u[k] = v;
    return u;
  }, [parsed.defaults, overrides]);

  const handleChange = useCallback((uniform: string, value: number | number[]) => {
    setOverrides((prev) => ({ ...prev, [uniform]: value }));
  }, []);

  const handleSelect = useCallback((i: number) => {
    setActive(i);
    setOverrides({});
    setCopied(false);
  }, []);

  const handleReset = useCallback(() => setOverrides({}), []);

  const handleCopy = useCallback(async () => {
    const code = generateCode(
      entry.name,
      entry.group,
      entry.shader,
      uniforms as Record<string, number | [number, number, number]>,
      meta
    );
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [entry, uniforms, meta]);

  const toggleGroup = useCallback((group: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  }, []);

  const colorParams = parsed.params.filter((p) => p.type === "color");
  const floatParams = parsed.params.filter((p) => p.type === "float");

  return (
    <div className="fixed inset-0 bg-[#09090f] flex">
      <style>{`
        .editor-slider {
          -webkit-appearance: none;
          appearance: none;
          width: 100%;
          height: 6px;
          background: rgba(255,255,255,0.06);
          border-radius: 3px;
          outline: none;
          cursor: pointer;
        }
        .editor-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: #fff;
          cursor: pointer;
          box-shadow: 0 0 0 2px rgba(0,0,0,0.3), 0 1px 4px rgba(0,0,0,0.4);
        }
        .editor-slider::-moz-range-thumb {
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: #fff;
          border: none;
          cursor: pointer;
          box-shadow: 0 0 0 2px rgba(0,0,0,0.3), 0 1px 4px rgba(0,0,0,0.4);
        }
        .editor-slider::-moz-range-track {
          height: 6px;
          background: rgba(255,255,255,0.06);
          border-radius: 3px;
          border: none;
        }
      `}</style>

      {/* ── Canvas (full area) ── */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <div className={`h-12 flex items-center justify-between px-4 border-b border-white/5 bg-white/20 backdrop-blur-2xl shrink-0 z-10 ${sidebarVisible ? 'pr-[350px]' : ''}`}>
          <div className="flex items-center gap-2 uppercase text-xs">
            <span className="text-white/60 font-mono">{entry.group} /</span>
            <span className="text-white font-mono font-medium">{entry.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="px-3 py-1.5 rounded-md uppercase text-xs font-mono cursor-pointer text-white/60 hover:text-white/70 hover:bg-white/5 transition-colors"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className={`px-4 py-1.5 rounded-md text-xs uppercase font-mono font-medium cursor-pointer transition-all ${
                copied
                  ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                  : "bg-white/10 text-white hover:bg-white/15 border border-white/10"
              }`}
            >
              {copied ? "Copied!" : "Copy React Code"}
            </button>
          </div>
        </div>

        <div className="flex-1 relative">
          <ShaderCanvas key={active} fragmentShader={parsed.source} uniforms={uniforms} />
        </div>
      </div>

      {/* ── Right sidebar ── */}
      <div
        className={`w-[340px] fixed right-0 top-0 h-screen z-20 shrink-0 border-l border-white/5 bg-white/15 backdrop-blur-2xl flex flex-col overflow-hidden transition-transform duration-200 ${
          sidebarVisible ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Shortcut hint */}
        <div className="flex items-center justify-end px-3 py-1.5 border-b border-white/5">
          <span className="text-[10px] text-white/20 font-mono">⌘ + . toggle</span>
        </div>
        {/* Shader picker — collapsible groups */}
        <div className="border-b border-white/5 overflow-y-auto" style={{ maxHeight: "35vh" }}>
          {Array.from(filteredGroups.entries()).map(([group, indices]) => {
            const isCollapsed = collapsedGroups[group] ?? false;
            const activeInGroup = indices.includes(active);
            return (
              <div key={group}>
                <button
                  type="button"
                  onClick={() => toggleGroup(group)}
                  className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-white/3 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-white/20 font-mono">
                      {isCollapsed ? "+" : "-"}
                    </span>
                    <span className="text-xs text-white/50 font-mono uppercase tracking-wider">
                      {group}
                    </span>
                    <span className="text-[10px] text-white/15 font-mono">{indices.length}</span>
                  </div>
                  {activeInGroup && isCollapsed && (
                    <span className="text-[10px] text-white/30 font-mono">{entry.name}</span>
                  )}
                </button>
                {!isCollapsed && (
                  <div className="px-3 pb-2 flex flex-wrap gap-1">
                    {indices.map((i) => (
                      <button
                        type="button"
                        key={SHADERS[i].name + '-' + SHADERS[i].group}
                        onClick={() => handleSelect(i)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-mono cursor-pointer transition-all ${
                          active === i
                            ? "bg-white/15 text-white shadow-sm"
                            : "text-white/35 hover:text-white/60 hover:bg-white/5"
                        }`}
                      >
                        {SHADERS[i].name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Description + tags */}
        {meta && (
          <div className="px-4 py-3 border-b border-white/5">
            <p className="text-xs text-white/40 leading-relaxed">{meta.description}</p>
            {meta.tags && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {meta.tags.map((t) => (
                  <span key={t} className="text-[9px] px-2 py-0.5 rounded-full bg-white/5 text-white/20 font-mono">
                    {t}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Controls */}
        <div className="flex-1 overflow-y-auto">
          {/* Colors section */}
          {colorParams.length > 0 && (
            <div className="px-4 py-3 border-b border-white/5">
              <div className="text-[10px] uppercase tracking-widest text-white/20 font-mono mb-3">
                Colors
              </div>
              {colorParams.map((p) => {
                const paramMeta = meta?.params?.[p.uniform];
                const label = paramMeta?.label || p.name;
                const val = uniforms[p.uniform] as number[] | undefined;
                const rgb = val || (p.default as number[]);
                const hex = rgbToHex(rgb[0], rgb[1], rgb[2]);

                return (
                  <div key={p.uniform} className="mb-3">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs text-white/60">{label}</span>
                      <input
                        type="text"
                        value={hex}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (/^#[0-9a-fA-F]{6}$/.test(v)) handleChange(p.uniform, hexToRgb(v));
                        }}
                        className="w-[72px] text-right text-[11px] text-white/50 font-mono bg-transparent border border-white/5 rounded px-1.5 py-0.5 outline-none focus:border-white/20"
                      />
                    </div>
                    <label className="block cursor-pointer relative">
                      <input
                        type="color"
                        value={hex}
                        aria-label={label}
                        onChange={(e) => handleChange(p.uniform, hexToRgb(e.target.value))}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                      <div className="h-8 rounded-md border border-white/5" style={{ background: hex }} />
                    </label>
                  </div>
                );
              })}
            </div>
          )}

          {/* Float params section */}
          {floatParams.length > 0 && (
            <div className="px-4 py-3">
              <div className="text-[10px] uppercase tracking-widest text-white/20 font-mono mb-3">
                Settings
              </div>
              {floatParams.map((p) => {
                const paramMeta = meta?.params?.[p.uniform];
                const label = paramMeta?.label || p.name;
                const desc = paramMeta?.description;
                const val =
                  typeof uniforms[p.uniform] === "number"
                    ? (uniforms[p.uniform] as number)
                    : (p.default as number);
                const min = paramMeta?.min ?? p.min ?? 0;
                const max = paramMeta?.max ?? p.max ?? 2;
                const step = paramMeta?.step ?? p.step ?? 0.01;

                return (
                  <div key={p.uniform} className="mb-4">
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="text-xs text-white/60">{label}</span>
                      <input
                        type="number"
                        min={min}
                        max={max}
                        step={step}
                        value={parseFloat(val.toFixed(2))}
                        onChange={(e) => {
                          const n = parseFloat(e.target.value);
                          if (!isNaN(n)) handleChange(p.uniform, Math.min(max, Math.max(min, n)));
                        }}
                        className="w-14 text-right text-[11px] text-white/50 font-mono bg-transparent border border-white/5 rounded px-1.5 py-0.5 outline-none focus:border-white/20"
                      />
                    </div>
                    {desc && (
                      <div className="text-[10px] text-white/15 mb-1.5 leading-relaxed">{desc}</div>
                    )}
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={step}
                      value={val}
                      aria-label={label}
                      onChange={(e) => handleChange(p.uniform, parseFloat(e.target.value))}
                      className="editor-slider"
                      style={{ background: sliderFillBackground(val, min, max) }}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {parsed.params.length === 0 && (
            <div className="text-xs text-white/20 text-center py-12 px-4">
              No adjustable parameters detected.
              <br />
              <span className="text-white/10">This shader uses inline values.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function EditorPage() {
  return (
    <Suspense>
      <EditorInner />
    </Suspense>
  );
}
