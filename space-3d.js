/* ==========================================================================
   space-3d.js — 数学小飞船 Three.js 三维太空探索互动引擎
   「方案 C 星际航线 + 方案 A 巨型 3D 小火箭」融合版
   特性：
   - 100% 本地 vendored Three.js（零外部大模型下载，PWA 离线秒开）
   - 程序化皮克斯粘土玩具风 3D 几何体 + 高清 Canvas 卡通纹理（笑脸宇航员舷窗、
     星球云纹/陨石坑、发光星光航道、已插旗月球、明日神秘 ? 土星、实时火焰粒子）
   - 手指/鼠标 360° 轻划旋转宇宙（带弹性回正阻尼）+ 点击火箭翻滚喷星互动
   - 点火发射：3D 蓄力抖动 → 能量冲击波 → 火箭冲天 + 超光速星轨（Warp）跃迁
   - 离开首页/后台自动暂停渲染循环（做题时 GPU 0% 占用）；支持减速/暂停与 WebGL 兜底
   ========================================================================== */

import * as THREE from './vendor/three/three.module.min.js';

const PLANET_PALETTES = {
  moon:    { oceanA: '#38bdf8', oceanB: '#1d4ed8', landA: '#86efac', landB: '#34d399', crater: '#60a5fa', glow: '#38bdf8', ring: null },
  mercury: { oceanA: '#60a5fa', oceanB: '#2563eb', landA: '#fde68a', landB: '#f59e0b', crater: '#93c5fd', glow: '#60a5fa', ring: null },
  venus:   { oceanA: '#fbbf24', oceanB: '#d97706', landA: '#fef3c7', landB: '#fb923c', crater: '#f59e0b', glow: '#fbbf24', ring: null },
  mars:    { oceanA: '#fb7185', oceanB: '#e11d48', landA: '#fdba74', landB: '#f97316', crater: '#fda4af', glow: '#fb7185', ring: null },
  saturn:  { oceanA: '#38bdf8', oceanB: '#3b82f6', landA: '#fde68a', landB: '#67e8f9', crater: '#93c5fd', glow: '#7dd3fc', ring: '#fde047' },
  jupiter: { oceanA: '#f59e0b', oceanB: '#b45309', landA: '#fef3c7', landB: '#fb7185', crater: '#fde68a', glow: '#fbbf24', ring: '#fef08a' },
  uranus:  { oceanA: '#22d3ee', oceanB: '#0284c7', landA: '#e0f2fe', landB: '#67e8f9', crater: '#bae6fd', glow: '#67e8f9', ring: '#bae6fd' },
  galaxy:  { oceanA: '#818cf8', oceanB: '#4338ca', landA: '#f472b6', landB: '#38bdf8', crater: '#c4b5fd', glow: '#a78bfa', ring: '#f472b6' },
};

/* ---------- 程序化高清 Canvas 贴图工具（零外部图片依赖） ---------- */

