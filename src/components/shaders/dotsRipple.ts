export const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.3;
const vec3 tint = vec3(0.3, 0.7, 1.0);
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
    vec2 res = u_resolution;
    vec2 uv = (gl_FragCoord.xy - 0.5 * res) / res.y;
    float t = u_time * speed;

    float grid = 0.018 / max(gridDensity, 0.01);
    vec2 cell = floor(uv / grid + 0.5) * grid;

    float distToDot = length(uv - cell);
    float pxR = (1.5 / res.y) * dotSize;
    float mask = smoothstep(pxR * 1.4, pxR * 0.6, distToDot);

    // Multiple concentric ripples
    float r = length(cell) * patternScale;
    float bright = sin(r * 15.0 - t * 3.0) * 0.5 + 0.5;
    bright = pow(bright, 2.0);

    // Secondary ripple
    bright += sin(r * 8.0 + t * 1.5) * 0.3;
    bright = clamp(bright, 0.0, 1.0) * brightness;

    // Vignette
    float vig = 1.0 - length(uv) * vignette;
    vig = clamp(vig, 0.0, 1.0);

    vec3 color = mix(background, tint * bright, mask * vig);

    gl_FragColor = composite(color);
}
`;
