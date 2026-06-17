export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.3;
const vec3 tint = vec3(0.3, 1.0, 0.9);
const vec3 background = vec3(0.02, 0.02, 0.04);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;

float hash(float n) { return fract(sin(n) * 43758.5453); }

float glitchHeight(float x, float z, float t, float amp, float ps) {
  // Glitch: rows snap between heights at random intervals
  float rowId = floor(z * 3.0 * ps);
  float colId = floor(x * 2.0 * ps);

  // Time quantized per row — each row glitches at its own rate
  float rate = 1.5 + hash(rowId * 17.3) * 3.0;
  float tq = floor(t * rate) / rate;

  // Random height per (row, time) pair
  float h1 = hash(rowId * 7.1 + tq * 13.7) * 2.0 - 1.0;
  // Column-based sub-glitch: some columns spike differently
  float colGlitch = step(0.85, hash(colId * 3.3 + tq * 9.1)) * (hash(colId * 11.1 + tq * 5.3) * 2.0 - 1.0) * 1.5;

  float h = (h1 * 0.6 + colGlitch * 0.4);

  // Smooth between glitch frames slightly for less jarring look
  float tFrac = fract(t * rate);
  float nextH = hash(rowId * 7.1 + (tq + 1.0 / rate) * 13.7) * 2.0 - 1.0;
  float blend = smoothstep(0.0, 0.15, tFrac); // fast snap
  h = mix(h, h * 0.5 + nextH * 0.5, blend * 0.3);

  h *= 0.12;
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
  float yampBound = max(0.18 * dampEst * amplitude, 0.03);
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
      float Y = glitchHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.25;
      float crest = clamp(abs(Y) / (0.18 * max(amplitude, 0.01)), 0.0, 1.0);
      float highlight = 0.35 + 0.9 * crest;
      float intensity = (mask + halo) * depth * highlight * horizonFade * subPxFade;
      accum = max(accum, vec3(intensity));
    }
  }
  accum = min(accum * 1.2, vec3(1.0));

  vec2 vUV = (position - 0.5 * size) / size;
  float vig = clamp(1.0 - dot(vUV, vUV) * 0.5 * vignette, 0.0, 1.0);
  accum *= vig;

  // Slight RGB split for glitch feel
  vec3 fg = tint * brightness;
  vec3 col = mix(background, fg, accum);
  gl_FragColor = composite(col);
}
`;
