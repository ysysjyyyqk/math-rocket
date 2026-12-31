/* ==========================================================================
   star-map.js — 数学小飞船 · 「🗺️ 绘本级 5 岛星际藏宝大地图」60fps 互动引擎
   - 1080×1080 手绘 3D 绘本 5 岛星际大地图（彩虹星桥相连，紧凑热闹）
   - 5 色透明 3D Pixar 宝箱精灵 + 3D 胖火箭 + 随行小伙伴拖尾焰弧线伴飞
   - 视口安全区底部浮层解锁卡片（绝不被顶栏/地址栏遮挡，任何短屏/横屏都清晰！）
   - 摇一摇偷听主题线索 + 半路锁存徽标 + 6/6 岛屿彩虹皇冠光环 + 定制矢量彩蛋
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
  let locateBtn = null;

  let callbacks = {
    getState: null,
    onUnlockSlot: null,
    onVisitOwned: null,
    onSetCompanion: null,
    onPlaySound: null,
    onSpeak: null,
    onSaveState: null,
  };

  let worldW = 960;
  let worldH = 960;
  let camX = 0;
  let camY = 0;
  let velX = 0;
  let velY = 0;
  let isDragging = false;
  let dragMoved = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let lastPtrX = 0;
  let lastPtrY = 0;
  let activePointerId = null;

  let rocketX = 480;
  let rocketY = 488;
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

  // 定制高清矢量星空彩蛋（彻底告别各手机系统丑陋黑框 Emoji！）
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

  function clampCamera(x, y) {
    const { vw, vh } = getViewportSize();
    const padX = 24;
    const padTop = 36;
    const padBottom = 110;
    const minX = Math.min(padX, vw - worldW - padX);
    const maxX = Math.max(padX, (vw - worldW) / 2);
    const minY = Math.min(padTop, vh - worldH - padBottom);
    const maxY = Math.max(padTop, (vh - worldH) / 2);
    return {
      x: Math.max(minX, Math.min(maxX, x)),
      y: Math.max(minY, Math.min(maxY, y)),
    };
  }

  function applyCamera() {
    if (worldEl) {
      worldEl.style.transform = `translate3d(${camX.toFixed(1)}px, ${camY.toFixed(1)}px, 0)`;
    }
    if (parallaxEl) {
      parallaxEl.style.transform = `translate3d(${(camX * 0.22).toFixed(1)}px, ${(camY * 0.22).toFixed(1)}px, 0)`;
    }
    updateLocateVisibility();
  }

  function updateLocateVisibility() {
    if (!locateBtn || !containerEl) return;
    if (activeSlotId) {
      locateBtn.hidden = true;
      return;
    }
    const { vw, vh } = getViewportSize();
    const rx = rocketX + camX;
    const ry = rocketY + camY;
    const outOfView = rx < 28 || rx > vw - 28 || ry < 64 || ry > vh - 135;
    locateBtn.hidden = !outOfView;
  }

  function centerOnWorldPoint(wx, wy, smooth = true, screenRatioY = 0.44) {
    const { vw, vh } = getViewportSize();
    const target = clampCamera(vw * 0.5 - wx, vh * screenRatioY - wy);
    cancelAnimationFrame(camRafId);
    cancelAnimationFrame(inertiaRafId);
    if (!smooth || isPaused) {
      camX = target.x;
      camY = target.y;
      applyCamera();
      return;
    }
    const startX = camX;
    const startY = camY;
    const startT = performance.now();
    const dur = 460;
    function step(now) {
      const p = Math.min(1, (now - startT) / dur);
      const ease = 1 - Math.pow(1 - p, 3);
      camX = startX + (target.x - startX) * ease;
      camY = startY + (target.y - startY) * ease;
      applyCamera();
      if (p < 1) camRafId = requestAnimationFrame(step);
    }
    camRafId = requestAnimationFrame(step);
  }

  function placeRocket(x, y, angleDeg = 0) {
    rocketX = x;
    rocketY = y;
    if (rocketEl) {
      rocketEl.style.transform = `translate3d(${(x - 32).toFixed(1)}px, ${(y - 78).toFixed(1)}px, 0) rotate(${angleDeg.toFixed(1)}deg)`;
    }
    if (sidekickEl && !sidekickEl.hidden) {
      sidekickEl.style.transform = `translate3d(${(x - 62).toFixed(1)}px, ${(y - 52).toFixed(1)}px, 0)`;
    }
    updateLocateVisibility();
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

  function flyRocketTo(slot, onArrive) {
    if (!slot) return;
    const sx = rocketX;
    const sy = rocketY;
    const tx = slot.x;
    const ty = slot.y;
    const dist = Math.hypot(tx - sx, ty - sy);

    // 把目标宝箱平滑居中在「上半黄金聚焦区」(0.33)，为下方悬浮解锁卡留足呼吸空间！
    centerOnWorldPoint(tx, ty, true, 0.33);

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
    const dur = Math.min(720, Math.max(420, dist * 1.1));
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
        rocketEl.style.transform = `translate3d(${(cur.x - 32).toFixed(1)}px, ${(cur.y - 78).toFixed(1)}px, 0) rotate(${ang.toFixed(1)}deg)`;
      }
      if (sidekickEl && !sidekickEl.hidden) {
        const lagT = Math.max(0, t - 0.16);
        const sk = bezier(lagT);
        sidekickEl.style.transform = `translate3d(${(sk.x - 22).toFixed(1)}px, ${(sk.y - 46).toFixed(1)}px, 0)`;
        if (now - lastTrailT > 55) spawnTrailDot(sk.x, sk.y - 18, true);
      }
      if (now - lastTrailT > 55) {
        lastTrailT = now;
        spawnTrailDot(cur.x, cur.y - 26, false);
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
    updateLocateVisibility();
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
      updateLocateVisibility();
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
    updateLocateVisibility();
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
    });
  }

  function renderMap() {
    const tv = global.TreasureVault;
    const state = callbacks.getState && callbacks.getState();
    if (!tv || !state || !nebulasLayer || !nodesLayer) return;

    const tb = tv.ensureBoxState(state);
    const recSlot = tv.getRecommendedSlot(state);
    const activeQuest = tv.getActiveQuest(state);
    const comp = tv.getCompanion(state);

    // 1. 渲染 5 座岛屿铭牌 + 6/6 满星彩虹皇冠光环
    nebulasLayer.innerHTML = tv.MAP_ZONES.map((z) => {
      const zp = tv.getZoneProgress(state, z.id);
      const badgeTop = z.badgeY || (z.cy + z.ry);
      return `
        <div class="smap-island-aura is-${z.id}${zp.complete ? ' is-complete' : ''}"
          style="left:${z.cx}px;top:${z.cy}px;width:${z.rx * 2}px;height:${z.ry * 2}px;--neb-color:${z.color};">
          <div class="smap-island-rainbow" aria-hidden="true"></div>
        </div>
        <div class="smap-zone-badge is-${z.id}${zp.complete ? ' is-complete' : ''}"
          style="left:${z.cx}px;top:${badgeTop}px;">
          <span>${z.icon} ${z.shortName}</span>
          <strong>${zp.complete ? '👑 满星' : `${zp.owned}/${zp.total}`}</strong>
        </div>
      `;
    }).join('');

    // 2. 渲染 30 个 3D 透明宝箱 / 已安家萌物点位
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
              <img src="${owner.img}" alt="${owner.name}" width="54" height="54" loading="lazy" draggable="false">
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
          <img class="smap-chest-img" src="${spriteSrc}" alt="" width="56" height="56" draggable="false">
        </button>
      `;
    }).join('');

    // 3. 同步随行小伙伴图标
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

    // 4. 首次渲染居中聚焦当前/推荐宝箱
    const curSlot = tv.SLOT_BY_ID.get(tb.rocketSlotId) || recSlot || tv.MAP_SLOTS[0];
    if (!isFlying) {
      placeRocket(curSlot.x, curSlot.y, 0);
    }
    if (!hasCenteredOnce) {
      hasCenteredOnce = true;
      const focusSlot = (activeQuest && activeQuest.leg1Done && !activeQuest.leg2Done && tv.SLOT_BY_ID.get(activeQuest.slotId))
        || recSlot
        || curSlot;
      placeRocket(focusSlot.x, focusSlot.y, 0);
      centerOnWorldPoint(focusSlot.x, focusSlot.y, false, 0.45);
    }
  }

  function startInertia() {
    cancelAnimationFrame(inertiaRafId);
    function tick() {
      if (Math.abs(velX) < 0.35 && Math.abs(velY) < 0.35) return;
      const next = clampCamera(camX + velX, camY + velY);
      camX = next.x;
      camY = next.y;
      velX *= 0.9;
      velY *= 0.9;
      applyCamera();
      inertiaRafId = requestAnimationFrame(tick);
    }
    inertiaRafId = requestAnimationFrame(tick);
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
      if (e.target.closest('.space3d-hud-top, .space3d-bottom-ui, .smap-sheet, .smap-locate-btn')) return;
      cancelAnimationFrame(camRafId);
      cancelAnimationFrame(inertiaRafId);
      activePointerId = e.pointerId;
      isDragging = true;
      dragMoved = false;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
      velX = 0;
      velY = 0;
    });

    window.addEventListener('pointermove', (e) => {
      if (!isDragging || e.pointerId !== activePointerId) return;
      const dx = e.clientX - lastPtrX;
      const dy = e.clientY - lastPtrY;
      if (!dragMoved && Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 7) {
        dragMoved = true;
        containerEl.classList.add('is-dragging');
      }
      if (dragMoved) {
        const next = clampCamera(camX + dx, camY + dy);
        camX = next.x;
        camY = next.y;
        velX = dx * 0.85;
        velY = dy * 0.85;
        applyCamera();
      }
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
    }, { passive: true });

    const endDrag = (e) => {
      if (!isDragging || (e && e.pointerId !== activePointerId)) return;
      isDragging = false;
      activePointerId = null;
      containerEl.classList.remove('is-dragging');
      if (dragMoved) {
        startInertia();
        setTimeout(() => { dragMoved = false; }, 60);
      }
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    // 底部安全区浮层解锁卡片点击
    bubbleEl?.addEventListener('click', handleBubbleClick);

    // 世界层点击（宝箱 / 彩蛋 / 空白处）
    worldEl?.addEventListener('click', (e) => {
      if (dragMoved) return;

      const egg = e.target.closest('[data-smap-egg]');
      if (egg) {
        e.stopPropagation();
        egg.classList.remove('is-boing');
        void egg.offsetWidth;
        egg.classList.add('is-boing');
        const ex = parseFloat(egg.style.left) || 480;
        const ey = parseFloat(egg.style.top) || 480;
        spawnBurstAt(ex, ey, ['🌟', '✨', '💫', '🎉']);
        if (callbacks.onPlaySound) callbacks.onPlaySound('celebrate');
        return;
      }

      const node = e.target.closest('[data-slot-id]');
      if (node) {
        e.stopPropagation();
        handleSlotClick(node.dataset.slotId);
        return;
      }

      closeBubble();
    });

    locateBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (callbacks.onPlaySound) callbacks.onPlaySound('tap');
      centerOnWorldPoint(rocketX, rocketY, true, 0.45);
    });

    window.addEventListener('resize', () => {
      if (!initialized) return;
      const next = clampCamera(camX, camY);
      camX = next.x;
      camY = next.y;
      applyCamera();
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
      const starDots = Array.from({ length: 48 }, (_, i) => {
        const lx = (i * 197 + 43) % (worldW + 180);
        const ly = (i * 131 + 29) % (worldH + 180);
        const sz = (i % 3) + 2;
        const delay = ((i % 7) * 0.45).toFixed(2);
        return `<span class="smap-bg-star" style="left:${lx}px;top:${ly}px;width:${sz}px;height:${sz}px;animation-delay:${delay}s"></span>`;
      }).join('');

      containerEl.innerHTML = `
        <div class="smap-parallax" id="smap-parallax" aria-hidden="true">${starDots}</div>
        <div class="smap-world" id="smap-world" style="width:${worldW}px;height:${worldH}px;">
          <img class="smap-bg-art" src="assets/map/galaxy_map_bg.webp" alt="" width="${worldW}" height="${worldH}" draggable="false">
          <div class="smap-nebulas" id="smap-nebulas"></div>
          <div class="smap-eggs" aria-label="星空趣味彩蛋">
            <button type="button" class="smap-egg is-ufo" data-smap-egg="ufo" style="left:480px;top:158px;" aria-label="迷你小飞碟彩蛋">${EGG_SVGS.ufo}</button>
            <button type="button" class="smap-egg is-meteor" data-smap-egg="meteor" style="left:112px;top:492px;" aria-label="许愿流星彩蛋">${EGG_SVGS.star}</button>
            <button type="button" class="smap-egg is-planet" data-smap-egg="planet" style="left:852px;top:492px;" aria-label="摇摆小星球彩蛋">${EGG_SVGS.planet}</button>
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
        <!-- 视口安全区底部浮层解锁卡片（绝对零遮挡！） -->
        <div class="smap-sheet" id="smap-bubble" hidden role="dialog" aria-label="宝箱解锁信息"></div>
        <button type="button" class="smap-locate-btn" id="btn-smap-locate" hidden aria-label="回到小火箭位置">📍 找火箭</button>
      `;

      parallaxEl = containerEl.querySelector('#smap-parallax');
      worldEl = containerEl.querySelector('#smap-world');
      nebulasLayer = containerEl.querySelector('#smap-nebulas');
      nodesLayer = containerEl.querySelector('#smap-nodes');
      trailLayer = containerEl.querySelector('#smap-trail-layer');
      rocketEl = containerEl.querySelector('#smap-rocket');
      sidekickEl = containerEl.querySelector('#smap-sidekick');
      bubbleEl = containerEl.querySelector('#smap-bubble');
      locateBtn = containerEl.querySelector('#btn-smap-locate');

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
      });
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
    centerOnWorldPoint(slot.x, slot.y, true, 0.45);
    setTimeout(() => {
      const node = nodesLayer && nodesLayer.querySelector(`[data-slot-id="${slot.slotId}"]`);
      if (node) {
        node.classList.remove('is-just-homed');
        void node.offsetWidth;
        node.classList.add('is-just-homed');
      }
      spawnBurstAt(slot.x, slot.y - 12, zoneJustCompleted ? ['🌈', '👑', '🎉', '⭐', '✨', '💖'] : ['🎉', '⭐', '✨', '💛']);
      if (callbacks.onPlaySound) callbacks.onPlaySound('celebrate');
    }, 280);
  }

  function togglePause() {
    isPaused = !isPaused;
    if (containerEl) containerEl.classList.toggle('is-paused', isPaused);
    return isPaused;
  }

  function recenter() {
    if (!initialized) return;
    centerOnWorldPoint(rocketX, rocketY, true, 0.45);
  }

  global.StarMap = {
    init,
    refresh,
    flyToSlot: handleSlotClick,
    flyToRecommended,
    celebrateNewHome,
    closeBubble,
    togglePause,
    recenter,
    isInitialized: () => initialized,
  };
})(window);
