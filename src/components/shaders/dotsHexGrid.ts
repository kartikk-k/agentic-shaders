export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.5;
const vec3 background = vec3(0.005, 0.01, 0.025);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;
const vec3 darkBlue = vec3(0.02, 0.06, 0.15);
const vec3 cyan = vec3(0.1, 0.5, 0.8);
const vec3 brightCyan = vec3(0.3, 0.8, 1.0);
const vec3 white = vec3(0.7, 0.9, 1.0);

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

// Hexagonal grid: returns cell center and distance to nearest hex edge
// Hex size controls the radius
vec2 hexCenter(vec2 p, float hexSize) {
  vec2 s = vec2(hexSize * 1.7321, hexSize * 1.5); // sqrt(3), 1.5
  vec2 a = mod(p, s) - s * 0.5;
  vec2 b = mod(p - s * 0.5, s) - s * 0.5;
  vec2 g;
  if (dot(a, a) < dot(b, b)) {
    g = floor(p / s) * s + s * 0.5 - (s * 0.5 - a);
  } else {
    g = floor((p - s * 0.5) / s) * s + s;
  }
  // Snap to hex center
  float cx = floor(p.x / s.x + 0.5) * s.x;
  float cy = floor(p.y / s.y + 0.5) * s.y;
  // Check two candidate centers
  vec2 c1 = vec2(cx, cy);
  vec2 c2 = vec2(cx + s.x * 0.5, cy + s.y * 0.5);
  vec2 c3 = vec2(cx - s.x * 0.5, cy + s.y * 0.5);
  vec2 c4 = vec2(cx + s.x * 0.5, cy - s.y * 0.5);
  vec2 c5 = vec2(cx - s.x * 0.5, cy - s.y * 0.5);
  vec2 best = c1;
  float bd = length(p - c1);
  float d2 = length(p - c2); if (d2 < bd) { bd = d2; best = c2; }
  float d3 = length(p - c3); if (d3 < bd) { bd = d3; best = c3; }
  float d4 = length(p - c4); if (d4 < bd) { bd = d4; best = c4; }
  float d5 = length(p - c5); if (d5 < bd) { bd = d5; best = c5; }
  return best;
}

float hexDist(vec2 p) {
  p = abs(p);
  return max(p.x * 0.866025 + p.y * 0.5, p.y);
}

float hexGridHeight(float x, float z, float t, float amp, float ps) {
  float hexSize = 0.7 / ps;
  vec2 p = vec2(x, z);
  vec2 center = hexCenter(p, hexSize);
  vec2 local = p - center;

  float dist = hexDist(local);

  // Hex edge detection — bright outline
  float edge = smoothstep(hexSize * 0.48, hexSize * 0.42, dist)
             - smoothstep(hexSize * 0.42, hexSize * 0.36, dist);

  // Inside hex
  float inside = smoothstep(hexSize * 0.48, hexSize * 0.44, dist);

  // Per-hex properties
  float hexId = hash(center);

  // Height: some hexes raised, some flat, animated
  float baseH = hexId * 0.6;
  float pulse = sin(t * 1.0 + hexId * 20.0) * 0.5 + 0.5;

  // Propagating activation wave — hexes light up in a radial sweep
  float waveDist = length(center * ps) * 0.5;
  float wavePhase = mod(t * 0.8 - waveDist, 4.0);
  float waveActive = smoothstep(0.0, 0.5, wavePhase) * smoothstep(1.5, 0.5, wavePhase);

  float h = inside * (baseH * 0.4 + waveActive * 0.5 + pulse * 0.1);
  // Edge glow always visible but brighter when active
  h += edge * (0.25 + waveActive * 0.4);

  h *= 0.16;
  float damp = 1.0 - smoothstep(3.5, 9.0, z) * 0.85;
  return h * damp * amp;
}

