import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { BufferAttribute, BufferGeometry, Color } from 'three'
import { createSparkMaterial } from './sparkMaterial.ts'
import { cityTime } from './cityClock.ts'

/**
 * Fireworks over the city: the reward for a secret code (see secrets.ts).
 * A dozen shells climb from the streets and burst above the rooftops.
 *
 * Every spark is one point. Where it is at any moment follows from where and
 * when its shell burst and which way it flew, so the graphics card moves them
 * all and nothing is updated from here after the show starts.
 */

const SHELLS = 14
const SPARKS = 90
/** Seconds from the first launch to the last spark fading. */
export const SHOW_SECONDS = 9
const COLORS = ['#ffd166', '#ff5d8f', '#7bdff2', '#b388ff', '#9cff8f', '#ffffff'].map((hex) => new Color(hex))

/** A repeatable number from 0 to 1. */
function vary(seed: number): number {
  const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453
  return value - Math.floor(value)
}

type FireworksProps = {
  /** A new number starts a new show. */
  show: number
  citySize: number
  /** The tallest building, so the shells burst above it. */
  maxHeight: number
}

export function Fireworks({ show, citySize, maxHeight }: FireworksProps) {
  const geometry = useMemo(() => {
    const count = SHELLS * (SPARKS + 1)
    const center = new Float32Array(count * 3)
    const velocity = new Float32Array(count * 3)
    const timing = new Float32Array(count * 2) // when its shell bursts, and 1 for the rising shell itself
    const color = new Float32Array(count * 3)
    const reach = citySize * 0.11
    let at = 0
    for (let shell = 0; shell < SHELLS; shell++) {
      const seed = show * 31 + shell * 7
      const x = (vary(seed) - 0.5) * citySize * 0.8
      const z = (vary(seed + 1) - 0.5) * citySize * 0.8
      const y = maxHeight * 1.15 + citySize * (0.12 + 0.14 * vary(seed + 2))
      const burstsAt = 0.9 + shell * 0.42 + vary(seed + 3) * 0.3
      const paint = COLORS[(shell + show) % COLORS.length]
      for (let spark = 0; spark <= SPARKS; spark++, at++) {
        center.set([x, y, z], at * 3)
        timing.set([burstsAt, spark === SPARKS ? 1 : 0], at * 2)
        // Evenly spread directions over a ball, each at a slightly different speed.
        const up = 1 - (2 * (spark + 0.5)) / SPARKS
        const around = spark * 2.39996
        const flat = Math.sqrt(Math.max(1 - up * up, 0))
        const speed = reach * (0.75 + 0.25 * vary(seed + spark * 1.3))
        velocity.set([Math.cos(around) * flat * speed, up * speed, Math.sin(around) * flat * speed], at * 3)
        paint.toArray(color, at * 3)
      }
    }
    const made = new BufferGeometry()
    made.setAttribute('position', new BufferAttribute(center, 3))
    made.setAttribute('aVelocity', new BufferAttribute(velocity, 3))
    made.setAttribute('aTiming', new BufferAttribute(timing, 2))
    made.setAttribute('aColor', new BufferAttribute(color, 3))
    return made
  }, [show, citySize, maxHeight])

  const material = useMemo(() => createSparkMaterial(citySize), [citySize])

  // A new show starts now.
  useEffect(() => {
    material.uniforms.uStart.value = cityTime.value
  }, [material, show])

  useEffect(
    () => () => {
      geometry.dispose()
    },
    [geometry],
  )
  useEffect(() => () => material.dispose(), [material])

  useFrame(({ size, viewport, camera }) => {
    // How many pixels one city unit covers at a distance of one unit, so sparks keep their size on any screen.
    const fov = 'fov' in camera ? (camera.fov * Math.PI) / 180 : 0.8
    material.uniforms.uPixels.value = (size.height * viewport.dpr) / (2 * Math.tan(fov / 2))
  })

  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={30} />
}
