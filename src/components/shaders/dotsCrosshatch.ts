export const FRAGMENT_SHADER = `
precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.2;
const vec3 tint = vec3(0.7, 0.5, 0.3);
const vec3 background = vec3(0.02, 0.02, 0.02);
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

    // Grid setup
    float gd = gridDensity * 40.0;
    vec2 grid = vec2(gd * aspect, gd);
    vec2 cell = uv * grid;
    vec2 cellId = floor(cell);
    vec2 cellUv = fract(cell) - 0.5;

    // Dot mask
    float ds = dotSize * 0.3;
    float mask = smoothstep(ds, ds * 0.5, length(cellUv));

    // Pattern scale shorthand
    float ps = patternScale;

    // Diagonal lines one way
    float line1 = sin((cellId.x + cellId.y) * 12.0 * ps + t * 1.5);
    line1 = pow(max(line1, 0.0), 3.0);

    // Diagonal lines other way
    float line2 = sin((cellId.x - cellId.y) * 12.0 * ps - t * 1.2);
    line2 = pow(max(line2, 0.0), 3.0);

    // Horizontal accent
    float line3 = sin(cellId.x * 8.0 * ps + t * 0.8);
    line3 = pow(max(line3, 0.0), 4.0);

    // Combine — whichever line is strongest
    float bright = max(max(line1, line2), line3) * brightness;

    // Apply mask and tint
    vec3 color = background + tint * bright * mask;

    // Vignette
    vec2 vig = uv - 0.5;
    float vigAmount = 1.0 - dot(vig, vig) * vignette * 1.5;
    color *= vigAmount;

    gl_FragColor = composite(color);
}
`;
