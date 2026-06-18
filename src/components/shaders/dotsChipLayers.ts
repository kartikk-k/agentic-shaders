export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.4;
const vec3 background = vec3(0.008, 0.01, 0.015);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;
const vec3 chipDark = vec3(0.04, 0.08, 0.12);
const vec3 chipMid = vec3(0.12, 0.25, 0.35);
const vec3 chipLight = vec3(0.4, 0.6, 0.7);
const vec3 chipWhite = vec3(0.8, 0.9, 0.95);

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float chipLayersHeight(float x, float z, float t, float amp, float ps) {
  // Chip footprint — centered rectangular area
  float cx = 0.0;
  float cz = 3.5;
  float chipW = 5.0 / ps;
  float chipD = 5.0 / ps;
  float dx = abs(x - cx);
  float dz = abs(z - cz);
  float inChip = step(dx, chipW * 0.5) * step(dz, chipD * 0.5);

  // 4 stacked layers at different fixed heights
  // Each layer has a different pattern
  float h = 0.0;
  float lx = (x - cx) * ps;
  float lz = (z - cz) * ps;

  // Layer 0 (bottom): substrate — solid platform with edge bevel
  float layer0 = inChip * 0.15;
  float edgeFade = smoothstep(chipW * 0.5 * ps, chipW * 0.5 * ps - 0.3, abs(lx))
                 * smoothstep(chipD * 0.5 * ps, chipD * 0.5 * ps - 0.3, abs(lz));
  layer0 *= edgeFade;

  // Layer 1: grid pattern — fine circuit traces
  float gridSpacing = 0.4;
  float traceX = smoothstep(0.03, 0.01, abs(mod(lx, gridSpacing) - gridSpacing * 0.5));
  float traceZ = smoothstep(0.03, 0.01, abs(mod(lz, gridSpacing) - gridSpacing * 0.5));
  float grid = max(traceX, traceZ) * inChip * edgeFade;
  float layer1 = grid * 0.3;

  // Layer 2: larger blocks — logic units
  float blockSize = 0.5;
  float bx = floor(lx / blockSize + 0.5);
  float bz = floor(lz / blockSize + 0.5);
  float blockId = hash(vec2(bx, bz));
  float localBx = abs(lx - bx * blockSize);
  float localBz = abs(lz - bz * blockSize);
  float inBlock = step(localBx, blockSize * 0.35) * step(localBz, blockSize * 0.35);
  float blockEdge = smoothstep(blockSize * 0.35, blockSize * 0.3, localBx)
                  * smoothstep(blockSize * 0.35, blockSize * 0.3, localBz);
  float blockOutline = inBlock - inBlock * blockEdge * 0.5;
  // Only ~60% of blocks present
  blockOutline *= step(0.35, blockId) * inChip * edgeFade;
  float layer2 = blockOutline * 0.45;

  // Layer 3 (top): central processor die — smaller square
  float dieW = 1.0;
  float inDie = step(abs(lx), dieW * 0.5) * step(abs(lz), dieW * 0.5);
  float dieEdge = smoothstep(dieW * 0.5, dieW * 0.5 - 0.08, abs(lx))
                * smoothstep(dieW * 0.5, dieW * 0.5 - 0.08, abs(lz));
  // Fine pattern inside die
  float dieGrid = smoothstep(0.015, 0.005, abs(mod(lx, 0.1) - 0.05));
  dieGrid = max(dieGrid, smoothstep(0.015, 0.005, abs(mod(lz, 0.1) - 0.05)));
  float layer3 = (inDie * 0.3 + dieGrid * inDie * 0.15) * dieEdge * inChip * 0.6;

  // Stack with animated separation — layers breathe apart and together
  float spread = 1.0 + 0.3 * sin(t * 0.4);
  h = layer0 + layer1 * (1.0 + 0.3 * spread) + layer2 * (1.0 + 0.7 * spread) + layer3 * (1.0 + 1.1 * spread);

  // Scanning highlight beam that sweeps across the chip
  float scanX = sin(t * 0.6) * chipW * 0.4 * ps;
  float scanLine = exp(-pow((lx - scanX) * 3.0, 2.0)) * inChip * edgeFade * 0.25;
  h += scanLine;

  // Pulsing data flow along traces
  float dataFlow = sin(lx * 15.0 - t * 4.0) * 0.5 + 0.5;
  dataFlow *= sin(lz * 12.0 + t * 3.0) * 0.5 + 0.5;
  h += dataFlow * grid * 0.15;

  // Inter-layer glow pulses
  float interGlow = inChip * edgeFade * 0.05 * (0.5 + 0.5 * sin(t * 1.2 + lz * 2.0));
  h += interGlow;

  h *= 0.14;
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
      float Y = chipLayersHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.25;

      float crest = clamp(Y / (0.25 * max(amplitude, 0.01)), 0.0, 1.0);

      // Glass/crystal palette: dark teal → light cyan → white
      vec3 dark = chipDark;
      vec3 mid = chipMid;
      vec3 light = chipLight;
      vec3 white = chipWhite;

      vec3 dotColor;
      if (crest < 0.15) {
        dotColor = mix(dark, mid, crest / 0.15);
      } else if (crest < 0.5) {
        dotColor = mix(mid, light, (crest - 0.15) / 0.35);
      } else {
        dotColor = mix(light, white, (crest - 0.5) / 0.5);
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
