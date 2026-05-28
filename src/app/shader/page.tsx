"use client";

import { useState, useMemo, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import ShaderCanvas from "./ShaderCanvas";
import ShaderControlPanel from "./ShaderControlPanel";
import { SHADERS } from "./shaders";
import { parseShader } from "./shaderParams";

function ShaderPageInner() {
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
  const [uniformOverrides, setUniformOverrides] = useState<
    Record<string, number | number[]>
  >({});

  const groups = useMemo(() => {
    const map = new Map<string, number[]>();
    SHADERS.forEach((s, i) => {
      const arr = map.get(s.group) || [];
      arr.push(i);
      map.set(s.group, arr);
    });
    return map;
  }, []);

  const parsed = useMemo(
    () => parseShader(SHADERS[active].shader),
    [active]
  );

  const uniforms = useMemo(() => {
    const u: Record<string, number | number[]> = { ...parsed.defaults };
    for (const [k, v] of Object.entries(uniformOverrides)) {
      u[k] = v;
    }
    return u;
  }, [parsed.defaults, uniformOverrides]);

  const handleChange = useCallback(
    (uniform: string, value: number | number[]) => {
      setUniformOverrides((prev) => ({ ...prev, [uniform]: value }));
    },
    []
  );

  const handleReset = useCallback(() => {
    setUniformOverrides({});
  }, []);

  const handleSetActive = useCallback((i: number) => {
    setActive(i);
    setUniformOverrides({});
  }, []);

  return (
    <div className="fixed inset-0 bg-[#050510]">
      <ShaderCanvas
        key={active}
        fragmentShader={parsed.source}
        uniforms={uniforms}
      />

      <div className="fixed top-4 left-4 right-4 z-10 flex flex-wrap gap-x-6 gap-y-3 font-mono text-[11px]">
        {Array.from(groups.entries()).map(([group, indices]) => (
          <div key={group} className="flex items-center gap-1.5">
            <span className="text-white/30 uppercase tracking-wider mr-1">
              {group}
            </span>
            {indices.map((i) => (
              <button
                key={i}
                onClick={() => handleSetActive(i)}
                className={`px-2 py-0.5 rounded-sm cursor-pointer transition-colors ${
                  active === i
                    ? "bg-white/20 text-white"
                    : "text-white/50 hover:text-white/80 hover:bg-white/5"
                }`}
              >
                {SHADERS[i].name}
              </button>
            ))}
          </div>
        ))}
      </div>

      {parsed.params.length > 0 && (
        <ShaderControlPanel
          params={parsed.params}
          values={uniforms}
          onChange={handleChange}
          onReset={handleReset}
        />
      )}

      <div className="fixed bottom-4 left-4 z-10 font-mono text-[11px] text-white/30">
        {SHADERS[active].group} / {SHADERS[active].name}
        <span className="ml-3 text-white/15">⌘. controls</span>
      </div>
    </div>
  );
}

export default function ShaderPage() {
  return (
    <Suspense>
      <ShaderPageInner />
    </Suspense>
  );
}
