/* ==========================================================================
   app.js — 数学小飞船 主交互控制器
   ========================================================================== */

(function () {
  'use strict';

  const { MathEngine, SvgHelpers, ExamEngine, ReminderKit, ApiClient } = window;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /* ==================== 实时真机可视区引擎（消除各手机浏览器顶底栏吃掉的高度差异） ==================== */
  function syncRealViewport() {
    const vv = window.visualViewport;
    const vw = Math.round((vv && vv.width) || window.innerWidth || document.documentElement.clientWidth || 390);
    const vh = Math.round((vv && vv.height) || window.innerHeight || document.documentElement.clientHeight || 660);
    document.documentElement.style.setProperty('--real-vw', `${vw}px`);
    document.documentElement.style.setProperty('--real-vh', `${vh}px`);
    document.documentElement.dataset.orient = vw > vh ? 'landscape' : 'portrait';
    window.dispatchEvent(new CustomEvent('mathrocket:viewport', { detail: { vw, vh } }));
  }
  syncRealViewport();
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncRealViewport);
  }
  window.addEventListener('resize', syncRealViewport);
  window.addEventListener('orientationchange', () => setTimeout(syncRealViewport, 120));

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let state = MathEngine.loadState();
  let lastAdaptiveSet = null; // 缓存最近一次服务端生成的「举一反三」题组
  let selectedCreateAvatar = '🚀';

  // 当前打印配置状态
  const printConfig = {
    stage: 'carry20',
    carryFocus: 'all',
    borrowMethod: 'break10', // 'break10' | 'flat10' | 'family'
    within10Op: 'mix',
    within1001dFocus: 'under30', // 'under30' | 'all'
    hintMode: 'branch-blank',
    count: 18,
    cols: 3,
    copies: 1, // 1 | 3 | 5（一键连打一周）
    showChantBar: true,
    boostWeak: true,
    showAnswerKey: false,
    monoInk: false,
    seedCode: Math.floor(100 + Math.random() * 899),
  };

  let currentPrintSheets = [];
  let heatmapMode = 'carry'; // 'carry' | 'borrow'

  // 一年级综合试卷一键出卷配置
  const examConfig = {
    mode: 'full', // 'full' | 'num' | 'space' | 'logic' | 'apply'
    difficulty: 'standard',
    sec1: true,
    sec2: true,
    sec3: true,
    sec4: true,
    sec5: true,
    sec6: true,
    sec7: true,
    customTitle: '',
    className: '',
    showAnswerKey: true,
    showParentNote: true,
    monoInk: false,
  };
  let currentExamData = null;
  let compHubApi = null;

  function syncPrefsToCloud(partialPrefs) {
    const activeStudent = ApiClient && ApiClient.getActiveStudent();
    if (!activeStudent) return;
    ApiClient.syncStudentPrefs(activeStudent.id, partialPrefs).catch(() => {});
  }

  /* ==================== 原生 Modal Dialog 辅助 ==================== */

  const dialogEl = $('#app-dialog');
  const dialogTitleEl = $('#dialog-title');
  const dialogBodyEl = $('#dialog-body');
  const dialogActionsEl = $('#dialog-actions');
  let dialogResolve = null;

  // Modern Web Guidance: closedby="any" 在 Safari 上的 light-dismiss 降级方案
  function attachLightDismissFallback(dlg) {
    if (!dlg || ('closedBy' in HTMLDialogElement.prototype)) return;
    const outside = (e) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dlg.addEventListener('pointerdown', (e) => { pressedOutside = outside(e); });
    dlg.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e)) dlg.close('');
    });
  }

  attachLightDismissFallback(dialogEl);
  const familyDialogEl = $('#family-dialog');
  attachLightDismissFallback(familyDialogEl);
  const flashcardDialogEl = $('#flashcard-dialog');
  attachLightDismissFallback(flashcardDialogEl);
  const planetDialogEl = $('#planet-dialog');
  attachLightDismissFallback(planetDialogEl);
  const paperReviewDialogEl = $('#paper-review-dialog');
  attachLightDismissFallback(paperReviewDialogEl);
  const photoScanDialogEl = $('#photo-scan-dialog');
  attachLightDismissFallback(photoScanDialogEl);
  const compHelpDialogEl = $('#comp-help-dialog');
  attachLightDismissFallback(compHelpDialogEl);
  if (compHelpDialogEl) {
    compHelpDialogEl.addEventListener('close', () => {
      if (window.ReminderKit) ReminderKit.stopSpeaking();
    });
  }
  const arithHelpDialogEl = $('#arith-help-dialog');
  attachLightDismissFallback(arithHelpDialogEl);
  if (arithHelpDialogEl) {
    arithHelpDialogEl.addEventListener('close', () => flushArithCoachDwell());
  }

  // 手机端「秘籍 / 太空舱」分区切换（零长滚，一眼聚焦当前卡片）
  $$('#learn-mobile-tabs [data-learn-pane]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pane = btn.dataset.learnPane || 'demo';
      const wb = $('#learn-workbench');
      if (wb) wb.dataset.activePane = pane;
      $$('#learn-mobile-tabs [data-learn-pane]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
    });
  });

  function switchCabinPage(pageKey = 'hub') {
    const safe = ['hub', 'vault', 'ships', 'sky', 'stickers', 'route'].includes(pageKey) ? pageKey : 'hub';
    const cc = $('#cabin-container');
    if (cc) cc.dataset.cabinPage = safe;
    $$('#panel-cabin .cabin-page').forEach((p) => {
      p.hidden = p.id !== `cabin-page-${safe}`;
    });
    if (safe === 'vault') renderCabinVault();
  }

  $$('#panel-cabin [data-cabin-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ReminderKit.playSound('tap', state.soundEnabled);
      switchCabinPage(btn.dataset.cabinPage || 'hub');
    });
  });

  $('#cabin-ship-avatar')?.addEventListener('click', (e) => {
    const el = e.currentTarget;
    el.classList.remove('is-boing');
    void el.offsetWidth;
    el.classList.add('is-boing');
    ReminderKit.playSound('launch', state.soundEnabled);
  });

  /* ==================== 全自动环节过场 + 游戏化「🎁 打开宝箱 & 藏宝舱」引擎 ==================== */

  function playAutoWarp(emoji, title, sub, durationMs = 1350) {
    const overlay = $('#voyage-warp-overlay');
    if (!overlay) return Promise.resolve();
    const emEl = $('#voyage-warp-emoji');
    const tiEl = $('#voyage-warp-title');
    const suEl = $('#voyage-warp-sub');
    const fillEl = $('#voyage-warp-fill');
    if (emEl) emEl.textContent = emoji;
    if (tiEl) tiEl.textContent = title;
    if (suEl) suEl.textContent = sub;
    if (fillEl) {
      fillEl.style.transition = 'none';
      fillEl.style.inlineSize = '0%';
      void fillEl.offsetWidth;
      fillEl.style.transition = `inline-size ${durationMs}ms linear`;
      fillEl.style.inlineSize = '100%';
    }
    overlay.hidden = false;
    return new Promise((resolve) => {
      setTimeout(() => {
        overlay.hidden = true;
        resolve();
      }, durationMs);
    });
  }

  let activeVaultTheme = 'all';
  let activeChestCtx = null;
  let homeCompBubbleTimer = null;

  function renderHomeCompanion() {
    const tv = window.TreasureVault;
    const btn = $('#btn-home-companion');
    const img = $('#home-companion-img');
    const cabinPetBtn = $('#cabin-pet-avatar');
    const cabinPetImg = $('#cabin-pet-img');
    const comp = tv ? tv.getCompanion(state) : null;
    if (btn && img) {
      if (comp) {
        img.src = comp.img;
        img.alt = comp.name;
        btn.hidden = false;
      } else {
        btn.hidden = true;
      }
    }
    if (cabinPetBtn && cabinPetImg) {
      if (comp) {
        cabinPetImg.src = comp.img;
        cabinPetImg.alt = comp.name;
        cabinPetBtn.hidden = false;
      } else {
        cabinPetBtn.hidden = true;
      }
    }
  }

  function triggerCompanionPoke(fromHome = true) {
    const tv = window.TreasureVault;
    const comp = tv ? tv.getCompanion(state) : null;
    if (!comp) return;
    ReminderKit.playSound('match', state.soundEnabled);
    if (fromHome) {
      const btn = $('#btn-home-companion');
      const bub = $('#home-companion-bubble');
      if (btn) {
        btn.classList.remove('is-boing');
        void btn.offsetWidth;
        btn.classList.add('is-boing');
      }
      if (bub) {
        bub.textContent = comp.line;
        bub.hidden = false;
        clearTimeout(homeCompBubbleTimer);
        homeCompBubbleTimer = setTimeout(() => { bub.hidden = true; }, 2800);
      }
    } else {
      openTreasureChestModal({ item: comp, meta: comp.meta, isNew: false, isReplayFromVault: true }, { startRevealed: true });
    }
  }

  $('#btn-home-companion')?.addEventListener('click', () => triggerCompanionPoke(true));
  $('#cabin-pet-avatar')?.addEventListener('click', () => triggerCompanionPoke(false));

  function renderCabinVault() {
    const tv = window.TreasureVault;
    if (!tv) return;
    const tb = tv.ensureBoxState(state);
    const ownedList = tv.getOwnedList(state);
    const comp = tv.getCompanion(state);
    const totalCount = tv.TREASURES.length;

    const pill = $('#cabin-vault-count-pill');
    const hubBadge = $('#cabin-tile-vault-badge');
    if (pill) pill.textContent = `${ownedList.length} / ${totalCount}`;
    if (hubBadge) hubBadge.textContent = `${ownedList.length} / ${totalCount}`;

    const bar = $('#vault-theme-bar');
    if (bar) {
      bar.innerHTML = tv.THEMES.map((th) => {
        const active = activeVaultTheme === th.id;
        return `<button type="button" class="vault-theme-pill ${active ? 'is-active' : ''}" data-vtheme="${th.id}" role="tab" aria-selected="${active}">${th.icon} ${th.name}</button>`;
      }).join('');
    }

    const grid = $('#cabin-vault-grid');
    if (!grid) return;
    const items = activeVaultTheme === 'all'
      ? tv.TREASURES
      : tv.TREASURES.filter((t) => t.theme === activeVaultTheme);

    grid.innerHTML = items.map((item) => {
      const meta = tb.owned[item.id];
      const isOwned = Boolean(meta);
      const isComp = Boolean(comp && comp.id === item.id);
      const isRare = Boolean(item.rare || (meta && meta.shiny));
      if (!isOwned) {
        return `<div class="vault-card is-locked" aria-label="未解锁神秘宝物">
          <div class="vault-thumb"><img src="${item.img}" alt="" loading="lazy" width="96" height="96"></div>
          <span class="vault-lock-q" aria-hidden="true">?</span>
          <strong class="vault-name">神秘宝物</strong>
        </div>`;
      }
      return `<button type="button" class="vault-card is-owned ${isRare ? 'is-rare' : ''} ${isComp ? 'is-comp' : ''}" data-vault-id="${item.id}">
        ${isRare ? '<span class="vault-crown" aria-hidden="true">👑</span>' : ''}
        ${isComp ? '<span class="vault-comp-tag">⭐陪伴</span>' : ''}
        <div class="vault-thumb anim-${item.anim || 'bob'}"><img src="${item.img}" alt="${escHtml(item.name)}" loading="lazy" width="96" height="96"></div>
        <strong class="vault-name">${escHtml(item.name)}</strong>
      </button>`;
    }).join('');
  }

  $('#vault-theme-bar')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-vtheme]');
    if (!btn) return;
    activeVaultTheme = btn.dataset.vtheme || 'all';
    ReminderKit.playSound('tap', state.soundEnabled);
    renderCabinVault();
  });

  $('#cabin-vault-grid')?.addEventListener('click', (e) => {
    const card = e.target.closest('[data-vault-id]');
    if (!card || !window.TreasureVault) return;
    const id = card.dataset.vaultId;
    const item = window.TreasureVault.BY_ID.get(id);
    if (!item) return;
    const tb = window.TreasureVault.ensureBoxState(state);
    ReminderKit.playSound('tap', state.soundEnabled);
    openTreasureChestModal(
      { item, meta: tb.owned[id], isNew: false, isReplayFromVault: true },
      { startRevealed: true }
    );
  });

  function spawnChestConfetti() {
    const box = $('#chest-confetti');
    if (!box) return;
    const colors = ['#fde047', '#fb923c', '#38bdf8', '#f472b6', '#4ade80', '#c084fc'];
    box.innerHTML = Array.from({ length: 22 }, (_, i) => {
      const left = (i * 4.7 + (i % 3) * 2) % 96;
      const delay = ((i % 6) * 0.08).toFixed(2);
      const col = colors[i % colors.length];
      return `<span class="cc-piece" style="left:${left}%;animation-delay:${delay}s;background:${col}"></span>`;
    }).join('');
  }

  function spawnPokeHearts() {
    const box = $('#chest-poke-hearts');
    if (!box) return;
    const icons = ['⭐', '💛', '✨', '💖', '🌟'];
    box.innerHTML = Array.from({ length: 5 }, (_, i) => {
      const dx = (i - 2) * 26;
      return `<span class="cp-heart" style="--dx:${dx}px;animation-delay:${i * 0.05}s">${icons[i]}</span>`;
    }).join('');
  }

  function syncChestCompanionBtn() {
    const btn = $('#btn-chest-companion');
    if (!btn || !activeChestCtx || !window.TreasureVault) return;
    const curComp = window.TreasureVault.getCompanion(state);
    const isCur = Boolean(curComp && curComp.id === activeChestCtx.item.id);
    btn.textContent = isCur ? '✓ 正在陪你飞' : '⭐ 带它一起飞';
    btn.classList.toggle('is-active', isCur);
  }

  function showChestPhase(phase) {
    const stage = $('#chest-stage');
    const closedV = $('#chest-closed-view');
    const revealV = $('#chest-reveal-view');
    if (stage) stage.dataset.phase = phase;
    if (closedV) closedV.hidden = phase !== 'closed';
    if (revealV) revealV.hidden = phase !== 'revealed';
    if (phase === 'closed') {
      if (activeChestCtx) activeChestCtx.taps = 0;
      $$('#chest-tap-dots .ct-dot').forEach((d) => d.classList.remove('is-lit'));
      const hint = $('#chest-tap-hint');
      if (hint) hint.textContent = '👆 快点 3 下打开宝箱！';
      const boxBtn = $('#btn-chest-tap');
      if (boxBtn) boxBtn.classList.remove('is-shake-1', 'is-shake-2');
    } else if (activeChestCtx) {
      const { item, isNew, isShinyUpgrade, isTodayRepeat, isReplayFromVault } = activeChestCtx;
      const img = $('#chest-toy-img');
      const title = $('#chest-title');
      const line = $('#chest-toy-line');
      const tag = $('#chest-rarity-tag');
      const stageBtn = $('#btn-chest-poke');
      if (img) {
        img.src = item.img;
        img.alt = item.name;
      }
      if (stageBtn) {
        stageBtn.className = `chest-toy-stage anim-${item.anim || 'bob'}${item.rare ? ' is-rare' : ''}`;
      }
      if (title) title.textContent = item.name;
      if (line) line.textContent = item.line;
      if (tag) {
        if (activeChestCtx.zoneJustCompleted) tag.textContent = '🌈 整片星云 6/6 点亮！皇冠荣耀！';
        else if (item.rare && isNew) tag.textContent = '👑 传说隐藏款！';
        else if (isShinyUpgrade) tag.textContent = '✨ 闪耀进化成功！';
        else if (isNew) tag.textContent = '✨ 新宝物已收入藏宝舱！';
        else if (isTodayRepeat) tag.textContent = '🌟 幸运彩蛋 +2⭐ · 明天再来点亮新地点！';
        else if (isReplayFromVault) tag.textContent = item.rare ? '👑 我的传说藏品' : '🎁 我的可爱藏品';
        else tag.textContent = '🎁 星际宝物';
      }
      syncChestCompanionBtn();
      spawnChestConfetti();
      if (state.soundEnabled && window.ReminderKit && typeof window.ReminderKit.speak === 'function') {
        try { window.ReminderKit.speak(`${item.name}！${item.line}`); } catch { /* ignore */ }
      }
    }
  }

  function openTreasureChestModal(drawRes, opts = {}) {
    const dlg = $('#chest-dialog');
    if (!dlg || !drawRes || !drawRes.item) return;
    activeChestCtx = { ...drawRes, taps: 0 };
    const topTag = $('#chest-top-tag');
    if (topTag) {
      topTag.textContent = drawRes.item.rare ? '👑 金色传说宝箱' : '🎁 今日星际宝箱';
    }
    showChestPhase(opts.startRevealed ? 'revealed' : 'closed');
    if (!dlg.open) dlg.showModal();
  }

  $('#btn-chest-tap')?.addEventListener('click', () => {
    if (!activeChestCtx) return;
    activeChestCtx.taps = (activeChestCtx.taps || 0) + 1;
    const t = activeChestCtx.taps;
    const dots = $$('#chest-tap-dots .ct-dot');
    dots.forEach((d, idx) => d.classList.toggle('is-lit', idx < t));
    const boxBtn = $('#btn-chest-tap');
    const hint = $('#chest-tap-hint');
    if (t < 3) {
      ReminderKit.playSound(t === 1 ? 'tap' : 'match', state.soundEnabled);
      if (boxBtn) {
        boxBtn.classList.remove('is-shake-1', 'is-shake-2');
        void boxBtn.offsetWidth;
        boxBtn.classList.add(t === 1 ? 'is-shake-1' : 'is-shake-2');
      }
      if (hint) hint.textContent = t === 1 ? '👆 再点 2 下！要开啦！' : '👆 最后 1 下！快点开！';
    } else {
      ReminderKit.playSound('celebrate', state.soundEnabled);
      triggerStarBurst(true);
      showChestPhase('revealed');
    }
  });

  $('#btn-chest-poke')?.addEventListener('click', () => {
    if (!activeChestCtx) return;
    const btn = $('#btn-chest-poke');
    if (btn) {
      btn.classList.remove('is-boing');
      void btn.offsetWidth;
      btn.classList.add('is-boing');
    }
    spawnPokeHearts();
    ReminderKit.playSound('match', state.soundEnabled);
    if (state.soundEnabled && window.ReminderKit && typeof window.ReminderKit.speak === 'function') {
      try { window.ReminderKit.speak(activeChestCtx.item.line); } catch { /* ignore */ }
    }
  });

  $('#btn-chest-replay')?.addEventListener('click', () => {
    ReminderKit.playSound('tap', state.soundEnabled);
    showChestPhase('closed');
  });

  $('#btn-chest-companion')?.addEventListener('click', () => {
    if (!activeChestCtx || !window.TreasureVault) return;
    window.TreasureVault.setCompanion(state, activeChestCtx.item.id);
    MathEngine.saveState(state);
    syncPrefsToCloud({ treasureBox: state.treasureBox });
    ReminderKit.playSound('celebrate', state.soundEnabled);
    syncChestCompanionBtn();
    renderHomeCompanion();
    renderCabinVault();
  });

  $('#btn-chest-go-vault')?.addEventListener('click', () => {
    const dlg = $('#chest-dialog');
    if (dlg && dlg.open) dlg.close();
    ReminderKit.playSound('tap', state.soundEnabled);
    switchTab('cabin');
    switchCabinPage('vault');
  });

  $('#btn-chest-home')?.addEventListener('click', () => {
    const ctxSnap = activeChestCtx ? { ...activeChestCtx } : null;
    const dlg = $('#chest-dialog');
    if (dlg && dlg.open) dlg.close();
    ReminderKit.playSound('tap', state.soundEnabled);
    switchTab('home');
    if (window.StarMap) {
      if (ctxSnap && ctxSnap.isNew && ctxSnap.slotId) {
        window.StarMap.celebrateNewHome(ctxSnap.slotId, Boolean(ctxSnap.zoneJustCompleted));
      } else {
        window.StarMap.refresh();
      }
    }
  });

  if (dialogEl) {
    dialogEl.addEventListener('close', () => {
      const val = dialogEl.returnValue || '';
      dialogEl.returnValue = '';
      if (dialogResolve) {
        const fn = dialogResolve;
        dialogResolve = null;
        fn(val);
      }
    });
  }

  function openModal({ title, html, buttons }) {
    dialogTitleEl.textContent = title;
    dialogBodyEl.innerHTML = html;
    dialogActionsEl.innerHTML = '';
    const btns = buttons || [{ label: '太好啦', value: 'ok', cls: 'btn btn-primary', autofocus: true }];
    for (const b of btns) {
      const btn = document.createElement('button');
      btn.type = 'submit';
      btn.value = b.value;
      btn.className = b.cls || 'btn btn-secondary';
      btn.textContent = b.label;
      if (b.autofocus) btn.autofocus = true;
      dialogActionsEl.appendChild(btn);
    }
    return new Promise((resolve) => {
      dialogResolve = resolve;
      dialogEl.showModal();
    });
  }

  /* ==================== 顶部导航（小朋友空间 vs 家长区双视角） ==================== */

  const PARENT_TABS = new Set(['parent-home', 'parent-ai', 'print', 'exam', 'diagnosis', 'reminder']);
  let activeParentTab = 'parent-home';
  let parentCat = 'root';
  let printWizardStep = 1;
  let examWizardStep = 1;

  const PARENT_CAT_TITLES = {
    root: '家长工作台',
    paper: '出卷打印',
    ai: 'AI 定制',
    diag: '学情错题',
    tools: '计划工具',
  };

  function updateParentTopBar() {
    const titleEl = $('#parent-nav-title');
    const backBtn = $('#btn-parent-back');
    const backLbl = $('#parent-back-label');
    const exitBtn = $('#btn-exit-parent');
    if (!titleEl) return;

    const isRoot = activeParentTab === 'parent-home' && parentCat === 'root';
    let title = '家长工作台';
    let backText = '返回';
    if (activeParentTab === 'parent-home') {
      title = PARENT_CAT_TITLES[parentCat] || '家长工作台';
      backText = '分类';
    } else if (activeParentTab === 'print') {
      title = '算术口算题单';
      backText = printWizardStep > 1 ? '上一步' : '出卷打印';
    } else if (activeParentTab === 'exam') {
      title = '一年级综合试卷';
      backText = examWizardStep > 1 ? '上一步' : '出卷打印';
    } else if (activeParentTab === 'parent-ai') {
      title = 'AI 教学助手';
      backText = 'AI 定制';
    } else if (activeParentTab === 'diagnosis') {
      title = '学情与错题';
      backText = '学情错题';
    } else if (activeParentTab === 'reminder') {
      title = '提醒与闹钟';
      backText = '计划工具';
    }

    titleEl.textContent = title;
    if (backBtn) backBtn.hidden = isRoot;
    if (backLbl) backLbl.textContent = backText;
    if (exitBtn) {
      exitBtn.hidden = !isRoot;
    }
  }

  function openParentCategory(catKey = 'root') {
    const valid = ['root', 'paper', 'ai', 'diag', 'tools'];
    parentCat = valid.includes(catKey) ? catKey : 'root';
    valid.forEach((k) => {
      const el = $(`#pcat-${k}`);
      if (el) el.hidden = k !== parentCat;
    });
    updateParentTopBar();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function setPrintStep(step = 1, regenOnPreview = true) {
    const s = Math.max(1, Math.min(3, Number(step) || 1));
    printWizardStep = s;
    const wiz = $('#print-wizard');
    if (wiz) wiz.dataset.step = String(s);
    $$('#print-stepper .pwiz-step-btn').forEach((btn) => {
      const n = Number(btn.dataset.printStep);
      btn.classList.toggle('is-active', n === s);
      btn.classList.toggle('is-done', n < s);
      btn.setAttribute('aria-selected', String(n === s));
    });
    if (s === 3 && regenOnPreview) {
      regeneratePrintSheet();
    }
    updateParentTopBar();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function setExamStep(step = 1, regenOnPreview = true) {
    const s = Math.max(1, Math.min(3, Number(step) || 1));
    examWizardStep = s;
    const wiz = $('#exam-wizard');
    if (wiz) wiz.dataset.step = String(s);
    $$('#exam-stepper .pwiz-step-btn').forEach((btn) => {
      const n = Number(btn.dataset.examStep);
      btn.classList.toggle('is-active', n === s);
      btn.classList.toggle('is-done', n < s);
      btn.setAttribute('aria-selected', String(n === s));
    });
    $$('#exam-mode-cards [data-exam-mode]').forEach((btn) => {
      btn.classList.toggle('is-picked', btn.dataset.examMode === examConfig.mode);
    });
    if (s === 3 && regenOnPreview) {
      regenerateExamPaper();
    }
    updateParentTopBar();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function setDiagPane(paneKey = 'overview') {
    const valid = ['overview', 'speed', 'heatmap', 'adaptive'];
    const p = valid.includes(paneKey) ? paneKey : 'overview';
    const box = $('#diag-container');
    if (box) box.dataset.diagPane = p;
    $$('#diag-pane-tabs .pseg-btn').forEach((btn) => {
      const active = btn.dataset.diagPane === p;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function setRemPane(paneKey = 'remind') {
    const valid = ['remind', 'timer', 'wall'];
    const p = valid.includes(paneKey) ? paneKey : 'remind';
    const box = $('#rem-container');
    if (box) box.dataset.remPane = p;
    $$('#rem-pane-tabs .pseg-btn').forEach((btn) => {
      const active = btn.dataset.remPane === p;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function setPaiPane(paneKey = 'chat') {
    const p = paneKey === 'preview' ? 'preview' : 'chat';
    const ws = $('#pai-workspace');
    if (ws) ws.dataset.activePane = p;
    $$('#pai-pane-tabs .pseg-btn').forEach((btn) => {
      const active = btn.dataset.paiPane === p;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  }

  function handleParentBack() {
    if (activeParentTab === 'print') {
      if (printWizardStep > 1) {
        setPrintStep(printWizardStep - 1, false);
        return;
      }
      parentCat = 'paper';
      switchTab('parent-home');
      return;
    }
    if (activeParentTab === 'exam') {
      if (examWizardStep > 1) {
        setExamStep(examWizardStep - 1, false);
        return;
      }
      parentCat = 'paper';
      switchTab('parent-home');
      return;
    }
    if (activeParentTab === 'parent-ai') {
      parentCat = 'ai';
      switchTab('parent-home');
      return;
    }
    if (activeParentTab === 'diagnosis') {
      parentCat = 'diag';
      switchTab('parent-home');
      return;
    }
    if (activeParentTab === 'reminder') {
      parentCat = 'tools';
      switchTab('parent-home');
      return;
    }
    if (activeParentTab === 'parent-home' && parentCat !== 'root') {
      openParentCategory('root');
      return;
    }
    switchTab('home');
  }

  let currentHomePage = 'main';

  function syncQuizQuestChest(pulse = false) {
    const badge = $('#quiz-quest-chest');
    const planetBtn = $('#btn-progress-planet');
    const isQuest = Boolean(quiz.isVoyageLeg1 && !quiz.isRevenge && window.TreasureVault);
    if (planetBtn) planetBtn.hidden = isQuest;
    if (!badge) return;
    badge.hidden = !isQuest;
    if (!isQuest) return;
    const q = window.TreasureVault.getActiveQuest(state);
    const slot = q && window.TreasureVault.SLOT_BY_ID.get(q.slotId);
    const icon = (slot && slot.zoneIcon) || '🎁';
    badge.textContent = `${icon} 🔒🔒`;
    if (pulse) {
      badge.classList.remove('is-pulse');
      void badge.offsetWidth;
      badge.classList.add('is-pulse');
    }
  }

  function launchQuestForSlot(slot) {
    if (!window.TreasureVault || !slot) {
      launchDailyVoyage(false, false, 'auto');
      return;
    }
    const quest = window.TreasureVault.startOrResumeQuest(state, slot.slotId);
    MathEngine.saveState(state);
    syncPrefsToCloud({ treasureBox: state.treasureBox });
    if (window.StarMap) window.StarMap.refresh();

    if (quest.leg1Done && !quest.leg2Done) {
      launchDailyVoyage(false, false, 'leg2');
    } else {
      launchDailyVoyage(false, false, 'leg1');
    }
  }

  function syncSpace3DActive() {
    const isHome3D = document.body.classList.contains('view-home') && currentHomePage === 'main';
    document.body.classList.toggle('is-home-3d', isHome3D);
    if (isHome3D && window.StarMap) {
      if (!window.StarMap.isInitialized()) {
        window.StarMap.init({
          getState: () => state,
          onUnlockSlot: (slot) => launchQuestForSlot(slot),
          onVisitOwned: (slot) => {
            if (!window.TreasureVault) return;
            const owner = window.TreasureVault.getSlotOwner(state, slot.slotId);
            if (!owner) return;
            openTreasureChestModal(
              { item: owner, meta: owner.meta, slotId: slot.slotId, isNew: false, isReplayFromVault: true },
              { startRevealed: false }
            );
          },
          onSetCompanion: (slot) => {
            if (!window.TreasureVault) return;
            const owner = window.TreasureVault.getSlotOwner(state, slot.slotId);
            if (!owner) return;
            window.TreasureVault.setCompanion(state, owner.id);
            MathEngine.saveState(state);
            syncPrefsToCloud({ treasureBox: state.treasureBox });
            ReminderKit.playSound('celebrate', state.soundEnabled);
            renderHomeCompanion();
            renderCabinVault();
          },
          onPlaySound: (sfx) => ReminderKit.playSound(sfx, state.soundEnabled),
          onSpeak: (text) => {
            if (state.soundEnabled && window.ReminderKit && typeof window.ReminderKit.speak === 'function') {
              try { window.ReminderKit.speak(text); } catch { /* ignore */ }
            }
          },
          onSaveState: (next) => {
            MathEngine.saveState(next);
            syncPrefsToCloud({ treasureBox: next.treasureBox });
          },
        });
      } else {
        window.StarMap.refresh();
      }
    }
  }

  function switchHomePage(pageKey = 'main') {
    const pages = ['main', 'arith', 'comp'];
    const safe = pages.includes(pageKey) ? pageKey : 'main';
    currentHomePage = safe;
    pages.forEach((k) => {
      const el = $(`#home-page-${k}`);
      if (el) el.hidden = k !== safe;
    });
    renderHomeCompanion();
    syncSpace3DActive();
  }

  function renderHomeView(resetPage = true) {
    if (resetPage) switchHomePage('main');
    const voyage = MathEngine.getDailyVoyageState(state);
    const prog = MathEngine.getPlanetProgress(state.totalGoldStars || 0);
    const streak = MathEngine.getStreakDays(state);
    const activeQuest = window.TreasureVault ? window.TreasureVault.getActiveQuest(state) : null;
    const todayBoxDone = window.TreasureVault ? window.TreasureVault.isTodayBoxClaimed(state) : voyage.bothDone;

    const stage = $('#space3d-stage');
    if (stage) {
      stage.classList.toggle('is-landed', todayBoxDone);
      stage.classList.remove('is-launching');
    }

    const hudStars = $('#home-hud-stars');
    const hudStreak = $('#home-hud-streak');
    if (hudStars) hudStars.textContent = String(prog.stars);
    if (hudStreak) hudStreak.textContent = String(streak);

    const launchLbl = $('#voyage-launch-label');
    if (launchLbl) {
      if (activeQuest && activeQuest.leg1Done && !activeQuest.leg2Done) launchLbl.textContent = '继续开箱';
      else if (todayBoxDone) launchLbl.textContent = '再飞一趟';
      else launchLbl.textContent = '一键出发';
    }

    const lineEl = $('#home-progress-line');
    if (lineEl) {
      lineEl.textContent = todayBoxDone
        ? `今日宝箱已点亮 · 累计 ${prog.stars} 颗星`
        : `拖动星图选宝箱 · 10 口算 + 5 综合解锁`;
    }

    renderHomeCompanion();
    syncSpace3DActive();
  }

  let voyageLaunchLock = false;
  function launchDailyVoyage(forceBonus = false, withBlastAnim = false, targetLeg = 'auto') {
    if (voyageLaunchLock) return;
    const voyage = MathEngine.getDailyVoyageState(state);
    if (window.TreasureVault) {
      const existing = window.TreasureVault.getActiveQuest(state);
      if (!existing) {
        const rec = window.TreasureVault.getRecommendedSlot(state);
        window.TreasureVault.startOrResumeQuest(state, rec.slotId);
        MathEngine.saveState(state);
      }
    }
    const activeQuest = window.TreasureVault ? window.TreasureVault.getActiveQuest(state) : null;
    const goNow = () => {
      voyageLaunchLock = false;
      const stage = $('#space3d-stage');
      if (stage) stage.classList.remove('is-launching');
      const resumeLeg2 = Boolean(activeQuest && activeQuest.leg1Done && !activeQuest.leg2Done);
      const goLeg2 = targetLeg === 'leg2' || (targetLeg === 'auto' && !forceBonus && (resumeLeg2 || (voyage.leg1Done && !voyage.leg2Done)));
      if (goLeg2 && compHubApi) {
        switchTab('comprehensive');
        compHubApi.startDailyVoyage('standard', voyage.bonusModule);
        return;
      }
      const sel = $('#quiz-stage-select');
      if (sel) sel.value = 'daily';
      switchTab('practice');
      startQuizSession(null, { isVoyageLeg1: true });
    };

    ReminderKit.playSound('launch', state.soundEnabled);
    goNow();
  }

  function switchTab(tabName) {
    if (window.ReminderKit) ReminderKit.stopSpeaking();
    let target = tabName || 'home';
    if (target === 'parent') {
      target = 'parent-home';
      parentCat = 'root';
    }
    const isParent = PARENT_TABS.has(target);
    if (isParent) activeParentTab = target;
    const isFocusView = target === 'practice' || target === 'comprehensive';

    document.body.classList.toggle('view-home', target === 'home');
    document.body.classList.toggle('view-practice', target === 'practice');
    document.body.classList.toggle('view-comprehensive', target === 'comprehensive');
    document.body.classList.toggle('is-focus-view', isFocusView);
    document.body.classList.toggle('is-parent-mode', isParent);
    document.body.classList.toggle('print-target-exam', target === 'exam');
    document.body.classList.toggle('print-target-ai', target === 'parent-ai');
    if (target !== 'practice') {
      setKidFocusMode(false);
    } else {
      $('#smart-banner').hidden = true;
    }

    const parentNav = $('#parent-subnav');
    if (parentNav) parentNav.hidden = !isParent;

    const headerParentBtn = $('#btn-header-parent');
    if (headerParentBtn) headerParentBtn.classList.toggle('is-active', isParent);

    $$('.tab-panel').forEach((panel) => {
      const active = panel.id === `panel-${target}`;
      panel.hidden = !active;
      panel.classList.toggle('is-active', active);
    });

    if (target === 'home') {
      renderHomeView();
    } else {
      renderHomeCompanion();
    syncSpace3DActive();
      if (target === 'cabin') {
        switchCabinPage('hub');
        renderCabinView();
      } else if (target === 'parent-home') {
        renderParentHome();
        openParentCategory(parentCat);
        refreshDailyMissionsFromCloud();
      } else if (target === 'parent-ai') {
        ensureParentAiWelcome();
        updateParentTopBar();
      } else if (target === 'print') {
        updateParentTopBar();
      } else if (target === 'exam') {
        if (!currentExamData) regenerateExamPaper();
        else renderExamPaper();
        updateParentTopBar();
      } else if (target === 'diagnosis') {
        renderHeatmap();
        refreshDiagnosisView();
        updateParentTopBar();
      } else if (target === 'reminder') {
        renderReminderUI();
        renderCheckinWall();
        updateParentTopBar();
      }
    }
    if (isParent) window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function updateHeaderStats() {
    const streakVal = String(MathEngine.getStreakDays(state));
    $('#streak-days').textContent = streakVal;
    $('#sound-icon').textContent = state.soundEnabled ? '🔊' : '🔇';
    $('#sound-label').textContent = state.soundEnabled ? '音效开' : '已静音';

    const hudStreak = $('#home-hud-streak');
    const hudStars = $('#home-hud-stars');
    if (hudStreak) hudStreak.textContent = streakVal;
    if (hudStars) hudStars.textContent = String(state.totalGoldStars || 0);
    const homeSoundOn = $('#btn-home-sound .s3d-ico-sound-on');
    const homeSoundOff = $('#btn-home-sound .s3d-ico-sound-off');
    if (homeSoundOn) homeSoundOn.hidden = !state.soundEnabled;
    if (homeSoundOff) homeSoundOff.hidden = state.soundEnabled;

    const syncBtn = $('#btn-family-open');
    const avatarEl = $('#header-avatar');
    const syncLabelEl = $('#header-sync-label');
    const activeStudent = ApiClient && ApiClient.getActiveStudent();
    if (activeStudent) {
      syncBtn.classList.add('is-connected');
      avatarEl.textContent = activeStudent.avatar || '🚀';
      syncLabelEl.textContent = `${activeStudent.name} · 已同步`;
    } else {
      syncBtn.classList.remove('is-connected');
      avatarEl.textContent = '☁️';
      syncLabelEl.textContent = ApiClient && ApiClient.isBackendAvailable() ? '开启云同步' : '本地模式';
    }

    const weakList = MathEngine.getWeakAndSlowFacts(state);
    const weakDesc = $('#weak-chip-desc');
    if (weakList.length > 0) {
      const sample = weakList.slice(0, 3).map((w) => w.id).join('、');
      weakDesc.textContent = `已发现 ${weakList.length} 道需加强（如 ${sample}），支持举一反三`;
    } else {
      weakDesc.textContent = '结合慢题/错题智能生成举一反三题单';
    }
  }

  function showSmartBanner(text, actionLabel, onAction) {
    const banner = $('#smart-banner');
    const textEl = $('#smart-banner-text');
    const actBtn = $('#btn-banner-action');
    textEl.textContent = text;
    if (actionLabel && onAction) {
      actBtn.hidden = false;
      actBtn.textContent = actionLabel;
      actBtn.onclick = () => {
        banner.hidden = true;
        onAction();
      };
    } else {
      actBtn.hidden = true;
    }
    banner.hidden = false;
  }

  function checkDailyReviewBanner() {
    const weakList = MathEngine.getWeakAndSlowFacts(state);
    const today = MathEngine.getTodayStr();
    const todayLog = state.checkins[today];
    const doneToday = todayLog && (todayLog.onlineCount >= 5 || todayLog.printedCount >= 1);

    if (weakList.length > 0 && !doneToday) {
      const preview = weakList.slice(0, 4).map((f) => f.id).join('、');
      showSmartBanner(
        `📌 今日复习提醒：发现 ${weakList.length} 道偏慢/易错题（${preview}），今天花 5 分钟巩固一下吧！`,
        '生成专属特训卷',
        () => jumpToWeakPrint()
      );
    } else if (!doneToday) {
      showSmartBanner(
        '🌟 今日还没打卡哦！建议打印 1 份「凑十法填空引导卷」，或者在线闯关 10 题（约 3 分钟）！',
        '去在线闯关',
        () => {
          switchTab('practice');
          startQuizSession();
        }
      );
    }
  }

  /* ==================== 视图 1：动态打印题单（支持一周 1/3/5 份连打 + 卷号存档） ==================== */

  function syncPrintControlsFromConfig() {
    $$('.stage-chip').forEach((chip) => {
      chip.classList.toggle('is-selected', chip.dataset.stage === printConfig.stage);
    });
    $('#sub-carry-focus').hidden = printConfig.stage !== 'carry20';
    $('#sub-borrow-method').hidden = printConfig.stage !== 'borrow20';
    $('#sub-within10-op').hidden = printConfig.stage !== 'within10';
    const sub1001d = $('#sub-within100-1d-focus');
    if (sub1001d) sub1001d.hidden = printConfig.stage !== 'within100_1d';

    $$('input[name="hint-mode"]').forEach((r) => {
      r.checked = r.value === printConfig.hintMode;
    });
    $('#select-count').value = String(printConfig.count);
    $('#select-cols').value = String(printConfig.cols);
    const copiesSel = $('#select-sheet-copies');
    if (copiesSel) copiesSel.value = String(printConfig.copies);
    $('#select-carry-focus').value = printConfig.carryFocus;
    $('#select-borrow-method').value = printConfig.borrowMethod;
    $('#select-within10-op').value = printConfig.within10Op;
    const sel1001d = $('#select-within100-1d-focus');
    if (sel1001d) sel1001d.value = printConfig.within1001dFocus;
    $('#chk-chant-bar').checked = printConfig.showChantBar;
    $('#chk-boost-weak').checked = printConfig.boostWeak;
    $('#chk-answer-key').checked = printConfig.showAnswerKey;
    $('#chk-mono-ink').checked = printConfig.monoInk;
  }

  function resolvePrintTitle(overrideTitle = '') {
    const meta = MathEngine.STAGE_META[printConfig.stage] || MathEngine.STAGE_META.carry20;
    let title = overrideTitle || meta.printTitle;
    if (printConfig.stage === 'carry20' && printConfig.carryFocus !== 'all') {
      const focusLabels = {
        '9': '20以内进位加法（专攻9加几 · 凑十法）',
        '8': '20以内进位加法（专攻8加几 · 凑十法）',
        '76': '20以内进位加法（专攻7加几/6加几 · 重点攻克）',
        'doubles': '20以内进位加法（双胞胎 & 邻居数速记）',
      };
      title = focusLabels[printConfig.carryFocus] || title;
    } else if (printConfig.stage === 'borrow20' && !overrideTitle) {
      if (printConfig.borrowMethod === 'flat10') {
        title = '第4关 · 20以内退位减法专项训练（平十法 · 连减凑十）';
      } else if (printConfig.borrowMethod === 'break10') {
        title = '第4关 · 20以内退位减法专项训练（破十法）';
      } else if (printConfig.borrowMethod === 'family') {
        title = '第4关 · 加减一家亲「一图四式」专项训练（记1组会4题）';
      }
    } else if (printConfig.stage === 'within100_1d' && !overrideTitle && printConfig.within1001dFocus === 'under30') {
      title = '第9关 · 30以内进退位入门过渡（15+8、16+9、23−8）';
    }
    return title;
  }

  function formatAnswerExpr(p) {
    if (p.kind === 'make10-blank') return `${p.a} + (${p.ans}) = 10`;
    if (p.kind === 'unknown-add-right') return `${p.a} + (${p.ans}) = ${p.b}`;
    if (p.kind === 'unknown-add-left') return `(${p.ans}) + ${p.a} = ${p.b}`;
    if (p.kind === 'unknown-sub-right') return `${p.a} − (${p.ans}) = ${p.b}`;
    if (p.kind === 'unknown-sub-left') return `(${p.ans}) − ${p.a} = ${p.b}`;
    if (p.kind === 'chain') {
      const s1 = p.op1 === '-' ? '−' : '+';
      const s2 = p.op2 === '-' ? '−' : '+';
      return `${p.a} ${s1} ${p.b} ${s2} ${p.c} = ${p.ans}`;
    }
    if (p.kind === 'compare') return `${p.leftExpr} ${p.ansSymbol} ${p.rightExpr}`;
    return `${p.a} ${p.op === '-' ? '−' : '+'} ${p.b} = ${p.ans}`;
  }

  async function regeneratePrintSheet() {
    const baseSeed = Math.floor(100 + Math.random() * 880);
    printConfig.seedCode = baseSeed;
    const copies = Math.max(1, Math.min(5, Number(printConfig.copies) || 1));
    const isFamily = printConfig.stage === 'borrow20' && printConfig.borrowMethod === 'family';
    const activeStudent = ApiClient && ApiClient.getActiveStudent();
    const baseTitle = resolvePrintTitle(printConfig.stage === 'weak' ? '举一反三 · 专属薄弱特训卷' : '');
    const sheets = [];

    for (let i = 0; i < copies; i++) {
      const dayDate = new Date();
      dayDate.setDate(dayDate.getDate() + i);
      const weekdayNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
      const dateLabel = `${dayDate.getFullYear()}年${dayDate.getMonth() + 1}月${dayDate.getDate()}日${copies > 1 ? ` (${weekdayNames[dayDate.getDay()]})` : ''}`;
      const dateStr = MathEngine.getTodayStr(dayDate);
      const seedCode = String(baseSeed + i);
      const title = copies > 1 ? `${baseTitle}（第 ${i + 1} / ${copies} 天）` : baseTitle;

      if (isFamily) {
        sheets.push({
          seedCode,
          dayOffset: i,
          dateLabel,
          dateStr,
          title,
          stage: printConfig.stage,
          problems: [],
          families: MathEngine.generateFactFamilies(6),
        });
        continue;
      }

      let problems = null;
      if (printConfig.stage === 'weak' && activeStudent && ApiClient.isBackendAvailable()) {
        try {
          const res = await ApiClient.fetchAdaptiveSet(activeStudent.id, printConfig.count, true);
          if (res && Array.isArray(res.problems) && res.problems.length > 0) {
            problems = hydrateServerProblems(res.problems);
          }
        } catch {
          // fallback to local
        }
      }
      if (!problems) {
        problems = MathEngine.generateProblems(
          printConfig.stage,
          printConfig.count,
          {
            carryFocus: printConfig.carryFocus,
            within10Op: printConfig.within10Op,
            within1001dFocus: printConfig.within1001dFocus,
            boostWeak: printConfig.boostWeak,
          },
          state
        );
      }

      sheets.push({
        seedCode,
        dayOffset: i,
        dateLabel,
        dateStr,
        title,
        stage: printConfig.stage,
        problems,
        families: [],
      });
    }

    currentPrintSheets = sheets;
    renderPrintSheet();
  }

  function hydrateServerProblems(serverProblems) {
    return serverProblems.map((p, idx) => {
      const item = {
        id: p.id,
        a: p.a,
        b: p.b,
        op: p.op,
        ans: p.ans,
        kind: p.kind || 'normal',
        reasonTag: p.reason_tag || '',
        reasonLabel: p.reason_label || '',
        index: idx + 1,
      };
      item.analysis = MathEngine.analyzeProblem(item);
      return item;
    });
  }

  function renderPrintSheet() {
    const wrapper = $('#print-sheet-wrapper');
    if (!wrapper) return;

    const meta = MathEngine.STAGE_META[printConfig.stage] || MathEngine.STAGE_META.carry20;
    const childNameDisplay = state.childName ? state.childName : '____________';
    const monoCls = printConfig.monoInk ? ' sheet--mono' : '';

    let tipText = meta.tip;
    if (printConfig.stage === 'borrow20' && printConfig.borrowMethod === 'flat10') {
      tipText = '平十法（连减法）：把减数拆成两部分，先减去和被减数个位相同的数归到 10，再减剩下的！如 13−8：13−3=10，10−5=5。';
    } else if (printConfig.stage === 'borrow20' && printConfig.borrowMethod === 'family') {
      tipText = '一图四式（加减一家亲）：根据三角形里的 3 个数，写出 2 道加法 + 2 道减法，记住 1 组就能秒答 4 道题！';
    }

    const chantBarHtml = printConfig.showChantBar
      ? `
        <div class="sheet-chant-bar">
          <div class="chant-friends">
            <strong>凑十好朋友：</strong>
            <span>1↔9</span><span>2↔8</span><span>3↔7</span><span>4↔6</span><span>5↔5</span>
          </div>
          <div class="chant-rule"><strong>方法提醒：</strong>${tipText}</div>
        </div>
      `
      : '';

    const sheetsHtml = currentPrintSheets
      .map((sh) => {
        const isFamily = sh.families && sh.families.length > 0;
        const totalQ = isFamily ? sh.families.length * 4 : sh.problems.length;
        const gridCls = isFamily
          ? 'sheet-problems cols-2 mode-visual'
          : `sheet-problems cols-${printConfig.cols} ${printConfig.hintMode === 'none' ? 'mode-plain' : 'mode-visual'}`;
        const fMode = printConfig.hintMode === 'branch-full' ? 'full' : 'blank';
        const itemsHtml = isFamily
          ? sh.families.map((fam) => SvgHelpers.renderFactFamilyCardHTML(fam, fMode)).join('')
          : sh.problems
              .map((p) => SvgHelpers.renderPrintableItemHTML(p, printConfig.hintMode, { borrowMethod: printConfig.borrowMethod }))
              .join('');

        return `
          <article class="a4-sheet${monoCls}" aria-label="${sh.title}">
            <header class="sheet-header">
              <div class="sheet-title-row">
                <h2 class="sheet-title">${sh.title}</h2>
                <span class="sheet-badge">数学小飞船</span>
              </div>
              <div class="sheet-meta-row">
                <span>姓名：<strong class="meta-fill">${childNameDisplay}</strong></span>
                <span>日期：<strong class="meta-fill">${sh.dateLabel}</strong></span>
                <span>用时：<strong class="meta-fill">___ 分 ___ 秒</strong></span>
                <span>对：<strong class="meta-fill">___ / ${totalQ} 题</strong></span>
                <span>奖励：<strong class="meta-stars" aria-hidden="true">☆☆☆☆☆</strong></span>
              </div>
            </header>
            ${chantBarHtml}
            <div class="${gridCls}">${itemsHtml}</div>
            <footer class="sheet-footer">
              <span>家长签字：______________</span>
              <span>批改后可在网站「📝 错题回录」按卷号勾选错题，明天自动举一反三！</span>
              <span>卷号 #${sh.seedCode}</span>
            </footer>
          </article>
        `;
      })
      .join('');

    let answerHtml = '';
    if (printConfig.showAnswerKey && currentPrintSheets.length > 0) {
      const blocks = currentPrintSheets
        .map((sh) => {
          const isFamily = sh.families && sh.families.length > 0;
          const items = isFamily
            ? sh.families
                .map((f) => `
                  <div class="answer-item">
                    <strong>${f.index}. 三角组（${f.sum}、${f.a}、${f.b}）</strong>
                    <small>${f.a}+${f.b}=${f.sum}；${f.b}+${f.a}=${f.sum}；${f.sum}−${f.a}=${f.b}；${f.sum}−${f.b}=${f.a}</small>
                  </div>
                `)
                .join('')
            : sh.problems
                .map((p) => {
                  const tip = (printConfig.stage === 'borrow20' && printConfig.borrowMethod === 'flat10' && p.analysis.flatTip)
                    ? p.analysis.flatTip
                    : p.analysis.shortTip;
                  return `
                    <div class="answer-item">
                      <strong>${p.index}. ${formatAnswerExpr(p)}</strong>
                      <small>${tip}</small>
                    </div>
                  `;
                })
                .join('');
          const subHead = currentPrintSheets.length > 1
            ? `<h3 class="answer-group-head">卷号 #${sh.seedCode} · ${sh.dateLabel}</h3>`
            : '';
          return `${subHead}<div class="answer-grid">${items}</div>`;
        })
        .join('');

      answerHtml = `
        <article class="a4-sheet answer-sheet${monoCls}" aria-label="家长核对答案页">
          <header class="sheet-header">
            <div class="sheet-title-row">
              <h2 class="sheet-title">${resolvePrintTitle()} — 家长核对答案</h2>
              <span class="sheet-badge">仅家长查看</span>
            </div>
            <p class="answer-subtitle">含每题得数与巧算拆分提示，批改完可在网页按卷号勾选错题回录系统。</p>
          </header>
          ${blocks}
        </article>
      `;
    }

    wrapper.innerHTML = sheetsHtml + answerHtml;

    const first = currentPrintSheets[0];
    const hintLabels = { 'branch-full': '全提示', 'branch-blank': '填空引导', 'tenframe': '十格阵图示', 'none': '纯题冲刺' };
    const copiesLabel = currentPrintSheets.length > 1 ? ` · 连打 ${currentPrintSheets.length} 份不重样` : '';
    if (first && first.families.length > 0) {
      $('#preview-meta-text').textContent = `A4 实时预览 · 一图四式 · ${first.families.length} 组/页${copiesLabel}`;
    } else if (first) {
      $('#preview-meta-text').textContent = `A4 实时预览 · ${meta.shortName} · ${first.problems.length} 题/页 · ${hintLabels[printConfig.hintMode]}${copiesLabel}`;
    }
  }

  function jumpToWeakPrint() {
    printConfig.stage = 'weak';
    printConfig.hintMode = 'branch-blank';
    printConfig.count = 18;
    printConfig.cols = 3;
    printConfig.copies = 1;
    syncPrintControlsFromConfig();
    regeneratePrintSheet();
    switchTab('print');
    setPrintStep(3, false);
  }

  function handlePrintAction() {
    // 1. 存档本次打印的全部卷号与题目，便于批改后「错题一键回录」
    const saveable = currentPrintSheets.filter((s) => s.problems && s.problems.length > 0);
    if (saveable.length > 0) {
      MathEngine.savePrintedSheetsToState(state, saveable);
      const activeStudent = ApiClient && ApiClient.getActiveStudent();
      if (quiz.isVoyageLeg1 && !quiz.isRevenge) {
        if (!Array.isArray(quiz.missionAttempts)) quiz.missionAttempts = [];
        const rawNetMs = coachDwellMs > 0 && elapsedMs > coachDwellMs ? (elapsedMs - coachDwellMs) : elapsedMs;
        quiz.missionAttempts.push({
          factId: p.id,
          label: formatProblemShortLabel(p),
          ok: isFirstTry,
          netMs: Math.min(30000, Math.max(400, rawNetMs)),
          totalMs: Math.min(60000, Math.max(400, elapsedMs)),
          wrongInputs: (quiz.currentWrongInputs || []).slice(0, 4),
          hintLevel: quiz.hintLevel || 0,
          revealed: Boolean(revealed),
        });
      }
      if (activeStudent) {
        ApiClient.savePaperSheets(
          activeStudent.id,
          saveable.map((s) => ({
            seed_code: s.seedCode,
            title: s.title,
            stage: s.stage,
            date_str: s.dateStr,
            problems: s.problems.map((p) => ({
              id: p.id,
              a: p.a,
              b: p.b,
              c: p.c,
              op: p.op,
              op1: p.op1,
              op2: p.op2,
              ans: p.ans,
              ansSymbol: p.ansSymbol,
              leftExpr: p.leftExpr,
              rightExpr: p.rightExpr,
              kind: p.kind || 'normal',
              index: p.index,
            })),
          }))
        ).catch(() => {});
      }
    }

    MathEngine.recordPrintOrPaperCheckin(state);
    const activeStudent = ApiClient && ApiClient.getActiveStudent();
    if (activeStudent) {
      ApiClient.logPaperCheckin(activeStudent.id, null, MathEngine.getTodayStr()).catch(() => {});
    }
    updateHeaderStats();
    document.body.classList.remove('print-target-exam');
    document.body.classList.remove('print-target-ai');
    window.print();
  }

  /* ==================== 视图 1B：一年级数学综合试卷一键出卷 ==================== */

  function regenerateExamPaper() {
    if (!ExamEngine) return;
    const secCard = $('#exam-sec-card');
    if (secCard) secCard.hidden = examConfig.mode !== 'full';

    if (examConfig.mode !== 'full') {
      currentExamData = ExamEngine.generateModuleSheet(examConfig.mode, examConfig);
      renderExamPaper();
      return;
    }
    // 确保至少勾选了 1 个板块，防止全取消导致空白卷
    const anyOn = examConfig.sec1 || examConfig.sec2 || examConfig.sec3 || examConfig.sec4 || examConfig.sec5 || examConfig.sec6 || examConfig.sec7;
    if (!anyOn) {
      examConfig.sec1 = true;
      const c1 = $('#chk-exam-sec1');
      if (c1) c1.checked = true;
    }
    currentExamData = ExamEngine.generateExamPaper(examConfig);
    renderExamPaper();
  }

  function renderExamPaper() {
    if (!ExamEngine || !currentExamData) return;
    const wrapper = $('#exam-sheet-wrapper');
    if (!wrapper) return;
    const secCard = $('#exam-sec-card');
    if (secCard) secCard.hidden = examConfig.mode !== 'full';

    const opts = {
      childName: state.childName || '',
      className: examConfig.className || '',
      showAnswerKey: examConfig.showAnswerKey,
      monoInk: examConfig.monoInk,
      showParentNote: examConfig.showParentNote,
    };

    if (currentExamData.isModuleSheet) {
      currentExamData.title = (examConfig.customTitle || '').trim()
        || `一年级数学 · ${currentExamData.moduleMeta.name}专项提优卷（${currentExamData.difficultyMeta.label}）`;
      wrapper.innerHTML = ExamEngine.renderModuleSheetHTML(currentExamData, opts);
      const metaEl = $('#exam-preview-meta');
      if (metaEl) {
        const ansTxt = examConfig.showAnswerKey ? ' · 含答案解析页' : '';
        metaEl.textContent = `A4 专项卷预览 · ${currentExamData.moduleMeta.icon} ${currentExamData.moduleMeta.name} · ${currentExamData.difficultyMeta.label}${ansTxt} · #${currentExamData.seedCode}`;
      }
    } else {
      currentExamData.title = (examConfig.customTitle || '').trim() || currentExamData.difficultyMeta.defaultTitle;
      currentExamData.sections = {
        sec1: examConfig.sec1,
        sec2: examConfig.sec2,
        sec3: examConfig.sec3,
        sec4: examConfig.sec4,
        sec5: examConfig.sec5,
        sec6: examConfig.sec6,
        sec7: examConfig.sec7,
      };
      wrapper.innerHTML = ExamEngine.renderExamSheetsHTML(currentExamData, opts);

      const enabledCount = [examConfig.sec1, examConfig.sec2, examConfig.sec3, examConfig.sec4, examConfig.sec5, examConfig.sec6, examConfig.sec7].filter(Boolean).length;
      const qCounts = [
        examConfig.sec1 ? 5 : 0,
        examConfig.sec2 ? 6 : 0,
        examConfig.sec3 ? 1 : 0,
        examConfig.sec4 ? 3 : 0,
        examConfig.sec5 ? 1 : 0,
        examConfig.sec6 ? 4 : 0,
        examConfig.sec7 ? 1 : 0,
      ].reduce((a, b) => a + b, 0);
      const metaEl = $('#exam-preview-meta');
      if (metaEl) {
        const ansTxt = examConfig.showAnswerKey ? ' · 含家长答案页' : '';
        metaEl.textContent = `A4 综合试卷预览 · ${currentExamData.difficultyMeta.label} · ${enabledCount} 大板块 ${qCounts} 题${ansTxt} · #${currentExamData.seedCode}`;
      }
    }

    const toggleLbl = $('#exam-toggle-ans-label');
    if (toggleLbl) {
      toggleLbl.textContent = examConfig.showAnswerKey ? '隐藏答案页' : '显示答案页';
    }
  }

  function jumpToModulePrint(modId, difficulty = '') {
    examConfig.mode = modId || 'full';
    const sel = $('#exam-select-mode');
    if (sel) sel.value = examConfig.mode;
    if (difficulty && ExamEngine.DIFFICULTY_META[difficulty]) {
      examConfig.difficulty = difficulty;
      $$('input[name="exam-difficulty"]').forEach((r) => {
        r.checked = r.value === difficulty;
      });
    }
    regenerateExamPaper();
    switchTab('exam');
    setExamStep(3, false);
  }

  /* ==================== 可爱动画等待遮罩控制器（Gemini 4 思考时展示） ==================== */

  const aiWaitState = { timerId: null, onCancel: null };

  const AI_WAIT_PRESETS = {
    story: {
      title: '🦄 魔法小老师正在编故事…',
      phrases: [
        '🚀 小飞船正在把乐高和恐龙搬进故事里…',
        '✨ 魔法老师正在把难题变成超简单的 3 句话…',
        '👂 马上就好啦，竖起小耳朵准备听哦！',
      ],
    },
    socratic: {
      title: '🪜 魔法小老师正在想一个小提示…',
      phrases: [
        '🌟 正在找一个最容易的小台阶带你爬上去…',
        '💡 快想好啦，这次一定让你自己做出来！',
        '🚀 小飞船准备起飞，答案马上揭晓方向！',
      ],
    },
    voice: {
      title: '👂 魔法小老师正在认真听你的问题…',
      phrases: [
        '🎙️ 听见你的小声音啦，老师正在动脑筋…',
        '✨ 正在把思路整理成最听得懂的大白话…',
        '🔊 马上开口温柔回答你哦！',
      ],
    },
    scan: {
      title: '📸 Gemini 4 正在逐题精看试卷…',
      phrases: [
        '🔍 正在仔细辨认铅笔手写答案与红笔批改…',
        '🧩 正在归类扣分考点到四大综合模块…',
        '📝 马上为你生成专属同款举一反三方案！',
      ],
    },
    weekly: {
      title: '✨ Gemini 4 正在定制本周辅导计划…',
      phrases: [
        '📊 正在综合分析口算热力图与四大综合模块…',
        '🎯 正在提炼 3 条最实用的 5 分钟家庭实操建议…',
        '🌟 马上生成，请稍候片刻！',
      ],
    },
  };

  function showAiWaitOverlay(mode = 'story', onCancel = null) {
    const overlay = $('#ai-wait-overlay');
    const titleEl = $('#ai-wait-title');
    const subEl = $('#ai-wait-sub');
    if (!overlay) return;
    clearInterval(aiWaitState.timerId);
    aiWaitState.onCancel = typeof onCancel === 'function' ? onCancel : null;
    const preset = AI_WAIT_PRESETS[mode] || AI_WAIT_PRESETS.story;
    if (titleEl) titleEl.textContent = preset.title;
    let idx = 0;
    if (subEl) subEl.textContent = preset.phrases[0];
    aiWaitState.timerId = setInterval(() => {
      idx = (idx + 1) % preset.phrases.length;
      if (subEl) subEl.textContent = preset.phrases[idx];
    }, 2100);
    // 使用原生 <dialog>.showModal()，确保飞船动画永远浮在帮助弹窗、拍错题弹窗最顶层！
    if (typeof overlay.showModal === 'function') {
      if (!overlay.open) overlay.showModal();
    } else {
      overlay.hidden = false;
    }
  }

  function hideAiWaitOverlay() {
    clearInterval(aiWaitState.timerId);
    aiWaitState.timerId = null;
    aiWaitState.onCancel = null;
    const overlay = $('#ai-wait-overlay');
    if (!overlay) return;
    if (typeof overlay.close === 'function' && overlay.open) {
      overlay.close();
    } else {
      overlay.hidden = true;
    }
  }

  window.AiWaitOverlay = { show: showAiWaitOverlay, hide: hideAiWaitOverlay };

  /* ==================== Gemini AI 拍试卷识错题 & 本周辅导建议 ==================== */

  function refreshAiFeatureButtons() {
    const enabled = Boolean(ApiClient && ApiClient.isAiAvailable());
    const weeklyBtn = $('#btn-ai-weekly-advice');
    if (weeklyBtn) weeklyBtn.hidden = !enabled;
    if (compHubApi && compHubApi.refreshAiStatus) {
      compHubApi.refreshAiStatus();
    }
  }

  function compressImageFileToJpegB64(file, maxDim = 1440, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx2d = canvas.getContext('2d');
        ctx2d.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err);
      };
      img.src = url;
    });
  }

  function openPhotoScanDialog() {
    if (!photoScanDialogEl) return;
    if (!(ApiClient && ApiClient.isAiAvailable())) {
      openModal({
        title: '📸 需要连接 AI 后端服务',
        html: '<p>「AI 拍试卷识错题」需要通过服务器连接 Google Gemini 多模态引擎。<br>本地体验请运行 <code>uvicorn server.main:app --port 8090</code> 打开，或使用已部署的线上站点。</p>',
      });
      return;
    }
    photoScanDialogEl.showModal();
  }

  async function handlePhotoScanFile(file) {
    if (!file || !(ApiClient && ApiClient.isAiAvailable())) return;
    const prevRow = $('#photo-scan-preview-row');
    const thumb = $('#photo-scan-thumb');
    const statusEl = $('#photo-scan-status');
    const resEl = $('#photo-scan-result');

    prevRow.hidden = false;
    resEl.hidden = true;
    statusEl.textContent = '📷 正在压缩并上传给 Gemini 4 视觉老师精看试卷…';
    let cancelled = false;
    showAiWaitOverlay('scan', () => {
      cancelled = true;
      statusEl.textContent = '已取消本次识别，随时可以重新选照片。';
    });

    try {
      const dataUrl = await compressImageFileToJpegB64(file);
      thumb.src = dataUrl;
      const data = await ApiClient.scanExamPhoto({
        image_b64: dataUrl,
        mime_type: 'image/jpeg',
        mode: 'mistakes',
      });
      if (cancelled) return;

      const recMeta = ExamEngine.MODULES_META[data.recommended_module] || ExamEngine.MODULES_META.space;
      const diffMeta = ExamEngine.DIFFICULTY_META[data.recommended_difficulty] || ExamEngine.DIFFICULTY_META.standard;
      statusEl.textContent = `✅ 识别完成！发现 ${(data.items || []).length} 个重点加强考点`;

      const itemsHtml = (data.items || [])
        .map((it) => {
          const m = ExamEngine.MODULES_META[it.module] || ExamEngine.MODULES_META.space;
          const safeMod = escHtml(it.module || 'space');
          const safeKind = escHtml(it.kind_key || '');
          const safeDiff = escHtml(data.recommended_difficulty || 'standard');
          return `
            <div class="ps-item-card">
              <div class="ps-item-head">
                <strong>${escHtml(it.q)} · ${escHtml(it.topic)}</strong>
                <span class="tag tag-blue">${m.icon} ${escHtml(m.name)}</span>
              </div>
              <p class="ps-why"><strong>易错点：</strong>${escHtml(it.why_wrong)}</p>
              <p class="ps-tip"><strong>家长辅导：</strong>${escHtml(it.parent_tip)}</p>
              <div class="ps-item-actions">
                <button type="button" class="btn btn-sm btn-primary" data-ps-practice-mod="${safeMod}" data-ps-practice-kind="${safeKind}">🧩 平板连练 3 道同款</button>
                <button type="button" class="btn btn-sm btn-secondary" data-ps-print-mod="${safeMod}" data-ps-print-diff="${safeDiff}">🖨️ 打印「${escHtml(m.name)}」专项卷</button>
              </div>
            </div>
          `;
        })
        .join('');

      const safeRecMod = escHtml(data.recommended_module || 'space');
      const safeRecDiff = escHtml(data.recommended_difficulty || 'standard');
      resEl.innerHTML = `
        <div class="ps-summary-box">
          <strong>🧠 Gemini 阅卷总结：</strong>
          <p>${escHtml(data.summary)}</p>
          <div class="ps-summary-actions">
            <button type="button" class="btn btn-sm btn-accent" data-ps-print-mod="${safeRecMod}" data-ps-print-diff="${safeRecDiff}">🖨️ 一键打印推荐专项卷（${recMeta.icon} ${escHtml(recMeta.name)} · ${escHtml(diffMeta.label)}）</button>
            <button type="button" class="btn btn-sm btn-secondary" data-ps-print-mod="full" data-ps-print-diff="${safeRecDiff}">📝 生成整套「${escHtml(diffMeta.label)}」综合卷</button>
          </div>
        </div>
        <div class="ps-items-list">${itemsHtml || '<p class="empty-hint">未检测到明显扣分题，可直接用上方按钮出整套综合拔高卷！</p>'}</div>
      `;
      resEl.hidden = false;
      ReminderKit.playSound('celebrate', state.soundEnabled);
    } catch (err) {
      if (!cancelled) {
        statusEl.textContent = `❌ 识别失败：${err.message || '请换一张清晰明亮的照片重试'}`;
      }
    } finally {
      hideAiWaitOverlay();
    }
  }

  async function requestAiWeeklyAdvice() {
    if (!(ApiClient && ApiClient.isAiAvailable())) return;
    const btn = $('#btn-ai-weekly-advice');
    const box = $('#diag-ai-weekly-box');
    if (!box) return;

    if (btn) btn.disabled = true;
    box.hidden = false;
    box.innerHTML = '<p>✨ Gemini 4 正在结合算术热力图与四大综合模块生成本周辅导建议…</p>';
    let cancelled = false;
    showAiWaitOverlay('weekly', () => {
      cancelled = true;
    });

    try {
      const weakFacts = MathEngine.getWeakAndSlowFacts(state).slice(0, 8).map((w) => w.id);
      let totalAtt = 0;
      let totalCorr = 0;
      for (const s of Object.values(state.stats || {})) {
        totalAtt += s.attempts || 0;
        totalCorr += s.correct || 0;
      }
      const diagSnap = lastDiagnosisReport || buildLocalDiagnosisFallback();
      const tsa = diagSnap.type_speed_analysis || {};
      const qd = tsa.quadrants || {};
      const res = await ApiClient.fetchAiWeeklyAdvice({
        child_name: state.childName || '小朋友',
        total_attempts: totalAtt,
        accuracy_pct: totalAtt > 0 ? Math.round((totalCorr / totalAtt) * 100) : null,
        weak_facts: weakFacts,
        comp_stats: diagSnap.comp_overview || state.compStats || {},
        streak_days: MathEngine.getStreakDays(state),
        slowest_types: (tsa.slowest_top5 || []).slice(0, 5).map((x) => ({
          name: x.short, domain: x.domain, median_sec: x.median_sec, accuracy_pct: x.accuracy_pct, revealed: x.revealed_count,
        })),
        fastest_types: (tsa.fastest_top5 || []).slice(0, 3).map((x) => ({
          name: x.short, domain: x.domain, median_sec: x.median_sec, accuracy_pct: x.accuracy_pct,
        })),
        quadrant_summary: {
          slow_wrong: (qd.slow_wrong || []).slice(0, 4).map((x) => x.short),
          fast_wrong: (qd.fast_wrong || []).slice(0, 4).map((x) => x.short),
          slow_accurate: (qd.slow_accurate || []).slice(0, 4).map((x) => x.short),
        },
        behavior_insights: diagSnap.behavior_insights || {},
      });
      if (cancelled) return;
      const focusMeta = ExamEngine.MODULES_META[res.focus_module] || ExamEngine.MODULES_META.space;
      box.innerHTML = `
        <div class="ai-wk-head">
          <strong>🦄 ${escHtml(res.headline)}</strong>
          <button type="button" class="btn btn-sm btn-primary" data-wk-print="${escHtml(res.focus_module || 'space')}">🖨️ 打印「${escHtml(focusMeta.name)}」卷</button>
        </div>
        <ol class="ai-wk-list">${(res.tips || []).map((t) => `<li>${escHtml(t)}</li>`).join('')}</ol>
      `;
    } catch (err) {
      if (!cancelled) {
        box.innerHTML = `<p>暂时无法生成 AI 建议：${escHtml(err.message || '请稍后再试')}</p>`;
      }
    } finally {
      hideAiWaitOverlay();
      if (btn) btn.disabled = false;
    }
  }

  /* ==================== 家长端「⚡ 快捷首页」与独立「🤖 AI 助手」 ==================== */

  const parentAi = {
    history: [], // [{ role: 'user'|'ai', text }]
    busy: false,
    latestPayload: null,
    latestArithProblems: [],
    showAnswer: true,
    welcomed: false,
  };

  const AI_TPL_LABELS = {
    story_apply: '🦕 生成趣味故事应用题（6道 + 12道口算热身）',
    weak_boost: '🎯 按当前薄弱点生成定制补差卷',
    exam_traps: '🔥 生成考前 10 分钟易错排雷卷',
    one_to_many: '🔁 生成「一题多变」举一反三专项卷',
    oral_chat: '🚗 生成 3 分钟亲子口头思维题（免打印）',
  };

  let selectedParentMissionId = '';

  function formatMissionDuration(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return `${s}秒`;
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return rem > 0 ? `${m}分${rem}秒` : `${m}分钟`;
  }

  function formatMissionClock(tsMs) {
    if (!tsMs) return '';
    const d = new Date(Number(tsMs));
    if (Number.isNaN(d.getTime())) return '';
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function formatProblemShortLabel(p) {
    if (!p) return '';
    if (p.kind === 'compare' && p.displayLeft) {
      return String(p.displayLeft).replace(/\s+/g, ' ').trim();
    }
    if (p.kind === 'chain' && p.promptText) {
      return String(p.promptText).replace(/\s*=\s*\??\s*$/, '').trim();
    }
    if (p.kind && String(p.kind).startsWith('unknown-') && p.promptText) {
      return String(p.promptText).trim();
    }
    if (p.kind === 'make10-blank') {
      return `${p.a} + ( ) = 10`;
    }
    const opSym = p.op === '-' ? '−' : (p.op || '+');
    return `${p.a}${opSym}${p.b}`;
  }

  function buildLeg1MissionSummary(attempts = [], roundSec = 0, stars = 0) {
    const list = Array.isArray(attempts) ? attempts : [];
    let netSum = 0;
    let durSum = 0;
    let correct = 0;
    let hints = 0;
    let reveals = 0;
    let completedCount = 0;
    const items = list.map((x) => {
      const net = Math.min(30000, Math.max(400, Number(x.netMs) || 400));
      const tot = Math.min(60000, Math.max(400, Number(x.totalMs) || net));
      if (x.ok) correct += 1;
      if ((Number(x.hintLevel) || 0) > 0) hints += 1;
      if (x.revealed) reveals += 1;
      else completedCount += 1;
      netSum += net;
      durSum += tot;
      return {
        label: String(x.label || x.factId || ''),
        ok: Boolean(x.ok),
        sec: Number((net / 1000).toFixed(1)),
        hint: Number(x.hintLevel) || 0,
        revealed: Boolean(x.revealed),
        wrongInputs: Array.isArray(x.wrongInputs) ? x.wrongInputs.slice(0, 4) : [],
      };
    });
    const cnt = items.length;
    const wrong = Math.max(0, cnt - correct);
    const calcDur = Math.max(1, Math.round(durSum / 1000));
    const safeDur = roundSec > 0 ? Math.min(roundSec, Math.max(calcDur, roundSec > 1800 ? calcDur : roundSec)) : calcDur;
    return {
      done: true,
      completedCount,
      count: cnt,
      correct,
      wrong,
      errorRatePct: cnt > 0 ? Math.round((wrong / cnt) * 100) : 0,
      hintCount: hints,
      revealCount: reveals,
      avgSec: cnt > 0 ? Number((netSum / cnt / 1000).toFixed(1)) : 0,
      durationSec: safeDur,
      stars: Number(stars) || 0,
      items: items.slice(0, 24),
    };
  }

  function buildLeg2MissionSummary(attempts = [], durationSec = 0, stars = 0) {
    const list = Array.isArray(attempts) ? attempts : [];
    let netSum = 0;
    let durSum = 0;
    let correct = 0;
    let hints = 0;
    let reveals = 0;
    let completedCount = 0;
    const items = list.map((x) => {
      const net = Math.min(90000, Math.max(500, Number(x.netMs) || 500));
      const tot = Math.min(120000, Math.max(500, Number(x.totalMs) || net));
      if (x.ok) correct += 1;
      if ((Number(x.helpTier) || 0) > 0) hints += 1;
      if (x.revealed) reveals += 1;
      else completedCount += 1;
      netSum += net;
      durSum += tot;
      const meta = LOCAL_COMP_KIND_NAMES[x.kindKey];
      return {
        label: (meta && meta[1]) || String(x.kindKey || '综合题'),
        kindKey: String(x.kindKey || ''),
        module: String(x.module || (meta && meta[0]) || 'space'),
        ok: Boolean(x.ok),
        sec: Number((net / 1000).toFixed(1)),
        hint: Number(x.helpTier) || 0,
        revealed: Boolean(x.revealed),
        wrongCount: Number(x.wrongCount) || 0,
      };
    });
    const cnt = items.length;
    const wrong = Math.max(0, cnt - correct);
    const calcDur = Math.max(1, Math.round(durSum / 1000));
    const safeDur = durationSec > 0 ? Math.min(durationSec, Math.max(calcDur, durationSec > 2400 ? calcDur : durationSec)) : calcDur;
    return {
      done: true,
      completedCount,
      count: cnt,
      correct,
      wrong,
      errorRatePct: cnt > 0 ? Math.round((wrong / cnt) * 100) : 0,
      hintCount: hints,
      revealCount: reveals,
      avgSec: cnt > 0 ? Number((netSum / cnt / 1000).toFixed(1)) : 0,
      durationSec: safeDur,
      stars: Number(stars) || 0,
      items: items.slice(0, 16),
    };
  }

  function syncDailyMissionToCloud(record) {
    const activeStudent = ApiClient && ApiClient.getActiveStudent && ApiClient.getActiveStudent();
    if (!activeStudent || !record || !record.id || typeof ApiClient.saveDailyMission !== 'function') return;
    ApiClient.saveDailyMission(activeStudent.id, record).catch(() => {});
  }

  async function refreshDailyMissionsFromCloud() {
    const activeStudent = ApiClient && ApiClient.getActiveStudent && ApiClient.getActiveStudent();
    if (!activeStudent || !ApiClient.isBackendAvailable() || typeof ApiClient.fetchDailyMissions !== 'function') return;
    try {
      const res = await ApiClient.fetchDailyMissions(activeStudent.id);
      if (res && Array.isArray(res.missions)) {
        MathEngine.mergeDailyMissions(state, res.missions);
        MathEngine.saveState(state);
        if (activeParentTab === 'parent-home') {
          renderParentMissionCard();
        }
      }
    } catch {
      // keep local history if offline
    }
  }

  function buildMissionOptionLabel(rec, todayStr, indexInDay, dayTotal) {
    const isToday = rec.dateStr === todayStr;
    const datePart = isToday ? '今天' : String(rec.dateStr || '').slice(5);
    const clock = rec.isLegacy ? '' : formatMissionClock(rec.completedAt);
    const seqPart = dayTotal > 1 ? ` 第${dayTotal - indexInDay}次` : '';
    const statusTxt = rec.status === 'leg1_only' ? '仅第1站' : `错率${rec.errorRatePct}%`;
    return `${datePart}${clock ? ' ' + clock : ''}${seqPart} · ${statusTxt}`;
  }

  function renderMissionItemChip(item, slowThresholdSec) {
    const isSlow = item.ok && Number(item.sec) > slowThresholdSec;
    const cls = !item.ok ? 'is-err' : (isSlow ? 'is-slow' : 'is-ok');
    let mark = '✓';
    if (item.revealed) mark = '👀';
    else if (!item.ok) mark = '✗';
    else if (item.hint > 0) mark = '💡';
    else if (isSlow) mark = '🐢';

    const wrongExtra = !item.ok && Array.isArray(item.wrongInputs) && item.wrongInputs.length > 0
      ? ` (错填${escHtml(item.wrongInputs.join('/'))})`
      : (item.revealed ? ' (看答案)' : '');
    return `<span class="pmis-item-chip ${cls}">${mark} ${escHtml(item.label)}${wrongExtra} <span class="pmis-item-sec">${Number(item.sec || 0).toFixed(1)}s</span></span>`;
  }

  function renderParentMissionCard() {
    const card = $('#phome-mission-card');
    if (!card) return;
    const todayStr = MathEngine.getTodayStr();
    const history = MathEngine.getDailyMissionHistory(
      state,
      (k) => (LOCAL_COMP_KIND_NAMES[k] && LOCAL_COMP_KIND_NAMES[k][1]) || k
    );
    const todayMissions = history.filter((m) => m.dateStr === todayStr);
    const hasToday = todayMissions.length > 0;

    // 统计每天有多少次记录，方便同日多次做今日任务时标出「第1次 / 第2次」
    const dayCounts = {};
    history.forEach((m) => {
      dayCounts[m.dateStr] = (dayCounts[m.dateStr] || 0) + 1;
    });
    const daySeen = {};

    const sel = $('#select-mission-history');
    if (sel) {
      const opts = [];
      if (!hasToday) {
        opts.push(`<option value="__today_empty__">今天 · 暂未完成</option>`);
      }
      history.forEach((rec) => {
        const idxInDay = daySeen[rec.dateStr] || 0;
        daySeen[rec.dateStr] = idxInDay + 1;
        const lbl = buildMissionOptionLabel(rec, todayStr, idxInDay, dayCounts[rec.dateStr] || 1);
        opts.push(`<option value="${escHtml(rec.id)}">${escHtml(lbl)}</option>`);
      });
      sel.innerHTML = opts.join('');

      // 默认选中逻辑：若用户尚未手动选过，或上次选的已不存在，则今天有记录优先看今天最新一次，否则展示「今天·暂未完成」
      const validIds = new Set(history.map((m) => m.id));
      if (!hasToday) validIds.add('__today_empty__');
      if (!selectedParentMissionId || !validIds.has(selectedParentMissionId)) {
        selectedParentMissionId = hasToday ? todayMissions[0].id : '__today_empty__';
      }
      sel.value = selectedParentMissionId;
      sel.disabled = opts.length <= 1;
    }

    const badgeEl = $('#pmis-status-badge');
    const emptyEl = $('#pmis-empty');
    const bodyEl = $('#pmis-body');
    const footerMeta = $('#pmis-footer-meta');
    const viewLatestBtn = $('#btn-pmis-view-latest');

    const activeRec = selectedParentMissionId === '__today_empty__'
      ? null
      : (history.find((m) => m.id === selectedParentMissionId) || null);

    if (!activeRec) {
      if (badgeEl) {
        badgeEl.className = 'pmis-status-badge';
        badgeEl.textContent = '今日未完成';
      }
      if (emptyEl) emptyEl.hidden = false;
      if (bodyEl) bodyEl.hidden = true;
      if (viewLatestBtn) {
        if (history.length > 0) {
          viewLatestBtn.hidden = false;
          const latestDate = String(history[0].dateStr || '').slice(5);
          viewLatestBtn.textContent = `查看上次记录（${latestDate}）›`;
        } else {
          viewLatestBtn.hidden = true;
        }
      }
      if (footerMeta) {
        footerMeta.textContent = history.length > 0
          ? `共有 ${history.length} 条历史记录，可在右上角切换查看`
          : '完成今日任务后将自动生成分析与历史记录';
      }
      return;
    }

    const isToday = activeRec.dateStr === todayStr;
    const isCompleted = activeRec.status === 'completed';
    if (badgeEl) {
      if (isToday && isCompleted) {
        badgeEl.className = 'pmis-status-badge is-done';
        badgeEl.textContent = '✅ 今日已完成';
      } else if (isToday && !isCompleted) {
        badgeEl.className = 'pmis-status-badge is-partial';
        badgeEl.textContent = '⏳ 进行中 · 已完第1站';
      } else if (isCompleted) {
        badgeEl.className = 'pmis-status-badge is-history';
        badgeEl.textContent = `📅 ${String(activeRec.dateStr || '').slice(5)} 已完成`;
      } else {
        badgeEl.className = 'pmis-status-badge is-partial';
        badgeEl.textContent = `📅 ${String(activeRec.dateStr || '').slice(5)} 仅第1站`;
      }
    }

    if (emptyEl) emptyEl.hidden = true;
    if (bodyEl) bodyEl.hidden = false;

    const l1 = activeRec.leg1;
    const l2 = activeRec.leg2;
    const doneCnt = activeRec.completedCount != null ? activeRec.completedCount : activeRec.totalCount;

    // 1. 完成情况
    $('#pmis-val-done').textContent = `${doneCnt} 题`;
    if (l1 && l2) {
      $('#pmis-sub-done').textContent = `口算 ${l1.completedCount ?? l1.count} + 综合 ${l2.completedCount ?? l2.count}`;
    } else if (l1) {
      $('#pmis-sub-done').textContent = `第1站口算 ${l1.completedCount ?? l1.count} 题 · 待第2站`;
    } else if (l2) {
      $('#pmis-sub-done').textContent = `第2站综合 ${l2.completedCount ?? l2.count} 题`;
    } else {
      $('#pmis-sub-done').textContent = '已完成';
    }

    // 2. 错误率
    const errValEl = $('#pmis-val-err');
    const errPct = Number(activeRec.errorRatePct) || 0;
    const accPct = activeRec.accuracyPct != null ? Number(activeRec.accuracyPct) : Math.max(0, 100 - errPct);
    errValEl.textContent = `${errPct}%`;
    errValEl.className = `pmis-kpi-val ${errPct === 0 ? 'is-good' : (errPct <= 20 ? 'is-mid' : 'is-warn')}`;
    $('#pmis-sub-err').textContent = `错 ${activeRec.wrongCount || 0}/${activeRec.totalCount || 0} · 正确率 ${accPct}%`;

    // 3. 做题速度
    const avgSec = Number(activeRec.avgSecPerQ) || 0;
    $('#pmis-val-speed').textContent = avgSec > 0 ? `${avgSec.toFixed(1)} 秒/题` : '--';
    if (l1 && l2) {
      $('#pmis-sub-speed').textContent = `口算 ${Number(l1.avgSec || 0).toFixed(1)}s · 综合 ${Number(l2.avgSec || 0).toFixed(1)}s`;
    } else if (l1) {
      $('#pmis-sub-speed').textContent = `口算均速 ${Number(l1.avgSec || 0).toFixed(1)} 秒/题`;
    } else if (l2) {
      $('#pmis-sub-speed').textContent = `综合均速 ${Number(l2.avgSec || 0).toFixed(1)} 秒/题`;
    } else {
      $('#pmis-sub-speed').textContent = '净作答均速';
    }

    // 4. 本次用时与独立性
    $('#pmis-val-time').textContent = formatMissionDuration(activeRec.totalDurationSec || 0);
    const helpParts = [];
    if ((activeRec.revealCount || 0) > 0) helpParts.push(`看答案 ${activeRec.revealCount} 次`);
    if ((activeRec.hintCount || 0) > 0) helpParts.push(`看提示 ${activeRec.hintCount} 次`);
    $('#pmis-sub-time').textContent = helpParts.length > 0 ? helpParts.join(' · ') : '全程独立完成 ✨';

    // 简明家长一句话总结
    const wrongLabels = [];
    const slowLabels = [];
    if (l1 && Array.isArray(l1.items)) {
      l1.items.forEach((it) => {
        if (!it.ok) wrongLabels.push(it.label);
        else if (Number(it.sec) > 5.0) slowLabels.push(`${it.label}(${Number(it.sec).toFixed(1)}s)`);
      });
    }
    if (l2 && Array.isArray(l2.items)) {
      l2.items.forEach((it) => {
        if (!it.ok) wrongLabels.push(it.label);
        else if (Number(it.sec) > 15.0) slowLabels.push(`${it.label}(${Number(it.sec).toFixed(1)}s)`);
      });
    }

    const sumLine = $('#pmis-summary-line');
    if (sumLine) {
      if (wrongLabels.length === 0 && (activeRec.revealCount || 0) === 0) {
        const speedNote = l1 ? `口算均速 ${Number(l1.avgSec || 0).toFixed(1)} 秒/题` : `平均 ${avgSec.toFixed(1)} 秒/题`;
        sumLine.textContent = slowLabels.length > 0
          ? `👏 本次全部一次答对（${speedNote}）！仅 ${slowLabels.slice(0, 2).join('、')} 思考稍慢，整体很稳。`
          : `👏 表现超棒！本次全部一次独立答对（${speedNote}），节奏清晰又准确！`;
      } else {
        const wStr = wrongLabels.length > 0 ? `需留意错题：${wrongLabels.slice(0, 4).join('、')}${wrongLabels.length > 4 ? ' 等' : ''}` : '';
        const sStr = slowLabels.length > 0 ? `偏慢：${slowLabels.slice(0, 2).join('、')}` : '';
        const joiner = wStr && sStr ? '；' : '';
        sumLine.textContent = `💡 ${wStr}${joiner}${sStr}。${!isCompleted ? '（第 2 站综合思维尚未完成）' : ''}`;
      }
    }

    // 可折叠每题详情
    const detailEl = $('#pmis-detail-content');
    const detailsBox = $('#pmis-details');
    if (detailEl && detailsBox) {
      const blocks = [];
      if (l1 && Array.isArray(l1.items) && l1.items.length > 0) {
        blocks.push(`
          <div class="pmis-leg-block">
            <h4>⚡ 第 1 站 · 口算充能（${l1.count} 次作答 · 错率 ${l1.errorRatePct}% · 均速 ${Number(l1.avgSec || 0).toFixed(1)}s）</h4>
            <div class="pmis-item-chips">${l1.items.map((it) => renderMissionItemChip(it, 5.0)).join('')}</div>
          </div>
        `);
      }
      if (l2 && Array.isArray(l2.items) && l2.items.length > 0) {
        blocks.push(`
          <div class="pmis-leg-block">
            <h4>🧩 第 2 站 · 思维探宝（${l2.count} 次作答 · 错率 ${l2.errorRatePct}% · 均速 ${Number(l2.avgSec || 0).toFixed(1)}s）</h4>
            <div class="pmis-item-chips">${l2.items.map((it) => renderMissionItemChip(it, 15.0)).join('')}</div>
          </div>
        `);
      }
      if (blocks.length > 0) {
        detailEl.innerHTML = blocks.join('');
        detailsBox.hidden = false;
      } else {
        detailsBox.hidden = true;
      }
    }

    // 页脚元信息
    if (footerMeta) {
      const metaParts = [];
      if (activeRec.stageName) metaParts.push(`主攻：${activeRec.stageName}`);
      const clk = activeRec.isLegacy ? '历史汇总' : formatMissionClock(activeRec.completedAt);
      if (clk) metaParts.push(activeRec.isLegacy ? clk : `${clk} 记录`);
      if (activeRec.treasureName) metaParts.push(`🎁 ${activeRec.treasureName}`);
      metaParts.push(`共 ${history.length} 条记录`);
      footerMeta.textContent = metaParts.join(' · ');
    }
  }

  function renderParentHome() {
    const stageMeta = (MathEngine.STAGE_META && MathEngine.STAGE_META[state.lastStage || 'carry20']) || { title: '20以内进位加' };
    const weakList = MathEngine.getWeakAndSlowFacts(state);
    const todayProg = MathEngine.getTodayGoalProgress(state);
    const sumEl = $('#phome-status-summary');
    if (sumEl) {
      const child = state.childName ? `${state.childName}` : '小朋友';
      sumEl.textContent = `${child}今日 ${todayProg.online} 题 · 连续 ${MathEngine.getStreakDays(state)} 天 · 待加强 ${weakList.length} 题`;
    }
    renderParentMissionCard();
    const dailyDesc = $('#phome-daily-arith-desc');
    if (dailyDesc) {
      const stgLabel = stageMeta.shortName || stageMeta.name || '20以内进位加';
      dailyDesc.textContent = `按「${stgLabel}」直接出卷`;
    }
    const weakDesc = $('#phome-weak-desc');
    if (weakDesc) {
      weakDesc.textContent = weakList.length > 0
        ? `已识别 ${weakList.length} 道慢/错题`
        : '精选高频易错算式';
    }
    const voyageSel = $('#select-parent-voyage-stage');
    if (voyageSel) {
      voyageSel.value = state.voyageStageOverride || 'auto';
    }
  }

  function runParentQuickAction(actionKey) {
    if (actionKey === 'secrets-card') {
      if (window.LearnHub && typeof window.LearnHub.printSecretsSheet === 'function') {
        window.LearnHub.printSecretsSheet();
      }
      return;
    }
    if (actionKey === 'daily-arith') {
      const stg = state.lastStage && MathEngine.STAGE_META[state.lastStage] ? state.lastStage : 'carry20';
      printConfig.stage = stg;
      printConfig.hintMode = 'branch-blank';
      printConfig.count = 18;
      printConfig.cols = 3;
      printConfig.copies = 1;
      printConfig.boostWeak = true;
      $$('#panel-print .stage-chip').forEach((c) => c.classList.toggle('is-selected', c.dataset.stage === stg));
      const rBlank = $('input[name="hint-mode"][value="branch-blank"]');
      if (rBlank) {
        rBlank.checked = true;
        $$('.hint-mode-list .radio-card').forEach((card) => card.classList.toggle('is-checked', card.contains(rBlank)));
      }
      if ($('#select-count')) $('#select-count').value = '18';
      if ($('#select-cols')) $('#select-cols').value = '3';
      syncPrintControlsFromConfig();
      regeneratePrintSheet();
      switchTab('print');
      setPrintStep(3, false);
    } else if (actionKey === 'standard-exam') {
      examConfig.mode = 'full';
      examConfig.difficulty = 'standard';
      examConfig.showAnswerKey = true;
      if ($('#exam-select-mode')) $('#exam-select-mode').value = 'full';
      const rStd = $('input[name="exam-difficulty"][value="standard"]');
      if (rStd) {
        rStd.checked = true;
        $$('#panel-exam .hint-mode-list .radio-card').forEach((c) => c.classList.toggle('is-checked', c.contains(rStd)));
      }
      regenerateExamPaper();
      switchTab('exam');
      setExamStep(3, false);
    } else if (actionKey === 'weak-arith') {
      printConfig.stage = 'weak';
      printConfig.hintMode = 'branch-blank';
      printConfig.count = 18;
      printConfig.cols = 3;
      $$('#panel-print .stage-chip').forEach((c) => c.classList.toggle('is-selected', c.dataset.stage === 'weak'));
      syncPrintControlsFromConfig();
      regeneratePrintSheet();
      switchTab('print');
      setPrintStep(3, false);
    } else if (actionKey === 'open-diagnosis') {
      switchTab('diagnosis');
      setDiagPane('overview');
    }
  }

  function ensureParentAiWelcome() {
    if (parentAi.welcomed) return;
    parentAi.welcomed = true;
    const box = $('#pai-messages');
    if (!box) return;
    box.innerHTML = '';
    appendParentAiBubble('ai', {
      reply: '你好！我是数学小飞船 AI 教学助手。直接点上方一键模板，或者发一句话告诉我需求（比如「明天考钟表和 20 以内退位减，出 15 分钟恐龙故事巩固卷」），我会调度精准引擎 + 现编应用题（自动验算答案），生成可打印 A4 卷或直接派发给孩子平板练！',
      followups: ['🦕 恐龙故事应用题卷', '🎯 按薄弱点出巩固卷', '🚗 车上口头思维题'],
    });
  }

  function appendParentAiBubble(role, payload) {
    const box = $('#pai-messages');
    if (!box) return;
    const msgEl = document.createElement('div');
    msgEl.className = `pai-msg pai-msg--${role}`;

    if (role === 'user') {
      msgEl.innerHTML = `<div class="pai-bubble">${escHtml(payload.text || '')}</div>`;
    } else {
      const hasSheet = payload.action_type === 'ai_sheet' && Array.isArray(payload.ai_problems) && payload.ai_problems.length > 0;
      const hasOral = payload.action_type === 'oral_cards' && Array.isArray(payload.ai_problems) && payload.ai_problems.length > 0;
      const hasDispatchable = Array.isArray(payload.ai_problems) && payload.ai_problems.some((p) => Array.isArray(p.options) && p.options.length >= 2);

      let actionCardHtml = '';
      if (hasSheet) {
        const arithCnt = (payload.arith_config && payload.arith_config.count) || 12;
        actionCardHtml = `
          <div class="pai-action-card">
            <div class="pai-ac-head">
              <strong>📄 ${escHtml(payload.action_title || 'AI 定制混合巩固卷')}</strong>
              <span class="tag tag-green">✅ 答案已硬校验</span>
            </div>
            <p class="pai-ac-meta">包含：${arithCnt} 道精准口算热身 + ${payload.ai_problems.length} 道 AI 鲜活情境应用题（右侧已生成 A4 预览）</p>
            <div class="pai-ac-btns">
              <button type="button" class="btn btn-sm btn-primary" data-pai-exec="print-ai">🖨️ 立即打印 A4 卷</button>
              ${hasDispatchable ? '<button type="button" class="btn btn-sm btn-accent" data-pai-exec="dispatch-kid">🚀 派给孩子平板做</button>' : ''}
            </div>
          </div>
        `;
      } else if (hasOral) {
        actionCardHtml = `
          <div class="pai-action-card">
            <div class="pai-ac-head">
              <strong>🚗 ${escHtml(payload.action_title || '亲子口头思维问答卡')}</strong>
              <span class="tag tag-blue">免打印 · ${payload.ai_problems.length} 题</span>
            </div>
            <p class="pai-ac-meta">右侧已展开问答卡片（附家长引导话术），直接拿着手机就能随口和孩子互动！</p>
          </div>
        `;
      } else if (payload.action_type === 'print_arith') {
        const stg = (payload.arith_config && payload.arith_config.stage) || 'carry20';
        actionCardHtml = `
          <div class="pai-action-card">
            <strong>🖨️ ${escHtml(payload.action_title || '定制口算题单')}</strong>
            <div class="pai-ac-btns">
              <button type="button" class="btn btn-sm btn-primary" data-pai-exec="open-arith" data-stage="${escHtml(stg)}">🖨️ 打开并打印口算题单</button>
              <button type="button" class="btn btn-sm btn-accent" data-pai-exec="go-kid-arith" data-stage="${escHtml(stg)}">⚡ 让孩子平板直接练</button>
            </div>
          </div>
        `;
      } else if (payload.action_type === 'print_exam' || payload.action_type === 'kid_comp') {
        const mod = (payload.exam_config && payload.exam_config.mode) || 'full';
        const diff = (payload.exam_config && payload.exam_config.difficulty) || 'standard';
        actionCardHtml = `
          <div class="pai-action-card">
            <strong>📝 ${escHtml(payload.action_title || '综合思维专项方案')}</strong>
            <div class="pai-ac-btns">
              <button type="button" class="btn btn-sm btn-primary" data-pai-exec="open-exam" data-mode="${escHtml(mod)}" data-diff="${escHtml(diff)}">📝 生成对应 A4 综合卷</button>
              <button type="button" class="btn btn-sm btn-accent" data-pai-exec="go-kid-comp" data-mode="${escHtml(mod === 'full' ? 'all' : mod)}">🧩 派发孩子综合闯关</button>
            </div>
          </div>
        `;
      } else if (payload.action_type === 'kid_practice') {
        const stg = (payload.kid_task && payload.kid_task.stage) || 'carry20';
        actionCardHtml = `
          <div class="pai-action-card">
            <strong>⚡ ${escHtml(payload.action_title || '平板口算闯关方案')}</strong>
            <div class="pai-ac-btns">
              <button type="button" class="btn btn-sm btn-primary" data-pai-exec="go-kid-arith" data-stage="${escHtml(stg)}">🚀 立即切换孩子平板闯关</button>
            </div>
          </div>
        `;
      }

      const followupsHtml = Array.isArray(payload.followups) && payload.followups.length > 0
        ? `<div class="pai-followups">${payload.followups.map((f) => `<button type="button" class="chip-btn" data-pai-followup="${escHtml(f)}">${escHtml(f)}</button>`).join('')}</div>`
        : '';

      msgEl.innerHTML = `
        <div class="pai-bubble">
          <p class="pai-reply-txt">${escHtml(payload.reply || '')}</p>
          ${actionCardHtml}
          ${followupsHtml}
        </div>
      `;
    }

    box.appendChild(msgEl);
    box.scrollTop = box.scrollHeight;
  }

  function renderAiCustomPreview() {
    const wrapper = $('#ai-sheet-wrapper');
    const metaEl = $('#pai-preview-meta');
    const dispatchBtn = $('#btn-pai-dispatch-kid');
    const toggleAnsBtn = $('#btn-pai-toggle-ans');
    const printBtn = $('#btn-pai-print');
    if (!wrapper || !parentAi.latestPayload) return;

    const data = parentAi.latestPayload;
    const probs = data.ai_problems || [];
    const hasDispatchable = probs.some((p) => Array.isArray(p.options) && p.options.length >= 2);
    if (dispatchBtn) dispatchBtn.hidden = !hasDispatchable;

    if (data.action_type === 'oral_cards') {
      if (toggleAnsBtn) toggleAnsBtn.hidden = true;
      if (printBtn) printBtn.hidden = true;
      if (metaEl) metaEl.textContent = `🚗 亲子口头思维卡 · ${probs.length} 道题（免打印，随时随口问）`;
      setPaiPane('preview');
      wrapper.innerHTML = `
        <div class="pai-oral-deck">
          <div class="pai-oral-head">
            <h3>🚗 ${escHtml(data.action_title || '3 分钟亲子口头思维题')}</h3>
            <p>不需要纸笔，念给小朋友听，再点每张卡片看参考答案与家长引导话术：</p>
          </div>
          ${probs.map((p, idx) => `
            <div class="card pai-oral-card">
              <div class="pai-oral-top">
                <span class="tag tag-blue">第 ${idx + 1} 题 · ${escHtml(p.category || '思维问答')}</span>
              </div>
              <p class="pai-oral-q">${escHtml(p.prompt)}</p>
              <details class="pai-oral-ans">
                <summary>👁️ 查看答案与引导话术</summary>
                <div class="pai-oral-ans-body">
                  <p><strong>参考答案：</strong>${escHtml(p.answer_text || '')}${p.equation ? `（<code>${escHtml(p.equation)}</code>）` : ''}</p>
                  <p><strong>怎么讲给孩子听：</strong>${escHtml(p.explain || '')}</p>
                  ${p.parent_tip ? `<p><strong>家长小贴士：</strong>${escHtml(p.parent_tip)}</p>` : ''}
                </div>
              </details>
            </div>
          `).join('')}
        </div>
      `;
      return;
    }

    // AI 混合定制 A4 打印卷（第一大题：程序精准算术热身；第二大题：Gemini 4 现编且经算式硬校验的情境应用题）
    const arithProbs = parentAi.latestArithProblems || [];
    const childName = (state.childName || '').trim();
    const today = MathEngine.getTodayStr();
    const title = data.action_title || '一年级数学 · AI 定制巩固卷';
    if (toggleAnsBtn) toggleAnsBtn.hidden = false;
    if (printBtn) printBtn.hidden = false;
    const ansLbl = $('#pai-toggle-ans-lbl');
    if (ansLbl) ansLbl.textContent = parentAi.showAnswer ? '隐藏答案页' : '显示答案页';
    if (metaEl) metaEl.textContent = `A4 混合定制卷预览 · ${arithProbs.length} 道精准口算 + ${probs.length} 道 AI 情境题`;
    if (probs.length > 0 || arithProbs.length > 0) setPaiPane('preview');

    const arithHtml = arithProbs.length > 0
      ? `
        <div class="ex-section">
          <div class="ex-sec-title">一、算术精准热身（共 ${arithProbs.length} 题，要求又快又准！）</div>
          <div class="ex-oral-grid">
            ${arithProbs.map((p) => {
              const expr = p.kind === 'make10-blank'
                ? `${p.a} + (　) = 10`
                : (p.kind === 'unknown-add-right' ? `${p.a} + (　) = ${p.b}`
                  : (p.kind === 'unknown-sub-right' ? `${p.a} − (　) = ${p.b}`
                    : `${p.a} ${p.op === '-' ? '−' : '+'} ${p.b} = `));
              return `<div class="ex-oral-item">${escHtml(expr)}<span class="ex-oral-line"></span></div>`;
            }).join('')}
          </div>
        </div>
      `
      : '';

    const wordHtml = `
      <div class="ex-section">
        <div class="ex-sec-title">${arithProbs.length > 0 ? '二' : '一'}、趣味情境解决问题（共 ${probs.length} 题，先圈数字再列算式）</div>
        <div class="pai-a4-word-list">
          ${probs.map((p, i) => `
            <div class="pai-a4-word-item">
              <div class="pai-a4-q"><strong>${i + 1}、</strong><span class="pai-a4-cat">[${escHtml(p.category || '应用题')}]</span> ${escHtml(p.prompt)}</div>
              <div class="pai-a4-workline">
                <span>列式：__________________________</span>
                <span>口答：共（　　）${escHtml(p.unit || '')}</span>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    const answerPageHtml = parentAi.showAnswer
      ? `
        <article class="a4-sheet exam-sheet answer-sheet" aria-label="AI 定制卷家长参考答案">
          <div class="sheet-header">
            <h2 class="sheet-title">${escHtml(title)} — 家长参考答案与辅导要点</h2>
            <span class="sheet-brand-tag">答案已自动算式校验</span>
          </div>
          ${arithProbs.length > 0 ? `
            <div class="ex-ans-block">
              <h4>一、算术精准热身答案</h4>
              <div class="pai-ans-arith-grid">
                ${arithProbs.map((p, idx) => `<span>${idx + 1}) ${escHtml(p.displayLeft || `${p.a}${p.op === '-' ? '−' : '+'}${p.b}`)} = <strong>${escHtml(p.ansSymbol || p.ans)}</strong></span>`).join('')}
              </div>
            </div>
          ` : ''}
          <div class="ex-ans-block">
            <h4>${arithProbs.length > 0 ? '二' : '一'}、趣味情境应用题解析与家长提示</h4>
            <div class="ex-ans-grid">
              ${probs.map((p, idx) => `
                <div class="ex-ans-item">
                  <div class="ex-ans-head"><strong>第 ${idx + 1} 题：</strong><span>${escHtml(p.equation || p.answer_text)}（答：${escHtml(p.answer_text)}）</span></div>
                  <div class="ex-ans-exp">${escHtml(p.explain)} ${p.parent_tip ? `｜家长引导：${escHtml(p.parent_tip)}` : ''}</div>
                </div>
              `).join('')}
            </div>
          </div>
        </article>
      `
      : '';

    wrapper.innerHTML = `
      <article class="a4-sheet exam-sheet" aria-label="${escHtml(title)}">
        <div class="exam-header">
          <div class="exam-head-top">
            <h2 class="exam-title">${escHtml(title)}</h2>
            <span class="exam-diff-badge">✨ AI 定制混合卷</span>
          </div>
          <div class="exam-meta-row">
            <span>姓名：${childName ? escHtml(childName) : '________'}</span>
            <span>日期：${escHtml(today)}</span>
            <span>用时：____ 分 ____ 秒</span>
            <span>奖励：☆ ☆ ☆ ☆ ☆</span>
          </div>
        </div>
        ${arithHtml}
        ${wordHtml}
        <div class="sheet-footer">
          <span>家长签字：______________</span>
          <span>数学小飞船 · AI 情境定制 + 程序算式校验</span>
        </div>
      </article>
      ${answerPageHtml}
    `;
  }

  function buildOfflineCopilotFallback(templateId, userMsg) {
    const stg = templateId === 'weak_boost' ? 'weak' : (state.lastStage || 'carry20');
    const isOral = templateId === 'oral_chat';
    return {
      reply: isOral
        ? '当前为离线本地模式，已为你准备好 4 道一年级高频亲子口头思维题（联网部署到服务器后将由 Gemini 4 每次现场原创不重样题目）。'
        : '当前为离线本地模式，已先用本站精准引擎为你组好「口算热身 + 经典思维应用题」混合卷；连接 AI 后端后将由 Gemini 4 按你的要求实时原创不重样故事题！',
      action_type: isOral ? 'oral_cards' : 'ai_sheet',
      action_title: isOral ? '3 分钟亲子口头思维题（本地精选）' : '一年级数学混合巩固卷（本地精选）',
      arith_config: { stage: stg, count: 12, hint_mode: 'branch-blank' },
      exam_config: { mode: 'full', difficulty: 'standard' },
      kid_task: { target: 'practice', stage: stg, comp_module: 'all', comp_diff: 'standard' },
      ai_problems: [
        {
          category: '逆向求原来',
          prompt: '乐乐搭积木用了 7 块蓝色积木，盒子里还剩 8 块蓝色积木。盒子里原来一共有几块蓝色积木？',
          equation: '7 + 8 = 15',
          answer_num: 15,
          answer_text: '15 块',
          unit: '块',
          explain: '把用掉的 7 块和剩下的 8 块合起来：7 + 8 = 15 块。',
          parent_tip: '提醒孩子看到“用了、还剩、求原来”要把两部分合起来用加法。',
          options: [
            { label: '13 块', correct: false },
            { label: '14 块', correct: false },
            { label: '15 块', correct: true },
            { label: '16 块', correct: false },
          ],
        },
        {
          category: '排队思维',
          prompt: '小朋友排队领太空贴纸，朵朵前面有 6 人，后面有 5 人。这一队一共有多少人？',
          equation: '6 + 5 + 1 = 12',
          answer_num: 12,
          answer_text: '12 人',
          unit: '人',
          explain: '前面 6 人 + 后面 5 人 + 朵朵自己 1 人 = 12 人。',
          parent_tip: '画小圆圈标出朵朵，最容易记住别漏算自己！',
          options: [
            { label: '10 人', correct: false },
            { label: '11 人', correct: false },
            { label: '12 人', correct: true },
            { label: '13 人', correct: false },
          ],
        },
        {
          category: '移多补少',
          prompt: '哥哥有 14 颗星星贴纸，妹妹有 8 颗。哥哥给妹妹几颗，两人的贴纸就同样多？',
          equation: '14 − 8 = 6',
          answer_num: 3,
          answer_text: '3 颗',
          unit: '颗',
          explain: '哥哥比妹妹多 14 − 8 = 6 颗，把多出的 6 颗分一半（3 颗）给妹妹，两人都是 11 颗。',
          parent_tip: '先算多几颗，再分一半，避免把 6 颗全给出去。',
          options: [
            { label: '2 颗', correct: false },
            { label: '3 颗', correct: true },
            { label: '4 颗', correct: false },
            { label: '6 颗', correct: false },
          ],
        },
        {
          category: '比多少',
          prompt: '桌上有 13 个草莓和 6 个蓝莓，草莓比蓝莓多几个？',
          equation: '13 − 6 = 7',
          answer_num: 7,
          answer_text: '7 个',
          unit: '个',
          explain: '求多几个用减法：13 − 6 = 7（破十法：10−6=4，4+3=7）。',
          parent_tip: '可结合「破十法」让孩子口述计算过程。',
          options: [
            { label: '6 个', correct: false },
            { label: '7 个', correct: true },
            { label: '8 个', correct: false },
            { label: '9 个', correct: false },
          ],
        },
      ],
      followups: ['换成恐龙故事', '生成标准综合卷', '打开学情诊断'],
    };
  }

  async function sendParentAiTask({ message = '', templateId = '' } = {}) {
    if (parentAi.busy) return;
    switchTab('parent-ai');
    ensureParentAiWelcome();

    const displayUserText = (message || '').trim() || AI_TPL_LABELS[templateId] || '请帮我定制一份练习卷';
    appendParentAiBubble('user', { text: displayUserText });
    parentAi.history.push({ role: 'user', text: displayUserText });

    const sendBtn = $('#btn-pai-send');
    parentAi.busy = true;
    if (sendBtn) sendBtn.disabled = true;

    let cancelled = false;
    const aiReady = Boolean(ApiClient && ApiClient.isAiAvailable());
    if (aiReady) {
      showAiWaitOverlay('weekly', () => {
        cancelled = true;
      });
    }

    try {
      let res;
      if (aiReady) {
        const weakFacts = MathEngine.getWeakAndSlowFacts(state).slice(0, 8).map((w) => w.id);
        const diagSnap = lastDiagnosisReport || buildLocalDiagnosisFallback();
        const tsa = diagSnap.type_speed_analysis || {};
        res = await ApiClient.askParentCopilot({
          message: (message || '').trim(),
          template_id: templateId || '',
          history: parentAi.history.slice(-6),
          child_context: {
            child_name: state.childName || '小朋友',
            grade: '一年级',
            last_stage: state.lastStage || 'carry20',
            weak_facts: weakFacts,
            comp_stats: diagSnap.comp_overview || state.compStats || {},
            slowest_types: (tsa.slowest_top5 || []).slice(0, 5).map((x) => `${x.short}(${x.median_sec}s/${x.accuracy_pct}%)`),
            most_wrong_types: (tsa.most_wrong_top5 || []).slice(0, 5).map((x) => `${x.short}(对率${x.accuracy_pct}%)`),
            streak_days: MathEngine.getStreakDays(state),
          },
        });
      } else {
        res = buildOfflineCopilotFallback(templateId, message);
      }
      if (cancelled) return;

      parentAi.history.push({ role: 'ai', text: res.reply || '' });
      parentAi.latestPayload = res;
      if (res.action_type === 'ai_sheet') {
        const ac = res.arith_config || { stage: 'carry20', count: 12 };
        parentAi.latestArithProblems = MathEngine.generateProblems(ac.stage || 'carry20', ac.count || 12, { boostWeak: true }, state);
        renderAiCustomPreview();
      } else if (res.action_type === 'oral_cards') {
        parentAi.latestArithProblems = [];
        renderAiCustomPreview();
      }
      appendParentAiBubble('ai', res);
      ReminderKit.playSound('match', state.soundEnabled);
    } catch (err) {
      if (!cancelled) {
        appendParentAiBubble('ai', {
          reply: `抱歉，AI 暂时开小差了（${err.message || '网络波动'}）。你可以重试一下，或直接去「🖨️ 算术题单 / 📝 综合出卷」一键生成！`,
          action_type: 'chat_only',
          followups: ['重试一次', '生成标准综合卷'],
        });
      }
    } finally {
      hideAiWaitOverlay();
      parentAi.busy = false;
      if (sendBtn) sendBtn.disabled = false;
    }
  }

  function handleAiSheetPrint() {
    if (!parentAi.latestPayload) return;
    document.body.classList.remove('print-target-exam');
    document.body.classList.add('print-target-ai');
    MathEngine.recordPrintOrPaperCheckin(state);
    updateHeaderStats();
    window.print();
  }

  function dispatchAiProblemsToKid() {
    const data = parentAi.latestPayload;
    if (!data || !Array.isArray(data.ai_problems) || !compHubApi || !compHubApi.startCustomQuestions) return;
    const ok = compHubApi.startCustomQuestions(data.ai_problems, data.action_title || 'AI 定制思维特训');
    if (ok) {
      switchTab('comprehensive');
      ReminderKit.playSound('celebrate', state.soundEnabled);
    }
  }

  function renderCompDiagnosisRadar(cloudCompOverview = null) {
    const grid = $('#diag-comp-grid');
    if (!grid || !ExamEngine || !ExamEngine.MODULES_META) return;
    const compStats = state.compStats || {};
    const keys = ['num', 'space', 'logic', 'apply'];
    grid.innerHTML = keys
      .map((k) => {
        const meta = ExamEngine.MODULES_META[k];
        const ov = cloudCompOverview && cloudCompOverview[k] && cloudCompOverview[k].attempts > 0 ? cloudCompOverview[k] : null;
        const st = ov || compStats[k] || { attempts: 0, correct: 0 };
        const pct = st.attempts > 0 ? Math.round((st.correct / st.attempts) * 100) : null;
        const barW = pct === null ? 0 : pct;
        const tone = pct === null ? 'is-new' : (pct >= 80 ? 'is-good' : (pct >= 60 ? 'is-mid' : 'is-weak'));
        const stuckTotal = (st.stuck2 || 0) + (st.revealed3 || 0);
        const speedNote = ov && ov.median_sec != null ? ` · 中位 ${ov.median_sec}s` : '';
        const speakNote = ov && ov.speak_rate_pct > 0 ? ` · 读题 ${ov.speak_rate_pct}%` : '';
        const depthNote = st.attempts > 0
          ? `${speedNote}${speakNote}${((st.hint1 || 0) > 0 || stuckTotal > 0) ? ` · 独立${st.correct}/点拨${st.hint1 || 0}${st.revealed3 ? `/看答案${st.revealed3}` : ''}` : ''}`
          : '';
        return `
          <div class="diag-comp-item ${tone}">
            <div class="dc-head">
              <strong>${meta.icon} ${meta.name}</strong>
              <span class="dc-pct">${pct === null ? '待测' : `${pct}% (${st.correct}/${st.attempts})`}</span>
            </div>
            <div class="dc-bar"><div class="dc-bar-fill" style="inline-size:${barW}%;"></div></div>
            <small class="dc-desc">${meta.shortDesc}${depthNote}</small>
            <div class="dc-actions">
              <button type="button" class="btn btn-sm btn-secondary" data-dc-practice="${k}" aria-label="在线练${escHtml(meta.name)}">🧩 在线练</button>
              <button type="button" class="btn btn-sm btn-primary" data-dc-print="${k}" aria-label="打印${escHtml(meta.name)}专项卷">🖨️ 打专项卷</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function handleExamPrintAction() {
    if (!currentExamData) regenerateExamPaper();
    MathEngine.recordPrintOrPaperCheckin(state);
    const activeStudent = ApiClient && ApiClient.getActiveStudent();
    if (activeStudent) {
      ApiClient.logPaperCheckin(activeStudent.id, null, MathEngine.getTodayStr()).catch(() => {});
    }
    updateHeaderStats();
    document.body.classList.add('print-target-exam');
    window.print();
  }

  /* ==================== 纸质卷批改 · 错题一键回录弹窗 ==================== */

  const paperReview = {
    activeSeed: '',
    marks: {}, // factId -> 'wrong' | 'slow'
  };

  async function openPaperReviewDialog() {
    if (!paperReviewDialogEl) return;
    // 如果当前预览的卷还没存进历史，先友好允许立即回录当前预览卷（也可拉云端最新）
    const activeStudent = ApiClient && ApiClient.getActiveStudent();
    if (activeStudent && ApiClient.isBackendAvailable()) {
      try {
        const res = await ApiClient.fetchPaperSheets(activeStudent.id);
        if (res && Array.isArray(res.sheets) && res.sheets.length > 0) {
          // 合并云端与本地卷号
          const byCode = new Map((state.paperSheets || []).map((s) => [String(s.seedCode), s]));
          for (const sh of res.sheets) byCode.set(String(sh.seedCode), sh);
          state.paperSheets = Array.from(byCode.values())
            .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
            .slice(0, 20);
          MathEngine.saveState(state);
        }
      } catch {
        // offline fallback
      }
    }

    const sheets = state.paperSheets || [];
    if (sheets.length > 0) {
      selectPaperReviewSheet(sheets[0].seedCode);
    } else {
      paperReview.activeSeed = '';
      renderPaperReviewUI();
    }
    paperReviewDialogEl.showModal();
  }

  function selectPaperReviewSheet(seedCode) {
    paperReview.activeSeed = String(seedCode);
    const sheet = (state.paperSheets || []).find((s) => String(s.seedCode) === paperReview.activeSeed);
    paperReview.marks = {};
    if (sheet) {
      for (const id of sheet.wrongIds || []) paperReview.marks[id] = 'wrong';
      for (const id of sheet.slowIds || []) if (!paperReview.marks[id]) paperReview.marks[id] = 'slow';
    }
    renderPaperReviewUI();
  }

  function renderPaperReviewUI() {
    const tabsEl = $('#pr-sheet-tabs');
    const metaEl = $('#pr-meta-bar');
    const gridEl = $('#pr-problem-grid');
    const saveBtn = $('#btn-pr-save');
    const printBtn = $('#btn-pr-print-weak');
    const msgEl = $('#pr-status-msg');
    if (!tabsEl || !gridEl) return;

    const sheets = state.paperSheets || [];
    if (sheets.length === 0) {
      tabsEl.innerHTML = '';
      metaEl.hidden = true;
      gridEl.innerHTML = `
        <div class="pr-empty-box">
          <p>还没有已保存的纸质打印卷哦！</p>
          <p>在「🖨️ 算术题单」页点击一次<strong>「立即打印 / 存PDF」</strong>后，系统会自动记住每张卷的卷号和题目，批改完就能在这里一键勾选错题回录！</p>
        </div>
      `;
      saveBtn.hidden = true;
      printBtn.hidden = true;
      msgEl.textContent = '';
      return;
    }

    tabsEl.innerHTML = sheets
      .slice(0, 8)
      .map((s) => {
        const active = String(s.seedCode) === paperReview.activeSeed;
        const revTag = s.reviewedAt ? '✓ 已回录' : '待批改';
        return `
          <button type="button" class="chip-btn ${active ? 'is-active' : ''}" data-pr-seed="${s.seedCode}">
            #${s.seedCode} · ${s.dateStr ? s.dateStr.slice(5) : ''} (${revTag})
          </button>
        `;
      })
      .join('');

    const sheet = sheets.find((s) => String(s.seedCode) === paperReview.activeSeed) || sheets[0];
    paperReview.activeSeed = String(sheet.seedCode);

    const wrongCnt = Object.values(paperReview.marks).filter((v) => v === 'wrong').length;
    const slowCnt = Object.values(paperReview.marks).filter((v) => v === 'slow').length;

    metaEl.hidden = false;
    metaEl.innerHTML = `
      <strong>卷号 #${sheet.seedCode} · ${sheet.title}</strong>
      <span>已标：🔴 错题 <strong>${wrongCnt}</strong> 道 · 🟡 偏慢 <strong>${slowCnt}</strong> 道</span>
    `;

    gridEl.innerHTML = (sheet.problems || [])
      .map((p, i) => {
        const m = paperReview.marks[p.id] || '';
        const cls = m === 'wrong' ? 'is-wrong' : (m === 'slow' ? 'is-slow' : '');
        const tag = m === 'wrong' ? '🔴 错题' : (m === 'slow' ? '🟡 偏慢' : '✓ 做对了');
        return `
          <button type="button" class="pr-item-btn ${cls}" data-pr-fid="${p.id}">
            <span class="pr-item-idx">${p.index || i + 1}.</span>
            <strong class="pr-item-expr">${formatAnswerExpr(p)}</strong>
            <small class="pr-item-tag">${tag}</small>
          </button>
        `;
      })
      .join('');

    saveBtn.hidden = false;
    printBtn.hidden = false;
    msgEl.textContent = wrongCnt + slowCnt > 0
      ? `点保存即可把这 ${wrongCnt + slowCnt} 道题记入薄弱错题本！`
      : '如果全对，也可以直接点保存完成今日纸质卷打卡！';
  }

  async function saveCurrentPaperReview() {
    if (!paperReview.activeSeed) return;
    const wrongIds = Object.entries(paperReview.marks).filter(([, v]) => v === 'wrong').map(([k]) => k);
    const slowIds = Object.entries(paperReview.marks).filter(([, v]) => v === 'slow').map(([k]) => k);

    MathEngine.applyPaperSheetReview(state, paperReview.activeSeed, wrongIds, slowIds);

    const activeStudent = ApiClient && ApiClient.getActiveStudent();
    if (activeStudent) {
      ApiClient.reviewPaperSheet(activeStudent.id, paperReview.activeSeed, {
        wrong_ids: wrongIds,
        slow_ids: slowIds,
        date_str: MathEngine.getTodayStr(),
      }).catch(() => {});
    }

    updateHeaderStats();
    renderHeatmap();
    renderCheckinWall();
    if (!$('#panel-diagnosis').hidden) refreshDiagnosisView();
    renderPaperReviewUI();
    ReminderKit.playSound('celebrate', state.soundEnabled);
    $('#pr-status-msg').textContent = `✅ 已回录！标红错题 ${wrongIds.length} 道、偏慢 ${slowIds.length} 道，热力图与举一反三题库已更新！`;
  }

  /* ==================== 星际航行收藏与飞船换装舱 ==================== */

  function updatePlanetUI() {
    const prog = MathEngine.getPlanetProgress(state.totalGoldStars || 0);
    const ship = prog.unlockedShips.includes(state.activeShip) ? state.activeShip : prog.current.ship;
    if (state.activeShip !== ship) {
      state.activeShip = ship;
      MathEngine.saveState(state);
    }

    const chipIcon = $('#planet-chip-icon');
    const chipText = $('#planet-chip-text');
    const goalBtn = $('#btn-progress-planet');
    const rocketEl = $('#progress-rocket');
    const brandBtn = $('#btn-brand-planets');

    if (chipIcon) chipIcon.textContent = prog.current.icon;
    if (chipText) chipText.textContent = `${prog.stars}⭐`;
    if (goalBtn) {
      const target = prog.next || prog.current;
      goalBtn.textContent = target.icon;
      goalBtn.title = prog.next
        ? `下一站：${prog.next.name}（还差 ${prog.starsToNext} 颗纯金星）· 点此查看星际收藏`
        : '已抵达银河司令部！点此更换飞船外观';
    }
    if (rocketEl) rocketEl.textContent = ship;
    if (brandBtn) brandBtn.textContent = ship;
  }

  function renderPlanetDialog() {
    const prog = MathEngine.getPlanetProgress(state.totalGoldStars || 0);
    const bannerEl = $('#planet-summary-banner');
    const wardrobeEl = $('#ship-wardrobe');
    const routeEl = $('#planet-route-grid');
    if (!bannerEl || !wardrobeEl || !routeEl) return;

    const nextText = prog.next
      ? `距离降落 <strong>${prog.next.icon} ${prog.next.name}</strong> 还差 <strong>${prog.starsToNext}</strong> 颗纯金星（解锁 ${prog.next.ship} ${prog.next.shipName}）`
      : '🏆 你已征服太阳系全部 8 大站点，成为传说级银河口算总司令！';

    bannerEl.innerHTML = `
      <div class="planet-sum-top">
        <span class="planet-cur-badge">${prog.current.icon} 当前驻地：<strong>${prog.current.name}</strong></span>
        <span class="planet-star-total">⭐ 累计纯金星 <strong>${prog.stars}</strong> 颗</span>
      </div>
      <div class="planet-bar"><div class="planet-bar-fill" style="inline-size:${prog.segmentPct}%;"></div></div>
      <p class="planet-sum-sub">${nextText}</p>
    `;

    wardrobeEl.innerHTML = MathEngine.PLANET_STATIONS
      .map((st) => {
        const unlocked = prog.stars >= st.needStars;
        const equipped = state.activeShip === st.ship;
        return `
          <button type="button" class="ship-card ${unlocked ? 'is-unlocked' : 'is-locked'} ${equipped ? 'is-equipped' : ''}" data-ship-icon="${st.ship}" ${unlocked ? '' : 'disabled'}>
            <span class="ship-emoji" aria-hidden="true">${unlocked ? st.ship : '🔒'}</span>
            <strong>${st.shipName}</strong>
            <small>${equipped ? '✓ 驾驶中' : (unlocked ? '点击换装' : `需 ${st.needStars}⭐`)}</small>
          </button>
        `;
      })
      .join('');

    routeEl.innerHTML = MathEngine.PLANET_STATIONS
      .map((st) => {
        const unlocked = prog.stars >= st.needStars;
        const isNext = prog.next && prog.next.id === st.id;
        return `
          <div class="planet-stop ${unlocked ? 'is-unlocked' : ''} ${isNext ? 'is-next' : ''}">
            <span class="ps-icon" aria-hidden="true">${st.icon}</span>
            <div class="ps-info">
              <div class="ps-head">
                <strong>${st.name}</strong>
                <span class="ps-req">${unlocked ? '✓ 已抵达' : `${st.needStars}⭐`}</span>
              </div>
              <small>${st.desc}</small>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function openPlanetDialog() {
    switchTab('cabin');
  }

  /* ==================== 小朋友专属「🪐 我的太空舱」视图 ==================== */

  function renderCabinView() {
    const prog = MathEngine.getPlanetProgress(state.totalGoldStars || 0);
    const todayProg = MathEngine.getTodayGoalProgress(state);
    const shieldInfo = MathEngine.getStreakShieldStatus(state);
    const streak = MathEngine.getStreakDays(state);
    const ship = state.activeShip || prog.current.ship;
    const shipStation = MathEngine.PLANET_STATIONS.find((s) => s.ship === ship) || prog.current;
    const voyage = MathEngine.getDailyVoyageState(state);

    const shipEl = $('#cabin-ship-avatar');
    const shipNameEl = $('#cabin-ship-name');
    const starTotalEl = $('#cabin-star-total');
    const shipsStarEl = $('#cabin-ships-star-pill');
    const streakEl = $('#cabin-streak-pill');
    const dailyLabel = $('#cabin-daily-label');
    const dailyFill = $('#cabin-daily-fill');
    const planetLabel = $('#cabin-planet-label');
    const planetFill = $('#cabin-planet-fill');
    const goBtn = $('#btn-cabin-go-daily');

    if (shipEl) {
      if (ship === '🚀') {
        shipEl.innerHTML = `<img class="cabin-ship-3d-img" src="assets/map/rocket_3d.webp" alt="${escHtml(shipStation.shipName)}" width="66" height="66">`;
      } else {
        shipEl.textContent = ship;
      }
    }
    if (shipNameEl) shipNameEl.textContent = shipStation.shipName;
    if (starTotalEl) starTotalEl.textContent = `⭐ ${prog.stars}`;
    if (shipsStarEl) shipsStarEl.textContent = `⭐ ${prog.stars}`;
    if (streakEl) streakEl.textContent = `🔥 ${streak}天`;

    if (dailyLabel) {
      dailyLabel.textContent = todayProg.done ? '⚡ 已满能' : `⚡ ${todayProg.online}/${todayProg.goal}`;
    }
    if (dailyFill) dailyFill.style.inlineSize = `${todayProg.pct}%`;

    if (planetLabel) {
      planetLabel.textContent = prog.next ? `${prog.next.icon} 差${prog.starsToNext}⭐` : '🌌 已满级';
    }
    if (planetFill) planetFill.style.inlineSize = `${prog.segmentPct}%`;

    if (goBtn) {
      goBtn.textContent = voyage.bothDone
        ? '✨ 再飞一趟'
        : (voyage.leg1Done ? '🧩 第2站' : '🚀 出发');
    }

    // 模块入口磁贴角标
    const skyNames = { sky: '☁️ 蓝天', meadow: '🌿 草地', space: '✨ 夜空' };
    const bShips = $('#cabin-tile-ships-badge');
    const bSky = $('#cabin-tile-sky-badge');
    const bStickers = $('#cabin-tile-stickers-badge');
    const bRoute = $('#cabin-tile-route-badge');
    if (bShips) bShips.textContent = `${prog.unlocked.length}/${MathEngine.PLANET_STATIONS.length}`;
    if (bSky) bSky.textContent = skyNames[state.kidTheme] || '☁️ 蓝天';
    if (bStickers) bStickers.textContent = `🔥 ${streak}天`;
    if (bRoute) bRoute.textContent = `${prog.unlocked.length}/${MathEngine.PLANET_STATIONS.length}站`;
    renderHomeCompanion();
    renderCabinVault();

    // 保护盾按钮（昨天漏签且本周有盾时显示在顶栏）
    const shieldBtn = $('#btn-use-shield');
    const shieldStatusTag = $('#cabin-shield-status');
    if (shieldBtn) shieldBtn.hidden = !shieldInfo.canRescueYesterday;
    if (shieldStatusTag) {
      shieldStatusTag.textContent = shieldInfo.usedIn7Days ? '🛡️ 0/1' : '🛡️ 1/1';
    }

    // 飞船车库
    const wardrobeEl = $('#cabin-ship-wardrobe');
    if (wardrobeEl) {
      wardrobeEl.innerHTML = MathEngine.PLANET_STATIONS
        .map((st) => {
          const unlocked = prog.stars >= st.needStars;
          const equipped = ship === st.ship;
          return `
            <button type="button" class="ship-card ${unlocked ? 'is-unlocked' : 'is-locked'} ${equipped ? 'is-equipped' : ''}" data-ship-icon="${st.ship}" ${unlocked ? '' : 'disabled'}>
              <span class="ship-emoji" aria-hidden="true">${unlocked ? st.ship : '🔒'}</span>
              <strong>${st.shipName}</strong>
              <small>${equipped ? '✓ 驾驶中' : (unlocked ? '换上' : `${st.needStars}⭐`)}</small>
            </button>
          `;
        })
        .join('');
    }

    // 14 天星际贴纸簿
    const stickerEl = $('#cabin-sticker-wall');
    if (stickerEl) {
      const stickers = ['🚀', '⭐', '🪐', '🌟', '🛸', '☄️', '🌕'];
      const shields = new Set(state.shieldUsedDates || []);
      const today = new Date();
      const todayKey = MathEngine.getTodayStr(today);
      const html = [];
      for (let offset = 13; offset >= 0; offset--) {
        const d = new Date(today);
        d.setDate(today.getDate() - offset);
        const key = MathEngine.getTodayStr(d);
        const log = state.checkins && state.checkins[key];
        const isShield = shields.has(key);
        const done = Boolean(log && (log.onlineCount > 0 || log.printedCount > 0));
        const label = key === todayKey ? '今天' : `${d.getMonth() + 1}/${d.getDate()}`;
        const icon = isShield ? '🛡️' : (done ? stickers[(d.getDate() + d.getMonth()) % stickers.length] : (key === todayKey ? '🔋' : '·'));
        const sub = isShield ? '护盾' : (done ? `${log.onlineCount || 0}题` : '');
        html.push(`
          <div class="sticker-cell ${done ? 'is-done' : ''} ${isShield ? 'is-shield' : ''} ${key === todayKey ? 'is-today' : ''}">
            <span class="st-date">${label}</span>
            <span class="st-icon" aria-hidden="true">${icon}</span>
            <span class="st-sub">${sub}</span>
          </div>
        `);
      }
      stickerEl.innerHTML = html.join('');
    }

    // 8 大星际航行站点（简洁卡通徽章，去掉长段文字！）
    const routeEl = $('#cabin-planet-route');
    const unlockedCountEl = $('#cabin-unlocked-count');
    if (unlockedCountEl) unlockedCountEl.textContent = `${prog.unlocked.length} / ${MathEngine.PLANET_STATIONS.length} 站`;
    if (routeEl) {
      routeEl.innerHTML = MathEngine.PLANET_STATIONS
        .map((st) => {
          const unlocked = prog.stars >= st.needStars;
          const isNext = prog.next && prog.next.id === st.id;
          return `
            <div class="planet-stop cabin-planet-card ${unlocked ? 'is-unlocked' : ''} ${isNext ? 'is-next' : ''}">
              <span class="ps-icon" aria-hidden="true">${st.icon}</span>
              <strong>${st.name}</strong>
              <span class="ps-req">${unlocked ? `✓ ${st.ship}` : `🔒 ${st.needStars}⭐`}</span>
            </div>
          `;
        })
        .join('');
    }
  }

  /* ==================== 视图 2：8 大口算提速秘籍（由 learn-hub.js 独立驱动） ==================== */

  /* ==================== 视图 3：在线互动口算（小朋友体验深度优化） & 双热力图 ==================== */

  const quiz = {
    active: false,
    locked: false,
    isRevenge: false,
    stage: 'carry20',
    problems: [],
    results: [], // 'gold' | 'silver' | null
    idx: 0,
    input: '',
    correctCount: 0,
    wrongIds: [],
    revengeQueue: [],
    combo: 0,
    maxCombo: 0,
    lastOp: '',
    roundStartTime: 0,
    qStartTime: 0,
    firstKeyMs: 0,
    backspaceCount: 0,
    currentWrongInputs: [],
    firstErrorCode: '',
    firstWrongVal: null,
    newlyUnlockedPlanet: null,
    todayWasDoneBeforeRound: false,
    vert: { activeSlot: 'ones', ones: '', tens: '', carryOn: false, borrowOn: false },
    qTimerId: null,
    nudgeTimerId: null,
    shakeTimerId: null,
    hintLevel: 0,
    focusMode: false,
    // 全链路细粒度埋点 + 「看答案不计入已做题数」状态
    sessionId: '',
    coachOpenAt: 0,
    coachDwellMs: 0,
    nudgeTriggered: false,
    opFlipped: false,
    usedReveal: false,
    missionAttempts: [],
  };

  function flushArithCoachDwell() {
    if (quiz.coachOpenAt > 0) {
      const delta = Math.max(0, Date.now() - quiz.coachOpenAt);
      quiz.coachDwellMs += Math.min(delta, 300000);
      quiz.coachOpenAt = 0;
    }
  }

  function buildReplacementQuizProblem(origProb, stageKey) {
    const effStage = (stageKey === 'daily' || stageKey === 'adaptive' || stageKey === 'weak')
      ? (state.lastStage && MathEngine.STAGE_META[state.lastStage] ? state.lastStage : 'carry20')
      : (MathEngine.STAGE_META[stageKey] ? stageKey : 'carry20');
    const cands = MathEngine.generateProblems(effStage, 8, { boostWeak: false }, state) || [];
    const remainingIds = new Set(quiz.problems.slice(quiz.idx).map((it) => it && it.id));
    let picked = cands.find((c) => c && c.id !== origProb.id && !remainingIds.has(c.id))
      || cands.find((c) => c && c.id !== origProb.id)
      || cands[0];
    if (!picked) return null;
    return {
      ...picked,
      index: quiz.idx + 1,
      analysis: picked.analysis || MathEngine.analyzeProblem(picked),
      isFollowup: true,
      reasonLabel: '🔄 换一道同款新题（本题计入进度）',
    };
  }

  const PRAISE_GOLD_FAST = [
    '🚀 闪电纯金星！又快又稳！',
    '⚡ 太厉害啦！一眼秒答！',
    '🌟 满分节奏！彻底记牢啦！',
  ];
  const PRAISE_GOLD = [
    '⭐ 一次全对！收入一颗金星星！',
    '🎉 真细心！稳稳拿下金星星！',
    '👏 算得又准又稳，继续保持！',
  ];
  const PRAISE_SILVER = [
    '✦ 改对啦！收入一颗加油星！',
    '👍 搞定这题啦，下次一次拿下金星！',
  ];

  function updateTimerToggleUI(secText = null) {
    const btn = $('#btn-timer-toggle');
    const icon = $('#quiz-timer-icon');
    const label = $('#quiz-sec-text');
    if (!btn || !label) return;
    const on = Boolean(state.showQuizTimer);
    btn.setAttribute('aria-pressed', String(on));
    btn.classList.toggle('is-timer-on', on);
    if (icon) icon.textContent = on ? '⏱️' : '⚡';
    label.textContent = on ? (secText || '0.0s') : '竞速';
  }

  function updateComboUI() {
    const pill = $('#quiz-combo-pill');
    const rocket = $('#progress-rocket');
    const boosted = quiz.combo >= 3;
    if (rocket) rocket.classList.toggle('is-boosted', boosted);
    if (!pill) return;
    if (quiz.combo >= 2) {
      pill.hidden = false;
      pill.textContent = quiz.combo >= 5
        ? `🚀 ${quiz.combo}连击 · 加速！`
        : `🔥 ${quiz.combo}连击`;
      pill.classList.toggle('is-super', quiz.combo >= 5);
    } else {
      pill.hidden = true;
      pill.classList.remove('is-super');
    }
  }

  function applyKidTheme(theme) {
    const valid = ['sky', 'meadow', 'space'].includes(theme) ? theme : 'sky';
    state.kidTheme = valid;
    MathEngine.saveState(state);

    const activeStudent = ApiClient && ApiClient.getActiveStudent();
    if (activeStudent && ApiClient.isBackendAvailable() && activeStudent.kid_theme !== valid) {
      ApiClient.updateStudent(activeStudent.id, { kid_theme: valid }).catch(() => {});
    }

    const card = $('#quiz-card');
    if (card) card.dataset.theme = valid;

    const compCard = $('#comp-arena-card');
    if (compCard) compCard.dataset.theme = valid;

    $$('.theme-pill').forEach((btn) => {
      const active = btn.dataset.kidTheme === valid;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    const decorMap = {
      sky: ['☁️', '☀️', '🌈', '🎈'],
      meadow: ['🌿', '🌻', '🦋', '🍀'],
      space: ['🌟', '🪐', '✨', '🌙'],
    };
    const icons = decorMap[valid] || decorMap.sky;
    $$('.stage-bg-decor .decor-item').forEach((el, i) => {
      el.textContent = icons[i] || '✨';
    });

    const compDecorMap = {
      sky: ['🧩', '☁️', '🫧', '✨'],
      meadow: ['🧭', '🌿', '🦋', '🍀'],
      space: ['🪐', '✨', '🔮', '🌙'],
    };
    const compIcons = compDecorMap[valid] || compDecorMap.sky;
    $$('.comp-stage-decor .decor-item').forEach((el, i) => {
      el.textContent = compIcons[i] || '✨';
    });

    const themeIcon = valid === 'sky' ? '☁️' : (valid === 'meadow' ? '🌿' : '✨');
    const cycleIcon = $('#theme-cycle-icon');
    if (cycleIcon) cycleIcon.textContent = themeIcon;
    const compCycleIcon = $('#comp-theme-cycle-icon');
    if (compCycleIcon) compCycleIcon.textContent = themeIcon;
    const themeLabel = valid === 'sky' ? '晴空主题' : (valid === 'meadow' ? '草地主题' : '星空主题');
    $('#btn-comp-theme-cycle')?.setAttribute('title', `切换护眼背景主题（当前：${themeLabel}）`);
  }

  function setKidFocusMode(enabled) {
    quiz.focusMode = Boolean(enabled);
    document.body.classList.toggle('is-kid-focus', quiz.focusMode);
    const btn = $('#btn-kid-focus');
    const label = $('#kid-focus-label');
    if (btn) btn.setAttribute('aria-pressed', String(quiz.focusMode));
    if (label) label.textContent = quiz.focusMode ? '退出全屏' : '全屏专注';
  }

  function renderQuizStars() {
    const row = $('#quiz-star-row');
    if (!row) return;
    const total = quiz.problems.length || 10;
    const html = [];
    let gold = 0;
    let silver = 0;
    for (let i = 0; i < total; i++) {
      const res = quiz.results[i];
      if (res === 'gold') {
        gold++;
        html.push('<span class="star-slot is-earned is-gold" aria-hidden="true">★</span>');
      } else if (res === 'silver') {
        silver++;
        html.push('<span class="star-slot is-earned is-silver" aria-hidden="true">✦</span>');
      } else {
        html.push('<span class="star-slot" aria-hidden="true">☆</span>');
      }
    }
    row.innerHTML = html.join('');
    row.setAttribute('aria-label', `本轮已获得 ${gold} 颗金星、${silver} 颗加油星，共 ${total} 题`);
  }

  function triggerStarBurst(superBurst = false) {
    const layer = $('#quiz-burst-layer');
    if (!layer) return;
    layer.innerHTML = '';
    const icons = superBurst
      ? ['🔥', '🚀', '⭐', '🌟', '⚡', '🎉', '💫', '🏆', '✨', '⭐']
      : ['⭐', '✨', '🌟', '🎉', '💫', '🚀'];
    const n = superBurst ? 10 : 7;
    for (let i = 0; i < n; i++) {
      const span = document.createElement('span');
      span.className = 'burst-star';
      span.textContent = icons[i % icons.length];
      const angle = (Math.PI * 2 * i) / n + (Math.random() * 0.28 - 0.14);
      const dist = (superBurst ? 82 : 66) + Math.random() * 60;
      span.style.setProperty('--tx', `${Math.round(Math.cos(angle) * dist)}px`);
      span.style.setProperty('--ty', `${Math.round(Math.sin(angle) * dist - 20)}px`);
      span.style.setProperty('--rot', `${Math.round(Math.random() * 160 - 80)}deg`);
      layer.appendChild(span);
    }
    setTimeout(() => { layer.innerHTML = ''; }, 900);
  }

  function formatSpokenQuestion(p) {
    if (!p) return '';
    if (p.kind === 'make10-blank') return `${p.a} 加几等于 10？`;
    if (p.kind === 'unknown-add-right') return `${p.a} 加几等于 ${p.b}？`;
    if (p.kind === 'unknown-add-left') return `几加 ${p.a} 等于 ${p.b}？`;
    if (p.kind === 'unknown-sub-right') return `${p.a} 减几等于 ${p.b}？`;
    if (p.kind === 'unknown-sub-left') return `几减 ${p.a} 等于 ${p.b}？`;
    if (p.kind === 'chain') {
      const w1 = p.op1 === '-' ? '减' : '加';
      const w2 = p.op2 === '-' ? '减' : '加';
      return `${p.a} ${w1} ${p.b} ${w2} ${p.c} 等于几？`;
    }
    if (p.kind === 'compare') {
      const l = p.leftExpr.replace('+', '加').replace(/[−-]/g, '减');
      const r = p.rightExpr.replace('+', '加').replace(/[−-]/g, '减');
      return `${l} 和 ${r}，哪边大？`;
    }
    return p.op === '+' ? `${p.a} 加 ${p.b} 等于几？` : `${p.a} 减 ${p.b} 等于几？`;
  }

  function speakCurrentQuestion() {
    const p = quiz.problems[quiz.idx];
    if (!p) return;
    ReminderKit.speakZh(formatSpokenQuestion(p));
  }

  function styleOpSpan(opChar, flipped = false) {
    const isMinus = opChar === '-' || opChar === '−';
    const cls = `prompt-op ${isMinus ? 'prompt-op--minus' : 'prompt-op--plus'}${flipped ? ' is-op-flip' : ''}`;
    return `<span class="${cls}">${isMinus ? '−' : '+'}</span>`;
  }

  function styleExprHTML(expr) {
    return String(expr).replace(/[+−-]/g, (m) => styleOpSpan(m === '+' ? '+' : '-', false));
  }

  function isVerticalActiveFor(p) {
    return Boolean(p && MathEngine.supportsVerticalQuiz(p) && state.verticalMode);
  }

  function getVerticalInputStr() {
    const t = quiz.vert.tens;
    const o = quiz.vert.ones;
    if (t === '' && o === '') return '';
    return `${t}${o}`;
  }

  function renderVerticalBoard(overrideWrongText = '', isWrongShake = false) {
    const board = $('#quiz-vertical-board');
    const p = quiz.problems[quiz.idx];
    if (!board || !p) return;
    const a10 = Math.floor(p.a / 10);
    const a1 = p.a % 10;
    const b10 = Math.floor(p.b / 10);
    const b1 = p.b % 10;
    const isCarry = p.analysis && (p.analysis.method === 'carry100' || p.analysis.method === 'carry100_1d');
    const isBorrow = p.analysis && (p.analysis.method === 'borrow100' || p.analysis.method === 'borrow100_1d');
    const opCls = p.op === '-' ? 'prompt-op--minus' : 'prompt-op--plus';
    const opSym = p.op === '-' ? '−' : '+';

    let tensVal = quiz.vert.tens;
    let onesVal = quiz.vert.ones;
    if (overrideWrongText) {
      const s = String(overrideWrongText);
      if (s.length >= 2) {
        tensVal = s.slice(0, -1);
        onesVal = s.slice(-1);
      } else {
        tensVal = '';
        onesVal = s;
      }
    }
    const shakeCls = isWrongShake ? ' is-wrong-shake' : '';

    board.innerHTML = `
      <div class="vboard-card">
        <div class="vboard-labels">
          <span></span>
          <span>十位</span>
          <span>个位</span>
        </div>

        <div class="vboard-row vboard-row--top">
          <span></span>
          <span class="vboard-digit vboard-digit--tens">
            ${isBorrow ? `<button type="button" class="vmark-borrow ${quiz.vert.borrowOn ? 'is-on' : ''}" data-vmark="borrow" title="点一下标记退位点（向十位借 1）" aria-pressed="${quiz.vert.borrowOn}">${quiz.vert.borrowOn ? '●' : '○'}</button>` : ''}
            ${a10 > 0 ? a10 : ''}
          </span>
          <span class="vboard-digit">${a1}</span>
        </div>

        <div class="vboard-row vboard-row--mid">
          <span class="vboard-op prompt-op ${opCls}">${opSym}</span>
          <span class="vboard-digit vboard-digit--carry-host">
            ${b10 > 0 ? b10 : ''}
            ${isCarry ? `<button type="button" class="vmark-carry ${quiz.vert.carryOn ? 'is-on' : ''}" data-vmark="carry" title="满十点一下亮起进位小 1" aria-pressed="${quiz.vert.carryOn}">1</button>` : ''}
          </span>
          <span class="vboard-digit">${b1}</span>
        </div>

        <div class="vboard-line"></div>

        <div class="vboard-row vboard-row--ans">
          <span class="vboard-step-tag">${quiz.vert.activeSlot === 'ones' ? '先算个位→' : '再算十位→'}</span>
          <button type="button" class="vslot ${quiz.vert.activeSlot === 'tens' ? 'is-focused' : ''}${shakeCls}" data-vslot="tens" aria-label="十位输入框">${tensVal || '?'}</button>
          <button type="button" class="vslot ${quiz.vert.activeSlot === 'ones' ? 'is-focused' : ''}${shakeCls}" data-vslot="ones" aria-label="个位输入框">${onesVal || '?'}</button>
        </div>
      </div>
    `;
  }

  async function startQuizSession(customProblems = null, options = {}) {
    clearInterval(quiz.qTimerId);
    clearTimeout(quiz.nudgeTimerId);
    clearTimeout(quiz.shakeTimerId);
    const stage = $('#quiz-stage-select').value;
    quiz.stage = stage;
    quiz.isRevenge = Boolean(options.isRevenge);
    quiz.isVoyageLeg1 = Boolean(options.isVoyageLeg1 || stage === 'daily');

    // 记住主线关卡（切到 daily/adaptive 时保留上一次主线关卡）
    if (MathEngine.STAGE_ORDER && MathEngine.STAGE_ORDER.includes(stage)) {
      if (state.lastStage !== stage) {
        state.lastStage = stage;
        MathEngine.saveState(state);
        syncPrefsToCloud({ lastStage: stage });
      }
    }

    if (Array.isArray(customProblems) && customProblems.length > 0) {
      quiz.problems = customProblems.map((p, i) => ({
        ...p,
        index: i + 1,
        analysis: p.analysis || MathEngine.analyzeProblem(p),
        reasonLabel: options.isRevenge ? '🛡️ 错题复仇战 · 这次赢回来！' : (p.reasonLabel || ''),
      }));
    } else if (stage === 'daily') {
      const voyage = MathEngine.getDailyVoyageState(state);
      quiz.problems = MathEngine.generateDailyMission(state, voyage.primaryStage, 10);
    } else if (stage === 'adaptive') {
      const activeStudent = ApiClient && ApiClient.getActiveStudent();
      if (activeStudent && ApiClient.isBackendAvailable()) {
        try {
          const res = await ApiClient.fetchAdaptiveSet(activeStudent.id, 10, true);
          quiz.problems = hydrateServerProblems(res.problems || []);
        } catch {
          quiz.problems = MathEngine.generateProblems('weak', 10, { boostWeak: true }, state);
        }
      } else {
        quiz.problems = MathEngine.generateProblems('weak', 10, { boostWeak: true }, state);
      }
    } else {
      quiz.problems = MathEngine.generateProblems(stage, 10, { boostWeak: true }, state);
    }

    quiz.active = true;
    quiz.locked = false;
    quiz.sessionId = `arith_${Date.now().toString(36)}`;
    quiz.missionAttempts = [];
    quiz.idx = 0;
    quiz.input = '';
    quiz.correctCount = 0;
    quiz.wrongIds = [];
    quiz.revengeQueue = [];
    quiz.results = new Array(quiz.problems.length).fill(null);
    quiz.combo = 0;
    quiz.maxCombo = 0;
    quiz.lastOp = '';
    quiz.newlyUnlockedPlanet = null;
    quiz.todayWasDoneBeforeRound = MathEngine.getTodayGoalProgress(state).done;
    quiz.roundStartTime = Date.now();
    $('#quiz-correct-text').textContent = '0';
    updateComboUI();
    showCurrentQuizQuestion();
  }

  function showCurrentQuizQuestion() {
    clearInterval(quiz.qTimerId);
    clearTimeout(quiz.nudgeTimerId);
    clearTimeout(quiz.shakeTimerId);

    const p = quiz.problems[quiz.idx];
    if (!p) {
      finishQuizSession();
      return;
    }

    quiz.locked = false;
    quiz.input = '';
    quiz.vert = { activeSlot: 'ones', ones: '', tens: '', carryOn: false, borrowOn: false };
    quiz.hintLevel = 0;
    quiz.qStartTime = Date.now();
    quiz.firstKeyMs = 0;
    quiz.backspaceCount = 0;
    quiz.currentWrongInputs = [];
    quiz.firstErrorCode = '';
    quiz.firstWrongVal = null;
    quiz.coachOpenAt = 0;
    quiz.coachDwellMs = 0;
    quiz.nudgeTriggered = false;
    quiz.usedReveal = false;

    // 变号微提醒：当上一题与本题主符号相反时（+ ↔ −），让符号轻跳一下防粗心
    const currMainOp = (p.op === '+' || p.op === '-') ? p.op : '';
    const opFlipped = Boolean(quiz.lastOp && currMainOp && quiz.lastOp !== currMainOp);
    quiz.opFlipped = opFlipped;
    quiz.lastOp = currMainOp;

    const reasonPill = $('#quiz-reason-pill');
    if (reasonPill) {
      if (p.reasonLabel) {
        reasonPill.textContent = (p.reasonLabel.startsWith('🛡️') || p.reasonLabel.startsWith('🔄') || p.reasonLabel.startsWith('🚀') || p.reasonLabel.startsWith('🎁'))
          ? p.reasonLabel
          : `🎯 ${p.reasonLabel}`;
        reasonPill.hidden = false;
      } else if (opFlipped) {
        reasonPill.textContent = currMainOp === '-' ? '👀 变「减号 −」啦，看清符号！' : '👀 变「加号 +」啦，看清符号！';
        reasonPill.hidden = false;
      } else {
        reasonPill.hidden = true;
      }
    }

    // 竖式切换按钮仅在两位数题（第 9~12 关）显示
    const canVert = MathEngine.supportsVerticalQuiz(p);
    const vBtn = $('#btn-vertical-toggle');
    if (vBtn) {
      vBtn.hidden = !canVert;
      vBtn.setAttribute('aria-pressed', String(Boolean(canVert && state.verticalMode)));
      const vLabel = $('#vertical-toggle-label');
      if (vLabel) vLabel.textContent = state.verticalMode ? '横式算' : '竖式算';
    }

    // 切换数字键盘 vs 比大小3大键
    const isCompare = p.kind === 'compare';
    $('#quiz-numpad').hidden = isCompare;
    const cmpPad = $('#quiz-compare-pad');
    if (cmpPad) cmpPad.hidden = !isCompare;

    const pct = Math.round((quiz.idx / quiz.problems.length) * 100);
    $('#quiz-progress-fill').style.setProperty('--pct', `${pct}%`);
    syncQuizQuestChest(false);
    const activeQSlot = (quiz.isVoyageLeg1 && !quiz.isRevenge && window.TreasureVault)
      ? (() => {
          const aq = window.TreasureVault.getActiveQuest(state);
          return aq ? window.TreasureVault.SLOT_BY_ID.get(aq.slotId) : null;
        })()
      : null;
    $('#quiz-index-text').textContent = quiz.isRevenge
      ? `复仇 ${quiz.idx + 1} / ${quiz.problems.length}`
      : (activeQSlot
          ? `${activeQSlot.zoneIcon}🔒🔒 ${quiz.idx + 1}/${quiz.problems.length}`
          : (quiz.stage === 'daily' ? `任务 ${quiz.idx + 1} / ${quiz.problems.length}` : `第 ${quiz.idx + 1} / ${quiz.problems.length} 题`));

    const hintBtn = $('#btn-quiz-hint');
    if (hintBtn) hintBtn.classList.remove('is-nudge');
    $('#quiz-hint-box').hidden = true;
    $('#quiz-feedback').textContent = '';
    $('#quiz-feedback').className = 'quiz-feedback';

    updateTimerToggleUI('0.0s');
    renderQuizStars();
    renderQuizPrompt('', false, opFlipped);

    quiz.qTimerId = setInterval(() => {
      if (!state.showQuizTimer) return;
      const sec = (Date.now() - quiz.qStartTime) / 1000;
      $('#quiz-sec-text').textContent = `${sec.toFixed(1)}s`;
    }, 100);

    // 始终温和延时发光提醒（不弹窗打断、不计惩罚）
    const nudgeMs = (MathEngine.STAGE_NUDGE_MS && MathEngine.STAGE_NUDGE_MS[quiz.stage]) || 8500;
    quiz.nudgeTimerId = setTimeout(() => {
      if (quiz.active && !quiz.locked && quiz.hintLevel === 0 && hintBtn) {
        quiz.nudgeTriggered = true;
        hintBtn.classList.add('is-nudge');
      }
    }, nudgeMs);
  }

  function renderQuizPrompt(overrideSlotText = '', isWrongShake = false, opFlipped = false) {
    const p = quiz.problems[quiz.idx];
    if (!p) return;
    const promptRow = $('#quiz-prompt-row');
    const vBoard = $('#quiz-vertical-board');

    if (isVerticalActiveFor(p)) {
      if (promptRow) promptRow.hidden = true;
      if (vBoard) vBoard.hidden = false;
      renderVerticalBoard(overrideSlotText, isWrongShake);
      return;
    }

    if (promptRow) promptRow.hidden = false;
    if (vBoard) vBoard.hidden = true;

    const promptEl = $('#quiz-prompt');
    const slotText = overrideSlotText || quiz.input || '?';
    const shakeCls = isWrongShake ? ' is-wrong-shake' : '';
    const isLong = p.kind === 'chain' || p.kind === 'compare';
    promptEl.classList.toggle('is-long-prompt', isLong);

    if (p.kind === 'make10-blank') {
      promptEl.innerHTML = `${p.a} ${styleOpSpan('+', opFlipped)} <span class="quiz-answer-slot${shakeCls}" id="quiz-answer-slot">${slotText}</span> = 10`;
    } else if (p.kind === 'unknown-add-right') {
      promptEl.innerHTML = `${p.a} ${styleOpSpan('+', opFlipped)} <span class="quiz-answer-slot${shakeCls}" id="quiz-answer-slot">${slotText}</span> = ${p.b}`;
    } else if (p.kind === 'unknown-add-left') {
      promptEl.innerHTML = `<span class="quiz-answer-slot${shakeCls}" id="quiz-answer-slot">${slotText}</span> ${styleOpSpan('+', opFlipped)} ${p.a} = ${p.b}`;
    } else if (p.kind === 'unknown-sub-right') {
      promptEl.innerHTML = `${p.a} ${styleOpSpan('-', opFlipped)} <span class="quiz-answer-slot${shakeCls}" id="quiz-answer-slot">${slotText}</span> = ${p.b}`;
    } else if (p.kind === 'unknown-sub-left') {
      promptEl.innerHTML = `<span class="quiz-answer-slot${shakeCls}" id="quiz-answer-slot">${slotText}</span> ${styleOpSpan('-', opFlipped)} ${p.a} = ${p.b}`;
    } else if (p.kind === 'chain') {
      promptEl.innerHTML = `${p.a} ${styleOpSpan(p.op1, false)} ${p.b} ${styleOpSpan(p.op2, false)} ${p.c} = <span class="quiz-answer-slot${shakeCls}" id="quiz-answer-slot">${slotText}</span>`;
    } else if (p.kind === 'compare') {
      promptEl.innerHTML = `<span class="cmp-prompt-side">${styleExprHTML(p.leftExpr)}</span> <span class="quiz-answer-slot quiz-answer-slot--cmp${shakeCls}" id="quiz-answer-slot">${slotText}</span> <span class="cmp-prompt-side">${styleExprHTML(p.rightExpr)}</span>`;
    } else {
      promptEl.innerHTML = `${p.a} ${styleOpSpan(p.op, opFlipped)} ${p.b} = <span class="quiz-answer-slot${shakeCls}" id="quiz-answer-slot">${slotText}</span>`;
    }
  }

  /* ==================== 算术闯关「🎬 三级温柔扶梯」独立浮层控制器 ==================== */

  let arithCoachData = null;
  let arithCoachRungIdx = 0; // 当前显示的级别索引 0/1/2

  function fitArithDialogLayout() {
    const dlg = $('#arith-help-dialog');
    if (!dlg || !dlg.open) return;
    const content = dlg.querySelector('.comp-help-dialog-content');
    const coachBox = $('#arith-coach-box');
    const canvas = $('#arith-stage-canvas');
    if (!content || !coachBox || !canvas) return;

    const vv = window.visualViewport;
    const vw = Math.round((vv && vv.width) || window.innerWidth || document.documentElement.clientWidth || 390);
    const vh = Math.round((vv && vv.height) || window.innerHeight || document.documentElement.clientHeight || 660);
    const isRow = vw >= 500 && (vh <= 520 || vw / Math.max(vh, 1) >= 1.24);
    dlg.dataset.layout = isRow ? 'row' : 'col';
    dlg.classList.toggle('is-tight', vh <= 580);

    const maxDlgH = Math.max(280, Math.floor(vh * 0.92));
    const maxDlgW = Math.min(Math.floor(vw * 0.94), isRow ? 620 : 520);
    dlg.style.maxBlockSize = `${maxDlgH}px`;
    dlg.style.inlineSize = `${maxDlgW}px`;
    dlg.style.maxInlineSize = `${maxDlgW}px`;
    content.style.maxBlockSize = `${maxDlgH}px`;

    const initialH = isRow
      ? Math.max(104, Math.min(184, maxDlgH - 132))
      : Math.max(96, Math.min(188, Math.floor(maxDlgH * 0.34)));
    canvas.style.blockSize = `${initialH}px`;

    const checkOver = () => Math.max(
      Math.ceil(coachBox.scrollHeight - coachBox.clientHeight),
      Math.ceil(content.scrollHeight - content.clientHeight)
    );
    let over = checkOver();
    if (over > 0) {
      const curH = canvas.getBoundingClientRect().height || initialH;
      const nextH = Math.max(76, Math.floor(curH - over - 4));
      canvas.style.blockSize = `${nextH}px`;
      if (nextH <= 112) dlg.classList.add('is-tight');
      over = checkOver();
      if (over > 0) {
        const curH2 = canvas.getBoundingClientRect().height || nextH;
        canvas.style.blockSize = `${Math.max(66, Math.floor(curH2 - over - 2))}px`;
      }
    } else if (!isRow) {
      const spare = Math.floor(maxDlgH - content.scrollHeight);
      if (spare > 28) {
        const curH = canvas.getBoundingClientRect().height || initialH;
        const growH = Math.min(206, Math.floor(curH + Math.min(spare - 16, 44)));
        if (growH > curH + 4) canvas.style.blockSize = `${growH}px`;
      }
    }
  }

  function renderArithTapBoard(canvasEl, spec) {
    const count = Math.max(0, Number(spec.count) || 0);
    const groupA = Number(spec.groupA) || count;
    const crossed = Number(spec.crossed) || 0;
    let tappedCount = 0;
    const starsHtml = Array.from({ length: count }, (_, i) => {
      const isSecondGroup = i >= groupA;
      return `<button type="button" class="arith-tap-star ${isSecondGroup ? 'is-grp2' : ''}" data-tap-idx="${i}" aria-label="点亮第${i + 1}颗星星">★</button>`;
    }).join('');
    const crossedHtml = Array.from({ length: crossed }, () => '<span class="arith-tap-star is-crossed" aria-hidden="true">✕</span>').join('');
    canvasEl.innerHTML = `
      <div class="arith-tap-wrap">
        <div class="arith-tap-grid">${starsHtml}${crossedHtml}</div>
        <div class="arith-tap-counter" id="arith-tap-counter">${count === 0 ? '一颗不剩，是 0 哦！' : `👆 点星星数数：已点 <strong>0</strong> 颗`}</div>
      </div>
    `;
    canvasEl.querySelectorAll('.arith-tap-star[data-tap-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.classList.contains('is-lit')) return;
        tappedCount += 1;
        btn.classList.add('is-lit');
        btn.textContent = String(tappedCount);
        ReminderKit.playSound('correct', state.soundEnabled, tappedCount);
        const counter = $('#arith-tap-counter');
        if (counter) {
          counter.innerHTML = tappedCount >= count
            ? `🎉 数出来啦！一共 <strong>${tappedCount}</strong> 颗，快回去按数字吧！`
            : `👆 点星星数数：已点 <strong>${tappedCount}</strong> 颗`;
        }
      });
    });
  }

  function renderArithRung() {
    if (!arithCoachData || !arithCoachData.rungs || !arithCoachData.rungs.length) return;
    const rungs = arithCoachData.rungs;
    const unlockedMax = Math.min(rungs.length - 1, Math.max(0, (quiz.hintLevel || 1) - 1));
    arithCoachRungIdx = Math.max(0, Math.min(arithCoachRungIdx, unlockedMax));
    const rung = rungs[arithCoachRungIdx];

    $('#arith-coach-title').textContent = `💡 ${arithCoachData.title}`;
    const mTip = $('#arith-mistake-tip');
    if (mTip) {
      mTip.hidden = !arithCoachData.mistakeHint;
      if (arithCoachData.mistakeHint) mTip.textContent = `🎯 ${arithCoachData.mistakeHint}`;
    }

    const badgeEl = $('#arith-step-badge');
    const dotsEl = $('#arith-step-dots');
    const canvasEl = $('#arith-stage-canvas');
    const capEl = $('#arith-step-caption');
    const magicEl = $('#arith-magic-banner');
    const choiceWrap = $('#arith-step-choice');
    const escBtn = $('#btn-arith-escalate');
    const okBtn = $('#btn-arith-help-ok');

    if (badgeEl) badgeEl.textContent = `${rung.badge}（${arithCoachRungIdx + 1}/${rungs.length}）`;
    if (dotsEl) {
      dotsEl.innerHTML = rungs.map((_, i) => {
        const locked = i > unlockedMax;
        const cls = i === arithCoachRungIdx ? 'is-active' : (i < arithCoachRungIdx ? 'is-done' : (locked ? 'is-locked' : ''));
        return `<button type="button" class="coach-dot ${cls}" data-arith-jump="${i}" ${locked ? 'disabled' : ''} aria-label="第 ${i + 1} 级帮助"></button>`;
      }).join('');
    }

    if (canvasEl) {
      canvasEl.innerHTML = '';
      void canvasEl.offsetWidth;
      if (rung.tapCount) {
        renderArithTapBoard(canvasEl, rung.tapCount);
      } else {
        canvasEl.innerHTML = rung.stageHtml || '';
      }
    }
    if (capEl) capEl.innerHTML = rung.caption || '';

    if (magicEl) {
      if (rung.isReveal) {
        magicEl.hidden = false;
        magicEl.className = 'coach-magic-banner is-reveal';
        const totalQ = quiz.problems.length || 10;
        magicEl.textContent = `✨ 看懂答案啦！回去亲手按出 ${rung.revealVal} 记住它（本题看了答案不算在 ${totalQ} 题里，马上换 1 道新题让你自己赢星星！）`;
      } else {
        magicEl.hidden = true;
      }
    }

    const theaterEl = $('#arith-theater');
    const hasChoice = Boolean(rung.choice && Array.isArray(rung.choice.options));
    if (theaterEl) theaterEl.classList.toggle('has-choice', hasChoice);
    if (choiceWrap) {
      if (hasChoice) {
        choiceWrap.hidden = false;
        $('#arith-choice-prompt').textContent = rung.choice.prompt || '';
        const fb = $('#arith-choice-fb');
        fb.textContent = '';
        fb.className = 'coach-choice-fb';
        const btnsWrap = $('#arith-choice-btns');
        btnsWrap.innerHTML = rung.choice.options.map((opt, idx) =>
          `<button type="button" class="btn btn-sm coach-choice-btn" data-aopt-idx="${idx}">${opt.label}</button>`
        ).join('');
        btnsWrap.querySelectorAll('.coach-choice-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const opt = rung.choice.options[Number(btn.dataset.aoptIdx)];
            if (!opt) return;
            if (opt.ok) {
              ReminderKit.playSound('match', state.soundEnabled);
              btn.classList.add('is-ok');
              btnsWrap.querySelectorAll('button').forEach((b) => { b.disabled = true; });
              fb.textContent = rung.choice.okMsg || '答对啦 ✨';
              fb.className = 'coach-choice-fb is-ok';
              fitArithDialogLayout();
            } else {
              ReminderKit.playSound('wrong', state.soundEnabled);
              btn.classList.add('is-err');
              btn.disabled = true;
              fb.textContent = rung.choice.wrongMsg || '再想一下下哦～';
              fb.className = 'coach-choice-fb is-err';
              fitArithDialogLayout();
            }
          });
        });
      } else {
        choiceWrap.hidden = true;
      }
    }

    if (escBtn) {
      if (quiz.hintLevel < 2) {
        escBtn.textContent = '🤔 还是不会，再帮我一下';
        escBtn.className = 'btn btn-sm coach-escalate-btn is-tier1';
      } else if (quiz.hintLevel < 3) {
        escBtn.textContent = '👀 还是不会，直接看答案';
        escBtn.className = 'btn btn-sm coach-escalate-btn is-tier2';
      } else if (arithCoachRungIdx === rungs.length - 1) {
        escBtn.textContent = '↺ 回去看第 1 步动画';
        escBtn.className = 'btn btn-sm btn-secondary coach-escalate-btn';
      } else {
        escBtn.textContent = '✨ 查看答案揭晓';
        escBtn.className = 'btn btn-sm coach-escalate-btn is-tier2';
      }
    }
    if (okBtn) {
      okBtn.textContent = quiz.hintLevel >= 3 ? '👌 我懂了，去按出答案' : '👌 我会啦，去按数字';
    }

    fitArithDialogLayout();
    requestAnimationFrame(fitArithDialogLayout);
  }

  function escalateArithRung() {
    if (!arithCoachData) return;
    if (quiz.hintLevel < 2) {
      quiz.hintLevel = 2;
      arithCoachRungIdx = 1;
      ReminderKit.playSound('match', state.soundEnabled);
    } else if (quiz.hintLevel < 3) {
      quiz.hintLevel = 3;
      quiz.usedReveal = true;
      arithCoachRungIdx = 2;
      ReminderKit.playSound('tap', state.soundEnabled);
    } else {
      arithCoachRungIdx = arithCoachRungIdx === 2 ? 0 : 2;
      ReminderKit.playSound('tap-back', state.soundEnabled);
    }
    renderArithRung();
  }

  function revealQuizHint(forceLevel) {
    const p = quiz.problems[quiz.idx];
    if (!p) return;
    $('#btn-quiz-hint')?.classList.remove('is-nudge');
    quiz.hintLevel = forceLevel ? Math.max(quiz.hintLevel, forceLevel) : Math.max(quiz.hintLevel, 1);
    if (quiz.hintLevel >= 3) quiz.usedReveal = true;

    // 永远保持旧内联提示框隐藏，改用纯净「三级温柔扶梯」独立动画弹窗，绝不挤压算式与数字键盘！
    const hintBox = $('#quiz-hint-box');
    if (hintBox) hintBox.hidden = true;

    if (window.CoachStage && typeof window.CoachStage.buildArithCoach === 'function') {
      arithCoachData = window.CoachStage.buildArithCoach(p, quiz.firstWrongVal);
      arithCoachRungIdx = Math.min(2, Math.max(0, quiz.hintLevel - 1));

      const secBtn = $('#btn-arith-secret');
      if (secBtn && MathEngine.recommendSecretForProblem) {
        const rec = MathEngine.recommendSecretForProblem(p);
        if (rec) {
          secBtn.hidden = false;
          secBtn.dataset.secretId = rec.id;
          secBtn.textContent = `🪄 秘籍`;
        } else {
          secBtn.hidden = true;
        }
      }

      const dlg = $('#arith-help-dialog');
      if (dlg && !dlg.open) {
        quiz.coachOpenAt = Date.now();
        dlg.showModal();
      }
      renderArithRung();
    }
  }

  function evaluateQuizSubmission(rawVal) {
    if (!quiz.active || quiz.locked) return;
    const p = quiz.problems[quiz.idx];
    if (!p || rawVal === '' || rawVal === null || rawVal === undefined) return;

    flushArithCoachDwell();
    const elapsedMs = Date.now() - quiz.qStartTime;
    const fb = $('#quiz-feedback');
    const isCompare = p.kind === 'compare';
    const isRight = isCompare ? (String(rawVal) === p.ansSymbol) : (Number(rawVal) === p.ans);

    if (isRight) {
      quiz.locked = true;
      clearInterval(quiz.qTimerId);
      clearTimeout(quiz.nudgeTimerId);
      clearTimeout(quiz.shakeTimerId);
      $('#btn-quiz-hint')?.classList.remove('is-nudge');

      if (isCompare) {
        renderQuizPrompt(String(rawVal), false, false);
      }

      const revealed = Boolean(quiz.usedReveal || quiz.hintLevel >= 3);
      const isFirstTry = !quiz.wrongIds.includes(p.id) && !revealed;
      const isGold = isFirstTry && quiz.hintLevel === 0;
      const inputMode = isCompare ? 'compare' : (isVerticalActiveFor(p) ? 'vert' : 'horiz');
      const vertMarkUsed = Boolean(inputMode === 'vert' && (quiz.vert.carryOn || quiz.vert.borrowOn));
      const coachDwellMs = Math.max(0, quiz.coachDwellMs || 0);

      // 每题如实记录 1 次本地与云端学情（看答案也会如实标为薄弱，但不计入今日完成数与本轮进度）
      MathEngine.recordAnswer(
        state,
        p.id,
        isFirstTry,
        elapsedMs,
        {
          a: p.a,
          b: p.b,
          op: p.op,
          ans: p.ans,
          kind: p.kind || 'normal',
          stage: quiz.stage || 'carry20',
          firstKeyMs: quiz.firstKeyMs || elapsedMs,
          coachDwellMs,
          backspaceCount: quiz.backspaceCount,
          hintLevel: quiz.hintLevel,
          nudgeTriggered: quiz.nudgeTriggered,
          opFlipped: quiz.opFlipped,
          inputMode,
          vertMarkUsed,
          revealedAnswer: revealed,
          wrongInputs: quiz.currentWrongInputs,
          source: quiz.isRevenge ? 'revenge' : 'online',
          qIndex: quiz.idx + 1,
          errorCode: isFirstTry ? '' : quiz.firstErrorCode,
          wrongVal: isFirstTry ? null : quiz.firstWrongVal,
        }
      );

      const activeStudent = ApiClient && ApiClient.getActiveStudent();
      if (quiz.isVoyageLeg1 && !quiz.isRevenge) {
        if (!Array.isArray(quiz.missionAttempts)) quiz.missionAttempts = [];
        const rawNetMs = coachDwellMs > 0 && elapsedMs > coachDwellMs ? (elapsedMs - coachDwellMs) : elapsedMs;
        quiz.missionAttempts.push({
          factId: p.id,
          label: formatProblemShortLabel(p),
          ok: isFirstTry,
          netMs: Math.min(30000, Math.max(400, rawNetMs)),
          totalMs: Math.min(60000, Math.max(400, elapsedMs)),
          wrongInputs: (quiz.currentWrongInputs || []).slice(0, 4),
          hintLevel: quiz.hintLevel || 0,
          revealed: Boolean(revealed),
        });
      }
      if (activeStudent) {
        ApiClient.logAttempt(activeStudent.id, {
          fact_id: p.id,
          a: p.a,
          b: p.b,
          op: p.op,
          ans: p.ans,
          kind: p.kind || 'normal',
          stage: quiz.stage || 'carry20',
          is_correct: isFirstTry,
          first_key_ms: Math.min(180000, quiz.firstKeyMs || elapsedMs),
          total_ms: Math.min(300000, elapsedMs),
          coach_dwell_ms: Math.min(300000, coachDwellMs),
          backspace_count: quiz.backspaceCount,
          hint_level: quiz.hintLevel,
          nudge_triggered: Boolean(quiz.nudgeTriggered),
          op_flipped: Boolean(quiz.opFlipped),
          input_mode: inputMode,
          vert_mark_used: vertMarkUsed,
          revealed_answer: revealed,
          session_id: quiz.sessionId,
          q_index: quiz.idx + 1,
          wrong_inputs: quiz.currentWrongInputs,
          source: quiz.isRevenge ? 'revenge' : 'online',
          date_str: MathEngine.getTodayStr(),
        }).catch(() => {});
      }
      updateHeaderStats();
      renderHeatmap();

      // 直接看答案的题：不计入本轮 10 题进度、不加星星、不推进题号，自动换一道同款新题补上！
      if (revealed) {
        quiz.combo = 0;
        if (!quiz.revengeQueue.some((item) => item.id === p.id)) {
          quiz.revengeQueue.push(p);
        }
        updateComboUI();
        renderQuizStars();
        const totalQ = quiz.problems.length || 10;
        fb.className = 'quiz-feedback is-good';
        fb.textContent = `👀 巩固好啦！这题看过答案不算在 ${totalQ} 题里（进度保持 ${quiz.idx}/${totalQ}），换一道新题拿下它！`;
        ReminderKit.playSound('match', state.soundEnabled);

        setTimeout(() => {
          const fresh = buildReplacementQuizProblem(p, quiz.stage);
          if (fresh) {
            quiz.problems[quiz.idx] = fresh;
          } else if (quiz.problems.length - quiz.idx > 1) {
            const [moved] = quiz.problems.splice(quiz.idx, 1);
            quiz.problems.push(moved);
          }
          showCurrentQuizQuestion();
        }, 1050);
        return;
      }

      if (isFirstTry) {
        quiz.correctCount += 1;
        $('#quiz-correct-text').textContent = String(quiz.correctCount);
      }
      quiz.results[quiz.idx] = isGold ? 'gold' : 'silver';

      if (isGold || p.isWarmup) {
        if (isGold) {
          quiz.combo += 1;
          quiz.maxCombo = Math.max(quiz.maxCombo, quiz.combo);
        } else {
          quiz.combo = 0;
        }
        const beforePlanet = MathEngine.getPlanetProgress(state.totalGoldStars || 0).current.id;
        const bonus = p.isWarmup ? 2 : 1;
        state.totalGoldStars = (state.totalGoldStars || 0) + bonus;
        const prefsToSync = { totalGoldStars: state.totalGoldStars };
        if (p.isWarmup) {
          state.lastWarmupDate = MathEngine.getTodayStr();
          prefsToSync.lastWarmupDate = state.lastWarmupDate;
        }
        const afterProg = MathEngine.getPlanetProgress(state.totalGoldStars);
        if (afterProg.current.id !== beforePlanet) {
          quiz.newlyUnlockedPlanet = afterProg.current;
        }
        updatePlanetUI();
        syncPrefsToCloud(prefsToSync);
      } else {
        quiz.combo = 0;
        if (!quiz.revengeQueue.some((item) => item.id === p.id)) {
          quiz.revengeQueue.push(p);
        }
      }
      updateComboUI();
      renderQuizStars();
      syncQuizQuestChest(true);

      const netSec = (Math.max(350, elapsedMs - coachDwellMs) / 1000).toFixed(1);
      const isComboMilestone = isGold && (quiz.combo === 3 || quiz.combo === 5 || quiz.combo === 8);
      let praise = '';
      if (p.isWarmup) {
        praise = '🎁 点火成功！白送 +2 颗启动金星，出发啦！';
      } else if (isComboMilestone) {
        praise = `🔥 ${quiz.combo} 连击达成！小飞船全速冲刺！`;
      } else if (isGold) {
        const pool = Math.max(350, elapsedMs - coachDwellMs) <= 3200 ? PRAISE_GOLD_FAST : PRAISE_GOLD;
        praise = pool[Math.floor(Math.random() * pool.length)];
      } else {
        praise = PRAISE_SILVER[Math.floor(Math.random() * PRAISE_SILVER.length)];
      }
      fb.className = 'quiz-feedback is-good';
      fb.textContent = state.showQuizTimer ? `${praise}（${netSec}秒）` : praise;
      triggerStarBurst(isComboMilestone);
      if (isComboMilestone) {
        ReminderKit.playSound('combo', state.soundEnabled);
      } else {
        ReminderKit.playSound('correct', state.soundEnabled, quiz.combo);
      }

      setTimeout(() => {
        quiz.idx += 1;
        showCurrentQuizQuestion();
      }, 720);
    } else {
      // 答错：短锁 420ms 让错数抖动闪现，再清空并给出精准一句话错因反馈
      quiz.locked = true;
      quiz.combo = 0;
      updateComboUI();

      const wrongDisplay = String(rawVal);
      const diag = MathEngine.diagnoseWrongInput(p, rawVal);
      quiz.currentWrongInputs.push(isCompare ? wrongDisplay : Number(rawVal));
      if (!quiz.wrongIds.includes(p.id)) {
        quiz.wrongIds.push(p.id);
        quiz.firstErrorCode = diag.code;
        quiz.firstWrongVal = isCompare ? wrongDisplay : Number(rawVal);
      }
      if (!quiz.revengeQueue.some((item) => item.id === p.id)) {
        quiz.revengeQueue.push(p);
      }

      renderQuizPrompt(wrongDisplay, true, false);
      fb.className = 'quiz-feedback is-oops';
      fb.textContent = `刚才填了「${wrongDisplay}」· ${diag.message}`;
      $('#btn-quiz-hint')?.classList.add('is-nudge');
      // 第 1 次按错只轻推「💡 小提示」不强制弹窗（防手滑）；连续错 2 次自动温柔弹出第 1 级动画帮手！
      if (quiz.currentWrongInputs.length >= 2) {
        setTimeout(() => revealQuizHint(1), 430);
      }
      ReminderKit.playSound('wrong', state.soundEnabled);

      clearTimeout(quiz.shakeTimerId);
      quiz.shakeTimerId = setTimeout(() => {
        quiz.input = '';
        quiz.vert = { ...quiz.vert, activeSlot: 'ones', ones: '', tens: '' };
        quiz.locked = false;
        renderQuizPrompt('', false, false);
      }, 420);
    }
  }

  function submitQuizAnswer() {
    if (!quiz.active || quiz.locked) return;
    const p = quiz.problems[quiz.idx];
    if (!p || p.kind === 'compare') return;
    const valStr = isVerticalActiveFor(p) ? getVerticalInputStr() : quiz.input;
    if (valStr === '') return;
    evaluateQuizSubmission(valStr);
  }

  function submitCompareAnswer(sym) {
    if (!quiz.active || quiz.locked) return;
    const p = quiz.problems[quiz.idx];
    if (!p || p.kind !== 'compare') return;
    if (quiz.firstKeyMs === 0) {
      quiz.firstKeyMs = Date.now() - quiz.qStartTime;
    }
    ReminderKit.playSound('tap', state.soundEnabled);
    evaluateQuizSubmission(sym);
  }

  function handleNumpadKey(key) {
    if (quiz.locked || !quiz.active) return;
    const p = quiz.problems[quiz.idx];
    if (!p || p.kind === 'compare') return;

    // 竖式对齐输入模式：默认先填个位，再自动切到十位！
    if (isVerticalActiveFor(p)) {
      if (key === 'enter') {
        submitQuizAnswer();
        return;
      }
      if (key === 'backspace') {
        quiz.backspaceCount += 1;
        if (quiz.vert.activeSlot === 'tens') {
          if (quiz.vert.tens !== '') {
            quiz.vert.tens = '';
          } else {
            quiz.vert.activeSlot = 'ones';
            quiz.vert.ones = '';
          }
        } else {
          quiz.vert.ones = '';
        }
        ReminderKit.playSound('tap-back', state.soundEnabled);
        renderVerticalBoard();
        return;
      }
      if (/^\d$/.test(key)) {
        if (quiz.firstKeyMs === 0) {
          quiz.firstKeyMs = Date.now() - quiz.qStartTime;
        }
        if (quiz.vert.activeSlot === 'ones') {
          quiz.vert.ones = key;
          quiz.vert.activeSlot = 'tens';
        } else {
          quiz.vert.tens = key;
        }
        ReminderKit.playSound('tap', state.soundEnabled);
        renderVerticalBoard();
      }
      return;
    }

    if (key === 'backspace') {
      if (quiz.input.length > 0) {
        quiz.backspaceCount += 1;
        quiz.input = quiz.input.slice(0, -1);
        ReminderKit.playSound('tap-back', state.soundEnabled);
        renderQuizPrompt();
      }
      return;
    }
    if (key === 'enter') {
      submitQuizAnswer();
      return;
    }
    const maxDigits = MathEngine.getMaxInputDigits(p);
    if (/^\d$/.test(key) && quiz.input.length < maxDigits) {
      if (quiz.firstKeyMs === 0) {
        quiz.firstKeyMs = Date.now() - quiz.qStartTime;
      }
      quiz.input += key;
      ReminderKit.playSound('tap', state.soundEnabled);
      renderQuizPrompt();
    }
  }

  async function finishQuizSession() {
    quiz.active = false;
    quiz.locked = false;
    clearInterval(quiz.qTimerId);
    clearTimeout(quiz.nudgeTimerId);
    clearTimeout(quiz.shakeTimerId);
    $('#quiz-progress-fill').style.setProperty('--pct', '100%');
    $('#quiz-index-text').textContent = quiz.isRevenge ? '复仇通关！' : '本轮全通关！';
    renderQuizStars();
    triggerStarBurst(true);
    ReminderKit.playSound('celebrate', state.soundEnabled);

    const total = quiz.problems.length;
    const goldCount = quiz.results.filter((r) => r === 'gold').length;
    const silverCount = quiz.results.filter((r) => r === 'silver').length;
    const roundSec = Math.max(1, Math.round((Date.now() - quiz.roundStartTime) / 1000));

    // 检测是否刷新个人最快满金星纪录
    let isNewPB = false;
    if (!quiz.isRevenge && goldCount === total && total >= 10) {
      if (!state.bestRoundSec) state.bestRoundSec = {};
      const prevBest = state.bestRoundSec[quiz.stage];
      if (!prevBest || roundSec < prevBest) {
        state.bestRoundSec[quiz.stage] = roundSec;
        MathEngine.saveState(state);
        syncPrefsToCloud({ bestRoundSec: state.bestRoundSec });
        isNewPB = Boolean(prevBest);
      }
    }

    const planetBannerHtml = quiz.newlyUnlockedPlanet
      ? `<div class="planet-unlock-banner">🎉 恭喜抵达新星球 <strong>${quiz.newlyUnlockedPlanet.icon} ${quiz.newlyUnlockedPlanet.name}</strong>！已解锁新飞船 <strong>${quiz.newlyUnlockedPlanet.ship} ${quiz.newlyUnlockedPlanet.shipName}</strong>！</div>`
      : '';

    // 若本轮是「🚀 今日星际航程 · 第 1 站（10 题能源充能）」，半路锁存第 1 把锁，并全自动过场跳入第 2 站（5 关综合）！
    if (quiz.isVoyageLeg1 && !quiz.isRevenge) {
      MathEngine.markVoyageLegDone(state, 'leg1', goldCount);
      const voyageNow = MathEngine.getDailyVoyageState(state);
      const leg1Summary = buildLeg1MissionSummary(quiz.missionAttempts, roundSec, goldCount);
      const leg1Rec = MathEngine.recordDailyMissionLeg1(state, {
        stage: voyageNow.primaryStage,
        stageName: voyageNow.stageShortName,
        themeName: voyageNow.theme ? voyageNow.theme.leg1Name : '',
        startedAt: quiz.roundStartTime || Date.now(),
        completedAt: Date.now(),
        leg1: leg1Summary,
      });
      if (leg1Rec) {
        selectedParentMissionId = leg1Rec.id;
        syncDailyMissionToCloud(leg1Rec);
      }
      if (window.TreasureVault) {
        window.TreasureVault.markQuestLegDone(state, 'leg1');
        MathEngine.saveState(state);
        syncPrefsToCloud({ treasureBox: state.treasureBox });
      }
      renderHomeView(false);
      const voyage = voyageNow;
      const q = window.TreasureVault ? window.TreasureVault.getActiveQuest(state) : null;
      const slot = q && window.TreasureVault.SLOT_BY_ID.get(q.slotId);
      const chestLabel = slot ? `${slot.zoneIcon} ${slot.zoneShort}宝箱` : '星际宝箱';
      await playAutoWarp('🔓', '⚡ 第 1 把锁打开啦！', `再闯 5 关综合，解锁「${chestLabel}」！`, 1350);
      if (compHubApi) {
        switchTab('comprehensive');
        compHubApi.startDailyVoyage('standard', voyage.bonusModule);
      } else {
        switchTab('home');
      }
      return;
    }

    const justFinishedToday = !quiz.todayWasDoneBeforeRound && MathEngine.getTodayGoalProgress(state).done;
    const todayBannerHtml = justFinishedToday
      ? `<div class="today-done-banner">🎉 <strong>今日 5 分钟任务大功告成！</strong>已点亮今天的星际贴纸（连续 <strong>${MathEngine.getStreakDays(state)}</strong> 天），可以休息保护眼睛，明天再来给飞船充能哦！</div>`
      : '';

    const statsHtml = `
      ${todayBannerHtml}
      ${planetBannerHtml}
      <div class="battle-stats-grid">
        <div class="battle-stat is-gold"><strong>⭐ ${goldCount} / ${total}</strong><span>纯金星</span></div>
        <div class="battle-stat is-combo"><strong>🔥 ${quiz.maxCombo}</strong><span>最高连击</span></div>
        <div class="battle-stat is-time"><strong>⏱️ ${roundSec}秒</strong><span>${isNewPB ? '🏆 刷新纪录！' : '本轮用时'}</span></div>
      </div>
    `;

    let title = '';
    let copyHtml = '';
    let buttons = [];

    if (quiz.isRevenge) {
      if (quiz.revengeQueue.length === 0) {
        title = '🏆 复仇大获全胜！错题小怪兽全消灭啦！';
        copyHtml = `${statsHtml}<p>刚才卡壳的题现在全都一次拿下纯金星！你的飞船又变强啦 🚀</p>`;
        buttons = [{ label: '⚡ 继续新一轮闯关', value: 'again', cls: 'btn btn-primary', autofocus: true }];
      } else {
        title = `🛡️ 消灭了一部分！还剩 ${quiz.revengeQueue.length} 只小怪兽`;
        copyHtml = `${statsHtml}<p>趁热打铁，把剩下的 <strong>${quiz.revengeQueue.length}</strong> 道题再赢回来吧！</p>`;
        buttons = [
          { label: '⚡ 换一组新题', value: 'again', cls: 'btn btn-secondary' },
          { label: `🛡️ 继续消灭这 ${quiz.revengeQueue.length} 题！`, value: 'revenge', cls: 'btn btn-primary', autofocus: true },
        ];
      }
    } else if (quiz.revengeQueue.length > 0) {
      title = `🚀 降落成功！获得 ${goldCount} 颗金星${silverCount ? ` + ${silverCount} 颗加油星` : ''}`;
      copyHtml = `${statsHtml}<p>有 <strong>${quiz.revengeQueue.length}</strong> 道题刚才不够稳，趁热打铁把它们赢回纯金星吧！</p>`;
      buttons = [
        { label: '⚡ 再来一组新题', value: 'again', cls: 'btn btn-secondary' },
        { label: `🛡️ 把这 ${quiz.revengeQueue.length} 题赢回来！`, value: 'revenge', cls: 'btn btn-primary', autofocus: true },
      ];
    } else {
      title = isNewPB ? '🏆 满星新纪录！10 颗纯金星！' : '🌟 满星通关！10 颗纯金星！';
      copyHtml = `${statsHtml}<p>一题都没粗心，连续打卡已达 <strong>${MathEngine.getStreakDays(state)}</strong> 天！</p>`;
      const stageOrder = MathEngine.STAGE_ORDER || [];
      const currIdx = stageOrder.indexOf(quiz.stage);
      const hasNextStage = currIdx >= 0 && currIdx < stageOrder.length - 1;
      buttons = hasNextStage
        ? [
            { label: '🪐 去太空舱看贴纸', value: 'cabin', cls: 'btn btn-secondary' },
            { label: '🚀 挑战下一关', value: 'next-stage', cls: 'btn btn-accent' },
            { label: '⚡ 再刷一组', value: 'again', cls: 'btn btn-primary', autofocus: true },
          ]
        : [
            { label: '🪐 去太空舱看贴纸', value: 'cabin', cls: 'btn btn-secondary' },
            { label: '⚡ 再来一组', value: 'again', cls: 'btn btn-primary', autofocus: true },
          ];
    }

    const revengeCopy = quiz.revengeQueue.slice();
    const choice = await openModal({ title, html: copyHtml, buttons });

    if (choice === 'revenge' && revengeCopy.length > 0) {
      startQuizSession(revengeCopy, { isRevenge: true });
    } else if (choice === 'cabin') {
      switchTab('cabin');
    } else if (choice === 'next-stage') {
      const stageOrder = MathEngine.STAGE_ORDER || [];
      const currStage = quiz.stage === 'daily' ? (state.lastStage || 'carry20') : quiz.stage;
      const nextStage = stageOrder[stageOrder.indexOf(currStage) + 1];
      if (nextStage) {
        $('#quiz-stage-select').value = nextStage;
      }
      startQuizSession();
    } else if (choice === 'again') {
      startQuizSession();
    } else {
      switchTab('home');
    }
  }

  /* ---------- 双热力图（36道进位加法 + 36道退位减法） ---------- */
  function renderHeatmap() {
    const grid = $('#heatmap-grid');
    if (!grid) return;
    grid.innerHTML = '';

    const isBorrow = heatmapMode === 'borrow';
    const facts = isBorrow ? MathEngine.CORE_BORROW_FACTS : MathEngine.CORE_CARRY_FACTS;

    const titleEl = $('#heatmap-title');
    const descEl = $('#heatmap-desc');
    if (titleEl) {
      titleEl.textContent = isBorrow
        ? '❄️ 36道核心退位减法熟练度热力图（13−8、15−7 等）'
        : '🔥 36道核心进位加法熟练度热力图（5+8、6+7 等）';
    }
    if (descEl) {
      descEl.innerHTML = isBorrow
        ? '覆盖全部「十几减一位数、差小于 10」的核心退位减法。<strong>点击任意格子</strong>可手动标红「重点加强 🔴」，实时同步到云端！'
        : '覆盖全部「两个一位数相加得 11~18」的核心进位题。<strong>点击任意格子</strong>可手动标红「重点加强 🔴」，实时同步到云端并一键生成打印卷！';
    }
    $$('#heatmap-mode-tabs [data-hm-mode]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.hmMode === heatmapMode);
    });

    let mastered = 0;
    let slow = 0;
    let weak = 0;

    for (const f of facts) {
      const stat = state.stats[f.id];
      const status = MathEngine.getFactStatus(stat);
      if (status === 'mastered') mastered++;
      else if (status === 'slow') slow++;
      else if (status === 'weak') weak++;

      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `hm-cell hm-cell--${status}`;
      cell.dataset.factId = f.id;

      let subText = '未测';
      if (stat && stat.manualMark === 'weak') subText = '重点标红';
      else if (stat && stat.manualMark === 'mastered') subText = '已熟';
      else if (stat && stat.attempts > 0) {
        const avg = (stat.totalMs / stat.attempts / 1000).toFixed(1);
        subText = `${avg}s`;
      }

      const opDisplay = f.op === '-' ? '−' : '+';
      cell.innerHTML = `<strong>${f.a}${opDisplay}${f.b}</strong><small>${subText}</small>`;
      cell.setAttribute('aria-label', `${f.a}${f.op === '-' ? '减' : '加'}${f.b}等于${f.ans}，当前状态：${subText}，点击切换重点标记`);
      grid.appendChild(cell);
    }

    const total = facts.length;
    const modeName = isBorrow ? '36道核心退位减法' : '36道核心进位加法';
    $('#heatmap-summary').innerHTML =
      `${modeName}掌握进度：🟢 熟练 <strong>${mastered}</strong> · 🟡 偏慢 <strong>${slow}</strong> · 🔴 重点加强 <strong>${weak}</strong> · ⚪ 未测 <strong>${total - mastered - slow - weak}</strong>`;
  }

  function toggleHeatmapFact(factId) {
    const prev = state.stats[factId] || {
      attempts: 0,
      correct: 0,
      wrong: 0,
      totalMs: 0,
      lastSeen: 0,
      manualMark: '',
    };
    const currStatus = MathEngine.getFactStatus(prev);
    // 循环切换：非weak -> 标红weak；weak -> 标绿mastered；mastered -> 清空手动标记
    if (currStatus !== 'weak') {
      prev.manualMark = 'weak';
    } else {
      prev.manualMark = 'mastered';
    }
    state.stats[factId] = prev;
    MathEngine.saveState(state);
    const activeStudent = ApiClient && ApiClient.getActiveStudent();
    if (activeStudent && ApiClient.isBackendAvailable()) {
      const m = factId.match(/^(\d+)([+-])(\d+)$/);
      if (m) {
        const a = Number(m[1]);
        const op = m[2];
        const b = Number(m[3]);
        ApiClient.markFact(activeStudent.id, {
          fact_id: factId,
          a,
          b,
          op,
          ans: op === '+' ? a + b : a - b,
          kind: 'normal',
          manual_mark: prev.manualMark,
        }).catch(() => {});
      }
    }
    updateHeaderStats();
    renderHeatmap();
  }

  /* ==================== 视图 4：云端学情诊断 & 快慢题型分析 & 举一反三 ==================== */

  let lastDiagnosisReport = null;
  let diagSpeedDomain = 'all'; // 'all' | 'arith' | 'comp'
  let diagCompModFilter = 'all'; // 'all' | 'num' | 'space' | 'logic' | 'apply'
  let diagNotableTab = 'arith'; // 'arith' | 'comp'

  const LOCAL_COMP_KIND_NAMES = {
    clockRead: ['num', '认识钟表'], abacusOrSticks: ['num', '计数器写数'], calcReason: ['num', '算理图解'],
    numberLineMaster: ['num', '数轴位置'], compareClassify: ['num', '分类比大小'], compareRows: ['num', '一一对应比多少'],
    maxFillBlank: ['num', '最大能填几'], coinCount: ['num', '元角与找零'],
    cubeCount: ['space', '3D积木数数'], cubeMissing: ['space', '拼大正方体'], solidCombine: ['space', '立体图形拼组'],
    grid3x3Tap: ['space', '九宫格方位'], solidFeature: ['space', '立体特征想象'], flatCountPic: ['space', '数平面图形'],
    solidSeq: ['logic', '图形周期规律'], symbolReplace: ['logic', '图形代换'], intervalGrowth: ['logic', '数列递增规律'],
    mindLogic: ['logic', '生活逻辑推理'], equalReverse: ['logic', '同样多反推'], scaleWeight: ['logic', '天平轻重推理'],
    dotPattern: ['logic', '点阵找规律'],
    bracePict: ['apply', '大括号列式'], onePicThreeEq: ['apply', '一图三式'], strategyPick: ['apply', '图文选算式'],
    linearPosStory: ['apply', '位置移位应用'], queueStory: ['apply', '排队问题'], cubeWordSub: ['apply', '积木减法应用'],
    storyReverseOrMove: ['apply', '求原来/移多补少'],
  };

  const LOCAL_SUB_SKILL_META = {
    make10_friends: ['make10', '凑十好朋友'], within10_add: ['within10', '10以内加法'], within10_sub: ['within10', '10以内减法'],
    carry_9: ['carry20', '9加几'], carry_8: ['carry20', '8加几'], carry_7: ['carry20', '7加几'], carry_6: ['carry20', '6加几'],
    borrow_20: ['borrow20', '20以内退位减'], unknown_add: ['unknown20', '填空求加数'], unknown_sub_right: ['unknown20', '填空求减数'],
    unknown_sub_left: ['unknown20', '填空求被减数'], chain_add: ['chain20', '20以内连加'], chain_sub: ['chain20', '20以内连减'],
    chain_mix: ['chain20', '加减混合连算'], compare_20: ['compare20', '算式比大小'], within100_1d: ['within100_1d', '两位±一位进退'],
    within100_basic: ['within100_basic', '100以内基础'], carry_100: ['carry100', '两位数进位加'], borrow_100: ['borrow100', '两位数退位减'],
  };

  function calcMedian(arr) {
    if (!arr || !arr.length) return null;
    const s = arr.slice().sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  function inferLocalSubSkill(log) {
    const kind = log.kind || 'normal';
    const a = Number(log.a || 0);
    const b = Number(log.b || 0);
    const op = String(log.op || '+');
    if (kind === 'unknown-add-right' || kind === 'unknown-add-left') return 'unknown_add';
    if (kind === 'unknown-sub-right') return 'unknown_sub_right';
    if (kind === 'unknown-sub-left') return 'unknown_sub_left';
    if (kind === 'chain') {
      if (op === '++') return 'chain_add';
      if (op === '--') return 'chain_sub';
      return 'chain_mix';
    }
    if (kind === 'compare' || op === 'cmp') return 'compare_20';
    if (kind === 'make10-blank' || (op === '-' && a === 10)) return 'make10_friends';
    if (op === '+' && a + b <= 10) return 'within10_add';
    if (op === '-' && a <= 10) return 'within10_sub';
    if (op === '+' && a < 10 && b < 10 && a + b > 10) {
      const big = Math.max(a, b);
      return big === 9 ? 'carry_9' : (big === 8 ? 'carry_8' : (big === 7 ? 'carry_7' : 'carry_6'));
    }
    if (op === '-' && a > 10 && b < 10 && a - b < 10) return 'borrow_20';
    if ((op === '+' && a >= 10 && b < 10 && (a % 10) + b >= 10) || (op === '-' && a >= 20 && b < 10 && (a % 10) < b)) return 'within100_1d';
    if (op === '+' && (a >= 10 || b >= 10)) return (a % 10) + (b % 10) >= 10 ? 'carry_100' : 'within100_basic';
    if (op === '-' && a >= 20) return (a % 10) < (b % 10) ? 'borrow_100' : 'within100_basic';
    return op === '+' ? 'within10_add' : 'within10_sub';
  }

  function buildLocalDiagnosisFallback() {
    const weakList = MathEngine.getWeakAndSlowFacts(state);
    let totalAttempts = 0;
    let totalCorrect = 0;
    let totalMs = 0;
    let masteredCarry = 0;
    let masteredBorrow = 0;

    for (const f of MathEngine.CORE_CARRY_FACTS) {
      if (MathEngine.getFactStatus(state.stats[f.id]) === 'mastered') masteredCarry++;
    }
    for (const f of MathEngine.CORE_BORROW_FACTS) {
      if (MathEngine.getFactStatus(state.stats[f.id]) === 'mastered') masteredBorrow++;
    }
    for (const st of Object.values(state.stats || {})) {
      totalAttempts += st.attempts || 0;
      totalCorrect += st.correct || 0;
      totalMs += st.totalMs || 0;
    }

    const arithLogs = Array.isArray(state.localAttemptLogs) ? state.localAttemptLogs.slice().reverse() : [];
    const compLogs = Array.isArray(state.localCompLogs) ? state.localCompLogs.slice().reverse() : [];

    // 聚合本地口算与综合细粒度日志
    const buckets = {};
    const arithNetSecs = [];
    const arithThinkSecs = [];
    const arithEditSecs = [];
    const arithCoachSecs = [];
    const compNetSecs = [];
    const compThinkSecs = [];
    const compCoachSecs = [];
    let arithRev = 0;
    let compRev = 0;
    let compOk = 0;
    let distractCnt = 0;
    const recentNotable = [];
    const compRecentNotable = [];
    const readDep = { withSpeak: { cnt: 0, ok: 0 }, withoutSpeak: { cnt: 0, ok: 0 } };
    const followup = { cnt: 0, ok: 0 };
    const revenge = { cnt: 0, ok: 0 };
    const opFlip = { flipped: { cnt: 0, ok: 0, secs: [] }, same: { cnt: 0, ok: 0, secs: [] } };
    const vert = { marked: { cnt: 0, ok: 0 }, unmarked: { cnt: 0, ok: 0 } };
    const fatigue = { early: { cnt: 0, ok: 0, secs: [] }, mid: { cnt: 0, ok: 0, secs: [] }, late: { cnt: 0, ok: 0, secs: [] } };

    const trendMap = {};
    const nowD = new Date();
    for (let off = 13; off >= 0; off--) {
      const d = new Date(nowD);
      d.setDate(nowD.getDate() - off);
      const k = MathEngine.getTodayStr(d);
      trendMap[k] = { date_str: k, label: `${d.getMonth() + 1}/${d.getDate()}`, aCnt: 0, aOk: 0, aSecs: [], cCnt: 0, cOk: 0, cSecs: [] };
    }

    for (const log of arithLogs) {
      const coachMs = Number(log.coach_dwell_ms || 0);
      const totMs = Number(log.total_ms || 0);
      const rawNet = coachMs > 0 && totMs > coachMs ? (totMs - coachMs) : totMs;
      const distract = rawNet > 30000;
      if (distract) distractCnt++;
      const netS = Math.max(0.35, rawNet / 1000);
      const firstS = Math.max(0.35, Number(log.first_key_ms || rawNet) / 1000);
      const rev = Boolean(log.revealed_answer || Number(log.hint_level || 0) >= 3);
      const ok = Boolean(log.is_correct && !rev);
      if (rev) arithRev++;
      if (!distract && totMs > 0) {
        arithNetSecs.push(netS);
        arithThinkSecs.push(Math.min(firstS, netS));
        arithEditSecs.push(Math.max(0, netS - Math.min(firstS, netS)));
        if (coachMs > 0) arithCoachSecs.push(coachMs / 1000);
      }

      const sk = inferLocalSubSkill(log);
      const [stg, shortName] = LOCAL_SUB_SKILL_META[sk] || ['carry20', sk];
      if (!buckets[`arith:${sk}`]) {
        buckets[`arith:${sk}`] = { id: sk, domain: 'arith', module: 'arith', name: shortName, short: shortName, stage_or_kind: stg, attempts: 0, correct: 0, wrong: 0, revealed: 0, hintCnt: 0, netSecs: [], firstSecs: [] };
      }
      const b = buckets[`arith:${sk}`];
      b.attempts += 1;
      if (ok) b.correct += 1; else b.wrong += 1;
      if (rev) b.revealed += 1;
      if (Number(log.hint_level || 0) > 0) b.hintCnt += 1;
      if (!distract && totMs > 0) { b.netSecs.push(netS); b.firstSecs.push(firstS); }

      if (log.source === 'revenge') { revenge.cnt += 1; if (ok) revenge.ok += 1; }
      if (!distract && (log.op === '+' || log.op === '-') && (log.kind || 'normal') === 'normal') {
        const ob = opFlip[log.op_flipped ? 'flipped' : 'same'];
        ob.cnt += 1; if (ok) ob.ok += 1; if (totMs > 0) ob.secs.push(netS);
      }
      if (log.input_mode === 'vert') {
        const vb = vert[log.vert_mark_used ? 'marked' : 'unmarked'];
        vb.cnt += 1; if (ok) vb.ok += 1;
      }
      if (!distract && Number(log.q_index || 0) > 0) {
        const fk = log.q_index <= 3 ? 'early' : (log.q_index <= 7 ? 'mid' : 'late');
        fatigue[fk].cnt += 1; if (ok) fatigue[fk].ok += 1; if (totMs > 0) fatigue[fk].secs.push(netS);
      }
      if (log.created_at) {
        const dk = MathEngine.getTodayStr(new Date(log.created_at * 1000));
        if (trendMap[dk]) {
          trendMap[dk].aCnt += 1; if (ok) trendMap[dk].aOk += 1; if (!distract && totMs > 0) trendMap[dk].aSecs.push(netS);
        }
      }
      if ((!ok || rev || rawNet > 4000 || Number(log.hint_level || 0) > 0) && recentNotable.length < 16) {
        recentNotable.push({
          fact_id: log.fact_id, ans: log.ans, kind: log.kind, is_correct: ok, revealed_answer: rev,
          first_sec: Number(firstS.toFixed(1)), total_sec: Number((totMs / 1000).toFixed(1)),
          net_sec: Number(netS.toFixed(1)), coach_sec: Number((coachMs / 1000).toFixed(1)),
          backspace_count: Number(log.backspace_count || 0), hint_level: Number(log.hint_level || 0),
          wrong_inputs: log.wrong_inputs || [], created_at: log.created_at || 0,
        });
      }
    }

    const compOverview = {
      num: { module: 'num', name: '数感与钟表', icon: '🕒', attempts: 0, correct: 0, hint1: 0, stuck2: 0, revealed3: 0, speakCnt: 0, secs: [] },
      space: { module: 'space', name: '图形与空间', icon: '🧱', attempts: 0, correct: 0, hint1: 0, stuck2: 0, revealed3: 0, speakCnt: 0, secs: [] },
      logic: { module: 'logic', name: '规律与推理', icon: '🔎', attempts: 0, correct: 0, hint1: 0, stuck2: 0, revealed3: 0, speakCnt: 0, secs: [] },
      apply: { module: 'apply', name: '图式与应用', icon: '📖', attempts: 0, correct: 0, hint1: 0, stuck2: 0, revealed3: 0, speakCnt: 0, secs: [] },
    };

    for (const clog of compLogs) {
      const mod = clog.module || 'space';
      const kk = clog.kind_key || 'cubeCount';
      const [mDef, kShort] = LOCAL_COMP_KIND_NAMES[kk] || [mod, kk];
      const coachMs = Number(clog.coach_dwell_ms || 0);
      const totMs = Number(clog.total_ms || 0);
      const rawNet = coachMs > 0 && totMs > coachMs ? (totMs - coachMs) : totMs;
      const distract = rawNet > 90000;
      if (distract) distractCnt++;
      const netS = Math.max(0.5, rawNet / 1000);
      const firstS = Math.max(0.5, Number(clog.first_action_ms || rawNet) / 1000);
      const rev = Boolean(clog.revealed_answer || Number(clog.help_tier || 0) >= 3);
      const ok = Boolean(clog.is_correct && !rev);
      const usedSpk = Number(clog.speak_count || 0) > 0 || Boolean(clog.auto_speak);
      if (ok) compOk++;
      if (rev) compRev++;
      if (!distract && totMs > 0) {
        compNetSecs.push(netS);
        compThinkSecs.push(Math.min(firstS, netS));
        if (coachMs > 0) compCoachSecs.push(coachMs / 1000);
      }

      if (compOverview[mod]) {
        const mb = compOverview[mod];
        mb.attempts += 1;
        if (ok) mb.correct += 1;
        else if (rev) mb.revealed3 += 1;
        else if (Number(clog.help_tier) === 2) mb.stuck2 += 1;
        else if (Number(clog.help_tier) === 1) mb.hint1 += 1;
        if (usedSpk) mb.speakCnt += 1;
        if (!distract && totMs > 0) mb.secs.push(netS);
      }

      if (!buckets[`comp:${kk}`]) {
        buckets[`comp:${kk}`] = { id: kk, domain: 'comp', module: mDef, name: kShort, short: kShort, stage_or_kind: kk, attempts: 0, correct: 0, wrong: 0, revealed: 0, hintCnt: 0, speakCnt: 0, netSecs: [], firstSecs: [] };
      }
      const kb = buckets[`comp:${kk}`];
      kb.attempts += 1;
      if (ok) kb.correct += 1; else kb.wrong += 1;
      if (rev) kb.revealed += 1;
      if (Number(clog.help_tier || 0) > 0) kb.hintCnt += 1;
      if (usedSpk) kb.speakCnt += 1;
      if (!distract && totMs > 0) { kb.netSecs.push(netS); kb.firstSecs.push(firstS); }

      const rb = readDep[usedSpk ? 'withSpeak' : 'withoutSpeak'];
      rb.cnt += 1; if (ok) rb.ok += 1;
      if (clog.is_followup) { followup.cnt += 1; if (ok) followup.ok += 1; }

      if (clog.created_at) {
        const dk = MathEngine.getTodayStr(new Date(clog.created_at * 1000));
        if (trendMap[dk]) {
          trendMap[dk].cCnt += 1; if (ok) trendMap[dk].cOk += 1; if (!distract && totMs > 0) trendMap[dk].cSecs.push(netS);
        }
      }
      if ((!ok || rev || rawNet > 14000 || Number(clog.help_tier || 0) > 0) && compRecentNotable.length < 16) {
        compRecentNotable.push({
          kind_key: kk, kind_name: kShort, module: mod, difficulty: clog.difficulty || 'standard',
          is_correct: ok, revealed_answer: rev, help_tier: Number(clog.help_tier || 0),
          proactive_help: Boolean(clog.proactive_help), first_sec: Number(firstS.toFixed(1)),
          net_sec: Number(netS.toFixed(1)), coach_sec: Number((coachMs / 1000).toFixed(1)),
          speak_count: Number(clog.speak_count || 0), wrong_labels: clog.wrong_labels || [],
          created_at: clog.created_at || 0,
        });
      }
    }

    const typeItems = Object.values(buckets).map((b) => {
      const bench = b.domain === 'arith' ? 3.8 : 12.0;
      const med = calcMedian(b.netSecs);
      const acc = Math.round((b.correct / b.attempts) * 100);
      const fast = med != null && med <= bench;
      const quad = fast && acc >= 80 ? 'fast_accurate' : (!fast && acc >= 80 ? 'slow_accurate' : (fast ? 'fast_wrong' : 'slow_wrong'));
      return {
        id: b.id, domain: b.domain, module: b.module, name: b.name, short: b.short, stage_or_kind: b.stage_or_kind,
        attempts: b.attempts, correct: b.correct, wrong: b.wrong, accuracy_pct: acc,
        median_sec: med != null ? Number(med.toFixed(1)) : null, bench_sec: bench,
        speed_ratio: med != null ? Number((med / bench).toFixed(2)) : 1,
        revealed_count: b.revealed, hint_rate_pct: Math.round((b.hintCnt / b.attempts) * 100),
        speak_rate_pct: b.domain === 'comp' ? Math.round(((b.speakCnt || 0) / b.attempts) * 100) : null,
        quadrant: quad,
      };
    });
    const timed = typeItems.filter((x) => x.median_sec != null);
    const quadrants = { fast_accurate: [], slow_accurate: [], fast_wrong: [], slow_wrong: [] };
    typeItems.forEach((it) => quadrants[it.quadrant].push(it));

    Object.values(compOverview).forEach((m) => {
      const med = calcMedian(m.secs);
      m.median_sec = med != null ? Number(med.toFixed(1)) : null;
      m.accuracy_pct = m.attempts ? Math.round((m.correct / m.attempts) * 100) : null;
      m.speak_rate_pct = m.attempts ? Math.round((m.speakCnt / m.attempts) * 100) : 0;
    });

    // 本地模式下也基于 localErrorLogs 汇总 5 大经典错因
    const errCounts = {};
    const errEx = {};
    for (const log of state.localErrorLogs || []) {
      const code = (log.code === 'carry_forgot_ten' || log.code === 'borrow_forgot_ten')
        ? 'carry_borrow_ten_err'
        : log.code;
      errCounts[code] = (errCounts[code] || 0) + 1;
      if (!errEx[code]) errEx[code] = [];
      const exStr = `${log.factId} 错填 ${log.wrongVal}`;
      if (!errEx[code].includes(exStr) && errEx[code].length < 3) errEx[code].push(exStr);
    }
    const localPatternMeta = [
      ['sign_confusion', '👀 加减符号看混', '混合运算中容易按惯性算，提醒做题前先盯住加减号再动笔。'],
      ['borrow_inverted', '🔄 两位数退位倒减', '个位不够减时误用大个位减小个位（如 34−19 算成 25），需强化竖式借位点。'],
      ['carry_borrow_ten_err', '⚡ 进退位忘加/忘减十位', '个位进 1 或借 1 后算十位漏掉处理，建议先用竖式格把进位小 1 和退位点写出来。'],
      ['off_by_one', '🤏 结果经常差 1', '暗数或拆小数余数偏差，建议用枝形填空卷把拆数一步步稳下来。'],
      ['forgot_ten', '🔟 满十漏写十位 1', '凑满 10 后只写了剩下的个位，提醒进位后先写十位的 1。'],
    ];
    const errorPatterns = localPatternMeta
      .filter(([code]) => (errCounts[code] || 0) > 0)
      .map(([code, label, advice]) => ({
        code,
        label,
        count: errCounts[code],
        advice,
        examples: errEx[code] || [],
      }))
      .sort((a, b) => b.count - a.count);

    const medNet = calcMedian(arithNetSecs);
    const compMedNet = calcMedian(compNetSecs);
    const insights = (totalAttempts === 0 && compLogs.length === 0)
      ? ['开启上方「家庭同步码」或直接做完 1 组 10 题口算 / 5 题综合后，这里会自动呈现快慢题型排行、四象限诊断与 5 维错因归因！']
      : [`本地已记录口算 ${totalAttempts} 题、综合 ${compLogs.length} 题，发现 ${weakList.length} 道口算待加强题。点上方「⚡ 快慢与题型」可看四象限与最慢题型排行！`];

    const pack = (b) => {
      const m = calcMedian(b.secs || []);
      return { count: b.cnt, acc_pct: b.cnt ? Math.round((b.ok / b.cnt) * 100) : null, median_sec: m != null ? Number(m.toFixed(1)) : null };
    };

    return {
      summary: {
        total_attempts: totalAttempts,
        accuracy_pct: totalAttempts ? Math.round((totalCorrect / totalAttempts) * 100) : 0,
        fast_independent_pct: 0,
        avg_first_sec: totalAttempts ? Number((totalMs / totalAttempts / 1000).toFixed(1)) : 0,
        median_net_sec: medNet != null ? Number(medNet.toFixed(1)) : (totalAttempts ? Number((totalMs / totalAttempts / 1000).toFixed(1)) : 0),
        revealed_count: arithRev,
        comp_total_attempts: compLogs.length,
        comp_accuracy_pct: compLogs.length ? Math.round((compOk / compLogs.length) * 100) : 0,
        comp_median_net_sec: compMedNet != null ? Number(compMedNet.toFixed(1)) : 0,
        comp_revealed_count: compRev,
        mastered_carry_count: masteredCarry,
        total_carry_count: 36,
        mastered_borrow_count: masteredBorrow,
        total_borrow_count: 36,
        weak_fact_count: weakList.length,
      },
      insights,
      error_patterns: errorPatterns,
      skills: [],
      recent_notable: recentNotable,
      comp_overview: compOverview,
      comp_kinds: typeItems.filter((x) => x.domain === 'comp').sort((a, b) => a.accuracy_pct - b.accuracy_pct),
      comp_recent_notable: compRecentNotable,
      type_speed_analysis: {
        items: typeItems,
        quadrants,
        slowest_top5: timed.slice().sort((a, b) => b.speed_ratio - a.speed_ratio).slice(0, 5),
        fastest_top5: timed.filter((x) => x.accuracy_pct >= 70).sort((a, b) => a.speed_ratio - b.speed_ratio).slice(0, 5),
        most_wrong_top5: typeItems.filter((x) => x.wrong > 0).sort((a, b) => a.accuracy_pct - b.accuracy_pct).slice(0, 5),
        benchmarks: { arith_sec: 3.8, comp_sec: 12.0 },
      },
      trends_14d: Object.values(trendMap).map((td) => {
        const am = calcMedian(td.aSecs);
        const cm = calcMedian(td.cSecs);
        return {
          date_str: td.date_str, label: td.label,
          arith_count: td.aCnt, arith_acc_pct: td.aCnt ? Math.round((td.aOk / td.aCnt) * 100) : null, arith_median_sec: am != null ? Number(am.toFixed(1)) : null,
          comp_count: td.cCnt, comp_acc_pct: td.cCnt ? Math.round((td.cOk / td.cCnt) * 100) : null, comp_median_sec: cm != null ? Number(cm.toFixed(1)) : null,
        };
      }),
      behavior_insights: {
        time_breakdown: {
          arith_think_sec: calcMedian(arithThinkSecs) != null ? Number(calcMedian(arithThinkSecs).toFixed(1)) : null,
          arith_edit_sec: calcMedian(arithEditSecs) != null ? Number(calcMedian(arithEditSecs).toFixed(1)) : null,
          arith_coach_sec: calcMedian(arithCoachSecs) != null ? Number(calcMedian(arithCoachSecs).toFixed(1)) : null,
          comp_think_sec: calcMedian(compThinkSecs) != null ? Number(calcMedian(compThinkSecs).toFixed(1)) : null,
          comp_coach_sec: calcMedian(compCoachSecs) != null ? Number(calcMedian(compCoachSecs).toFixed(1)) : null,
        },
        reading_dependency: {
          comp_total: compLogs.length,
          speak_used_count: readDep.withSpeak.cnt,
          speak_rate_pct: compLogs.length ? Math.round((readDep.withSpeak.cnt / compLogs.length) * 100) : 0,
          with_speak_acc_pct: readDep.withSpeak.cnt ? Math.round((readDep.withSpeak.ok / readDep.withSpeak.cnt) * 100) : null,
          without_speak_acc_pct: readDep.withoutSpeak.cnt ? Math.round((readDep.withoutSpeak.ok / readDep.withoutSpeak.cnt) * 100) : null,
          note: '',
        },
        transfer_mastery: {
          followup_total: followup.cnt, followup_correct: followup.ok, followup_acc_pct: followup.cnt ? Math.round((followup.ok / followup.cnt) * 100) : null,
          revenge_total: revenge.cnt, revenge_correct: revenge.ok, revenge_acc_pct: revenge.cnt ? Math.round((revenge.ok / revenge.cnt) * 100) : null,
        },
        op_switch_cost: { flipped: pack(opFlip.flipped), same: pack(opFlip.same) },
        vertical_habits: {
          marked_count: vert.marked.cnt, marked_acc_pct: vert.marked.cnt ? Math.round((vert.marked.ok / vert.marked.cnt) * 100) : null,
          unmarked_count: vert.unmarked.cnt, unmarked_acc_pct: vert.unmarked.cnt ? Math.round((vert.unmarked.ok / vert.unmarked.cnt) * 100) : null,
        },
        fatigue_curve: { early: pack(fatigue.early), mid: pack(fatigue.mid), late: pack(fatigue.late) },
        best_time_of_day: { morning: { count: 0 }, afternoon: { count: 0 }, evening: { count: 0 }, best_slot: '' },
        distraction_count: distractCnt,
      },
    };
  }

  function renderTrendChart(trends) {
    const box = $('#diag-trend-chart');
    if (!box) return;
    const arr = Array.isArray(trends) ? trends : [];
    const hasAny = arr.some((d) => (d.arith_count || 0) + (d.comp_count || 0) > 0);
    if (!hasAny) {
      box.innerHTML = '<p class="empty-hint">做完 1 组口算或综合题后，这里会自动绘制 14 天每日答题量、正确率与中位速度趋势。</p>';
      return;
    }
    const W = 560;
    const H = 156;
    const padL = 28;
    const padR = 24;
    const padT = 18;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxCnt = Math.max(10, ...arr.map((d) => (d.arith_count || 0) + (d.comp_count || 0)));
    const stepX = plotW / Math.max(1, arr.length - 1);

    const bars = [];
    const accPts = [];
    const labels = [];

    arr.forEach((d, i) => {
      const x = padL + i * stepX;
      const tot = (d.arith_count || 0) + (d.comp_count || 0);
      const bh = Math.round((tot / maxCnt) * plotH);
      if (tot > 0) {
        bars.push(`<rect x="${(x - 8).toFixed(1)}" y="${(padT + plotH - bh).toFixed(1)}" width="16" height="${bh}" rx="4" fill="#dbeafe"/>`);
        bars.push(`<text x="${x.toFixed(1)}" y="${Math.max(12, padT + plotH - bh - 3).toFixed(1)}" text-anchor="middle" fill="#64748b" font-size="9">${tot}</text>`);
      }
      const acc = d.arith_acc_pct != null ? d.arith_acc_pct : d.comp_acc_pct;
      if (acc != null) {
        const y = padT + plotH - (acc / 100) * plotH;
        accPts.push([x, y, acc, d.arith_median_sec]);
      }
      if (i % 2 === 0 || i === arr.length - 1) {
        labels.push(`<text x="${x.toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="#64748b" font-size="9.5">${escHtml(d.label)}</text>`);
      }
    });

    const accLine = accPts.length >= 2
      ? `<polyline fill="none" stroke="#10b981" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="${accPts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}"/>`
      : '';
    const accDots = accPts.map((p) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.6" fill="#10b981" stroke="#fff" stroke-width="1.4"><title>正确率 ${p[2]}%${p[3] ? ` · 口算中位 ${p[3]}s` : ''}</title></circle>`).join('');

    box.innerHTML = `
      <svg class="diag-trend-svg" viewBox="0 0 ${W} ${H}" aria-label="近14天练习趋势图">
        <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="#e2e8f0" stroke-width="1.2"/>
        <line x1="${padL}" y1="${padT + plotH * 0.2}" x2="${W - padR}" y2="${padT + plotH * 0.2}" stroke="#f1f5f9" stroke-dasharray="3 3"/>
        <text x="4" y="${padT + plotH * 0.2 + 3}" fill="#94a3b8" font-size="8.5">80%</text>
        ${bars.join('')}
        ${accLine}
        ${accDots}
        ${labels.join('')}
      </svg>
      <div class="diag-trend-legend">
        <span>🟦 浅蓝柱：每日总作答题数</span>
        <span>🟢 绿线：当日一次答对率（参考线 80%）</span>
      </div>
    `;
  }

  function renderSpeedAndBehaviorPane(report) {
    if (!report) return;
    const tsa = report.type_speed_analysis || { items: [], quadrants: {} };
    const allItems = Array.isArray(tsa.items) ? tsa.items : [];
    const filtered = diagSpeedDomain === 'all'
      ? allItems
      : allItems.filter((x) => x.domain === diagSpeedDomain);

    const timed = filtered.filter((x) => x.median_sec != null);
    const slowTop = timed.slice().sort((a, b) => (b.speed_ratio - a.speed_ratio) || (a.accuracy_pct - b.accuracy_pct)).slice(0, 5);
    const fastTop = timed.filter((x) => x.accuracy_pct >= 70).sort((a, b) => (a.speed_ratio - b.speed_ratio) || (b.accuracy_pct - a.accuracy_pct)).slice(0, 5);

    const renderRankBtn = (it) => {
      const domTag = it.domain === 'arith' ? '口算' : '综合';
      const revTxt = it.revealed_count > 0 ? ` · 看答案${it.revealed_count}次` : '';
      return `
        <button type="button" class="speed-rank-row" data-jump-domain="${it.domain}" data-jump-mod="${escHtml(it.module)}" data-jump-target="${escHtml(it.stage_or_kind)}">
          <div class="sr-left">
            <strong>${escHtml(it.short)}</strong>
            <small>${domTag} · ${it.attempts} 题${revTxt}</small>
          </div>
          <div class="sr-right">
            <span class="sr-sec">${it.median_sec}s</span>
            <span class="sr-acc">${it.accuracy_pct}%</span>
          </div>
        </button>
      `;
    };

    const slowEl = $('#diag-slow-top5');
    const fastEl = $('#diag-fast-top5');
    if (slowEl) {
      slowEl.innerHTML = slowTop.length ? slowTop.map(renderRankBtn).join('') : '<p class="empty-hint">暂无足够计时数据</p>';
    }
    if (fastEl) {
      fastEl.innerHTML = fastTop.length ? fastTop.map(renderRankBtn).join('') : '<p class="empty-hint">暂无足够计时数据</p>';
    }

    // 四象限渲染
    const qGrid = $('#diag-quadrant-grid');
    if (qGrid) {
      const qDefs = [
        ['slow_wrong', '🧱 慢且易错（优先重讲）', '先回图解/秘籍，别硬刷', 'is-slow-err'],
        ['fast_wrong', '🏃 快但易错（粗心抢答）', '慢 1 秒看清符号与关键词', 'is-fast-err'],
        ['slow_accurate', '🐢 慢但准确（提速重点）', '会算但不熟，练熟练度', 'is-slow-ok'],
        ['fast_accurate', '⚡ 快且准确（已自动化）', '稳稳保持，偶尔抽查', 'is-fast-ok'],
      ];
      qGrid.innerHTML = qDefs.map(([qk, title, sub, cls]) => {
        const list = filtered.filter((x) => x.quadrant === qk);
        const chips = list.length
          ? list.slice(0, 8).map((it) => `
              <button type="button" class="quad-chip" data-jump-domain="${it.domain}" data-jump-mod="${escHtml(it.module)}" data-jump-target="${escHtml(it.stage_or_kind)}" title="${escHtml(it.advice || it.name)}">
                ${escHtml(it.short)} <em>${it.median_sec != null ? `${it.median_sec}s` : '--'}·${it.accuracy_pct}%</em>
              </button>
            `).join('')
          : '<span class="empty-hint">暂无题型落在此象限</span>';
        return `
          <div class="quad-box ${cls}">
            <div class="quad-head"><strong>${title}</strong><small>${sub}</small></div>
            <div class="quad-chips">${chips}</div>
          </div>
        `;
      }).join('');
    }

    // 综合 28 细分题型成绩单
    const ckEl = $('#diag-comp-kind-list');
    if (ckEl) {
      const ckAll = Array.isArray(report.comp_kinds) ? report.comp_kinds : [];
      const ckList = diagCompModFilter === 'all' ? ckAll : ckAll.filter((x) => x.module === diagCompModFilter);
      if (ckList.length > 0) {
        ckEl.innerHTML = ckList.map((it) => {
          const tone = it.accuracy_pct >= 80 ? 'is-good' : (it.accuracy_pct >= 60 ? 'is-mid' : 'is-weak');
          return `
            <div class="ck-item ${tone}">
              <div class="ck-head">
                <strong>${escHtml(it.short)}</strong>
                <span class="sr-acc">${it.accuracy_pct}% (${it.correct}/${it.attempts})</span>
              </div>
              <div class="ck-meta">
                <span>⏱️ 中位 ${it.median_sec != null ? `${it.median_sec}s` : '--'}</span>
                <span>🔊 读题 ${it.speak_rate_pct != null ? `${it.speak_rate_pct}%` : '0%'}</span>
                ${it.revealed_count > 0 ? `<span>👀 看答案 ${it.revealed_count}次</span>` : ''}
              </div>
              <div class="ck-foot">
                <small class="diag-sub-note" style="margin:0">${it.quadrant === 'slow_accurate' ? '会做但偏慢' : (it.quadrant === 'fast_accurate' ? '稳准快' : '建议专练')}</small>
                <button type="button" class="btn btn-sm btn-secondary" data-jump-domain="comp" data-jump-mod="${escHtml(it.module)}" data-jump-target="${escHtml(it.id)}">🧩 练同款</button>
              </div>
            </div>
          `;
        }).join('');
      } else {
        ckEl.innerHTML = '<p class="empty-hint">该模块还没有综合练习记录，做完 1 组即可看到每种题型的耗时与对率。</p>';
      }
    }

    // 过程习惯与状态雷达卡
    const bhEl = $('#diag-behavior-grid');
    if (bhEl) {
      const bi = report.behavior_insights || {};
      const tb = bi.time_breakdown || {};
      const rd = bi.reading_dependency || {};
      const tm = bi.transfer_mastery || {};
      const op = bi.op_switch_cost || {};
      const vh = bi.vertical_habits || {};
      const fc = bi.fatigue_curve || {};
      const tod = bi.best_time_of_day || {};
      const slotNames = { morning: '上午', afternoon: '下午', evening: '晚间' };

      const cards = [
        {
          title: '⏱️ 三段用时拆解（中位数）',
          val: tb.arith_think_sec != null ? `口算思考 ${tb.arith_think_sec}s · 改写 ${tb.arith_edit_sec || 0}s` : (tb.comp_think_sec != null ? `综合首点 ${tb.comp_think_sec}s` : '待采集'),
          sub: `${tb.arith_coach_sec ? `口算看提示均停 ${tb.arith_coach_sec}s；` : ''}${tb.comp_coach_sec ? `综合看图解均停 ${tb.comp_coach_sec}s；` : ''}${bi.distraction_count ? `已自动剔除 ${bi.distraction_count} 次走神超长题。` : '已自动扣除看提示停留，纯测真实思考速度。'}`,
        },
        {
          title: '🔊 识字与读题依赖度',
          val: rd.comp_total ? `综合题 ${rd.speak_rate_pct}% 使用语音读题` : '待采集综合题',
          sub: rd.note || (rd.with_speak_acc_pct != null && rd.without_speak_acc_pct != null
            ? `开读题对率 ${rd.with_speak_acc_pct}% vs 自主读题 ${rd.without_speak_acc_pct}%`
            : '统计孩子是否因识字量影响审题，而非数学不会。'),
        },
        {
          title: '🔁 举一反三迁移真学会率',
          val: (tm.followup_total || tm.revenge_total)
            ? `${tm.followup_total ? `同款补题 ${tm.followup_acc_pct}% (${tm.followup_correct}/${tm.followup_total})` : ''}${tm.followup_total && tm.revenge_total ? ' · ' : ''}${tm.revenge_total ? `复仇战 ${tm.revenge_acc_pct}%` : ''}`
            : '待积累同款/复仇题',
          sub: '检验看答案或做错后，换一道同款新题时能否真正独立做对。',
        },
        {
          title: '👀 变号切换代价（+ ↔ −）',
          val: (op.flipped && op.flipped.count)
            ? `变号对率 ${op.flipped.acc_pct}% (${op.flipped.median_sec || '--'}s)`
            : '待积累混合口算',
          sub: (op.flipped && op.flipped.count && op.same && op.same.count)
            ? `对比同号题 ${op.same.acc_pct}% (${op.same.median_sec || '--'}s)，判断顺手惯性算反的程度。`
            : '统计上一题与本题加减号切换时，是否容易粗心算反。',
        },
        {
          title: '📝 两位数竖式标点习惯',
          val: (vh.marked_count || vh.unmarked_count)
            ? `标点 ${vh.marked_count} 次 (${vh.marked_acc_pct ?? '--'}%) · 未标 ${vh.unmarked_count} 次 (${vh.unmarked_acc_pct ?? '--'}%)`
            : '待积累两位数竖式',
          sub: '观察在竖式里主动点亮进位小 1 / 退位点后，正确率是否显著提升。',
        },
        {
          title: '🔋 注意力曲线 & 黄金时段',
          val: tod.best_slot ? `最佳状态：${slotNames[tod.best_slot] || tod.best_slot}` : '积累更多天自动识别',
          sub: (fc.early && fc.early.count && fc.late && fc.late.count)
            ? `前 3 题 ${fc.early.acc_pct}% (${fc.early.median_sec || '--'}s) → 后段 ${fc.late.acc_pct}% (${fc.late.median_sec || '--'}s)，可判断孩子单轮专注上限。`
            : '对比每轮前 3 题与后段速度/对率，找到最适合孩子的单次题量与时间段。',
        },
      ];
      bhEl.innerHTML = cards.map((c) => `
        <div class="bh-card">
          <h4>${c.title}</h4>
          <div class="bh-val">${escHtml(c.val)}</div>
          <p class="bh-sub">${escHtml(c.sub)}</p>
        </div>
      `).join('');
    }
  }

  function renderNotableTables(report) {
    if (!report) return;
    const arithWrap = $('#diag-notable-arith-wrap');
    const compWrap = $('#diag-notable-comp-wrap');
    if (arithWrap) arithWrap.hidden = diagNotableTab !== 'arith';
    if (compWrap) compWrap.hidden = diagNotableTab !== 'comp';

    const tbody = $('#diag-notable-tbody');
    if (tbody) {
      if (report.recent_notable && report.recent_notable.length > 0) {
        tbody.innerHTML = report.recent_notable
          .map((n) => {
            const resBadge = n.revealed_answer
              ? '<span class="notable-badge-rev">👀 看答案补题</span>'
              : (n.is_correct ? '🟡 偏慢/用提示' : '🔴 答错');
            const wrongs = n.wrong_inputs && n.wrong_inputs.length > 0 ? n.wrong_inputs.join('、') : '—';
            const hintLabel = n.hint_level === 0 ? '无提示' : `${n.hint_level}级提示`;
            const netS = n.net_sec != null ? n.net_sec : n.total_sec;
            const coachPart = n.coach_sec > 0 ? ` / 看提示${n.coach_sec}s` : '';
            return `
              <tr>
                <td><strong>${escHtml(n.fact_id)} = ${n.ans}</strong></td>
                <td>${resBadge}</td>
                <td>${netS}s${coachPart}</td>
                <td>退格 ${n.backspace_count} 次 · ${hintLabel}</td>
                <td>${escHtml(wrongs)}</td>
              </tr>
            `;
          })
          .join('');
      } else {
        tbody.innerHTML = '<tr><td colspan="5" class="empty-td">暂无口算卡壳或错题记录</td></tr>';
      }
    }

    const ctbody = $('#diag-comp-notable-tbody');
    if (ctbody) {
      const clist = report.comp_recent_notable || [];
      if (clist.length > 0) {
        ctbody.innerHTML = clist
          .map((n) => {
            const resBadge = n.revealed_answer
              ? '<span class="notable-badge-rev">👀 看答案补题</span>'
              : (n.is_correct ? '🟡 偏慢/用提示' : '🔴 答错');
            const wrongs = n.wrong_labels && n.wrong_labels.length > 0 ? n.wrong_labels.join('、') : '—';
            const helpLbl = n.help_tier === 0 ? '无提示' : `${n.help_tier}级帮助${n.proactive_help ? '(主动)' : ''}`;
            const spkLbl = n.speak_count > 0 ? `读题${n.speak_count}次 · ` : '';
            const coachPart = n.coach_sec > 0 ? ` / 图解${n.coach_sec}s` : '';
            return `
              <tr>
                <td><strong>${escHtml(n.kind_name || n.kind_key)}</strong></td>
                <td>${resBadge}</td>
                <td>${n.net_sec}s${coachPart}</td>
                <td>${spkLbl}${helpLbl}</td>
                <td>${escHtml(wrongs)}</td>
              </tr>
            `;
          })
          .join('');
      } else {
        ctbody.innerHTML = '<tr><td colspan="5" class="empty-td">暂无综合练习卡壳或错题记录</td></tr>';
      }
    }
  }

  async function refreshDiagnosisView() {
    const activeStudent = ApiClient && ApiClient.getActiveStudent();
    const isCloud = Boolean(activeStudent && ApiClient.isBackendAvailable());
    $('#diag-cloud-cta').hidden = isCloud || !(ApiClient && ApiClient.isBackendAvailable());

    let report;
    if (isCloud) {
      try {
        report = await ApiClient.fetchDiagnosis(activeStudent.id);
      } catch {
        report = buildLocalDiagnosisFallback();
      }
    } else {
      report = buildLocalDiagnosisFallback();
    }
    lastDiagnosisReport = report;
    renderCompDiagnosisRadar(report.comp_overview || null);

    const s = report.summary;
    const totalAll = (s.total_attempts || 0) + (s.comp_total_attempts || 0);
    $('#kpi-total').textContent = `${totalAll} 题`;
    const bCount = typeof s.mastered_borrow_count === 'number' ? s.mastered_borrow_count : 0;
    const bTotal = s.total_borrow_count || 36;
    $('#kpi-carry').textContent = s.comp_total_attempts
      ? `口算 ${s.total_attempts} · 综合 ${s.comp_total_attempts}（进位${s.mastered_carry_count}/36）`
      : `进位 ${s.mastered_carry_count}/${s.total_carry_count} · 退位 ${bCount}/${bTotal}`;
    $('#kpi-acc').textContent = s.total_attempts ? `${s.accuracy_pct}%` : (s.comp_total_attempts ? `${s.comp_accuracy_pct}%` : '--');
    $('#kpi-fast').textContent = (isCloud && s.total_attempts) ? `${s.fast_independent_pct}%` : '--';
    const fastSubEl = $('#kpi-fast')?.nextElementSibling;
    if (fastSubEl) {
      fastSubEl.textContent = isCloud ? '≤3.6秒·无提示·无退格' : '开启云同步后自动统计';
    }
    const medShow = s.median_net_sec > 0 ? `${s.median_net_sec}s` : (s.comp_median_net_sec > 0 ? `${s.comp_median_net_sec}s` : '--');
    $('#kpi-first-sec').textContent = totalAll ? medShow : '--';
    const totalRev = (s.revealed_count || 0) + (s.comp_revealed_count || 0);
    $('#kpi-weak-cnt').textContent = totalRev > 0
      ? `待攻克 ${s.weak_fact_count} 题 · 看答案补题 ${totalRev} 次`
      : `待攻克薄弱/慢题 ${s.weak_fact_count} 道`;

    renderTrendChart(report.trends_14d || []);
    renderSpeedAndBehaviorPane(report);
    renderNotableTables(report);

    $('#diag-insight-list').innerHTML = (report.insights || [])
      .map((line) => `<li>${line}</li>`)
      .join('');

    const errGrid = $('#diag-error-patterns');
    if (errGrid) {
      const pats = report.error_patterns || [];
      if (pats.length > 0) {
        errGrid.hidden = false;
        errGrid.innerHTML = pats
          .map((ep) => `
            <div class="error-pattern-card">
              <div class="ep-head">
                <strong>${ep.label}</strong>
                <span class="ep-count">${ep.count} 次</span>
              </div>
              <p class="ep-advice">${ep.advice}</p>
              ${ep.examples && ep.examples.length ? `<div class="ep-examples">${ep.examples.map((ex) => `<span>${ex}</span>`).join('')}</div>` : ''}
            </div>
          `)
          .join('');
      } else {
        errGrid.hidden = true;
        errGrid.innerHTML = '';
      }
    }

    const skillListEl = $('#diag-skill-list');
    if (report.skills && report.skills.length > 0) {
      skillListEl.innerHTML = report.skills
        .map((sk) => {
          const exHtml = sk.weak_examples && sk.weak_examples.length > 0
            ? `<div class="skill-examples">${sk.weak_examples.map((ex) => `<span class="skill-ex-chip">${ex}</span>`).join('')}</div>`
            : '';
          const metaParts = [`掌握 ${sk.mastery_score} 分`];
          if (sk.accuracy_pct !== null) metaParts.push(`正确率 ${sk.accuracy_pct}%`);
          if (sk.avg_first_sec !== null) metaParts.push(`首键 ${sk.avg_first_sec}s`);
          return `
            <div class="skill-row">
              <div class="skill-row-head">
                <strong>${sk.name}</strong>
                <span class="skill-meta">${metaParts.join(' · ')}</span>
              </div>
              <div class="skill-bar">
                <div class="skill-bar-fill is-${sk.level}" style="--score: ${Math.max(8, Math.min(100, sk.mastery_score))}%;"></div>
              </div>
              <p class="skill-advice">${sk.advice}</p>
              ${exHtml}
            </div>
          `;
        })
        .join('');
    } else {
      skillListEl.innerHTML = '<p class="empty-hint">孩子在云同步状态下完成 1 组「平板闯关」后，这里会按知识点列出薄弱度雷达和针对性教学建议。</p>';
    }

    await loadAdaptivePreview();
  }

  async function loadAdaptivePreview() {
    const activeStudent = ApiClient && ApiClient.getActiveStudent();
    let problems = [];
    if (activeStudent && ApiClient.isBackendAvailable()) {
      try {
        const res = await ApiClient.fetchAdaptiveSet(activeStudent.id, 12, true);
        problems = hydrateServerProblems(res.problems || []);
      } catch {
        problems = MathEngine.generateProblems('weak', 12, { boostWeak: true }, state);
      }
    } else {
      problems = MathEngine.generateProblems('weak', 12, { boostWeak: true }, state);
    }

    lastAdaptiveSet = problems;
    const container = $('#adaptive-preview-list');
    container.innerHTML = problems
      .map((p) => {
        const expr = p.kind === 'make10-blank'
          ? `${p.a} + ( ) = 10`
          : p.kind === 'unknown-add-right'
            ? `${p.a} + ( ) = ${p.b}`
            : p.kind === 'unknown-add-left'
              ? `( ) + ${p.a} = ${p.b}`
              : p.kind === 'unknown-sub-right'
                ? `${p.a} − ( ) = ${p.b}`
                : p.kind === 'unknown-sub-left'
                  ? `( ) − ${p.a} = ${p.b}`
                  : `${p.a} ${p.op === '-' ? '−' : '+'} ${p.b} = ?`;
        const tagCls = p.reasonTag || 'core';
        const tagLabel = p.reasonLabel || '精选薄弱加强';
        return `
          <div class="adapt-chip">
            <strong>${expr}</strong>
            <span class="adapt-tag adapt-tag--${tagCls}">${tagLabel}</span>
          </div>
        `;
      })
      .join('');
  }

  /* ==================== 家庭同步码与多孩子档案管理 ==================== */

  function renderFamilyDialog() {
    const fam = ApiClient && ApiClient.getFamily();
    const setupView = $('#family-setup-view');
    const manageView = $('#family-manage-view');

    if (!fam) {
      setupView.hidden = false;
      manageView.hidden = true;
      return;
    }

    setupView.hidden = true;
    manageView.hidden = false;
    $('#display-family-code').textContent = fam.family_code;
    $('#old-pin-field').hidden = !fam.has_parent_pin;

    const active = ApiClient.getActiveStudent();
    const cardsEl = $('#student-cards');
    cardsEl.innerHTML = fam.students
      .map((st) => `
        <button type="button" class="student-card-btn ${active && st.id === active.id ? 'is-active' : ''}" data-student-id="${st.id}">
          <span class="student-card-avatar" aria-hidden="true">${st.avatar}</span>
          <span class="student-card-name">${st.name}</span>
          <span class="student-card-grade">${st.grade}</span>
        </button>
      `)
      .join('');
  }

  let lastPulledStudentId = null;

  async function pullActiveStudentFromCloud() {
    const st = ApiClient && ApiClient.getActiveStudent();
    if (!st || !ApiClient.isBackendAvailable()) return;
    try {
      const switchedStudent = lastPulledStudentId !== null && lastPulledStudentId !== st.id;
      const cloud = await ApiClient.fetchStudentState(st.id);
      lastPulledStudentId = st.id;
      state.childName = cloud.student.name;
      state.kidTheme = cloud.student.kid_theme || state.kidTheme || 'sky';
      state.soundEnabled = cloud.student.sound_enabled !== false;
      state.stats = cloud.stats || {};
      state.checkins = cloud.checkins || {};
      state.totalPrintedSheets = cloud.totalPrintedSheets || 0;

      // 合并云端成长偏好（8 招秘籍、累计纯金星、最快纪录、上次关卡、飞船外观）
      const cp = cloud.student.prefs || {};
      if (Array.isArray(cp.learnedSecrets)) {
        state.learnedSecrets = Array.from(new Set([...(state.learnedSecrets || []), ...cp.learnedSecrets]));
      }
      if (typeof cp.totalGoldStars === 'number') {
        state.totalGoldStars = Math.max(state.totalGoldStars || 0, cp.totalGoldStars);
      }
      if (cp.bestRoundSec && typeof cp.bestRoundSec === 'object') {
        state.bestRoundSec = { ...(state.bestRoundSec || {}), ...cp.bestRoundSec };
      }
      if (typeof cp.lastStage === 'string' && cp.lastStage) state.lastStage = cp.lastStage;
      if (typeof cp.activeShip === 'string' && cp.activeShip) state.activeShip = cp.activeShip;
      if (typeof cp.lastWarmupDate === 'string' && cp.lastWarmupDate) state.lastWarmupDate = cp.lastWarmupDate;
      if (Array.isArray(cp.shieldUsedDates)) {
        state.shieldUsedDates = Array.from(new Set([...(state.shieldUsedDates || []), ...cp.shieldUsedDates])).slice(-30);
      }
      if (typeof cp.showQuizTimer === 'boolean') state.showQuizTimer = cp.showQuizTimer;
      if (typeof cp.verticalMode === 'boolean') state.verticalMode = cp.verticalMode;
      if (cp.secretPractice && typeof cp.secretPractice === 'object') {
        state.secretPractice = { ...(state.secretPractice || {}), ...cp.secretPractice };
      }
      if (cloud.compKindStats && typeof cloud.compKindStats === 'object' && Object.keys(cloud.compKindStats).length > 0) {
        state.compKindStats = { ...(state.compKindStats || {}), ...cloud.compKindStats };
      }
      if (cloud.compStats && typeof cloud.compStats === 'object' && Object.keys(cloud.compStats).length > 0) {
        state.compStats = { ...(state.compStats || {}), ...cloud.compStats };
      } else if (cp.compStats && typeof cp.compStats === 'object') {
        state.compStats = { ...(state.compStats || {}), ...cp.compStats };
      }

      if (Array.isArray(cloud.paperSheets) && cloud.paperSheets.length > 0) {
        const byCode = new Map((state.paperSheets || []).map((s) => [String(s.seedCode), s]));
        for (const sh of cloud.paperSheets) byCode.set(String(sh.seedCode), sh);
        state.paperSheets = Array.from(byCode.values())
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
          .slice(0, 20);
      }

      if (switchedStudent) {
        state.dailyMissions = Array.isArray(cloud.dailyMissions) ? cloud.dailyMissions.slice(0, 60) : [];
        state.activeDailyMissionId = '';
        selectedParentMissionId = '';
      } else if (Array.isArray(cloud.dailyMissions) && cloud.dailyMissions.length > 0) {
        MathEngine.mergeDailyMissions(state, cloud.dailyMissions);
      }

      MathEngine.saveState(state);

      $('#input-child-name').value = state.childName || '';
      applyKidTheme(state.kidTheme);
      updateHeaderStats();
      updatePlanetUI();
      renderCompDiagnosisRadar();
      updateTimerToggleUI('0.0s');
      if (window.LearnHub) window.LearnHub.refresh();
      renderPrintSheet();
      renderHeatmap();
      renderCheckinWall();
      renderReminderUI();
      if (activeParentTab === 'parent-home') {
        renderParentHome();
      }
    } catch {
      // keep local state if offline
    }
  }

  /* ==================== 视图 4：学习提醒、纸质卷闹钟 & 打卡墙 ==================== */

  function renderReminderUI() {
    const cfg = state.reminder;
    $('#rem-enabled').checked = Boolean(cfg.enabled);
    $('#rem-time').value = cfg.time || '19:00';
    $('#rem-message').value = cfg.message || '';

    $$('#weekday-pills input[type="checkbox"]').forEach((chk) => {
      chk.checked = cfg.days.includes(Number(chk.value));
    });

    const perm = ReminderKit.getNotificationStatus();
    const permMap = {
      granted: '通知权限：已允许 ✅',
      denied: '通知权限：已被浏览器拦截（可在地址栏重新允许，或导出日历提醒）',
      default: '通知权限：尚未授权（保存时将询问）',
      unsupported: '当前浏览器不支持桌面通知，推荐用右侧「导出日历提醒」',
    };
    $('#notif-permission-status').textContent = permMap[perm] || perm;

    // 艾宾浩斯复习建议
    const weakList = MathEngine.getWeakAndSlowFacts(state);
    const adviceEl = $('#review-advice-text');
    if (weakList.length === 0) {
      adviceEl.innerHTML = '目前还没有标红或慢题！建议先打印 1 份<strong>「第3关 20以内进位加法 · 枝形填空引导」</strong>，或者在线做 1 组 10 题摸底，系统会自动追踪孩子的卡壳题并提醒复习。';
    } else {
      const top5 = weakList.slice(0, 5).map((w) => `<strong>${w.id}</strong>`).join('、');
      adviceEl.innerHTML = `系统监测到 <strong>${weakList.length}</strong> 道需要按遗忘曲线重点复习的算式（例如：${top5}）。建议：<strong>今天练 1 遍 → 明天复习 1 遍 → 第 4 天再抽测 1 遍</strong>，3 轮之后就能形成永久条件反射！`;
    }
  }

  function renderCheckinWall() {
    const grid = $('#checkin-grid');
    grid.innerHTML = '';

    const today = new Date();
    const todayStr = MathEngine.getTodayStr(today);
    let activeDays = 0;

    for (let offset = 13; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const key = MathEngine.getTodayStr(d);
      const log = state.checkins[key];
      const done = Boolean(log && (log.onlineCount > 0 || log.printedCount > 0));
      if (done) activeDays++;

      const cell = document.createElement('div');
      cell.className = `day-cell ${done ? 'is-done' : ''} ${key === todayStr ? 'is-today' : ''}`;
      const label = `${d.getMonth() + 1}/${d.getDate()}`;
      const info = done
        ? `${log.printedCount ? `${log.printedCount}卷 ` : ''}${log.onlineCount ? `${log.onlineCount}题` : ''}`.trim()
        : (key === todayStr ? '待打卡' : '休息');

      cell.innerHTML = `
        <span class="day-cell-date">${key === todayStr ? '今天' : label}</span>
        <span class="day-cell-stamp" aria-hidden="true">${done ? '⭐' : '·'}</span>
        <span class="day-cell-info">${info}</span>
      `;
      grid.appendChild(cell);
    }

    const totalSheets = state.totalPrintedSheets || 0;
    $('#checkin-total-badge').textContent = `累计打印/纸质打卡 ${totalSheets} 份`;

    // 成长勋章墙
    const streak = MathEngine.getStreakDays(state);
    const masteredCarry = MathEngine.CORE_CARRY_FACTS.filter(
      (f) => MathEngine.getFactStatus(state.stats[f.id]) === 'mastered'
    ).length;

    const badges = [
      { icon: '🚀', name: '初次启航', earned: activeDays >= 1 },
      { icon: '🔥', name: '连续打卡3天', earned: streak >= 3 },
      { icon: '🏆', name: '坚持7天之星', earned: streak >= 7 },
      { icon: '🖨️', name: '纸质卷达人(5份)', earned: totalSheets >= 5 },
      { icon: '⚡', name: '进位突破(掌握10题)', earned: masteredCarry >= 10 },
      { icon: '👑', name: '36题全通关大王', earned: masteredCarry >= 36 },
    ];

    $('#badge-wall').innerHTML = badges
      .map((b) => `<span class="award-badge ${b.earned ? 'is-earned' : ''}">${b.icon} ${b.name}${b.earned ? ' ✓' : ''}</span>`)
      .join('');
  }

  /* ---------- 纸质卷口算小闹钟 ---------- */
  const paperTimer = {
    totalSec: 180,
    remainSec: 180,
    running: false,
    intervalId: null,
  };

  function updatePaperTimerUI() {
    const mm = String(Math.floor(paperTimer.remainSec / 60)).padStart(2, '0');
    const ss = String(paperTimer.remainSec % 60).padStart(2, '0');
    $('#timer-digits').textContent = `${mm}:${ss}`;
    const deg = paperTimer.totalSec > 0 ? Math.round((paperTimer.remainSec / paperTimer.totalSec) * 360) : 0;
    $('#timer-ring').style.setProperty('--deg', `${deg}deg`);
    $('#btn-timer-start').textContent = paperTimer.running ? '⏸ 暂停计时' : '▶ 开始计时';
  }

  function startOrPausePaperTimer() {
    if (paperTimer.running) {
      clearInterval(paperTimer.intervalId);
      paperTimer.running = false;
      $('#timer-sub').textContent = '已暂停，点开始继续';
      updatePaperTimerUI();
      return;
    }

    if (paperTimer.remainSec <= 0) {
      paperTimer.remainSec = paperTimer.totalSec;
    }
    paperTimer.running = true;
    $('#timer-sub').textContent = '专心算题，加油加油！';
    updatePaperTimerUI();

    paperTimer.intervalId = setInterval(() => {
      paperTimer.remainSec -= 1;
      updatePaperTimerUI();
      if (paperTimer.remainSec <= 0) {
        clearInterval(paperTimer.intervalId);
        paperTimer.running = false;
        $('#timer-sub').textContent = '时间到啦！放下铅笔核对答案吧～';
        updatePaperTimerUI();
        ReminderKit.playSound('bell', state.soundEnabled);
        ReminderKit.showBrowserNotification('⏰ 口算时间到！', '纸质题单倒计时结束，快核对答案并盖章打卡吧！');
      }
    }, 1000);
  }

  /* ==================== 课堂 3 分钟口算闪卡大屏模式 ==================== */

  const flashcard = {
    problems: [],
    idx: 0,
    revealed: false,
    autoMs: 0,
    paused: false,
    timerId: null,
  };

  function clearFlashcardTimer() {
    clearTimeout(flashcard.timerId);
    flashcard.timerId = null;
  }

  function loadFlashcardDeck(stage) {
    clearFlashcardTimer();
    const safeStage = (MathEngine.STAGE_ORDER && MathEngine.STAGE_ORDER.includes(stage)) ? stage : 'carry20';
    $('#fc-stage-select').value = safeStage;
    flashcard.problems = MathEngine.generateProblems(safeStage, 36, { boostWeak: false }, state);
    flashcard.idx = 0;
    flashcard.revealed = false;
    flashcard.paused = false;
    renderFlashcardCurrent();
  }

  function scheduleFlashcardAuto() {
    clearFlashcardTimer();
    const pauseBtn = $('#fc-btn-pause');
    if (pauseBtn) {
      pauseBtn.hidden = flashcard.autoMs <= 0;
      pauseBtn.textContent = flashcard.paused ? '▶ 继续' : '⏸ 暂停';
    }
    if (!flashcardDialogEl || !flashcardDialogEl.open || flashcard.autoMs <= 0 || flashcard.paused) return;

    const delay = flashcard.revealed ? Math.min(2200, flashcard.autoMs) : flashcard.autoMs;
    flashcard.timerId = setTimeout(() => {
      if (!flashcardDialogEl.open || flashcard.paused) return;
      if (!flashcard.revealed) {
        revealFlashcardAnswer();
      } else {
        nextFlashcardQuestion();
      }
    }, delay);
  }

  function renderFlashcardCurrent() {
    const p = flashcard.problems[flashcard.idx];
    if (!p) {
      loadFlashcardDeck($('#fc-stage-select').value);
      return;
    }

    const ansText = flashcard.revealed
      ? (p.kind === 'compare' ? p.ansSymbol : String(p.ans))
      : '?';
    const ansCls = `fc-ans-box${flashcard.revealed ? ' is-revealed' : ''}`;
    const promptEl = $('#fc-prompt');
    const isLong = p.kind === 'chain' || p.kind === 'compare';
    promptEl.classList.toggle('is-long', isLong);

    if (p.kind === 'make10-blank') {
      promptEl.innerHTML = `${p.a} ${styleOpSpan('+')} <span class="${ansCls}">${ansText}</span> = 10`;
    } else if (p.kind === 'unknown-add-right') {
      promptEl.innerHTML = `${p.a} ${styleOpSpan('+')} <span class="${ansCls}">${ansText}</span> = ${p.b}`;
    } else if (p.kind === 'unknown-add-left') {
      promptEl.innerHTML = `<span class="${ansCls}">${ansText}</span> ${styleOpSpan('+')} ${p.a} = ${p.b}`;
    } else if (p.kind === 'unknown-sub-right') {
      promptEl.innerHTML = `${p.a} ${styleOpSpan('-')} <span class="${ansCls}">${ansText}</span> = ${p.b}`;
    } else if (p.kind === 'unknown-sub-left') {
      promptEl.innerHTML = `<span class="${ansCls}">${ansText}</span> ${styleOpSpan('-')} ${p.a} = ${p.b}`;
    } else if (p.kind === 'chain') {
      promptEl.innerHTML = `${p.a} ${styleOpSpan(p.op1)} ${p.b} ${styleOpSpan(p.op2)} ${p.c} = <span class="${ansCls}">${ansText}</span>`;
    } else if (p.kind === 'compare') {
      promptEl.innerHTML = `${styleExprHTML(p.leftExpr)} <span class="${ansCls}">${ansText}</span> ${styleExprHTML(p.rightExpr)}`;
    } else {
      promptEl.innerHTML = `${p.a} ${styleOpSpan(p.op)} ${p.b} = <span class="${ansCls}">${ansText}</span>`;
    }

    $('#fc-counter').textContent = `第 ${flashcard.idx + 1} / ${flashcard.problems.length} 题`;
    $('#fc-tip').textContent = flashcard.revealed
      ? `💡 ${p.analysis.shortTip}`
      : '按「空格键」或点击画面揭晓答案，再点切换下一题';
    $('#fc-btn-reveal').textContent = flashcard.revealed ? '⏭️ 下一题 (空格)' : '👁️ 揭晓答案 (空格)';
    scheduleFlashcardAuto();
  }

  function revealFlashcardAnswer() {
    if (flashcard.revealed) {
      nextFlashcardQuestion();
      return;
    }
    flashcard.revealed = true;
    ReminderKit.playSound('correct', state.soundEnabled, 2);
    renderFlashcardCurrent();
  }

  function nextFlashcardQuestion() {
    flashcard.idx += 1;
    if (flashcard.idx >= flashcard.problems.length) {
      loadFlashcardDeck($('#fc-stage-select').value);
      return;
    }
    flashcard.revealed = false;
    renderFlashcardCurrent();
  }

  function openFlashcardDialog(stageHint = '') {
    if (!flashcardDialogEl) return;
    const targetStage = (MathEngine.STAGE_ORDER && MathEngine.STAGE_ORDER.includes(stageHint))
      ? stageHint
      : (MathEngine.STAGE_ORDER && MathEngine.STAGE_ORDER.includes($('#quiz-stage-select').value) ? $('#quiz-stage-select').value : 'carry20');
    flashcard.autoMs = Number($('#fc-auto-select')?.value || 0);
    flashcard.paused = false;
    flashcardDialogEl.showModal();
    loadFlashcardDeck(targetStage);
  }

  /* ==================== 绑定所有事件监听器 ==================== */

  function bindEvents() {
    // 通用视图切换 + 首页启动菜单 + 家长区次导航
    $$('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ReminderKit.playSound('tap', state.soundEnabled);
        switchTab(btn.dataset.tab);
      });
    });
    $('#btn-brand-home')?.addEventListener('click', () => {
      ReminderKit.playSound('tap', state.soundEnabled);
      switchTab('home');
    });
    $$('[data-home-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ReminderKit.playSound('tap', state.soundEnabled);
        switchHomePage(btn.dataset.homePage || 'main');
      });
    });
    $$('[data-home-practice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stg = btn.dataset.homePractice || 'daily';
        const sel = $('#quiz-stage-select');
        if (sel) sel.value = stg;
        ReminderKit.playSound('tap', state.soundEnabled);
        switchTab('practice');
        startQuizSession();
      });
    });
    $$('[data-home-comp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mod = btn.dataset.homeComp || 'all';
        ReminderKit.playSound('tap', state.soundEnabled);
        switchTab('comprehensive');
        if (compHubApi) compHubApi.selectModule(mod);
      });
    });
    $$('.psub-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.parentTab));
    });
    $('#btn-exit-parent')?.addEventListener('click', () => switchTab('home'));
    $('#btn-parent-review')?.addEventListener('click', openPaperReviewDialog);
    $('#btn-parent-flashcard')?.addEventListener('click', () => openFlashcardDialog($('#quiz-stage-select').value));
    $('#header-streak')?.addEventListener('click', () => switchTab('cabin'));

    // 🗺️ 星际藏宝大地图「🚀 一键出发」：火箭直接飞去推荐/半解锁宝箱并弹出解锁气泡！
    const triggerHomeVoyage = () => {
      if (window.StarMap && window.StarMap.isInitialized() && document.body.classList.contains('view-home') && currentHomePage === 'main') {
        window.StarMap.flyToRecommended(false);
        return;
      }
      const v = MathEngine.getDailyVoyageState(state);
      launchDailyVoyage(v.bothDone, false, 'auto');
    };
    $('#btn-voyage-launch')?.addEventListener('click', triggerHomeVoyage);
    $('#btn-home-motion')?.addEventListener('click', () => {
      if (!window.StarMap) return;
      const paused = window.StarMap.togglePause();
      const btn = $('#btn-home-motion');
      const pIco = btn?.querySelector('.s3d-ico-pause');
      const playIco = btn?.querySelector('.s3d-ico-play');
      if (pIco) pIco.hidden = paused;
      if (playIco) playIco.hidden = !paused;
      if (btn) btn.setAttribute('aria-label', paused ? '继续星空动画' : '暂停星空动画');
    });
    $('#btn-cabin-go-daily')?.addEventListener('click', () => {
      const v = MathEngine.getDailyVoyageState(state);
      launchDailyVoyage(v.bothDone, false);
    });
    $('#select-parent-voyage-stage')?.addEventListener('change', (e) => {
      const val = e.target.value;
      state.voyageStageOverride = val === 'auto' ? '' : val;
      MathEngine.saveState(state);
      renderHomeView(false);
    });
    $('#cabin-ship-wardrobe')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ship-icon]');
      if (!btn || btn.disabled) return;
      state.activeShip = btn.dataset.shipIcon;
      MathEngine.saveState(state);
      syncPrefsToCloud({ activeShip: state.activeShip });
      ReminderKit.playSound('match', state.soundEnabled);
      updatePlanetUI();
      renderCabinView();
    });
    $('#btn-use-shield')?.addEventListener('click', () => {
      if (MathEngine.applyStreakShield(state)) {
        syncPrefsToCloud({ shieldUsedDates: state.shieldUsedDates });
        ReminderKit.playSound('celebrate', state.soundEnabled);
        updateHeaderStats();
        renderCabinView();
      }
    });
    $('#btn-dismiss-pwa-tip')?.addEventListener('click', () => {
      state.dismissPwaTip = true;
      MathEngine.saveState(state);
      const tip = $('#cabin-pwa-tip');
      if (tip) tip.hidden = true;
    });

    // 闯关提示框内「🪄 看 30 秒秘籍」一键直通对应招式
    $('#btn-hint-secret')?.addEventListener('click', (e) => {
      const sid = e.currentTarget.dataset.secretId;
      switchTab('learn');
      if (sid && window.LearnHub) {
        window.LearnHub.selectSecret(sid);
      }
    });

    // 音效开关（顶栏与 3D 首页悬浮按钮共用同一逻辑）
    const toggleSoundPref = () => {
      state.soundEnabled = !state.soundEnabled;
      MathEngine.saveState(state);
      const st = ApiClient && ApiClient.getActiveStudent();
      if (st && ApiClient.isBackendAvailable()) {
        ApiClient.updateStudent(st.id, { sound_enabled: state.soundEnabled }).catch(() => {});
      }
      updateHeaderStats();
      if (state.soundEnabled) ReminderKit.playSound('correct', true);
    };
    $('#btn-sound-toggle').addEventListener('click', toggleSoundPref);
    $('#btn-home-sound')?.addEventListener('click', toggleSoundPref);

    // 家庭同步弹窗打开与切换
    const openFamilyDialog = () => {
      renderFamilyDialog();
      familyDialogEl.showModal();
    };
    $('#btn-family-open').addEventListener('click', openFamilyDialog);
    $('#btn-diag-open-sync').addEventListener('click', openFamilyDialog);
    $('#btn-cta-enable-cloud').addEventListener('click', openFamilyDialog);

    $$('[data-fam-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.famMode;
        $$('[data-fam-mode]').forEach((b) => b.classList.toggle('is-active', b === btn));
        $('#form-family-create').hidden = mode !== 'create';
        $('#form-family-join').hidden = mode !== 'join';
      });
    });

    $('#create-avatar-picker').addEventListener('click', (e) => {
      const btn = e.target.closest('.avatar-opt');
      if (!btn) return;
      selectedCreateAvatar = btn.dataset.avatar;
      $$('#create-avatar-picker .avatar-opt').forEach((b) => b.classList.toggle('is-selected', b === btn));
    });

    $('#form-family-create').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('#fam-create-err');
      errEl.hidden = true;
      try {
        const { activeStudent } = await ApiClient.createFamily({
          child_name: $('#fam-child-name').value.trim() || '乐乐',
          avatar: selectedCreateAvatar,
          grade: $('#fam-grade').value,
          parent_pin: $('#fam-pin').value.trim(),
        });
        if (activeStudent) {
          await ApiClient.syncLocalToCloud(activeStudent.id, state).catch(() => {});
        }
        await pullActiveStudentFromCloud();
        renderFamilyDialog();
        refreshDiagnosisView();
      } catch (err) {
        errEl.textContent = err.message || '创建失败，请检查网络连接';
        errEl.hidden = false;
      }
    });

    $('#form-family-join').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('#fam-join-err');
      errEl.hidden = true;
      try {
        await ApiClient.joinFamily($('#fam-join-code').value.trim());
        await pullActiveStudentFromCloud();
        renderFamilyDialog();
        refreshDiagnosisView();
      } catch (err) {
        errEl.textContent = err.message || '绑定失败，请核对家庭码';
        errEl.hidden = false;
      }
    });

    $('#btn-copy-code').addEventListener('click', async () => {
      const code = $('#display-family-code').textContent.trim();
      try {
        await navigator.clipboard.writeText(code);
        $('#btn-copy-code').textContent = '✅ 已复制';
        setTimeout(() => { $('#btn-copy-code').textContent = '📋 复制'; }, 1600);
      } catch {
        // fallback ignored
      }
    });

    $('#student-cards').addEventListener('click', async (e) => {
      const btn = e.target.closest('.student-card-btn');
      if (!btn) return;
      ApiClient.setActiveStudentId(Number(btn.dataset.studentId));
      await pullActiveStudentFromCloud();
      renderFamilyDialog();
      refreshDiagnosisView();
    });

    $('#form-add-student').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('#add-st-name').value.trim();
      if (!name) return;
      await ApiClient.addStudent({ name, avatar: $('#add-st-avatar').value, grade: '一年级' });
      $('#add-st-name').value = '';
      $('#add-student-details').open = false;
      await pullActiveStudentFromCloud();
      renderFamilyDialog();
    });

    $('#form-set-pin').addEventListener('submit', async (e) => {
      e.preventDefault();
      const msgEl = $('#pin-msg');
      msgEl.hidden = true;
      try {
        await ApiClient.setParentPin($('#pin-old').value.trim(), $('#pin-new').value.trim());
        $('#pin-old').value = '';
        $('#pin-new').value = '';
        renderFamilyDialog();
        msgEl.textContent = '✅ 家长锁已更新';
        msgEl.style.color = 'var(--green)';
        msgEl.hidden = false;
      } catch (err) {
        msgEl.textContent = err.message || '更新失败';
        msgEl.style.color = 'var(--red)';
        msgEl.hidden = false;
      }
    });

    $('#btn-family-logout').addEventListener('click', async () => {
      await ApiClient.logoutFamily();
      updateHeaderStats();
      renderFamilyDialog();
      refreshDiagnosisView();
    });

    // 家长端：极简返回键 + 4大类别钻取 + 三步出卷向导 + 单主题分屏切换
    $('#select-mission-history')?.addEventListener('change', (e) => {
      selectedParentMissionId = e.target.value || '';
      renderParentMissionCard();
    });
    $('#btn-pmis-view-latest')?.addEventListener('click', () => {
      const history = MathEngine.getDailyMissionHistory(
        state,
        (k) => (LOCAL_COMP_KIND_NAMES[k] && LOCAL_COMP_KIND_NAMES[k][1]) || k
      );
      if (history.length > 0) {
        ReminderKit.playSound('tap', state.soundEnabled);
        selectedParentMissionId = history[0].id;
        renderParentMissionCard();
      }
    });
    $('#btn-pmis-open-diag')?.addEventListener('click', () => {
      ReminderKit.playSound('tap', state.soundEnabled);
      switchTab('diagnosis');
      setDiagPane('overview');
    });
    $('#btn-parent-back')?.addEventListener('click', () => {
      ReminderKit.playSound('tap', state.soundEnabled);
      handleParentBack();
    });
    $$('[data-pcat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ReminderKit.playSound('tap', state.soundEnabled);
        openParentCategory(btn.dataset.pcat);
      });
    });
    $$('[data-open-wizard]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ReminderKit.playSound('tap', state.soundEnabled);
        const w = btn.dataset.openWizard;
        if (w === 'print') {
          switchTab('print');
          setPrintStep(1, false);
        } else if (w === 'exam') {
          switchTab('exam');
          setExamStep(1, false);
        }
      });
    });
    $$('[data-open-diag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ReminderKit.playSound('tap', state.soundEnabled);
        switchTab('diagnosis');
        setDiagPane(btn.dataset.openDiag);
      });
    });
    $$('[data-open-rem]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ReminderKit.playSound('tap', state.soundEnabled);
        switchTab('reminder');
        setRemPane(btn.dataset.openRem);
      });
    });

    // 算术题单 3 步向导导航
    $$('[data-print-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ReminderKit.playSound('tap', state.soundEnabled);
        setPrintStep(Number(btn.dataset.printStep));
      });
    });
    $$('[data-print-next]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ReminderKit.playSound('tap', state.soundEnabled);
        setPrintStep(Number(btn.dataset.printNext));
      });
    });
    $('#btn-print-regen-top')?.addEventListener('click', regeneratePrintSheet);

    // 综合出卷 3 步向导导航 + 范围卡片同步
    $$('[data-exam-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ReminderKit.playSound('tap', state.soundEnabled);
        setExamStep(Number(btn.dataset.examStep));
      });
    });
    $$('[data-exam-next]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ReminderKit.playSound('tap', state.soundEnabled);
        setExamStep(Number(btn.dataset.examNext));
      });
    });
    $$('#exam-mode-cards [data-exam-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ReminderKit.playSound('tap', state.soundEnabled);
        const m = btn.dataset.examMode || 'full';
        examConfig.mode = m;
        const sel = $('#exam-select-mode');
        if (sel) sel.value = m;
        const secCard = $('#exam-sec-card');
        if (secCard) secCard.hidden = m !== 'full';
        $$('#exam-mode-cards [data-exam-mode]').forEach((b) => b.classList.toggle('is-picked', b === btn));
      });
    });

    // 学情 / 提醒 / AI 专注分屏切换
    $$('#diag-pane-tabs .pseg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        ReminderKit.playSound('tap', state.soundEnabled);
        setDiagPane(btn.dataset.diagPane);
      });
    });
    // 快慢与题型筛选 + 一键直达专练 + 口算/综合明细切换
    $('#diag-speed-domain-bar')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-speed-domain]');
      if (!btn) return;
      diagSpeedDomain = btn.dataset.speedDomain || 'all';
      $$('#diag-speed-domain-bar [data-speed-domain]').forEach((b) => b.classList.toggle('is-active', b === btn));
      ReminderKit.playSound('tap', state.soundEnabled);
      renderSpeedAndBehaviorPane(lastDiagnosisReport || buildLocalDiagnosisFallback());
    });
    $('#diag-comp-mod-bar')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ck-mod]');
      if (!btn) return;
      diagCompModFilter = btn.dataset.ckMod || 'all';
      $$('#diag-comp-mod-bar [data-ck-mod]').forEach((b) => b.classList.toggle('is-active', b === btn));
      ReminderKit.playSound('tap', state.soundEnabled);
      renderSpeedAndBehaviorPane(lastDiagnosisReport || buildLocalDiagnosisFallback());
    });
    $('#diag-notable-tabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-notable-tab]');
      if (!btn) return;
      diagNotableTab = btn.dataset.notableTab || 'arith';
      $$('#diag-notable-tabs [data-notable-tab]').forEach((b) => b.classList.toggle('is-active', b === btn));
      ReminderKit.playSound('tap', state.soundEnabled);
      renderNotableTables(lastDiagnosisReport || buildLocalDiagnosisFallback());
    });
    $('#panel-diagnosis')?.addEventListener('click', (e) => {
      const jumpBtn = e.target.closest('[data-jump-domain]');
      if (!jumpBtn) return;
      ReminderKit.playSound('tap', state.soundEnabled);
      const dom = jumpBtn.dataset.jumpDomain;
      const mod = jumpBtn.dataset.jumpMod || 'all';
      const target = jumpBtn.dataset.jumpTarget || '';
      if (dom === 'comp' && compHubApi) {
        switchTab('comprehensive');
        compHubApi.practiceKind(mod, target);
      } else {
        const sel = $('#quiz-stage-select');
        if (sel && target && Array.from(sel.options).some((o) => o.value === target)) {
          sel.value = target;
        }
        switchTab('practice');
        startQuizSession();
      }
    });
    $$('#rem-pane-tabs .pseg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        ReminderKit.playSound('tap', state.soundEnabled);
        setRemPane(btn.dataset.remPane);
      });
    });
    $$('#pai-pane-tabs .pseg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        ReminderKit.playSound('tap', state.soundEnabled);
        setPaiPane(btn.dataset.paiPane);
      });
    });

    $$('[data-pquick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ReminderKit.playSound('tap', state.soundEnabled);
        runParentQuickAction(btn.dataset.pquick);
      });
    });
    $$('[data-ai-tpl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ReminderKit.playSound('tap', state.soundEnabled);
        sendParentAiTask({ templateId: btn.dataset.aiTpl });
      });
    });
    $('#phome-ai-quickform')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = $('#phome-ai-input');
      const val = (inp?.value || '').trim();
      if (!val) {
        switchTab('parent-ai');
        return;
      }
      inp.value = '';
      sendParentAiTask({ message: val });
    });
    $('#pai-chat-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = $('#pai-chat-input');
      const val = (inp?.value || '').trim();
      if (!val) return;
      inp.value = '';
      sendParentAiTask({ message: val });
    });
    $('#btn-pai-photo')?.addEventListener('click', openPhotoScanDialog);
    $('#btn-pai-clear')?.addEventListener('click', () => {
      parentAi.history = [];
      parentAi.welcomed = false;
      ensureParentAiWelcome();
    });
    $('#btn-pai-print')?.addEventListener('click', handleAiSheetPrint);
    $('#btn-pai-dispatch-kid')?.addEventListener('click', dispatchAiProblemsToKid);
    $('#btn-pai-toggle-ans')?.addEventListener('click', () => {
      parentAi.showAnswer = !parentAi.showAnswer;
      renderAiCustomPreview();
    });
    $('#pai-messages')?.addEventListener('click', (e) => {
      const fuBtn = e.target.closest('[data-pai-followup]');
      if (fuBtn) {
        ReminderKit.playSound('tap', state.soundEnabled);
        sendParentAiTask({ message: fuBtn.dataset.paiFollowup });
        return;
      }
      const exBtn = e.target.closest('[data-pai-exec]');
      if (!exBtn) return;
      const act = exBtn.dataset.paiExec;
      if (act === 'print-ai') {
        handleAiSheetPrint();
      } else if (act === 'dispatch-kid') {
        dispatchAiProblemsToKid();
      } else if (act === 'open-arith') {
        const stg = exBtn.dataset.stage || 'carry20';
        printConfig.stage = stg;
        $$('#panel-print .stage-chip').forEach((c) => c.classList.toggle('is-selected', c.dataset.stage === stg));
        syncPrintControlsFromConfig();
        regeneratePrintSheet();
        switchTab('print');
      } else if (act === 'go-kid-arith') {
        const stg = exBtn.dataset.stage || 'carry20';
        if ($('#quiz-stage-select')) $('#quiz-stage-select').value = stg;
        switchTab('practice');
        startQuizSession();
      } else if (act === 'open-exam') {
        jumpToModulePrint(exBtn.dataset.mode || 'full', exBtn.dataset.diff || 'standard');
      } else if (act === 'go-kid-comp') {
        switchTab('comprehensive');
        if (compHubApi) compHubApi.selectModule(exBtn.dataset.mode || 'all');
      }
    });

    // 学情诊断与举一反三操作
    $('#btn-diag-refresh').addEventListener('click', refreshDiagnosisView);
    $('#btn-diag-paper-review')?.addEventListener('click', openPaperReviewDialog);
    $('#btn-diag-photo-scan')?.addEventListener('click', openPhotoScanDialog);
    $('#btn-parent-photo-scan')?.addEventListener('click', openPhotoScanDialog);
    $('#btn-exam-photo-scan')?.addEventListener('click', openPhotoScanDialog);
    $('#btn-ai-weekly-advice')?.addEventListener('click', requestAiWeeklyAdvice);

    $('#diag-ai-weekly-box')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-wk-print]');
      if (btn) jumpToModulePrint(btn.dataset.wkPrint);
    });

    $('#btn-ai-wait-cancel')?.addEventListener('click', () => {
      const cb = aiWaitState.onCancel;
      hideAiWaitOverlay();
      if (cb) cb();
    });
    $('#btn-tts-stop')?.addEventListener('click', () => {
      if (ReminderKit && ReminderKit.stopSpeaking) ReminderKit.stopSpeaking();
    });

    if (photoScanDialogEl) {
      photoScanDialogEl.addEventListener('close', () => { photoScanDialogEl.returnValue = ''; });
      $('#photo-scan-input')?.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) handlePhotoScanFile(f);
        e.target.value = '';
      });
      $('#photo-scan-result')?.addEventListener('click', (e) => {
        const pBtn = e.target.closest('[data-ps-practice-mod]');
        if (pBtn) {
          const mod = pBtn.dataset.psPracticeMod;
          const kind = pBtn.dataset.psPracticeKind;
          photoScanDialogEl.close('');
          switchTab('comprehensive');
          if (compHubApi && compHubApi.practiceKind) compHubApi.practiceKind(mod, kind);
          return;
        }
        const prBtn = e.target.closest('[data-ps-print-mod]');
        if (prBtn) {
          photoScanDialogEl.close('');
          jumpToModulePrint(prBtn.dataset.psPrintMod, prBtn.dataset.psPrintDiff || 'standard');
        }
      });
    }
    $('#btn-adaptive-regen').addEventListener('click', loadAdaptivePreview);

    $('#btn-adaptive-quiz').addEventListener('click', () => {
      $('#quiz-stage-select').value = 'adaptive';
      switchTab('practice');
      const setForQuiz = lastAdaptiveSet ? lastAdaptiveSet.slice(0, 10) : null;
      startQuizSession(setForQuiz);
    });

    $('#btn-adaptive-print').addEventListener('click', async () => {
      printConfig.stage = 'weak';
      printConfig.hintMode = 'branch-blank';
      printConfig.count = 18;
      printConfig.cols = 3;
      syncPrintControlsFromConfig();
      await regeneratePrintSheet();
      switchTab('print');
    });

    // 关闭顶部提示横幅
    $('#btn-banner-close').addEventListener('click', () => {
      $('#smart-banner').hidden = true;
    });

    // 打印页：阶段选择
    $$('.stage-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const stage = chip.dataset.stage;
        printConfig.stage = stage;
        const meta = MathEngine.STAGE_META[stage];
        if (meta && meta.defaultHintMode) {
          printConfig.hintMode = meta.defaultHintMode;
          if (printConfig.hintMode === 'none') {
            printConfig.count = 30;
            printConfig.cols = 3;
          } else {
            printConfig.count = 18;
            printConfig.cols = 3;
          }
        }
        syncPrintControlsFromConfig();
        regeneratePrintSheet();
      });
    });

    // 打印页：细化选择与提示模式
    $('#select-carry-focus').addEventListener('change', (e) => {
      printConfig.carryFocus = e.target.value;
      regeneratePrintSheet();
    });

    $('#select-borrow-method')?.addEventListener('change', (e) => {
      printConfig.borrowMethod = e.target.value;
      regeneratePrintSheet();
    });

    $('#select-within10-op').addEventListener('change', (e) => {
      printConfig.within10Op = e.target.value;
      regeneratePrintSheet();
    });

    $('#select-within100-1d-focus')?.addEventListener('change', (e) => {
      printConfig.within1001dFocus = e.target.value;
      regeneratePrintSheet();
    });

    $$('input[name="hint-mode"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        printConfig.hintMode = e.target.value;
        // 切换纯题或带图时，自动微调合适题数避免溢出 A4
        if (printConfig.hintMode === 'none' && printConfig.count < 24) {
          printConfig.count = 30;
        } else if (printConfig.hintMode !== 'none' && printConfig.count > 24) {
          printConfig.count = 18;
          printConfig.cols = 3;
        }
        syncPrintControlsFromConfig();
        regeneratePrintSheet();
      });
    });

    $('#select-count').addEventListener('change', (e) => {
      printConfig.count = Number(e.target.value);
      regeneratePrintSheet();
    });

    $('#select-cols').addEventListener('change', (e) => {
      printConfig.cols = Number(e.target.value);
      renderPrintSheet();
    });

    $('#select-sheet-copies')?.addEventListener('change', (e) => {
      printConfig.copies = Number(e.target.value) || 1;
      regeneratePrintSheet();
    });

    $('#input-child-name').addEventListener('input', (e) => {
      state.childName = e.target.value.trim();
      MathEngine.saveState(state);
      const examNameInput = $('#exam-input-name');
      if (examNameInput && examNameInput.value !== state.childName) {
        examNameInput.value = state.childName;
      }
      renderPrintSheet();
      renderExamPaper();
    });

    $('#chk-chant-bar').addEventListener('change', (e) => {
      printConfig.showChantBar = e.target.checked;
      renderPrintSheet();
    });

    $('#chk-boost-weak').addEventListener('change', (e) => {
      printConfig.boostWeak = e.target.checked;
      regeneratePrintSheet();
    });

    $('#chk-answer-key').addEventListener('change', (e) => {
      printConfig.showAnswerKey = e.target.checked;
      renderPrintSheet();
    });

    $('#chk-mono-ink').addEventListener('change', (e) => {
      printConfig.monoInk = e.target.checked;
      renderPrintSheet();
    });

    $('#btn-regenerate').addEventListener('click', regeneratePrintSheet);
    $('#btn-print-now').addEventListener('click', handlePrintAction);
    $('#btn-print-top').addEventListener('click', handlePrintAction);
    $('#btn-jump-exam-from-print')?.addEventListener('click', () => switchTab('exam'));
    $('#btn-jump-timer').addEventListener('click', () => {
      switchTab('reminder');
      setRemPane('timer');
    });
    $('#btn-open-flashcard-print')?.addEventListener('click', () => openFlashcardDialog(printConfig.stage));
    $('#btn-open-flashcard')?.addEventListener('click', () => openFlashcardDialog($('#quiz-stage-select').value));
    $('#btn-open-paper-review')?.addEventListener('click', openPaperReviewDialog);

    // 综合试卷一键出卷事件绑定
    $('#exam-select-mode')?.addEventListener('change', (e) => {
      examConfig.mode = e.target.value || 'full';
      regenerateExamPaper();
    });

    $('#diag-comp-grid')?.addEventListener('click', (e) => {
      const pBtn = e.target.closest('[data-dc-practice]');
      if (pBtn) {
        const mod = pBtn.dataset.dcPractice;
        switchTab('comprehensive');
        if (compHubApi) compHubApi.selectModule(mod);
        return;
      }
      const prBtn = e.target.closest('[data-dc-print]');
      if (prBtn) {
        jumpToModulePrint(prBtn.dataset.dcPrint);
      }
    });

    $$('input[name="exam-difficulty"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        examConfig.difficulty = e.target.value;
        regenerateExamPaper();
      });
    });

    ['sec1', 'sec2', 'sec3', 'sec4', 'sec5', 'sec6', 'sec7'].forEach((secKey) => {
      $(`#chk-exam-${secKey}`)?.addEventListener('change', (e) => {
        examConfig[secKey] = e.target.checked;
        const anyOn = examConfig.sec1 || examConfig.sec2 || examConfig.sec3 || examConfig.sec4 || examConfig.sec5 || examConfig.sec6 || examConfig.sec7;
        if (!anyOn) {
          examConfig[secKey] = true;
          e.target.checked = true;
          return;
        }
        renderExamPaper();
      });
    });

    $('#exam-input-title')?.addEventListener('input', (e) => {
      examConfig.customTitle = e.target.value;
      renderExamPaper();
    });

    $('#exam-input-class')?.addEventListener('input', (e) => {
      examConfig.className = e.target.value.trim();
      renderExamPaper();
    });

    $('#exam-input-name')?.addEventListener('input', (e) => {
      state.childName = e.target.value.trim();
      MathEngine.saveState(state);
      const printNameInput = $('#input-child-name');
      if (printNameInput && printNameInput.value !== state.childName) {
        printNameInput.value = state.childName;
      }
      renderPrintSheet();
      renderExamPaper();
    });

    $('#chk-exam-answer')?.addEventListener('change', (e) => {
      examConfig.showAnswerKey = e.target.checked;
      renderExamPaper();
    });

    $('#chk-exam-parent-note')?.addEventListener('change', (e) => {
      examConfig.showParentNote = e.target.checked;
      renderExamPaper();
    });

    $('#chk-exam-mono')?.addEventListener('change', (e) => {
      examConfig.monoInk = e.target.checked;
      renderExamPaper();
    });

    $('#btn-exam-regen')?.addEventListener('click', regenerateExamPaper);
    $('#btn-exam-regen-top')?.addEventListener('click', regenerateExamPaper);
    $('#btn-exam-print')?.addEventListener('click', handleExamPrintAction);
    $('#btn-exam-print-top')?.addEventListener('click', handleExamPrintAction);
    $('#btn-exam-toggle-ans')?.addEventListener('click', () => {
      examConfig.showAnswerKey = !examConfig.showAnswerKey;
      const chk = $('#chk-exam-answer');
      if (chk) chk.checked = examConfig.showAnswerKey;
      renderExamPaper();
    });

    // 纸质卷错题回录弹窗事件
    if (paperReviewDialogEl) {
      paperReviewDialogEl.addEventListener('close', () => { paperReviewDialogEl.returnValue = ''; });
      $('#pr-sheet-tabs')?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-pr-seed]');
        if (!btn) return;
        selectPaperReviewSheet(btn.dataset.prSeed);
      });
      $('#pr-problem-grid')?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-pr-fid]');
        if (!btn) return;
        const fid = btn.dataset.prFid;
        const curr = paperReview.marks[fid] || '';
        if (curr === '') paperReview.marks[fid] = 'wrong';
        else if (curr === 'wrong') paperReview.marks[fid] = 'slow';
        else delete paperReview.marks[fid];
        ReminderKit.playSound('tap', state.soundEnabled);
        renderPaperReviewUI();
      });
      $('#btn-pr-save')?.addEventListener('click', saveCurrentPaperReview);
      $('#btn-pr-print-weak')?.addEventListener('click', () => {
        paperReviewDialogEl.close('');
        jumpToWeakPrint();
      });
    }

    // 星际航行图鉴与飞船换装弹窗事件
    $('#btn-open-planets')?.addEventListener('click', openPlanetDialog);
    $('#btn-progress-planet')?.addEventListener('click', openPlanetDialog);
    $('#btn-brand-planets')?.addEventListener('click', openPlanetDialog);
    if (planetDialogEl) {
      planetDialogEl.addEventListener('close', () => { planetDialogEl.returnValue = ''; });
      $('#ship-wardrobe')?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-ship-icon]');
        if (!btn || btn.disabled) return;
        state.activeShip = btn.dataset.shipIcon;
        MathEngine.saveState(state);
        syncPrefsToCloud({ activeShip: state.activeShip });
        ReminderKit.playSound('match', state.soundEnabled);
        updatePlanetUI();
        renderPlanetDialog();
      });
    }

    // 课堂 3 分钟闪卡大屏事件
    if (flashcardDialogEl) {
      flashcardDialogEl.addEventListener('close', () => {
        clearFlashcardTimer();
        flashcardDialogEl.returnValue = '';
      });
      $('#fc-stage-select')?.addEventListener('change', (e) => {
        loadFlashcardDeck(e.target.value);
      });
      $('#fc-auto-select')?.addEventListener('change', (e) => {
        flashcard.autoMs = Number(e.target.value || 0);
        flashcard.paused = false;
        scheduleFlashcardAuto();
      });
      $('#fc-btn-pause')?.addEventListener('click', () => {
        flashcard.paused = !flashcard.paused;
        scheduleFlashcardAuto();
      });
      $('#fc-board')?.addEventListener('click', () => revealFlashcardAnswer());
      $('#fc-btn-reveal')?.addEventListener('click', () => revealFlashcardAnswer());
      $('#fc-btn-next')?.addEventListener('click', () => nextFlashcardQuestion());
      $('#fc-btn-speak')?.addEventListener('click', () => {
        const p = flashcard.problems[flashcard.idx];
        if (p) ReminderKit.speakZh(formatSpokenQuestion(p));
      });
    }

    // 秘籍页事件统一交由 learn-hub.js 处理

    // 在线口算页（平板儿童模式控制）
    $$('.theme-pill').forEach((btn) => {
      btn.addEventListener('click', () => applyKidTheme(btn.dataset.kidTheme));
    });
    $('#btn-kid-focus')?.addEventListener('click', () => setKidFocusMode(!quiz.focusMode));
    $('#btn-kid-focus-m')?.addEventListener('click', () => setKidFocusMode(!quiz.focusMode));
    $('#btn-theme-cycle')?.addEventListener('click', () => {
      const order = ['sky', 'meadow', 'space'];
      const curr = state.kidTheme || 'sky';
      const next = order[(order.indexOf(curr) + 1) % order.length];
      applyKidTheme(next);
    });
    $('#btn-comp-theme-cycle')?.addEventListener('click', () => {
      const order = ['sky', 'meadow', 'space'];
      const curr = state.kidTheme || 'sky';
      const next = order[(order.indexOf(curr) + 1) % order.length];
      ReminderKit.playSound('tap', state.soundEnabled);
      applyKidTheme(next);
    });
    $('#btn-hint-close')?.addEventListener('click', () => {
      $('#quiz-hint-box').hidden = true;
    });
    $('#btn-quiz-speak')?.addEventListener('click', speakCurrentQuestion);
    $('#btn-quiz-start').addEventListener('click', () => startQuizSession());
    $('#quiz-stage-select').addEventListener('change', () => startQuizSession());
    $('#btn-quiz-hint').addEventListener('click', () => revealQuizHint());
    $('#btn-arith-escalate')?.addEventListener('click', () => escalateArithRung());
    $('#btn-arith-replay')?.addEventListener('click', () => {
      ReminderKit.playSound('tap', state.soundEnabled);
      renderArithRung();
    });
    $('#arith-step-dots')?.addEventListener('click', (e) => {
      const dot = e.target.closest('[data-arith-jump]');
      if (!dot || dot.disabled) return;
      ReminderKit.playSound('tap', state.soundEnabled);
      arithCoachRungIdx = Number(dot.dataset.arithJump) || 0;
      renderArithRung();
    });
    $('#btn-arith-secret')?.addEventListener('click', (e) => {
      const sid = e.currentTarget.dataset.secretId;
      $('#arith-help-dialog')?.close();
      switchTab('learn');
      if (sid && window.LearnHub && typeof window.LearnHub.selectSecret === 'function') {
        window.LearnHub.selectSecret(sid);
      }
    });
    window.addEventListener('mathrocket:viewport', () => fitArithDialogLayout());
    $('#btn-timer-toggle')?.addEventListener('click', () => {
      state.showQuizTimer = !state.showQuizTimer;
      MathEngine.saveState(state);
      syncPrefsToCloud({ showQuizTimer: state.showQuizTimer });
      const sec = quiz.active ? `${((Date.now() - quiz.qStartTime) / 1000).toFixed(1)}s` : '0.0s';
      updateTimerToggleUI(sec);
    });
    $('#btn-vertical-toggle')?.addEventListener('click', () => {
      state.verticalMode = !state.verticalMode;
      MathEngine.saveState(state);
      syncPrefsToCloud({ verticalMode: state.verticalMode });
      const vBtn = $('#btn-vertical-toggle');
      if (vBtn) vBtn.setAttribute('aria-pressed', String(state.verticalMode));
      const vLabel = $('#vertical-toggle-label');
      if (vLabel) vLabel.textContent = state.verticalMode ? '横式算' : '竖式算';
      quiz.input = '';
      quiz.vert = { activeSlot: 'ones', ones: '', tens: '', carryOn: false, borrowOn: false };
      renderQuizPrompt();
    });
    $('#quiz-vertical-board')?.addEventListener('click', (e) => {
      const slotBtn = e.target.closest('[data-vslot]');
      if (slotBtn) {
        quiz.vert.activeSlot = slotBtn.dataset.vslot;
        ReminderKit.playSound('tap', state.soundEnabled);
        renderVerticalBoard();
        return;
      }
      const markBtn = e.target.closest('[data-vmark]');
      if (markBtn) {
        if (markBtn.dataset.vmark === 'carry') quiz.vert.carryOn = !quiz.vert.carryOn;
        else if (markBtn.dataset.vmark === 'borrow') quiz.vert.borrowOn = !quiz.vert.borrowOn;
        ReminderKit.playSound('tap', state.soundEnabled);
        renderVerticalBoard();
      }
    });
    $('#quiz-numpad').addEventListener('click', (e) => {
      const keyBtn = e.target.closest('.num-key');
      if (!keyBtn) return;
      handleNumpadKey(keyBtn.dataset.key);
    });
    $('#quiz-compare-pad')?.addEventListener('click', (e) => {
      const cmpBtn = e.target.closest('.cmp-key');
      if (!cmpBtn) return;
      submitCompareAnswer(cmpBtn.dataset.cmp);
    });

    // 支持电脑实体键盘在「在线闯关」与「课堂闪卡大屏」直接操作
    document.addEventListener('keydown', (e) => {
      if (flashcardDialogEl && flashcardDialogEl.open) {
        if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
        if (e.code === 'Space') {
          e.preventDefault();
          revealFlashcardAnswer();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          nextFlashcardQuestion();
        } else if (e.key === 'r' || e.key === 'R') {
          const p = flashcard.problems[flashcard.idx];
          if (p) ReminderKit.speakZh(formatSpokenQuestion(p));
        }
        return;
      }

      if (e.key === 'Escape' && quiz.focusMode && !(dialogEl && dialogEl.open)) {
        setKidFocusMode(false);
        return;
      }
      const practicePanel = $('#panel-practice');
      if (practicePanel.hidden) return;
      if (document.querySelector('dialog[open]')) return;
      if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;

      const currP = quiz.problems[quiz.idx];
      if (currP && currP.kind === 'compare') {
        if (e.key === '>' || e.key === '.' || e.key === 'ArrowRight') {
          e.preventDefault();
          submitCompareAnswer('>');
        } else if (e.key === '<' || e.key === ',' || e.key === 'ArrowLeft') {
          e.preventDefault();
          submitCompareAnswer('<');
        } else if (e.key === '=' || e.key === 'ArrowDown') {
          e.preventDefault();
          submitCompareAnswer('=');
        }
        return;
      }

      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleNumpadKey(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleNumpadKey('backspace');
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleNumpadKey('enter');
      }
    });

    // 双热力图切换与点击标红
    $('#heatmap-mode-tabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-hm-mode]');
      if (!btn) return;
      heatmapMode = btn.dataset.hmMode;
      renderHeatmap();
    });
    $('#heatmap-grid').addEventListener('click', (e) => {
      const cell = e.target.closest('.hm-cell');
      if (!cell) return;
      toggleHeatmapFact(cell.dataset.factId);
    });

    $('#btn-print-weak-from-map').addEventListener('click', jumpToWeakPrint);

    $('#btn-reset-stats').addEventListener('click', async () => {
      const fam = ApiClient && ApiClient.getFamily();
      const needPin = Boolean(fam && fam.has_parent_pin);
      const pinHtml = needPin
        ? '<p>已开启家长锁，请输入 4~6 位数字密码确认：</p><input type="password" id="modal-pin-input" inputmode="numeric" placeholder="输入家长锁密码" style="margin-top:6px;">'
        : '';
      const choice = await openModal({
        title: '确认清空所有熟练度记录？',
        html: `<p>清空后，36道进位题的热力图与云端诊断记录将恢复为「未测」，每日打卡天数会保留。</p>${pinHtml}`,
        buttons: [
          { label: '先留着', value: 'cancel', cls: 'btn btn-secondary', autofocus: true },
          { label: '确认清空', value: 'confirm', cls: 'btn btn-primary' },
        ],
      });
      if (choice === 'confirm') {
        const pinVal = needPin ? ($('#modal-pin-input')?.value || '') : '';
        const st = ApiClient && ApiClient.getActiveStudent();
        if (st && ApiClient.isBackendAvailable()) {
          try {
            await ApiClient.resetStats(st.id, pinVal);
          } catch (err) {
            await openModal({ title: '清空未通过', html: `<p>${err.message || '家长锁密码错误'}</p>` });
            return;
          }
        }
        state.stats = {};
        state.localErrorLogs = [];
        state.localAttemptLogs = [];
        state.localCompLogs = [];
        state.dailyMissions = [];
        state.activeDailyMissionId = '';
        selectedParentMissionId = '';
        MathEngine.saveState(state);
        updateHeaderStats();
        renderHeatmap();
        renderParentMissionCard();
        refreshDiagnosisView();
      }
    });

    // 提醒表单保存
    $('#reminder-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const enabled = $('#rem-enabled').checked;
      const time = $('#rem-time').value || '19:00';
      const message = $('#rem-message').value.trim() || '宝贝，今天的5分钟口算小飞船起飞啦！';
      const days = $$('#weekday-pills input:checked').map((el) => Number(el.value));

      state.reminder = {
        ...state.reminder,
        enabled,
        time,
        message,
        days: days.length > 0 ? days : [0, 1, 2, 3, 4, 5, 6],
        lastNotifiedDate: '',
      };
      MathEngine.saveState(state);

      if (enabled && ReminderKit.getNotificationStatus() === 'default') {
        await ReminderKit.requestNotificationPermission();
      }
      renderReminderUI();

      await openModal({
        title: '⏰ 提醒设置已保存！',
        html: `<p>已设定在每周选定日的 <strong>${time}</strong> 提醒练习。<br>提示：如果想在关闭浏览器后也能收到手机/电脑提醒，记得点击<strong>「导出手机/Mac日历提醒 (.ics)」</strong>加入系统日历哦！</p>`,
      });
    });

    $('#btn-test-notif').addEventListener('click', async () => {
      let status = ReminderKit.getNotificationStatus();
      if (status === 'default') {
        status = await ReminderKit.requestNotificationPermission();
      }
      renderReminderUI();
      ReminderKit.playSound('bell', state.soundEnabled);
      const msg = $('#rem-message').value.trim() || '宝贝，今天的5分钟口算小飞船起飞啦！';
      const sent = ReminderKit.showBrowserNotification('🚀 口算小飞船测试提醒', msg);
      if (!sent) {
        showSmartBanner(`🔔 测试提醒（页面横幅）：${msg}`, '知道了', () => {});
      }
    });

    $('#btn-download-ics').addEventListener('click', () => {
      const time = $('#rem-time').value || '19:00';
      const message = $('#rem-message').value.trim() || '宝贝，今天的5分钟口算小飞船起飞啦！';
      const days = $$('#weekday-pills input:checked').map((el) => Number(el.value));
      ReminderKit.downloadICSReminder({ time, message, days });
    });

    // 纸质卷小闹钟
    $$('.timer-presets .chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        clearInterval(paperTimer.intervalId);
        paperTimer.running = false;
        $$('.timer-presets .chip-btn').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        const mins = Number(btn.dataset.mins);
        paperTimer.totalSec = mins * 60;
        paperTimer.remainSec = mins * 60;
        $('#timer-sub').textContent = `已设定 ${mins} 分钟，准备好就开始！`;
        updatePaperTimerUI();
      });
    });

    $('#btn-timer-start').addEventListener('click', startOrPausePaperTimer);

    $('#btn-timer-reset').addEventListener('click', () => {
      clearInterval(paperTimer.intervalId);
      paperTimer.running = false;
      paperTimer.remainSec = paperTimer.totalSec;
      $('#timer-sub').textContent = '已重置，随时可以重新开始！';
      updatePaperTimerUI();
    });

    $('#btn-paper-checkin').addEventListener('click', async () => {
      clearInterval(paperTimer.intervalId);
      paperTimer.running = false;
      const usedSec = Math.max(1, paperTimer.totalSec - paperTimer.remainSec);
      MathEngine.recordPrintOrPaperCheckin(state, usedSec);
      const st = ApiClient && ApiClient.getActiveStudent();
      if (st && ApiClient.isBackendAvailable()) {
        ApiClient.logPaperCheckin(st.id, usedSec, MathEngine.getTodayStr()).catch(() => {});
      }
      updateHeaderStats();
      renderCheckinWall();
      updatePaperTimerUI();
      ReminderKit.playSound('celebrate', state.soundEnabled);

      const usedLabel = usedSec > 5 ? `本次用时约 ${Math.floor(usedSec / 60)}分${usedSec % 60}秒，` : '';
      await openModal({
        title: '🏅 纸质题单打卡成功！',
        html: `<p>${usedLabel}已为今天盖上金色小星星 ⭐！目前连续打卡 <strong>${MathEngine.getStreakDays(state)}</strong> 天。</p>`,
      });
    });
  }

  /* ==================== 初始化入口 ==================== */

  async function init() {
    $('#input-child-name').value = state.childName || '';
    const examNameInput = $('#exam-input-name');
    if (examNameInput) examNameInput.value = state.childName || '';
    // 每日 0 决策：今天还没打卡就自动就绪「🌟 今日 5 分钟任务」（含首题点火热身），已打卡则停在上次主攻关
    const stageSel = $('#quiz-stage-select');
    if (stageSel) {
      const todayDone = MathEngine.getTodayGoalProgress(state).done;
      if (!todayDone) {
        stageSel.value = 'daily';
      } else if (state.lastStage && Array.from(stageSel.options).some((o) => o.value === state.lastStage)) {
        stageSel.value = state.lastStage;
      }
    }

    bindEvents();
    applyKidTheme(state.kidTheme || 'sky');
    updateHeaderStats();
    updatePlanetUI();
    syncPrintControlsFromConfig();
    regeneratePrintSheet();
    regenerateExamPaper();
    if (window.LearnHub) {
      window.LearnHub.init({
        getState: () => state,
        saveState: (next) => MathEngine.saveState(next),
        onPrefsChanged: (partial) => syncPrefsToCloud(partial),
        onJumpToStage: (stage) => {
          const sel = $('#quiz-stage-select');
          if (sel && Array.from(sel.options).some((o) => o.value === stage)) {
            sel.value = stage;
          }
          switchTab('practice');
          startQuizSession();
        },
      });
    }
    if (window.ComprehensiveHub) {
      compHubApi = window.ComprehensiveHub.init({
        getState: () => state,
        saveState: (next) => MathEngine.saveState(next),
        onProgressChanged: () => {
          updateHeaderStats();
          updatePlanetUI();
          renderCheckinWall();
          renderCompDiagnosisRadar();
        },
        onRoundFinish: async ({ total, gold, silver, modName, moduleKey, weakestModule, isVoyageLeg2, missionAttempts, durationSec }) => {
          // 🚀 选定星际宝箱 · 第 2 站圆满解开！全自动打开目标宝箱并在大地图原地安家！
          if (isVoyageLeg2) {
            MathEngine.markVoyageLegDone(state, 'leg2', gold);
            const voyageNow = MathEngine.getDailyVoyageState(state);
            const leg2Summary = buildLeg2MissionSummary(missionAttempts, durationSec, gold);
            const q = window.TreasureVault ? window.TreasureVault.getActiveQuest(state) : null;
            if (window.TreasureVault) window.TreasureVault.markQuestLegDone(state, 'leg2');
            const todayKey = MathEngine.getTodayStr();
            const leg1Stars = (state.voyageLog && state.voyageLog[todayKey] && state.voyageLog[todayKey].leg1Stars) || 0;
            const fullGold = gold >= total && leg1Stars >= 10;
            const streak = MathEngine.getStreakDays(state);
            const slotObj = q && window.TreasureVault ? window.TreasureVault.SLOT_BY_ID.get(q.slotId) : null;
            const warpSub = slotObj ? `双锁全开！「${slotObj.zoneIcon} ${slotObj.zoneShort}」宝箱亮起来啦…` : '双锁全开！正在打开星际大宝箱…';
            await playAutoWarp('🎁', '🔑 能量满格！开宝箱！', warpSub, 1200);
            if (window.TreasureVault) {
              const drawRes = window.TreasureVault.openSlotChest(state, {
                slotId: q ? q.slotId : '',
                theme: q ? q.theme : '',
                fullGold,
                streak,
              });
              if (drawRes.isTodayRepeat) {
                state.totalGoldStars = (state.totalGoldStars || 0) + 2;
              }
              const finishedRec = MathEngine.recordDailyMissionLeg2(state, {
                missionId: state.activeDailyMissionId,
                stage: voyageNow.primaryStage,
                stageName: voyageNow.stageShortName,
                themeName: voyageNow.theme ? voyageNow.theme.leg2Name : '',
                treasureName: drawRes && drawRes.item ? drawRes.item.name : '',
                completedAt: Date.now(),
                leg2: leg2Summary,
              });
              if (finishedRec) {
                selectedParentMissionId = finishedRec.id;
                syncDailyMissionToCloud(finishedRec);
              }
              MathEngine.saveState(state);
              syncPrefsToCloud({ treasureBox: state.treasureBox, totalGoldStars: state.totalGoldStars });
              renderHomeView(false);
              renderHomeCompanion();
              renderCabinVault();
              openTreasureChestModal(drawRes, { startRevealed: false });
              return;
            }
            const finishedRec = MathEngine.recordDailyMissionLeg2(state, {
              missionId: state.activeDailyMissionId,
              stage: voyageNow.primaryStage,
              stageName: voyageNow.stageShortName,
              themeName: voyageNow.theme ? voyageNow.theme.leg2Name : '',
              completedAt: Date.now(),
              leg2: leg2Summary,
            });
            if (finishedRec) {
              selectedParentMissionId = finishedRec.id;
              syncDailyMissionToCloud(finishedRec);
            }
            renderHomeView(false);
            switchTab('home');
            return;
          }

          const safeModName = escHtml(modName);
          const goldRatio = total > 0 ? gold / total : 0;
          let title = '';
          let msgHtml = '';
          if (gold === total && total > 0) {
            title = `🌟 ${modName}满星通关！`;
            msgHtml = `<p><strong>${total} / ${total}</strong> 题全部一次独立答对，今天思路超清晰！收获 <strong>${gold} ⭐</strong> 纯金星，已存进「🪐 太空舱」啦！</p>`;
          } else if (goldRatio >= 0.6) {
            title = `🚀 ${modName}闯关完成！`;
            const nudge = weakestModule
              ? `<p class="comp-round-nudge">💡 小发现：<strong>${weakestModule.icon} ${escHtml(weakestModule.name)}</strong>有 ${weakestModule.count} 题卡壳，下次看图慢一点就稳啦！</p>`
              : '';
            msgHtml = `<p>本轮完成 <strong>${total}</strong> 题：一次独立拿下 <strong>${gold} ⭐</strong> 纯金星${silver ? `，看图弄懂获得 <strong>${silver} 🌟</strong> 努力星` : ''}！</p>${nudge}`;
          } else {
            title = `🌱 坚持完成全部 ${total} 题！`;
            const nudge = weakestModule
              ? `<p class="comp-round-nudge">💡 刚才 <strong>${weakestModule.icon} ${escHtml(weakestModule.name)}</strong> 遇到了小怪兽，再去练练这一块，马上就能变熟练！</p>`
              : `<p class="comp-round-nudge">💡 这轮遇到了几只拦路小怪兽，把图解看懂就是最大的进步，再练一轮试试看！</p>`;
            msgHtml = `<p>收获 <strong>${gold} ⭐</strong> 纯金星${silver ? ` + <strong>${silver} 🌟</strong> 努力星` : ''}，星星已存进「🪐 太空舱」！</p>${nudge}`;
          }

          const buttons = [
            { label: '🔄 再闯一轮', value: 'again', cls: 'btn btn-primary', autofocus: true },
          ];
          if (weakestModule) {
            buttons.push({ label: `${weakestModule.icon} 专练${weakestModule.name}`, value: 'focus-weak', cls: 'btn btn-accent' });
          } else {
            buttons.push({ label: '🖨️ 打印同款纸质卷', value: 'print', cls: 'btn btn-secondary' });
          }

          const choice = await openModal({
            title,
            html: msgHtml,
            buttons,
          });
          if (choice === 'print') {
            jumpToModulePrint(moduleKey === 'all' ? 'full' : moduleKey);
          } else if (choice === 'focus-weak' && weakestModule && compHubApi) {
            compHubApi.selectModule(weakestModule.key);
          } else if (compHubApi) {
            compHubApi.startSession();
          }
        },
      });
    }
    renderCompDiagnosisRadar();
    updateTimerToggleUI('0.0s');
    startQuizSession();
    renderHeatmap();
    renderReminderUI();
    renderCheckinWall();
    updatePaperTimerUI();
    switchTab('home');

    if (ApiClient) {
      const cloudInfo = await ApiClient.initCloud();
      updateHeaderStats();
      refreshAiFeatureButtons();
      if (cloudInfo.activeStudent) {
        await pullActiveStudentFromCloud();
      }
    }

    // 注册离线 PWA Service Worker（断网也能秒开做题玩秘籍）
    if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    // 默认首页为极简「闯关」页，不弹顶部横幅干扰小朋友

    ReminderKit.startReminderWatcher(
      () => state,
      (next) => MathEngine.saveState(next),
      (msg) => {
        showSmartBanner(`⏰ 定时提醒：${msg}`, '开始今日练习', () => switchTab('practice'));
      }
    );
  }

  init();
})();
