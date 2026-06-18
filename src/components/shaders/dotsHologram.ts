export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.5;
const vec3 background = vec3(0.01, 0.01, 0.02);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;
const vec3 wireCol = vec3(0.4, 0.5, 0.6);
const vec3 baseCol = vec3(0.8, 0.2, 0.15);
const vec3 pyramidCol = vec3(0.2, 0.8, 0.7);
const vec3 beamCol = vec3(0.9, 0.95, 1.0);

float hologramHeight(float x, float z, float t, float amp, float ps) {
  float cx = 0.0;
  float cz = 3.5;
  float lx = (x - cx) * ps;
  float lz = (z - cz) * ps;
  float ax = abs(lx);
  float az = abs(lz);

  float h = 0.0;

  // --- Wireframe cube outline ---
  float cubeSize = 2.0;
  float wireThick = 0.06;
  // Edges along X (at corners of Z face)
  float edgeXtop = step(az, cubeSize + wireThick) * smoothstep(wireThick, 0.0, abs(az - cubeSize));
  float edgeXbot = step(ax, cubeSize + wireThick) * smoothstep(wireThick, 0.0, abs(ax - cubeSize));
  float cubeWire = max(edgeXtop, edgeXbot);
  // Only show cube as faint outline
  h += cubeWire * 0.12;

  // Corner dots of the cube
  float cornerDist = length(vec2(ax - cubeSize, az - cubeSize));
  h += exp(-cornerDist * cornerDist * 30.0) * 0.2;

  // --- Glowing base platform ---
  float baseSize = 1.8;
  float inBase = step(ax, baseSize) * step(az, baseSize);
  float baseEdge = smoothstep(baseSize, baseSize - 0.15, ax) * smoothstep(baseSize, baseSize - 0.15, az);
  // Grid on the base
  float baseGrid = 0.0;
  float bgSpace = 0.3;
  baseGrid = smoothstep(0.03, 0.01, abs(mod(lx + bgSpace * 0.5, bgSpace) - bgSpace * 0.5));
  baseGrid = max(baseGrid, smoothstep(0.03, 0.01, abs(mod(lz + bgSpace * 0.5, bgSpace) - bgSpace * 0.5)));
  baseGrid *= inBase;
  // Base platform height
  float basePlatform = inBase * baseEdge * 0.15 + baseGrid * 0.08;
  // Red glow on base
  h += basePlatform;

  // --- Pyramid rising from the base ---
  float maxDist = max(ax, az); // Chebyshev distance = square pyramid
  float pyramidSlope = 1.2;
  float pyramidH = max(0.0, 1.0 - maxDist / pyramidSlope);
  pyramidH = pyramidH * pyramidH; // sharpen the peak
  // Only inside base area
  pyramidH *= step(maxDist, pyramidSlope);
  // Pulsing height
  float pyramidPulse = 0.8 + 0.2 * sin(t * 1.0);
  h += pyramidH * 0.6 * pyramidPulse;

  // Horizontal scan lines on the pyramid (holographic effect)
  float scanLines = sin(pyramidH * 40.0 - t * 3.0) * 0.5 + 0.5;
  scanLines = pow(scanLines, 3.0);
  h += scanLines * pyramidH * 0.1;

  // --- Light beam shooting upward from the peak ---
  float beamDist = length(vec2(lx, lz));
  float beam = exp(-beamDist * beamDist * 8.0) * 0.3;
  // Beam flickers
  beam *= 0.7 + 0.3 * sin(t * 4.0 + beamDist * 5.0);
  h += beam;

  // --- Orbiting ring around the beam (at the top) ---
  float ringR = 0.6;
  float ringDist = abs(beamDist - ringR);
  float ring = exp(-ringDist * ringDist * 80.0) * 0.2;
  // Ring rotates — slight wobble based on angle
  float angle = atan(lz, lx);
  ring *= 0.7 + 0.3 * sin(angle * 2.0 + t * 2.0);
  h += ring;

  // --- Dashed diagonal lines from corners to pyramid (projection lines) ---
  float diag1 = abs(lx - lz);
  float diag2 = abs(lx + lz);
  float diagLine = smoothstep(0.05, 0.02, min(diag1, diag2));
  // Only between base edge and cube edge
  diagLine *= smoothstep(baseSize * 0.8, baseSize, maxDist) * smoothstep(cubeSize, cubeSize * 0.8, maxDist);
  // Dashed
  float dash = step(0.5, fract(maxDist * 3.0 + t * 0.5));
  h += diagLine * dash * 0.08;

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
      float Y = hologramHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.25;

      float crest = clamp(Y / (0.25 * max(amplitude, 0.01)), 0.0, 1.0);

      // Determine zone for coloring
      float lx = (cellX - 0.0) * patternScale;
      float lz = (cellZ - 3.5) * patternScale;
      float ax = abs(lx);
      float az = abs(lz);
      float maxD = max(ax, az);

      // Base: red/warm, Pyramid: cyan/teal, Wireframe: cool white, Beam: bright white
      vec3 dotColor;
      float pyramidZone = max(0.0, 1.0 - maxD / 1.2);
      float baseZone = step(maxD, 1.8) * step(pyramidZone, 0.1);
      float beamZone = exp(-length(vec2(lx, lz)) * length(vec2(lx, lz)) * 3.0);

      dotColor = wireCol;
      dotColor = mix(dotColor, baseCol, baseZone * 0.7);
      dotColor = mix(dotColor, pyramidCol, pyramidZone * 0.8);
      dotColor = mix(dotColor, beamCol, beamZone * 0.5);

      float highlight = 0.2 + 1.3 * crest;
      float intensity = (mask + halo) * depth * highlight * horizonFade * subPxFade;

      accum = max(accum, dotColor * intensity * brightness);
    }
  }
  accum = min(accum * 1.3, vec3(1.0));

  vec2 vUV = (position - 0.5 * size) / size;
  float vig = clamp(1.0 - dot(vUV, vUV) * 0.4 * vignette, 0.0, 1.0);
  accum *= vig;

  vec3 col = mix(background, accum, clamp(length(accum) * 2.0, 0.0, 1.0));
  gl_FragColor = composite(col);
}
`;
