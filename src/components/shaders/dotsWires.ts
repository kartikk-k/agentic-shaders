export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.4;
const vec3 background = vec3(0.01, 0.01, 0.02);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;
const vec3 dimColor = vec3(0.06, 0.08, 0.12);
const vec3 cyanColor = vec3(0.1, 0.6, 0.7);
const vec3 whiteColor = vec3(0.85, 0.9, 0.95);

float wirePath(float z, float t, float ps, float fi) {
  float freq = 0.4 + fi * 0.35;
  float wAmp = 2.0 + fi * 1.0;
  float phase = fi * 3.0 + t * (0.12 + fi * 0.06);
  return sin(z * freq * ps * 0.3 + phase) * wAmp
       + sin(z * freq * ps * 0.65 + phase * 1.6 + 2.0) * wAmp * 0.3;
}

float wiresHeight(float x, float z, float t, float amp, float ps) {
  float xp = x * ps;

  // 3 wires — inlined for performance
  float d0 = abs(xp - wirePath(z, t, ps, 0.0));
  float d1 = abs(xp - wirePath(z, t, ps, 1.0));
  float d2 = abs(xp - wirePath(z, t, ps, 2.0));

  float wireWidth = 0.25;
  float w0 = exp(-d0 * d0 / (wireWidth * wireWidth)) * 0.8;
  float w1 = exp(-d1 * d1 / (wireWidth * wireWidth)) * 0.8;
  float w2 = exp(-d2 * d2 / (wireWidth * wireWidth)) * 0.8;

  float h = max(max(w0, w1), w2);

  h += sin(xp * 1.5 + t * 0.3) * sin(z * ps + t * 0.2) * 0.02;

  h *= 0.18;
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
      float Y = wiresHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;
      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.3;
      float crest = clamp(Y / (0.25 * max(amplitude, 0.01)), 0.0, 1.0);

      // 2-color: cyan wires, white highlights
      float xp = cellX * patternScale;
      float d0 = abs(xp - wirePath(cellZ, t, patternScale, 0.0));
      float d1 = abs(xp - wirePath(cellZ, t, patternScale, 1.0));
      float d2 = abs(xp - wirePath(cellZ, t, patternScale, 2.0));
      float minD = min(min(d0, d1), d2);
      float onWire = exp(-minD * minD * 6.0);

      vec3 dotColor = mix(dimColor, mix(cyanColor, whiteColor, crest * 0.5), onWire);

      float highlight = 0.2 + 1.2 * crest;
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