function createGlowSpriteTexture(innerColor, midColor, outerColor = 'rgba(0,0,0,0)') {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.38, midColor);
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlanetTexture(palette) {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, palette.oceanA);
  bg.addColorStop(0.58, palette.oceanB);
  bg.addColorStop(1, palette.oceanB);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 柔和卡通大陆斑块（无锐利噪点，贴近皮克斯玩具绘本感）
  const landGrad = ctx.createLinearGradient(0, 24, 0, 228);
  landGrad.addColorStop(0, palette.landA);
  landGrad.addColorStop(1, palette.landB);
  ctx.fillStyle = landGrad;
  const blobs = [
    [90, 96, 66, 36, -0.2],
    [138, 124, 44, 28, 0.3],
    [280, 82, 74, 34, 0.15],
    [336, 130, 56, 30, -0.25],
    [438, 108, 62, 34, 0.1],
    [210, 174, 68, 28, -0.1],
    [46, 166, 48, 24, 0.2],
  ];
  for (const [x, y, rx, ry, rot] of blobs) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 圆润浅色小陨石坑
  const craters = [
    [168, 164, 15],
    [244, 126, 11],
    [392, 168, 18],
    [72, 138, 10],
    [318, 184, 12],
    [468, 148, 13],
  ];
  for (const [x, y, r] of craters) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(15, 23, 66, 0.14)';
    ctx.beginPath();
    ctx.arc(x + r * 0.14, y + r * 0.14, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }

  // 极地暖光帽
  const cap = ctx.createLinearGradient(0, 0, 0, 42);
  cap.addColorStop(0, 'rgba(255, 255, 255, 0.52)');
  cap.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = cap;
  ctx.fillRect(0, 0, w, 42);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function createMysteryPlanetTexture() {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#c4b5fd');
  g.addColorStop(0.32, '#818cf8');
  g.addColorStop(0.68, '#6366f1');
  g.addColorStop(1, '#312e81');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // 柔和丝带条纹（类土星梦幻星云带）
  const bands = [
    [54, 18, 'rgba(233, 213, 255, 0.45)'],
    [98, 22, 'rgba(191, 219, 254, 0.35)'],
    [146, 16, 'rgba(244, 114, 182, 0.25)'],
    [188, 20, 'rgba(196, 181, 253, 0.32)'],
  ];
  for (const [y, bh, col] of bands) {
    ctx.fillStyle = col;
    ctx.fillRect(0, y, w, bh);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function createMoonTexture() {
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#fef9c3');
  g.addColorStop(0.55, '#fde68a');
  g.addColorStop(1, '#d4b483');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const pits = [
    [48, 46, 13], [116, 78, 17], [186, 48, 12],
    [224, 82, 10], [84, 34, 8], [154, 92, 9],
  ];
  for (const [x, y, r] of pits) {
    ctx.fillStyle = 'rgba(146, 104, 48, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.beginPath();
    ctx.arc(x + r * 0.14, y + r * 0.14, r * 0.65, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAstronautPortholeTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  // 舷窗梦幻浅蓝玻璃底色
  const bg = ctx.createRadialGradient(cx - 24, cy - 28, 12, cx, cy, 124);
  bg.addColorStop(0, '#e0f2fe');
  bg.addColorStop(0.6, '#7dd3fc');
  bg.addColorStop(1, '#0284c7');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // 小宇航员白色宇航服肩膀
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 92, 74, 48, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fb923c';
  ctx.fillRect(cx - 32, cy + 72, 64, 14);

  // 白色圆圆头盔外圈
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy + 6, 68, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 6;
  ctx.stroke();

  // 头盔面罩底色
  ctx.fillStyle = '#ffe4c4';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 12, 48, 42, 0, 0, Math.PI * 2);
  ctx.fill();

  // 可爱刘海
  ctx.fillStyle = '#5b3a29';
  ctx.beginPath();
  ctx.arc(cx, cy - 10, 44, Math.PI * 1.08, Math.PI * 1.92);
  ctx.quadraticCurveTo(cx + 12, cy - 8, cx, cy - 18);
  ctx.quadraticCurveTo(cx - 16, cy - 4, cx - 42, cy - 8);
  ctx.fill();

  // 亮晶晶大眼睛
  for (const dx of [-18, 18]) {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(cx + dx, cy + 10, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + dx - 2.5, cy + 7.5, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // 粉粉小腮红
  ctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
  ctx.beginPath();
  ctx.ellipse(cx - 30, cy + 20, 9, 5.5, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 30, cy + 20, 9, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 开心笑嘴
  ctx.strokeStyle = '#9a3412';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy + 16, 13, 0.18 * Math.PI, 0.82 * Math.PI);
  ctx.stroke();

  // 玻璃反光月牙
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.beginPath();
  ctx.ellipse(cx - 46, cy - 48, 28, 14, -0.55, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createQuestionSpriteTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  g.addColorStop(0, 'rgba(253, 224, 71, 0.45)');
  g.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.font = '900 76px "PingFang SC", "Nunito", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#92400e';
  ctx.strokeText('?', 64, 66);
  const fg = ctx.createLinearGradient(0, 22, 0, 102);
  fg.addColorStop(0, '#fef9c3');
  fg.addColorStop(0.55, '#fde047');
  fg.addColorStop(1, '#f97316');
  ctx.fillStyle = fg;
  ctx.fillText('?', 64, 66);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ---------- 3D 玩具建模工厂 ---------- */

function buildChubbyRocket() {
  const rocket = new THREE.Group();
  rocket.name = 'HeroRocket';

  // 1) 圆润光滑皮克斯风流线火箭机身（必须从下到上排列顶点，确保 LatheGeometry 外法线朝外！）
  const bodyPts = [
    new THREE.Vector2(0.001, -0.94),
    new THREE.Vector2(0.355, -0.94),
    new THREE.Vector2(0.465, -0.78),
    new THREE.Vector2(0.575, -0.34),
    new THREE.Vector2(0.615, 0.12),
    new THREE.Vector2(0.585, 0.42),
    new THREE.Vector2(0.515, 0.68),
  ];
  const bodyGeo = new THREE.LatheGeometry(bodyPts, 44);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xfffaf2,
    roughness: 0.24,
    metalness: 0.04,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  rocket.add(bodyMesh);

  // 2) 圆润可爱的珊瑚红玩具鼻锥帽（同样从下到上排列，无缝贴合机身且外法线饱满受光！）
  const nosePts = [
    new THREE.Vector2(0.516, 0.678),
    new THREE.Vector2(0.39, 0.98),
    new THREE.Vector2(0.24, 1.20),
    new THREE.Vector2(0.11, 1.30),
    new THREE.Vector2(0.001, 1.32),
  ];
  const noseGeo = new THREE.LatheGeometry(nosePts, 44);
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xff5a36,
    roughness: 0.22,
    metalness: 0.06,
    emissive: 0x430d04,
    emissiveIntensity: 0.18,
  });
  rocket.add(new THREE.Mesh(noseGeo, redMat));

  // 3) 底部暖金能量腰带环
  const beltGeo = new THREE.TorusGeometry(0.49, 0.052, 16, 40);
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.24,
    metalness: 0.35,
    emissive: 0x92400e,
    emissiveIntensity: 0.26,
  });
  const belt = new THREE.Mesh(beltGeo, goldMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = -0.64;
  rocket.add(belt);

  // 4) 3 片对称弧形玩具大尾翼（左前、右前、正后方 120° 对称分布，正面绝不挡机身！）
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0.26);
  finShape.quadraticCurveTo(0.44, 0.04, 0.48, -0.50);
  finShape.quadraticCurveTo(0.42, -0.64, 0.24, -0.50);
  finShape.lineTo(0, -0.24);
  finShape.closePath();

  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.026,
    bevelSegments: 4,
  });
  finGeo.translate(0, 0, -0.04);

  for (let i = 0; i < 3; i++) {
    const finWrap = new THREE.Group();
    // -30°（右前）、+90°（正背 -Z）、+210°（左前），正面呈现完美左右双翼剪影
    const angle = (i * Math.PI * 2) / 3 - Math.PI / 6;
    finWrap.rotation.y = angle;
    const fin = new THREE.Mesh(finGeo, redMat);
    fin.position.set(0.44, -0.46, 0);
    finWrap.add(fin);
    rocket.add(finWrap);
  }

  // 5) 金属喷口
  const nozzleGeo = new THREE.CylinderGeometry(0.24, 0.34, 0.24, 24);
  const nozzleMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.32,
    metalness: 0.65,
  });
  const nozzle = new THREE.Mesh(nozzleGeo, nozzleMat);
  nozzle.position.y = -1.03;
  rocket.add(nozzle);

  // 6) 正面大圆金银边舷窗 + 可爱笑脸宇航员（z=0.612 贴紧机身外表面且绝不被机身遮挡！）
  const portholeGroup = new THREE.Group();
  portholeGroup.position.set(0, 0.14, 0.612);

  const rimGeo = new THREE.TorusGeometry(0.30, 0.054, 18, 36);
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.45,
  });
  portholeGroup.add(new THREE.Mesh(rimGeo, rimMat));

  const innerRim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.024, 12, 32), goldMat);
  innerRim.position.z = 0.026;
  portholeGroup.add(innerRim);

  const glassGeo = new THREE.CircleGeometry(0.27, 32);
  const glassMat = new THREE.MeshBasicMaterial({
    map: createAstronautPortholeTexture(),
  });
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.position.z = 0.022;
  portholeGroup.add(glassMesh);

  rocket.add(portholeGroup);

  // 7) 双层饱满发光动态推进火焰（先翻转再下移，使锥底紧贴喷口、焰尖垂直朝下！）
  const flameGroup = new THREE.Group();
  flameGroup.position.y = -1.12;

  const outerFlameGeo = new THREE.ConeGeometry(0.29, 0.96, 20);
  outerFlameGeo.rotateX(Math.PI);
  outerFlameGeo.translate(0, -0.48, 0);
  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xff7b1a,
    transparent: true,
    opacity: 0.95,
  });
  const outerFlame = new THREE.Mesh(outerFlameGeo, outerFlameMat);
  flameGroup.add(outerFlame);

  const innerFlameGeo = new THREE.ConeGeometry(0.17, 0.64, 16);
  innerFlameGeo.rotateX(Math.PI);
  innerFlameGeo.translate(0, -0.32, 0);
  const innerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xfef9c3,
    transparent: true,
    opacity: 0.98,
  });
  const innerFlame = new THREE.Mesh(innerFlameGeo, innerFlameMat);
  flameGroup.add(innerFlame);

  // 柔和喷火底部辉光精灵
  const glowMat = new THREE.SpriteMaterial({
    map: createGlowSpriteTexture('rgba(254,249,195,0.96)', 'rgba(251,146,60,0.52)'),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameGlow = new THREE.Sprite(glowMat);
  flameGlow.position.y = -0.38;
  flameGlow.scale.set(1.65, 1.65, 1);
  flameGroup.add(flameGlow);

  rocket.add(flameGroup);

  // 发动机点光源（把温暖火焰光打到下方主星球表面！）
  const engineLight = new THREE.PointLight(0xff9b3d, 2.4, 5.8);
  engineLight.position.set(0, -1.45, 0.28);
  rocket.add(engineLight);

  return { rocket, flameGroup, engineLight };
}

function buildFluffyCloud(scale = 1) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.55,
    metalness: 0.0,
    transparent: true,
    opacity: 0.92,
  });
  const puffs = [
    [0, 0, 0, 0.24],
    [-0.20, -0.04, 0.03, 0.17],
    [0.21, -0.03, -0.02, 0.18],
    [0.06, 0.12, 0.02, 0.16],
  ];
  for (const [x, y, z, r] of puffs) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), mat);
    m.position.set(x, y, z);
    g.add(m);
  }
  g.scale.setScalar(scale);
  return g;
}

