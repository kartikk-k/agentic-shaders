export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.4;
const vec3 background = vec3(0.03, 0.025, 0.02);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;
const float horizon = -0.15;
const float amplitude = 0.8;
const float depthFade = 1.0;
const vec3 galleryDark = vec3(0.06, 0.05, 0.04);
const vec3 galleryWarm = vec3(0.35, 0.3, 0.25);
const vec3 galleryCream = vec3(0.7, 0.65, 0.55);
const vec3 galleryWhite = vec3(0.95, 0.9, 0.8);

float galleryHeight(float x, float z, float t, float amp, float ps) {
  // Tall vertical panels arranged along Z at regular intervals
  float panelSpacing = 0.6 / ps;
  float panelIdx = floor(z / panelSpacing + 0.5);
  float localZ = abs(z - panelIdx * panelSpacing);

  // Panel thickness (thicker slabs for visibility)
  float panelThick = 0.12 / ps;
  float inPanel = smoothstep(panelThick, panelThick * 0.3, localZ);

  // Panels are on LEFT and RIGHT sides of the corridor — wider walls
  float corridorWidth = 1.2 / ps;
  float gapWidth = 1.5 / ps;

  // Left panel
  float leftDist = abs(x + corridorWidth);
  float onLeft = smoothstep(gapWidth * 0.5, gapWidth * 0.3, leftDist);

  // Right panel
  float rightDist = abs(x - corridorWidth);
  float onRight = smoothstep(gapWidth * 0.5, gapWidth * 0.3, rightDist);

  float onWall = max(onLeft, onRight);

  // Panel height — tall, fills the view
  float panelH = inPanel * onWall * 1.2;

  // Bright edge light strips between panels (ceiling cove lighting)
  float edgeLight = smoothstep(panelThick * 2.0, panelThick, localZ)
                  * smoothstep(0.0, panelThick * 0.5, localZ);
  edgeLight *= onWall * 0.6;

  // Floor: subtle grid pattern on the ground between the panels
  float floorArea = smoothstep(corridorWidth + gapWidth * 0.3, corridorWidth - gapWidth * 0.3, abs(x));
  float floorGrid = 0.0;
  float fgSpacing = 0.6 / ps;
  float fgX = abs(mod(x + fgSpacing * 0.5, fgSpacing) - fgSpacing * 0.5);
  float fgZ = abs(mod(z + fgSpacing * 0.5, fgSpacing) - fgSpacing * 0.5);
  floorGrid = smoothstep(0.04 / ps, 0.01 / ps, min(fgX, fgZ)) * 0.08;
  floorGrid *= floorArea;

  // Warm ambient glow on panel faces — each panel pulses at its own rate
  float panelId = fract(sin(panelIdx * 127.1) * 43758.5453);
  float panelPulse = 0.5 + 0.5 * sin(t * 0.8 + panelId * 12.0);
  float ambientGlow = onWall * (1.0 - inPanel) * (0.06 + 0.12 * panelPulse);
  ambientGlow *= smoothstep(panelSpacing * 0.5, panelThick * 3.0, localZ);

  // Ceiling light strip running along Z in the center
  float ceilingStrip = smoothstep(0.15 / ps, 0.05 / ps, abs(x)) * 0.15;

  // Sweeping spotlight that moves down the corridor
  float spotZ = mod(t * 1.5, 8.0 / ps);
  float spotDist = abs(z - spotZ);
  float spotlight = exp(-spotDist * spotDist * ps * ps * 0.3) * 0.3 * floorArea;

  // Light spill on walls from the spotlight
  float wallSpill = exp(-spotDist * spotDist * ps * ps * 0.2) * onWall * 0.15;

  // Panels gradually illuminate as spotlight passes
  float panelLit = exp(-pow((z - spotZ) * ps, 2.0) * 0.5) * inPanel * onWall * 0.2;

  float h = panelH + edgeLight + floorGrid + ambientGlow + ceilingStrip + spotlight + wallSpill + panelLit;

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
      float Y = galleryHeight(cellX, cellZ, t, amplitude, patternScale);
      float dotYFromH = (1.0 - Y) * invCellZ;
      if (dotYFromH < 0.01) continue;
      float dotScreenY = (horizon + dotYFromH) * size.y + halfSizeY;

      float horizonFade = smoothstep(0.0, 0.05, dotYFromH);
      float d = length(position - vec2(dotScreenX, dotScreenY));
      float mask = smoothstep(pxR + 1.0, pxR - 1.0, d);
      float halo = exp(-d / haloScale) * 0.25;

      float crest = clamp(Y / (0.25 * max(amplitude, 0.01)), 0.0, 1.0);

      // Warm white/cream palette — museum lighting
      vec3 dark = galleryDark;
      vec3 warm = galleryWarm;
      vec3 cream = galleryCream;
      vec3 white = galleryWhite;

      vec3 dotColor;
      if (crest < 0.15) {
        dotColor = mix(dark, warm, crest / 0.15);
      } else if (crest < 0.5) {
        dotColor = mix(warm, cream, (crest - 0.15) / 0.35);
      } else {
        dotColor = mix(cream, white, (crest - 0.5) / 0.5);
      }

      float highlight = 0.2 + 1.2 * crest;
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
