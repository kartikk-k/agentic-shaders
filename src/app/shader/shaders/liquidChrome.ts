export const FRAGMENT_SHADER: string = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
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

void main() {
  float speed = 0.5;
  float scale = 3.0;
  float warp = 3.0;
  float contrast = 1.2;
  float specPower = 8.0;
  float specStrength = 0.6;
  float tintStrength = 0.3;
  vec3 shadow = vec3(0.05, 0.05, 0.08);
  vec3 silver = vec3(0.5, 0.5, 0.55);
  vec3 highlightColor = vec3(0.95, 0.95, 1.0);
  vec3 tint = vec3(0.3, 0.4, 0.6);

  vec2 position = gl_FragCoord.xy;
  position.y = u_resolution.y - gl_FragCoord.y;

  float t = u_time * speed;

  vec2 uv = (position * 2.0 - u_resolution) / max(min(u_resolution.x, u_resolution.y), 1.0);
  vec2 p = uv * scale;

  float n1 = noise(p + vec2(t, t * 0.6));
  float n2 = noise(p + n1 * warp + vec2(-t * 0.4, t * 0.3));
  float n3 = noise(p * 1.5 + n2 * warp + vec2(t * 0.2, -t * 0.5));

  float chrome = clamp(n3 * 0.5 + 0.5, 0.0, 1.0);
  chrome = pow(chrome, contrast);

  vec3 col = mix(shadow, silver, chrome);
  col = mix(col, highlightColor, smoothstep(0.8, 0.98, chrome));
  col += tint * smoothstep(0.3, 0.6, n1) * tintStrength;

  float spec = pow(max(chrome, 0.0), specPower);
  col += vec3(0.6, 0.6, 0.8) * spec * specStrength;

  gl_FragColor = vec4(col, 1.0);
}
`;
