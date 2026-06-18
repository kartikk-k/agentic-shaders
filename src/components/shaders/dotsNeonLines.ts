export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.5;
const vec3 background = vec3(0.005, 0.01, 0.01);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;
const vec3 cyanColor = vec3(0.0, 0.95, 0.9);
const vec3 greenColor = vec3(0.0, 0.9, 0.3);

float neonLinesHeight(float x, float z, float t, float amp, float ps) {
  // Horizontal neon stripes stacked along Z (depth = vertical position on the curved wall)
  // Each stripe is a thin band at a specific Z, running along X

  float stripeSpacing = 0.5 / ps;
  float stripeIdx = floor(z / stripeSpacing + 0.5);
  float localZ = abs(z - stripeIdx * stripeSpacing);

  // Stripe thickness — thin glowing lines
  float stripeWidth = 0.06 / ps;
  float inStripe = smoothstep(stripeWidth, stripeWidth * 0.3, localZ);

  // Curved wall effect: stripes curve upward at the edges (large |x|)
  // Height increases with |x| like a cylinder cross-section
  float curveRadius = 6.0 / ps;
  float xNorm = x * ps / curveRadius;
  float curve = sqrt(max(1.0 - xNorm * xNorm, 0.0));
  float wallHeight = (1.0 - curve) * 0.8;

  // Per-stripe base height — stripes at different Z get different vertical positions
  float baseH = stripeIdx * 0.04;

  // Stripe glow intensity varies — some brighter than others
  float stripeId = fract(sin(stripeIdx * 127.1) * 43758.5453);
  float glowIntensity = 0.5 + stripeId * 0.5;

  // Traveling pulse along X per stripe
  float pulseSpeed = 2.0 + stripeId * 3.0;
  float pulsePhase = x * ps * 1.5 - t * pulseSpeed * (stripeId > 0.5 ? 1.0 : -1.0);
  float pulse = pow(sin(pulsePhase) * 0.5 + 0.5, 2.0) * 0.3;

  // Some stripes have gaps — segments rather than continuous
  float segmentLen = 2.0 + stripeId * 3.0;
  float segGap = 0.3;
  float segPhase = mod(x * ps + stripeId * 10.0, segmentLen);
  float inSegment = smoothstep(segGap, segGap + 0.1, segPhase) * smoothstep(segmentLen, segmentLen - 0.1, segPhase);

  float h = inStripe * inSegment * (glowIntensity + pulse) * 0.5 + wallHeight * 0.15;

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
  float yampBound = max(0.22 * dampEst * amplitude, 0.03);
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
      float Y = neonLinesHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.3;

      float crest = clamp(Y / (0.22 * max(amplitude, 0.01)), 0.0, 1.0);

      // Color gradient: cyan at center, green at edges, white-hot on bright stripes
      float xPos = abs(cellX * patternScale);
      float edgeness = smoothstep(0.0, 4.0, xPos);
      vec3 cyan = cyanColor;
      vec3 green = greenColor;
      vec3 white = vec3(0.8, 1.0, 0.95);
      vec3 baseColor = mix(cyan, green, edgeness);
      vec3 dotColor = mix(baseColor * 0.3, mix(baseColor, white, crest * 0.4), crest);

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
