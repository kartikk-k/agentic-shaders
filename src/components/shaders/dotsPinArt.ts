export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.3;
const vec3 background = vec3(0.01, 0.01, 0.015);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;
const vec3 darkPin = vec3(0.06, 0.06, 0.08);
const vec3 midPin = vec3(0.25, 0.25, 0.3);
const vec3 brightPin = vec3(0.6, 0.6, 0.65);
const vec3 highlight = vec3(0.9, 0.9, 0.95);

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float pinArtHeight(float x, float z, float t, float amp, float ps) {
  // Large morphing blobs pressing into the pin surface
  float h = 0.0;

  // Blob 1 — big central shape
  float cx1 = sin(t * 0.2) * 2.0;
  float cz1 = 3.5 + cos(t * 0.15) * 1.5;
  float d1 = length(vec2((x - cx1) * ps, (z - cz1) * ps));
  h += exp(-d1 * d1 * 0.12) * 0.8;

  // Blob 2
  float cx2 = cos(t * 0.25 + 2.0) * 2.0;
  float cz2 = 3.0 + sin(t * 0.18 + 1.0) * 1.5;
  float d2 = length(vec2((x - cx2) * ps, (z - cz2) * ps));
  h += exp(-d2 * d2 * 0.15) * 0.6;

  // Blob 3
  float cx3 = sin(t * 0.3 + 4.0) * 1.5;
  float cz3 = 3.5 + cos(t * 0.22 + 3.0) * 1.0;
  float d3 = length(vec2((x - cx3) * ps, (z - cz3) * ps));
  h += exp(-d3 * d3 * 0.18) * 0.5;

  // Slight per-pin noise for metallic texture
  float pinNoise = hash(vec2(floor(x * 6.0 * ps), floor(z * 6.0 * ps))) * 0.03;

  h = max(h, pinNoise);

  // Side lighting
  float sideLight = clamp(x * ps * 0.12 + 0.5, 0.3, 1.0);
  h *= sideLight;

  h *= 0.15;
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
  float yampBound = max(0.22 * dampEst * amplitude, 0.03);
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
      float Y = pinArtHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;
      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.2;
      float crest = clamp(Y / (0.22 * max(amplitude, 0.01)), 0.0, 1.0);

      vec3 dotColor;
      if (crest < 0.15) { dotColor = mix(darkPin, midPin, crest / 0.15); }
      else if (crest < 0.5) { dotColor = mix(midPin, brightPin, (crest - 0.15) / 0.35); }
      else { dotColor = mix(brightPin, highlight, (crest - 0.5) / 0.5); }

      float hl = 0.2 + 1.0 * crest;
      float intensity = (mask + halo) * depth * hl * horizonFade * subPxFade;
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
