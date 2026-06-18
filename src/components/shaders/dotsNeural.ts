export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.4;
const vec3 background = vec3(0.005, 0.01, 0.02);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;
const vec3 darkWire = vec3(0.05, 0.12, 0.2);
const vec3 midWire = vec3(0.12, 0.25, 0.4);
const vec3 nodeGlow = vec3(0.5, 0.7, 0.9);
const vec3 brightNode = vec3(0.85, 0.92, 1.0);

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float neuralHeight(float x, float z, float t, float amp, float ps) {
  // Many thin vertical strands on a grid — denser
  float strandSpacing = 0.22 / ps;
  float strandX = floor(x / strandSpacing + 0.5);
  float strandZ = floor(z / strandSpacing + 0.5);
  float localX = abs(x - strandX * strandSpacing);
  float localZ = abs(z - strandZ * strandSpacing);

  float strandId = hash(vec2(strandX, strandZ));

  // ~70% of grid points have strands — denser
  float hasStrand = step(0.25, strandId);

  // Strand profile — very thin wire
  float wireRadius = 0.04 / ps;
  float dist = length(vec2(localX, localZ));
  float wire = exp(-dist * dist / (wireRadius * wireRadius)) * hasStrand;

  // Each strand sways gently — sinusoidal X displacement varies along Z
  float swayAmp = 0.08 / ps;
  float swayFreq = 2.0 + strandId * 2.0;
  float swayPhase = strandId * 20.0 + t * (0.12 + strandId * 0.08);
  float sway = sin(z * swayFreq * ps + swayPhase) * swayAmp;
  float distSwayed = length(vec2(localX - sway, localZ));
  wire = exp(-distSwayed * distSwayed / (wireRadius * wireRadius)) * hasStrand;

  // Glowing nodes along each strand — bright dots at regular intervals
  float nodeSpacing = 0.5 + strandId * 0.6;
  float nodePhase = mod(z * ps / nodeSpacing + t * (0.5 + strandId * 0.8) + strandId * 10.0, 1.0);
  float nodeDist = abs(nodePhase - 0.5) * 2.0; // 0 at node, 1 between
  float node = exp(-nodeDist * nodeDist * 25.0) * 0.8;
  // Node only appears on the strand
  float onStrand = exp(-distSwayed * distSwayed / (wireRadius * wireRadius * 4.0)) * hasStrand;
  node *= onStrand;

  // Traveling pulse — bright signal moving up each strand
  float pulseSpeed = 1.5 + strandId * 2.0;
  float pulsePos = mod(t * pulseSpeed + strandId * 5.0, 8.0);
  float pulseDist = abs(z * ps - pulsePos);
  float pulse = exp(-pulseDist * pulseDist * 3.0) * onStrand * 0.4;

  float h = wire * 0.3 + node + pulse;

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
      float Y = neuralHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.3;

      float crest = clamp(Y / (0.25 * max(amplitude, 0.01)), 0.0, 1.0);

      // Color: dark blue-teal strands, bright white-blue nodes
      vec3 dotColor;
      if (crest < 0.2) {
        dotColor = mix(darkWire, midWire, crest / 0.2);
      } else if (crest < 0.5) {
        dotColor = mix(midWire, nodeGlow, (crest - 0.2) / 0.3);
      } else {
        dotColor = mix(nodeGlow, brightNode, (crest - 0.5) / 0.5);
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
