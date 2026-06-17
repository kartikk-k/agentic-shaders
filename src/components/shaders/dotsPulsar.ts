export const FRAGMENT_SHADER = `
precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float PI = 3.14159265359;
const float TWO_PI = 6.28318530718;

const float speed = 1.0;
const float brightness = 1.4;
const vec3 tint = vec3(0.4, 0.9, 0.6);
const vec3 background = vec3(0.01, 0.02, 0.02);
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

    float t = u_time;

    float grid = 0.018 / gridDensity;
    vec2 cell = mod(pos + grid * 0.5, grid) - grid * 0.5;
    vec2 cellCenter = pos - cell;

    float mask = smoothstep(grid * 0.3 * dotSize, grid * 0.2 * dotSize, length(cell));

    float beamAngle = t * speed * 1.5;
    float cellAngle = atan(cellCenter.y, cellCenter.x);

    float angleDiff = mod(cellAngle - beamAngle + PI, TWO_PI) - PI;

    float beam = exp(-angleDiff * angleDiff * 15.0);
    float trail = exp(-(angleDiff + 0.5) * (angleDiff + 0.5) * 5.0) * 0.4;

    float r = length(cellCenter) * patternScale;
    float distFade = smoothstep(0.0, 0.15, r) * exp(-r * 0.5);

    float bright = (beam + trail) * distFade;

    float vig = 1.0 - length(uv - 0.5) * vignette;
    vig = clamp(vig, 0.0, 1.0);

    vec3 color = mix(background, tint * brightness, bright * mask);
    color *= vig;

    gl_FragColor = composite(color);
}
`;
