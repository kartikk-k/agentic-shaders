# Agentic Shaders

86+ production-ready WebGL shaders as copy-paste React components. Every shader was generated and refined by AI agents.

Built with Next.js, TypeScript, and raw WebGL — no Three.js, no dependencies.

## What's inside

- **86 fragment shaders** across 7 categories — Dots 3D, Dots Flat, Effects, Loops, Plasma, Raymarched, Procedural
- **Copy as React component** — each shader exports as a self-contained component with props for every tweakable parameter
- **Live preview** with real-time controls (speed, brightness, colors, etc.)
- **Particle sphere demos** — 3D rotating sphere of dots and flag emojis, ported from SwiftUI/Metal

## Shader categories

| Category | Count | Description |
|----------|-------|-------------|
| Dots 3D | 29 | Perspective dot grids — ocean, mountains, helix, DNA, vortex, etc. |
| Dots Flat | 20 | 2D dot patterns — matrix, spiral, Conway, lightning, etc. |
| Loops | 20 | Seamless looping shapes — heart, infinity, flower, star, etc. |
| Effects | 4 | Fractal clouds, ink smoke, liquid chrome, starfield |
| Plasma | 5 | Solar, prism, spectrum, ember, lilac |
| Raymarched | 1 | Ice cubes |
| Procedural | 1 | Isometric city |

## Getting started

```bash
bun install
bun dev
```

Open [http://localhost:3000](http://localhost:3000) to browse shaders.

## Pages

| Route | Description |
|-------|-------------|
| `/` | Shader index — browse all shaders, copy code, open preview |
| `/shader` | Live shader preview with real-time parameter controls |
| `/sphere` | Rotating 3D particle sphere (Canvas 2D, 800 dots) |
| `/sphere-docs` | Rotating 3D flag emoji sphere (CSS 3D transforms, 160 flags) |
| `/sprite` | Orbiting emoji sprite demo |

## Using a shader in your project

Click **[copy code]** next to any shader on the home page. You get a complete React component:

```tsx
// Drop into your project — zero dependencies beyond React
import OceanShader from "./OceanShader";

// Default settings
<OceanShader />

// Custom settings
<OceanShader
  uniforms={{
    speed: 1.5,
    brightness: 1.0,
    tint: [0.6, 0.85, 1.0],
  }}
/>
```

Every `const float` and `const vec3` in the shader source is automatically exposed as a tweakable uniform prop.

## Tech stack

- **Next.js 16** (App Router)
- **React 19**
- **TypeScript**
- **Tailwind v4**
- **Raw WebGL** (no abstractions)
- **Canvas 2D** (particle demos)
- **CSS 3D transforms** (flag sphere)

## License

MIT
