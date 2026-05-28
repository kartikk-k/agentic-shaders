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
  vec3 color1 = vec3(0.2, 0.8, 1.0);
  vec3 color2 = vec3(1.0, 0.3, 0.5);
  vec3 color3 = vec3(0.3, 1.0, 0.4);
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

  // Distance (wavy circle) and pattern
  float r = length(uv);
  float a = atan(uv.y, uv.x);
  float wave = sin(a * 6.0 + u_time * 0.8) * 0.15 + sin(a * 3.0 - u_time * 0.5) * 0.1;
  float d = r + wave;
  float m = mod(uv.x + uv.y, patternMod);

  float t = u_time * speed;
  int count = int(lines);

  vec3 col = background;

  // Channel 0 (color1)
  float acc0 = 0.0;
  for (int i = 0; i < 32; i++) {
    if (i >= count) break;
    float f = fract(t - channelOffset * 0.0 + INCREMENT * float(i)) * spacing - d + m;
    acc0 += lineWidth * float(i * i) / max(abs(f), 0.00001);
  }
  col += color1 * acc0;

  // Channel 1 (color2)
  float acc1 = 0.0;
  for (int i = 0; i < 32; i++) {
    if (i >= count) break;
    float f = fract(t - channelOffset * 1.0 + INCREMENT * float(i)) * spacing - d + m;
    acc1 += lineWidth * float(i * i) / max(abs(f), 0.00001);
  }
  col += color2 * acc1;

  // Channel 2 (color3)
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
