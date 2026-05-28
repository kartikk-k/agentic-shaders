export const FRAGMENT_SHADER: string = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);

  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    value += a * noise(p);
    p *= 2.0;
    a *= 0.5;
  }
  return value;
}

void main() {
  float speed = 0.3;
  float zoom = 3.0;
  float driftX = 0.08;
  float driftY = 0.02;
  float warp = 2.5;
  float coverage = -0.1;
  vec3 skyColor = vec3(0.05, 0.05, 0.15);
  vec3 cloudColor = vec3(0.6, 0.7, 0.9);
  vec3 warmTint = vec3(0.3, 0.2, 0.1);
  float warmth = 0.5;

  vec2 position = gl_FragCoord.xy;
  position.y = u_resolution.y - gl_FragCoord.y;

  float t = u_time * speed;

  vec2 uv = position / u_resolution;
  uv *= zoom;
  uv += vec2(t * driftX, t * driftY);

  float f1 = fbm(uv);
  float f2 = fbm(uv + f1 * warp + vec2(t * 0.02, t * 0.03));

  vec3 col = mix(skyColor, cloudColor, clamp(f2 + coverage, 0.0, 1.0));
  col += warmTint * f1 * warmth;

  gl_FragColor = vec4(col, 1.0);
}
`;
