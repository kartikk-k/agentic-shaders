export const FRAGMENT_SHADER = `
precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.2;
const vec3 tint = vec3(0.9, 0.6, 0.2);
const vec3 background = vec3(0.02, 0.02, 0.03);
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
    float aspect = u_resolution.x / u_resolution.y;
    float t = u_time * speed;

    float grid = 0.03 / gridDensity;
    vec2 cell = vec2(uv.x * aspect, uv.y);
    float mask = 1.0 - smoothstep(dotSize * grid * 0.3, dotSize * grid * 0.35, length(mod(cell, grid) - grid * 0.5));

    vec2 cellIdx = floor(cell / grid + 0.5);
    float checker = mod(cellIdx.x + cellIdx.y, 2.0);

    float wave = sin(cell.x * 4.0 * patternScale + t * 1.5) * sin(cell.y * 4.0 * patternScale - t * 1.2);
    float bright = mix(0.15, 1.0, checker) * (0.6 + 0.4 * wave);

    float v = 1.0 - vignette * length(uv - 0.5) * 1.2;
    vec3 color = mix(background, tint * brightness * bright, mask * v);

    gl_FragColor = composite(color);
}
`;
