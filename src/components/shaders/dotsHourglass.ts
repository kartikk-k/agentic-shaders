export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.5;
const vec3 background = vec3(0.005, 0.005, 0.008);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;
const vec3 dim = vec3(0.08, 0.08, 0.1);
const vec3 mid = vec3(0.35, 0.35, 0.4);
const vec3 bright = vec3(0.7, 0.7, 0.75);
const vec3 white = vec3(1.0, 0.98, 0.95);

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float hourglassHeight(float x, float z, float t, float amp, float ps) {
  // Hourglass center
  float cx = 0.0;
  float cz = 3.5;
  float dx = (x - cx) * ps;
  float dz = (z - cz) * ps;
  float r = sqrt(dx * dx + dz * dz);
  float angle = atan(dz, dx);

  // Hourglass profile: radius varies with "height" (mapped from Z distance)
  // Z maps to vertical position on the hourglass
  float vertPos = dz; // -range to +range maps bottom to top
  float vertNorm = vertPos * 0.5; // normalize

  // Hourglass radius: wide at top/bottom, narrow at middle
  // r(v) = minR + (maxR - minR) * (v^2) — parabolic
  float maxR = 2.5;
  float minR = 0.3;
  float hourglassR = minR + (maxR - minR) * vertNorm * vertNorm;

  // Distance from the hourglass surface shell
  float shellDist = abs(r - hourglassR);

  // Shell thickness — particles on the surface
  float shell = exp(-shellDist * shellDist * 8.0) * 0.6;

  // Only within the vertical extent
  float vertExtent = smoothstep(3.0, 2.5, abs(vertPos));
  shell *= vertExtent;

  // Bright rings at top and bottom rims
  float topRing = exp(-pow(vertPos - 2.2, 2.0) * 15.0) * exp(-shellDist * shellDist * 20.0) * 0.8;
  float botRing = exp(-pow(vertPos + 2.2, 2.0) * 15.0) * exp(-shellDist * shellDist * 20.0) * 0.8;

  // Spiraling particle motion on the shell
  float spiral = sin(angle * 5.0 + vertPos * 3.0 - t * 2.0) * 0.5 + 0.5;
  spiral = pow(spiral, 2.0);
  float onShell = exp(-shellDist * shellDist * 4.0) * vertExtent;
  float spiralH = spiral * onShell * 0.3;

  // Central stream — bright column at the neck
  float neckDist = r * (1.0 + abs(vertNorm) * 0.5); // tighter at middle
  float stream = exp(-neckDist * neckDist * 2.0) * 0.4;
  stream *= smoothstep(2.5, 0.0, abs(vertPos)); // only near middle

  // Particle noise — scattered dots on the shell
  float noiseGrid = 4.0;
  float nx = floor(angle * noiseGrid / 6.28318);
  float nz = floor(vertPos * noiseGrid);
  float nh = hash(vec2(nx, nz));
  float particle = step(0.7, nh) * onShell * 0.2;
  // Animate particles
  particle *= (0.5 + 0.5 * sin(t * 3.0 + nh * 50.0));

  float h = shell + topRing + botRing + spiralH + stream + particle;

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
      float Y = hourglassHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.3;

      float crest = clamp(Y / (0.28 * max(amplitude, 0.01)), 0.0, 1.0);

      vec3 dotColor;
      if (crest < 0.2) {
        dotColor = mix(dim, mid, crest / 0.2);
      } else if (crest < 0.55) {
        dotColor = mix(mid, bright, (crest - 0.2) / 0.35);
      } else {
        dotColor = mix(bright, white, (crest - 0.55) / 0.45);
      }

      float highlight = 0.2 + 1.3 * crest;
      float intensity = (mask + halo) * depth * highlight * horizonFade * subPxFade;

      accum = max(accum, dotColor * intensity * brightness);
    }
  }
  accum = min(accum * 1.2, vec3(1.0));

  vec2 vUV = (position - 0.5 * size) / size;
  float vig = clamp(1.0 - dot(vUV, vUV) * 0.4 * vignette, 0.0, 1.0);
  accum *= vig;

  vec3 col = mix(background, accum, clamp(length(accum) * 2.0, 0.0, 1.0));
  gl_FragColor = composite(col);
}
`;
