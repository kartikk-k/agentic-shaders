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
const vec3 prismBase = vec3(0.7, 0.8, 1.0);
const vec3 prismHighlight = vec3(1.0, 0.95, 0.85);

float hash(float n) { return fract(sin(n) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float crystalHeight(float x, float z, float t, float amp, float ps) {
  float h = 0.0;

  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float cx = sin(fi * 2.1 + t * 0.15) * 3.0 + cos(fi * 0.7) * 1.5;
    float cz = 2.0 + fi * 1.4 + sin(fi * 1.3 + t * 0.1) * 0.5;

    float dx = (x - cx) * ps;
    float dz = (z - cz) * ps;

    float panelW = 0.6 + hash(fi * 7.0) * 0.4;
    float panelH = 0.4 + hash(fi * 13.0) * 0.3;

    float angle = fi * 0.3 + t * 0.05;
    float rx = dx * cos(angle) - dz * sin(angle);
    float rz = dx * sin(angle) + dz * cos(angle);

    float inPanel = step(abs(rx), panelW) * step(abs(rz), panelH);

    float panelHeight = 0.4 + fi * 0.15 + sin(t * 0.5 + fi * 1.7) * 0.1;

    float edgeX = smoothstep(panelW, panelW * 0.7, abs(rx));
    float edgeZ = smoothstep(panelH, panelH * 0.7, abs(rz));
    float interior = edgeX * edgeZ;
    float edge = inPanel * (1.0 - interior * 0.5);

    h += inPanel * panelHeight * edge;
  }

  float sparkleGrid = 1.5;
  float sx = floor(x * sparkleGrid * ps);
  float sz = floor(z * sparkleGrid * ps);
  float sparkleH = hash2(vec2(sx, sz));
  float sparkleTime = hash2(vec2(sx + 100.0, sz + 200.0));
  float sparkle = step(0.94, sparkleH) * pow(sin(t * 3.0 + sparkleTime * 50.0) * 0.5 + 0.5, 8.0);
  h += sparkle * 0.3;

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
      float Y = crystalHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.25;
      float crest = clamp(Y / (0.28 * max(amplitude, 0.01)) * 0.5 + 0.5, 0.0, 1.0);
      float highlight = 0.3 + 1.2 * crest;
      float intensity = (mask + halo) * depth * highlight * horizonFade * subPxFade;

      // Fake chromatic split: shift RGB based on screen-space X offset from dot
      float xOff = (position.x - dotScreenX) / max(pxR * 3.0, 1.0);
      vec3 chrom = vec3(
        intensity * (1.0 + xOff * 0.15),
        intensity,
        intensity * (1.0 - xOff * 0.15)
      );

      // Prismatic tint based on height
      vec3 prism = mix(prismBase, prismHighlight, crest);
      chrom *= prism;

      accum = max(accum, chrom);
    }
  }
  accum = min(accum * brightness * 1.3, vec3(1.0));

  vec2 vUV = (position - 0.5 * size) / size;
  float vig = clamp(1.0 - dot(vUV, vUV) * 0.5 * vignette, 0.0, 1.0);
  accum *= vig;

  vec3 col = mix(background, accum, clamp(length(accum) * 1.5, 0.0, 1.0));
  gl_FragColor = composite(col);
}
`;
