export const FRAGMENT_SHADER: string = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;

float hash1(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

vec2 hash2(vec2 p) {
  return vec2(
    fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453),
    fract(sin(dot(p, vec2(269.5, 183.3))) * 43758.5453)
  );
}

void main() {
  float speed = 1.0;
  float layers = 6.0;
  float baseScale = 20.0;
  float scaleStep = 15.0;
  float density = 0.4;
  float starSize = 0.04;
  float twinkleSpeed = 3.0;
  float twinkleAmount = 0.3;
  vec3 starColor = vec3(0.8, 0.85, 1.0);
  vec3 background = vec3(0.02, 0.02, 0.05);

  vec2 position = gl_FragCoord.xy;
  position.y = u_resolution.y - gl_FragCoord.y;

  vec2 uv = position / max(u_resolution, vec2(1.0));

  float thresh = 1.0 - density;
  float ssz = starSize;
  float amt = twinkleAmount;
  vec3 starRGB = starColor;

  vec3 col = vec3(0.0);

  for (int i = 0; i < 8; i++) {
    float fl = float(i);
    if (fl >= layers) break;

    float sc = baseScale + fl * scaleStep;
    float lspd = (0.03 + fl * 0.02) * speed;
    float bri = max(0.0, 1.0 - fl * 0.25);

    vec2 st = uv * sc;
    st.y += u_time * lspd * sc;

    vec2 cell = floor(st);
    vec2 f = fract(st);

    float h = hash1(cell);
    if (h > thresh) {
      vec2 center = hash2(cell);
      float d = length(f - center);
      float twink = sin(u_time * twinkleSpeed + h * 100.0) * amt + (1.0 - amt);
      float falloff = 1.0 - smoothstep(0.0, ssz, d);
      float core = exp(-d * d / (ssz * ssz * 0.15)) * 0.6;
      col += starRGB * ((falloff + core) * twink * bri);
    }
  }

  col = background + col;

  gl_FragColor = vec4(col, 1.0);
}
`;
