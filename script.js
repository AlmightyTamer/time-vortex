/* ─────────────────────────────────────────────
   TIME VORTEX  —  Three.js r128
   Auto-rotating Möbius / torus-vortex with
   glowing wireframe, particles, and drag control
───────────────────────────────────────────── */

(function () {
  'use strict';

  /* ── SCENE SETUP ── */
  const canvas = document.getElementById('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x020b18, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 200);
  camera.position.set(0, 1.5, 7);
  camera.lookAt(0, 0, 0);

  /* ── FOG ── */
  scene.fog = new THREE.FogExp2(0x020b18, 0.045);

  /* ── HELPERS ── */
  const color = {
    cyan:   0x00ffe7,
    green:  0x00ff88,
    blue:   0x0077ff,
    gold:   0xffd060,
    white:  0xffffff,
  };

  function makeMaterial(hex, opacity = 1, linewidth = 1) {
    return new THREE.LineBasicMaterial({
      color: hex,
      transparent: opacity < 1,
      opacity,
      linewidth,
    });
  }

  /* ── MÖBIUS STRIP GEOMETRY ── */
  function buildMobius(R = 2.2, w = 0.9, uSegs = 220, vSegs = 18) {
    const geo = new THREE.BufferGeometry();
    const positions = [];
    const indices   = [];

    for (let i = 0; i <= uSegs; i++) {
      const u = (i / uSegs) * Math.PI * 2;
      for (let j = 0; j <= vSegs; j++) {
        const v = (j / vSegs - 0.5) * w;
        const x = (R + v * Math.cos(u / 2)) * Math.cos(u);
        const y = (R + v * Math.cos(u / 2)) * Math.sin(u);
        const z = v * Math.sin(u / 2);
        positions.push(x, y, z);
      }
    }

    for (let i = 0; i < uSegs; i++) {
      for (let j = 0; j < vSegs; j++) {
        const a = i * (vSegs + 1) + j;
        const b = a + 1;
        const c = (i + 1) * (vSegs + 1) + j;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }

    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  /* SOLID (very faint fill) */
  const solidGeo = buildMobius();
  const solidMat = new THREE.MeshBasicMaterial({
    color: 0x003344,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
  });
  const solidMesh = new THREE.Mesh(solidGeo, solidMat);
  solidMesh.rotation.x = Math.PI / 2;
  scene.add(solidMesh);

  /* WIREFRAME */
  const wireGeo = new THREE.WireframeGeometry(solidGeo);
  const wireMat = new THREE.LineBasicMaterial({
    color: color.cyan,
    transparent: true,
    opacity: 0.45,
  });
  const wireMesh = new THREE.LineSegments(wireGeo, wireMat);
  wireMesh.rotation.x = Math.PI / 2;
  scene.add(wireMesh);

  /* OUTER GLOW RING (slightly larger, blue) */
  function buildMobiusEdge(R = 2.35, w = 1.0, segs = 300) {
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const u = (i / segs) * Math.PI * 2;
      const v = w / 2;
      const x = (R + v * Math.cos(u / 2)) * Math.cos(u);
      const y = (R + v * Math.cos(u / 2)) * Math.sin(u);
      const z = v * Math.sin(u / 2);
      pts.push(new THREE.Vector3(x, y, z));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }

  const edgeGeoA = buildMobiusEdge(2.35,  1.0);
  const edgeGeoB = buildMobiusEdge(2.35, -1.0);

  [edgeGeoA, edgeGeoB].forEach((geo, i) => {
    const mat = new THREE.LineBasicMaterial({
      color: i === 0 ? color.cyan : color.green,
      transparent: true,
      opacity: 0.9,
    });
    const line = new THREE.Line(geo, mat);
    line.rotation.x = Math.PI / 2;
    scene.add(line);
  });

  /* SPINE LINE (center of strip) */
  const spineGeo = buildMobiusEdge(2.2, 0);
  const spineLine = new THREE.Line(spineGeo,
    new THREE.LineBasicMaterial({ color: color.white, transparent: true, opacity: 0.2 })
  );
  spineLine.rotation.x = Math.PI / 2;
  scene.add(spineLine);

  /* ── STRUCTURAL RIBS (triangular struts along strip) ── */
  function buildRibs(R = 2.2, w = 0.9, count = 80) {
    const pts = [];
    for (let i = 0; i < count; i++) {
      const u = (i / count) * Math.PI * 2;
      const vA =  w / 2;
      const vB = -w / 2;
      const mkPt = (v) => new THREE.Vector3(
        (R + v * Math.cos(u / 2)) * Math.cos(u),
        (R + v * Math.cos(u / 2)) * Math.sin(u),
        v * Math.sin(u / 2)
      );
      pts.push(mkPt(vA), mkPt(vB));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }

  const ribGeo = buildRibs();
  const ribMat = new THREE.LineBasicMaterial({ color: color.blue, transparent: true, opacity: 0.35 });
  const ribs   = new THREE.LineSegments(ribGeo, ribMat);
  ribs.rotation.x = Math.PI / 2;
  scene.add(ribs);

  /* ── FLOATING PARTICLE FIELD ── */
  function buildParticles(count = 600, spread = 5.5) {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      // Bias particles near the torus radius
      const angle  = Math.random() * Math.PI * 2;
      const radius = 1.6 + Math.random() * 2.0;
      const height = (Math.random() - 0.5) * 2.5;
      pos[i * 3]     = Math.cos(angle) * radius;
      pos[i * 3 + 1] = height;
      pos[i * 3 + 2] = Math.sin(angle) * radius;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: color.cyan,
      size: 0.022,
      transparent: true,
      opacity: 0.55,
      sizeAttenuation: true,
    });
    return new THREE.Points(geo, mat);
  }

  const particles = buildParticles();
  scene.add(particles);

  /* ── AMBIENT + POINT LIGHTS (affect MeshBasicMaterial? No—but kept for potential phong) ── */

  /* ── PIVOT GROUP (all geometry rotates together) ── */
  const pivot = new THREE.Group();
  pivot.add(solidMesh, wireMesh, ribs, particles);
  // Edge lines and spine rotate with mobius x-rotation already applied, re-parent them:
  scene.remove(solidMesh, wireMesh, ribs, particles);

  const mobiusGroup = new THREE.Group();
  mobiusGroup.rotation.x = Math.PI / 2;
  mobiusGroup.add(solidMesh, wireMesh, ribs);

  // Reset individual rotations since group handles it
  solidMesh.rotation.x = 0;
  wireMesh.rotation.x  = 0;
  ribs.rotation.x      = 0;

  // Edge lines
  const edgeGroup = new THREE.Group();
  edgeGroup.rotation.x = Math.PI / 2;
  const edgeLineA = new THREE.Line(edgeGeoA,
    new THREE.LineBasicMaterial({ color: color.cyan,  transparent: true, opacity: 0.9 }));
  const edgeLineB = new THREE.Line(edgeGeoB,
    new THREE.LineBasicMaterial({ color: color.green, transparent: true, opacity: 0.9 }));
  const spineLineG = new THREE.Line(spineGeo,
    new THREE.LineBasicMaterial({ color: color.white, transparent: true, opacity: 0.2 }));
  edgeGroup.add(edgeLineA, edgeLineB, spineLineG);

  pivot.add(mobiusGroup, edgeGroup, particles);
  scene.add(pivot);

  /* Tilt pivot for a nice cinematic angle */
  pivot.rotation.x = 0.28;

  /* ── DRAG / TOUCH CONTROL ── */
  let isDragging = false;
  let prevX = 0, prevY = 0;
  let velX = 0, velY = 0;

  /* Auto-rotate speed (radians/frame) */
  const AUTO_SPEED = 0.004;

  function onPointerDown(e) {
    isDragging = true;
    const pt = e.touches ? e.touches[0] : e;
    prevX = pt.clientX;
    prevY = pt.clientY;
    velX = velY = 0;
  }

  function onPointerMove(e) {
    if (!isDragging) return;
    const pt = e.touches ? e.touches[0] : e;
    const dx = pt.clientX - prevX;
    const dy = pt.clientY - prevY;
    velX = dx * 0.012;
    velY = dy * 0.012;
    pivot.rotation.y += velX;
    pivot.rotation.x += velY;
    prevX = pt.clientX;
    prevY = pt.clientY;
  }

  function onPointerUp() { isDragging = false; }

  canvas.addEventListener('mousedown',  onPointerDown,  { passive: true });
  canvas.addEventListener('mousemove',  onPointerMove,  { passive: true });
  canvas.addEventListener('mouseup',    onPointerUp,    { passive: true });
  canvas.addEventListener('touchstart', onPointerDown,  { passive: true });
  canvas.addEventListener('touchmove',  onPointerMove,  { passive: true });
  canvas.addEventListener('touchend',   onPointerUp,    { passive: true });

  /* ── TIMER UI ── */
  const timerEl = document.getElementById('timer');
  let seconds = 4 * 3600 + 14 * 60 + 8;
  setInterval(() => {
    seconds++;
    const h = String(Math.floor(seconds / 3600)).padStart(2, '0');
    const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
    const s = String(seconds % 60).padStart(2, '0');
    timerEl.textContent = `${h}:${m}:${s}`;
  }, 1000);

  /* ── GLOW PULSE ── */
  let t = 0;

  /* ── RESIZE ── */
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  /* ── RENDER LOOP ── */
  function animate() {
    requestAnimationFrame(animate);
    t += 0.016;

    /* Auto-rotate when not dragging */
    if (!isDragging) {
      pivot.rotation.y += AUTO_SPEED;
      /* Momentum decay */
      velX *= 0.92;
      velY *= 0.92;
    } else {
      /* Slight momentum continuation */
      pivot.rotation.y += velX * 0.15;
    }

    /* Particles slow counter-rotate for depth */
    particles.rotation.y -= 0.0008;

    /* Pulse glow on edges */
    const pulse = 0.75 + 0.25 * Math.sin(t * 1.8);
    edgeLineA.material.opacity = pulse;
    edgeLineB.material.opacity = 0.6 + 0.4 * Math.sin(t * 1.3 + 1.2);

    /* Subtle wire flicker */
    wireMesh.material.opacity = 0.3 + 0.15 * Math.sin(t * 2.5);

    renderer.render(scene, camera);
  }

  animate();
})();