function buildFlaggedMoon() {
  const g = new THREE.Group();
  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 28, 24),
    new THREE.MeshStandardMaterial({
      map: createMoonTexture(),
      roughness: 0.62,
      metalness: 0.04,
    })
  );
  g.add(moonMesh);

  // 插在月球正北极的小金旗（代表已征服的上一站，自转时始终醒目可见！）
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.62, 10),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.3, metalness: 0.4 })
  );
  pole.position.set(0, 0.92, 0);
  g.add(pole);

  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0.14);
  flagShape.quadraticCurveTo(0.19, 0.19, 0.40, 0.08);
  flagShape.quadraticCurveTo(0.21, 0.0, 0, -0.06);
  flagShape.closePath();
  const flag = new THREE.Mesh(
    new THREE.ExtrudeGeometry(flagShape, { depth: 0.018, bevelEnabled: false }),
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.38,
      roughness: 0.3,
    })
  );
  flag.position.set(0.02, 1.08, 0);
  g.add(flag);

  return g;
}

function buildMysterySaturn() {
  const g = new THREE.Group();
  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(0.72, 32, 24),
    new THREE.MeshStandardMaterial({
      map: createMysteryPlanetTexture(),
      roughness: 0.42,
      metalness: 0.06,
      emissive: 0x312e81,
      emissiveIntensity: 0.25,
    })
  );
  g.add(planet);

  // 梦幻星环
  const ringGeo = new THREE.TorusGeometry(1.12, 0.085, 14, 52);
  ringGeo.scale(1, 1, 0.18);
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xd8b4fe,
    roughness: 0.32,
    metalness: 0.15,
    transparent: true,
    opacity: 0.84,
    emissive: 0x6366f1,
    emissiveIntensity: 0.3,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI * 0.42;
  ring.rotation.y = -0.26;
  g.add(ring);

  // 绕在神秘星球旁的软云
  const c1 = buildFluffyCloud(0.72);
  c1.position.set(-0.62, 0.18, 0.48);
  g.add(c1);

  const c2 = buildFluffyCloud(0.66);
  c2.position.set(0.58, -0.34, 0.42);
  g.add(c2);

  // 悬浮金色发光 "?" 精灵
  const qSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createQuestionSpriteTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  qSprite.position.set(0, 1.08, 0.15);
  qSprite.scale.set(0.86, 0.86, 1);
  g.add(qSprite);

  return { group: g, qSprite, planet };
}

/* ---------- 主控制器工厂 ---------- */