// Transparent-background support: when transparentBg is enabled, the
// background is dropped and the effect is emitted with premultiplied alpha
// so it composites over whatever sits behind the canvas. When disabled this
// is a no-op and the original opaque output is preserved exactly.
vec4 composite(vec3 color) {
  if (transparentBg < 0.5) return vec4(color, 1.0);
  vec3 fg = max(color - background, 0.0);
  float a = clamp(max(max(fg.r, fg.g), fg.b), 0.0, 1.0);
  return vec4(fg, a);
}

void main() {
  vec2 size = u_resolution;
  vec2 position = gl_FragCoord.xy;
  position.y = size.y - position.y;

  vec2 uv = (position - 0.5 * size) / size.y;
  float t = u_time * speed;

  float yFromHorizon = uv.y - horizon;
  if (yFromHorizon < 0.002) {
    gl_FragColor = composite(background);
    return;
  }

  float gs = 0.034 / max(gridDensity, 0.01);
  float cellZmax = 9.1;
  float jMaxAbs = cellZmax / gs;

  float Z0 = 1.0 / yFromHorizon;
  float dampEst = 1.0 - smoothstep(3.5, 9.0, Z0 * 0.85) * 0.85;
  float yampBound = max(0.25 * dampEst * amplitude, 0.03);
  float Zlo = max(0.05, (1.0 - yampBound) / yFromHorizon);
  float Zhi = (1.0 + yampBound) / yFromHorizon;
  float fjMin = max(1.0, floor(Zlo / gs));
  float fjMax = min(jMaxAbs, ceil(Zhi / gs));

  vec3 accum = vec3(0.0);
  float halfSizeX = 0.5 * size.x;
  float halfSizeY = 0.5 * size.y;

  for (int j = 1; j <= 512; j++) {
    if (float(j) < fjMin) continue;
    if (float(j) > fjMax) break;

    float jf = float(j);
    float cellZ = jf * gs;
    float rawR = 4.4 / (1.0 + cellZ * 1.10);
    float pxR = max(rawR, 0.85) * dotSize;
    float horizCullThresh = pxR * 4.0 + 2.0;
    float haloScale = max(pxR * 1.7, 1.2);
    float subPxFade = smoothstep(0.4, 1.0, rawR);
    float depth = 1.0 / (1.0 + cellZ * 0.35 * depthFade);
    float invCellZ = 1.0 / cellZ;
    float pitchScreenX = gs * invCellZ * size.y;
    float iCenter = floor(uv.x * jf + 0.5);
    float iCenterScreenX = iCenter * pitchScreenX + halfSizeX;
    float iCenterCellX = iCenter * gs;

    for (int di = -1; di <= 1; di++) {
      float dotScreenX = iCenterScreenX + float(di) * pitchScreenX;
      if (abs(position.x - dotScreenX) > horizCullThresh) continue;

      float cellX = iCenterCellX + float(di) * gs;
      float Y = hexGridHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.3;

      float crest = clamp(Y / (0.25 * max(amplitude, 0.01)), 0.0, 1.0);

      // Color: dark blue base, bright cyan edges, white-blue peaks
      vec3 dotColor;
      if (crest < 0.2) {
        dotColor = mix(darkBlue, cyan, crest / 0.2);
      } else if (crest < 0.6) {
        dotColor = mix(cyan, brightCyan, (crest - 0.2) / 0.4);
      } else {
        dotColor = mix(brightCyan, white, (crest - 0.6) / 0.4);
      }

      float highlight = 0.2 + 1.3 * crest;
      float intensity = (mask + halo) * depth * highlight * horizonFade * subPxFade;

      accum = max(accum, dotColor * intensity * brightness);
    }
  }
  accum = min(accum * 1.2, vec3(1.0));

  vec2 vUV = (position - 0.5 * size) / size;
  float vig = clamp(1.0 - dot(vUV, vUV) * 0.5 * vignette, 0.0, 1.0);
  accum *= vig;

  vec3 col = mix(background, accum, clamp(length(accum) * 2.0, 0.0, 1.0));
  gl_FragColor = composite(col);
}
`;
