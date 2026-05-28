export const FRAGMENT_SHADER: string = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;

void main() {
  vec2 position = gl_FragCoord.xy;
  vec2 size = u_resolution;

  // Parameters
  float speed = 0.35;
  float lineWidth = 0.001;
  float lines = 8.0;
  float spacing = 4.5;
  float channelOffset = 0.03;
  float patternMod = 0.5;
  float rotation = 0.0;
  float scale = 0.35;
  vec2 center = vec2(0.0);
  vec3 color1 = vec3(0.6, 0.2, 1.0);
  vec3 color2 = vec3(1.0, 0.6, 0.2);
  vec3 color3 = vec3(0.2, 1.0, 0.6);
  vec3 background = vec3(0.0);
  float INCREMENT = 0.01;

  // Center and scale UV
  vec2 uv = (position * 2.0 - size) / min(size.x, size.y);
  uv /= scale;
  uv -= center;

  // Apply rotation
  float cs = cos(rotation);
  float sn = sin(rotation);
  uv = vec2(uv.x * cs - uv.y * sn, uv.x * sn + uv.y * cs);

  // Distance: morph between circle (L2) and square (Chebyshev)
  float circle = length(uv);
  float square = max(abs(uv.x), abs(uv.y));
  float morph = sin(u_time * 0.4) * 0.5 + 0.5;
  float d = mix(circle, square, morph);

  // Pattern
  float m = mod(uv.x + uv.y, patternMod);

  float t = u_time * speed;
  int count = int(lines);

  vec3 col = background;

  // Channel 0 (color1 - purple)
  float acc0 = 0.0;
  for (int i = 0; i < 32; i++) {
    if (i >= count) break;
    float f = fract(t - channelOffset * 0.0 + INCREMENT * float(i)) * spacing - d + m;
    acc0 += lineWidth * float(i * i) / max(abs(f), 0.00001);
  }
  col += color1 * acc0;

  // Channel 1 (color2 - orange)
  float acc1 = 0.0;
  for (int i = 0; i < 32; i++) {
    if (i >= count) break;
    float f = fract(t - channelOffset * 1.0 + INCREMENT * float(i)) * spacing - d + m;
    acc1 += lineWidth * float(i * i) / max(abs(f), 0.00001);
  }
  col += color2 * acc1;

  // Channel 2 (color3 - green)
  float acc2 = 0.0;
  for (int i = 0; i < 32; i++) {
    if (i >= count) break;
    float f = fract(t - channelOffset * 2.0 + INCREMENT * float(i)) * spacing - d + m;
    acc2 += lineWidth * float(i * i) / max(abs(f), 0.00001);
  }
  col += color3 * acc2;

  gl_FragColor = vec4(col, 1.0);
}
`;
