import { Color } from 'three'

/**
 * The color where the ground meets the sky. The ground fades to it, the sky
 * starts from it and the fog uses it too, so there is no line at the horizon.
 */
export const HORIZON = '#10141f'
/** The color of the ground right beside the city, where its lights spill out. */
const GROUND_GLOW = '#1d2536'
/** How far that light reaches past the city's edge, as a multiple of the city's width. */
const GLOW_REACH = 1.1

/** The color of the plain ground around the city, for a shader. `at` is a place on the ground. The hill behind the city fades into it. */
export const GROUND_COLOR = /* glsl */ `
  uniform vec3 uGlow;
  uniform vec3 uFar;
  uniform float uHalfCity;
  uniform float uReach;
  vec3 groundColor(vec2 at) {
    // Measured from the city's square outline, so the light follows its edges.
    float away = length(max(abs(at) - uHalfCity, 0.0)) / uReach;
    float light = 1.0 - smoothstep(0.0, 1.0, away);
    return mix(uFar, uGlow, light * light);
  }`

export function groundUniforms(citySize: number) {
  return {
    uGlow: { value: new Color(GROUND_GLOW) },
    uFar: { value: new Color(HORIZON) },
    uHalfCity: { value: citySize / 2 },
    uReach: { value: citySize * GLOW_REACH },
  }
}
