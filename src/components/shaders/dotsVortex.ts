export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.4;
const vec3 background = vec3(0.01, 0.015, 0.025);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;
const vec3 deep = vec3(0.06, 0.08, 0.15);
const vec3 mid = vec3(0.15, 0.22, 0.4);
const vec3 bright = vec3(0.5, 0.55, 0.65);
const vec3 hot = vec3(0.8, 0.7, 0.5);

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float vortexHeight(float x, float z, float t, float amp, float ps) {
  // Vortex center
  float cx = 0.0;
  float cz = 3.5;
  float dx = (x - cx) * ps;
  float dz = (z - cz) * ps;
  float r = sqrt(dx * dx + dz * dz);
  float angle = atan(dz, dx);

  // Spiral arms — angle offset increases with radius (logarithmic spiral)
  float spiralTwist = angle + r * 1.2 - t * 0.5;
  float arms = sin(spiralTwist * 3.0) * 0.5 + 0.5;
  arms = pow(arms, 2.0);

  // Height profile: raised spiral ridges that dip toward center (the "hole")
  float ring = smoothstep(0.0, 0.8, r) * smoothstep(5.0, 2.0, r);
  float spiralH = arms * ring * 0.8;

  // Dark void at center — dots pulled down
  float voidPull = -exp(-r * r * 0.8) * 0.6;

  // Orbiting debris: scattered raised bumps along the spiral
  float debrisAngle = angle - t * 0.7;
  float debrisR = r * 3.0;
  float debris = 0.0;
  // Large fragments
  debris += exp(-pow(sin(debrisAngle * 4.0 + debrisR) * debrisR - 1.5, 2.0) * 2.0) * 0.3;
  debris += exp(-pow(sin(debrisAngle * 3.0 - debrisR * 0.7 + 2.0) * debrisR - 2.0, 2.0) * 3.0) * 0.2;
  debris *= ring;

  // Volumetric light beams from center
  float beamAngle = mod(angle + t * 0.3, 3.14159 * 2.0 / 5.0);
  float beam = exp(-pow(beamAngle - 3.14159 / 5.0, 2.0) * 80.0);
  beam *= smoothstep(0.3, 1.5, r) * smoothstep(4.0, 1.5, r) * 0.25;

  float h = spiralH + voidPull + debris + beam;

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
      float Y = vortexHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.25;

      // Radial distance from vortex center for coloring
      float cx = 0.0;
      float cz = 3.5;
      float dx = (cellX - cx) * patternScale;
      float dz = (cellZ - cz) * patternScale;
      float r = sqrt(dx * dx + dz * dz);

      float crest = clamp(Y / (0.28 * max(amplitude, 0.01)) * 0.5 + 0.5, 0.0, 1.0);

      // Color: dark blue-gray deep, lighter steel blue at ridges, warm amber at bright peaks
      vec3 dotColor;
      if (crest < 0.3) {
        dotColor = mix(deep, mid, crest / 0.3);
      } else if (crest < 0.7) {
        dotColor = mix(mid, bright, (crest - 0.3) / 0.4);
      } else {
        dotColor = mix(bright, hot, (crest - 0.7) / 0.3);
      }

      // Near-center darkening (the void)
      float voidDarken = smoothstep(0.0, 1.5, r);
      dotColor *= voidDarken;

      float highlight = 0.25 + 1.1 * crest;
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
