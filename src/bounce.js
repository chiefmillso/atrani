import * as THREE from 'three';
import { shared } from './materials.js';
/** Light passed on by the town itself: the lit streets, roofs and sand are pictured from above, blurred, and handed back to the walls that face them. */
export class Bounce {
  constructor(scene) {
    this.scene = scene; const [x, y, w, h] = shared.uOccBox.value.toArray(); this.rt = new THREE.WebGLRenderTarget(256, 288, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.cam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 1, 700); this.cam.position.set(x + w / 2, 420, -(y + h / 2)); this.cam.up.set(0, 0, -1); this.cam.lookAt(x + w / 2, 0, -(y + h / 2)); this.cam.updateMatrixWorld(); this.none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.none.needsUpdate = true; shared.uBounce.value = this.none;
  }
  update(r, hide) {
    shared.uBounce.value = this.none; const was = hide.map((o) => o.visible), old = r.getRenderTarget(), auto = r.shadowMap.needsUpdate; hide.forEach((o) => (o.visible = false));
    r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam); r.setRenderTarget(old); hide.forEach((o, i) => (o.visible = was[i])); shared.uBounce.value = this.rt.texture; void auto;
  }
}
