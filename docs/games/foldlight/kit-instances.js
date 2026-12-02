import {
  BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Vector3,
} from '../../assets/vendor/three/three.module.js';
import { INSTANCE_SHAPES, emitInstanceShape } from './kit-architecture.js';
import { INSTANCE_APPEARANCE_STRIDE, INSTANCE_TRANSFORM_STRIDE, MeshWriter } from './kit-mesh.js';

const templateLight = { sample: () => 0xff0f };

export function createCityAttributes(data) {
  const count = data.position.length / 3;
  return {
    position: new BufferAttribute(data.position, 3),
    normal: new BufferAttribute(data.normal, 3, true),
    ambient: new BufferAttribute(data.ambient ?? new Uint8Array(count).fill(255), 1, true),
    packedLight: new BufferAttribute(data.light ?? new Uint8Array(count).fill(15), 1),
    packedMaterial: new BufferAttribute(data.material ?? new Uint8Array(count), 1),
    index: new BufferAttribute(data.index, 1),
  };
}

export function setCityAttributes(geometry, attributes) {
  for (const [name, value] of Object.entries(attributes)) {
    if (name === 'index') geometry.setIndex(value);
    else geometry.setAttribute(name, value);
  }
  return attributes;
}

export class KitInstances {
  templates = new Map();
  matrix = new Matrix4();
  scale = new Vector3();

  create(batch, material) {
    const { id, transform, appearance } = batch;
    if (!INSTANCE_SHAPES.includes(id)) throw new Error(`Unknown Strata kit instance: ${id}`);
    let template = this.templates.get(id);
    if (!template) {
      const writer = new MeshWriter(false, false, 1, false, templateLight);
      emitInstanceShape(writer, id);
      template = new BufferGeometry();
      setCityAttributes(template, createCityAttributes(writer.finish()));
      template.computeBoundingBox();
      template.computeBoundingSphere();
      this.templates.set(id, template);
    }
    const count = transform.length / INSTANCE_TRANSFORM_STRIDE;
    const mesh = new InstancedMesh(template, material, count);
    const color = new Float32Array(count * 3);
    for (let n = 0, i = 0, a = 0; n < count; n++, i += INSTANCE_TRANSFORM_STRIDE, a += INSTANCE_APPEARANCE_STRIDE) {
      const x = transform[i], y = transform[i + 1], z = transform[i + 2], yaw = transform[i + 3];
      this.scale.set(transform[i + 4], transform[i + 5], transform[i + 6]);
      this.matrix.makeRotationY(yaw).scale(this.scale).setPosition(x, y, z);
      mesh.setMatrixAt(n, this.matrix);
      color[a] = appearance[a];
      color[a + 1] = appearance[a + 1];
      // The third channel carries exact ambient/tint fields without a fourth
      // attribute: its low byte is AO and its high bits are scalar tint.
      color[a + 2] = 256 * Math.round(128 * transform[i + 7]) + appearance[a + 2];
    }
    mesh.instanceColor = new InstancedBufferAttribute(color, 3);
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    // Fade shrinks toward the template origin. Include those anchor points
    // too so culling remains conservative even for elevated ornaments.
    if (batch.fade) for (let i = 0; i < transform.length; i += INSTANCE_TRANSFORM_STRIDE) {
      mesh.boundingBox.expandByPoint(this.scale.set(transform[i], transform[i + 1], transform[i + 2]));
    }
    return mesh;
  }

  dispose() {
    for (const template of this.templates.values()) template.dispose();
    this.templates.clear();
  }
}
