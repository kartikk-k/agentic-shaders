export const FRAGMENT_SHADER: string = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.2;
const vec3 tint = vec3(0.6, 0.85, 1.0);
const vec3 background = vec3(0.02, 0.02, 0.05);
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
    float t = u_time * speed;

    vec2 position = gl_FragCoord.xy;
    position.y = u_resolution.y - position.y;

    vec2 uv = (position - 0.5 * u_resolution) / u_resolution.y;

    float grid = 0.020 / max(gridDensity, 0.01);
    vec2 cell = floor(uv / grid + 0.5) * grid;

    float distToDot = length(uv - cell);
    float pxR = (1.4 / u_resolution.y) * dotSize;
    float mask = smoothstep(pxR * 1.4, pxR * 0.6, distToDot);

    float n = sin(cell.x * 3.0 * patternScale + t * 0.4)
            * cos(cell.y * 3.0 * patternScale - t * 0.35)
            + 0.5 * sin(cell.x * 7.0 * patternScale - t * 0.6)
            * sin(cell.y * 7.0 * patternScale + t * 0.55);

    float fronts = sin(n * 6.0 + length(cell) * 8.0 * patternScale - t * 1.8);
    float bright = pow(max(fronts, 0.0), 1.8);

    bright *= brightness;

    vec2 center = u_resolution * 0.5;
    float vDist = length(position - center) / length(u_resolution * 0.5);
    float vig = 1.0 - vignette * vDist * vDist * 0.5;
    vig = clamp(vig, 0.0, 1.0);

    vec3 color = mix(background, tint, bright * mask);
    color *= vig;

    gl_FragColor = composite(color);
}
`;
