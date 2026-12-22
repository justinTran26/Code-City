import { AdditiveBlending, ShaderMaterial } from 'three'
import { cityTime } from './cityClock.ts'

/** The surface of the sparks. They move by themselves on the graphics card. */
export function createSparkMaterial(citySize: number): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uTime: cityTime,
      uStart: { value: cityTime.value },
      uSpark: { value: citySize * 0.012 },
      uPixels: { value: 800 },
      uFall: { value: citySize * 0.035 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aVelocity;
      attribute vec2 aTiming;
      attribute vec3 aColor;
      uniform float uTime;
      uniform float uStart;
      uniform float uSpark;
      uniform float uPixels;
      uniform float uFall;
      varying vec4 vColor;
      void main() {
        float t = uTime - uStart - aTiming.x; // seconds since this spark's shell burst
        vec3 at = position;
        float glow;
        if (aTiming.y > 0.5) {
          // The shell itself: climbing from the street to where it bursts.
          float climb = clamp(t / 0.9 + 1.0, 0.0, 1.0);
          at.y *= 1.0 - (1.0 - climb) * (1.0 - climb);
          glow = step(-0.9, t) * step(t, 0.0) * 0.9;
        } else {
          // A spark: thrown outwards, slowed by the air, pulled down, fading out.
          float life = 2.2;
          float flown = (1.0 - exp(-t * 1.9)) / 1.9;
          at += aVelocity * flown * 2.2 - vec3(0.0, uFall * t * t, 0.0);
          glow = step(0.0, t) * pow(clamp(1.0 - t / life, 0.0, 1.0), 1.4);
        }
        vColor = vec4(aColor, glow);
        vec4 seen = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * seen;
        gl_PointSize = max(1.5, uSpark * uPixels / -seen.z) * (0.5 + 0.5 * glow);
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vColor;
      void main() {
        // A soft round dot.
        float fromCenter = length(gl_PointCoord - 0.5) * 2.0;
        float dot = 1.0 - smoothstep(0.2, 1.0, fromCenter);
        if (vColor.a * dot < 0.01) discard;
        gl_FragColor = vec4(vColor.rgb * vColor.a * dot * 1.6, 1.0);
        #include <colorspace_fragment>
      }`,
  })
}
