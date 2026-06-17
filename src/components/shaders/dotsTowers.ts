export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.4;
const vec3 background = vec3(0.005, 0.005, 0.015);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;
const vec3 deepBlue = vec3(0.0525, 0.105, 0.315);
const vec3 brightBlue = vec3(0.15, 0.3, 0.9);
const vec3 amber = vec3(0.9, 0.6, 0.3);

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float towersHeight(float x, float z, float t, float amp, float ps) {
  // Pillar grid — square columns at regular intervals
  float pillarSpacing = 1.4 / ps;
  float pillarRadius = 0.3 / ps;

  float px = floor(x / pillarSpacing + 0.5);
  float pz = floor(z / pillarSpacing + 0.5);

  float localX = abs(x - px * pillarSpacing);
  float localZ = abs(z - pz * pillarSpacing);

  // Square pillar shape (sharp edges)
  float inPillar = step(localX, pillarRadius) * step(localZ, pillarRadius);

  // Only ~60% of grid cells have pillars
  float pillarId = hash(vec2(px, pz));
  float hasPillar = step(0.35, pillarId);
  inPillar *= hasPillar;

  // Per-pillar height — varied, some tall some short
  float baseHeight = 0.2 + pow(pillarId, 0.7) * 0.9;

  // Slow breathing per pillar
  float breathe = sin(t * 0.6 + pillarId * 20.0) * 0.08;

  // Occasional pulse — one pillar grows taller briefly
  float pulsePhase = mod(t * 0.4 + pillarId * 10.0, 3.14159 * 2.0);
  float pulse = pow(max(sin(pulsePhase), 0.0), 12.0) * 0.3;

  float h = inPillar * (baseHeight + breathe + pulse);

  // Faint reflection on the ground — mirror of nearby pillars
  if (inPillar < 0.5) {
    // Check if we're near a pillar base — add subtle glow
    float nearDist = max(localX, localZ);
    float baseGlow = smoothstep(pillarRadius * 2.5, pillarRadius, nearDist) * hasPillar * 0.04;
    h += baseGlow;
  }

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
      float Y = towersHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.25;

      float crest = clamp(Y / (0.28 * max(amplitude, 0.01)), 0.0, 1.0);

      vec3 dotColor;
      if (crest > 0.7) {
        // Top cap — warm amber highlight
        dotColor = mix(brightBlue, amber, (crest - 0.7) / 0.3);
      } else {
        // Body — deep to bright blue based on height
        dotColor = mix(deepBlue, brightBlue, crest / 0.7);
      }

      // Vertical streak shimmer — simulates glass refraction lines
      float ps = patternScale;
      float pillarSpacing = 1.4 / ps;
      float localX = abs(cellX - floor(cellX / pillarSpacing + 0.5) * pillarSpacing);
      float streak = pow(sin(localX * 40.0 * ps + t * 0.5) * 0.5 + 0.5, 4.0) * 0.3;
      dotColor += vec3(0.1, 0.15, 0.3) * streak * crest;

      float highlight = 0.25 + 1.2 * crest;
      float intensity = (mask + halo) * depth * highlight * horizonFade * subPxFade;

      accum = max(accum, dotColor * intensity * brightness);
    }
  }
  accum = min(accum * 1.3, vec3(1.0));

  vec2 vUV = (position - 0.5 * size) / size;
  float vig = clamp(1.0 - dot(vUV, vUV) * 0.5 * vignette, 0.0, 1.0);
  accum *= vig;

  vec3 col = mix(background, accum, clamp(length(accum) * 2.0, 0.0, 1.0));
  gl_FragColor = composite(col);
}
`;
