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
const vec3 slabColor = vec3(0.47, 0.67, 0.91);
const vec3 brightColor = vec3(0.61, 0.71, 0.83);
const vec3 wireColor = vec3(0.15, 0.4, 0.7);

float hash(float n) { return fract(sin(n) * 43758.5453); }

float equalizerHeight(float x, float z, float t, float amp, float ps) {
  // Quantize X into discrete vertical slabs (like equalizer bars)
  float slabWidth = 0.18 / ps;
  float slabGap = 0.04 / ps;
  float slabPitch = slabWidth + slabGap;

  float slabIdx = floor(x / slabPitch + 0.5);
  float localX = abs(x - slabIdx * slabPitch);

  // Inside slab check
  float inSlab = smoothstep(slabWidth * 0.5, slabWidth * 0.5 - 0.02, localX);

  // Waveform: the slab heights follow a signal that varies along X and time
  float si = slabIdx * slabPitch * ps;

  // Multi-frequency signal (like audio spectrum)
  float signal = 0.0;
  signal += sin(si * 1.5 + t * 2.0) * 0.3;
  signal += sin(si * 3.0 - t * 1.5) * 0.25;
  signal += sin(si * 0.7 + t * 0.8) * 0.2;
  signal += sin(si * 5.0 + t * 3.5) * 0.12;
  signal += sin(si * 8.0 - t * 2.5) * 0.08;

  // Rectify — bars only go up (like abs of audio)
  float barHeight = abs(signal);

  // Add some per-slab randomness for texture
  float slabRand = hash(slabIdx * 7.3);
  barHeight += slabRand * 0.05;

  // Z-depth behavior: multiple rows of bars with slight phase offset
  float rowSpacing = 0.8 / ps;
  float rowIdx = floor(z / rowSpacing + 0.5);
  float localZ = abs(z - rowIdx * rowSpacing);
  float inRow = smoothstep(rowSpacing * 0.4, rowSpacing * 0.35, localZ);

  // Phase shift per row — creates the cascading wave effect
  float rowPhase = rowIdx * 0.4;
  float rowSignal = 0.0;
  rowSignal += sin(si * 1.5 + t * 2.0 + rowPhase) * 0.3;
  rowSignal += sin(si * 3.0 - t * 1.5 + rowPhase) * 0.25;
  rowSignal += sin(si * 0.7 + t * 0.8 + rowPhase) * 0.2;
  rowSignal += sin(si * 5.0 + t * 3.5 + rowPhase) * 0.12;
  barHeight = abs(rowSignal) + slabRand * 0.05;

  float h = inSlab * inRow * barHeight;

  // Faint grid lines on the ground — wireframe effect
  float gridLineX = smoothstep(0.03, 0.01, localX) * 0.04;
  float gridLineZ = smoothstep(0.03, 0.01, localZ) * 0.04;
  float grid = max(gridLineX, gridLineZ);

  h = max(h, grid);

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
      float Y = equalizerHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.25;

      float crest = clamp(Y / (0.28 * max(amplitude, 0.01)), 0.0, 1.0);

      vec3 dotColor;
      if (crest > 0.15) {
        dotColor = mix(slabColor, brightColor, (crest - 0.15) / 0.85);
      } else {
        dotColor = mix(wireColor * 0.5, slabColor, crest / 0.15);
      }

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
