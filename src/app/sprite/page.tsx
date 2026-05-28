"use client";

import { useEffect, useRef, useCallback } from "react";

// --- Gradient color stops (same as original) ---
const GRADIENT_STOPS: [number, [number, number, number]][] = [
  [0, [26, 127, 93]],
  [Math.PI / 2, [52, 180, 140]],
  [Math.PI, [80, 200, 160]],
  [(3 * Math.PI) / 2, [40, 150, 115]],
  [2 * Math.PI, [26, 127, 93]],
];

function getColor(angle: number): [number, number, number] {
  const a = ((angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  let idx = 0;
  for (let i = GRADIENT_STOPS.length - 2; i >= 0; i--) {
    if (GRADIENT_STOPS[i][0] <= a) { idx = i; break; }
  }
  const [a0, c0] = GRADIENT_STOPS[idx];
  const [a1, c1] = GRADIENT_STOPS[idx + 1];
  const p = (a - a0) / (a1 - a0);
  return [
    c0[0] + (c1[0] - c0[0]) * p,
    c0[1] + (c1[1] - c0[1]) * p,
    c0[2] + (c1[2] - c0[2]) * p,
  ];
}

// --- Emoji icons (matching the original preview asset list) ---
const EMOJIS = [
  "\u{1F3A7}", "\u{1F45F}", "\u{1F576}", "\u{1F455}",
  "\u{1F3A9}", "\u{1F9E4}", "\u{1F454}", "\u{1F392}",
];
const CENTER_EMOJI = "\u{1F392}";

// --- Dot data ---
type Dot = {
  baseAngle: number;
  radius: number;
  size: number;
  ring: number;
  // Current position in container-local coords (before global rotation)
  x: number;
  y: number;
  // Original resting position
  origX: number;
  origY: number;
  // For physics collision
  physRadius: number;
  isDynamic: boolean;
  vx: number;
  vy: number;
  // Visual
  fillAlpha: number;
  currentScale: number;
};

type IconSlot = {
  dotIndex: number;
  emojiIdx: number;
  spriteAlpha: number;
};

// --- Animation phases (mirrors the SKAction sequence exactly) ---
type AnimPhase =
  | { type: "scaleUp"; elapsed: number }      // 0.2s: scale 1→4.4→4.0, show sprite, hide fill
  | { type: "hold"; elapsed: number }          // 1.0s: hold at scale 4.0, physics pushes dots
  | { type: "moveAndShrink"; elapsed: number } // 0.6s: dots move back, dot shrinks, sprite fades
  | { type: "settle"; elapsed: number }        // 0.6s: fill fades back in, wait for dots to settle
  | { type: "idle"; elapsed: number };          // brief pause before next icon

const NUM_DOTS = 23;
const NUM_RINGS = 4;
const BASE_SIZE = 300;
const ROTATION_DURATION = 10;

export default function OrbitingLogosPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<{
    dots: Dot[];
    icons: IconSlot[];
    containerRotation: number;
    nextIconIndex: number;
    phase: AnimPhase;
    showingDotIdx: number;
  } | null>(null);

  const init = useCallback(() => {
    const dots: Dot[] = [];
    const rings: { radius: number; size: number }[] = [];

    // generateCircles — same as original
    let dotSize = 4;
    for (let i = 0; i < NUM_RINGS; i++) {
      rings.push({ radius: 75 + i * 15, size: dotSize });
      dotSize += i === 0 ? 2 : i % 2 === 0 ? 3 : -1;
    }
    rings.reverse(); // outer ring first (index 0 = outermost)

    let angleOffset = 0;
    const step = Math.round(NUM_DOTS / EMOJIS.length);
    const iconDotIndices: number[] = [];

    for (let ring = 0; ring < rings.length; ring++) {
      for (let d = 0; d < NUM_DOTS; d++) {
        let angle = ((2 * Math.PI) / NUM_DOTS) * d + angleOffset;
        if (angle > 2 * Math.PI) angle -= 2 * Math.PI;

        const x = rings[ring].radius * Math.cos(angle);
        const y = rings[ring].radius * Math.sin(angle);

        dots.push({
          baseAngle: angle,
          radius: rings[ring].radius,
          size: rings[ring].size,
          ring,
          x, y,
          origX: x, origY: y,
          physRadius: rings[ring].size + 3, // circle.size + 3, same as original
          isDynamic: true,
          vx: 0, vy: 0,
          fillAlpha: 1,
          currentScale: 1,
        });

        if (ring === 0 && d % step === 0 && iconDotIndices.length < EMOJIS.length) {
          iconDotIndices.push(dots.length - 1);
        }
      }
      angleOffset += 0.4;
    }

    iconDotIndices.reverse(); // match original

    const icons: IconSlot[] = iconDotIndices.map((dotIndex, i) => ({
      dotIndex,
      emojiIdx: i,
      spriteAlpha: 0,
    }));

    stateRef.current = {
      dots,
      icons,
      containerRotation: 0,
      nextIconIndex: 0,
      phase: { type: "idle", elapsed: 0 },
      showingDotIdx: -1,
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    init();

    let raf = 0;
    let lastTime = performance.now();

    function render(now: number) {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const state = stateRef.current;
      if (!state || !ctx || !canvas) return;

      // --- Canvas setup ---
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const canvasSize = Math.min(w, h);
      const drawScale = canvasSize / BASE_SIZE;
      const cx = w / 2;
      const cy = h / 2;
      ctx.clearRect(0, 0, w, h);

      // --- Container rotation (continuous) ---
      state.containerRotation -= ((2 * Math.PI) / ROTATION_DURATION) * dt;

      // --- Animation state machine ---
      const phase = state.phase;
      phase.elapsed += dt;
      const iconSlot = state.icons[state.nextIconIndex];
      const activeDot = state.dots[iconSlot.dotIndex];

      if (phase.type === "idle") {
        if (phase.elapsed >= 0.3) {
          // Start scaleUp
          state.phase = { type: "scaleUp", elapsed: 0 };
          state.showingDotIdx = iconSlot.dotIndex;
          // Make the active dot static (heavy, immovable)
          activeDot.isDynamic = false;
          // Set its physics radius large (will grow with scale)
          activeDot.physRadius = 10; // base collider, will be multiplied by scale
        }
      } else if (phase.type === "scaleUp") {
        // 0→0.1s: scale to 4.4, 0.1→0.2s: scale to 4.0
        const t = phase.elapsed;
        if (t < 0.1) {
          activeDot.currentScale = 1 + (4.4 - 1) * (t / 0.1);
        } else if (t < 0.2) {
          activeDot.currentScale = 4.4 + (4.0 - 4.4) * ((t - 0.1) / 0.1);
        } else {
          activeDot.currentScale = 4.0;
        }
        // Immediately show sprite, hide dot fill
        activeDot.fillAlpha = 0;
        iconSlot.spriteAlpha = 1;

        if (t >= 0.2) {
          state.phase = { type: "hold", elapsed: 0 };
        }
      } else if (phase.type === "hold") {
        activeDot.currentScale = 4.0;
        activeDot.fillAlpha = 0;
        iconSlot.spriteAlpha = 1;

        if (phase.elapsed >= 1.0) {
          state.phase = { type: "moveAndShrink", elapsed: 0 };
        }
      } else if (phase.type === "moveAndShrink") {
        const t = phase.elapsed;

        // Dot shrinks: scale 4.0 → 1.0 over 0.6s with easeIn
        const shrinkT = Math.min(t / 0.6, 1);
        const eased = shrinkT * shrinkT; // easeIn quadratic
        activeDot.currentScale = 4.0 + (1.0 - 4.0) * eased;

        // Sprite fades: wait 0.35s then fade over 0.15s
        if (t < 0.35) {
          iconSlot.spriteAlpha = 1;
        } else if (t < 0.5) {
          iconSlot.spriteAlpha = 1 - (t - 0.35) / 0.15;
        } else {
          iconSlot.spriteAlpha = 0;
        }

        // Dot fill fades back in: starts at t=0.2, takes 0.25s (10 steps × 25ms)
        if (t >= 0.2 && t < 0.45) {
          activeDot.fillAlpha = (t - 0.2) / 0.25;
        } else if (t >= 0.45) {
          activeDot.fillAlpha = 1;
        }

        // All displaced dots move back to original positions over 0.6s with easeIn
        // (handled below in physics section via moveBack flag)

        if (t >= 0.6) {
          state.phase = { type: "settle", elapsed: 0 };
          activeDot.currentScale = 1;
          activeDot.isDynamic = true;
          activeDot.physRadius = activeDot.size + 3;
          activeDot.fillAlpha = 1;
          iconSlot.spriteAlpha = 0;
          state.showingDotIdx = -1;
        }
      } else if (phase.type === "settle") {
        if (phase.elapsed >= 0.6) {
          state.nextIconIndex = (state.nextIconIndex + 1) % state.icons.length;
          state.phase = { type: "idle", elapsed: 0 };
        }
      }

      // --- Physics: collision-based pushing ---
      // Active dot (when not dynamic) acts as a big static collider.
      // Dynamic dots collide with it and get pushed away.
      const isMovingBack = phase.type === "moveAndShrink" || phase.type === "settle";

      for (const dot of state.dots) {
        if (!dot.isDynamic) continue;

        if (isMovingBack) {
          // Animate back to original position over 0.6s with easeIn
          const moveT = Math.min(phase.elapsed / 0.6, 1);
          const eased = moveT * moveT;
          dot.x = dot.x + (dot.origX - dot.x) * eased * 0.15;
          dot.y = dot.y + (dot.origY - dot.y) * eased * 0.15;
          dot.vx = 0;
          dot.vy = 0;
          continue;
        }

        // Check collision with the active static dot
        if (state.showingDotIdx >= 0) {
          const staticDot = state.dots[state.showingDotIdx];
          if (dot === staticDot) continue;
          const staticR = staticDot.physRadius * staticDot.currentScale;
          const dynamicR = dot.physRadius;
          const dx = dot.x - staticDot.x;
          const dy = dot.y - staticDot.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const minDist = staticR + dynamicR;

          if (dist < minDist && dist > 0.01) {
            // Push the dynamic dot out so it doesn't overlap
            const overlap = minDist - dist;
            const nx = dx / dist;
            const ny = dy / dist;
            // Apply impulse proportional to overlap (simulates high density collision)
            dot.vx += nx * overlap * 8;
            dot.vy += ny * overlap * 8;
          }
        }

        // Damping
        dot.vx *= 0.92;
        dot.vy *= 0.92;
        dot.x += dot.vx * dt;
        dot.y += dot.vy * dt;
      }

      // --- Drawing ---
      // We draw in container-rotated space
      const rot = state.containerRotation;

      // Build icon lookup
      const iconDotMap = new Map<number, IconSlot>();
      for (const icon of state.icons) {
        iconDotMap.set(icon.dotIndex, icon);
      }

      // Draw dots (inner rings first = higher indices first since ring 0 is outermost)
      for (let i = state.dots.length - 1; i >= 0; i--) {
        const dot = state.dots[i];

        // Transform dot position by container rotation
        const cosR = Math.cos(rot);
        const sinR = Math.sin(rot);
        const worldX = dot.x * cosR - dot.y * sinR;
        const worldY = dot.x * sinR + dot.y * cosR;
        const screenX = cx + worldX * drawScale;
        const screenY = cy - worldY * drawScale;

        // World angle for gradient color
        const worldAngle = Math.atan2(worldY, worldX);
        const [r, g, b] = getColor(worldAngle);

        const iconInfo = iconDotMap.get(i);

        // Draw dot circle
        if (dot.fillAlpha > 0.01) {
          ctx.beginPath();
          ctx.arc(screenX, screenY, dot.size * dot.currentScale * drawScale, 0, 2 * Math.PI);
          ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${dot.fillAlpha})`;
          ctx.fill();
        }

        // Draw emoji icon (counter-rotated so it stays upright)
        if (iconInfo && iconInfo.spriteAlpha > 0.01) {
          const emoji = EMOJIS[iconInfo.emojiIdx];
          // cropNode starts at scale 0.25, then dot scales to 4.0
          // so effective icon size = maskRadius*2 * 0.25 * dotScale = 40*2*0.25 * scale = 20 * dotScale
          const fontSize = 5 * dot.currentScale * drawScale;

          ctx.save();
          ctx.globalAlpha = iconInfo.spriteAlpha;
          ctx.font = `${fontSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(emoji, screenX, screenY);
          ctx.restore();
        }
      }

      // Center emoji
      ctx.save();
      ctx.font = `${40 * drawScale}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(CENTER_EMOJI, cx, cy);
      ctx.restore();

      raf = requestAnimationFrame(render);
    }

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [init]);

  return (
    <div className="flex items-center justify-center min-h-screen bg-white">
      <canvas ref={canvasRef} className="w-[400px] h-[400px]" />
    </div>
  );
}
