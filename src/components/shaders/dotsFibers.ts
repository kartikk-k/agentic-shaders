export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.5;
const vec3 background = vec3(0.008, 0.008, 0.015);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;
const vec3 dark = vec3(0.08, 0.09, 0.12);
const vec3 steel = vec3(0.25, 0.28, 0.35);
const vec3 edgeLight = vec3(0.6, 0.7, 0.85);
const vec3 sparkle = vec3(0.95, 0.95, 1.0);

float fiberDist(float x, float z, float t, float ps, float fi) {
  float freq1 = 0.5 + fi * 0.18;
  float freq2 = 0.8 + fi * 0.22;
  float amp1 = 1.8 + sin(fi * 1.7) * 0.8;
  float amp2 = 0.6 + cos(fi * 2.3) * 0.3;
  float phase = fi * 1.2 + t * (0.2 + fi * 0.05);
  float pathX = sin(z * freq1 * ps * 0.3 + phase) * amp1
              + sin(z * freq2 * ps * 0.5 + phase * 1.4 + 2.0) * amp2;
  return abs(x * ps - pathX);
}

float fibersHeight(float x, float z, float t, float amp, float ps) {
  float h = 0.0;
  // 3 thick fibers — inlined, no loop
  float tubeR = 0.6;

  float d0 = fiberDist(x, z, t, ps, 0.0);
  float d1 = fiberDist(x, z, t, ps, 1.0);
  float d2 = fiberDist(x, z, t, ps, 2.0);

  // Tube profiles
  float t0 = d0 < tubeR ? sqrt(1.0 - (d0/tubeR)*(d0/tubeR)) * 0.8 : 0.0;
  float t1 = d1 < tubeR ? sqrt(1.0 - (d1/tubeR)*(d1/tubeR)) * 0.8 : 0.0;
  float t2 = d2 < tubeR ? sqrt(1.0 - (d2/tubeR)*(d2/tubeR)) * 0.8 : 0.0;

  // Edge highlights
  float e0 = exp(-pow((d0 - tubeR * 0.85) * 5.0, 2.0)) * 0.4;
  float e1 = exp(-pow((d1 - tubeR * 0.85) * 5.0, 2.0)) * 0.4;
  float e2 = exp(-pow((d2 - tubeR * 0.85) * 5.0, 2.0)) * 0.4;

  // Sparkles
  float onF0 = exp(-d0*d0/(tubeR*tubeR*4.0));
  float onF1 = exp(-d1*d1/(tubeR*tubeR*4.0));
  float onF2 = exp(-d2*d2/(tubeR*tubeR*4.0));
  float sp0 = pow(max(sin(z*ps*2.0 - t*3.0), 0.0), 16.0) * onF0 * 0.5;
  float sp1 = pow(max(sin(z*ps*2.0 - t*4.5 + 7.0), 0.0), 16.0) * onF1 * 0.5;
  float sp2 = pow(max(sin(z*ps*2.0 - t*6.0 + 14.0), 0.0), 16.0) * onF2 * 0.5;

  h = max(max(t0 + e0 + sp0, t1 + e1 + sp1), t2 + e2 + sp2);

  h *= 0.17;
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
  float yampBound = max(0.28 * dampEst * amplitude, 0.03);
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
      float Y = fibersHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;
      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.3;
      float crest = clamp(Y / (0.28 * max(amplitude, 0.01)), 0.0, 1.0);

      vec3 dotColor;
      if (crest < 0.3) { dotColor = mix(dark, steel, crest / 0.3); }
      else if (crest < 0.65) { dotColor = mix(steel, edgeLight, (crest - 0.3) / 0.35); }
      else { dotColor = mix(edgeLight, sparkle, (crest - 0.65) / 0.35); }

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
