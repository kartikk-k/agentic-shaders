export const FRAGMENT_SHADER = `
precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float transparentBg;

const float speed = 1.0;
const float brightness = 1.4;
const vec3 tint = vec3(1.0, 0.2, 0.3);
const vec3 background = vec3(0.02, 0.01, 0.02);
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
    vec2 pos = (uv - 0.5) * vec2(aspect, 1.0);

    float t = u_time * speed;

    // Grid
    float gridSize = 80.0 * gridDensity;
    vec2 grid = uv * gridSize;
    vec2 cell = (floor(grid) + 0.5) / gridSize;
    vec2 local = fract(grid) - 0.5;

    // Dot mask
    float dist = length(local);
    float radius = 0.3 * dotSize;
    float mask = smoothstep(radius, radius - 0.05, dist);

    // Cell in centered coords
    vec2 cellPos = (cell - 0.5) * vec2(aspect, 1.0);

    // Beat pulsing factor
    float beat = 1.0 + 0.1 * pow(sin(t * 3.0), 2.0);

    // Scale cell coords by beat
    vec2 p = cellPos * 3.0 * patternScale / beat;

    // Heart shape using implicit equation: (x^2 + y^2 - 1)^3 - x^2 * y^3 < 0
    float px = p.x;
    float py = p.y;
    float x2 = px * px;
    float y2 = py * py;
    float heartEq = pow(x2 + y2 - 1.0, 3.0) - x2 * py * py * py;

    // Inside heart
    float inside = step(heartEq, 0.0);

    // Edge glow - smooth falloff near the heart boundary
    float edgeDist = abs(heartEq);
    float edgeGlow = exp(-edgeDist * 8.0) * 0.8;

    // Radial gradient from heart center for warmth
    float radial = 1.0 - length(cellPos) * 0.8;
    radial = clamp(radial, 0.0, 1.0);

    // Color composition
    float heartBright = inside * brightness * (0.8 + 0.2 * radial);
    float dimOutside = (1.0 - inside) * 0.15;
    float intensity = heartBright + dimOutside + edgeGlow;

    vec3 color = mix(background, tint * intensity, mask);

    // Add edge glow color even outside dots for definition
    color += tint * edgeGlow * 0.3 * (1.0 - mask);

    // Vignette
    float vig = 1.0 - length(uv - 0.5) * vignette;
    vig = clamp(vig, 0.0, 1.0);
    color *= vig;

    gl_FragColor = composite(color);
}
`;
