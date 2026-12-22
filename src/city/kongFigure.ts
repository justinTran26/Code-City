import { Bone, type BufferGeometry, type Material, Matrix4, Skeleton, SkinnedMesh } from 'three'
import type { KongPose } from './kong.ts'
import { BONE_STARTS } from './kongBones.ts'

/** One mesh with a skeleton. The bones are not chained: kong.ts works out the place of each of them. */
export function createKongFigure(geometry: BufferGeometry, material: Material): SkinnedMesh {
  const mesh = new SkinnedMesh(geometry, material)
  const bones = BONE_STARTS.map((start) => {
    const bone = new Bone()
    bone.position.set(...start)
    return bone
  })
  const inverses = BONE_STARTS.map(([x, y, z]) => new Matrix4().makeTranslation(-x, -y, -z))
  mesh.add(...bones)
  mesh.bind(new Skeleton(bones, inverses), new Matrix4())
  // His outline changes all the time, and there is only one of him.
  mesh.frustumCulled = false
  mesh.raycast = () => undefined
  return mesh
}

export function showPose({ skeleton }: SkinnedMesh, pose: KongPose): void {
  skeleton.bones.forEach((bone, index) => {
    bone.position.copy(pose.places[index])
    bone.quaternion.copy(pose.turns[index])
  })
}
