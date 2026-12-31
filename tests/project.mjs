
import * as THREE from 'three';
function camFor(aspect) {
  const cam = new THREE.PerspectiveCamera(44, aspect, 0.1, 160);
  const portrait = aspect < 1;
  const boost = portrait ? Math.min(2.65, Math.max(1.2, (1 / aspect) * 1.15)) : 1;
  cam.position.set(0, 6.4 * boost, 16.4 * boost);
  cam.lookAt(0, -2.5, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  return cam;
}
for (const [name, aspect] of [['desk', 1280/800], ['phone', 390/844]]) {
  const cam = camFor(aspect);
  for (const dist of [6, 8, 10, 12]) {
    const ndc = new THREE.Vector3(0, -0.92, 0.5);
    ndc.unproject(cam);
    const dir = ndc.sub(cam.position).normalize();
    const p = cam.position.clone().add(dir.multiplyScalar(dist));
    const v = p.clone().project(cam);
    // screen radius fraction of height: radius / (dist * tan(fov/2))
    const worldR = 0.34;
    const frac = worldR / (dist * Math.tan(THREE.MathUtils.degToRad(22)));
    console.log(name, 'dist', dist, 'pos', p.x.toFixed(2), p.y.toFixed(2), p.z.toFixed(2), 'ndcY', v.y.toFixed(2), 'rFracH', frac.toFixed(2));
  }
}
