export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.6;
const vec3 background = vec3(0.01, 0.005, 0.005);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;
const vec3 darkOrange = vec3(0.3, 0.05, 0.0);
const vec3 orange = vec3(0.9, 0.3, 0.02);
const vec3 hotOrange = vec3(1.0, 0.55, 0.1);
const vec3 white = vec3(1.0, 0.9, 0.7);

float hash(float n) { return fract(sin(n) * 43758.5453); }

float starburstHeight(float x, float z, float t, float amp, float ps) {
  float cx = 0.0;
  float cz = 3.5;
  float dx = (x - cx) * ps;
  float dz = (z - cz) * ps;
  float r = sqrt(dx * dx + dz * dz);
  float angle = atan(dz, dx);

  // Primary spikes: 12 rays using mod on the angle — no loop needed
  float spikeCount = 12.0;
  float spikeAngle = mod(angle + t * 0.08, 6.28318 / spikeCount);
  float spikeDist = abs(spikeAngle - 3.14159 / spikeCount);
  float spike = exp(-spikeDist * spikeDist * 400.0);
  // Taper: bright at base, fades at tip
  float taper = smoothstep(4.0, 0.0, r) * smoothstep(0.0, 0.4, r);
  // Vary spike length by angle
  float spikeIdx = floor((angle + t * 0.08) / (6.28318 / spikeCount));
  float spikeLen = 2.5 + hash(spikeIdx) * 2.0;
  taper *= smoothstep(spikeLen, spikeLen * 0.3, r);
  float pulse = 0.8 + 0.2 * sin(t * 1.5 + spikeIdx * 1.3);
  float h = spike * taper * pulse;

  // Secondary thinner spikes offset by half
  float spike2Angle = mod(angle + t * 0.05 + 3.14159 / spikeCount, 6.28318 / spikeCount);
  float spike2Dist = abs(spike2Angle - 3.14159 / spikeCount);
  float spike2 = exp(-spike2Dist * spike2Dist * 800.0);
  float taper2 = smoothstep(2.5, 0.0, r) * smoothstep(0.0, 0.3, r);
  h += spike2 * taper2 * 0.35;

  // Dark void at center
  h *= smoothstep(0.3, 0.8, r);

  // Faint ring
  h += exp(-pow(r - 0.5, 2.0) * 30.0) * 0.2;

  // Debris sparkle
  float debris = pow(max(sin(angle * 15.0 + r * 8.0 + t * 0.2), 0.0), 20.0);
  debris *= smoothstep(0.5, 1.5, r) * smoothstep(4.0, 2.0, r) * 0.2;
  h += debris;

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
      float Y = starburstHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.3;

      float crest = clamp(Y / (0.25 * max(amplitude, 0.01)), 0.0, 1.0);

      vec3 dotColor;
      if (crest < 0.25) {
        dotColor = mix(darkOrange, orange, crest / 0.25);
      } else if (crest < 0.6) {
        dotColor = mix(orange, hotOrange, (crest - 0.25) / 0.35);
      } else {
        dotColor = mix(hotOrange, white, (crest - 0.6) / 0.4);
      }

      float highlight = 0.2 + 1.4 * crest;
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
