"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";

const VERTEX_SHADER = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

export interface ShaderCanvasHandle {
  /** Grab the currently rendered frame as a PNG blob. Resolves null on failure. */
  capturePNG: () => Promise<Blob | null>;
  /**
   * Convert the currently rendered frame into a real vector SVG. Every shader
   * here is a dot-matrix pattern, so the frame is resampled into a dot screen
   * of true <circle> elements — radius driven by brightness above the
   * background, fill taken from each dot's own color. The result scales and is
   * editable, unlike a raster embed. Returns null on failure.
   */
  captureSVG: (opts?: { includeBackground?: boolean }) => string | null;
}

interface ShaderCanvasProps {
  fragmentShader: string;
  uniforms?: Record<string, number | number[]>;
  ref?: Ref<ShaderCanvasHandle>;
}

export default function ShaderCanvas({
  fragmentShader,
  uniforms,
  ref,
}: ShaderCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useImperativeHandle(
    ref,
    () => ({
      capturePNG: () =>
        new Promise<Blob | null>((resolve) => {
          const canvas = canvasRef.current;
          if (!canvas) return resolve(null);
          canvas.toBlob((blob) => resolve(blob), "image/png");
        }),
      captureSVG: (opts) => {
        const canvas = canvasRef.current;
        if (!canvas) return null;
        const W = canvas.width;
        const H = canvas.height;
        if (!W || !H) return null;

        // Read the rendered pixels back through a 2D context.
        const off = document.createElement("canvas");
        off.width = W;
        off.height = H;
        const ctx = off.getContext("2d");
        if (!ctx) return null;
        ctx.drawImage(canvas, 0, 0);
        let pixels: Uint8ClampedArray;
        try {
          pixels = ctx.getImageData(0, 0, W, H).data;
        } catch {
          return null; // Tainted canvas — bail rather than throw.
        }

        const lum = (r: number, g: number, b: number) =>
          0.299 * r + 0.587 * g + 0.114 * b;

        // Dot grid: fixed vertical resolution, columns follow the aspect so
        // cells stay square in the output viewBox.
        const aspect = W / H;
        const rows = 64;
        const cols = Math.max(1, Math.round(rows * aspect));
        const cw = W / cols;
        const ch = H / rows;
        // Sample a handful of points per cell; enough to find the dot center.
        const stride = Math.max(1, Math.floor(Math.min(cw, ch) / 8));

        // Background estimate from the four corners.
        let bgR = 0;
        let bgG = 0;
        let bgB = 0;
        const corners = [
          [1, 1],
          [W - 2, 1],
          [1, H - 2],
          [W - 2, H - 2],
        ];
        for (const [cx, cy] of corners) {
          const i = (cy * W + cx) * 4;
          bgR += pixels[i];
          bgG += pixels[i + 1];
          bgB += pixels[i + 2];
        }
        bgR /= 4;
        bgG /= 4;
        bgB /= 4;
        const bgLum = lum(bgR, bgG, bgB);

        // Per-cell: brightest sample wins (the dot's own color), and track the
        // global peak so brightness maps to a full-size dot.
        type Cell = { x: number; y: number; l: number; c: string };
        const cells: Cell[] = [];
        let peak = bgLum;
        for (let jy = 0; jy < rows; jy++) {
          const y0 = Math.floor(jy * ch);
          const y1 = Math.min(H, Math.floor((jy + 1) * ch));
          for (let ix = 0; ix < cols; ix++) {
            const x0 = Math.floor(ix * cw);
            const x1 = Math.min(W, Math.floor((ix + 1) * cw));
            let bestL = -1;
            let br = 0;
            let bg2 = 0;
            let bb = 0;
            for (let y = y0; y < y1; y += stride) {
              for (let x = x0; x < x1; x += stride) {
                const i = (y * W + x) * 4;
                const r = pixels[i];
                const g = pixels[i + 1];
                const b = pixels[i + 2];
                const l = lum(r, g, b);
                if (l > bestL) {
                  bestL = l;
                  br = r;
                  bg2 = g;
                  bb = b;
                }
              }
            }
            if (bestL < 0) continue;
            if (bestL > peak) peak = bestL;
            cells.push({
              x: ix + 0.5,
              y: jy + 0.5,
              l: bestL,
              c: `#${((1 << 24) + (br << 16) + (bg2 << 8) + bb).toString(16).slice(1)}`,
            });
          }
        }

        const range = Math.max(1e-3, peak - bgLum);
        const parts: string[] = [];
        parts.push(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${cols}" height="${rows}" viewBox="0 0 ${cols} ${rows}" shape-rendering="geometricPrecision">`
        );
        const includeBackground = opts?.includeBackground !== false;
        if (includeBackground) {
          const bgHex = `#${((1 << 24) + (Math.round(bgR) << 16) + (Math.round(bgG) << 8) + Math.round(bgB)).toString(16).slice(1)}`;
          parts.push(`<rect width="${cols}" height="${rows}" fill="${bgHex}"/>`);
        }
        for (const cell of cells) {
          // Normalize brightness above background, ease it, map to dot area.
          let cov = (cell.l - bgLum) / range;
          cov = Math.min(1, Math.max(0, cov));
          cov = cov * cov * (3 - 2 * cov); // smoothstep
          if (cov < 0.05) continue;
          const radius = 0.5 * Math.sqrt(cov); // area-proportional, ≤ half a cell
          parts.push(
            `<circle cx="${cell.x.toFixed(3)}" cy="${cell.y.toFixed(3)}" r="${radius.toFixed(3)}" fill="${cell.c}"/>`
          );
        }
        parts.push(`</svg>`);
        return parts.join("");
      },
    }),
    []
  );
  const rafRef = useRef<number>(0);
  const uniformsRef = useRef(uniforms);
  uniformsRef.current = uniforms;

  useEffect(() => {
    const canvasEl = canvasRef.current;
    if (!canvasEl) return;

    const glCtx = canvasEl.getContext("webgl", {
      antialias: false,
      alpha: true,
      premultipliedAlpha: true,
      // Required so the drawing buffer can be read back via canvas.toBlob().
      preserveDrawingBuffer: true,
    });
    if (!glCtx) return;

    // Local aliases to satisfy TypeScript's closure narrowing
    const canvas: HTMLCanvasElement = canvasEl;
    const gl: WebGLRenderingContext = glCtx;

    // --- Compile shader ---
    function compile(type: number, source: string) {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.error(gl.getShaderInfoLog(s));
        gl.deleteShader(s);
        return null;
      }
      return s;
    }

    const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compile(gl.FRAGMENT_SHADER, fragmentShader);
    if (!vs || !fs) return;

    // --- Link program ---
    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(program));
      return;
    }
    gl.useProgram(program);

    // --- Fullscreen quad ---
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const aPos = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    // --- Standard uniform locations ---
    const uResolution = gl.getUniformLocation(program, "u_resolution");
    const uTime = gl.getUniformLocation(program, "u_time");

    // --- Resize handler ---
    function resize() {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    resize();
    window.addEventListener("resize", resize);

    // --- Render loop ---
    const startTime = performance.now();

    function render() {
      const elapsed = (performance.now() - startTime) / 1000;

      gl.uniform2f(uResolution, canvas.width, canvas.height);
      gl.uniform1f(uTime, elapsed);

      // Set custom uniforms
      const custom = uniformsRef.current;
      if (custom) {
        for (const [name, value] of Object.entries(custom)) {
          const loc = gl.getUniformLocation(program, name);
          if (!loc) continue;

          if (typeof value === "number") {
            gl.uniform1f(loc, value);
          } else if (Array.isArray(value)) {
            switch (value.length) {
              case 2:
                gl.uniform2f(loc, value[0], value[1]);
                break;
              case 3:
                gl.uniform3f(loc, value[0], value[1], value[2]);
                break;
              case 4:
                gl.uniform4f(loc, value[0], value[1], value[2], value[3]);
                break;
              default:
                gl.uniform1f(loc, value[0]);
            }
          }
        }
      }

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      rafRef.current = requestAnimationFrame(render);
    }

    rafRef.current = requestAnimationFrame(render);

    // --- Cleanup ---
    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener("resize", resize);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buffer);
    };
  }, [fragmentShader]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: "100%", height: "100%", display: "block" }}
    />
  );
}
