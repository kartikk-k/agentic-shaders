export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.5;
const vec3 background = vec3(0.01, 0.005, 0.005);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;
const vec3 darkRed = vec3(0.15, 0.02, 0.02);
const vec3 red = vec3(0.8, 0.1, 0.05);
const vec3 hotRed = vec3(1.0, 0.3, 0.1);
const vec3 white = vec3(1.0, 0.7, 0.5);

float corridorHeight(float x, float z, float t, float amp, float ps) {
  // Corridor: rectangular frames receding in Z
  // Each frame is at a specific Z depth, walls on left/right, floor/ceiling
  float frameSpacing = 0.8 / ps;
  float frameIdx = floor(z / frameSpacing + 0.5);
  float localZ = abs(z - frameIdx * frameSpacing);

  // Frame edge (thin line at each Z interval)
  float frameEdge = smoothstep(0.06 / ps, 0.02 / ps, localZ);

  // Corridor walls: raised at large |x|
  float corridorWidth = 2.5 / ps;
  float wallDist = abs(x) - corridorWidth;

  // Left and right walls — height increases outside corridor
  float wall = smoothstep(-0.3 / ps, 0.1 / ps, wallDist) * 0.8;

  // Vertical pillars at frame edges on the walls
  float pillar = frameEdge * wall;

  // Horizontal beams across top at each frame
  float beamWidth = corridorWidth * 0.9;
  float inBeam = step(abs(x), beamWidth);
  float topBeam = frameEdge * inBeam * 0.5;

  // Floor lines — thin strips running along Z on the floor
  float floorLineSpacing = 0.4 / ps;
  float floorLine = smoothstep(0.04 / ps, 0.01 / ps,
    abs(mod(x + floorLineSpacing * 0.5, floorLineSpacing) - floorLineSpacing * 0.5));
  float onFloor = smoothstep(corridorWidth, corridorWidth * 0.3, abs(x));
  floorLine *= onFloor * 0.15;

  // Wall glow — ambient light on the walls between frames
  float wallGlow = wall * 0.12 * (0.7 + 0.3 * sin(z * 2.0 * ps - t * 1.5));

  // Traveling light pulse down the corridor
  float pulseZ = mod(t * 2.0, 8.0 / ps);
  float pulseDist = abs(z - pulseZ);
  float pulse = exp(-pulseDist * pulseDist * ps * ps * 0.5) * 0.3 * onFloor;

  float h = max(pillar, topBeam) + floorLine + wallGlow + pulse;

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
      float Y = corridorHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.3;

      float crest = clamp(Y / (0.25 * max(amplitude, 0.01)), 0.0, 1.0);

      vec3 dotColor;
      if (crest < 0.2) {
        dotColor = mix(darkRed, red, crest / 0.2);
      } else if (crest < 0.6) {
        dotColor = mix(red, hotRed, (crest - 0.2) / 0.4);
      } else {
        dotColor = mix(hotRed, white, (crest - 0.6) / 0.4);
      }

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
