/* ==========================================================================
   star-map.js — 数学小飞船 · 「🗺️ 星际藏宝大地图」60fps 互动绘本引擎
   - 5 大主题星云 × 6 宝箱点位 = 30 个自由探索坐标
   - 单指平滑拖拽 + 惯性滑行 + 视差星空 + 严格区分拖动与点击防误触
   - 小火箭二次贝塞尔弧线飞向目标宝箱 + 随行小伙伴拖星尘尾焰伴飞
   - 摇一摇偷听主题盲盒线索 + 极简双锁解锁气泡 + 半路锁存徽标
   - 已安家萌物随机冒爱心气泡 + 6/6 星云彩虹皇冠光环 + 3 个星空小彩蛋
   ========================================================================== */

(function (global) {
  'use strict';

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

  let worldW = 1160;
  let worldH = 1260;
  let camX = 0; // 世界左上角在视口中的 X 偏移（通常 <= 0）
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

  let rocketX = 580;
  let rocketY = 610;
  let rocketAngle = 0;
  let isFlying = false;
  let flyRafId = 0;
  let camRafId = 0;
  let inertiaRafId = 0;
  let isPaused = false;
  let activeSlotId = '';
  let initialized = false;
  let hasCenteredOnce = false;
  let clueStep = 0;

  const CHEST_COLORS = {
    pink:   { lid: '#f472b6', body: '#db2777', trim: '#fde047', glow: '#f9a8d4' },
    mint:   { lid: '#34d399', body: '#059669', trim: '#fde047', glow: '#6ee7b7' },
    peach:  { lid: '#fb923c', body: '#ea580c', trim: '#fef08a', glow: '#fdba74' },
    violet: { lid: '#818cf8', body: '#4f46e5', trim: '#fde047', glow: '#a5b4fc' },
    gold:   { lid: '#fbbf24', body: '#d97706', trim: '#fef9c3', glow: '#fde047' },
  };

  function chestSvg(tone, isHalfUnlocked, isBonusMode) {
    const c = CHEST_COLORS[tone] || CHEST_COLORS.gold;
    const lockFill = isHalfUnlocked ? '#38bdf8' : (isBonusMode ? '#fde047' : '#fef08a');
    return `
      <svg class="smap-chest-svg" viewBox="0 0 64 64" aria-hidden="true">
        <ellipse cx="32" cy="56" rx="22" ry="6" fill="rgba(4,9,30,0.42)"/>
        <rect x="10" y="27" width="44" height="26" rx="8" fill="${c.body}" stroke="#fff7ed" stroke-width="2.2"/>
        <path d="M8 29 C8 16 18 11 32 11 C46 11 56 16 56 29 Z" fill="${c.lid}" stroke="#fff7ed" stroke-width="2.2"/>
        <rect x="10" y="26" width="44" height="6" rx="2.5" fill="${c.trim}"/>
        <rect x="20" y="13" width="5" height="39" rx="2" fill="${c.trim}" opacity="0.88"/>
        <rect x="39" y="13" width="5" height="39" rx="2" fill="${c.trim}" opacity="0.88"/>
        <rect x="26" y="23" width="12" height="14" rx="4" fill="${lockFill}" stroke="#92400e" stroke-width="2"/>
        <circle cx="32" cy="29.5" r="2.2" fill="#78350f"/>
        <path d="M16 18 Q22 14 29 15" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="2.4" stroke-linecap="round"/>
      </svg>
    `;
  }

  function rocketSvgHtml() {
    return `
      <svg class="smap-rocket-svg" viewBox="0 0 72 86" aria-hidden="true">
        <defs>
          <linearGradient id="smRBody" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fffdf8"/>
            <stop offset="100%" stop-color="#e2e8f0"/>
          </linearGradient>
          <linearGradient id="smRNose" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fb923c"/>
            <stop offset="100%" stop-color="#ea380c"/>
          </linearGradient>
          <linearGradient id="smRFlame" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#fef08a"/>
            <stop offset="60%" stop-color="#fb923c"/>
            <stop offset="100%" stop-color="#ef4444"/>
          </linearGradient>
        </defs>
        <g class="smap-rocket-flame">
          <path d="M28 58 Q36 84 44 58 Z" fill="url(#smRFlame)"/>
          <path d="M32 58 Q36 74 40 58 Z" fill="#fef9c3"/>
        </g>
        <path d="M22 41 C10 47 8 56 12 63 L24 55 Z" fill="url(#smRNose)"/>
        <path d="M50 41 C62 47 64 56 60 63 L48 55 Z" fill="url(#smRNose)"/>
        <path d="M36 5 C50 18 54 37 49 58 L23 58 C18 37 22 18 36 5 Z" fill="url(#smRBody)" stroke="#fff" stroke-width="1.5"/>
        <path d="M36 5 C43 12 47 19 49 25 L23 25 C25 19 29 12 36 5 Z" fill="url(#smRNose)"/>
        <rect x="23" y="48" width="26" height="5" rx="2.5" fill="#fbbf24"/>
        <circle cx="36" cy="35" r="9.5" fill="#64748b"/>
        <circle cx="36" cy="35" r="7.2" fill="#38bdf8"/>
        <circle cx="33.5" cy="33" r="2.2" fill="#e0f2fe"/>
      </svg>
    `;
  }

  function getViewportSize() {
    if (!containerEl) return { vw: 390, vh: 700 };
    return {
      vw: containerEl.clientWidth || window.innerWidth || 390,
      vh: containerEl.clientHeight || window.innerHeight || 700,
    };
  }

  function clampCamera(x, y) {
    const { vw, vh } = getViewportSize();
    const padX = 56;
    const padTop = 76;
    const padBottom = 152; // 留出底部「一键出发」和 4 键底栏的舒服视野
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
      parallaxEl.style.transform = `translate3d(${(camX * 0.28).toFixed(1)}px, ${(camY * 0.28).toFixed(1)}px, 0)`;
    }
    updateLocateVisibility();
  }

  function updateLocateVisibility() {
    if (!locateBtn || !containerEl) return;
    const { vw, vh } = getViewportSize();
    const rx = rocketX + camX;
    const ry = rocketY + camY;
    const outOfView = rx < 28 || rx > vw - 28 || ry < 64 || ry > vh - 140;
    locateBtn.hidden = !outOfView;
  }

  function centerOnWorldPoint(wx, wy, smooth = true, biasY = 26) {
    const { vw, vh } = getViewportSize();
    // 稍微把焦点放在屏幕中偏上（避开底部悬浮按钮与导航栏）
    const target = clampCamera(vw * 0.5 - wx, vh * 0.44 - wy + biasY);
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
    const dur = 480;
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
    rocketAngle = angleDeg;
    if (rocketEl) {
      rocketEl.style.transform = `translate3d(${(x - 32).toFixed(1)}px, ${(y - 82).toFixed(1)}px, 0) rotate(${angleDeg.toFixed(1)}deg)`;
    }
    if (sidekickEl && !sidekickEl.hidden) {
      sidekickEl.style.transform = `translate3d(${(x - 66).toFixed(1)}px, ${(y - 54).toFixed(1)}px, 0)`;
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
      const dist = 42 + (idx % 2) * 16;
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

    centerOnWorldPoint(tx, ty, true, 30);

    if (dist < 18 || isPaused) {
      placeRocket(tx, ty, 0);
      if (onArrive) onArrive();
      return;
    }

    cancelAnimationFrame(flyRafId);
    isFlying = true;
    if (rocketEl) rocketEl.classList.add('is-flying');
    if (callbacks.onPlaySound) callbacks.onPlaySound('launch');

    // 二次贝塞尔弧线控制点（往高处优雅拱起）
    const mx = (sx + tx) * 0.5;
    const my = Math.min(sy, ty) - Math.min(130, Math.max(48, dist * 0.28));
    const dur = Math.min(780, Math.max(460, dist * 1.15));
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
      const dx = ahead.x - cur.x;
      const dy = ahead.y - cur.y;
      const ang = rawT > 0.92 ? 0 : (Math.atan2(dy, dx) * 180) / Math.PI + 90;

      rocketX = cur.x;
      rocketY = cur.y;
      if (rocketEl) {
        rocketEl.style.transform = `translate3d(${(cur.x - 32).toFixed(1)}px, ${(cur.y - 68).toFixed(1)}px, 0) rotate(${ang.toFixed(1)}deg)`;
      }

      // 随行小伙伴拖尾焰紧随其后！
      if (sidekickEl && !sidekickEl.hidden) {
        const lagT = Math.max(0, t - 0.16);
        const sk = bezier(lagT);
        sidekickEl.style.transform = `translate3d(${(sk.x - 24).toFixed(1)}px, ${(sk.y - 42).toFixed(1)}px, 0)`;
        if (now - lastTrailT > 55) {
          spawnTrailDot(sk.x, sk.y - 16, true);
        }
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
    if (nodesLayer) {
      nodesLayer.querySelectorAll('.smap-node.is-selected').forEach((n) => n.classList.remove('is-selected'));
    }
  }

  function positionBubbleForSlot(slot) {
    if (!bubbleEl || !slot) return;
    // 默认弹在火箭与宝箱正上方；若靠近顶部边缘则改弹在下方
    const putBelow = slot.y < 260;
    bubbleEl.classList.toggle('is-below', putBelow);
    bubbleEl.style.left = `${slot.x}px`;
    bubbleEl.style.top = `${putBelow ? slot.y + 56 : slot.y - 88}px`;
    bubbleEl.hidden = false;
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
        <div class="smap-b-head">
          <span class="smap-b-zone">${slot.zoneIcon} ${owner.name}</span>
          <button type="button" class="smap-b-close" data-smap-act="close" aria-label="关闭">✕</button>
        </div>
        <p class="smap-b-clue" id="smap-bubble-clue">💬 ${owner.line}</p>
        <div class="smap-b-actions">
          <button type="button" class="smap-b-btn is-secondary" data-smap-act="visit-replay">🎁 再开一次</button>
          <button type="button" class="smap-b-btn is-primary" data-smap-act="set-comp">${isComp ? '✓ 正在陪你飞' : '⭐ 带它一起飞'}</button>
        </div>
      `;
      positionBubbleForSlot(slot);
      spawnBurstAt(slot.x, slot.y - 12, ['❤️', '⭐', '✨']);
      if (callbacks.onPlaySound) callbacks.onPlaySound('match');
      if (opts.speak !== false && callbacks.onSpeak) callbacks.onSpeak(owner.line);
      return;
    }

    const clue = tv.getShakeClue(slot.theme, slot.slotId);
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
      <div class="smap-b-head">
        <span class="smap-b-zone">${slot.zoneIcon} ${slot.zoneName}</span>
        <button type="button" class="smap-b-shake" data-smap-act="shake" title="摇一摇猜线索">🎲 摇一摇</button>
      </div>
      <p class="smap-b-clue" id="smap-bubble-clue">${clue}</p>
      <div class="smap-b-locks">${locksHtml}</div>
      <button type="button" class="smap-b-cta" data-smap-act="unlock">${ctaLabel}</button>
    `;
    positionBubbleForSlot(slot);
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
    const todayClaimed = tv.isTodayBoxClaimed(state);
    const comp = tv.getCompanion(state);

    // 1. 渲染 5 大星云背景与 6/6 满星彩虹环
    nebulasLayer.innerHTML = tv.MAP_ZONES.map((z) => {
      const zp = tv.getZoneProgress(state, z.id);
      return `
        <div class="smap-nebula is-${z.id}${zp.complete ? ' is-complete' : ''}"
          style="left:${z.cx}px;top:${z.cy}px;width:${z.rx * 2}px;height:${z.ry * 2}px;--neb-color:${z.color};--neb-glow:${z.glow};">
          <div class="smap-nebula-ring" aria-hidden="true"></div>
          <div class="smap-zone-badge">
            <span>${z.icon} ${z.shortName}</span>
            <strong>${zp.complete ? '👑 满星' : `${zp.owned}/${zp.total}`}</strong>
          </div>
        </div>
      `;
    }).join('');

    // 2. 渲染 30 个宝箱 / 已安家萌物点位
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
            <span class="smap-island-pad" aria-hidden="true"></span>
            <span class="smap-toy-wrap anim-${owner.anim || 'bob'}">
              <img src="${owner.img}" alt="${owner.name}" width="60" height="60" loading="lazy">
            </span>
            <span class="smap-node-name">${owner.name}</span>
          </button>
        `;
      }

      return `
        <button type="button" class="smap-node is-chest${isRec ? ' is-recommended' : ''}${isHalf ? ' is-half-unlocked' : ''}${isSel ? ' is-selected' : ''}"
          data-slot-id="${s.slotId}" style="left:${s.x}px;top:${s.y}px;"
          aria-label="${s.zoneName}神秘宝箱">
          ${isHalf ? '<span class="smap-half-tag">🔓 1/2</span>' : (isRec ? '<span class="smap-rec-tag">✨ 点我</span>' : '')}
          <span class="smap-island-pad is-empty" aria-hidden="true"></span>
          ${chestSvg(s.chestTone, isHalf, todayClaimed)}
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

    // 4. 首次渲染时定位小火箭并把镜头温柔对准当前/推荐宝箱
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
      centerOnWorldPoint(focusSlot.x, focusSlot.y, false, 24);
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

  function bindEvents() {
    if (!containerEl) return;

    containerEl.addEventListener('pointerdown', (e) => {
      // 点击顶部 HUD、底部按钮、解锁气泡内部时不启动地图拖拽
      if (e.target.closest('.space3d-hud-top, .space3d-bottom-ui, .smap-bubble, .smap-locate-btn')) return;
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

    // 点击节点 / 彩蛋 / 空白处
    worldEl?.addEventListener('click', (e) => {
      if (dragMoved) return;

      // 气泡按钮交互
      const actBtn = e.target.closest('[data-smap-act]');
      if (actBtn) {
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
          return;
        }
        return;
      }

      // 星空小彩蛋
      const egg = e.target.closest('[data-smap-egg]');
      if (egg) {
        e.stopPropagation();
        egg.classList.remove('is-boing');
        void egg.offsetWidth;
        egg.classList.add('is-boing');
        const ex = parseFloat(egg.style.left) || 580;
        const ey = parseFloat(egg.style.top) || 500;
        spawnBurstAt(ex, ey, ['🌟', '✨', '💫', '🎉']);
        if (callbacks.onPlaySound) callbacks.onPlaySound('celebrate');
        return;
      }

      // 点击 30 个宝箱或萌物家园
      const node = e.target.closest('[data-slot-id]');
      if (node) {
        e.stopPropagation();
        handleSlotClick(node.dataset.slotId);
        return;
      }

      // 点击空白星域关闭解锁气泡
      closeBubble();
    });

    // 📍 找火箭按钮
    locateBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (callbacks.onPlaySound) callbacks.onPlaySound('tap');
      centerOnWorldPoint(rocketX, rocketY, true, 26);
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
    if (!containerEl || !global.TreasureVault) return;

    worldW = global.TreasureVault.MAP_WORLD.width;
    worldH = global.TreasureVault.MAP_WORLD.height;

    if (!initialized) {
      // 生成静态视差星空背景星点
      const starDots = Array.from({ length: 62 }, (_, i) => {
        const lx = (i * 197 + 43) % (worldW + 200);
        const ly = (i * 131 + 29) % (worldH + 200);
        const sz = (i % 3) + 2;
        const delay = ((i % 7) * 0.45).toFixed(2);
        return `<span class="smap-bg-star" style="left:${lx}px;top:${ly}px;width:${sz}px;height:${sz}px;animation-delay:${delay}s"></span>`;
      }).join('');

      containerEl.innerHTML = `
        <div class="smap-parallax" id="smap-parallax" aria-hidden="true">${starDots}</div>
        <div class="smap-world" id="smap-world" style="width:${worldW}px;height:${worldH}px;">
          <svg class="smap-routes-svg" viewBox="0 0 ${worldW} ${worldH}" aria-hidden="true">
            <path d="M280 300 Q430 430 580 610 T875 950" fill="none" stroke="rgba(165,180,252,0.28)" stroke-width="4" stroke-dasharray="10 12" stroke-linecap="round"/>
            <path d="M880 310 Q720 460 580 610 T285 950" fill="none" stroke="rgba(253,224,71,0.24)" stroke-width="4" stroke-dasharray="10 12" stroke-linecap="round"/>
          </svg>
          <div class="smap-nebulas" id="smap-nebulas"></div>
          <div class="smap-eggs" aria-label="星空趣味彩蛋">
            <button type="button" class="smap-egg is-ufo" data-smap-egg="ufo" style="left:585px;top:215px;" aria-label="迷你小飞碟彩蛋">🛸</button>
            <button type="button" class="smap-egg is-meteor" data-smap-egg="meteor" style="left:755px;top:455px;" aria-label="许愿流星彩蛋">🌠</button>
            <button type="button" class="smap-egg is-planet" data-smap-egg="planet" style="left:415px;top:775px;" aria-label="摇摆土星彩蛋">🪐</button>
          </div>
          <div class="smap-trail-layer" id="smap-trail-layer" aria-hidden="true"></div>
          <div class="smap-nodes" id="smap-nodes"></div>
          <div class="smap-sidekick" id="smap-sidekick" hidden aria-hidden="true">
            <img src="" alt="" width="36" height="36">
          </div>
          <div class="smap-rocket" id="smap-rocket" aria-hidden="true">${rocketSvgHtml()}</div>
          <div class="smap-bubble" id="smap-bubble" hidden role="dialog" aria-label="宝箱解锁信息"></div>
        </div>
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

  /** 一键出发：自动飞往推荐（或半解锁续玩）宝箱并弹出解锁气泡 */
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

  /** 开完新宝箱返回地图：聚焦到刚安家的萌物并绽放闪耀庆贺光环！ */
  function celebrateNewHome(slotId, zoneJustCompleted = false) {
    const tv = global.TreasureVault;
    if (!tv || !initialized) return;
    closeBubble();
    renderMap();
    const slot = tv.SLOT_BY_ID.get(slotId);
    if (!slot) return;
    placeRocket(slot.x, slot.y, 0);
    centerOnWorldPoint(slot.x, slot.y, true, 24);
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
    centerOnWorldPoint(rocketX, rocketY, true, 24);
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
