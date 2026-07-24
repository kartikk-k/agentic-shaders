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
   * Wrap the currently rendered frame as an SVG document. A shader is raster
   * output, so the frame is embedded as a base64 PNG inside an <image>.
   * Returns null on failure.
   */
  captureSVG: () => string | null;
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
      captureSVG: () => {
        const canvas = canvasRef.current;
        if (!canvas) return null;
        const { width, height } = canvas;
        const dataUrl = canvas.toDataURL("image/png");
        return (
          `<svg xmlns="http://www.w3.org/2000/svg" ` +
          `width="${width}" height="${height}" ` +
          `viewBox="0 0 ${width} ${height}">` +
          `<image width="${width}" height="${height}" ` +
          `preserveAspectRatio="none" href="${dataUrl}"/>` +
          `</svg>`
        );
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
