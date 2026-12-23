import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, type BufferGeometry, Color, DataTexture, DoubleSide, InstancedBufferAttribute, type InstancedMesh } from 'three'
import { createPropMaterial } from './propShapes.ts'
import { createSparkMaterial } from './sparkMaterial.ts'
import { buildSignShape, createSignMaterial } from './textSigns.ts'

/**
 * Some things are not in the city from the start: the mark on a selected
 * building, the way of a trip, and the tracks and vehicles of a repo whose
 * imports arrive late. The graphics card would build the program for such a
 * surface at the moment it first shows, and the picture would stop for it.
 *
 * So one speck of each kind of surface is drawn behind the loading screen,
 * together with the city. After that they are hidden but stay, because a
 * program is thrown away with the last surface that uses it.
 *
 * A new kind of surface that shows up late needs a line here. What counts is
 * not its color but how it is drawn: see-through, from which side, with fog,
 * with a picture on it, drawn once or many times over, and whether its shape
 * says which way each side faces. Shapes made by hand here do not say that.
 */
export function Rehearsal({ over }: { over: boolean }) {
  const { speck, bare, picture, sparks, board, sign, prop } = useMemo(() => {
    const speck = new BoxGeometry(1, 1, 1)
    speck.setAttribute('color', new BufferAttribute(new Float32Array(speck.getAttribute('position').count * 3), 3))
    const bare = speck.clone().deleteAttribute('normal')
    const picture = new DataTexture(new Uint8Array(4), 1, 1)
    picture.needsUpdate = true
    // The roadworks, the ghosts on dead code and the signs of a Friday.
    const board = buildSignShape()
    board.setAttribute('aCell', new InstancedBufferAttribute(new Float32Array(4), 4))
    return { speck, bare, picture, sparks: createSparkMaterial(1), board, sign: createSignMaterial(picture), prop: createPropMaterial('cone') }
  }, [])
  useEffect(
    () => () => {
      speck.dispose()
      bare.dispose()
      picture.dispose()
      sparks.dispose()
      board.dispose()
      sign.dispose()
      prop.dispose()
    },
    [speck, bare, picture, sparks, board, sign, prop],
  )

  const manyRef = useRef<InstancedMesh>(null)
  const propRef = useRef<InstancedMesh>(null)
  const signRef = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    for (const each of [manyRef, propRef, signRef]) each.current?.setColorAt(0, new Color('#000000'))
  }, [])

  const mesh = { geometry: speck, frustumCulled: false, raycast: () => null }
  const many = { args: [speck, undefined, 1] as [BufferGeometry, undefined, number], frustumCulled: false, raycast: () => null }
  return (
    // Too small to see, even without the loading screen in front of it.
    <group scale={1e-5} visible={!over}>
      {/* The outline of the selected building, its beam of light, and its ring. Then the way of a trip. */}
      <mesh {...mesh}>
        <meshBasicMaterial side={BackSide} transparent fog={false} toneMapped={false} />
      </mesh>
      <mesh {...mesh}>
        <meshBasicMaterial map={picture} transparent blending={AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
      </mesh>
      <mesh {...mesh}>
        <meshBasicMaterial transparent depthWrite={false} fog={false} toneMapped={false} />
      </mesh>
      <mesh {...mesh} geometry={bare}>
        <meshBasicMaterial side={DoubleSide} transparent depthTest={false} depthWrite={false} fog={false} toneMapped={false} />
      </mesh>
      {/* Tracks, stations, the arrows and pillars along the tracks. */}
      <mesh {...mesh} geometry={bare}>
        <meshBasicMaterial vertexColors side={DoubleSide} />
      </mesh>
      <mesh {...mesh} material={prop} />
      <instancedMesh {...many} args={[bare, undefined, 1]}>
        <meshBasicMaterial side={DoubleSide} toneMapped={false} />
      </instancedMesh>
      <instancedMesh {...many}>
        <meshBasicMaterial />
      </instancedMesh>
      {/* Vehicles, their headlights, and the arcs and beams of trips. */}
      <instancedMesh {...many} ref={manyRef}>
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh {...many}>
        <meshBasicMaterial map={picture} transparent blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
      </instancedMesh>
      <instancedMesh {...many}>
        <meshBasicMaterial transparent depthWrite={false} fog={false} toneMapped={false} />
      </instancedMesh>
      <instancedMesh {...many} args={[speck, prop, 1]} ref={propRef} />
      <instancedMesh {...many} args={[board, sign, 1]} ref={signRef} />
      <points geometry={bare} material={sparks} frustumCulled={false} raycast={() => null} />
    </group>
  )
}
