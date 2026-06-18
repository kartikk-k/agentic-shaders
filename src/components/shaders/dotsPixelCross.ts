export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.4;
const vec3 background = vec3(0.02, 0.01, 0.06);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;
const vec3 coldColor = vec3(0.3, 0.2, 0.9);
const vec3 midColor = vec3(0.5, 0.4, 1.0);
const vec3 hotColor = vec3(0.85, 0.8, 1.0);

float hash(float n) { return fract(sin(n) * 43758.5453); }

float pixelCrossHeight(float x, float z, float t, float amp, float ps) {
  // Quantize to blocky pixels
  float blockSize = 0.45 / ps;
  float bx = floor(x / blockSize + 0.5) * blockSize;
  float bz = floor(z / blockSize + 0.5) * blockSize;

  // Cross shape centered around x=0, z=3.5
  float cx = 0.0;
  float cz = 3.5;
  float dx = abs(bx - cx);
  float dz = abs(bz - cz);

  // Vertical bar (narrow in X, tall in Z)
  float vBar = step(dx, blockSize * 2.5) * step(dz, blockSize * 8.0);
  // Horizontal bar (wide in X, narrow in Z)
  float hBar = step(dx, blockSize * 7.0) * step(dz, blockSize * 2.5);

  float cross = max(vBar, hBar);

  // Height varies per block — taller near center, with pixelated noise
  float centerDist = length(vec2(bx - cx, bz - cz));
  float baseH = cross * (1.0 - centerDist * 0.08);

  // Per-block glitch: some blocks pulse higher
  float blockId = hash(bx * 13.7 + bz * 7.3);
  float glitchTime = floor(t * 3.0 + blockId * 10.0);
  float glitch = hash(glitchTime * 3.1 + blockId * 17.0);
  float glitchBoost = step(0.7, glitch) * 0.4;

  // Breathing pulse
  float pulse = 0.85 + 0.15 * sin(t * 1.2 + centerDist * 0.5);

  float h = baseH * pulse + cross * glitchBoost;

  // Subtle ambient wave on non-cross areas
  float ambient = (1.0 - cross) * sin(x * 2.0 * ps + t * 0.5) * sin(z * 1.5 * ps + t * 0.3) * 0.06;

  h = h * 0.16 + ambient;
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
      float Y = pixelCrossHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.25;

      // Color: purple/blue base, white-hot toward center of cross
      float crest = clamp(Y / (0.25 * max(amplitude, 0.01)), 0.0, 1.0);

      // Chromatic: shift color based on height
      vec3 dotColor;
      if (crest < 0.4) {
        dotColor = mix(coldColor, midColor, crest / 0.4);
      } else {
        dotColor = mix(midColor, hotColor, (crest - 0.4) / 0.6);
      }

      float highlight = 0.3 + 1.2 * crest;
      float intensity = (mask + halo) * depth * highlight * horizonFade * subPxFade;

      accum = max(accum, dotColor * intensity * brightness);
    }
  }
  accum = min(accum * 1.3, vec3(1.0));

  vec2 vUV = (position - 0.5 * size) / size;
  float vig = clamp(1.0 - dot(vUV, vUV) * 0.6 * vignette, 0.0, 1.0);
  accum *= vig;

  vec3 col = mix(background, accum, clamp(length(accum) * 2.0, 0.0, 1.0));
  gl_FragColor = composite(col);
}
`;
