"use client";

import { useEffect, useState, useCallback } from "react";

export type ParamType = "float" | "color";

export type ParamDef = {
  name: string;
  uniform: string;
  type: ParamType;
  min?: number;
  max?: number;
  step?: number;
  default: number | [number, number, number];
};

type Props = {
  params: ParamDef[];
  values: Record<string, number | number[]>;
  onChange: (uniform: string, value: number | number[]) => void;
  onReset: () => void;
};

function rgbToHex(r: number, g: number, b: number): string {
  const to = (v: number) =>
    Math.round(Math.min(1, Math.max(0, v)) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return [r, g, b];
}

export default function ShaderControlPanel({
  params,
  values,
  onChange,
  onReset,
}: Props) {
  const [visible, setVisible] = useState(false);

  const handleKey = useCallback((e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === ".") {
      e.preventDefault();
      setVisible((v) => !v);
    }
  }, []);

  useEffect(() => {
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [handleKey]);

  if (!visible) return null;

  return (
    <div className="fixed right-4 top-14 z-50 w-[240px] max-h-[calc(100vh-80px)] overflow-y-auto bg-black/80 backdrop-blur-md border border-white/10 rounded-lg p-3 font-mono text-[10px] text-white/70">
      <div className="flex justify-between items-center mb-2 pb-2 border-b border-white/10">
        <span className="text-white/40 uppercase tracking-wider">Controls</span>
        <button
          type="button"
          onClick={onReset}
          className="text-white/30 hover:text-white/60 cursor-pointer"
        >
          Reset
        </button>
      </div>
      {params.map((p) => {
        if (p.type === "color") {
          const val = values[p.uniform] as number[] | undefined;
          const rgb = val || (p.default as number[]);
          const hex = rgbToHex(rgb[0], rgb[1], rgb[2]);
          return (
            <div key={p.uniform} className="mb-2">
              <div className="flex justify-between mb-0.5">
                <span>{p.name}</span>
                <span className="text-white/30">{hex}</span>
              </div>
              <input
                type="color"
                value={hex}
                aria-label={p.name}
                onChange={(e) => onChange(p.uniform, hexToRgb(e.target.value))}
                className="w-full h-5 cursor-pointer bg-transparent border-0"
              />
            </div>
          );
        }

        const val =
          typeof values[p.uniform] === "number"
            ? (values[p.uniform] as number)
            : (p.default as number);
        const min = p.min ?? 0;
        const max = p.max ?? 2;
        const step = p.step ?? 0.01;

        return (
          <div key={p.uniform} className="mb-2">
            <div className="flex justify-between mb-0.5">
              <span>{p.name}</span>
              <span className="text-white/30">{val.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={min}
              max={max}
              step={step}
              value={val}
              aria-label={p.name}
              onChange={(e) => onChange(p.uniform, parseFloat(e.target.value))}
              className="w-full h-1 appearance-none bg-white/10 rounded cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-2 [&::-webkit-slider-thumb]:h-2 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white/60"
            />
          </div>
        );
      })}
      <div className="text-white/20 text-center mt-2 pt-2 border-t border-white/10">
        ⌘ + . to toggle
      </div>
    </div>
  );
}
