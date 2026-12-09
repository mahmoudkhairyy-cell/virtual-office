// office3d.js — المكتب ثلاثي الأبعاد (three.js) + الاختيار بالضغط
let THREE = null;

// بنحمّل three من الملف المحفوظ جوه الريبو، ولو مش موجود نرجع لـ CDN.
export async function loadThree() {
  if (THREE) return THREE;
  const sources = [
    './three.module.min.js',
    'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.min.js',
    'https://unpkg.com/three@0.160.1/build/three.module.min.js',
  ];
  for (const src of sources) {
    try {
      const mod = await import(src);
      if (mod && mod.WebGLRenderer) { THREE = mod; return THREE; }
    } catch (e) { /* جرّب اللي بعده */ }
  }
  throw new Error('three.js مش اتحمّل');
}

const FLOOR_W = 30;
const FLOOR_D = 22;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const PLACES = {
  reception: { x: -11.5, z: 4.5, radius: 15 },
  meeting: { x: -2, z: 4.5, radius: 15 },
  board: { x: 0, z: -10.6, radius: 20 },
};

export function createOffice(container, opts) {
  const options = opts || {};
  const onPick = options.onPick || function () {};

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    if (!renderer.getContext()) throw new Error('no context');
  } catch (e) {
    return null;
  }

  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  // طبقة النصوص: HTML فوق الكانفس عشان العربي يتكتب صح في كل المتصفحات
  const overlay = document.createElement('div');
  overlay.className = 'sceneOverlay';
  container.appendChild(overlay);

  const labels = [];
  const dynamicLabels = [];

  function addLabel(el, x, y, z, pick, dynamic) {
    overlay.appendChild(el);
    if (pick) {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        onPick(pick);
      });
    }
    const entry = { el, pos: new THREE.Vector3(x, y, z) };
    labels.push(entry);
    if (dynamic) dynamicLabels.push(entry);
    return entry;
  }

  function makeLabel(text, dotColor, x, y, z, pick, dynamic, extraClass) {
    const el = document.createElement('div');
    el.className = 'sceneLabel' + (extraClass ? ' ' + extraClass : '');
    const dot = document.createElement('i');
    dot.style.background = dotColor || '#3ddc84';
    const span = document.createElement('span');
    span.textContent = text;
    el.appendChild(dot);
    el.appendChild(span);
    return addLabel(el, x, y, z, pick, dynamic);
  }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0d13);
  scene.fog = new THREE.Fog(0x0a0d13, 42, 78);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 300);
  const cam = { theta: Math.PI / 2 - 0.42, phi: 0.88, radius: 28, target: new THREE.Vector3(0.5, 0.9, -1) };

  scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x1a1d24, 1.15));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(14, 24, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -22;
  sun.shadow.camera.right = 22;
  sun.shadow.camera.top = 22;
  sun.shadow.camera.bottom = -22;
  sun.shadow.camera.far = 70;
  scene.add(sun);
  scene.add(new THREE.AmbientLight(0xffffff, 0.22));

  const std = (color, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.82, metalness: 0.06 }, extra || {}));

  /* ---------------- الأرضية والحوائط ---------------- */
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_W, FLOOR_D), std(0x171c25, { roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.userData = { pickType: 'place', id: 'reception' };
  scene.add(floor);

  const grid = new THREE.GridHelper(FLOOR_W, 30, 0x232c3a, 0x1a212c);
  grid.position.y = 0.01;
  grid.scale.z = FLOOR_D / FLOOR_W;
  scene.add(grid);

  const wallMat = std(0x1d232e, { roughness: 1 });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_W, 4.6), wallMat);
  backWall.position.set(0, 2.3, -FLOOR_D / 2);
  backWall.receiveShadow = true;
  scene.add(backWall);

  const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_D, 4.6), wallMat);
  sideWall.rotation.y = Math.PI / 2;
  sideWall.position.set(-FLOOR_W / 2, 2.3, 0);
  sideWall.receiveShadow = true;
  scene.add(sideWall);

  const strip = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_W, 0.08), new THREE.MeshBasicMaterial({ color: 0xff8a2b }));
  strip.position.set(0, 4.1, -FLOOR_D / 2 + 0.02);
  scene.add(strip);

  /* ---------------- الاستقبال ---------------- */
  const reception = new THREE.Group();
  const counter = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.05, 1.1), std(0x2a3140));
  counter.position.y = 0.55;
  counter.castShadow = true;
  counter.receiveShadow = true;
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.12, 1.3), std(0xff8a2b, { roughness: 0.5 }));
  counterTop.position.y = 1.12;
  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.7, 0.12), std(0x212836));
  backPanel.position.set(0, 0.9, -0.9);
  reception.add(counter, counterTop, backPanel);
  reception.position.set(PLACES.reception.x, 0, PLACES.reception.z);
  const receptionPick = { pickType: 'place', id: 'reception' };
  reception.traverse((o) => { if (o.isMesh) o.userData = receptionPick; });
  scene.add(reception);
  makeLabel('استقبال', '#ff8a2b', PLACES.reception.x, 2.5, PLACES.reception.z, receptionPick, false);

  /* ---------------- غرفة الاجتماعات ---------------- */
  const meeting = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd3ff, transparent: true, opacity: 0.1, roughness: 0.1, metalness: 0 });
  const table = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.12, 32), std(0x30384a));
  table.position.y = 0.75;
  table.castShadow = true;
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.75, 16), std(0x262d3a));
  leg.position.y = 0.37;
  meeting.add(table, leg);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const chair = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 0.55), std(0x252c38));
    chair.position.set(Math.cos(a) * 2.4, 0.37, Math.sin(a) * 2.4);
    chair.castShadow = true;
    meeting.add(chair);
  }
  [[5.6, 0.06, 0.06, 0, 0], [0.06, 0.06, 5.6, 2.8, 0], [0.06, 0.06, 5.6, -2.8, 0]].forEach((w) => {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w[0], 2.4, w[2]), glass);
    pane.position.set(w[3], 1.2, w[4]);
    meeting.add(pane);
  });
  meeting.position.set(PLACES.meeting.x, 0, PLACES.meeting.z);
  const meetingPick = { pickType: 'place', id: 'meeting' };
  meeting.traverse((o) => { if (o.isMesh) o.userData = meetingPick; });
  scene.add(meeting);
  makeLabel('غرفة الاجتماعات', '#7aa2ff', PLACES.meeting.x, 3.1, PLACES.meeting.z, meetingPick, false);

  /* ---------------- لوحة المهام على الحيطة ---------------- */
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 1024;
  boardCanvas.height = 420;
  const boardTex = new THREE.CanvasTexture(boardCanvas);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  const boardMesh = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 3.1), new THREE.MeshBasicMaterial({ map: boardTex }));
  boardMesh.position.set(1.5, 2.4, -FLOOR_D / 2 + 0.06);
  const boardPick = { pickType: 'place', id: 'board' };
  boardMesh.userData = boardPick;
  scene.add(boardMesh);
  makeLabel('لوحة المهام', '#c084fc', 1.5, 4.6, -FLOOR_D / 2 + 0.1, boardPick, false, 'boardLabel');

  function drawBoard(state) {
    const ctx = boardCanvas.getContext('2d');
    const w = boardCanvas.width, h = boardCanvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#10151d';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,138,43,0.55)';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);

    const tasks = (state && state.tasks) || [];
    const rows = [
      { n: tasks.filter((t) => t.status === 'new').length, c: '#7aa2ff' },
      { n: tasks.filter((t) => t.status === 'doing').length, c: '#ffb020' },
      { n: tasks.filter((t) => t.status === 'review').length, c: '#c084fc' },
      { n: tasks.filter((t) => t.status === 'done').length, c: '#3ddc84' },
    ];
    const max = Math.max(1, ...rows.map((r) => r.n));
    const colW = (w - 100) / 4;
    rows.forEach((row, i) => {
      const x = 50 + colW * i;
      const barH = 210 * (row.n / max);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(x + 10, 90, colW - 40, 230);
      ctx.fillStyle = row.c;
      ctx.fillRect(x + 10, 320 - barH, colW - 40, barH);
      ctx.fillStyle = '#e9edf6';
      ctx.font = '800 58px "Segoe UI", Tahoma, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(row.n), x + 10 + (colW - 40) / 2, 70);
    });
    boardTex.needsUpdate = true;
  }

  /* ---------------- نباتات صغيرة ---------------- */
  function plant(x, z) {
    const g = new THREE.Group();
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.4, 12), std(0x3a2f27));
    pot.position.y = 0.2;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), std(0x2f7d4f));
    leaf.position.y = 0.85;
    leaf.scale.set(1, 0.9, 1);
    leaf.castShadow = true;
    g.add(pot, leaf);
    g.position.set(x, 0, z);
    scene.add(g);
  }
  plant(-13.5, -9.5);
  plant(13.5, -9.5);
  plant(-13.5, 9.5);
  plant(13.5, 9.5);

  /* ---------------- الحاجات المتغيّرة (أقسام + أشخاص) ---------------- */
  const dynamic = new THREE.Group();
  scene.add(dynamic);
  let pickables = [];
  let bobbing = [];
  let currentState = null;

  function makeDesk(color) {
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 1.0), std(0x2b3242));
    top.position.y = 0.74;
    top.castShadow = true;
    top.receiveShadow = true;
    const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.74, 0.9), std(0x232935));
    l1.position.set(-1, 0.37, 0);
    const l2 = l1.clone();
    l2.position.x = 1;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.05), std(0x0e1218, { emissive: new THREE.Color(color), emissiveIntensity: 0.35 }));
    screen.position.set(0, 1.05, -0.2);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.1), std(0x1c2230));
    stand.position.set(0, 0.85, -0.2);
    const chair = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 0.12), std(0x252c38));
    chair.position.set(0, 0.55, 0.9);
    g.add(top, l1, l2, screen, stand, chair);
    return g;
  }

  function makeAvatar(member) {
    const g = new THREE.Group();
    const color = new THREE.Color(member.color || '#7aa2ff');
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.5, 4, 12), std(color.getHex(), { roughness: 0.55 }));
    body.position.y = 0.78;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 12), std(0xf0cdac, { roughness: 0.85 }));
    head.position.y = 1.34;
    head.castShadow = true;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.36, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32 }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.03;
    g.add(body, head, disc);
    const pick = { pickType: 'member', id: member.id };
    body.userData = pick;
    head.userData = pick;
    return { group: g, pick };
  }

  function clearDynamic() {
    while (dynamic.children.length) {
      const child = dynamic.children.pop();
      child.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
    }
    while (dynamicLabels.length) {
      const entry = dynamicLabels.pop();
      if (entry.el.parentNode) entry.el.parentNode.removeChild(entry.el);
      const i = labels.indexOf(entry);
      if (i >= 0) labels.splice(i, 1);
    }
    pickables = [];
    bobbing = [];
  }

  function setState(state) {
    currentState = state;
    drawBoard(state);
    clearDynamic();
    const depts = state.departments || [];
    const members = state.members || [];

    depts.forEach((dept, i) => {
      const x = dept.x !== undefined ? dept.x : -9.5 + (i % 4) * 6;
      const z = dept.z !== undefined ? dept.z : -6 + Math.floor(i / 4) * 8;

      const rug = new THREE.Mesh(
        new THREE.PlaneGeometry(5.8, 4.6),
        new THREE.MeshStandardMaterial({ color: new THREE.Color(dept.color), transparent: true, opacity: 0.14, roughness: 1 })
      );
      rug.rotation.x = -Math.PI / 2;
      rug.position.set(x, 0.02, z);
      rug.userData = { pickType: 'dept', id: dept.id };
      dynamic.add(rug);
      pickables.push(rug);

      const desk = makeDesk(dept.color);
      desk.position.set(x, 0, z - 1.1);
      desk.traverse((o) => { if (o.isMesh) { o.userData = { pickType: 'dept', id: dept.id }; pickables.push(o); } });
      dynamic.add(desk);

      makeLabel(dept.name, dept.color, x, 2.55, z - 0.4, { pickType: 'dept', id: dept.id }, true);

      const team = members.filter((m) => m.deptId === dept.id);
      team.forEach((member, j) => {
        const avatar = makeAvatar(member);
        const offset = (j - (team.length - 1) / 2) * 1.35;
        avatar.group.position.set(x + offset, 0, z + 1.5);
        avatar.group.rotation.y = Math.PI + offset * 0.12;
        dynamic.add(avatar.group);
        avatar.group.traverse((o) => { if (o.isMesh) pickables.push(o); });
        bobbing.push({ group: avatar.group, phase: Math.random() * Math.PI * 2, baseY: 0 });
        const avail = member.availability || 'free';
        const dot = avail === 'free' ? '#3ddc84' : avail === 'busy' ? '#ffb020' : avail === 'meeting' ? '#7aa2ff' : '#8d97ab';
        const labelText = avail === 'busy' ? member.name + ' · شغال' : member.name;
        makeLabel(labelText, dot, x + offset, 2.0, z + 1.5, avatar.pick, true, 'member' + (avail === 'busy' ? ' busy' : ''));
      });
    });

    const unassigned = members.filter((m) => !depts.some((d) => d.id === m.deptId));
    unassigned.forEach((member, j) => {
      const avatar = makeAvatar(member);
      avatar.group.position.set(-6 + j * 1.4, 0, 9);
      dynamic.add(avatar.group);
      avatar.group.traverse((o) => { if (o.isMesh) pickables.push(o); });
      bobbing.push({ group: avatar.group, phase: Math.random() * Math.PI * 2, baseY: 0 });
      makeLabel(member.name, '#7aa2ff', -6 + j * 1.4, 2.0, 9, avatar.pick, true, 'member');
    });
  }

  /* ---------------- الكاميرا والتفاعل ---------------- */
  function applyCamera() {
    const r = cam.radius;
    const sp = Math.sin(cam.phi);
    camera.position.set(
      cam.target.x + r * sp * Math.cos(cam.theta),
      cam.target.y + r * Math.cos(cam.phi),
      cam.target.z + r * sp * Math.sin(cam.theta)
    );
    camera.lookAt(cam.target);
  }

  let tween = null;
  function focusOn(x, z, radius) {
    tween = {
      t: 0,
      dur: 620,
      from: { x: cam.target.x, z: cam.target.z, r: cam.radius },
      to: { x, z, r: radius || 18 },
    };
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pointers = new Map();
  let pinchStart = 0;
  let pinchRadius = 0;
  let downInfo = null;

  const dom = renderer.domElement;

  function setPointerFromEvent(e) {
    const rect = dom.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function hitTest(e) {
    setPointerFromEvent(e);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(pickables, false);
    for (const h of hits) {
      const ud = h.object.userData || {};
      if (ud.pickType) return ud;
    }
    return null;
  }

  dom.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { dom.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (pointers.size === 1) downInfo = { x: e.clientX, y: e.clientY, moved: 0, t: Date.now() };
    if (pointers.size === 2) {
      const pts = [...pointers.values()];
      pinchStart = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchRadius = cam.radius;
    }
  });

  dom.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) {
      const ud = hitTest(e);
      dom.style.cursor = ud ? 'pointer' : 'grab';
      return;
    }
    const prev = pointers.get(e.pointerId);
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 2) {
      const pts = [...pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchStart > 0) cam.radius = clamp(pinchRadius * (pinchStart / dist), 12, 58);
      return;
    }

    if (downInfo) downInfo.moved += Math.abs(dx) + Math.abs(dy);
    cam.theta -= dx * 0.0062;
    cam.phi = clamp(cam.phi - dy * 0.0048, 0.32, 1.32);
    tween = null;
  });

  function endPointer(e) {
    const wasSingle = pointers.size === 1;
    pointers.delete(e.pointerId);
    if (wasSingle && downInfo && downInfo.moved < 9 && Date.now() - downInfo.t < 700) {
      const ud = hitTest(e);
      if (ud) onPick(ud);
    }
    if (pointers.size === 0) downInfo = null;
    if (pointers.size < 2) pinchStart = 0;
  }
  dom.addEventListener('pointerup', endPointer);
  dom.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); pinchStart = 0; downInfo = null; });

  dom.addEventListener('wheel', (e) => {
    e.preventDefault();
    cam.radius = clamp(cam.radius + e.deltaY * 0.03, 12, 58);
    tween = null;
  }, { passive: false });

  dom.style.cursor = 'grab';

  /* ---------------- الحجم والرسم ---------------- */
  function resize() {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    camera.aspect = aspect;
    camera.fov = aspect < 1 ? Math.min(74, 46 * (1 + (1 - aspect) * 0.75)) : 46;
    camera.updateProjectionMatrix();
  }
  resize();
  if (window.ResizeObserver) new ResizeObserver(resize).observe(container);
  else window.addEventListener('resize', resize);

  const tmpVec = new THREE.Vector3();
  const clock = new THREE.Clock();
  let running = true;

  function projectRect(cx, cy, cz, hw, hh, w, h) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const corners = [[cx - hw, cy - hh], [cx + hw, cy - hh], [cx - hw, cy + hh], [cx + hw, cy + hh]];
    for (const c of corners) {
      tmpVec.set(c[0], c[1], cz).project(camera);
      if (tmpVec.z > 1) return null;
      const sx = (tmpVec.x * 0.5 + 0.5) * w;
      const sy = (-tmpVec.y * 0.5 + 0.5) * h;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx);
      y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    return { x0, y0, x1, y1 };
  }

  const overlaps = (a, b) => !!b && !(a.x1 < b.x0 || a.x0 > b.x1 || a.y1 < b.y0 || a.y0 > b.y1);

  // بترتب النصوص فوق الكانفس: مفيش لافتة فوق التانية ولا فوق لوحة المهام
  function positionLabels() {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    const compact = w < 620;
    const boardRect = projectRect(1.5, 2.4, -FLOOR_D / 2 + 0.06, 3.8, 1.55, w, h);
    const placed = [];
    for (const entry of labels) {
      const isMember = entry.el.classList.contains('member');
      if (compact && isMember) { entry.el.style.display = 'none'; continue; }
      tmpVec.copy(entry.pos).project(camera);
      if (tmpVec.z > 1) { entry.el.style.display = 'none'; continue; }
      entry.el.style.display = '';
      if (!entry.w) entry.w = entry.el.offsetWidth || 0;
      if (!entry.h) entry.h = entry.el.offsetHeight || 22;
      const half = (entry.w || 0) / 2 + 4;
      const x = clamp((tmpVec.x * 0.5 + 0.5) * w, half, w - half);
      let y = (-tmpVec.y * 0.5 + 0.5) * h;
      let rect = { x0: x - half, x1: x + half, y0: y - entry.h, y1: y };
      let tries = 0;
      const ignoreBoard = entry.el.classList.contains('boardLabel');
      const blocked = () => {
        if (placed.some((p) => overlaps(rect, p))) return true;
        if (!ignoreBoard && boardRect && overlaps(rect, boardRect)) return true;
        return false;
      };
      while (blocked() && tries < 5) {
        y += entry.h + 5;
        rect = { x0: x - half, x1: x + half, y0: y - entry.h, y1: y };
        tries += 1;
      }
      if (y > h - 4) { y = h - 4; rect = { x0: x - half, x1: x + half, y0: y - entry.h, y1: y }; }
      placed.push(rect);
      entry.el.style.transform = 'translate(-50%,-100%) translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
    }
  }

  function frame() {
    if (!running) return;
    const t = clock.getElapsedTime();
    if (tween) {
      tween.t += 16;
      const k = Math.min(1, tween.t / tween.dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      cam.target.x = tween.from.x + (tween.to.x - tween.from.x) * e;
      cam.target.z = tween.from.z + (tween.to.z - tween.from.z) * e;
      cam.radius = tween.from.r + (tween.to.r - tween.from.r) * e;
      if (k >= 1) tween = null;
    }
    bobbing.forEach((b) => {
      b.group.position.y = b.baseY + Math.sin(t * 1.5 + b.phase) * 0.035;
    });
    applyCamera();
    renderer.render(scene, camera);
    positionLabels();
    requestAnimationFrame(frame);
  }
  applyCamera();
  frame();

  return {
    setState,
    resize,
    focus(place) {
      if (PLACES[place]) {
        focusOn(PLACES[place].x, PLACES[place].z, PLACES[place].radius);
        return;
      }
      const dept = ((currentState && currentState.departments) || []).find((d) => d.id === place);
      if (dept) focusOn(dept.x, dept.z, 17);
    },
    reset() {
      cam.target.set(0.5, 0.9, -1);
      cam.radius = 28;
      cam.phi = 0.88;
      cam.theta = Math.PI / 2 - 0.42;
    },
    dispose() {
      running = false;
      renderer.dispose();
      if (dom.parentNode) dom.parentNode.removeChild(dom);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    },
  };
}
