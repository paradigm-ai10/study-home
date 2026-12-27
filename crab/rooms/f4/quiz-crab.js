// 測驗結果頁的小蝦（quiz.html 用，2026-12-21）：跟首頁同一個 3D 模型（crab-f4.glb），黏土色、暖燈、會呼吸、偶爾揮手。畫在透明的小畫布上。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
export function mount(host) { (async () => {
  const cv = document.createElement('canvas'); host.appendChild(cv);
  const r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NeutralToneMapping;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); const pm = new THREE.PMREMGenerator(r);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.75;
  const key = new THREE.DirectionalLight(0xffdaae, 3.2); key.position.set(-1.6, 3.2, 2.6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 8; key.shadow.bias = -0.0005;
  Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: .1, far: 10 }); scene.add(key);
  const rim = new THREE.DirectionalLight(0xa3aaff, 1.6); rim.position.set(2.2, 1.6, -2.4); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xfff0dc, 0x6b4a5c, 0.7));
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('crab-f4.glb?v=8214f71a'); const model = g.scene;
  const clay = (hex, o = {}) => new THREE.MeshPhysicalMaterial(Object.assign({ color: hex, roughness: 0.78, sheen: 0.5, sheenColor: 0xffb9a0, sheenRoughness: 0.6 }, o));
  const body = clay(0xf5772e, { sheenColor: 0xffc08a }), paper = clay(0xf3c15a, { sheenColor: 0xfff1c9, sheen: 0.25 }), str = clay(0x3a2e5c, { sheenColor: 0x9b8ad0 });
  const eye = new THREE.MeshPhysicalMaterial({ color: 0x0c0a0a, roughness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const nm = (o) => o.userData.name || o.name || '';
  const lump = (o) => { for (let x = o; x && x !== model; x = x.parent) if (/^lump:/.test(nm(x))) return true; return false; };
  model.traverse((o) => {
    if (/^lump:/.test(nm(o))) { o.visible = false; return; } if (!o.isMesh || lump(o)) return;
    const mn = o.material && o.material.name;
    if (mn === 'hit' || mn === 'bubble' || nm(o) === 'eye_lens') { o.visible = false; return; }
    o.material = mn === 'eye' ? eye : mn === 'paper' ? paper : mn === 'string' ? str : body;
    o.castShadow = mn !== 'eye'; o.receiveShadow = true; if (o.isSkinnedMesh) o.frustumCulled = false;
  });
  const rig = new THREE.Group(); rig.add(model); scene.add(rig); rig.rotation.y = -0.32;
  const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: 0.28 })); floor.rotation.x = -Math.PI / 2; floor.position.y = box.min.y; floor.receiveShadow = true; scene.add(floor);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 50); const R = Math.max(size.x, size.y) * 1.75;
  cam.position.set(0, ctr.y + size.y * 0.7, R); cam.lookAt(0, ctr.y + size.y * 0.06, 0);
  const mixer = new THREE.AnimationMixer(model), acts = {};
  g.animations.forEach((src) => { const c = src.clone(); if (c.name !== 'idle') THREE.AnimationUtils.makeClipAdditive(c, Math.ceil(c.duration * 60) + 5, c, 60); const a = mixer.clipAction(c); if (c.name === 'idle') a.play(); else a.setLoop(THREE.LoopOnce, 1); acts[c.name] = a; });
  const play = (n) => { const a = acts[n]; if (a) { a.reset(); a.setEffectiveWeight(1); a.play(); } };
  const fit = () => { const w = host.clientWidth, h = host.clientHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }; fit(); new ResizeObserver(fit).observe(host);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('still');
  const clock = new THREE.Clock(); let t = 0, next = 0.9; const moves = ['wave_R', 'hop', 'wave_L', 'parcel_wiggle', 'eyes_wide'];
  let mi = 0; host.addEventListener('click', () => play('hop')); host.classList.add('is-on');
  (function loop() { const dt = Math.min(clock.getDelta(), 0.05); t += dt; if (!still) { mixer.update(dt); if (t > next) { play(moves[mi++ % moves.length]); next = t + 4.5; } rig.rotation.y = -0.32 + Math.sin(t * 0.6) * 0.08; } else mixer.update(0);
    if (!host.isConnected) { r.dispose(); pm.dispose(); return; }
    r.render(scene, cam); requestAnimationFrame(loop); })();
})().catch((e) => { console.error('quiz-crab', e); host.hidden = true; }); }
