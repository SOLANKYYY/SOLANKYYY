// HDRI lighting: the night sky HDRI, brightened, with coloured light sources added in HDR.
// Everything shiny in the scene takes its light and its reflections from this.
import * as THREE from 'three';

export function hdriLighting(renderer, hdri, skyRotation) {
  const env = new THREE.Scene();
  env.background = hdri; env.backgroundIntensity = 2.2; env.backgroundRotation.copy(skyRotation);
  // az: degrees round from the viewer's side, el: degrees up, w/h: size, tilt: lean of the strip
  function light(az, el, w, h, colour, power, tilt = 0) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(power), side: THREE.DoubleSide }));
    const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
    m.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(10); m.lookAt(0, 0, 0); m.rotateZ(tilt); env.add(m);
  }
  // behind the viewer: these draw the glints across the front of the letters
  light(-30, 6, 1.1, 9, 0x22d3ee, 5, -.55);
  light(-7, 8, .28, 9, 0xffffff, 5.5, -.55);
  light(14, 2, .7, 9, 0x8b5cf6, 4.5, -.55);
  light(33, 8, 1.1, 9, 0xf472b6, 5, -.55);
  light(0, 46, 9, 3, 0xdbe6ff, 1.1);
  // behind the objects: bright edges on the core, the shards and the towers
  light(142, 16, 1.4, 6, 0x22d3ee, 6, .3);
  light(-142, 16, 1.4, 6, 0xf472b6, 6, -.3);
  light(180, 3, 9, .5, 0xffb36b, 2);
  light(90, 62, 5, 2, 0x8b5cf6, 3.5);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(env, 0, .1, 100).texture;
  pmrem.dispose();
  return texture;
}
