import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Renderer, scene, camera and lighting.
export function createStage(canvas, tier) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(tier.dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a1c2c);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(32, 1, 0.3, 200);

  // Key light from the upper left, as in the artwork.
  const key = new THREE.DirectionalLight(0xfff1dc, 2.5);
  key.position.set(-7, 12, 15);
  key.target.position.set(0, 1, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(tier.shadowSize, tier.shadowSize);
  const sc = key.shadow.camera;
  sc.left = -9; sc.right = 9; sc.top = 10.5; sc.bottom = -9; sc.near = 4; sc.far = 40;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.025;
  key.shadow.radius = 5;
  scene.add(key, key.target);

  const fill = new THREE.HemisphereLight(0xcfe0ff, 0x5a3c22, 0.75);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0x9fc4ff, 0.5);
  rim.position.set(9, 3, 8);
  scene.add(rim);

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Narrow portrait screens get a slightly wider lens so the cabinet has presence.
    camera.fov = camera.aspect < 0.8 ? 36 : 32;
    camera.updateProjectionMatrix();
  }

  return { renderer, scene, camera, key, resize };
}
