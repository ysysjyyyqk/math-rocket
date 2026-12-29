/* ==========================================================================
   app.js — 算术小飞船 主交互控制器
   ========================================================================== */

(function () {
  'use strict';

  const { MathEngine, SvgHelpers, ReminderKit, ApiClient } = window;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  let state = MathEngine.loadState();
  let lastAdaptiveSet = null; // 缓存最近一次服务端生成的「举一反三」题组
  let selectedCreateAvatar = '🚀';

  // 当前打印配置状态
  const printConfig = {
    stage: 'carry20',
    carryFocus: 'all',
    within10Op: 'mix',
    hintMode: 'branch-blank',
    count: 18,
    cols: 3,
    showChantBar: true,
    boostWeak: true,
    showAnswerKey: false,
    monoInk: false,
    seedCode: Math.floor(100 + Math.random() * 899),
  };

  let currentPrintProblems = [];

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

  /* ==================== 顶部导航 & 全局状态刷新 ==================== */

  function switchTab(tabName) {
    document.body.classList.toggle('view-practice', tabName === 'practice');
    if (tabName !== 'practice') {
      setKidFocusMode(false);
    } else {
      // 闯关页保持极简无干扰，隐藏顶部打卡提醒条
      $('#smart-banner').hidden = true;
    }
    $$('.tab-btn').forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    $$('.tab-panel').forEach((panel) => {
      const active = panel.id === `panel-${tabName}`;
      panel.hidden = !active;
      panel.classList.toggle('is-active', active);
    });
    if (tabName === 'diagnosis') {
      renderHeatmap();
      refreshDiagnosisView();
    } else if (tabName === 'reminder') {
      renderReminderUI();
      renderCheckinWall();
    }
  }

  function updateHeaderStats() {
    $('#streak-days').textContent = String(MathEngine.getStreakDays(state));
    $('#sound-icon').textContent = state.soundEnabled ? '🔊' : '🔇';
    $('#sound-label').textContent = state.soundEnabled ? '音效开' : '已静音';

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

  /* ==================== 视图 1：动态打印题单 ==================== */

  function syncPrintControlsFromConfig() {
    $$('.stage-chip').forEach((chip) => {
      chip.classList.toggle('is-selected', chip.dataset.stage === printConfig.stage);
    });
    $('#sub-carry-focus').hidden = printConfig.stage !== 'carry20';
    $('#sub-within10-op').hidden = printConfig.stage !== 'within10';

    $$('input[name="hint-mode"]').forEach((r) => {
      r.checked = r.value === printConfig.hintMode;
    });
    $('#select-count').value = String(printConfig.count);
    $('#select-cols').value = String(printConfig.cols);
    $('#select-carry-focus').value = printConfig.carryFocus;
    $('#select-within10-op').value = printConfig.within10Op;
    $('#chk-chant-bar').checked = printConfig.showChantBar;
    $('#chk-boost-weak').checked = printConfig.boostWeak;
    $('#chk-answer-key').checked = printConfig.showAnswerKey;
    $('#chk-mono-ink').checked = printConfig.monoInk;
  }

  async function regeneratePrintSheet() {
    printConfig.seedCode = Math.floor(100 + Math.random() * 899);
    const activeStudent = ApiClient && ApiClient.getActiveStudent();
    if (printConfig.stage === 'weak' && activeStudent && ApiClient.isBackendAvailable()) {
      try {
        const res = await ApiClient.fetchAdaptiveSet(activeStudent.id, printConfig.count, true);
        if (res && Array.isArray(res.problems) && res.problems.length > 0) {
          currentPrintProblems = hydrateServerProblems(res.problems);
          renderPrintSheet('举一反三 · 专属薄弱特训卷');
          return;
        }
      } catch {
        // fallback to local
      }
    }
    currentPrintProblems = MathEngine.generateProblems(
      printConfig.stage,
      printConfig.count,
      {
        carryFocus: printConfig.carryFocus,
        within10Op: printConfig.within10Op,
        boostWeak: printConfig.boostWeak,
      },
      state
    );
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

  function renderPrintSheet(overrideTitle = '') {
    const meta = MathEngine.STAGE_META[printConfig.stage] || MathEngine.STAGE_META.carry20;
    const sheet = $('#a4-sheet');
    const answerSheet = $('#answer-sheet');
    const problemsGrid = $('#sheet-problems');

    // 标题与日期
    let title = overrideTitle || meta.printTitle;
    if (printConfig.stage === 'carry20' && printConfig.carryFocus !== 'all') {
      const focusLabels = {
        '9': '20以内进位加法（专攻9加几 · 凑十法）',
        '8': '20以内进位加法（专攻8加几 · 凑十法）',
        '76': '20以内进位加法（专攻7加几/6加几 · 重点攻克）',
        'doubles': '20以内进位加法（双胞胎 & 邻居数速记）',
      };
      title = focusLabels[printConfig.carryFocus] || title;
    }

    $('#sheet-title').textContent = title;
    $('#sheet-name-slot').textContent = state.childName ? state.childName : '____________';
    const d = new Date();
    $('#sheet-date-slot').textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
    $('#sheet-seed-code').textContent = `卷号 #${printConfig.seedCode}`;

    // 口诀栏
    const chantBar = $('#sheet-chant-bar');
    chantBar.hidden = !printConfig.showChantBar;
    $('#sheet-rule-text').innerHTML = `<strong>方法提醒：</strong>${meta.tip}`;

    // 黑白省墨模式
    sheet.classList.toggle('sheet--mono', printConfig.monoInk);
    answerSheet.classList.toggle('sheet--mono', printConfig.monoInk);

    // 题目列数与渲染
    problemsGrid.className = `sheet-problems cols-${printConfig.cols} ${printConfig.hintMode === 'none' ? 'mode-plain' : 'mode-visual'}`;
    problemsGrid.innerHTML = currentPrintProblems
      .map((p) => SvgHelpers.renderPrintableItemHTML(p, printConfig.hintMode))
      .join('');

    // 预览区提示文本
    const hintLabels = {
      'branch-full': '枝形全提示',
      'branch-blank': '枝形填空引导',
      'tenframe': '十格阵图示',
      'none': '纯题冲刺',
    };
    $('#preview-meta-text').textContent = `A4 实时预览 · ${meta.shortName} · ${currentPrintProblems.length} 题 · ${hintLabels[printConfig.hintMode]}`;

    // 答案页
    answerSheet.hidden = !printConfig.showAnswerKey;
    if (printConfig.showAnswerKey) {
      $('#answer-title').textContent = `${title} — 家长核对答案`;
      $('#answer-grid').innerHTML = currentPrintProblems
        .map((p) => {
          const expr = p.kind === 'make10-blank'
            ? `${p.a} + (${p.ans}) = 10`
            : `${p.a} ${p.op === '-' ? '−' : '+'} ${p.b} = ${p.ans}`;
          return `
            <div class="answer-item">
              <strong>${p.index}. ${expr}</strong>
              <small>${p.analysis.shortTip}</small>
            </div>
          `;
        })
        .join('');
    }
  }

  function jumpToWeakPrint() {
    printConfig.stage = 'weak';
    printConfig.hintMode = 'branch-blank';
    printConfig.count = 18;
    printConfig.cols = 3;
    syncPrintControlsFromConfig();
    regeneratePrintSheet();
    switchTab('print');
  }

  function handlePrintAction() {
    MathEngine.recordPrintOrPaperCheckin(state);
    const activeStudent = ApiClient && ApiClient.getActiveStudent();
    if (activeStudent && ApiClient.isBackendAvailable()) {
      ApiClient.logPaperCheckin(activeStudent.id, null, MathEngine.getTodayStr()).catch(() => {});
    }
    updateHeaderStats();
    window.print();
  }

  /* ==================== 视图 2：凑十速记秘籍 & 动画演示 ==================== */

  let demoState = { a: 8, b: 5, op: '+', animated: false };

  function renderDemoStage() {
    const { a, b, op, animated } = demoState;
    const ans = op === '+' ? a + b : a - b;
    const problem = { a, b, op, ans, kind: 'normal', analysis: null };
    problem.analysis = MathEngine.analyzeProblem(problem);
    const analysis = problem.analysis;

    const opSym = op === '-' ? '−' : '+';
    $('#demo-equation').innerHTML = `${a} ${opSym} ${b} = <span class="demo-ans-box" id="demo-ans-box">${animated ? ans : '?'}</span>`;
    $('#anim-op-sign').textContent = opSym;

    const leftFrame = $('#anim-frame-left');
    const rightFrame = $('#anim-frame-right');
    const leftLabel = $('#frame-left-label');
    const rightLabel = $('#frame-right-label');

    leftFrame.innerHTML = '';
    rightFrame.innerHTML = '';
    leftFrame.classList.remove('is-full-ten');

    if (op === '+') {
      const big = analysis.big;
      const small = analysis.small;
      const need = analysis.need;
      const rest = analysis.rest;

      if (!animated) {
        leftLabel.textContent = `大数 ${big}（还差 ${need} 个满 10）`;
        rightLabel.textContent = `小数 ${small}（准备借出 ${need} 个）`;
        $('#btn-demo-animate').innerHTML = '<span aria-hidden="true">✨</span> 演示「搬家凑十」';
      } else {
        leftFrame.classList.add('is-full-ten');
        leftLabel.textContent = `凑满 10 啦！（${big} + ${need} = 10）`;
        rightLabel.textContent = `还剩 ${rest} 个 → 10 + ${rest} = ${ans}`;
        $('#btn-demo-animate').innerHTML = '<span aria-hidden="true">🔁</span> 再看一遍搬家';
      }

      for (let i = 0; i < 10; i++) {
        const cell = document.createElement('div');
        cell.className = 'anim-cell';
        if (i < big) {
          cell.innerHTML = '<span class="anim-dot anim-dot--a"></span>';
        } else if (animated) {
          cell.innerHTML = '<span class="anim-dot anim-dot--moved"></span>';
        } else {
          cell.innerHTML = '<span class="anim-dot anim-dot--ghost"></span>';
        }
        leftFrame.appendChild(cell);
      }

      for (let i = 0; i < 10; i++) {
        const cell = document.createElement('div');
        cell.className = 'anim-cell';
        if (!animated && i < small) {
          cell.innerHTML = '<span class="anim-dot anim-dot--b"></span>';
        } else if (animated && i < rest) {
          cell.innerHTML = '<span class="anim-dot anim-dot--b"></span>';
        }
        rightFrame.appendChild(cell);
      }

      $('#demo-branch-slot').innerHTML = SvgHelpers.renderMake10BranchSVG(problem, 'full');
    } else {
      // 退位减法破十法演示
      const ones = analysis.ones;
      const remainFromTen = analysis.tenMinusB;

      if (!animated) {
        leftLabel.textContent = `把 ${a} 拆出 10 个（准备减掉 ${b} 个）`;
        rightLabel.textContent = `个位还有 ${ones} 个`;
        $('#btn-demo-animate').innerHTML = '<span aria-hidden="true">✨</span> 演示「破十减法」';
      } else {
        leftLabel.textContent = `10 − ${b} = ${remainFromTen}（还剩 ${remainFromTen} 个）`;
        rightLabel.textContent = `合起来：${remainFromTen} + ${ones} = ${ans}`;
        $('#btn-demo-animate').innerHTML = '<span aria-hidden="true">🔁</span> 再看一遍破十';
      }

      for (let i = 0; i < 10; i++) {
        const cell = document.createElement('div');
        cell.className = 'anim-cell';
        if (animated && i >= remainFromTen) {
          cell.innerHTML = '<span class="anim-dot anim-dot--crossed"></span>';
        } else {
          cell.innerHTML = '<span class="anim-dot anim-dot--a"></span>';
        }
        leftFrame.appendChild(cell);
      }

      for (let i = 0; i < 10; i++) {
        const cell = document.createElement('div');
        cell.className = 'anim-cell';
        if (i < ones) {
          cell.innerHTML = `<span class="anim-dot ${animated ? 'anim-dot--moved' : 'anim-dot--b'}"></span>`;
        }
        rightFrame.appendChild(cell);
      }

      $('#demo-branch-slot').innerHTML = SvgHelpers.renderBreak10BranchSVG(problem, 'full');
    }

    const stepsHtml = `<ol>${analysis.steps.map((s) => `<li>${s}</li>`).join('')}</ol>`;
    const altHtml = analysis.altTip ? `<p class="demo-alt-tip">💡 另解巧记：${analysis.altTip}</p>` : '';
    $('#demo-steps').innerHTML = stepsHtml + altHtml;
  }

  /* ---------- 小游戏：凑十好朋友闪电配对 ---------- */
  let matchState = {
    cards: [],
    pickedIdx: null,
    matchedPairs: 0,
    totalPairs: 6,
    startTime: 0,
    timerId: null,
    lock: false,
  };

  function initMatchGame() {
    clearInterval(matchState.timerId);
    // 6 组凑十好朋友（覆盖 1-9, 2-8, 3-7, 4-6, 5-5 再随机加一组）
    const basePairs = [[1, 9], [2, 8], [3, 7], [4, 6], [5, 5]];
    const extra = basePairs[Math.floor(Math.random() * 4)];
    const nums = [...basePairs, extra].flat();
    // 洗牌
    for (let i = nums.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [nums[i], nums[j]] = [nums[j], nums[i]];
    }

    matchState = {
      cards: nums.map((n, idx) => ({ idx, val: n, matched: false })),
      pickedIdx: null,
      matchedPairs: 0,
      totalPairs: 6,
      startTime: 0,
      timerId: null,
      lock: false,
    };

    $('#match-score').textContent = '0';
    $('#match-timer').textContent = '0.0';
    $('#match-feedback').textContent = '点任意两个凑成 10 的数字开始计时！';
    renderMatchBubbles();
  }

  function renderMatchBubbles() {
    const grid = $('#bubble-grid');
    grid.innerHTML = '';
    for (const card of matchState.cards) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bubble-btn';
      btn.textContent = String(card.val);
      btn.dataset.idx = String(card.idx);
      if (card.matched) {
        btn.classList.add('is-matched');
        btn.disabled = true;
      } else if (matchState.pickedIdx === card.idx) {
        btn.classList.add('is-picked');
      }
      grid.appendChild(btn);
    }
  }

  function handleBubbleClick(idx) {
    if (matchState.lock) return;
    const card = matchState.cards[idx];
    if (!card || card.matched) return;

    if (!matchState.startTime) {
      matchState.startTime = Date.now();
      matchState.timerId = setInterval(() => {
        const sec = (Date.now() - matchState.startTime) / 1000;
        $('#match-timer').textContent = sec.toFixed(1);
      }, 100);
    }

    if (matchState.pickedIdx === null) {
      matchState.pickedIdx = idx;
      renderMatchBubbles();
      return;
    }

    if (matchState.pickedIdx === idx) {
      matchState.pickedIdx = null;
      renderMatchBubbles();
      return;
    }

    const first = matchState.cards[matchState.pickedIdx];
    if (first.val + card.val === 10) {
      first.matched = true;
      card.matched = true;
      matchState.pickedIdx = null;
      matchState.matchedPairs += 1;
      $('#match-score').textContent = String(matchState.matchedPairs);
      $('#match-feedback').textContent = `🎉 太棒了！${first.val} + ${card.val} = 10，好朋友配对成功！`;
      ReminderKit.playSound('match', state.soundEnabled);
      renderMatchBubbles();

      if (matchState.matchedPairs === matchState.totalPairs) {
        clearInterval(matchState.timerId);
        const sec = ((Date.now() - matchState.startTime) / 1000).toFixed(1);
        $('#match-timer').textContent = sec;
        $('#match-feedback').textContent = `🏆 全部通关！用时 ${sec} 秒，凑十好朋友记牢啦！`;
        ReminderKit.playSound('celebrate', state.soundEnabled);
      }
    } else {
      matchState.lock = true;
      const btns = $$('.bubble-btn');
      btns[first.idx]?.classList.add('is-wrong');
      btns[card.idx]?.classList.add('is-wrong');
      $('#match-feedback').textContent = `再想想：${first.val} + ${card.val} = ${first.val + card.val}，还不是 10 哦～`;
      ReminderKit.playSound('wrong', state.soundEnabled);
      setTimeout(() => {
        matchState.pickedIdx = null;
        matchState.lock = false;
        renderMatchBubbles();
      }, 480);
    }
  }

  /* ==================== 视图 3：在线互动口算（平板儿童优化） & 热力图 ==================== */

  const quiz = {
    active: false,
    problems: [],
    idx: 0,
    input: '',
    correctCount: 0,
    wrongIds: [],
    qStartTime: 0,
    firstKeyMs: 0,
    backspaceCount: 0,
    currentWrongInputs: [],
    qTimerId: null,
    hintTimerId: null,
    hintLevel: 0,
    focusMode: false,
  };

  const PRAISE_FAST = [
    '🚀 哇塞！闪电小飞船！秒答成功！',
    '⚡ 太厉害啦！反应比火箭还快！',
    '🌟 满分节奏！这道题彻底记牢啦！',
  ];
  const PRAISE_NORMAL = [
    '✅ 答对啦！又收集到一颗金星星！',
    '🎉 真棒！稳稳拿下这一题！',
    '👏 算得又准又稳，继续加油！',
  ];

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
    const cycleIcon = $('#theme-cycle-icon');
    if (cycleIcon) {
      cycleIcon.textContent = valid === 'sky' ? '☁️' : (valid === 'meadow' ? '🌿' : '✨');
    }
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
    for (let i = 0; i < total; i++) {
      const earned = i < quiz.idx;
      html.push(`<span class="star-slot ${earned ? 'is-earned' : ''}" aria-hidden="true">${earned ? '★' : '☆'}</span>`);
    }
    row.innerHTML = html.join('');
    row.setAttribute('aria-label', `本轮已完成 ${Math.min(quiz.idx, total)} / ${total} 颗星星`);
  }

  function triggerStarBurst() {
    const layer = $('#quiz-burst-layer');
    if (!layer) return;
    layer.innerHTML = '';
    const icons = ['⭐', '✨', '🌟', '🎉', '💫', '🚀'];
    for (let i = 0; i < 8; i++) {
      const span = document.createElement('span');
      span.className = 'burst-star';
      span.textContent = icons[i % icons.length];
      const angle = (Math.PI * 2 * i) / 8 + (Math.random() * 0.3 - 0.15);
      const dist = 70 + Math.random() * 65;
      span.style.setProperty('--tx', `${Math.round(Math.cos(angle) * dist)}px`);
      span.style.setProperty('--ty', `${Math.round(Math.sin(angle) * dist - 20)}px`);
      span.style.setProperty('--rot', `${Math.round(Math.random() * 160 - 80)}deg`);
      layer.appendChild(span);
    }
    setTimeout(() => { layer.innerHTML = ''; }, 900);
  }

  function speakCurrentQuestion() {
    const p = quiz.problems[quiz.idx];
    if (!p) return;
    if (p.kind === 'make10-blank') {
      ReminderKit.speakZh(`${p.a} 加几等于 10？`);
    } else if (p.op === '+') {
      ReminderKit.speakZh(`${p.a} 加 ${p.b} 等于几？`);
    } else {
      ReminderKit.speakZh(`${p.a} 减 ${p.b} 等于几？`);
    }
  }

  async function startQuizSession(customProblems = null) {
    clearInterval(quiz.qTimerId);
    clearTimeout(quiz.hintTimerId);
    const stage = $('#quiz-stage-select').value;

    if (Array.isArray(customProblems) && customProblems.length > 0) {
      quiz.problems = customProblems;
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
    quiz.idx = 0;
    quiz.input = '';
    quiz.correctCount = 0;
    quiz.wrongIds = [];
    $('#quiz-correct-text').textContent = '0';
    showCurrentQuizQuestion();
  }

  function showCurrentQuizQuestion() {
    clearInterval(quiz.qTimerId);
    clearTimeout(quiz.hintTimerId);

    const p = quiz.problems[quiz.idx];
    if (!p) {
      finishQuizSession();
      return;
    }

    quiz.input = '';
    quiz.hintLevel = 0;
    quiz.qStartTime = Date.now();
    quiz.firstKeyMs = 0;
    quiz.backspaceCount = 0;
    quiz.currentWrongInputs = [];

    const reasonPill = $('#quiz-reason-pill');
    if (reasonPill) {
      if (p.reasonLabel) {
        reasonPill.textContent = `🎯 ${p.reasonLabel}`;
        reasonPill.hidden = false;
      } else {
        reasonPill.hidden = true;
      }
    }

    const pct = Math.round((quiz.idx / quiz.problems.length) * 100);
    $('#quiz-progress-fill').style.setProperty('--pct', `${pct}%`);
    $('#quiz-index-text').textContent = `第 ${quiz.idx + 1} / ${quiz.problems.length} 题`;
    $('#quiz-sec-text').textContent = '0.0s';
    $('#quiz-hint-box').hidden = true;
    $('#quiz-feedback').textContent = '';
    $('#quiz-feedback').className = 'quiz-feedback';

    renderQuizStars();
    renderQuizPrompt();

    quiz.qTimerId = setInterval(() => {
      const sec = (Date.now() - quiz.qStartTime) / 1000;
      $('#quiz-sec-text').textContent = `${sec.toFixed(1)}s`;
    }, 100);

    // 如果开启了自动提示，超过 4 秒温柔浮现第 1 级提示
    if ($('#chk-auto-hint').checked) {
      quiz.hintTimerId = setTimeout(() => {
        if (quiz.active && quiz.hintLevel === 0) {
          revealQuizHint(1);
        }
      }, 4200);
    }
  }

  function renderQuizPrompt() {
    const p = quiz.problems[quiz.idx];
    if (!p) return;
    const slotText = quiz.input || '?';
    if (p.kind === 'make10-blank') {
      $('#quiz-prompt').innerHTML = `${p.a} + <span class="quiz-answer-slot" id="quiz-answer-slot">${slotText}</span> = 10`;
    } else {
      const opSym = p.op === '-' ? '−' : '+';
      $('#quiz-prompt').innerHTML = `${p.a} ${opSym} ${p.b} = <span class="quiz-answer-slot" id="quiz-answer-slot">${slotText}</span>`;
    }
  }

  function revealQuizHint(forceLevel) {
    const p = quiz.problems[quiz.idx];
    if (!p) return;
    quiz.hintLevel = forceLevel || Math.min(quiz.hintLevel + 1, 2);

    const a = p.analysis;
    const hintBox = $('#quiz-hint-box');
    const hintText = $('#quiz-hint-text');
    const hintVis = $('#quiz-hint-visual');
    hintBox.hidden = false;

    if (quiz.hintLevel === 1) {
      if (a.method === 'make10') {
        hintText.textContent = `💡 提示 1：看大数 ${a.big}，它的凑十好朋友是几？从 ${a.small} 里借出这么多凑成 10！`;
        hintVis.innerHTML = SvgHelpers.renderTenFrameSVG(p, false);
      } else if (a.method === 'break10') {
        hintText.textContent = `💡 提示 1：把 ${p.a} 分成 10 和 ${a.ones}，先算 10 − ${p.b} = ?`;
        hintVis.innerHTML = SvgHelpers.renderTenFrameSVG(p, false);
      } else if (a.method === 'carry100' || a.method === 'borrow100' || a.method === 'within100-basic') {
        hintText.textContent = `💡 提示 1：${a.steps[0]}`;
        hintVis.innerHTML = SvgHelpers.renderVerticalColumnSVG(p, 'blank');
      } else {
        hintText.textContent = `💡 提示：${a.steps[0]}`;
        hintVis.innerHTML = SvgHelpers.renderTenFrameSVG(p, false);
      }
    } else {
      hintText.textContent = `💡 完整思路：${a.shortTip.replace(`=${p.ans}`, '=?').replace(`得 ${p.ans}`, '得 ?')}`;
      if (a.method === 'make10') {
        hintVis.innerHTML = SvgHelpers.renderMake10BranchSVG(p, 'full');
      } else if (a.method === 'break10') {
        hintVis.innerHTML = SvgHelpers.renderBreak10BranchSVG(p, 'full');
      } else if (a.method === 'carry100' || a.method === 'borrow100' || a.method === 'within100-basic') {
        hintVis.innerHTML = SvgHelpers.renderVerticalColumnSVG(p, 'blank');
      } else {
        hintVis.innerHTML = SvgHelpers.renderTenFrameSVG(p, false);
      }
    }
  }

  function submitQuizAnswer() {
    if (!quiz.active) return;
    const p = quiz.problems[quiz.idx];
    if (!p || quiz.input === '') return;

    const val = Number(quiz.input);
    const elapsedMs = Date.now() - quiz.qStartTime;
    const fb = $('#quiz-feedback');

    if (val === p.ans) {
      clearInterval(quiz.qTimerId);
      clearTimeout(quiz.hintTimerId);
      const isFirstTry = !quiz.wrongIds.includes(p.id);
      if (isFirstTry) {
        quiz.correctCount += 1;
        $('#quiz-correct-text').textContent = String(quiz.correctCount);
      }
      MathEngine.recordAnswer(state, p.id, isFirstTry, elapsedMs);
      const activeStudent = ApiClient && ApiClient.getActiveStudent();
      if (activeStudent && ApiClient.isBackendAvailable()) {
        ApiClient.logAttempt(activeStudent.id, {
          fact_id: p.id,
          a: p.a,
          b: p.b,
          op: p.op,
          ans: p.ans,
          kind: p.kind || 'normal',
          stage: $('#quiz-stage-select').value || 'carry20',
          is_correct: isFirstTry,
          first_key_ms: quiz.firstKeyMs || elapsedMs,
          total_ms: elapsedMs,
          backspace_count: quiz.backspaceCount,
          hint_level: quiz.hintLevel,
          wrong_inputs: quiz.currentWrongInputs,
          source: 'online',
          date_str: MathEngine.getTodayStr(),
        }).catch(() => {});
      }
      updateHeaderStats();
      renderHeatmap();

      const sec = (elapsedMs / 1000).toFixed(1);
      const pool = elapsedMs <= 3200 ? PRAISE_FAST : PRAISE_NORMAL;
      const praise = pool[Math.floor(Math.random() * pool.length)];
      fb.className = 'quiz-feedback is-good';
      fb.textContent = `${praise}（${sec}秒）`;
      triggerStarBurst();
      ReminderKit.playSound('correct', state.soundEnabled);

      setTimeout(() => {
        quiz.idx += 1;
        showCurrentQuizQuestion();
      }, 720);
    } else {
      quiz.currentWrongInputs.push(val);
      if (!quiz.wrongIds.includes(p.id)) {
        quiz.wrongIds.push(p.id);
        MathEngine.recordAnswer(state, p.id, false, elapsedMs);
        renderHeatmap();
      }
      fb.className = 'quiz-feedback is-oops';
      fb.textContent = `差一点点哦，看看上面的凑十提示再算一次！`;
      quiz.input = '';
      renderQuizPrompt();
      revealQuizHint(2);
      ReminderKit.playSound('wrong', state.soundEnabled);
    }
  }

  function handleNumpadKey(key) {
    if (!quiz.active) {
      startQuizSession();
    }
    if (key === 'backspace') {
      if (quiz.input.length > 0) quiz.backspaceCount += 1;
      quiz.input = quiz.input.slice(0, -1);
      renderQuizPrompt();
      return;
    }
    if (key === 'enter') {
      submitQuizAnswer();
      return;
    }
    if (/^\d$/.test(key) && quiz.input.length < 3) {
      if (quiz.firstKeyMs === 0) {
        quiz.firstKeyMs = Date.now() - quiz.qStartTime;
      }
      quiz.input += key;
      renderQuizPrompt();
    }
  }

  async function finishQuizSession() {
    quiz.active = false;
    clearInterval(quiz.qTimerId);
    clearTimeout(quiz.hintTimerId);
    $('#quiz-progress-fill').style.setProperty('--pct', '100%');
    $('#quiz-index-text').textContent = '本轮全通关！';
    renderQuizStars();
    triggerStarBurst();
    ReminderKit.playSound('celebrate', state.soundEnabled);

    const total = quiz.problems.length;
    const weakMsg = quiz.wrongIds.length > 0
      ? `<p>本次有 <strong>${quiz.wrongIds.length}</strong> 道卡壳题（<code>${quiz.wrongIds.join('、')}</code>），已自动标红记录到热力图，随时可以一键打印专项巩固！</p>`
      : `<p>全部一次通过！太稳了，今天的小飞船打卡已完成！</p>`;

    const choice = await openModal({
      title: `🎉 闯关完成！一次答对 ${quiz.correctCount} / ${total} 题`,
      html: `${weakMsg}<p>已记录连续打卡 <strong>${MathEngine.getStreakDays(state)}</strong> 天。</p>`,
      buttons: [
        { label: '🖨️ 打印薄弱题卷', value: 'print-weak', cls: 'btn btn-secondary' },
        { label: '⚡ 再来一组', value: 'again', cls: 'btn btn-primary', autofocus: true },
      ],
    });

    if (choice === 'again') {
      startQuizSession();
    } else if (choice === 'print-weak') {
      jumpToWeakPrint();
    }
  }

  /* ---------- 36道进位加法熟练度热力图 ---------- */
  function renderHeatmap() {
    const grid = $('#heatmap-grid');
    grid.innerHTML = '';

    let mastered = 0;
    let slow = 0;
    let weak = 0;

    for (const f of MathEngine.CORE_CARRY_FACTS) {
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

      cell.innerHTML = `<strong>${f.a}+${f.b}</strong><small>${subText}</small>`;
      cell.setAttribute('aria-label', `${f.a}加${f.b}等于${f.ans}，当前状态：${subText}，点击切换重点标记`);
      grid.appendChild(cell);
    }

    const total = MathEngine.CORE_CARRY_FACTS.length;
    $('#heatmap-summary').innerHTML =
      `36道核心进位题掌握进度：🟢 熟练 <strong>${mastered}</strong> · 🟡 偏慢 <strong>${slow}</strong> · 🔴 重点加强 <strong>${weak}</strong> · ⚪ 未测 <strong>${total - mastered - slow - weak}</strong>`;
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

  /* ==================== 视图 4：云端学情诊断 & 举一反三 ==================== */

  function buildLocalDiagnosisFallback() {
    const weakList = MathEngine.getWeakAndSlowFacts(state);
    let totalAttempts = 0;
    let totalCorrect = 0;
    let totalMs = 0;
    let masteredCarry = 0;

    for (const f of MathEngine.CORE_CARRY_FACTS) {
      const st = state.stats[f.id];
      if (MathEngine.getFactStatus(st) === 'mastered') masteredCarry++;
    }
    for (const st of Object.values(state.stats || {})) {
      totalAttempts += st.attempts || 0;
      totalCorrect += st.correct || 0;
      totalMs += st.totalMs || 0;
    }
    const insights = totalAttempts === 0
      ? ['开启上方「家庭同步码」并让孩子在平板闯关做 1 组 10 题后，这里会自动呈现知识点根因分析与举一反三专属题组！']
      : [`本地已记录 ${totalAttempts} 次作答，发现 ${weakList.length} 道需加强题。开启云同步后可记录每次首键耗时、退格犹豫与错填模式，并在所有设备实时同步！`];

    return {
      summary: {
        total_attempts: totalAttempts,
        accuracy_pct: totalAttempts ? Math.round((totalCorrect / totalAttempts) * 100) : 0,
        fast_independent_pct: 0,
        avg_first_sec: totalAttempts ? Number((totalMs / totalAttempts / 1000).toFixed(1)) : 0,
        mastered_carry_count: masteredCarry,
        total_carry_count: 36,
        weak_fact_count: weakList.length,
      },
      insights,
      skills: [],
      recent_notable: [],
    };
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

    const s = report.summary;
    $('#kpi-total').textContent = `${s.total_attempts} 题`;
    $('#kpi-carry').textContent = `进位核心已掌握 ${s.mastered_carry_count} / ${s.total_carry_count}`;
    $('#kpi-acc').textContent = s.total_attempts ? `${s.accuracy_pct}%` : '--';
    $('#kpi-fast').textContent = (isCloud && s.total_attempts) ? `${s.fast_independent_pct}%` : '--';
    $('#kpi-first-sec').textContent = s.total_attempts ? `${s.avg_first_sec}s` : '--';
    $('#kpi-weak-cnt').textContent = `待攻克薄弱/慢题 ${s.weak_fact_count} 道`;

    $('#diag-insight-list').innerHTML = (report.insights || [])
      .map((line) => `<li>${line}</li>`)
      .join('');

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

    const tbody = $('#diag-notable-tbody');
    if (report.recent_notable && report.recent_notable.length > 0) {
      tbody.innerHTML = report.recent_notable
        .map((n) => {
          const resBadge = n.is_correct ? '🟡 偏慢/用提示' : '🔴 答错';
          const wrongs = n.wrong_inputs && n.wrong_inputs.length > 0 ? n.wrong_inputs.join('、') : '—';
          const hintLabel = n.hint_level === 0 ? '无提示' : `${n.hint_level}级提示`;
          return `
            <tr>
              <td><strong>${n.fact_id} = ${n.ans}</strong></td>
              <td>${resBadge}</td>
              <td>${n.first_sec}s / ${n.total_sec}s</td>
              <td>退格 ${n.backspace_count} 次 · ${hintLabel}</td>
              <td>${wrongs}</td>
            </tr>
          `;
        })
        .join('');
    } else {
      tbody.innerHTML = '<tr><td colspan="5" class="empty-td">暂无卡壳或错题记录</td></tr>';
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

  async function pullActiveStudentFromCloud() {
    const st = ApiClient && ApiClient.getActiveStudent();
    if (!st || !ApiClient.isBackendAvailable()) return;
    try {
      const cloud = await ApiClient.fetchStudentState(st.id);
      state.childName = cloud.student.name;
      state.kidTheme = cloud.student.kid_theme || state.kidTheme || 'sky';
      state.soundEnabled = cloud.student.sound_enabled !== false;
      state.stats = cloud.stats || {};
      state.checkins = cloud.checkins || {};
      state.totalPrintedSheets = cloud.totalPrintedSheets || 0;
      MathEngine.saveState(state);

      $('#input-child-name').value = state.childName || '';
      applyKidTheme(state.kidTheme);
      updateHeaderStats();
      renderPrintSheet();
      renderHeatmap();
      renderCheckinWall();
      renderReminderUI();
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

  /* ==================== 绑定所有事件监听器 ==================== */

  function bindEvents() {
    // 顶部 Tab 切换
    $$('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // 音效开关
    $('#btn-sound-toggle').addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      MathEngine.saveState(state);
      const st = ApiClient && ApiClient.getActiveStudent();
      if (st && ApiClient.isBackendAvailable()) {
        ApiClient.updateStudent(st.id, { sound_enabled: state.soundEnabled }).catch(() => {});
      }
      updateHeaderStats();
      if (state.soundEnabled) ReminderKit.playSound('correct', true);
    });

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

    // 学情诊断与举一反三操作
    $('#btn-diag-refresh').addEventListener('click', refreshDiagnosisView);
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

    $('#select-within10-op').addEventListener('change', (e) => {
      printConfig.within10Op = e.target.value;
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

    $('#input-child-name').addEventListener('input', (e) => {
      state.childName = e.target.value.trim();
      MathEngine.saveState(state);
      renderPrintSheet();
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
    $('#btn-jump-timer').addEventListener('click', () => switchTab('reminder'));

    // 秘籍页：凑十歌朗读
    $('#btn-speak-chant').addEventListener('click', () => {
      ReminderKit.speakZh('凑十歌：一九一九好朋友，二八二八手拉手，三七三七真亲密，四六四六一起走，五五凑成一双手！看大数，分小数，凑成十，算得数！');
    });

    // 秘籍页：点子搬家预设题切换
    $$('.demo-presets .chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        $$('.demo-presets .chip-btn').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        const [a, b, op] = btn.dataset.demo.split(',');
        demoState = { a: Number(a), b: Number(b), op, animated: false };
        renderDemoStage();
      });
    });

    $('#btn-demo-animate').addEventListener('click', () => {
      if (demoState.animated) {
        demoState.animated = false;
        renderDemoStage();
        setTimeout(() => {
          demoState.animated = true;
          ReminderKit.playSound('match', state.soundEnabled);
          renderDemoStage();
        }, 260);
      } else {
        demoState.animated = true;
        ReminderKit.playSound('match', state.soundEnabled);
        renderDemoStage();
      }
    });

    $('#btn-demo-reset').addEventListener('click', () => {
      demoState.animated = false;
      renderDemoStage();
    });

    // 秘籍页：好朋友配对游戏
    $('#bubble-grid').addEventListener('click', (e) => {
      const btn = e.target.closest('.bubble-btn');
      if (!btn) return;
      handleBubbleClick(Number(btn.dataset.idx));
    });
    $('#btn-match-restart').addEventListener('click', initMatchGame);

    // 在线口算页（平板儿童模式控制）
    $$('.theme-pill').forEach((btn) => {
      btn.addEventListener('click', () => applyKidTheme(btn.dataset.kidTheme));
    });
    $('#btn-kid-focus').addEventListener('click', () => setKidFocusMode(!quiz.focusMode));
    $('#btn-kid-focus-m')?.addEventListener('click', () => setKidFocusMode(!quiz.focusMode));
    $('#btn-theme-cycle')?.addEventListener('click', () => {
      const order = ['sky', 'meadow', 'space'];
      const curr = state.kidTheme || 'sky';
      const next = order[(order.indexOf(curr) + 1) % order.length];
      applyKidTheme(next);
    });
    $('#btn-hint-close')?.addEventListener('click', () => {
      $('#quiz-hint-box').hidden = true;
    });
    $('#btn-quiz-speak').addEventListener('click', speakCurrentQuestion);
    $('#btn-quiz-start').addEventListener('click', startQuizSession);
    $('#quiz-stage-select').addEventListener('change', startQuizSession);
    $('#btn-quiz-hint').addEventListener('click', () => revealQuizHint());
    $('#quiz-numpad').addEventListener('click', (e) => {
      const keyBtn = e.target.closest('.num-key');
      if (!keyBtn) return;
      handleNumpadKey(keyBtn.dataset.key);
    });

    // 支持电脑实体键盘在「在线闯关」页直接敲数字作答，按 Esc 退出全屏专注
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && quiz.focusMode && !(dialogEl && dialogEl.open)) {
        setKidFocusMode(false);
        return;
      }
      const practicePanel = $('#panel-practice');
      if (practicePanel.hidden) return;
      if (dialogEl && dialogEl.open) return;
      if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;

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

    // 热力图点击切换标记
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
        MathEngine.saveState(state);
        updateHeaderStats();
        renderHeatmap();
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
    bindEvents();
    applyKidTheme(state.kidTheme || 'sky');
    updateHeaderStats();
    syncPrintControlsFromConfig();
    regeneratePrintSheet();
    renderDemoStage();
    initMatchGame();
    startQuizSession();
    renderHeatmap();
    renderReminderUI();
    renderCheckinWall();
    updatePaperTimerUI();

    if (ApiClient) {
      const cloudInfo = await ApiClient.initCloud();
      updateHeaderStats();
      if (cloudInfo.activeStudent) {
        await pullActiveStudentFromCloud();
      }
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
