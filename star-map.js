/* ==========================================================================
   star-map.js — 数学小飞船 · 「🗺️ 9:16 竖屏 5 岛全景缩放藏宝大地图」
   - 专为手机与 iPad 触控打造：打开默认「🌍 5 岛全家福全景」完整呈现！
   - 清爽全景视图：展示 5 座手绘岛屿、彩虹星桥、岛名进度与已安家萌物；
     点击任意岛屿（或双指捏合放大），丝滑拉近特写并优雅弹出该岛 6 个 3D 宝箱！
   - 支持单指拖拽 + 惯性滑行 + 原生双指捏合缩放（Pinch-to-Zoom）+ 右侧「🌍 全景 / + / −」按钮
   - 3D 胖火箭 + 随行小伙伴拖尾焰弧线伴飞 + 摇盒语音线索 + 视口安全区底部解锁卡片
   ========================================================================== */

(function (global) {
  'use strict';

  let stageEl = null;
  let containerEl = null;
  let worldEl = null;
  let parallaxEl = null;
  let nodesLayer = null;
  let nebulasLayer = null;
  let rocketEl = null;
  let sidekickEl = null;
  let trailLayer = null;
  let bubbleEl = null;
  let zoomOutBtn = null;
  let zoomInBtn = null;
  let zoomFitBtn = null;

  let callbacks = {
    getState: null,
    onUnlockSlot: null,
    onVisitOwned: null,
    onSetCompanion: null,
    onPlaySound: null,
    onSpeak: null,
    onSaveState: null,
  };

  let worldW = 756;
  let worldH = 1344;
  let camX = 0; // 世界原点 (0,0) 在视口中的屏幕像素坐标
  let camY = 0;
  let scale = 0.5;
  let fitScale = 0.5;
  let maxScale = 1.45;
  let islandZoomScale = 1.1;

  let velX = 0;
  let velY = 0;
  const activePointers = new Map(); // pointerId -> { x, y }
  let dragMoved = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let lastPtrX = 0;
  let lastPtrY = 0;
  let pinchStartDist = 0;
  let pinchStartScale = 1;
  let pinchWorldMidX = 0;
  let pinchWorldMidY = 0;

  let rocketX = 378;
  let rocketY = 696;
  let isFlying = false;
  let flyRafId = 0;
  let camRafId = 0;
  let inertiaRafId = 0;
  let isPaused = false;
  let activeSlotId = '';
  let initialized = false;
  let hasCenteredOnce = false;
  let clueStep = 0;

  const CHEST_SPRITES = {
    pink:   'assets/map/chest_pink.webp',
    mint:   'assets/map/chest_mint.webp',
    peach:  'assets/map/chest_peach.webp',
    violet: 'assets/map/chest_violet.webp',
    gold:   'assets/map/chest_gold.webp',
  };

  const EGG_SVGS = {
    ufo: `<svg viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="eggUfoDome" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#bae6fd"/><stop offset="100%" stop-color="#38bdf8"/></linearGradient>
        <linearGradient id="eggUfoRim" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#c084fc"/><stop offset="50%" stop-color="#f472b6"/><stop offset="100%" stop-color="#fbbf24"/></linearGradient>
      </defs>
      <ellipse cx="24" cy="27" rx="19" ry="7.5" fill="url(#eggUfoRim)" stroke="#fff" stroke-width="1.5"/>
      <path d="M13 24 C13 13 35 13 35 24 Z" fill="url(#eggUfoDome)" stroke="#e0f2fe" stroke-width="1.4"/>
      <circle cx="14" cy="27.5" r="2.1" fill="#fef08a"/><circle cx="24" cy="29.5" r="2.2" fill="#fef08a"/><circle cx="34" cy="27.5" r="2.1" fill="#fef08a"/>
    </svg>`,
    star: `<svg viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="eggStarG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef9c3"/><stop offset="55%" stop-color="#fde047"/><stop offset="100%" stop-color="#f97316"/></linearGradient>
      </defs>
      <path d="M6 36 Q18 28 24 22" fill="none" stroke="#fef08a" stroke-width="3.2" stroke-linecap="round" opacity="0.75"/>
      <path d="M11 40 Q20 33 26 27" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" opacity="0.65"/>
      <path d="M31 8l3.5 7.4 8 1.1-5.8 5.6 1.4 8-7.1-3.8-7.1 3.8 1.4-8-5.8-5.6 8-1.1z" fill="url(#eggStarG)" stroke="#fff7ed" stroke-width="1.4" stroke-linejoin="round"/>
    </svg>`,
    planet: `<svg viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="eggPlanB" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fde68a"/><stop offset="100%" stop-color="#fb7185"/></linearGradient>
      </defs>
      <circle cx="24" cy="24" r="11" fill="url(#eggPlanB)" stroke="#fff" stroke-width="1.3"/>
      <ellipse cx="24" cy="24" rx="20" ry="6.2" transform="rotate(-22 24 24)" fill="none" stroke="#7dd3fc" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="20" cy="20" r="2.5" fill="#fff" opacity="0.5"/>
    </svg>`,
  };

  function getViewportSize() {
    if (!containerEl) return { vw: 390, vh: 640 };
    return {
      vw: containerEl.clientWidth || window.innerWidth || 390,
      vh: containerEl.clientHeight || window.innerHeight || 640,
    };
  }

  function recomputeScaleBounds() {
    const { vw, vh } = getViewportSize();
    const safeTop = 54;
    const safeBottom = 148;
    const availH = Math.max(240, vh - safeTop - safeBottom);
    const aspect = vw / Math.max(1, vh);
    // 动态适配不同比例手机 / 折叠屏 / 平板：确保 5 岛核心 (740×910) 始终舒展饱满且零裁切
    const widthFit = (vw + (aspect > 0.68 ? 16 : 6)) / worldW;
    const heightFit = availH / (aspect > 0.68 ? 890 : 920);
    fitScale = Math.min(widthFit, heightFit);
    fitScale = Math.max(0.32, Math.min(1.12, fitScale));
    islandZoomScale = Math.max(fitScale * 1.9, Math.min(1.36, vw / 330));
    maxScale = Math.max(1.5, islandZoomScale * 1.25);
  }

  function isOverviewScale(sc = scale) {
    return sc < fitScale * 1.32;
  }

  function clampCamera(x, y, sc = scale) {
    const { vw, vh } = getViewportSize();
    const scaledW = worldW * sc;
    const scaledH = worldH * sc;
    const padX = 28;
    const padTop = 44;
    const padBottom = 128;

    let nx;
    if (scaledW <= vw) {
      nx = (vw - scaledW) * 0.5;
    } else {
      nx = Math.max(vw - scaledW - padX, Math.min(padX, x));
    }

    let ny;
    if (scaledH <= vh) {
      // 全景贴合屏幕时，把 5 岛核心垂直居中在顶栏与底栏之间
      const safeMidY = 54 + (vh - 54 - 144) * 0.5;
      ny = safeMidY - 680 * sc;
    } else {
      ny = Math.max(vh - scaledH - padBottom, Math.min(padTop, y));
    }
    return { x: nx, y: ny };
  }

  function applyTransform() {
    if (worldEl) {
      worldEl.style.transform = `translate3d(${camX.toFixed(1)}px, ${camY.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
    }
    if (parallaxEl) {
      parallaxEl.style.transform = `translate3d(${(camX * 0.18).toFixed(1)}px, ${(camY * 0.18).toFixed(1)}px, 0)`;
    }
    const ov = isOverviewScale(scale);
    if (containerEl) containerEl.classList.toggle('is-overview', ov);
    if (zoomFitBtn) zoomFitBtn.hidden = ov;
  }

  function animateCameraTo(targetScale, worldFocusX, worldFocusY, screenRatioY = 0.44, smooth = true, onDone = null) {
    const { vw, vh } = getViewportSize();
    const clampedSc = Math.max(fitScale, Math.min(maxScale, targetScale));
    const rawX = vw * 0.5 - worldFocusX * clampedSc;
    const rawY = vh * screenRatioY - worldFocusY * clampedSc;
    const targetPos = clampCamera(rawX, rawY, clampedSc);

    cancelAnimationFrame(camRafId);
    cancelAnimationFrame(inertiaRafId);

    if (!smooth || isPaused) {
      scale = clampedSc;
      camX = targetPos.x;
      camY = targetPos.y;
      applyTransform();
      if (onDone) onDone();
      return;
    }

    const startSc = scale;
    const startX = camX;
    const startY = camY;
    const startT = performance.now();
    const dur = 440;
    function step(now) {
      const p = Math.min(1, (now - startT) / dur);
      const ease = 1 - Math.pow(1 - p, 3);
      scale = startSc + (clampedSc - startSc) * ease;
      camX = startX + (targetPos.x - startX) * ease;
      camY = startY + (targetPos.y - startY) * ease;
      applyTransform();
      if (p < 1) {
        camRafId = requestAnimationFrame(step);
      } else if (onDone) {
        onDone();
      }
    }
    camRafId = requestAnimationFrame(step);
  }

  function zoomToOverview(smooth = true) {
    closeBubble();
    recomputeScaleBounds();
    const { vh } = getViewportSize();
    const safeMidRatio = (54 + (vh - 54 - 144) * 0.5) / vh;
    animateCameraTo(fitScale, worldW * 0.5, 680, safeMidRatio, smooth);
  }

  function zoomToZone(zoneId, smooth = true, onDone = null) {
    const tv = global.TreasureVault;
    const z = tv && tv.ZONE_BY_ID.get(zoneId);
    if (!z) return;
    closeBubble();
    recomputeScaleBounds();
    animateCameraTo(islandZoomScale, z.cx, z.cy, 0.44, smooth, onDone);
  }

  function placeRocket(x, y, angleDeg = 0) {
    rocketX = x;
    rocketY = y;
    if (rocketEl) {
      rocketEl.style.transform = `translate3d(${(x - 32).toFixed(1)}px, ${(y - 74).toFixed(1)}px, 0) rotate(${angleDeg.toFixed(1)}deg)`;
    }
    if (sidekickEl && !sidekickEl.hidden) {
      sidekickEl.style.transform = `translate3d(${(x - 60).toFixed(1)}px, ${(y - 50).toFixed(1)}px, 0)`;
    }
  }

  function spawnTrailDot(x, y, gold = false) {
    if (!trailLayer || isPaused) return;
    const dot = document.createElement('span');
    dot.className = `smap-trail-dot${gold ? ' is-gold' : ''}`;
    dot.style.left = `${x.toFixed(1)}px`;
    dot.style.top = `${y.toFixed(1)}px`;
    trailLayer.appendChild(dot);
    setTimeout(() => dot.remove(), 520);
  }

  function spawnBurstAt(x, y, emojiList = ['⭐', '✨', '💛', '🌟']) {
    if (!trailLayer) return;
    emojiList.forEach((em, idx) => {
      const sp = document.createElement('span');
      sp.className = 'smap-burst-sp';
      const angle = (Math.PI * 2 * idx) / emojiList.length;
      const dist = 38 + (idx % 2) * 14;
      sp.textContent = em;
      sp.style.left = `${x}px`;
      sp.style.top = `${y}px`;
      sp.style.setProperty('--bx', `${(Math.cos(angle) * dist).toFixed(1)}px`);
      sp.style.setProperty('--by', `${(Math.sin(angle) * dist).toFixed(1)}px`);
      trailLayer.appendChild(sp);
      setTimeout(() => sp.remove(), 820);
    });
  }

  function flyRocketTo(slot, onArrive, ensureZoomed = true) {
    if (!slot) return;
    const sx = rocketX;
    const sy = rocketY;
    const tx = slot.x;
    const ty = slot.y;
    const dist = Math.hypot(tx - sx, ty - sy);

    const targetScale = ensureZoomed ? Math.max(scale, islandZoomScale) : scale;
    // 居中在「上半黄金聚焦区」(0.33)，为底部悬浮解锁卡留足呼吸空间！
    animateCameraTo(targetScale, tx, ty, 0.33, true);

    if (dist < 16 || isPaused) {
      placeRocket(tx, ty, 0);
      if (onArrive) onArrive();
      return;
    }

    cancelAnimationFrame(flyRafId);
    isFlying = true;
    if (rocketEl) rocketEl.classList.add('is-flying');
    if (callbacks.onPlaySound) callbacks.onPlaySound('launch');

    const mx = (sx + tx) * 0.5;
    const my = Math.min(sy, ty) - Math.min(115, Math.max(44, dist * 0.28));
    const dur = Math.min(700, Math.max(400, dist * 1.05));
    const startT = performance.now();
    let lastTrailT = 0;

    function bezier(t) {
      const u = 1 - t;
      return {
        x: u * u * sx + 2 * u * t * mx + t * t * tx,
        y: u * u * sy + 2 * u * t * my + t * t * ty,
      };
    }

    function step(now) {
      const rawT = Math.min(1, (now - startT) / dur);
      const t = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
      const cur = bezier(t);
      const ahead = bezier(Math.min(1, t + 0.04));
      const ang = rawT > 0.92 ? 0 : (Math.atan2(ahead.y - cur.y, ahead.x - cur.x) * 180) / Math.PI + 90;

      rocketX = cur.x;
      rocketY = cur.y;
      if (rocketEl) {
        rocketEl.style.transform = `translate3d(${(cur.x - 32).toFixed(1)}px, ${(cur.y - 74).toFixed(1)}px, 0) rotate(${ang.toFixed(1)}deg)`;
      }
      if (sidekickEl && !sidekickEl.hidden) {
        const lagT = Math.max(0, t - 0.16);
        const sk = bezier(lagT);
        sidekickEl.style.transform = `translate3d(${(sk.x - 20).toFixed(1)}px, ${(sk.y - 44).toFixed(1)}px, 0)`;
        if (now - lastTrailT > 55) spawnTrailDot(sk.x, sk.y - 18, true);
      }
      if (now - lastTrailT > 55) {
        lastTrailT = now;
        spawnTrailDot(cur.x, cur.y - 24, false);
      }

      if (rawT < 1) {
        flyRafId = requestAnimationFrame(step);
      } else {
        isFlying = false;
        if (rocketEl) rocketEl.classList.remove('is-flying');
        placeRocket(tx, ty, 0);
        if (onArrive) onArrive();
      }
    }
    flyRafId = requestAnimationFrame(step);
  }

  function closeBubble() {
    activeSlotId = '';
    if (bubbleEl) bubbleEl.hidden = true;
    if (stageEl) stageEl.classList.remove('has-bubble-open');
    if (nodesLayer) {
      nodesLayer.querySelectorAll('.smap-node.is-selected').forEach((n) => n.classList.remove('is-selected'));
    }
  }

  function shakeNodeAndWhisper(slot, speakIt = true) {
    const tv = global.TreasureVault;
    if (!tv || !slot) return;
    const node = nodesLayer && nodesLayer.querySelector(`[data-slot-id="${slot.slotId}"]`);
    if (node) {
      node.classList.remove('is-shaking');
      void node.offsetWidth;
      node.classList.add('is-shaking');
    }
    clueStep += 1;
    const zone = tv.ZONE_BY_ID.get(slot.theme);
    const clues = (zone && zone.clues) || ['🎁 沙沙响，里面藏着神秘宝物！'];
    const clue = clues[clueStep % clues.length];
    const clueEl = bubbleEl && bubbleEl.querySelector('#smap-bubble-clue');
    if (clueEl) clueEl.textContent = clue;
    spawnBurstAt(slot.x, slot.y - 10, ['✨', slot.zoneIcon, '⭐']);
    if (callbacks.onPlaySound) callbacks.onPlaySound('match');
    if (speakIt && callbacks.onSpeak) {
      callbacks.onSpeak(clue.replace(/^[^\u4e00-\u9fa5]+/, ''));
    }
  }

  function openBubbleForSlot(slot, opts = {}) {
    const tv = global.TreasureVault;
    const state = callbacks.getState && callbacks.getState();
    if (!tv || !state || !bubbleEl || !slot) return;

    activeSlotId = slot.slotId;
    if (stageEl) stageEl.classList.add('has-bubble-open');
    if (nodesLayer) {
      nodesLayer.querySelectorAll('.smap-node.is-selected').forEach((n) => n.classList.remove('is-selected'));
      const node = nodesLayer.querySelector(`[data-slot-id="${slot.slotId}"]`);
      if (node) node.classList.add('is-selected');
    }

    const owner = tv.getSlotOwner(state, slot.slotId);
    const activeQuest = tv.getActiveQuest(state);
    const isHalfDone = Boolean(activeQuest && activeQuest.slotId === slot.slotId && activeQuest.leg1Done && !activeQuest.leg2Done);
    const todayClaimed = tv.isTodayBoxClaimed(state);
    const comp = tv.getCompanion(state);

    if (owner) {
      const isComp = Boolean(comp && comp.id === owner.id);
      bubbleEl.innerHTML = `
        <div class="smap-sheet-row">
          <img class="smap-sheet-thumb is-toy" src="${owner.img}" alt="${owner.name}" width="54" height="54">
          <div class="smap-sheet-copy">
            <div class="smap-b-head">
              <strong class="smap-b-zone">${slot.zoneIcon} ${owner.name}</strong>
              <button type="button" class="smap-b-close" data-smap-act="close" aria-label="关闭">✕</button>
            </div>
            <p class="smap-b-clue" id="smap-bubble-clue">${owner.line}</p>
          </div>
        </div>
        <div class="smap-b-actions">
          <button type="button" class="smap-b-btn is-secondary" data-smap-act="visit-replay">🎁 再开一次</button>
          <button type="button" class="smap-b-btn is-primary" data-smap-act="set-comp">${isComp ? '✓ 正在陪你飞' : '⭐ 带它一起飞'}</button>
        </div>
      `;
      bubbleEl.hidden = false;
      spawnBurstAt(slot.x, slot.y - 12, ['❤️', '⭐', '✨']);
      if (callbacks.onPlaySound) callbacks.onPlaySound('match');
      if (opts.speak !== false && callbacks.onSpeak) callbacks.onSpeak(owner.line);
      return;
    }

    const clue = tv.getShakeClue(slot.theme, slot.slotId);
    const spriteSrc = CHEST_SPRITES[slot.chestTone] || CHEST_SPRITES.gold;
    let locksHtml = '';
    let ctaLabel = '🔑 解锁开箱';
    if (isHalfDone) {
      locksHtml = `
        <span class="smap-lock-pill is-done">🔓 10口算✓</span>
        <span class="smap-lock-pill is-next">🧩 5综合</span>
      `;
      ctaLabel = '🔑 继续开第2把锁';
    } else if (todayClaimed) {
      locksHtml = `
        <span class="smap-lock-pill is-bonus">⭐ 幸运彩蛋</span>
        <span class="smap-lock-pill">⚡10+🧩5</span>
      `;
      ctaLabel = '🔑 充能领星星';
    } else {
      locksHtml = `
        <span class="smap-lock-pill">⚡ 10口算</span>
        <span class="smap-lock-pill">🧩 5综合</span>
      `;
      ctaLabel = '🔑 解锁开箱';
    }

    bubbleEl.innerHTML = `
      <div class="smap-sheet-row">
        <img class="smap-sheet-thumb" src="${spriteSrc}" alt="" width="54" height="54">
        <div class="smap-sheet-copy">
          <div class="smap-b-head">
            <strong class="smap-b-zone">${slot.zoneIcon} ${slot.zoneName}</strong>
            <div class="smap-b-head-acts">
              <button type="button" class="smap-b-shake" data-smap-act="shake" title="摇一摇猜线索">🎲 摇一摇</button>
              <button type="button" class="smap-b-close" data-smap-act="close" aria-label="关闭">✕</button>
            </div>
          </div>
          <p class="smap-b-clue" id="smap-bubble-clue">${clue}</p>
        </div>
      </div>
      <div class="smap-sheet-foot">
        <div class="smap-b-locks">${locksHtml}</div>
        <button type="button" class="smap-b-cta" data-smap-act="unlock">${ctaLabel}</button>
      </div>
    `;
    bubbleEl.hidden = false;
    if (opts.shake !== false) {
      shakeNodeAndWhisper(slot, opts.speak !== false);
    }
  }

  function handleSlotClick(slotId, opts = {}) {
    const tv = global.TreasureVault;
    const state = callbacks.getState && callbacks.getState();
    if (!tv || !state) return;
    const slot = tv.SLOT_BY_ID.get(slotId);
    if (!slot) return;

    const tb = tv.ensureBoxState(state);
    tb.rocketSlotId = slot.slotId;
    if (callbacks.onSaveState) callbacks.onSaveState(state);

    closeBubble();
    flyRocketTo(slot, () => {
      openBubbleForSlot(slot, opts);
    }, true);
  }

  function renderMap() {
    const tv = global.TreasureVault;
    const state = callbacks.getState && callbacks.getState();
    if (!tv || !state || !nebulasLayer || !nodesLayer) return;

    const tb = tv.ensureBoxState(state);
    const recSlot = tv.getRecommendedSlot(state);
    const activeQuest = tv.getActiveQuest(state);
    const comp = tv.getCompanion(state);

    // 1. 渲染 5 座可点击岛屿热区（全景下点岛即丝滑放大展箱！）+ 6/6 彩虹环 + 岛名进度牌
    nebulasLayer.innerHTML = tv.MAP_ZONES.map((z) => {
      const zp = tv.getZoneProgress(state, z.id);
      const badgeTop = z.badgeY || (z.cy + z.ry);
      const isRecZone = recSlot && recSlot.theme === z.id;
      const isHalfZone = Boolean(activeQuest && activeQuest.theme === z.id && activeQuest.leg1Done && !activeQuest.leg2Done);
      return `
        <button type="button" class="smap-island-hit is-${z.id}${zp.complete ? ' is-complete' : ''}${isRecZone ? ' is-rec-zone' : ''}"
          data-zone-id="${z.id}"
          style="left:${z.cx}px;top:${z.cy}px;width:${z.rx * 2}px;height:${z.ry * 2}px;--neb-color:${z.color};"
          aria-label="放大进入${z.name}">
          <span class="smap-island-rainbow" aria-hidden="true"></span>
          ${isHalfZone ? '<span class="smap-ov-pill is-half">🔓 1/2 续开</span>' : (isRecZone ? '<span class="smap-ov-pill">✨ 点我探险</span>' : '')}
        </button>
        <button type="button" class="smap-zone-badge is-${z.id}${zp.complete ? ' is-complete' : ''}"
          data-zone-id="${z.id}"
          style="left:${z.cx}px;top:${badgeTop}px;"
          aria-label="进入${z.name}">
          <span>${z.icon} ${z.shortName}</span>
          <strong>${zp.complete ? '👑 满星' : `${zp.owned}/${zp.total}`}</strong>
        </button>
      `;
    }).join('');

    // 2. 渲染 30 个点位：全景时仅保留已安家萌物（清爽看风景），拉近后优雅展开 6 个大号 3D 宝箱！
    const greetings = ['❤️', '🎵', '⭐', '✨'];
    let ownedGreetIdx = 0;
    nodesLayer.innerHTML = tv.MAP_SLOTS.map((s) => {
      const owner = tv.getSlotOwner(state, s.slotId);
      const isRec = recSlot && recSlot.slotId === s.slotId && !owner;
      const isHalf = Boolean(activeQuest && activeQuest.slotId === s.slotId && activeQuest.leg1Done && !activeQuest.leg2Done);
      const isSel = activeSlotId === s.slotId;

      if (owner) {
        const greet = greetings[ownedGreetIdx % greetings.length];
        const showGreet = ownedGreetIdx < 3;
        ownedGreetIdx += 1;
        return `
          <button type="button" class="smap-node is-owned${owner.rare ? ' is-rare' : ''}${isSel ? ' is-selected' : ''}"
            data-slot-id="${s.slotId}" style="left:${s.x}px;top:${s.y}px;"
            aria-label="${owner.name}的家">
            ${showGreet ? `<span class="smap-greet-pop" aria-hidden="true">${greet}</span>` : ''}
            ${owner.rare ? '<span class="smap-node-crown" aria-hidden="true">👑</span>' : ''}
            <span class="smap-ground-shadow" aria-hidden="true"></span>
            <span class="smap-toy-wrap anim-${owner.anim || 'bob'}">
              <img src="${owner.img}" alt="${owner.name}" width="52" height="52" loading="lazy" draggable="false">
            </span>
            <span class="smap-node-name">${owner.name}</span>
          </button>
        `;
      }

      const spriteSrc = CHEST_SPRITES[s.chestTone] || CHEST_SPRITES.gold;
      return `
        <button type="button" class="smap-node is-chest${isRec ? ' is-recommended' : ''}${isHalf ? ' is-half-unlocked' : ''}${isSel ? ' is-selected' : ''}"
          data-slot-id="${s.slotId}" style="left:${s.x}px;top:${s.y}px;"
          aria-label="${s.zoneName}神秘宝箱">
          ${isHalf ? '<span class="smap-half-tag">🔓 1/2</span>' : (isRec ? '<span class="smap-rec-tag">✨ 点我</span>' : '')}
          <span class="smap-ground-shadow" aria-hidden="true"></span>
          <img class="smap-chest-img" src="${spriteSrc}" alt="" width="54" height="54" draggable="false">
        </button>
      `;
    }).join('');

    // 3. 随行小伙伴图标
    if (sidekickEl) {
      if (comp) {
        sidekickEl.hidden = false;
        const skImg = sidekickEl.querySelector('img');
        if (skImg) {
          skImg.src = comp.img;
          skImg.alt = comp.name;
        }
      } else {
        sidekickEl.hidden = true;
      }
    }

    // 4. 首次打开默认展示【🌍 9:16 五岛全景全家福】！
    const curSlot = tv.SLOT_BY_ID.get(tb.rocketSlotId) || recSlot || tv.MAP_SLOTS[0];
    if (!isFlying) {
      placeRocket(curSlot.x, curSlot.y, 0);
    }
    if (!hasCenteredOnce) {
      hasCenteredOnce = true;
      recomputeScaleBounds();
      zoomToOverview(false);
    }
  }

  function startInertia() {
    cancelAnimationFrame(inertiaRafId);
    function tick() {
      if (Math.abs(velX) < 0.35 && Math.abs(velY) < 0.35) return;
      const next = clampCamera(camX + velX, camY + velY, scale);
      camX = next.x;
      camY = next.y;
      velX *= 0.9;
      velY *= 0.9;
      applyTransform();
      inertiaRafId = requestAnimationFrame(tick);
    }
    inertiaRafId = requestAnimationFrame(tick);
  }

  function getPinchMetrics() {
    const pts = Array.from(activePointers.values());
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    return {
      dist: Math.hypot(dx, dy) || 1,
      midX: (pts[0].x + pts[1].x) * 0.5,
      midY: (pts[0].y + pts[1].y) * 0.5,
    };
  }

  function handleBubbleClick(e) {
    const actBtn = e.target.closest('[data-smap-act]');
    if (!actBtn) return;
    e.stopPropagation();
    const act = actBtn.dataset.smapAct;
    const tv = global.TreasureVault;
    const slot = tv && tv.SLOT_BY_ID.get(activeSlotId);
    if (act === 'close') {
      closeBubble();
      return;
    }
    if (act === 'shake' && slot) {
      shakeNodeAndWhisper(slot, true);
      return;
    }
    if (act === 'unlock' && slot && callbacks.onUnlockSlot) {
      closeBubble();
      callbacks.onUnlockSlot(slot);
      return;
    }
    if (act === 'visit-replay' && slot && callbacks.onVisitOwned) {
      closeBubble();
      callbacks.onVisitOwned(slot);
      return;
    }
    if (act === 'set-comp' && slot && callbacks.onSetCompanion) {
      callbacks.onSetCompanion(slot);
      renderMap();
      openBubbleForSlot(slot, { speak: false });
    }
  }

  function bindEvents() {
    if (!containerEl) return;

    containerEl.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.space3d-hud-top, .space3d-bottom-ui, .smap-sheet, .smap-zoom-ctrl')) return;
      cancelAnimationFrame(camRafId);
      cancelAnimationFrame(inertiaRafId);
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size === 1) {
        dragMoved = false;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        lastPtrX = e.clientX;
        lastPtrY = e.clientY;
        velX = 0;
        velY = 0;
      } else if (activePointers.size === 2) {
        dragMoved = true;
        const pm = getPinchMetrics();
        const rect = containerEl.getBoundingClientRect();
        pinchStartDist = pm.dist;
        pinchStartScale = scale;
        pinchWorldMidX = (pm.midX - rect.left - camX) / scale;
        pinchWorldMidY = (pm.midY - rect.top - camY) / scale;
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size === 2) {
        const pm = getPinchMetrics();
        const rect = containerEl.getBoundingClientRect();
        const rawScale = pinchStartScale * (pm.dist / pinchStartDist);
        const nextScale = Math.max(fitScale, Math.min(maxScale, rawScale));
        const rawX = (pm.midX - rect.left) - pinchWorldMidX * nextScale;
        const rawY = (pm.midY - rect.top) - pinchWorldMidY * nextScale;
        const clamped = clampCamera(rawX, rawY, nextScale);
        scale = nextScale;
        camX = clamped.x;
        camY = clamped.y;
        applyTransform();
        return;
      }

      if (activePointers.size === 1) {
        const dx = e.clientX - lastPtrX;
        const dy = e.clientY - lastPtrY;
        if (!dragMoved && Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 7) {
          dragMoved = true;
          containerEl.classList.add('is-dragging');
        }
        if (dragMoved) {
          const next = clampCamera(camX + dx, camY + dy, scale);
          camX = next.x;
          camY = next.y;
          velX = dx * 0.85;
          velY = dy * 0.85;
          applyTransform();
        }
        lastPtrX = e.clientX;
        lastPtrY = e.clientY;
      }
    }, { passive: true });

    const endPtr = (e) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.delete(e.pointerId);
      if (activePointers.size === 1) {
        const rem = Array.from(activePointers.values())[0];
        lastPtrX = rem.x;
        lastPtrY = rem.y;
        velX = 0;
        velY = 0;
      } else if (activePointers.size === 0) {
        containerEl.classList.remove('is-dragging');
        if (dragMoved) {
          startInertia();
          setTimeout(() => { dragMoved = false; }, 70);
        }
      }
    };
    window.addEventListener('pointerup', endPtr);
    window.addEventListener('pointercancel', endPtr);

    // 滚轮缩放（备用顺滑体验）
    containerEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      cancelAnimationFrame(camRafId);
      cancelAnimationFrame(inertiaRafId);
      const rect = containerEl.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const wx = (px - camX) / scale;
      const wy = (py - camY) / scale;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const nextScale = Math.max(fitScale, Math.min(maxScale, scale * factor));
      const clamped = clampCamera(px - wx * nextScale, py - wy * nextScale, nextScale);
      scale = nextScale;
      camX = clamped.x;
      camY = clamped.y;
      applyTransform();
    }, { passive: false });

    // 底部安全区浮层解锁卡片点击
    bubbleEl?.addEventListener('click', handleBubbleClick);

    // 世界层点击（全景下点岛放大 / 近景下点箱飞过去 / 彩蛋 / 空白处）
    worldEl?.addEventListener('click', (e) => {
      if (dragMoved) return;

      const egg = e.target.closest('[data-smap-egg]');
      if (egg) {
        e.stopPropagation();
        egg.classList.remove('is-boing');
        void egg.offsetWidth;
        egg.classList.add('is-boing');
        const ex = parseFloat(egg.style.left) || 378;
        const ey = parseFloat(egg.style.top) || 680;
        spawnBurstAt(ex, ey, ['🌟', '✨', '💫', '🎉']);
        if (callbacks.onPlaySound) callbacks.onPlaySound('celebrate');
        return;
      }

      // 点击已安家萌物或（放大状态下的）3D 宝箱
      const node = e.target.closest('[data-slot-id]');
      if (node) {
        e.stopPropagation();
        handleSlotClick(node.dataset.slotId);
        return;
      }

      // 全景下点击任意岛屿或岛屿铭牌 -> 丝滑放大拉近这座岛并展开 6 个大号 3D 宝箱！
      const zoneBtn = e.target.closest('[data-zone-id]');
      if (zoneBtn) {
        e.stopPropagation();
        if (callbacks.onPlaySound) callbacks.onPlaySound('tap');
        zoomToZone(zoneBtn.dataset.zoneId, true);
        return;
      }

      closeBubble();
    });

    // 右侧缩放控件：🌍 全景 / + / −
    zoomFitBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (callbacks.onPlaySound) callbacks.onPlaySound('tap');
      zoomToOverview(true);
    });
    zoomInBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (callbacks.onPlaySound) callbacks.onPlaySound('tap');
      if (isOverviewScale(scale)) {
        const tv = global.TreasureVault;
        const state = callbacks.getState && callbacks.getState();
        const rec = tv && state ? tv.getRecommendedSlot(state) : null;
        zoomToZone(rec ? rec.theme : 'pet', true);
      } else {
        const { vw, vh } = getViewportSize();
        const wx = (vw * 0.5 - camX) / scale;
        const wy = (vh * 0.44 - camY) / scale;
        animateCameraTo(scale * 1.24, wx, wy, 0.44, true);
      }
    });
    zoomOutBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (callbacks.onPlaySound) callbacks.onPlaySound('tap');
      if (scale <= fitScale * 1.22) {
        zoomToOverview(true);
      } else {
        const { vw, vh } = getViewportSize();
        const wx = (vw * 0.5 - camX) / scale;
        const wy = (vh * 0.44 - camY) / scale;
        animateCameraTo(scale * 0.78, wx, wy, 0.44, true);
      }
    });

    window.addEventListener('resize', () => {
      if (!initialized) return;
      const wasOv = isOverviewScale(scale);
      recomputeScaleBounds();
      if (wasOv) {
        zoomToOverview(false);
      } else {
        scale = Math.max(fitScale, Math.min(maxScale, scale));
        const next = clampCamera(camX, camY, scale);
        camX = next.x;
        camY = next.y;
        applyTransform();
      }
    });
  }

  function init(opts = {}) {
    callbacks = { ...callbacks, ...opts };
    containerEl = document.getElementById('home-star-map');
    stageEl = document.getElementById('space3d-stage');
    if (!containerEl || !global.TreasureVault) return;

    worldW = global.TreasureVault.MAP_WORLD.width;
    worldH = global.TreasureVault.MAP_WORLD.height;

    if (!initialized) {
      const starTones = ['#ffffff', '#fef08a', '#bae6fd', '#f5d0fe'];
      const starDots = Array.from({ length: 76 }, (_, i) => {
        const lx = ((i * 19.7 + 3.7) % 98).toFixed(1);
        const ly = ((i * 13.3 + 2.3) % 98).toFixed(1);
        const sz = (i % 3) + 1.8;
        const delay = ((i % 9) * 0.4).toFixed(2);
        const col = starTones[i % starTones.length];
        return `<span class="smap-bg-star" style="left:${lx}%;top:${ly}%;width:${sz}px;height:${sz}px;background:${col};animation-delay:${delay}s"></span>`;
      }).join('');

      containerEl.innerHTML = `
        <div class="smap-parallax" id="smap-parallax" aria-hidden="true">${starDots}</div>
        <div class="smap-world" id="smap-world" style="width:${worldW}px;height:${worldH}px;">
          <img class="smap-bg-art" src="assets/map/galaxy_map_portrait.webp" alt="" width="${worldW}" height="${worldH}" draggable="false">
          <div class="smap-nebulas" id="smap-nebulas"></div>
          <div class="smap-eggs" aria-label="星空趣味彩蛋">
            <button type="button" class="smap-egg is-ufo" data-smap-egg="ufo" style="left:555px;top:248px;" aria-label="迷你小飞碟彩蛋">${EGG_SVGS.ufo}</button>
            <button type="button" class="smap-egg is-meteor" data-smap-egg="meteor" style="left:110px;top:675px;" aria-label="许愿流星彩蛋">${EGG_SVGS.star}</button>
            <button type="button" class="smap-egg is-planet" data-smap-egg="planet" style="left:655px;top:730px;" aria-label="摇摆小星球彩蛋">${EGG_SVGS.planet}</button>
          </div>
          <div class="smap-trail-layer" id="smap-trail-layer" aria-hidden="true"></div>
          <div class="smap-nodes" id="smap-nodes"></div>
          <div class="smap-sidekick" id="smap-sidekick" hidden aria-hidden="true">
            <img src="" alt="" width="38" height="38" draggable="false">
          </div>
          <div class="smap-rocket" id="smap-rocket" aria-hidden="true">
            <img class="smap-rocket-img" src="assets/map/rocket_3d.webp" alt="" width="64" height="64" draggable="false">
          </div>
        </div>
        <!-- 右侧轻巧缩放与一键回全景控件 -->
        <div class="smap-zoom-ctrl" aria-label="地图缩放控制">
          <button type="button" class="smap-zoom-pill" id="btn-smap-fit" hidden aria-label="回到 5 岛全景">🌍 全景</button>
          <div class="smap-zoom-pair">
            <button type="button" class="smap-zoom-btn" id="btn-smap-zoom-in" aria-label="放大地图">＋</button>
            <button type="button" class="smap-zoom-btn" id="btn-smap-zoom-out" aria-label="缩小地图">－</button>
          </div>
        </div>
        <!-- 视口安全区底部浮层解锁卡片（零遮挡！） -->
        <div class="smap-sheet" id="smap-bubble" hidden role="dialog" aria-label="宝箱解锁信息"></div>
      `;

      parallaxEl = containerEl.querySelector('#smap-parallax');
      worldEl = containerEl.querySelector('#smap-world');
      nebulasLayer = containerEl.querySelector('#smap-nebulas');
      nodesLayer = containerEl.querySelector('#smap-nodes');
      trailLayer = containerEl.querySelector('#smap-trail-layer');
      rocketEl = containerEl.querySelector('#smap-rocket');
      sidekickEl = containerEl.querySelector('#smap-sidekick');
      bubbleEl = containerEl.querySelector('#smap-bubble');
      zoomFitBtn = containerEl.querySelector('#btn-smap-fit');
      zoomInBtn = containerEl.querySelector('#btn-smap-zoom-in');
      zoomOutBtn = containerEl.querySelector('#btn-smap-zoom-out');

      bindEvents();
      initialized = true;
    }
    renderMap();
  }

  function refresh() {
    if (!initialized) return;
    renderMap();
  }

  function flyToRecommended(autoUnlock = false) {
    const tv = global.TreasureVault;
    const state = callbacks.getState && callbacks.getState();
    if (!tv || !state) return;
    const rec = tv.getRecommendedSlot(state);
    if (!rec) return;
    if (autoUnlock) {
      closeBubble();
      flyRocketTo(rec, () => {
        if (callbacks.onUnlockSlot) callbacks.onUnlockSlot(rec);
      }, true);
    } else {
      handleSlotClick(rec.slotId);
    }
  }

  function celebrateNewHome(slotId, zoneJustCompleted = false) {
    const tv = global.TreasureVault;
    if (!tv || !initialized) return;
    closeBubble();
    renderMap();
    const slot = tv.SLOT_BY_ID.get(slotId);
    if (!slot) return;
    placeRocket(slot.x, slot.y, 0);
    // 先拉近展示新萌物安家高光！
    animateCameraTo(islandZoomScale, slot.x, slot.y, 0.44, true);
    setTimeout(() => {
      const node = nodesLayer && nodesLayer.querySelector(`[data-slot-id="${slot.slotId}"]`);
      if (node) {
        node.classList.remove('is-just-homed');
        void node.offsetWidth;
        node.classList.add('is-just-homed');
      }
      spawnBurstAt(slot.x, slot.y - 12, zoneJustCompleted ? ['🌈', '👑', '🎉', '⭐', '✨', '💖'] : ['🎉', '⭐', '✨', '💛']);
      if (callbacks.onPlaySound) callbacks.onPlaySound('celebrate');
    }, 300);
  }

  function togglePause() {
    isPaused = !isPaused;
    if (containerEl) containerEl.classList.toggle('is-paused', isPaused);
    return isPaused;
  }

  function recenter() {
    if (!initialized) return;
    zoomToOverview(true);
  }

  global.StarMap = {
    init,
    refresh,
    flyToSlot: handleSlotClick,
    flyToRecommended,
    zoomToZone,
    zoomToOverview,
    celebrateNewHome,
    closeBubble,
    togglePause,
    recenter,
    getScale: () => scale,
    isOverview: () => isOverviewScale(scale),
    isInitialized: () => initialized,
  };
})(window);
