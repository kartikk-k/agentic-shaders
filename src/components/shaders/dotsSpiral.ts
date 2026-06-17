export const FRAGMENT_SHADER = `
precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.3;
const vec3 tint = vec3(0.7, 0.5, 1.0);
const vec3 background = vec3(0.02, 0.01, 0.04);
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
    vec2 uv = gl_FragCoord.xy / u_resolution.xy;
    vec2 aspect = vec2(u_resolution.x / u_resolution.y, 1.0);

    vec2 grid = uv * aspect * 50.0 * gridDensity;
    vec2 cell = (fract(grid) - 0.5) * 2.0;
    vec2 id = floor(grid);

    float mask = smoothstep(0.018 * dotSize, 0.0, length(cell) - 0.5);

    vec2 center = (id + 0.5) / (50.0 * gridDensity) / aspect;
    vec2 offset = center - 0.5;
    float r = length(offset) * patternScale;
    float angle = atan(offset.y, offset.x);

    float spiral = sin(angle * 3.0 + r * 5.0 - t * 1.5);
    float bright = pow(spiral * 0.5 + 0.5, 3.0);
    bright *= exp(-r * 0.3);
    bright += exp(-r * r * 4.0) * 0.5;
    bright *= brightness;

    float vig = 1.0 - length(uv - 0.5) * vignette;
    vig = clamp(vig, 0.0, 1.0);

    vec3 color = mix(background, tint, bright * mask * vig);

    gl_FragColor = composite(color);
}
`;
