import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Stars } from '@react-three/drei'
import { BackSide, Color, type Group } from 'three'
import { GROUND_COLOR, groundUniforms, HORIZON } from './ground.ts'

const ZENITH = '#05070c'

/**
 * Shifts each pixel by less than one step of brightness, in a fixed fine
 * pattern. A slow fade between two dark colors has only a few steps to use,
 * and without this they show up as rings.
 */
const DITHER = /* glsl */ `
  float dither() {
    return (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  }`

/**
 * What surrounds the city, kept quiet so that the city is all there is to
 * look at: a plain dark ground with a soft pool of light around the city's
 * edge, and a night sky with a few stars. The sky follows the camera, so you
 * can never fly past it.
 */
export function Sky({ citySize, animate }: { citySize: number; animate: boolean }) {
  const followRef = useRef<Group>(null)
  const skyUniforms = useMemo(() => ({ uHorizon: { value: new Color(HORIZON) }, uZenith: { value: new Color(ZENITH) } }), [])
  const plainUniforms = useMemo(() => groundUniforms(citySize), [citySize])

  useFrame(({ camera }) => {
    followRef.current?.position.copy(camera.position)
  })

  // Far enough to be behind everything, near enough to stay inside the camera's range.
  const radius = citySize * 8

  return (
    <>
      <group ref={followRef}>
        <mesh scale={radius} renderOrder={-2}>
          <sphereGeometry args={[1, 32, 16]} />
          <shaderMaterial
            side={BackSide}
            depthWrite={false}
            depthTest={false}
            fog={false}
            uniforms={skyUniforms}
            vertexShader={
              /* glsl */ `
              varying vec3 vDirection;
              void main() {
                vDirection = position;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }`
            }
            fragmentShader={
              /* glsl */ `
              uniform vec3 uHorizon;
              uniform vec3 uZenith;
              varying vec3 vDirection;
              ${DITHER}
              void main() {
                float up = clamp(normalize(vDirection).y, 0.0, 1.0);
                gl_FragColor = vec4(mix(uHorizon, uZenith, pow(up, 0.45)), 1.0);
                #include <colorspace_fragment>
                gl_FragColor.rgb += dither();
              }`
            }
          />
        </mesh>
      </group>

      {/* Stars sit beyond the ground's edge, so the ones below the horizon are hidden by it. */}
      <Stars radius={citySize * 16} depth={citySize * 2} count={900} factor={citySize * 0.4} saturation={0} fade speed={animate ? 0.4 : 0} />

      {/* The plain the city stands on. Slightly below zero so it never fights with the city's own slab. */}
      <mesh key={citySize} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
        <circleGeometry args={[citySize * 14, 64]} />
        <shaderMaterial
          fog={false}
          uniforms={plainUniforms}
          vertexShader={
            /* glsl */ `
            varying vec2 vAt;
            void main() {
              vAt = position.xy;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }`
          }
          fragmentShader={
            /* glsl */ `
            varying vec2 vAt;
            ${GROUND_COLOR}
            ${DITHER}
            void main() {
              gl_FragColor = vec4(groundColor(vAt), 1.0);
              #include <colorspace_fragment>
              gl_FragColor.rgb += dither();
            }`
          }
        />
      </mesh>
    </>
  )
}