function createSpaceUniverse3D() {
  let stageEl = null;
  let canvasEl = null;
  let leg1AnchorEl = null;
  let leg2AnchorEl = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let ready = false;
  let active = false;
  let userPaused = false;
  let reducedMotion = false;
  let rafId = 0;
  let clock = null;

  // 核心 3D 对象引用
  let universeGroup = null;
  let heroGroup = null;
  let heroPlanetMesh = null;
  let heroPlanetRing = null;
  let heroHaloSprite = null;
  let heroCloudsGroup = null;
  let rocketRig = null;
  let rocketObj = null;
  let flameGroup = null;
  let engineLight = null;
  let shockwaveMesh = null;
  let moonGroup = null;
  let mysteryObj = null;
  let starField = null;
  let warpLines = null;
  let ribbonBeads = [];
  let ribbonCurve = null;
  let leg1Orb = null;
  let leg2Orb = null;
  let exhaustPoints = null;
  let exhaustPositions = null;
  let exhaustAges = null;
  let burstPoints = null;
  let burstVelocities = null;
  let burstLife = 0;

  // 交互状态（轻划旋转宇宙 + 点火箭翻滚 + 发射超光速动画）
  let dragging = false;
  let pointerDownX = 0;
  let pointerDownY = 0;
  let pointerMoved = false;
  let targetRotY = 0;
  let targetRotX = 0;
  let currentRotY = 0;
  let currentRotX = 0;
  let barrelSpin = 0;
  let bounceTimer = 0;

  let launching = false;
  let launchElapsed = 0;
  let launchCallback = null;

  let currentPlanetId = 'moon';
  let voyageStatus = { leg1Done: false, leg2Done: false, bothDone: false };
  let onRocketPlayCb = null;

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const tmpVec3 = new THREE.Vector3();

  function checkReducedMotion() {
    reducedMotion = Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function updateCameraFraming() {
    if (!stageEl || !renderer || !camera) return;
    const rect = stageEl.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const aspect = w / h;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = aspect;

    // 手机竖屏 / 矮屏 / 横屏 / 平板动态镜头构图：全星球零裁切、一屏居中！
    if (aspect < 0.72) {
      // 标准手机竖屏（如 390×844 / 720×1280）与紧凑矮屏（如 360×520）
      const isShort = h < 600;
      camera.fov = 44;
      camera.position.set(
        0,
        0.22,
        isShort ? 11.6 : THREE.MathUtils.clamp(10.5 + (0.58 - aspect) * 6.5, 10.4, 12.2)
      );
      universeGroup.position.set(0, isShort ? 0.54 : 0.42, 0);
      universeGroup.scale.setScalar(isShort ? 0.88 : 0.96);
    } else if (aspect < 1.15) {
      // 方屏 / 小矮屏（如 360×520 / 390×580）
      camera.fov = 45;
      camera.position.set(0, 0.22, 11.4);
      universeGroup.position.set(0, 0.56, 0);
      universeGroup.scale.setScalar(0.88);
    } else {
      // 横屏手机 & 横屏平板（如 844×390 / 1280×720）
      camera.fov = 42;
      camera.position.set(0, 0.24, aspect > 1.85 ? 9.1 : 9.6);
      universeGroup.position.set(0, 0.34, 0);
      universeGroup.scale.setScalar(aspect > 1.85 ? 0.92 : 0.98);
    }
    camera.lookAt(0, 0.14, 0);
    camera.updateProjectionMatrix();

    if (ready) renderOnce();
  }

  function applyPlanetTheme(planetId) {
    const key = PLANET_PALETTES[planetId] ? planetId : 'moon';
    if (key === currentPlanetId && heroPlanetMesh?.material?.map) return;
    currentPlanetId = key;
    const pal = PLANET_PALETTES[key];
    if (heroPlanetMesh) {
      const oldMap = heroPlanetMesh.material.map;
      heroPlanetMesh.material.map = createPlanetTexture(pal);
      heroPlanetMesh.material.needsUpdate = true;
      if (oldMap) oldMap.dispose();
    }
    if (heroHaloSprite) {
      const oldMap = heroHaloSprite.material.map;
      heroHaloSprite.material.map = createGlowSpriteTexture(
        'rgba(255,255,255,0.45)',
        pal.glow + '66'
      );
      heroHaloSprite.material.needsUpdate = true;
      if (oldMap) oldMap.dispose();
    }
    if (heroPlanetRing) {
      heroPlanetRing.visible = Boolean(pal.ring);
      if (pal.ring) {
        heroPlanetRing.material.color.set(pal.ring);
      }
    }
  }

  function applyOrbColors() {
    if (!leg1Orb || !leg2Orb) return;
    const doneColor = 0x34d399;
    const activeCyan = 0x38bdf8;
    const activeGold = 0xfbbf24;
    const idleGold = 0xd97706;

    leg1Orb.material.color.setHex(voyageStatus.leg1Done ? doneColor : activeCyan);
    leg1Orb.material.emissive.setHex(voyageStatus.leg1Done ? 0x059669 : 0x0284c7);

    leg2Orb.material.color.setHex(
      voyageStatus.leg2Done ? doneColor : (voyageStatus.leg1Done ? activeGold : idleGold)
    );
    leg2Orb.material.emissive.setHex(
      voyageStatus.leg2Done ? 0x059669 : (voyageStatus.leg1Done ? 0xd97706 : 0x78350f)
    );
  }

  function buildScene() {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(44, 1, 0.1, 120);
    camera.position.set(0, 0.12, 9.8);

    // 1) 皮克斯玩具三点柔和灯光
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x2e1f6b, 1.45);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5d9, 2.0);
    keyLight.position.set(5, 8, 7);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x67e8f9, 1.25);
    rimLight.position.set(-7, 3, -5);
    scene.add(rimLight);

    // 2) 背景 3D 星空尘埃（720 颗，手机 GPU 极省电）
    const starCount = 720;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const colPalette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0xfef08a),
      new THREE.Color(0xbae6fd),
      new THREE.Color(0xe9d5ff),
    ];
    for (let i = 0; i < starCount; i++) {
      const r = 12 + Math.random() * 28;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = -4 - Math.abs(r * Math.sin(phi) * Math.sin(theta));
      const c = colPalette[i % colPalette.length];
      starCol[i * 3] = c.r;
      starCol[i * 3 + 1] = c.g;
      starCol[i * 3 + 2] = c.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        size: 0.24,
        map: createGlowSpriteTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.45)'),
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    scene.add(starField);

    // 3) 超光速跃迁星轨光束（平时隐藏，点火发射时冲向镜头！）
    const warpCount = 110;
    const warpPos = new Float32Array(warpCount * 6);
    for (let i = 0; i < warpCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.8 + Math.random() * 5.2;
      const z = -2 - Math.random() * 26;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      warpPos[i * 6] = x;
      warpPos[i * 6 + 1] = y;
      warpPos[i * 6 + 2] = z;
      warpPos[i * 6 + 3] = x;
      warpPos[i * 6 + 4] = y;
      warpPos[i * 6 + 5] = z + 2.4;
    }
    const warpGeo = new THREE.BufferGeometry();
    warpGeo.setAttribute('position', new THREE.BufferAttribute(warpPos, 3));
    warpLines = new THREE.LineSegments(
      warpGeo,
      new THREE.LineBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      })
    );
    scene.add(warpLines);

    // 4) 可互动旋转的宇宙主舞台组
    universeGroup = new THREE.Group();
    scene.add(universeGroup);

    // 4A) 蜿蜒 3D 金色星光航道（收拢在安全画幅内，确保全屏无边缘裁切！）
    ribbonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.82, -2.08, -0.62),
      new THREE.Vector3(-0.55, -2.42, 0.26),
      new THREE.Vector3(1.68, -1.35, 0.42),
      new THREE.Vector3(1.36, 0.85, -0.35),
      new THREE.Vector3(-1.22, 1.88, -0.78),
      new THREE.Vector3(1.38, 2.15, -1.02),
    ]);
    const ribbonTube = new THREE.Mesh(
      new THREE.TubeGeometry(ribbonCurve, 72, 0.034, 8, false),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.48,
      })
    );
    universeGroup.add(ribbonTube);

    // 沿着星光航道缓缓流动的 14 颗发光金星光珠
    const beadGeo = new THREE.SphereGeometry(0.065, 10, 10);
    const beadMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    ribbonBeads = [];
    for (let i = 0; i < 14; i++) {
      const mesh = new THREE.Mesh(beadGeo, beadMat);
      mesh.userData.offset = i / 14;
      universeGroup.add(mesh);
      ribbonBeads.push(mesh);
    }

    // 4B) 左下角：已插金旗的卡通小月球（昨天/上一站成就，完整展示不裁边）
    moonGroup = buildFlaggedMoon();
    moonGroup.position.set(-1.62, -1.96, -0.58);
    moonGroup.scale.setScalar(0.76);
    universeGroup.add(moonGroup);

    // 4C) 右上角：云雾环绕的明日神秘带环土星 + 悬浮金色 "?"（完整展示不遮挡顶栏）
    mysteryObj = buildMysterySaturn();
    mysteryObj.group.position.set(1.38, 2.04, -0.96);
    mysteryObj.group.scale.setScalar(0.75);
    universeGroup.add(mysteryObj.group);

    // 4D) 画面正中央主角：今日微缩 3D 星球 + 巨型 Q 版 3D 火箭
    heroGroup = new THREE.Group();
    heroGroup.position.set(0, -1.32, 0.15);
    universeGroup.add(heroGroup);

    const pal = PLANET_PALETTES.moon;
    heroPlanetMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.22, 42, 34),
      new THREE.MeshStandardMaterial({
        map: createPlanetTexture(pal),
        roughness: 0.42,
        metalness: 0.04,
      })
    );
    heroGroup.add(heroPlanetMesh);

    // 给微缩星球加上圆润柔和的卡通小山丘与可爱小树圆顶（皮克斯粘土绘本风）
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.42 });
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.4 });
    const hillSpecs = [
      { lat: 0.36, lon: -0.92, r: 0.24 },
      { lat: 0.28, lon: 1.08, r: 0.21 },
      { lat: 0.46, lon: 2.35, r: 0.19 },
    ];
    for (const hk of hillSpecs) {
      const hWrap = new THREE.Group();
      const dome = new THREE.Mesh(new THREE.SphereGeometry(hk.r, 18, 14), hillMat);
      dome.scale.set(1.15, 0.72, 1.15);
      hWrap.add(dome);
      const puff = new THREE.Mesh(new THREE.SphereGeometry(hk.r * 0.44, 14, 12), treeMat);
      puff.position.set(hk.r * 0.38, hk.r * 0.55, 0);
      hWrap.add(puff);
      const dir = new THREE.Vector3(
        Math.cos(hk.lat) * Math.cos(hk.lon),
        Math.sin(hk.lat),
        Math.cos(hk.lat) * Math.sin(hk.lon)
      ).normalize();
      hWrap.position.copy(dir).multiplyScalar(1.18);
      hWrap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      heroPlanetMesh.add(hWrap);
    }

    // 主星球柔和发光大气层光晕
    heroHaloSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createGlowSpriteTexture('rgba(255,255,255,0.48)', 'rgba(56,189,248,0.45)'),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        opacity: 0.74,
      })
    );
    heroHaloSprite.scale.set(3.85, 3.85, 1);
    heroGroup.add(heroHaloSprite);

    // 可选星环（到土星/木星/银河等站点时自动显现！）
    const hRingGeo = new THREE.TorusGeometry(1.84, 0.105, 14, 64);
    hRingGeo.scale(1, 1, 0.16);
    heroPlanetRing = new THREE.Mesh(
      hRingGeo,
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        roughness: 0.3,
        metalness: 0.2,
        transparent: true,
        opacity: 0.78,
      })
    );
    heroPlanetRing.rotation.x = Math.PI * 0.44;
    heroPlanetRing.rotation.y = 0.2;
    heroPlanetRing.visible = false;
    heroGroup.add(heroPlanetRing);

    // 围绕主星球漂浮的 2 朵可爱 3D 白云
    heroCloudsGroup = new THREE.Group();
    const cl1 = buildFluffyCloud(0.88);
    cl1.position.set(-1.22, 0.16, 0.62);
    heroCloudsGroup.add(cl1);
    const cl2 = buildFluffyCloud(0.78);
    cl2.position.set(1.14, -0.30, 0.72);
    heroCloudsGroup.add(cl2);
    heroGroup.add(heroCloudsGroup);

    // 主星球北极发光停机坪金环
    const padOuter = new THREE.Mesh(
      new THREE.TorusGeometry(0.44, 0.056, 14, 36),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.62,
        roughness: 0.25,
      })
    );
    padOuter.rotation.x = Math.PI / 2;
    padOuter.position.y = 1.21;
    heroGroup.add(padOuter);

    // 点火瞬间扩张的 3D 冲击波金环
    shockwaveMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.075, 14, 40),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      })
    );
    shockwaveMesh.rotation.x = Math.PI / 2;
    shockwaveMesh.position.y = 1.26;
    heroGroup.add(shockwaveMesh);

    // 4E) 巨型 3D 皮克斯粘土风小火箭（留出充裕喷火悬浮高度，底部烈焰清晰跃动！）
    rocketRig = new THREE.Group();
    rocketRig.position.set(0, 2.94, 0.22);
    heroGroup.add(rocketRig);

    const built = buildChubbyRocket();
    rocketObj = built.rocket;
    flameGroup = built.flameGroup;
    engineLight = built.engineLight;
    rocketObj.scale.setScalar(0.95);
    rocketObj.rotation.z = -0.12;
    rocketRig.add(rocketObj);

    // 4F) 火箭尾焰实时向上/向下飘散的发光火花粒子（42 颗）
    const exCount = 42;
    exhaustPositions = new Float32Array(exCount * 3);
    exhaustAges = new Float32Array(exCount);
    for (let i = 0; i < exCount; i++) {
      exhaustAges[i] = Math.random();
    }
    const exGeo = new THREE.BufferGeometry();
    exGeo.setAttribute('position', new THREE.BufferAttribute(exhaustPositions, 3));
    exhaustPoints = new THREE.Points(
      exGeo,
      new THREE.PointsMaterial({
        size: 0.22,
        map: createGlowSpriteTexture('rgba(254,249,195,1)', 'rgba(251,146,60,0.55)'),
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    rocketRig.add(exhaustPoints);

    // 4G) 点击火箭开心爆出的 3D 金星粒子（30 颗）
    const bCount = 30;
    const bPos = new Float32Array(bCount * 3);
    burstVelocities = [];
    for (let i = 0; i < bCount; i++) {
      burstVelocities.push(new THREE.Vector3());
    }
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
    burstPoints = new THREE.Points(
      bGeo,
      new THREE.PointsMaterial({
        size: 0.28,
        map: createGlowSpriteTexture('rgba(254,240,138,1)', 'rgba(56,189,248,0.5)'),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    rocketRig.add(burstPoints);

    // 4H) 两颗漂浮 3D 航站能量晶球（分别对应 ⚡10 算术站 & 🧩5 综合站）
    const orbGeo = new THREE.OctahedronGeometry(0.24, 1);
    leg1Orb = new THREE.Mesh(
      orbGeo,
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.58,
        roughness: 0.18,
        metalness: 0.2,
      })
    );
    leg1Orb.position.set(-1.55, 1.88, 0.72);
    heroGroup.add(leg1Orb);

    leg2Orb = new THREE.Mesh(
      orbGeo,
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xd97706,
        emissiveIntensity: 0.58,
        roughness: 0.18,
        metalness: 0.2,
      })
    );
    leg2Orb.position.set(1.55, 2.16, 0.52);
    heroGroup.add(leg2Orb);

    // 两站之间的柔和发光连接弧线
    const legArcCurve = new THREE.QuadraticBezierCurve3(
      leg1Orb.position.clone(),
      new THREE.Vector3(0, 1.42, 1.38),
      leg2Orb.position.clone()
    );
    const legArcMesh = new THREE.Mesh(
      new THREE.TubeGeometry(legArcCurve, 28, 0.024, 6, false),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.65 })
    );
    heroGroup.add(legArcMesh);

    applyOrbColors();
  }

  /* ---------- 把两颗 3D 航站能量球的屏幕投影坐标实时同步到高清可点击按钮 ---------- */
  function syncStationAnchors() {
    if (!stageEl || !camera || !leg1Orb || !leg2Orb) return;
    const w = stageEl.clientWidth;
    const h = stageEl.clientHeight;
    if (w < 10 || h < 10) return;

    const pairs = [
      [leg1Orb, leg1AnchorEl],
      [leg2Orb, leg2AnchorEl],
    ];
    const safeTop = Math.min(82, h * 0.17);
    const safeBot = h - Math.min(156, h * 0.34);
    for (const [orb, el] of pairs) {
      if (!el) continue;
      orb.getWorldPosition(tmpVec3);
      tmpVec3.project(camera);
      const sx = (tmpVec3.x * 0.5 + 0.5) * w;
      const sy = (-tmpVec3.y * 0.5 + 0.5) * h;
      const clampedX = THREE.MathUtils.clamp(sx, 48, w - 48);
      const clampedY = THREE.MathUtils.clamp(sy, safeTop, Math.max(safeTop + 10, safeBot));
      el.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }
  }

  /* ---------- 点火箭爆星欢呼互动 ---------- */
  function triggerRocketFunSpin() {
    barrelSpin = Math.PI * 2;
    bounceTimer = 0.55;
    burstLife = 0.72;
    const arr = burstPoints.geometry.attributes.position.array;
    for (let i = 0; i < burstVelocities.length; i++) {
      arr[i * 3] = 0;
      arr[i * 3 + 1] = 0;
      arr[i * 3 + 2] = 0;
      const a = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.3) * 2.2;
      const spd = 1.6 + Math.random() * 2.6;
      burstVelocities[i].set(Math.cos(a) * spd, elev + 1.2, Math.sin(a) * spd);
    }
    burstPoints.geometry.attributes.position.needsUpdate = true;
    burstPoints.material.opacity = 1;
    if (typeof onRocketPlayCb === 'function') onRocketPlayCb();
    if (reducedMotion || userPaused) renderOnce();
  }

  /* ---------- 手势轻划旋转宇宙 & 点击火箭检测 ---------- */
  function bindPointerControls() {
    if (!canvasEl) return;

    const onDown = (clientX, clientY) => {
      dragging = true;
      pointerDownX = clientX;
      pointerDownY = clientY;
      pointerMoved = false;
    };

    const onMove = (clientX, clientY) => {
      if (!dragging || launching) return;
      const dx = clientX - pointerDownX;
      const dy = clientY - pointerDownY;
      if (Math.hypot(dx, dy) > 7) pointerMoved = true;
      targetRotY = THREE.MathUtils.clamp(targetRotY + dx * 0.0085, -0.85, 0.85);
      targetRotX = THREE.MathUtils.clamp(targetRotX + dy * 0.0055, -0.35, 0.38);
      pointerDownX = clientX;
      pointerDownY = clientY;
      if (reducedMotion || userPaused) {
        currentRotY = targetRotY;
        currentRotX = targetRotX;
        universeGroup.rotation.y = currentRotY;
        universeGroup.rotation.x = currentRotX;
        renderOnce();
      }
    };

    const onUp = (clientX, clientY) => {
      if (!dragging) return;
      dragging = false;
      if (!pointerMoved && !launching && rocketObj && stageEl) {
        const rect = canvasEl.getBoundingClientRect();
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObject(rocketObj, true);
        if (hits.length > 0) {
          triggerRocketFunSpin();
        }
      }
    };

    canvasEl.addEventListener('pointerdown', (e) => {
      onDown(e.clientX, e.clientY);
    });
    window.addEventListener('pointermove', (e) => {
      if (dragging) onMove(e.clientX, e.clientY);
    });
    window.addEventListener('pointerup', (e) => {
      if (dragging) onUp(e.clientX, e.clientY);
    });

    // 显式兼容移动端触摸滑动（遵循 Three.js 移动交互最佳实践，防误滚）
    canvasEl.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        onDown(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });
    canvasEl.addEventListener('touchmove', (e) => {
      if (dragging && e.touches.length === 1) {
        e.preventDefault();
        onMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: false });
    canvasEl.addEventListener('touchend', (e) => {
      const t = e.changedTouches && e.changedTouches[0];
      if (dragging && t) onUp(t.clientX, t.clientY);
    }, { passive: true });
  }

  /* ---------- 帧更新逻辑 ---------- */
  function stepScene(dt, t) {
    // 1) 弹性回正的拖拽视角
    if (!dragging && !launching) {
      targetRotY *= Math.pow(0.28, dt);
      targetRotX *= Math.pow(0.28, dt);
    }
    currentRotY += (targetRotY - currentRotY) * Math.min(1, dt * 8);
    currentRotX += (targetRotX - currentRotX) * Math.min(1, dt * 8);
    universeGroup.rotation.y = currentRotY + Math.sin(t * 0.45) * 0.04;
    universeGroup.rotation.x = currentRotX;

    // 2) 星球、云朵、月球、神秘土星与星光航道舒缓自转
    heroPlanetMesh.rotation.y += dt * 0.24;
    heroCloudsGroup.rotation.y -= dt * 0.16;
    moonGroup.rotation.y += dt * 0.28;
    moonGroup.position.y = -1.96 + Math.sin(t * 1.4) * 0.08;
    mysteryObj.planet.rotation.y += dt * 0.22;
    mysteryObj.group.position.y = 2.04 + Math.cos(t * 1.25) * 0.09;
    mysteryObj.qSprite.position.y = 1.08 + Math.sin(t * 2.6) * 0.09;
    starField.rotation.y += dt * 0.018;

    // 星光航道光珠沿路径向前流动
    for (const bead of ribbonBeads) {
      const u = (bead.userData.offset + t * 0.065) % 1;
      ribbonCurve.getPointAt(u, bead.position);
      const s = 0.72 + Math.sin(t * 5 + bead.userData.offset * 12) * 0.28;
      bead.scale.setScalar(s);
    }

    // 两颗能量晶球自转呼吸
    leg1Orb.rotation.y += dt * 1.3;
    leg1Orb.position.y = 1.88 + Math.sin(t * 2.2) * 0.08;
    leg2Orb.rotation.y -= dt * 1.1;
    leg2Orb.position.y = 2.16 + Math.cos(t * 2.0) * 0.08;

    // 3) 火箭待机悬浮 / 点击开心翻滚 / 点火超光速发射演出
    if (!launching) {
      const hoverY = Math.sin(t * 2.3) * 0.10;
      let extraY = 0;
      if (bounceTimer > 0) {
        bounceTimer = Math.max(0, bounceTimer - dt);
        extraY = Math.sin((bounceTimer / 0.55) * Math.PI) * 0.42;
      }
      if (barrelSpin > 0.01) {
        const spinStep = Math.min(barrelSpin, dt * 12.5);
        rocketObj.rotation.y += spinStep;
        barrelSpin -= spinStep;
      } else {
        rocketObj.rotation.y += (0 - rocketObj.rotation.y) * Math.min(1, dt * 6);
      }
      rocketRig.position.set(0, 2.94 + hoverY + extraY, 0.22);
      rocketObj.rotation.z = -0.12 + Math.sin(t * 1.7) * 0.045;
      rocketObj.scale.setScalar(0.95);

      // 火焰柔和跳动
      const flScale = 0.94 + Math.sin(t * 24) * 0.15;
      flameGroup.scale.set(0.96 + Math.cos(t * 19) * 0.06, flScale, 0.96);
      engineLight.intensity = 2.4 + Math.sin(t * 22) * 0.48;
      shockwaveMesh.material.opacity = 0;
      warpLines.material.opacity = 0;
    } else {
      // 🔥 点火起飞 + 超光速星轨演出（0.74s）
      launchElapsed += dt;
      const p = Math.min(1, launchElapsed / 0.74);

      if (p < 0.28) {
        // 蓄力抖动 + 火焰爆发 + 冲击波扩展
        const k = p / 0.28;
        rocketRig.position.x = (Math.random() - 0.5) * 0.11;
        rocketRig.position.y = 2.94 - k * 0.18;
        flameGroup.scale.set(1.25 + k * 0.4, 1.5 + k * 1.4, 1.25 + k * 0.4);
        engineLight.intensity = 4.5 + k * 3.5;
        shockwaveMesh.scale.setScalar(1 + k * 2.8);
        shockwaveMesh.material.opacity = 0.95 * (1 - k * 0.3);
      } else {
        // 火箭冲天 + 镜头加速拉伸超光速星轨！
        const k = (p - 0.28) / 0.72;
        const ease = k * k * (2.2 - 1.2 * k);
        rocketRig.position.x = ease * 0.65;
        rocketRig.position.y = 2.76 + ease * 7.8;
        rocketRig.position.z = 0.22 + ease * 2.4;
        rocketObj.rotation.z = -0.14 - ease * 0.18;
        rocketObj.rotation.y += dt * 9;
        flameGroup.scale.set(1.6, 2.8 + Math.sin(t * 50) * 0.4, 1.6);
        shockwaveMesh.scale.setScalar(3.8 + k * 2.5);
        shockwaveMesh.material.opacity = Math.max(0, 0.65 * (1 - k * 1.5));

        camera.fov = 44 + ease * 24;
        camera.updateProjectionMatrix();

        // 驱动超光速星轨光束迎面飞驰
        warpLines.material.opacity = Math.min(0.95, k * 1.8);
        const arr = warpLines.geometry.attributes.position.array;
        const speed = dt * (34 + k * 56);
        for (let i = 0; i < arr.length; i += 6) {
          arr[i + 2] += speed;
          arr[i + 5] += speed;
          if (arr[i + 2] > 10) {
            arr[i + 2] -= 28;
            arr[i + 5] -= 28;
          }
        }
        warpLines.geometry.attributes.position.needsUpdate = true;
      }

      if (p >= 1) {
        const cb = launchCallback;
        launching = false;
        launchCallback = null;
        if (typeof cb === 'function') cb();
      }
    }

    // 4) 更新尾焰飘散火星粒子
    const exArr = exhaustPoints.geometry.attributes.position.array;
    const exSpeed = launching ? 3.8 : 1.35;
    for (let i = 0; i < exhaustAges.length; i++) {
      exhaustAges[i] += dt * exSpeed;
      if (exhaustAges[i] >= 1) exhaustAges[i] -= 1;
      const a = exhaustAges[i];
      const spread = 0.08 + a * (launching ? 0.55 : 0.28);
      const ang = i * 2.39996;
      exArr[i * 3] = Math.cos(ang) * spread;
      exArr[i * 3 + 1] = -1.2 - a * (launching ? 2.6 : 1.25);
      exArr[i * 3 + 2] = Math.sin(ang) * spread;
    }
    exhaustPoints.geometry.attributes.position.needsUpdate = true;

    // 5) 更新点击火箭的爆星粒子
    if (burstLife > 0) {
      burstLife = Math.max(0, burstLife - dt);
      const bArr = burstPoints.geometry.attributes.position.array;
      for (let i = 0; i < burstVelocities.length; i++) {
        bArr[i * 3] += burstVelocities[i].x * dt;
        bArr[i * 3 + 1] += burstVelocities[i].y * dt;
        bArr[i * 3 + 2] += burstVelocities[i].z * dt;
        burstVelocities[i].y -= dt * 2.2;
      }
      burstPoints.geometry.attributes.position.needsUpdate = true;
      burstPoints.material.opacity = Math.min(1, burstLife / 0.45);
    }
  }

  function renderOnce() {
    if (!ready || !renderer || !scene || !camera) return;
    universeGroup.updateMatrixWorld(true);
    renderer.render(scene, camera);
    syncStationAnchors();
  }

  function loop() {
    if (!active || !ready) {
      rafId = 0;
      return;
    }
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;
    if (!userPaused && (!reducedMotion || launching)) {
      stepScene(dt, t);
      renderOnce();
    }
    if (active && (!userPaused && (!reducedMotion || launching))) {
      rafId = requestAnimationFrame(loop);
    } else {
      rafId = 0;
    }
  }

  function ensureLoop() {
    if (!ready || !active) return;
    if (userPaused || (reducedMotion && !launching)) {
      renderOnce();
      return;
    }
    if (!rafId) {
      clock.getDelta();
      rafId = requestAnimationFrame(loop);
    }
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function init(opts = {}) {
    if (ready) return true;
    stageEl = opts.stageEl || document.getElementById('space3d-stage');
    canvasEl = opts.canvasEl || document.getElementById('space3d-canvas');
    leg1AnchorEl = opts.leg1AnchorEl || document.getElementById('space3d-orb-leg1');
    leg2AnchorEl = opts.leg2AnchorEl || document.getElementById('space3d-orb-leg2');
    onRocketPlayCb = opts.onRocketPlay || null;
    if (!stageEl || !canvasEl) return false;

    checkReducedMotion();
    try {
      THREE.ColorManagement.enabled = true;
      renderer = new THREE.WebGLRenderer({
        canvas: canvasEl,
        alpha: true,
        antialias: true,
        powerPreference: 'default',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.setClearColor(0x000000, 0);
    } catch (_err) {
      // 无 WebGL 环境（如极旧浏览器或无头禁 GPU）静默回退 2D 矢量场景，绝不报错
      stageEl.classList.remove('is-webgl-ready');
      return false;
    }

    clock = new THREE.Clock();
    buildScene();
    bindPointerControls();
    ready = true;
    stageEl.classList.add('is-webgl-ready');

    canvasEl.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      stopLoop();
      stageEl.classList.remove('is-webgl-ready');
    });
    canvasEl.addEventListener('webglcontextrestored', () => {
      stageEl.classList.add('is-webgl-ready');
      updateCameraFraming();
      ensureLoop();
    });

    window.addEventListener('mathrocket:viewport', updateCameraFraming);
    window.addEventListener('resize', updateCameraFraming);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopLoop();
      else ensureLoop();
    });

    updateCameraFraming();
    return true;
  }

  function setState(opts = {}) {
    if (opts.planetId) applyPlanetTheme(opts.planetId);
    voyageStatus = {
      leg1Done: Boolean(opts.leg1Done),
      leg2Done: Boolean(opts.leg2Done),
      bothDone: Boolean(opts.bothDone),
    };
    if (ready) {
      applyOrbColors();
      if (!launching) {
        rocketRig.position.set(0, 2.94, 0.22);
        rocketObj.rotation.set(0, 0, -0.12);
        warpLines.material.opacity = 0;
        shockwaveMesh.material.opacity = 0;
      }
      updateCameraFraming();
      renderOnce();
    }
  }

  function setActive(isActive) {
    active = Boolean(isActive);
    if (!ready) return;
    if (active) {
      launching = false;
      launchElapsed = 0;
      updateCameraFraming();
      ensureLoop();
    } else {
      stopLoop();
    }
  }

  function togglePause() {
    userPaused = !userPaused;
    if (userPaused) stopLoop();
    else ensureLoop();
    return userPaused;
  }

  function isPaused() {
    return userPaused;
  }

  function triggerLaunch(onComplete) {
    checkReducedMotion();
    if (!ready || !active || reducedMotion) {
      if (typeof onComplete === 'function') onComplete();
      return false;
    }
    launching = true;
    launchElapsed = 0;
    launchCallback = onComplete;
    if (userPaused) userPaused = false;
    ensureLoop();
    return true;
  }

  return {
    init,
    setState,
    setActive,
    togglePause,
    isPaused,
    isReady: () => ready,
    triggerLaunch,
    triggerRocketFunSpin,
    resize: updateCameraFraming,
  };
}

window.SpaceUniverse3D = createSpaceUniverse3D();
window.dispatchEvent(new CustomEvent('mathrocket:space3d-ready'));
