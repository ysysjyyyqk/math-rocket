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
    borrowMethod: 'break10', // 'break10' | 'flat10' | 'family'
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
  let currentPrintFamilies = [];
  let heatmapMode = 'carry'; // 'carry' | 'borrow'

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
    $('#sub-borrow-method').hidden = printConfig.stage !== 'borrow20';
    $('#sub-within10-op').hidden = printConfig.stage !== 'within10';

    $$('input[name="hint-mode"]').forEach((r) => {
      r.checked = r.value === printConfig.hintMode;
    });
    $('#select-count').value = String(printConfig.count);
    $('#select-cols').value = String(printConfig.cols);
    $('#select-carry-focus').value = printConfig.carryFocus;
    $('#select-borrow-method').value = printConfig.borrowMethod;
    $('#select-within10-op').value = printConfig.within10Op;
    $('#chk-chant-bar').checked = printConfig.showChantBar;
    $('#chk-boost-weak').checked = printConfig.boostWeak;
    $('#chk-answer-key').checked = printConfig.showAnswerKey;
    $('#chk-mono-ink').checked = printConfig.monoInk;
  }

  async function regeneratePrintSheet() {
    printConfig.seedCode = Math.floor(100 + Math.random() * 899);
    currentPrintFamilies = [];

    if (printConfig.stage === 'borrow20' && printConfig.borrowMethod === 'family') {
      currentPrintFamilies = MathEngine.generateFactFamilies(6);
      currentPrintProblems = [];
      renderPrintSheet('第4关 · 加减一家亲「一图四式」专项训练（记1组会4题）');
      return;
    }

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
    } else if (printConfig.stage === 'borrow20' && !overrideTitle) {
      if (printConfig.borrowMethod === 'flat10') {
        title = '第4关 · 20以内退位减法专项训练（平十法 · 连减凑十）';
      } else if (printConfig.borrowMethod === 'break10') {
        title = '第4关 · 20以内退位减法专项训练（破十法）';
      }
    }

    $('#sheet-title').textContent = title;
    $('#sheet-name-slot').textContent = state.childName ? state.childName : '____________';
    const d = new Date();
    $('#sheet-date-slot').textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
    $('#sheet-seed-code').textContent = `卷号 #${printConfig.seedCode}`;

    // 口诀栏
    const chantBar = $('#sheet-chant-bar');
    chantBar.hidden = !printConfig.showChantBar;
    let tipText = meta.tip;
    if (printConfig.stage === 'borrow20' && printConfig.borrowMethod === 'flat10') {
      tipText = '平十法（连减法）：把减数拆成两部分，先减去和被减数个位相同的数归到 10，再减剩下的！如 13−8：13−3=10，10−5=5。';
    } else if (printConfig.stage === 'borrow20' && printConfig.borrowMethod === 'family') {
      tipText = '一图四式（加减一家亲）：根据三角形里的 3 个数，写出 2 道加法 + 2 道减法，记住 1 组就能秒答 4 道题！';
    }
    $('#sheet-rule-text').innerHTML = `<strong>方法提醒：</strong>${tipText}`;

    // 黑白省墨模式
    sheet.classList.toggle('sheet--mono', printConfig.monoInk);
    answerSheet.classList.toggle('sheet--mono', printConfig.monoInk);

    // 题目列数与渲染
    if (currentPrintFamilies.length > 0) {
      problemsGrid.className = 'sheet-problems cols-2 mode-visual';
      const fMode = printConfig.hintMode === 'branch-full' ? 'full' : 'blank';
      problemsGrid.innerHTML = currentPrintFamilies
        .map((fam) => SvgHelpers.renderFactFamilyCardHTML(fam, fMode))
        .join('');
      $('#preview-meta-text').textContent = `A4 实时预览 · 一图四式 · ${currentPrintFamilies.length} 组（共 ${currentPrintFamilies.length * 4} 道算式）`;
    } else {
      problemsGrid.className = `sheet-problems cols-${printConfig.cols} ${printConfig.hintMode === 'none' ? 'mode-plain' : 'mode-visual'}`;
      problemsGrid.innerHTML = currentPrintProblems
        .map((p) => SvgHelpers.renderPrintableItemHTML(p, printConfig.hintMode, { borrowMethod: printConfig.borrowMethod }))
        .join('');

      const hintLabels = {
        'branch-full': '全提示',
        'branch-blank': '填空引导',
        'tenframe': '十格阵图示',
        'none': '纯题冲刺',
      };
      $('#preview-meta-text').textContent = `A4 实时预览 · ${meta.shortName} · ${currentPrintProblems.length} 题 · ${hintLabels[printConfig.hintMode]}`;
    }

    // 答案页
    answerSheet.hidden = !printConfig.showAnswerKey;
    if (printConfig.showAnswerKey) {
      $('#answer-title').textContent = `${title} — 家长核对答案`;
      if (currentPrintFamilies.length > 0) {
        $('#answer-grid').innerHTML = currentPrintFamilies
          .map((f) => `
            <div class="answer-item">
              <strong>${f.index}. 三角组（${f.sum}、${f.a}、${f.b}）</strong>
              <small>${f.a}+${f.b}=${f.sum}；${f.b}+${f.a}=${f.sum}；${f.sum}−${f.a}=${f.b}；${f.sum}−${f.b}=${f.a}</small>
            </div>
          `)
          .join('');
      } else {
        $('#answer-grid').innerHTML = currentPrintProblems
          .map((p) => {
            let expr = '';
            if (p.kind === 'make10-blank') expr = `${p.a} + (${p.ans}) = 10`;
            else if (p.kind === 'unknown-add-right') expr = `${p.a} + (${p.ans}) = ${p.b}`;
            else if (p.kind === 'unknown-add-left') expr = `(${p.ans}) + ${p.a} = ${p.b}`;
            else if (p.kind === 'unknown-sub-right') expr = `${p.a} − (${p.ans}) = ${p.b}`;
            else if (p.kind === 'unknown-sub-left') expr = `(${p.ans}) − ${p.a} = ${p.b}`;
            else if (p.kind === 'chain') {
              const s1 = p.op1 === '-' ? '−' : '+';
              const s2 = p.op2 === '-' ? '−' : '+';
              expr = `${p.a} ${s1} ${p.b} ${s2} ${p.c} = ${p.ans}`;
            } else if (p.kind === 'compare') {
              expr = `${p.leftExpr} ${p.ansSymbol} ${p.rightExpr}`;
            } else {
              expr = `${p.a} ${p.op === '-' ? '−' : '+'} ${p.b} = ${p.ans}`;
            }
            const tip = (printConfig.stage === 'borrow20' && printConfig.borrowMethod === 'flat10' && p.analysis.flatTip)
              ? p.analysis.flatTip
              : p.analysis.shortTip;
            return `
              <div class="answer-item">
                <strong>${p.index}. ${expr}</strong>
                <small>${tip}</small>
              </div>
            `;
          })
          .join('');
      }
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

  let demoState = { a: 8, b: 5, op: '+', animated: false, subMethod: 'break10' };
  let activeFactFamilyIdx = 0;

  function renderFactFamilyLearn() {
    const pillsEl = $('#fact-family-pills');
    const stageEl = $('#fact-family-stage');
    if (!pillsEl || !stageEl) return;

    const list = MathEngine.CORE_FACT_FAMILIES.slice(0, 8);
    const active = list[activeFactFamilyIdx] || list[0];

    pillsEl.innerHTML = list
      .map((f, idx) => `
        <button type="button" class="chip-btn ${idx === activeFactFamilyIdx ? 'is-active' : ''}" data-ff-idx="${idx}">
          ${f.a} · ${f.b} · ${f.sum}
        </button>
      `)
      .join('');

    stageEl.innerHTML = `
      <div class="ff-learn-layout">
        <div class="ff-triangle ff-triangle--lg">
          <span class="ff-node ff-node--sum">${active.sum}</span>
          <div class="ff-node-row">
            <span class="ff-node">${active.a}</span>
            <span class="ff-node">${active.b}</span>
          </div>
        </div>
        <div class="ff-learn-eqs">
          <div class="ff-learn-eq is-add">${active.a} + ${active.b} = <strong>${active.sum}</strong></div>
          <div class="ff-learn-eq is-add">${active.b} + ${active.a} = <strong>${active.sum}</strong></div>
          <div class="ff-learn-eq is-sub">${active.sum} − ${active.a} = <strong>${active.b}</strong></div>
          <div class="ff-learn-eq is-sub">${active.sum} − ${active.b} = <strong>${active.a}</strong></div>
        </div>
      </div>
    `;
  }

  function renderDemoStage() {
    const { a, b, op, animated, subMethod } = demoState;
    const ans = op === '+' ? a + b : a - b;
    const problem = { a, b, op, ans, kind: 'normal', analysis: null };
    problem.analysis = MathEngine.analyzeProblem(problem);
    const analysis = problem.analysis;

    const opSym = op === '-' ? '−' : '+';
    $('#demo-equation').innerHTML = `${a} ${opSym} ${b} = <span class="demo-ans-box" id="demo-ans-box">${animated ? ans : '?'}</span>`;
    $('#anim-op-sign').textContent = opSym;

    const subMethodBar = $('#demo-sub-methods');
    if (subMethodBar) {
      subMethodBar.hidden = op !== '-';
      $$('[data-sub-method]', subMethodBar).forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.subMethod === subMethod);
      });
    }

    const leftFrame = $('#anim-frame-left');
    const rightFrame = $('#anim-frame-right');
    const leftLabel = $('#frame-left-label');
    const rightLabel = $('#frame-right-label');

    leftFrame.innerHTML = '';
    rightFrame.innerHTML = '';
    leftFrame.classList.remove('is-full-ten');

    let stepsList = analysis.steps;
    let altHtml = analysis.altTip ? `<p class="demo-alt-tip">💡 另解巧记：${analysis.altTip}</p>` : '';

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
    } else if (subMethod === 'flat10') {
      // 平十法（连减凑十）：先减个位 ones 到 10，再从 10 里减剩下的 flatPart2
      const ones = analysis.flatPart1;
      const part2 = analysis.flatPart2;

      if (!animated) {
        leftLabel.textContent = `满 10 框（待会儿再减 ${part2} 个）`;
        rightLabel.textContent = `个位 ${ones} 个（先把这 ${ones} 个减光归 10！）`;
        $('#btn-demo-animate').innerHTML = '<span aria-hidden="true">✨</span> 演示「平十连减」';
      } else {
        leftFrame.classList.add('is-full-ten');
        leftLabel.textContent = `10 − ${part2} = ${ans}（最后剩 ${ans} 个）`;
        rightLabel.textContent = `第一步 ${a} − ${ones} = 10（个位减光啦）`;
        $('#btn-demo-animate').innerHTML = '<span aria-hidden="true">🔁</span> 再看一遍平十';
      }

      for (let i = 0; i < 10; i++) {
        const cell = document.createElement('div');
        cell.className = 'anim-cell';
        if (animated && i >= ans) {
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
          cell.innerHTML = `<span class="anim-dot ${animated ? 'anim-dot--crossed' : 'anim-dot--b'}"></span>`;
        }
        rightFrame.appendChild(cell);
      }

      $('#demo-branch-slot').innerHTML = SvgHelpers.renderFlat10BranchSVG(problem, 'full');
      stepsList = analysis.flatSteps;
      altHtml = `<p class="demo-alt-tip">💡 对比破十法：${analysis.shortTip}</p>`;
    } else if (subMethod === 'add2sub') {
      // 想加算减：已知 b，添上几个凑成 a
      const ones = analysis.ones;
      $('#anim-op-sign').textContent = '⇄';
      if (!animated) {
        leftLabel.textContent = `先摆出减数 ${b} 个点`;
        rightLabel.textContent = `还要添几个才能变成 ${a}？`;
        $('#btn-demo-animate').innerHTML = '<span aria-hidden="true">✨</span> 演示「想加算减」';
      } else {
        leftFrame.classList.add('is-full-ten');
        leftLabel.textContent = `先补 ${10 - b} 个凑满 10`;
        rightLabel.textContent = `再加 ${ones} 个凑到 ${a} → 共补了 ${ans} 个！`;
        $('#btn-demo-animate').innerHTML = '<span aria-hidden="true">🔁</span> 再看一遍';
      }

      for (let i = 0; i < 10; i++) {
        const cell = document.createElement('div');
        cell.className = 'anim-cell';
        if (i < b) {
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
        if (animated && i < ones) {
          cell.innerHTML = '<span class="anim-dot anim-dot--moved"></span>';
        } else if (!animated && i < ones) {
          cell.innerHTML = '<span class="anim-dot anim-dot--ghost"></span>';
        }
        rightFrame.appendChild(cell);
      }

      $('#demo-branch-slot').innerHTML = `
        <div class="add2sub-badge-box">
          <strong>想加算减口诀</strong>
          <span>${b} + <em>${animated ? ans : '?'}</em> = ${a}</span>
          <small>所以 ${a} − ${b} = ${animated ? ans : '?'}</small>
        </div>
      `;
      stepsList = analysis.add2subSteps;
      altHtml = `<p class="demo-alt-tip">💡 加减一家亲：记住 ${b}+${ans}=${a}，就能瞬间秒答 ${a}−${b}=${ans} 和 ${a}−${ans}=${b}！</p>`;
    } else {
      // 破十法演示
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

    const stepsHtml = `<ol>${stepsList.map((s) => `<li>${s}</li>`).join('')}</ol>`;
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
    qTimerId: null,
    nudgeTimerId: null,
    shakeTimerId: null,
    hintLevel: 0,
    focusMode: false,
  };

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
    return String(expr)
      .replace(/\+/g, styleOpSpan('+', false))
      .replace(/[−-]/g, styleOpSpan('-', false));
  }

  async function startQuizSession(customProblems = null, options = {}) {
    clearInterval(quiz.qTimerId);
    clearTimeout(quiz.nudgeTimerId);
    clearTimeout(quiz.shakeTimerId);
    const stage = $('#quiz-stage-select').value;
    quiz.stage = stage;
    quiz.isRevenge = Boolean(options.isRevenge);

    if (Array.isArray(customProblems) && customProblems.length > 0) {
      quiz.problems = customProblems.map((p, i) => ({
        ...p,
        index: i + 1,
        analysis: p.analysis || MathEngine.analyzeProblem(p),
        reasonLabel: options.isRevenge ? '🛡️ 错题复仇战 · 这次赢回来！' : (p.reasonLabel || ''),
      }));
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
    quiz.idx = 0;
    quiz.input = '';
    quiz.correctCount = 0;
    quiz.wrongIds = [];
    quiz.revengeQueue = [];
    quiz.results = new Array(quiz.problems.length).fill(null);
    quiz.combo = 0;
    quiz.maxCombo = 0;
    quiz.lastOp = '';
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
    quiz.hintLevel = 0;
    quiz.qStartTime = Date.now();
    quiz.firstKeyMs = 0;
    quiz.backspaceCount = 0;
    quiz.currentWrongInputs = [];
    quiz.firstErrorCode = '';
    quiz.firstWrongVal = null;

    // 变号微提醒：当上一题与本题主符号相反时（+ ↔ −），让符号轻跳一下防粗心
    const currMainOp = (p.op === '+' || p.op === '-') ? p.op : '';
    const opFlipped = Boolean(quiz.lastOp && currMainOp && quiz.lastOp !== currMainOp);
    quiz.lastOp = currMainOp;

    const reasonPill = $('#quiz-reason-pill');
    if (reasonPill) {
      if (p.reasonLabel) {
        reasonPill.textContent = p.reasonLabel.startsWith('🛡️') ? p.reasonLabel : `🎯 ${p.reasonLabel}`;
        reasonPill.hidden = false;
      } else if (opFlipped) {
        reasonPill.textContent = currMainOp === '-' ? '👀 变「减号 −」啦，看清符号！' : '👀 变「加号 +」啦，看清符号！';
        reasonPill.hidden = false;
      } else {
        reasonPill.hidden = true;
      }
    }

    // 切换数字键盘 vs 比大小3大键
    const isCompare = p.kind === 'compare';
    $('#quiz-numpad').hidden = isCompare;
    const cmpPad = $('#quiz-compare-pad');
    if (cmpPad) cmpPad.hidden = !isCompare;

    const pct = Math.round((quiz.idx / quiz.problems.length) * 100);
    $('#quiz-progress-fill').style.setProperty('--pct', `${pct}%`);
    $('#quiz-index-text').textContent = quiz.isRevenge
      ? `复仇 ${quiz.idx + 1} / ${quiz.problems.length}`
      : `第 ${quiz.idx + 1} / ${quiz.problems.length} 题`;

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

    // 温和提醒：按关卡难度延时，到点只让「💡 小提示」按钮柔和呼吸发光，不强行弹窗打断思考、不计入提示惩罚
    if ($('#chk-auto-hint').checked) {
      const nudgeMs = (MathEngine.STAGE_NUDGE_MS && MathEngine.STAGE_NUDGE_MS[quiz.stage]) || 8500;
      quiz.nudgeTimerId = setTimeout(() => {
        if (quiz.active && !quiz.locked && quiz.hintLevel === 0 && hintBtn) {
          hintBtn.classList.add('is-nudge');
        }
      }, nudgeMs);
    }
  }

  function renderQuizPrompt(overrideSlotText = '', isWrongShake = false, opFlipped = false) {
    const p = quiz.problems[quiz.idx];
    if (!p) return;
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

  function revealQuizHint(forceLevel) {
    const p = quiz.problems[quiz.idx];
    if (!p) return;
    $('#btn-quiz-hint')?.classList.remove('is-nudge');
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
        hintText.textContent = `💡 提示 1：破十法把 ${p.a} 分成 10 和 ${a.ones}，先算 10 − ${p.b}（或平十法先减 ${a.ones} 到 10）`;
        hintVis.innerHTML = SvgHelpers.renderTenFrameSVG(p, false);
      } else if (a.method === 'unknown20') {
        hintText.textContent = `💡 提示 1：${a.steps[0]}。${a.steps[1]}`;
        hintVis.innerHTML = '';
      } else if (a.method === 'chain20') {
        hintText.textContent = `💡 提示 1：先把前两个数算出来：${a.step1Expr} = ?`;
        hintVis.innerHTML = SvgHelpers.renderChainStepSVG(p, 'blank');
      } else if (a.method === 'compare20') {
        hintText.textContent = a.altTip
          ? `💡 巧观察：${a.altTip}`
          : `💡 提示 1：先算左边「${p.leftExpr}」，再和右边「${p.rightExpr}」比大小！`;
        hintVis.innerHTML = '';
      } else if (
        a.method === 'carry100' ||
        a.method === 'borrow100' ||
        a.method === 'carry100_1d' ||
        a.method === 'borrow100_1d' ||
        a.method === 'within100-basic'
      ) {
        hintText.textContent = `💡 提示 1：${a.steps[0]}`;
        hintVis.innerHTML = SvgHelpers.renderVerticalColumnSVG(p, 'blank');
      } else {
        hintText.textContent = `💡 提示：${a.steps[0]}`;
        hintVis.innerHTML = SvgHelpers.renderTenFrameSVG(p, false);
      }
    } else {
      const maskedTip = a.shortTip
        .replace(new RegExp(`=${p.ans}(?!\\d)`, 'g'), '=?')
        .replace(`得 ${p.ans}`, '得 ?')
        .replace(`填 ${p.ansSymbol || ''}`, '填 ?');
      hintText.textContent = `💡 完整思路：${maskedTip}`;
      if (a.method === 'make10') {
        hintVis.innerHTML = SvgHelpers.renderMake10BranchSVG(p, 'full');
      } else if (a.method === 'break10') {
        hintVis.innerHTML = SvgHelpers.renderBreak10BranchSVG(p, 'full');
      } else if (a.method === 'chain20') {
        hintVis.innerHTML = SvgHelpers.renderChainStepSVG(p, 'full');
      } else if (a.method === 'unknown20' || a.method === 'compare20') {
        hintVis.innerHTML = '';
      } else if (
        a.method === 'carry100' ||
        a.method === 'borrow100' ||
        a.method === 'carry100_1d' ||
        a.method === 'borrow100_1d' ||
        a.method === 'within100-basic'
      ) {
        hintVis.innerHTML = SvgHelpers.renderVerticalColumnSVG(p, 'blank');
      } else {
        hintVis.innerHTML = SvgHelpers.renderTenFrameSVG(p, false);
      }
    }
    hintVis.hidden = !hintVis.innerHTML.trim();
  }

  function evaluateQuizSubmission(rawVal) {
    if (!quiz.active || quiz.locked) return;
    const p = quiz.problems[quiz.idx];
    if (!p || rawVal === '' || rawVal === null || rawVal === undefined) return;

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

      const isFirstTry = !quiz.wrongIds.includes(p.id);
      const isGold = isFirstTry && quiz.hintLevel === 0;
      if (isFirstTry) {
        quiz.correctCount += 1;
        $('#quiz-correct-text').textContent = String(quiz.correctCount);
      }
      quiz.results[quiz.idx] = isGold ? 'gold' : 'silver';

      if (isGold) {
        quiz.combo += 1;
        quiz.maxCombo = Math.max(quiz.maxCombo, quiz.combo);
      } else {
        quiz.combo = 0;
        if (!quiz.revengeQueue.some((item) => item.id === p.id)) {
          quiz.revengeQueue.push(p);
        }
      }
      updateComboUI();
      renderQuizStars();

      // 每题只记录 1 次本地统计（修复此前错一次+改对计两次的统计误差）
      MathEngine.recordAnswer(
        state,
        p.id,
        isFirstTry,
        elapsedMs,
        isFirstTry ? null : { errorCode: quiz.firstErrorCode, wrongVal: quiz.firstWrongVal, ans: p.ans }
      );

      const activeStudent = ApiClient && ApiClient.getActiveStudent();
      if (activeStudent && ApiClient.isBackendAvailable()) {
        ApiClient.logAttempt(activeStudent.id, {
          fact_id: p.id,
          a: p.a,
          b: p.b,
          op: p.op,
          ans: p.ans,
          kind: p.kind || 'normal',
          stage: quiz.stage || 'carry20',
          is_correct: isFirstTry,
          first_key_ms: quiz.firstKeyMs || elapsedMs,
          total_ms: elapsedMs,
          backspace_count: quiz.backspaceCount,
          hint_level: quiz.hintLevel,
          wrong_inputs: quiz.currentWrongInputs,
          source: quiz.isRevenge ? 'revenge' : 'online',
          date_str: MathEngine.getTodayStr(),
        }).catch(() => {});
      }
      updateHeaderStats();
      renderHeatmap();

      const sec = (elapsedMs / 1000).toFixed(1);
      const isComboMilestone = isGold && (quiz.combo === 3 || quiz.combo === 5 || quiz.combo === 8);
      let praise = '';
      if (isComboMilestone) {
        praise = `🔥 ${quiz.combo} 连击达成！小飞船全速冲刺！`;
      } else if (isGold) {
        const pool = elapsedMs <= 3200 ? PRAISE_GOLD_FAST : PRAISE_GOLD;
        praise = pool[Math.floor(Math.random() * pool.length)];
      } else {
        praise = PRAISE_SILVER[Math.floor(Math.random() * PRAISE_SILVER.length)];
      }
      fb.className = 'quiz-feedback is-good';
      fb.textContent = state.showQuizTimer ? `${praise}（${sec}秒）` : praise;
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
      revealQuizHint(2);
      ReminderKit.playSound('wrong', state.soundEnabled);

      clearTimeout(quiz.shakeTimerId);
      quiz.shakeTimerId = setTimeout(() => {
        quiz.input = '';
        quiz.locked = false;
        renderQuizPrompt('', false, false);
      }, 420);
    }
  }

  function submitQuizAnswer() {
    if (!quiz.active || quiz.locked) return;
    const p = quiz.problems[quiz.idx];
    if (!p || p.kind === 'compare' || quiz.input === '') return;
    evaluateQuizSubmission(quiz.input);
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
    if (quiz.locked) return;
    if (!quiz.active) {
      startQuizSession();
      return;
    }
    const p = quiz.problems[quiz.idx];
    if (!p || p.kind === 'compare') return;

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
        isNewPB = Boolean(prevBest);
      }
    }

    const statsHtml = `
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
            { label: '🚀 挑战下一关', value: 'next-stage', cls: 'btn btn-accent' },
            { label: '⚡ 再刷一组', value: 'again', cls: 'btn btn-primary', autofocus: true },
          ]
        : [{ label: '⚡ 再来一组', value: 'again', cls: 'btn btn-primary', autofocus: true }];
    }

    const revengeCopy = quiz.revengeQueue.slice();
    const choice = await openModal({ title, html: copyHtml, buttons });

    if (choice === 'revenge' && revengeCopy.length > 0) {
      startQuizSession(revengeCopy, { isRevenge: true });
    } else if (choice === 'next-stage') {
      const stageOrder = MathEngine.STAGE_ORDER || [];
      const nextStage = stageOrder[stageOrder.indexOf(quiz.stage) + 1];
      if (nextStage) {
        $('#quiz-stage-select').value = nextStage;
      }
      startQuizSession();
    } else if (choice === 'again') {
      startQuizSession();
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

  /* ==================== 视图 4：云端学情诊断 & 举一反三 ==================== */

  function buildLocalDiagnosisFallback() {
    const weakList = MathEngine.getWeakAndSlowFacts(state);
    let totalAttempts = 0;
    let totalCorrect = 0;
    let totalMs = 0;
    let masteredCarry = 0;
    let masteredBorrow = 0;

    for (const f of MathEngine.CORE_CARRY_FACTS) {
      const st = state.stats[f.id];
      if (MathEngine.getFactStatus(st) === 'mastered') masteredCarry++;
    }
    for (const f of MathEngine.CORE_BORROW_FACTS) {
      const st = state.stats[f.id];
      if (MathEngine.getFactStatus(st) === 'mastered') masteredBorrow++;
    }
    for (const st of Object.values(state.stats || {})) {
      totalAttempts += st.attempts || 0;
      totalCorrect += st.correct || 0;
      totalMs += st.totalMs || 0;
    }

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

    const insights = totalAttempts === 0
      ? ['开启上方「家庭同步码」或直接做完 1 组 10 题后，这里会自动呈现 5 维错因归因与双热力图进度！']
      : [`本地已记录 ${totalAttempts} 次作答，发现 ${weakList.length} 道需加强题。开启云同步后可在平板与电脑之间实时同步学情与举一反三题单！`];

    return {
      summary: {
        total_attempts: totalAttempts,
        accuracy_pct: totalAttempts ? Math.round((totalCorrect / totalAttempts) * 100) : 0,
        fast_independent_pct: 0,
        avg_first_sec: totalAttempts ? Number((totalMs / totalAttempts / 1000).toFixed(1)) : 0,
        mastered_carry_count: masteredCarry,
        total_carry_count: 36,
        mastered_borrow_count: masteredBorrow,
        total_borrow_count: 36,
        weak_fact_count: weakList.length,
      },
      insights,
      error_patterns: errorPatterns,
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
    const bCount = typeof s.mastered_borrow_count === 'number' ? s.mastered_borrow_count : 0;
    const bTotal = s.total_borrow_count || 36;
    $('#kpi-carry').textContent = `进位 ${s.mastered_carry_count}/${s.total_carry_count} · 退位 ${bCount}/${bTotal}`;
    $('#kpi-acc').textContent = s.total_attempts ? `${s.accuracy_pct}%` : '--';
    $('#kpi-fast').textContent = (isCloud && s.total_attempts) ? `${s.fast_independent_pct}%` : '--';
    $('#kpi-first-sec').textContent = s.total_attempts ? `${s.avg_first_sec}s` : '--';
    $('#kpi-weak-cnt').textContent = `待攻克薄弱/慢题 ${s.weak_fact_count} 道`;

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

    $('#select-borrow-method')?.addEventListener('change', (e) => {
      printConfig.borrowMethod = e.target.value;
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
    $('#btn-open-flashcard-print')?.addEventListener('click', () => openFlashcardDialog(printConfig.stage));
    $('#btn-open-flashcard')?.addEventListener('click', () => openFlashcardDialog($('#quiz-stage-select').value));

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

    // 秘籍页：凑十歌朗读
    $('#btn-speak-chant').addEventListener('click', () => {
      ReminderKit.speakZh('凑十歌：一九一九好朋友，二八二八手拉手，三七三七真亲密，四六四六一起走，五五凑成一双手！看大数，分小数，凑成十，算得数！');
    });

    // 秘籍页：点子搬家预设题切换 & 退位减法策略切换 & 加减一家亲
    $$('.demo-presets .chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        $$('.demo-presets .chip-btn').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        const [a, b, op] = btn.dataset.demo.split(',');
        demoState = { ...demoState, a: Number(a), b: Number(b), op, animated: false };
        renderDemoStage();
      });
    });

    $('#demo-sub-methods')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sub-method]');
      if (!btn) return;
      demoState.subMethod = btn.dataset.subMethod;
      demoState.animated = false;
      renderDemoStage();
    });

    $('#fact-family-pills')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ff-idx]');
      if (!btn) return;
      activeFactFamilyIdx = Number(btn.dataset.ffIdx) || 0;
      ReminderKit.playSound('tap', state.soundEnabled);
      renderFactFamilyLearn();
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
    $('#btn-quiz-start').addEventListener('click', () => startQuizSession());
    $('#quiz-stage-select').addEventListener('change', () => startQuizSession());
    $('#btn-quiz-hint').addEventListener('click', () => revealQuizHint());
    $('#btn-timer-toggle')?.addEventListener('click', () => {
      state.showQuizTimer = !state.showQuizTimer;
      MathEngine.saveState(state);
      const sec = quiz.active ? `${((Date.now() - quiz.qStartTime) / 1000).toFixed(1)}s` : '0.0s';
      updateTimerToggleUI(sec);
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
      if (dialogEl && dialogEl.open) return;
      if (familyDialogEl && familyDialogEl.open) return;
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
        MathEngine.saveState(state);
        updateHeaderStats();
        renderHeatmap();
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
    bindEvents();
    applyKidTheme(state.kidTheme || 'sky');
    updateHeaderStats();
    syncPrintControlsFromConfig();
    regeneratePrintSheet();
    renderDemoStage();
    renderFactFamilyLearn();
    initMatchGame();
    updateTimerToggleUI('0.0s');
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
