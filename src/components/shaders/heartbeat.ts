export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.5;
const vec3 tint = vec3(1.0, 0.15, 0.25);
const vec3 background = vec3(0.03, 0.01, 0.02);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;

float heartbeatHeight(float x, float z, float t, float amp, float ps) {
  float wave = x * 2.0 * ps - t * 2.5;
  float phase = mod(wave, 6.2832);

  float ecg = 0.0;
  // P wave — gentle atrial bump
  ecg += 0.12 * exp(-pow((phase - 0.8) * 3.5, 2.0));
  // Q dip
  ecg += -0.15 * exp(-pow((phase - 2.0) * 8.0, 2.0));
  // R spike — the big one, very sharp
  ecg += 1.3 * exp(-pow((phase - 2.4) * 12.0, 2.0));
  // S dip
  ecg += -0.25 * exp(-pow((phase - 2.7) * 9.0, 2.0));
  // T wave — repolarization bump
  ecg += 0.3 * exp(-pow((phase - 3.8) * 2.8, 2.0));
  // U wave — tiny trailing bump
  ecg += 0.05 * exp(-pow((phase - 4.8) * 3.0, 2.0));

  // Rows of heartbeats phase-shifted in Z for a cascading wave front
  float zPhase = z * 0.6 * ps;
  float rowWave = x * 2.0 * ps - t * 2.5 + zPhase;
  float rowPhase = mod(rowWave, 6.2832);
  float rowEcg = 0.0;
  rowEcg += 0.12 * exp(-pow((rowPhase - 0.8) * 3.5, 2.0));
  rowEcg += -0.15 * exp(-pow((rowPhase - 2.0) * 8.0, 2.0));
  rowEcg += 1.3 * exp(-pow((rowPhase - 2.4) * 12.0, 2.0));
  rowEcg += -0.25 * exp(-pow((rowPhase - 2.7) * 9.0, 2.0));
  rowEcg += 0.3 * exp(-pow((rowPhase - 3.8) * 2.8, 2.0));
  rowEcg += 0.05 * exp(-pow((rowPhase - 4.8) * 3.0, 2.0));

  ecg = rowEcg;

  ecg *= 0.15;
  float damp = 1.0 - smoothstep(3.5, 9.0, z) * 0.85;
  return ecg * damp * amp;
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
      float Y = heartbeatHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.25;
      float crest = clamp(Y / (0.22 * max(amplitude, 0.01)) * 0.5 + 0.5, 0.0, 1.0);
      float highlight = 0.25 + 1.4 * crest;
      float intensity = (mask + halo) * depth * highlight * horizonFade * subPxFade;
      accum = max(accum, vec3(intensity));
    }
  }
  accum = min(accum * 1.3, vec3(1.0));

  vec2 vUV = (position - 0.5 * size) / size;
  float vig = clamp(1.0 - dot(vUV, vUV) * 0.6 * vignette, 0.0, 1.0);
  accum *= vig;

  vec3 fg = tint * brightness;
  vec3 col = mix(background, fg, accum);
  gl_FragColor = composite(col);
}
`;
