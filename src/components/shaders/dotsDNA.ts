export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.3;
const vec3 tint = vec3(0.3, 0.8, 1.0);
const vec3 tint2 = vec3(0.9, 0.3, 0.5);
const vec3 background = vec3(0.02, 0.02, 0.04);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;

// Returns height AND which strand (0 or 1) is dominant at this point
// We encode strand info in the sign: positive = strand A on top, negative = strand B
float dnaHeight(float x, float z, float t, float amp, float ps) {
  float twist = z * 3.0 * ps - t * 1.5;

  // Two helical strands offset by PI
  float strandA = sin(twist) * 0.5;
  float strandB = sin(twist + 3.14159) * 0.5;

  // X-distance from the helix center axis
  float helixRadius = 0.8;
  float distA = abs(x * ps - strandA * helixRadius);
  float distB = abs(x * ps - strandB * helixRadius);

  // Each strand is a narrow ridge
  float ridgeA = exp(-distA * distA * 8.0) * 0.7;
  float ridgeB = exp(-distB * distB * 8.0) * 0.7;

  // Rungs connecting the two strands — periodic along Z
  float rungPhase = mod(z * 6.0 * ps, 6.2832);
  float isRung = exp(-pow(sin(rungPhase) * 3.0, 2.0)) * 0.5;
  // Rungs only exist between the two strands
  float strandMid = (strandA + strandB) * 0.5 * helixRadius;
  float strandSpan = abs(strandA - strandB) * helixRadius * 0.5;
  float rungX = abs(x * ps - strandMid);
  float inRung = smoothstep(strandSpan + 0.1, strandSpan * 0.3, rungX);
  float rung = isRung * inRung * 0.3;

  // Combine — use whichever strand is higher (closer to viewer in 3D)
  float cosT = cos(twist);
  float h;
  if (cosT > 0.0) {
    h = max(ridgeA, rung) + ridgeB * 0.15;
  } else {
    h = max(ridgeB, rung) + ridgeA * 0.15;
  }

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
      float Y = dnaHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.25;

      // Color based on which strand — use twist phase at this Z
      float twist = cellZ * 3.0 * patternScale - t * 1.5;
      float helixRadius = 0.8;
      float strandA = sin(twist) * 0.5;
      float strandB = sin(twist + 3.14159) * 0.5;
      float distA = abs(cellX * patternScale - strandA * helixRadius);
      float distB = abs(cellX * patternScale - strandB * helixRadius);
      float strandBlend = smoothstep(0.3, 0.0, distA) - smoothstep(0.3, 0.0, distB);
      strandBlend = strandBlend * 0.5 + 0.5; // 0..1

      float crest = clamp(Y / (0.25 * max(amplitude, 0.01)) * 0.5 + 0.5, 0.0, 1.0);
      float highlight = 0.3 + 1.0 * crest;
      float intensity = (mask + halo) * depth * highlight * horizonFade * subPxFade;

      vec3 dotTint = mix(tint2, tint, strandBlend) * brightness;
      vec3 dotColor = dotTint * intensity;
      accum = max(accum, dotColor);
    }
  }
  accum = min(accum * 1.25, vec3(1.0));

  vec2 vUV = (position - 0.5 * size) / size;
  float vig = clamp(1.0 - dot(vUV, vUV) * 0.6 * vignette, 0.0, 1.0);
  accum *= vig;

  vec3 col = mix(background, accum, clamp(length(accum) * 2.0, 0.0, 1.0));
  gl_FragColor = composite(col);
}
`;
