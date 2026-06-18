export const FRAGMENT_SHADER = `
precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.3;
const vec3 tint = vec3(0.6, 0.7, 1.0);
const vec3 background = vec3(0.01, 0.01, 0.03);
const float dotSize = 1.0;
const float gridDensity = 1.0;
const float patternScale = 1.0;
const float vignette = 1.0;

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
    vec2 uv = gl_FragCoord.xy / u_resolution.xy;
    vec2 aspect = vec2(u_resolution.x / u_resolution.y, 1.0);
    vec2 pos = (uv - 0.5) * aspect;

    float t = u_time * speed;

    // Two poles slowly orbiting each other
    float orbitAngle = t * 0.3;
    vec2 pole1 = vec2(-0.3 * cos(orbitAngle), -0.3 * sin(orbitAngle)) * patternScale;
    vec2 pole2 = vec2(0.3 * cos(orbitAngle), 0.3 * sin(orbitAngle)) * patternScale;

    // Grid
    float grid = 30.0 * gridDensity;
    vec2 cellId = floor(pos * grid);
    vec2 cellCenter = (cellId + 0.5) / grid;

    // Dot distance
    vec2 cellUv = fract(pos * grid) - 0.5;
    float dist = length(cellUv);
    float dot = smoothstep(0.12 * dotSize, 0.08 * dotSize, dist);

    // Compute angle from cell center to each pole
    vec2 toP1 = cellCenter - pole1;
    vec2 toP2 = cellCenter - pole2;
    float angle1 = atan(toP1.y, toP1.x);
    float angle2 = atan(toP2.y, toP2.x);

    // Field line pattern: sin of angle difference
    float fieldLine = sin((angle1 - angle2) * 4.0);
    fieldLine = abs(fieldLine);
    fieldLine = pow(fieldLine, 0.6);

    // Distance-based falloff from midpoint
    vec2 midpoint = (pole1 + pole2) * 0.5;
    float distFromMid = length(cellCenter - midpoint);
    float falloff = 1.0 / (1.0 + distFromMid * 2.5);

    // Proximity to poles for glow
    float distP1 = length(cellCenter - pole1);
    float distP2 = length(cellCenter - pole2);
    float glow1 = 0.05 / (distP1 * distP1 + 0.01);
    float glow2 = 0.05 / (distP2 * distP2 + 0.01);
    float poleGlow = clamp(glow1 + glow2, 0.0, 2.0);

    // Combine field line brightness with falloff and pole glow
    float intensity = fieldLine * falloff * brightness + poleGlow * 0.3;

    // Vignette
    float vig = 1.0 - length(uv - 0.5) * vignette * 1.2;
    vig = clamp(vig, 0.0, 1.0);

    // Final color
    vec3 color = background + tint * intensity * dot * vig;

    // Add subtle pole glow independent of dots
    color += tint * poleGlow * 0.05 * vig;

    gl_FragColor = composite(color);
}
`;
