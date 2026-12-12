import { BufferAttribute, BufferGeometry, Matrix4, Mesh } from 'three'

// Materials that look the same can share one draw call even if React made
// separate instances of them.
export function materialKey(m) {
  return [m.type, m.color?.getHexString(), m.roughness, m.metalness, m.transparent, m.opacity, m.side, m.clearcoat, m.toneMapped].join('|')
}

const ATTRS = [
  ['position', 3],
  ['normal', 3],
  ['uv', 2],
]

function prepare(geometry, matrix) {
  return (geometry.index ? geometry.toNonIndexed() : geometry.clone()).applyMatrix4(matrix)
}

// Concatenates non-indexed geometries into one (position, normal, uv).
function mergeGeometries(list) {
  const count = list.reduce((n, g) => n + g.attributes.position.count, 0)
  const merged = new BufferGeometry()
  for (const [name, size] of ATTRS) {
    const out = new Float32Array(count * size)
    let offset = 0
    for (const g of list) {
      const attr = g.attributes[name]
      if (attr) out.set(attr.array.subarray(0, attr.count * size), offset)
      offset += g.attributes.position.count * size
    }
    merged.setAttribute(name, new BufferAttribute(out, size))
  }
  list.forEach((g) => g.dispose())
  return merged
}

// Merges every visible mesh under `root` that shares a material (and shadow
// settings) into a single mesh, hiding the originals. Objects for which
// `skip` returns true are left alone together with their children, so
// animated parts keep moving. Returns a function that undoes the merge.
export function batchMeshes(root, { skip = () => false, key = (m) => m.material.uuid } = {}) {
  root.updateWorldMatrix(true, true)
  const toRoot = new Matrix4().copy(root.matrixWorld).invert()
  const buckets = new Map()

  const visit = (obj) => {
    for (const child of obj.children) {
      if (skip(child) || child.userData.batched || !child.visible) continue
      if (child.isMesh && !Array.isArray(child.material) && !child.material.map) {
        const k = `${key(child)}|${child.castShadow}|${child.receiveShadow}`
        if (!buckets.has(k)) buckets.set(k, [])
        buckets.get(k).push(child)
      }
      visit(child)
    }
  }
  visit(root)

  const added = []
  const hidden = []
  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue
    const local = new Matrix4()
    const merged = mergeGeometries(meshes.map((m) => prepare(m.geometry, local.multiplyMatrices(toRoot, m.matrixWorld))))
    if (!merged) continue
    const mesh = new Mesh(merged, meshes[0].material)
    mesh.castShadow = meshes[0].castShadow
    mesh.receiveShadow = meshes[0].receiveShadow
    mesh.userData.batched = true
    mesh.raycast = () => {}
    root.add(mesh)
    added.push(mesh)
    for (const m of meshes) {
      m.visible = false
      hidden.push(m)
    }
  }

  return () => {
    for (const mesh of added) {
      root.remove(mesh)
      mesh.geometry.dispose()
    }
    for (const m of hidden) m.visible = true
  }
}
