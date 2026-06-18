export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.4;
const vec3 background = vec3(0.01, 0.01, 0.01);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;
const vec3 darkBody = vec3(0.04, 0.04, 0.04);
const vec3 edgeGlow = vec3(0.7, 0.65, 0.5);
const vec3 hotEdge = vec3(0.9, 0.85, 0.75);
const vec3 coreColor = vec3(0.9, 0.1, 0.05);

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float cellularHeight(float x, float z, float t, float amp, float ps) {
  vec2 p = vec2(x, z) * ps * 0.7;

  // Fake Voronoi using layered sin — much cheaper than real Voronoi
  float v1 = sin(p.x * 2.5 + sin(p.y * 2.8 + t * 0.15) * 1.2);
  float v2 = sin(p.y * 2.3 + sin(p.x * 3.1 - t * 0.12) * 1.1);
  float v3 = sin((p.x + p.y) * 1.8 + t * 0.1);
  float cells = v1 * v1 + v2 * v2 + v3 * v3;
  cells = cells / 3.0;

  // Edge detection — where cells is near its peaks = cell edges
  float edge = pow(cells, 0.4) * 0.7;
  // Invert so edges are high (bright crevices), cell centers are low
  float body = (1.0 - edge) * 0.15;

  // Surface texture
  float texture = hash(floor(p * 6.0)) * 0.03 * (1.0 - edge);

  // Red core at center
  float cx = 0.0;
  float cz = 3.5;
  float coreDist = length(vec2(x - cx, z - cz) * ps);
  float core = exp(-coreDist * coreDist * 0.8) * 0.5;
  core *= 0.7 + 0.3 * sin(t * 1.5);

  // Red veins from core
  float veinAngle = atan((z - cz) * ps, (x - cx) * ps);
  float vein = exp(-pow(sin(veinAngle * 3.0 + coreDist * 2.0 - t * 0.5) * coreDist, 2.0) * 2.0) * 0.2;
  vein *= smoothstep(0.0, 0.5, coreDist) * smoothstep(3.0, 0.5, coreDist);

  float h = edge + body + texture + core + vein;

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
      float Y = cellularHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.25;

      float crest = clamp(Y / (0.25 * max(amplitude, 0.01)), 0.0, 1.0);

      float coreDist = length(vec2(cellX, cellZ - 3.5) * patternScale);
      float coreZone = exp(-coreDist * coreDist * 0.8);

      vec3 redCore = coreColor;

      vec3 dotColor;
      if (crest < 0.2) {
        dotColor = mix(darkBody, edgeGlow * 0.3, crest / 0.2);
      } else if (crest < 0.6) {
        dotColor = mix(edgeGlow * 0.3, edgeGlow, (crest - 0.2) / 0.4);
      } else {
        dotColor = mix(edgeGlow, hotEdge, (crest - 0.6) / 0.4);
      }

      dotColor = mix(dotColor, redCore, coreZone * 0.7 * crest);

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
