export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.4;
const vec3 tint = vec3(0.6, 0.85, 1.0);
const vec3 background = vec3(0.02, 0.03, 0.06);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float iceCubesHeight(float x, float z, float t, float amp, float ps) {
  // Ice cube grid — blocky cubes at regular intervals
  float cubeSpacing = 1.0 / ps;
  float cubeSize = 0.38 / ps;

  float cx = floor(x / cubeSpacing + 0.5);
  float cz = floor(z / cubeSpacing + 0.5);
  float localX = abs(x - cx * cubeSpacing);
  float localZ = abs(z - cz * cubeSpacing);

  // Cube footprint with slightly rounded edges
  float inCubeX = smoothstep(cubeSize, cubeSize - 0.04 / ps, localX);
  float inCubeZ = smoothstep(cubeSize, cubeSize - 0.04 / ps, localZ);
  float inCube = inCubeX * inCubeZ;

  // Per-cube properties
  float cubeId = hash(vec2(cx, cz));

  // Only ~55% of cells have cubes — scattered ice
  float hasCube = step(0.4, cubeId);
  inCube *= hasCube;

  // Cube height — varies per cube, slight wobble over time
  float baseH = 0.25 + cubeId * 0.4;
  float wobble = sin(t * 0.3 + cubeId * 15.0) * 0.03;
  float cubeH = inCube * (baseH + wobble);

  // Frost surface texture — fine crystalline noise on top of cubes
  float frostScale = 12.0 * ps;
  float frost = noise(vec2(x * frostScale, z * frostScale) + t * 0.05);
  frost += noise(vec2(x * frostScale * 2.3, z * frostScale * 2.3) + t * 0.03) * 0.5;
  frost *= 0.08 * inCube;

  // Internal refraction cracks — sharp lines inside the cube
  float crackX = smoothstep(0.02, 0.005, abs(fract(x * 5.0 * ps + cubeId * 3.0) - 0.5));
  float crackZ = smoothstep(0.02, 0.005, abs(fract(z * 5.0 * ps + cubeId * 7.0) - 0.5));
  float cracks = max(crackX, crackZ) * inCube * 0.12;

  // Edge highlight — bright specular rim on cube edges
  float edgeX = smoothstep(cubeSize - 0.06 / ps, cubeSize - 0.03 / ps, localX);
  float edgeZ = smoothstep(cubeSize - 0.06 / ps, cubeSize - 0.03 / ps, localZ);
  float edge = max(edgeX * inCubeZ, edgeZ * inCubeX) * hasCube * 0.2;

  // Frost on the ground around cubes — fades with distance from cube
  float groundDist = max(localX, localZ);
  float groundFrost = smoothstep(cubeSize * 2.5, cubeSize, groundDist) * hasCube;
  groundFrost *= noise(vec2(x * 8.0 * ps, z * 8.0 * ps)) * 0.06;

  // Subtle melt — small puddle around base
  float puddle = smoothstep(cubeSize * 1.8, cubeSize * 1.1, groundDist) * hasCube * 0.03;
  puddle *= 0.7 + 0.3 * sin(t * 0.5 + cubeId * 10.0);

  float h = cubeH + frost + cracks + edge + groundFrost + puddle;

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
      float Y = iceCubesHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.25;

      float crest = clamp(Y / (0.25 * max(amplitude, 0.01)), 0.0, 1.0);

      // Ice color palette — translucent blue-white with frost highlights
      vec3 deepIce = vec3(0.08, 0.15, 0.25);
      vec3 iceBody = vec3(0.3, 0.5, 0.65);
      vec3 frostWhite = vec3(0.7, 0.8, 0.9);
      vec3 specular = vec3(0.95, 0.97, 1.0);

      vec3 dotColor;
      if (crest < 0.15) {
        dotColor = mix(deepIce, iceBody, crest / 0.15);
      } else if (crest < 0.5) {
        dotColor = mix(iceBody, frostWhite, (crest - 0.15) / 0.35);
      } else {
        dotColor = mix(frostWhite, specular, (crest - 0.5) / 0.5);
      }

      // Slight blue tint variation
      float blueTint = sin(cellX * 3.0 + cellZ * 2.0) * 0.05;
      dotColor += vec3(-blueTint, 0.0, blueTint);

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
