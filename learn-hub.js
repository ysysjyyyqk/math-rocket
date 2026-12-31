/* ==========================================================================
   learn-hub.js — 「口算提速秘籍 · 8 大必杀招」互动学习中心
   包含：8 大实战提速招式专属演示 + 亲手点子搬家 + 闪电配对双模式 + 当场 3 题验招点亮徽章
   ========================================================================== */

(function (global) {
  'use strict';

  const { MathEngine, SvgHelpers, ReminderKit } = global;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const SECRETS = [
    {
      id: 'friends10',
      num: '01',
      icon: '🤝',
      title: '凑十好朋友',
      badge: '10以内地基',
      tagline: '看到 8 秒答 2，看到 7 秒答 3',
      chant: '一九一九好朋友，二八二八手拉手，三七三七真亲密，四六四六一起走，五五凑成一双手！',
      targetStage: 'make10',
      targetStageLabel: '去第2关实战「凑十好朋友」',
      trialMode: 'match-game',
    },
    {
      id: 'move10',
      num: '02',
      icon: '🔵',
      title: '点子搬家凑十',
      badge: '20以内进位',
      tagline: '看大数、分小数、亲手搬满 10',
      chant: '看大数，分小数，凑成十，算得数！缺几个就搬几个，剩下几个就是十几！',
      targetStage: 'carry20',
      targetStageLabel: '去第3关实战「20以内进位加」',
      trialMode: 'quiz3',
    },
    {
      id: 'fast98',
      num: '03',
      icon: '⚡',
      title: '9和8加几秒杀',
      badge: '覆盖72%进位',
      tagline: '见 9 减 1、见 8 减 2 变十几',
      chant: '九加几，小数减一变十几！八加几，小数减二变十几！',
      targetStage: 'carry20',
      targetStageLabel: '去第3关秒杀「9/8加几」',
      trialMode: 'quiz3',
    },
    {
      id: 'doubles',
      num: '04',
      icon: '👯',
      title: '双胞胎与夹心数',
      badge: '专克 6+7 / 6+8',
      tagline: '相邻双胞胎+1，差 2 移 1 变一样',
      chant: '六六十二，六七十三！七七十四，七八十五！相差二，移一个，变成中间双胞胎！',
      targetStage: 'carry20',
      targetStageLabel: '去第3关专练「6+7、7+8」',
      trialMode: 'quiz3',
    },
    {
      id: 'borrow3',
      num: '05',
      icon: '✂️',
      title: '退位减法三绝招',
      badge: '20以内退位',
      tagline: '破十 / 平十 / 减9加1 减8加2',
      chant: '十几减九，个位加一！十几减八，个位加二！十几减七，个位加三！破十平十随你选！',
      targetStage: 'borrow20',
      targetStageLabel: '去第4关实战「20以内退位减」',
      trialMode: 'quiz3',
    },
    {
      id: 'family4',
      num: '06',
      icon: '🔺',
      title: '加减一家亲',
      badge: '记1组会4题',
      tagline: '3 个数变 4 道题，秒杀括号填空',
      chant: '三个好朋友组成一家亲，两道加法两道减法，盖住哪个都能一秒推出来！',
      targetStage: 'unknown20',
      targetStageLabel: '去第6关实战「括号填空」',
      trialMode: 'quiz3',
    },
    {
      id: 'round10',
      num: '07',
      icon: '🪄',
      title: '两位数凑整魔法',
      badge: '专克 15+19',
      tagline: '把 19 变 20，多加再减 / 多减再加',
      chant: '看到十九二十九，先当整十来相加减，多加了一就减一，多减了一就加回一！',
      targetStage: 'carry100',
      targetStageLabel: '去第11关实战「两位数进位加」',
      trialMode: 'quiz3',
    },
    {
      id: 'chainpair',
      num: '08',
      icon: '🌈',
      title: '连算先找好朋友',
      badge: '连加连减提速',
      tagline: '先凑整十或去尾数，不怕忘中间数',
      chant: '连加连减别急算，先扫一眼找朋友：凑成整十最好算，尾巴相同先减完！',
      targetStage: 'chain20',
      targetStageLabel: '去第7关实战「连加连减混合」',
      trialMode: 'quiz3',
    },
  ];

  // 各招式内部演示状态
  const hubState = {
    activeId: 'friends10',
    getState: null,
    saveState: null,
    onJumpToStage: null,
    // 01: 凑十歌激活句 + 配对游戏
    chantIdx: 1,
    matchMode: 'ten', // 'ten' | 'hundred'
    match: { cards: [], pickedIdx: null, matchedPairs: 0, totalPairs: 6, startTime: 0, timerId: null, lock: false },
    // 02: 点子搬家（支持逐颗点击搬家 + 自定义数字）
    move: { a: 8, b: 5, movedCount: 0 },
    // 03: 9/8加几秒杀
    fast98: { base: 9, other: 6, revealed: false },
    // 04: 双胞胎与夹心数
    doubles: { mode: 'near', a: 6, b: 7, transformed: false },
    // 05: 退位减法三绝招
    borrow: { a: 13, b: 8, method: 'break10', animated: false },
    // 06: 加减一家亲（可点击隐藏任意节点练填空）
    family: { idx: 0, hiddenRole: '' }, // '' | 'a' | 'b' | 'sum'
    // 07: 两位数凑整魔法
    round10: { presetIdx: 0, step: 0 }, // 0=原式 1=凑整变形 2=算出得数
    // 08: 连算找好朋友
    chain: { presetIdx: 0, paired: false },
    // 右栏当场试招 3 题状态
    trial: {
      secretId: '',
      questions: [],
      idx: 0,
      passedCount: 0,
      locked: false,
      completed: false,
      feedback: '',
      feedbackType: '',
    },
  };

  const FRIENDS_VERSES = [
    { a: 1, b: 9, text: '一九一九好朋友' },
    { a: 2, b: 8, text: '二八二八手拉手' },
    { a: 3, b: 7, text: '三七三七真亲密' },
    { a: 4, b: 6, text: '四六四六一起走' },
    { a: 5, b: 5, text: '五五凑成一双手' },
  ];

  const ROUND10_PRESETS = [
    { a: 15, op: '+', b: 19, rounded: 20, diff: 1, mid: 35, ans: 34, label: '15 + 19', magic: '把 19 变成 20（多加了 1）', eq1: '15 + 20 = 35', eq2: '35 − 1 = 34' },
    { a: 26, op: '+', b: 18, rounded: 20, diff: 2, mid: 46, ans: 44, label: '26 + 18', magic: '把 18 变成 20（多加了 2）', eq1: '26 + 20 = 46', eq2: '46 − 2 = 44' },
    { a: 34, op: '-', b: 19, rounded: 20, diff: 1, mid: 14, ans: 15, label: '34 − 19', magic: '把 19 变成 20（多减了 1，要加回来！）', eq1: '34 − 20 = 14', eq2: '14 + 1 = 15' },
    { a: 52, op: '-', b: 28, rounded: 30, diff: 2, mid: 22, ans: 24, label: '52 − 28', magic: '把 28 变成 30（多减了 2，要加回来！）', eq1: '52 − 30 = 22', eq2: '22 + 2 = 24' },
    { a: 28, op: '+', b: 7, rounded: 30, diff: 2, mid: 30, ans: 35, label: '28 + 7', magic: '从 7 里借 2 给 28 凑成 30，剩 5', eq1: '28 + 2 = 30', eq2: '30 + 5 = 35' },
    { a: 43, op: '-', b: 9, rounded: 10, diff: 1, mid: 33, ans: 34, label: '43 − 9', magic: '先减整十 10（多减了 1，再加回 1）', eq1: '43 − 10 = 33', eq2: '33 + 1 = 34' },
  ];

  const CHAIN_PRESETS = [
    { nums: [6, 7, 4], ops: ['+', '+'], pairIdx: [0, 2], pairText: '6 + 4 = 10', restText: '10 + 7 = 17', ans: 17, label: '6 + 7 + 4', tip: '6 和 4 是凑十好朋友，先合体变 10！' },
    { nums: [8, 5, 2], ops: ['+', '+'], pairIdx: [0, 2], pairText: '8 + 2 = 10', restText: '10 + 5 = 15', ans: 15, label: '8 + 5 + 2', tip: '8 和 2 手拉手先凑 10，一眼看出 15！' },
    { nums: [15, 7, 5], ops: ['-', '-'], pairIdx: [0, 2], pairText: '15 − 5 = 10', restText: '10 − 7 = 3', ans: 3, label: '15 − 7 − 5', tip: '15 和 5 尾巴都是 5，先减 5 变 10 超好算！' },
    { nums: [14, 8, 4], ops: ['-', '-'], pairIdx: [0, 2], pairText: '14 − 4 = 10', restText: '10 − 8 = 2', ans: 2, label: '14 − 8 − 4', tip: '先把个位 4 减光变 10，再算 10 − 8 = 2！' },
    { nums: [7, 6, 3], ops: ['+', '+'], pairIdx: [0, 2], pairText: '7 + 3 = 10', restText: '10 + 6 = 16', ans: 16, label: '7 + 6 + 3', tip: '三七真亲密！先凑 10 再加 6 等于 16！' },
    { nums: [16, 9, 6], ops: ['-', '-'], pairIdx: [0, 2], pairText: '16 − 6 = 10', restText: '10 − 9 = 1', ans: 1, label: '16 − 9 − 6', tip: '尾巴都是 6！16 先减 6 变 10，10 − 9 = 1！' },
  ];

  function getAppState() {
    return hubState.getState ? hubState.getState() : { soundEnabled: true, learnedSecrets: [] };
  }

  function getLearnedList() {
    const st = getAppState();
    return Array.isArray(st.learnedSecrets) ? st.learnedSecrets : [];
  }

  function markSecretLearned(secretId, practiceMetrics = null) {
    const st = getAppState();
    if (!Array.isArray(st.learnedSecrets)) st.learnedSecrets = [];
    const partial = {};
    if (!st.learnedSecrets.includes(secretId)) {
      st.learnedSecrets.push(secretId);
      partial.learnedSecrets = st.learnedSecrets;
    }
    if (practiceMetrics && typeof practiceMetrics === 'object') {
      if (!st.secretPractice || typeof st.secretPractice !== 'object') st.secretPractice = {};
      const prev = st.secretPractice[secretId] || {};
      st.secretPractice[secretId] = {
        runs: (prev.runs || 0) + 1,
        lastSec: practiceMetrics.sec ?? prev.lastSec ?? null,
        bestSec: practiceMetrics.sec != null
          ? (prev.bestSec != null ? Math.min(prev.bestSec, practiceMetrics.sec) : practiceMetrics.sec)
          : (prev.bestSec ?? null),
        lastAt: Date.now(),
      };
      partial.secretPractice = st.secretPractice;
    }
    if (Object.keys(partial).length > 0) {
      if (hubState.saveState) hubState.saveState(st);
      if (hubState.onPrefsChanged) hubState.onPrefsChanged(partial);
    }
    renderSecretDeck();
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function buildSmartChoices(ans, extras = [], minVal = 1, maxVal = 99) {
    const set = new Set([ans]);
    for (const x of extras) {
      if (typeof x === 'number' && x >= minVal && x <= maxVal && x !== ans) {
        set.add(x);
      }
      if (set.size >= 4) break;
    }
    const offsets = shuffle([1, -1, 2, -2, 10, -10, 3, -3]);
    for (const d of offsets) {
      const cand = ans + d;
      if (cand >= minVal && cand <= maxVal && !set.has(cand)) {
        set.add(cand);
      }
      if (set.size >= 4) break;
    }
    return shuffle(Array.from(set).slice(0, 4));
  }

  /**
   * 为当前秘籍生成 3 道对口「当场试招」小题
   */
  function generateTrialQuestions(secretId) {
    const pickN = (arr, n = 3) => shuffle(arr).slice(0, n);

    if (secretId === 'move10') {
      const pool = [
        [8, 5], [7, 6], [8, 7], [7, 5], [6, 8], [9, 5], [7, 4], [8, 6], [9, 7],
      ];
      return pickN(pool).map(([a, b]) => {
        const big = Math.max(a, b);
        const small = Math.min(a, b);
        const need = 10 - big;
        const rest = small - need;
        const ans = a + b;
        return {
          prompt: `${a} + ${b} = ?`,
          ans,
          choices: buildSmartChoices(ans, [ans - 1, ans + 1, ans - 10]),
          tip: `搬 ${need} 个凑成 10，剩 ${rest} 个 → 10 + ${rest} = ${ans}！`,
        };
      });
    }

    if (secretId === 'fast98') {
      const pool = [
        [9, 4], [9, 6], [9, 7], [9, 5], [9, 8], [8, 5], [8, 6], [8, 7], [8, 4],
      ];
      return pickN(pool).map(([base, other]) => {
        const ans = base + other;
        const minus = base === 9 ? 1 : 2;
        return {
          prompt: `${base} + ${other} = ?`,
          ans,
          choices: buildSmartChoices(ans, [ans - 1, ans + 1, 10 + other]),
          tip: `见 ${base} 减 ${minus}：${other} − ${minus} = ${other - minus}，前面加 1 得 ${ans}！`,
        };
      });
    }

    if (secretId === 'doubles') {
      const pool = [
        { a: 6, b: 7, tip: '想双胞胎 6+6=12，再加 1 得 13！' },
        { a: 7, b: 8, tip: '想双胞胎 7+7=14，再加 1 得 15！' },
        { a: 8, b: 9, tip: '想双胞胎 8+8=16，再加 1 得 17！' },
        { a: 5, b: 7, tip: '夹心双胞胎：7 给 5 一个，变成 6+6=12！' },
        { a: 6, b: 8, tip: '夹心双胞胎：8 给 6 一个，变成 7+7=14！' },
        { a: 7, b: 9, tip: '夹心双胞胎：9 给 7 一个，变成 8+8=16！' },
      ];
      return pickN(pool).map((item) => {
        const ans = item.a + item.b;
        return {
          prompt: `${item.a} + ${item.b} = ?`,
          ans,
          choices: buildSmartChoices(ans, [ans - 1, ans + 1, ans - 2]),
          tip: item.tip,
        };
      });
    }

    if (secretId === 'borrow3') {
      const pool = [
        { a: 14, b: 9, tip: '减 9 加 1：个位 4 + 1 = 5！' },
        { a: 16, b: 9, tip: '减 9 加 1：个位 6 + 1 = 7！' },
        { a: 13, b: 8, tip: '减 8 加 2：个位 3 + 2 = 5！' },
        { a: 15, b: 8, tip: '减 8 加 2：个位 5 + 2 = 7！' },
        { a: 15, b: 7, tip: '减 7 加 3：个位 5 + 3 = 8！' },
        { a: 13, b: 7, tip: '减 7 加 3：个位 3 + 3 = 6！' },
        { a: 14, b: 6, tip: '破十法：10−6=4，4+4=8！' },
      ];
      return pickN(pool).map((item) => {
        const ans = item.a - item.b;
        return {
          prompt: `${item.a} − ${item.b} = ?`,
          ans,
          choices: buildSmartChoices(ans, [ans - 1, ans + 1, item.a - 10]),
          tip: item.tip,
        };
      });
    }

    if (secretId === 'family4') {
      const pool = [
        { prompt: '8 + ( ? ) = 13', ans: 5, tip: '5、8、13 一家亲，8+5=13！' },
        { prompt: '( ? ) + 7 = 13', ans: 6, tip: '6、7、13 一家亲，6+7=13！' },
        { prompt: '15 − ( ? ) = 8', ans: 7, tip: '7、8、15 一家亲，15−7=8！' },
        { prompt: '( ? ) − 6 = 8', ans: 14, tip: '6、8、14 一家亲，6+8=14！' },
        { prompt: '9 + ( ? ) = 15', ans: 6, tip: '6、9、15 一家亲，9+6=15！' },
        { prompt: '12 − ( ? ) = 5', ans: 7, tip: '5、7、12 一家亲，12−7=5！' },
      ];
      return pickN(pool).map((item) => ({
        prompt: item.prompt,
        ans: item.ans,
        choices: buildSmartChoices(item.ans, [item.ans - 1, item.ans + 1, item.ans + 2]),
        tip: item.tip,
      }));
    }

    if (secretId === 'round10') {
      const pool = [
        { prompt: '15 + 19 = ?', ans: 34, extras: [24, 35, 36], tip: '15+20=35，多加1再减1 → 34！' },
        { prompt: '26 + 19 = ?', ans: 45, extras: [35, 46, 44], tip: '26+20=46，多加1再减1 → 45！' },
        { prompt: '34 − 19 = ?', ans: 15, extras: [25, 13, 14], tip: '34−20=14，多减1再加1 → 15！' },
        { prompt: '42 − 18 = ?', ans: 24, extras: [34, 22, 26], tip: '42−20=22，多减2再加2 → 24！' },
        { prompt: '28 + 15 = ?', ans: 43, extras: [33, 42, 44], tip: '28借2变30，30+13=43！' },
        { prompt: '53 − 29 = ?', ans: 24, extras: [34, 22, 26], tip: '53−30=23，多减1再加1 → 24！' },
      ];
      return pickN(pool).map((item) => ({
        prompt: item.prompt,
        ans: item.ans,
        choices: buildSmartChoices(item.ans, item.extras),
        tip: item.tip,
      }));
    }

    if (secretId === 'chainpair') {
      return pickN(CHAIN_PRESETS).map((p) => ({
        prompt: `${p.label} = ?`,
        ans: p.ans,
        choices: buildSmartChoices(p.ans, [p.ans - 1, p.ans + 1, p.ans + 2]),
        tip: `先算 ${p.pairText}，再算 ${p.restText}！`,
      }));
    }

    return [];
  }

  /* ==================== 渲染 1：顶部 8 招图鉴卡导航 ==================== */

  function renderSecretDeck() {
    const deckEl = $('#learn-secret-deck');
    const progEl = $('#learn-mastery-badge');
    if (!deckEl) return;

    const learned = getLearnedList();
    if (progEl) {
      progEl.textContent = `🏅 已掌握 ${learned.length} / ${SECRETS.length} 招`;
      progEl.classList.toggle('is-all-done', learned.length >= SECRETS.length);
    }

    deckEl.innerHTML = SECRETS.map((sec) => {
      const active = sec.id === hubState.activeId;
      const done = learned.includes(sec.id);
      return `
        <button type="button" class="secret-card-tab ${active ? 'is-active' : ''} ${done ? 'is-learned' : ''}" data-secret-id="${sec.id}" aria-pressed="${active}">
          <div class="sct-top">
            <span class="sct-num">第${sec.num}招</span>
            <span class="sct-state">${done ? '✓ 已学会' : sec.badge}</span>
          </div>
          <div class="sct-main">
            <span class="sct-icon" aria-hidden="true">${sec.icon}</span>
            <strong class="sct-title">${sec.title}</strong>
          </div>
          <span class="sct-sub">${sec.tagline}</span>
        </button>
      `;
    }).join('');
  }

  /* ==================== 渲染 2：核心工作台（左演示 + 右验招/游戏） ==================== */

  function selectSecret(secretId) {
    if (!SECRETS.some((s) => s.id === secretId)) return;
    hubState.activeId = secretId;
    clearInterval(hubState.match.timerId);

    const sec = SECRETS.find((s) => s.id === secretId);
    renderSecretDeck();
    renderWorkbenchHeader(sec);
    renderActiveDemo(sec);

    if (sec.trialMode === 'match-game') {
      initMatchGame(hubState.matchMode);
    } else {
      startTrialForSecret(secretId);
    }
  }

  function renderWorkbenchHeader(sec) {
    const titleEl = $('#learn-active-title');
    const chantEl = $('#learn-active-chant');
    const jumpBtn = $('#btn-learn-jump-stage');
    if (titleEl) titleEl.textContent = `${sec.icon} 第${sec.num}招 · ${sec.title}`;
    if (chantEl) chantEl.textContent = `口诀：${sec.chant}`;
    if (jumpBtn) {
      jumpBtn.textContent = `🚀 ${sec.targetStageLabel}`;
      jumpBtn.dataset.stage = sec.targetStage;
    }
  }

  function renderActiveDemo(sec) {
    const stageEl = $('#learn-demo-stage');
    if (!stageEl) return;

    switch (sec.id) {
      case 'friends10':
        renderDemoFriends10(stageEl);
        break;
      case 'move10':
        renderDemoMove10(stageEl);
        break;
      case 'fast98':
        renderDemoFast98(stageEl);
        break;
      case 'doubles':
        renderDemoDoubles(stageEl);
        break;
      case 'borrow3':
        renderDemoBorrow3(stageEl);
        break;
      case 'family4':
        renderDemoFamily4(stageEl);
        break;
      case 'round10':
        renderDemoRound10(stageEl);
        break;
      case 'chainpair':
        renderDemoChainPair(stageEl);
        break;
      default:
        break;
    }
  }

  /* ---------- 招式 01：凑十好朋友（互动发声凑十歌 + 实时十格阵） ---------- */
  function renderDemoFriends10(root) {
    const v = FRIENDS_VERSES[hubState.chantIdx] || FRIENDS_VERSES[1];
    const cells = [];
    for (let i = 0; i < 10; i++) {
      const cls = i < v.a ? 'anim-dot--a' : 'anim-dot--b';
      cells.push(`<div class="anim-cell"><span class="anim-dot ${cls}"></span></div>`);
    }

    root.innerHTML = `
      <div class="l-demo-block">
        <p class="l-helper-tip">👇 点任意一句凑十歌，听读音、看它们怎么刚好填满 10 个格子！</p>
        <div class="chant-verse-interactive" role="group" aria-label="凑十歌互动卡片">
          ${FRIENDS_VERSES.map((item, idx) => `
            <button type="button" class="verse-btn ${idx === hubState.chantIdx ? 'is-active' : ''}" data-verse-idx="${idx}">
              <strong>${item.a} ↔ ${item.b}</strong>
              <span>${item.text}</span>
            </button>
          `).join('')}
        </div>

        <div class="friends-visual-stage">
          <div class="friends-big-eq">
            <span class="f-num-a">${v.a}</span>
            <span class="prompt-op prompt-op--plus">+</span>
            <span class="f-num-b">${v.b}</span>
            <span>=</span>
            <span class="f-num-ten">10</span>
          </div>
          <div class="anim-tenframe is-full-ten">${cells.join('')}</div>
          <p class="friends-explain">蓝色 <strong>${v.a}</strong> 个 + 橙色 <strong>${v.b}</strong> 个 = 刚好满满 <strong>10</strong> 个！以后看到 <strong>${v.a}</strong> 立刻想到 <strong>${v.b}</strong>，看到 <strong>${v.b}</strong> 立刻想到 <strong>${v.a}</strong>！</p>
        </div>
      </div>
    `;
  }

  /* ---------- 招式 02：点子搬家凑十法（可亲手点击空位一颗颗搬点子 + 任意算式定制） ---------- */
  function renderDemoMove10(root) {
    const { a, b } = hubState.move;
    const ans = a + b;
    const problem = { a, b, op: '+', ans, kind: 'normal' };
    problem.analysis = MathEngine.analyzeProblem(problem);
    const { big, small, need, rest } = problem.analysis;
    const moved = Math.min(hubState.move.movedCount, need);
    const done = moved >= need;

    const presets = [[8, 5], [6, 7], [7, 8], [9, 6], [7, 5], [6, 8], [9, 4], [8, 7]];
    const leftCells = [];
    for (let i = 0; i < 10; i++) {
      if (i < big) {
        leftCells.push('<div class="anim-cell"><span class="anim-dot anim-dot--a"></span></div>');
      } else if (i < big + moved) {
        leftCells.push('<div class="anim-cell"><span class="anim-dot anim-dot--moved"></span></div>');
      } else {
        leftCells.push('<button type="button" class="anim-cell anim-cell--clickable" data-action="move-one" aria-label="点这里搬来1颗点子"><span class="anim-dot anim-dot--ghost"></span></button>');
      }
    }

    const rightCells = [];
    const rightRemain = small - moved;
    for (let i = 0; i < 10; i++) {
      if (i < rightRemain) {
        rightCells.push('<div class="anim-cell"><span class="anim-dot anim-dot--b"></span></div>');
      } else {
        rightCells.push('<div class="anim-cell"></div>');
      }
    }

    root.innerHTML = `
      <div class="l-demo-block">
        <div class="demo-presets">
          <span class="preset-label">高频题：</span>
          ${presets.map(([pa, pb]) => `
            <button type="button" class="chip-btn ${pa === a && pb === b ? 'is-active' : ''}" data-move-preset="${pa},${pb}">${pa} + ${pb}</button>
          `).join('')}
        </div>

        <div class="custom-pair-bar">
          <span>自选进位题：</span>
          <select id="move-custom-a" aria-label="第一个加数">
            ${[2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<option value="${n}" ${n === a ? 'selected' : ''}>${n}</option>`).join('')}
          </select>
          <strong class="prompt-op prompt-op--plus">+</strong>
          <select id="move-custom-b" aria-label="第二个加数">
            ${[2, 3, 4, 5, 6, 7, 8, 9].filter((n) => a + n > 10).map((n) => `<option value="${n}" ${n === b ? 'selected' : ''}>${n}</option>`).join('')}
          </select>
        </div>

        <div class="demo-stage">
          <div class="demo-equation">
            ${a} <span class="prompt-op prompt-op--plus">+</span> ${b} = <span class="demo-ans-box">${done ? ans : '?'}</span>
          </div>
          <p class="l-helper-tip l-helper-tip--center">${done ? `🎉 凑满 10 啦！右边还剩 ${rest} 个 → 10 + ${rest} = ${ans}！` : `👆 点左边虚线圆圈（或下面按钮），亲手从 ${small} 里搬 ${need - moved} 颗点子凑满 10！`}</p>

          <div class="anim-frames">
            <div class="anim-frame-wrap">
              <div class="anim-frame-label">${done ? `凑满 10！（${big}+${need}=10）` : `大数 ${big}（还差 ${need - moved} 个满 10）`}</div>
              <div class="anim-tenframe ${done ? 'is-full-ten' : ''}">${leftCells.join('')}</div>
            </div>
            <div class="anim-plus">+</div>
            <div class="anim-frame-wrap">
              <div class="anim-frame-label">${done ? `剩 ${rest} 个 → 10+${rest}=${ans}` : `小数 ${small}（还剩 ${rightRemain} 个）`}</div>
              <div class="anim-tenframe">${rightCells.join('')}</div>
            </div>
          </div>

          <div class="demo-controls">
            <button type="button" class="btn btn-primary btn-sm" data-action="move-all">${done ? '🔁 重播搬家' : '✨ 一键搬满 10'}</button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="move-reset">↺ 重置</button>
          </div>

          <div class="demo-explain-box">
            <div class="demo-branch-slot">${SvgHelpers.renderMake10BranchSVG(problem, 'full')}</div>
            <div class="demo-steps">
              <ol>${problem.analysis.steps.map((s) => `<li>${s}</li>`).join('')}</ol>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /* ---------- 招式 03：9加几 & 8加几秒杀法 ---------- */
  function renderDemoFast98(root) {
    const { base, other, revealed } = hubState.fast98;
    const minus = base === 9 ? 1 : 2;
    const ones = other - minus;
    const ans = base + other;
    const validOthers = base === 9 ? [2, 3, 4, 5, 6, 7, 8, 9] : [3, 4, 5, 6, 7, 8, 9];

    root.innerHTML = `
      <div class="l-demo-block">
        <div class="demo-sub-methods">
          <span class="preset-label">选大数：</span>
          <button type="button" class="chip-btn ${base === 9 ? 'is-active' : ''}" data-f98-base="9">9 加几（小数减 1）</button>
          <button type="button" class="chip-btn ${base === 8 ? 'is-active' : ''}" data-f98-base="8">8 加几（小数减 2）</button>
        </div>

        <div class="demo-presets">
          <span class="preset-label">点另一个数：</span>
          ${validOthers.map((n) => `
            <button type="button" class="chip-btn ${n === other ? 'is-active' : ''}" data-f98-other="${n}">${base} + ${n}</button>
          `).join('')}
        </div>

        <div class="magic-transform-stage">
          <div class="magic-eq-row">
            <span class="magic-pill magic-pill--base">${base}</span>
            <span class="prompt-op prompt-op--plus">+</span>
            <span class="magic-pill magic-pill--other">${other}</span>
            <span>=</span>
            <span class="magic-pill magic-pill--ans ${revealed ? 'is-revealed' : ''}">${revealed ? ans : '?'}</span>
          </div>

          <div class="magic-flow ${revealed ? 'is-revealed' : ''}">
            <div class="magic-step-card">
              <small>为什么快？</small>
              <strong>${base} 永远只借 ${minus} 个！</strong>
            </div>
            <span class="magic-arrow" aria-hidden="true">➜</span>
            <div class="magic-step-card is-highlight">
              <small>小数变身</small>
              <strong>${other} − ${minus} = <em>${ones}</em></strong>
            </div>
            <span class="magic-arrow" aria-hidden="true">➜</span>
            <div class="magic-step-card is-result">
              <small>前面戴上十位 1</small>
              <strong>1${ones}（就是 ${ans}！）</strong>
            </div>
          </div>

          <div class="demo-controls">
            <button type="button" class="btn btn-primary btn-sm" data-action="f98-toggle">
              ${revealed ? '🔁 再变一次身' : '⚡ 看 1 秒变身规律'}
            </button>
          </div>

          <div class="fast-cheat-strip">
            ${validOthers.slice(0, 6).map((n) => `
              <span class="cheat-chip ${n === other ? 'is-active' : ''}">${base}+${n} → <strong>1${n - minus}</strong></span>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  /* ---------- 招式 04：双胞胎 & 夹心数秒杀（专克 6+7 / 6+8） ---------- */
  function renderDemoDoubles(root) {
    const { mode, a, b, transformed } = hubState.doubles;
    const ans = a + b;
    const nearPresets = [[5, 6], [6, 7], [7, 8], [8, 9]];
    const gap2Presets = [[5, 7], [6, 8], [7, 9], [4, 6]];
    const presets = mode === 'near' ? nearPresets : gap2Presets;
    const mid = Math.floor((a + b) / 2);

    const makeBars = (count, extraCount, movedColor) => {
      const blocks = [];
      for (let i = 0; i < count; i++) {
        blocks.push('<span class="dbl-cube dbl-cube--base"></span>');
      }
      for (let i = 0; i < extraCount; i++) {
        blocks.push(`<span class="dbl-cube ${movedColor ? 'dbl-cube--moved' : 'dbl-cube--extra'}"></span>`);
      }
      return blocks.join('');
    };

    let row1Html = '';
    let row2Html = '';
    let explain = '';
    if (mode === 'near') {
      row1Html = makeBars(a, 0, false);
      row2Html = makeBars(a, 1, transformed);
      explain = transformed
        ? `先算双胞胎 <strong>${a} + ${a} = ${a * 2}</strong>，再加上多出来的 <strong>1</strong> 块 → <strong>${ans}</strong>！`
        : `看 ${a} 和 ${b} 是相邻邻居，只多出 1 块，先算双胞胎 ${a}+${a}！`;
    } else {
      row1Html = transformed ? makeBars(a, 1, true) : makeBars(a, 0, false);
      row2Html = transformed ? makeBars(mid, 0, false) : makeBars(mid, 1, false);
      explain = transformed
        ? `把 ${b} 最右边 1 块移给 ${a}，两排瞬间一样长，变成 <strong>${mid} + ${mid} = ${ans}</strong>！`
        : `${a} 和 ${b} 正好相差 2！点下面按钮，把大数的 1 块移给小数，直接变双胞胎！`;
    }

    root.innerHTML = `
      <div class="l-demo-block">
        <div class="demo-sub-methods">
          <span class="preset-label">选择招式：</span>
          <button type="button" class="chip-btn ${mode === 'near' ? 'is-active' : ''}" data-dbl-mode="near">邻居数（6+7 → 6+6+1）</button>
          <button type="button" class="chip-btn ${mode === 'gap2' ? 'is-active' : ''}" data-dbl-mode="gap2">夹心双胞胎（6+8 → 7+7）</button>
        </div>

        <div class="demo-presets">
          <span class="preset-label">高频卡壳题：</span>
          ${presets.map(([pa, pb]) => `
            <button type="button" class="chip-btn ${pa === a && pb === b ? 'is-active' : ''}" data-dbl-pair="${pa},${pb}">${pa} + ${pb}</button>
          `).join('')}
        </div>

        <div class="demo-stage">
          <div class="demo-equation">
            ${a} <span class="prompt-op prompt-op--plus">+</span> ${b} = <span class="demo-ans-box">${transformed ? ans : '?'}</span>
          </div>

          <div class="dbl-visual-box">
            <div class="dbl-bar-row">
              <span class="dbl-label">${transformed && mode === 'gap2' ? `${a}+1=${mid}` : a}</span>
              <div class="dbl-cubes">${row1Html}</div>
            </div>
            <div class="dbl-bar-row">
              <span class="dbl-label">${transformed && mode === 'gap2' ? `${b}−1=${mid}` : b}</span>
              <div class="dbl-cubes">${row2Html}</div>
            </div>
          </div>

          <p class="l-helper-tip l-helper-tip--center">${explain}</p>

          <div class="demo-controls">
            <button type="button" class="btn btn-primary btn-sm" data-action="dbl-toggle">
              ${transformed ? '↺ 还原积木' : (mode === 'near' ? '✨ 拆出双胞胎 + 1' : '✨ 移 1 块变双胞胎！')}
            </button>
          </div>
        </div>

        <div class="doubles-mini-table">
          <span>5+5=<strong>10</strong></span>
          <span>6+6=<strong>12</strong></span>
          <span>7+7=<strong>14</strong></span>
          <span>8+8=<strong>16</strong></span>
          <span>9+9=<strong>18</strong></span>
        </div>
      </div>
    `;
  }

  /* ---------- 招式 05：退位减法三绝招 + 速算规律 ---------- */
  function renderDemoBorrow3(root) {
    const { a, b, method, animated } = hubState.borrow;
    const ans = a - b;
    const problem = { a, b, op: '-', ans, kind: 'normal' };
    problem.analysis = MathEngine.analyzeProblem(problem);
    const analysis = problem.analysis;
    const presets = [[13, 8], [15, 7], [14, 9], [16, 8], [12, 7], [17, 9], [14, 6]];

    let leftLabel = '';
    let rightLabel = '';
    let leftCells = [];
    let rightCells = [];
    let branchHtml = '';
    let steps = analysis.steps;

    if (method === 'flat10') {
      const ones = analysis.flatPart1;
      const part2 = analysis.flatPart2;
      leftLabel = animated ? `10 − ${part2} = ${ans}` : `满 10 框（等会再减 ${part2}）`;
      rightLabel = animated ? `${a} − ${ones} = 10（个位减光）` : `个位 ${ones} 个（先减光归 10）`;
      for (let i = 0; i < 10; i++) {
        leftCells.push(`<div class="anim-cell"><span class="anim-dot ${animated && i >= ans ? 'anim-dot--crossed' : 'anim-dot--a'}"></span></div>`);
        rightCells.push(`<div class="anim-cell">${i < ones ? `<span class="anim-dot ${animated ? 'anim-dot--crossed' : 'anim-dot--b'}"></span>` : ''}</div>`);
      }
      branchHtml = SvgHelpers.renderFlat10BranchSVG(problem, 'full');
      steps = analysis.flatSteps;
    } else if (method === 'add2sub') {
      const ones = analysis.ones;
      leftLabel = animated ? `先补 ${10 - b} 凑满 10` : `先摆出减数 ${b} 个点`;
      rightLabel = animated ? `再加 ${ones} 凑到 ${a} → 共补 ${ans}` : `还要添几个变成 ${a}？`;
      for (let i = 0; i < 10; i++) {
        leftCells.push(`<div class="anim-cell"><span class="anim-dot ${i < b ? 'anim-dot--a' : (animated ? 'anim-dot--moved' : 'anim-dot--ghost')}"></span></div>`);
        rightCells.push(`<div class="anim-cell">${i < ones ? `<span class="anim-dot ${animated ? 'anim-dot--moved' : 'anim-dot--ghost'}"></span>` : ''}</div>`);
      }
      branchHtml = `
        <div class="add2sub-badge-box">
          <strong>想加算减口诀</strong>
          <span>${b} + <em>${animated ? ans : '?'}</em> = ${a}</span>
          <small>所以 ${a} − ${b} = ${animated ? ans : '?'}</small>
        </div>
      `;
      steps = analysis.add2subSteps;
    } else {
      const ones = analysis.ones;
      const remain = analysis.tenMinusB;
      leftLabel = animated ? `10 − ${b} = ${remain}（剩 ${remain}）` : `拆出 10 个（先减掉 ${b}）`;
      rightLabel = animated ? `合起来：${remain} + ${ones} = ${ans}` : `个位剩 ${ones} 个`;
      for (let i = 0; i < 10; i++) {
        leftCells.push(`<div class="anim-cell"><span class="anim-dot ${animated && i >= remain ? 'anim-dot--crossed' : 'anim-dot--a'}"></span></div>`);
        rightCells.push(`<div class="anim-cell">${i < ones ? `<span class="anim-dot ${animated ? 'anim-dot--moved' : 'anim-dot--b'}"></span>` : ''}</div>`);
      }
      branchHtml = SvgHelpers.renderBreak10BranchSVG(problem, 'full');
    }

    const fastRule = `极速结论：减 ${b} 就是「个位 ${a - 10} + ${10 - b} = ${ans}」（因为 10 − ${b} 永远剩 ${10 - b}！）`;

    root.innerHTML = `
      <div class="l-demo-block">
        <div class="demo-presets">
          <span class="preset-label">退位题：</span>
          ${presets.map(([pa, pb]) => `
            <button type="button" class="chip-btn ${pa === a && pb === b ? 'is-active' : ''}" data-brw-preset="${pa},${pb}">${pa} − ${pb}</button>
          `).join('')}
        </div>

        <div class="demo-sub-methods">
          <span class="preset-label">选顺手的方法：</span>
          <button type="button" class="chip-btn ${method === 'break10' ? 'is-active' : ''}" data-brw-method="break10">破十法</button>
          <button type="button" class="chip-btn ${method === 'flat10' ? 'is-active' : ''}" data-brw-method="flat10">平十法（连减）</button>
          <button type="button" class="chip-btn ${method === 'add2sub' ? 'is-active' : ''}" data-brw-method="add2sub">想加算减</button>
        </div>

        <div class="demo-stage">
          <div class="demo-equation">
            ${a} <span class="prompt-op prompt-op--minus">−</span> ${b} = <span class="demo-ans-box">${animated ? ans : '?'}</span>
          </div>

          <div class="anim-frames">
            <div class="anim-frame-wrap">
              <div class="anim-frame-label">${leftLabel}</div>
              <div class="anim-tenframe ${animated ? 'is-full-ten' : ''}">${leftCells.join('')}</div>
            </div>
            <div class="anim-plus">${method === 'add2sub' ? '⇄' : '−'}</div>
            <div class="anim-frame-wrap">
              <div class="anim-frame-label">${rightLabel}</div>
              <div class="anim-tenframe">${rightCells.join('')}</div>
            </div>
          </div>

          <div class="demo-controls">
            <button type="button" class="btn btn-primary btn-sm" data-action="brw-animate">${animated ? '🔁 再看一遍' : '✨ 演示计算过程'}</button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="brw-reset">↺ 重置</button>
          </div>

          <div class="demo-explain-box">
            <div class="demo-branch-slot">${branchHtml}</div>
            <div class="demo-steps">
              <ol>${steps.map((s) => `<li>${s}</li>`).join('')}</ol>
              <p class="demo-alt-tip">⚡ ${fastRule}</p>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /* ---------- 招式 06：加减一家亲（可点隐藏任意节点，秒懂括号填空） ---------- */
  function renderDemoFamily4(root) {
    const list = MathEngine.CORE_FACT_FAMILIES.slice(0, 10);
    const active = list[hubState.family.idx] || list[0];
    const hid = hubState.family.hiddenRole;

    const showVal = (role, val) => (hid === role ? '<span class="ff-qmark">?</span>' : `<strong>${val}</strong>`);
    const hintMsg = hid === 'sum'
      ? `盖住了头顶的大数！求大数就把下面两个数合起来：${active.a} + ${active.b} = ${active.sum}！`
      : hid === 'a'
        ? `盖住了左下角！用头顶大数减另一个角：${active.sum} − ${active.b} = ${active.a}！`
        : hid === 'b'
          ? `盖住了右下角！用头顶大数减另一个角：${active.sum} − ${active.a} = ${active.b}！`
          : '👆 试试点击三角形里的任意一个数字把它「盖住」，马上看懂括号填空题的秘密！';

    root.innerHTML = `
      <div class="l-demo-block">
        <div class="family-pills">
          ${list.map((f, idx) => `
            <button type="button" class="chip-btn ${idx === hubState.family.idx ? 'is-active' : ''}" data-fam-idx="${idx}">
              ${f.a} · ${f.b} · ${f.sum}
            </button>
          `).join('')}
        </div>

        <div class="demo-stage">
          <div class="ff-learn-layout ff-learn-layout--interactive">
            <div class="ff-triangle ff-triangle--xl">
              <button type="button" class="ff-node ff-node--sum ff-node--btn ${hid === 'sum' ? 'is-masked' : ''}" data-fam-mask="sum" title="点击盖住/显示总数">
                ${hid === 'sum' ? '?' : active.sum}
              </button>
              <div class="ff-node-row">
                <button type="button" class="ff-node ff-node--btn ${hid === 'a' ? 'is-masked' : ''}" data-fam-mask="a" title="点击盖住/显示">
                  ${hid === 'a' ? '?' : active.a}
                </button>
                <button type="button" class="ff-node ff-node--btn ${hid === 'b' ? 'is-masked' : ''}" data-fam-mask="b" title="点击盖住/显示">
                  ${hid === 'b' ? '?' : active.b}
                </button>
              </div>
              <small class="ff-tap-tip">点圆圈盖住猜一猜</small>
            </div>

            <div class="ff-learn-eqs ff-learn-eqs--lg">
              <div class="ff-learn-eq is-add">${showVal('a', active.a)} <span class="prompt-op prompt-op--plus">+</span> ${showVal('b', active.b)} = ${showVal('sum', active.sum)}</div>
              <div class="ff-learn-eq is-add">${showVal('b', active.b)} <span class="prompt-op prompt-op--plus">+</span> ${showVal('a', active.a)} = ${showVal('sum', active.sum)}</div>
              <div class="ff-learn-eq is-sub">${showVal('sum', active.sum)} <span class="prompt-op prompt-op--minus">−</span> ${showVal('a', active.a)} = ${showVal('b', active.b)}</div>
              <div class="ff-learn-eq is-sub">${showVal('sum', active.sum)} <span class="prompt-op prompt-op--minus">−</span> ${showVal('b', active.b)} = ${showVal('a', active.a)}</div>
            </div>
          </div>

          <p class="l-helper-tip l-helper-tip--center">${hintMsg}</p>
        </div>
      </div>
    `;
  }

  /* ---------- 招式 07：两位数凑整魔法（专克 15+19、34−19） ---------- */
  function renderDemoRound10(root) {
    const p = ROUND10_PRESETS[hubState.round10.presetIdx] || ROUND10_PRESETS[0];
    const step = hubState.round10.step;
    const opSpan = p.op === '-'
      ? '<span class="prompt-op prompt-op--minus">−</span>'
      : '<span class="prompt-op prompt-op--plus">+</span>';

    root.innerHTML = `
      <div class="l-demo-block">
        <div class="demo-presets">
          <span class="preset-label">经典两位数：</span>
          ${ROUND10_PRESETS.map((item, idx) => `
            <button type="button" class="chip-btn ${idx === hubState.round10.presetIdx ? 'is-active' : ''}" data-r10-idx="${idx}">${item.label}</button>
          `).join('')}
        </div>

        <div class="magic-transform-stage">
          <div class="demo-equation">
            ${p.a} ${opSpan} ${p.b} = <span class="demo-ans-box">${step >= 2 ? p.ans : '?'}</span>
          </div>

          <div class="r10-cards">
            <div class="r10-card ${step >= 1 ? 'is-lit' : ''}">
              <span class="r10-badge">第 1 步 · 变整十</span>
              <strong>${p.magic}</strong>
              <p>${p.eq1}</p>
            </div>
            <div class="r10-card ${step >= 2 ? 'is-lit is-final' : ''}">
              <span class="r10-badge">第 2 步 · 调回来</span>
              <strong>${p.op === '+' ? '多加的要减掉（或加余数）' : '多减的一定要加回来！'}</strong>
              <p>${p.eq2}</p>
            </div>
          </div>

          <div class="demo-controls">
            <button type="button" class="btn btn-primary btn-sm" data-action="r10-next">
              ${step === 0 ? '🪄 第 1 步：先变整十' : (step === 1 ? '✨ 第 2 步：调回得数！' : '🔁 再变一次魔法')}
            </button>
          </div>

          <p class="l-helper-tip l-helper-tip--center">
            💡 记牢口诀：<strong>加 19 = 加 20 再减 1</strong>；<strong>减 19 = 减 20 再加 1</strong>！不用列竖式 2 秒出答案！
          </p>
        </div>
      </div>
    `;
  }

  /* ---------- 招式 08：连加连减「先找好朋友」 ---------- */
  function renderDemoChainPair(root) {
    const p = CHAIN_PRESETS[hubState.chain.presetIdx] || CHAIN_PRESETS[0];
    const paired = hubState.chain.paired;
    const s1 = p.ops[0] === '-' ? '<span class="prompt-op prompt-op--minus">−</span>' : '<span class="prompt-op prompt-op--plus">+</span>';
    const s2 = p.ops[1] === '-' ? '<span class="prompt-op prompt-op--minus">−</span>' : '<span class="prompt-op prompt-op--plus">+</span>';

    root.innerHTML = `
      <div class="l-demo-block">
        <div class="demo-presets">
          <span class="preset-label">点一道连算题：</span>
          ${CHAIN_PRESETS.map((item, idx) => `
            <button type="button" class="chip-btn ${idx === hubState.chain.presetIdx ? 'is-active' : ''}" data-cp-idx="${idx}">${item.label}</button>
          `).join('')}
        </div>

        <div class="magic-transform-stage">
          <div class="chain-pair-eq ${paired ? 'is-paired' : ''}">
            <span class="cp-num is-friend">${p.nums[0]}</span>
            ${s1}
            <span class="cp-num is-middle">${p.nums[1]}</span>
            ${s2}
            <span class="cp-num is-friend">${p.nums[2]}</span>
            <span>=</span>
            <span class="demo-ans-box">${paired ? p.ans : '?'}</span>
          </div>

          <div class="cp-bridge-banner ${paired ? 'is-paired' : ''}">
            ${paired
              ? `🌈 好朋友先合体：<strong>${p.pairText}</strong> ➜ 再算 <strong>${p.restText}</strong>！`
              : `👀 别急着从左往右硬算！找找哪两个数是能变出「10」的好朋友？`}
          </div>

          <div class="demo-controls">
            <button type="button" class="btn btn-primary btn-sm" data-action="cp-toggle">
              ${paired ? '↺ 还原题目' : '🌈 召唤好朋友凑 10！'}
            </button>
          </div>

          <p class="l-helper-tip l-helper-tip--center">💡 ${p.tip}</p>
        </div>
      </div>
    `;
  }

  /* ==================== 渲染 3：右栏「当场试 3 题」 / 「闪电配对双模式」 ==================== */

  function startTrialForSecret(secretId) {
    hubState.trial = {
      secretId,
      questions: generateTrialQuestions(secretId),
      idx: 0,
      passedCount: 0,
      locked: false,
      completed: false,
      feedback: '用刚看到的招式，3 题全对马上点亮徽章！',
      feedbackType: '',
    };
    renderTrialPanel();
  }

  function renderTrialPanel() {
    const box = $('#learn-trial-panel');
    if (!box) return;
    const t = hubState.trial;
    const sec = SECRETS.find((s) => s.id === hubState.activeId);
    const learned = getLearnedList().includes(hubState.activeId);

    if (t.completed) {
      const currIdx = SECRETS.findIndex((s) => s.id === hubState.activeId);
      const nextSec = SECRETS[currIdx + 1];
      box.innerHTML = `
        <div class="card-head">
          <h3>⚡ 当场试招 · 通关！</h3>
          <span class="tag tag-green">✓ 已点亮</span>
        </div>
        <div class="trial-victory">
          <div class="trial-trophy" aria-hidden="true">🏅</div>
          <h4>太棒啦！你已掌握「${sec.title}」！</h4>
          <p>招式徽章已点亮，现在去实战关卡用这招碾压题目吧！</p>
          <div class="trial-victory-actions">
            <button type="button" class="btn btn-primary" data-trial-action="jump-stage">🚀 ${sec.targetStageLabel}</button>
            ${nextSec ? `<button type="button" class="btn btn-accent" data-trial-action="next-secret">➡️ 学下一招：${nextSec.title}</button>` : ''}
            <button type="button" class="btn btn-secondary btn-sm" data-trial-action="replay">🔄 再试 3 题</button>
          </div>
        </div>
      `;
      return;
    }

    const q = t.questions[t.idx];
    if (!q) return;

    const stars = t.questions.map((_, i) => (
      `<span class="trial-star ${i < t.passedCount ? 'is-earned' : ''}">${i < t.passedCount ? '★' : '☆'}</span>`
    )).join('');

    box.innerHTML = `
      <div class="card-head">
        <h3>⚡ 当场试 3 题（验真功）</h3>
        <span class="tag ${learned ? 'tag-green' : 'tag-orange'}">${learned ? '✓ 已掌握' : `第 ${t.idx + 1} / 3 题`}</span>
      </div>
      <div class="trial-stars-row" aria-label="试招进度">${stars}</div>
      <div class="trial-prompt">${q.prompt.replace(/[+−-]/g, (m) => (m === '+' ? '<span class="prompt-op prompt-op--plus">+</span>' : '<span class="prompt-op prompt-op--minus">−</span>'))}</div>
      <div class="trial-choices" role="group" aria-label="选择答案">
        ${q.choices.map((val) => `
          <button type="button" class="trial-choice-btn" data-trial-choice="${val}">${val}</button>
        `).join('')}
      </div>
      <p class="trial-feedback ${t.feedbackType ? `is-${t.feedbackType}` : ''}" aria-live="polite">${t.feedback}</p>
      <div class="trial-footer-row">
        <button type="button" class="btn btn-sm btn-ghost" data-trial-action="replay">🔄 换 3 题</button>
        <button type="button" class="btn btn-sm btn-secondary" data-trial-action="jump-stage">🚀 直接去闯关</button>
      </div>
    `;
  }

  function handleTrialChoice(val, btnEl) {
    const t = hubState.trial;
    if (t.locked || t.completed) return;
    const q = t.questions[t.idx];
    if (!q) return;

    const soundOn = getAppState().soundEnabled !== false;
    if (Number(val) === q.ans) {
      t.locked = true;
      t.passedCount += 1;
      t.feedback = `✅ 秒杀！${q.tip}`;
      t.feedbackType = 'good';
      if (btnEl) btnEl.classList.add('is-correct');
      ReminderKit.playSound('correct', soundOn, t.passedCount);

      const fbEl = $('#learn-trial-panel .trial-feedback');
      if (fbEl) {
        fbEl.className = 'trial-feedback is-good';
        fbEl.textContent = t.feedback;
      }

      setTimeout(() => {
        t.locked = false;
        t.idx += 1;
        if (t.idx >= t.questions.length) {
          t.completed = true;
          markSecretLearned(t.secretId);
          ReminderKit.playSound('celebrate', soundOn);
        } else {
          t.feedback = '继续用刚才的招式，一秒出答案！';
          t.feedbackType = '';
        }
        renderTrialPanel();
      }, 950);
    } else {
      t.feedback = `差一点点哦！提示：${q.tip.replace(String(q.ans), '?')}`;
      t.feedbackType = 'oops';
      if (btnEl) {
        btnEl.classList.add('is-wrong');
        btnEl.disabled = true;
      }
      ReminderKit.playSound('wrong', soundOn);
      const fbEl = $('#learn-trial-panel .trial-feedback');
      if (fbEl) {
        fbEl.className = 'trial-feedback is-oops';
        fbEl.textContent = t.feedback;
      }
    }
  }

  /* ---------- 第 1 招专属右栏：「凑十 / 凑百好朋友」闪电配对消消乐 ---------- */

  function initMatchGame(mode = 'ten') {
    hubState.matchMode = mode === 'hundred' ? 'hundred' : 'ten';
    clearInterval(hubState.match.timerId);

    const targetSum = hubState.matchMode === 'hundred' ? 100 : 10;
    const basePairs = hubState.matchMode === 'hundred'
      ? [[10, 90], [20, 80], [30, 70], [40, 60], [50, 50]]
      : [[1, 9], [2, 8], [3, 7], [4, 6], [5, 5]];
    const extra = basePairs[Math.floor(Math.random() * 4)];
    const nums = shuffle([...basePairs, extra].flat());

    hubState.match = {
      targetSum,
      cards: nums.map((n, idx) => ({ idx, val: n, matched: false })),
      pickedIdx: null,
      matchedPairs: 0,
      totalPairs: 6,
      startTime: 0,
      timerId: null,
      lock: false,
    };
    renderMatchGamePanel('点任意两个合起来是 ' + targetSum + ' 的数字开始计时！');
  }

  function renderMatchGamePanel(feedbackText = '') {
    const box = $('#learn-trial-panel');
    if (!box) return;
    const m = hubState.match;
    const learned = getLearnedList().includes('friends10');
    const secText = m.startTime ? ((Date.now() - m.startTime) / 1000).toFixed(1) : '0.0';

    box.innerHTML = `
      <div class="card-head">
        <h3>⚡ 闪电配对消消乐</h3>
        <span class="tag ${learned ? 'tag-green' : 'tag-orange'}">${learned ? '✓ 已掌握' : '通关即点亮'}</span>
      </div>

      <div class="match-mode-bar" role="group" aria-label="配对目标切换">
        <button type="button" class="chip-btn ${hubState.matchMode === 'ten' ? 'is-active' : ''}" data-match-mode="ten">凑 10（1~9）</button>
        <button type="button" class="chip-btn ${hubState.matchMode === 'hundred' ? 'is-active' : ''}" data-match-mode="hundred">凑 100（整十进阶）</button>
      </div>

      <div class="match-stats">
        <span>已配对：<strong id="match-score">${m.matchedPairs}</strong> / 6</span>
        <span>用时：<strong id="match-timer">${secText}</strong> 秒</span>
        <button type="button" class="btn btn-sm btn-secondary" data-match-action="restart">新一局</button>
      </div>

      <div class="bubble-grid" id="bubble-grid" role="group" aria-label="好朋友配对气泡">
        ${m.cards.map((c) => `
          <button type="button" class="bubble-btn ${c.matched ? 'is-matched' : ''} ${m.pickedIdx === c.idx ? 'is-picked' : ''}" data-bubble-idx="${c.idx}" ${c.matched ? 'disabled' : ''}>
            ${c.val}
          </button>
        `).join('')}
      </div>
      <p class="match-feedback" id="match-feedback" aria-live="polite">${feedbackText}</p>
    `;
  }

  function handleBubbleClick(idx) {
    const m = hubState.match;
    if (m.lock) return;
    const card = m.cards[idx];
    if (!card || card.matched) return;
    const soundOn = getAppState().soundEnabled !== false;

    if (!m.startTime) {
      m.startTime = Date.now();
      m.timerId = setInterval(() => {
        const el = $('#match-timer');
        if (el) el.textContent = ((Date.now() - m.startTime) / 1000).toFixed(1);
      }, 100);
    }

    if (m.pickedIdx === null) {
      m.pickedIdx = idx;
      ReminderKit.playSound('tap', soundOn);
      renderMatchGamePanel(`已选 ${card.val}，再找它的好朋友（凑成 ${m.targetSum}）！`);
      return;
    }

    if (m.pickedIdx === idx) {
      m.pickedIdx = null;
      renderMatchGamePanel('已取消选择，继续配对！');
      return;
    }

    const first = m.cards[m.pickedIdx];
    if (first.val + card.val === m.targetSum) {
      first.matched = true;
      card.matched = true;
      m.pickedIdx = null;
      m.matchedPairs += 1;
      ReminderKit.playSound('match', soundOn);

      if (m.matchedPairs === m.totalPairs) {
        clearInterval(m.timerId);
        const sec = Number(((Date.now() - m.startTime) / 1000).toFixed(1));
        markSecretLearned('friends10', { sec });
        ReminderKit.playSound('celebrate', soundOn);
        renderMatchGamePanel(`🏆 全部配对成功！用时 ${sec} 秒，第 1 招徽章已点亮！`);
      } else {
        renderMatchGamePanel(`🎉 ${first.val} + ${card.val} = ${m.targetSum}，配对成功！`);
      }
    } else {
      m.lock = true;
      const btns = $$('#bubble-grid .bubble-btn');
      btns[first.idx]?.classList.add('is-wrong');
      btns[card.idx]?.classList.add('is-wrong');
      const fb = $('#match-feedback');
      if (fb) fb.textContent = `再想想：${first.val} + ${card.val} = ${first.val + card.val}，还不是 ${m.targetSum} 哦～`;
      ReminderKit.playSound('wrong', soundOn);
      setTimeout(() => {
        m.pickedIdx = null;
        m.lock = false;
        renderMatchGamePanel('再试试，找加起来等于 ' + m.targetSum + ' 的两个数！');
      }, 450);
    }
  }

  /* ==================== 统一事件委派与初始化 ==================== */

  function bindHubEvents() {
    const panel = $('#panel-learn');
    if (!panel) return;

    $('#btn-speak-chant')?.addEventListener('click', () => {
      const sec = SECRETS.find((s) => s.id === hubState.activeId) || SECRETS[0];
      ReminderKit.speakZh(`${sec.title}口诀：${sec.chant}`);
    });

    $('#btn-learn-jump-stage')?.addEventListener('click', (e) => {
      const stage = e.currentTarget.dataset.stage || 'carry20';
      if (hubState.onJumpToStage) hubState.onJumpToStage(stage);
    });

    panel.addEventListener('click', (e) => {
      const soundOn = getAppState().soundEnabled !== false;

      // 1. 切换 8 大秘籍卡
      const cardTab = e.target.closest('.secret-card-tab');
      if (cardTab) {
        ReminderKit.playSound('tap', soundOn);
        selectSecret(cardTab.dataset.secretId);
        return;
      }

      // 2. 招式 01：互动凑十歌
      const verseBtn = e.target.closest('[data-verse-idx]');
      if (verseBtn) {
        hubState.chantIdx = Number(verseBtn.dataset.verseIdx) || 0;
        const v = FRIENDS_VERSES[hubState.chantIdx];
        ReminderKit.playSound('tap', soundOn);
        if (v) ReminderKit.speakZh(v.text);
        renderActiveDemo(SECRETS[0]);
        return;
      }

      // 3. 招式 02：点子搬家
      const movePreset = e.target.closest('[data-move-preset]');
      if (movePreset) {
        const [a, b] = movePreset.dataset.movePreset.split(',').map(Number);
        hubState.move = { a, b, movedCount: 0 };
        renderActiveDemo(SECRETS[1]);
        return;
      }
      const actBtn = e.target.closest('[data-action]');
      if (actBtn) {
        const act = actBtn.dataset.action;
        if (act === 'move-one') {
          const need = 10 - Math.max(hubState.move.a, hubState.move.b);
          if (hubState.move.movedCount < need) {
            hubState.move.movedCount += 1;
            ReminderKit.playSound(hubState.move.movedCount >= need ? 'match' : 'tap', soundOn);
            renderActiveDemo(SECRETS[1]);
          }
          return;
        }
        if (act === 'move-all') {
          const need = 10 - Math.max(hubState.move.a, hubState.move.b);
          if (hubState.move.movedCount >= need) {
            hubState.move.movedCount = 0;
            renderActiveDemo(SECRETS[1]);
            setTimeout(() => {
              hubState.move.movedCount = need;
              ReminderKit.playSound('match', soundOn);
              renderActiveDemo(SECRETS[1]);
            }, 220);
          } else {
            hubState.move.movedCount = need;
            ReminderKit.playSound('match', soundOn);
            renderActiveDemo(SECRETS[1]);
          }
          return;
        }
        if (act === 'move-reset') {
          hubState.move.movedCount = 0;
          renderActiveDemo(SECRETS[1]);
          return;
        }
        if (act === 'f98-toggle') {
          hubState.fast98.revealed = !hubState.fast98.revealed;
          if (!hubState.fast98.revealed) {
            renderActiveDemo(SECRETS[2]);
            setTimeout(() => {
              hubState.fast98.revealed = true;
              ReminderKit.playSound('match', soundOn);
              renderActiveDemo(SECRETS[2]);
            }, 180);
          } else {
            ReminderKit.playSound('match', soundOn);
            renderActiveDemo(SECRETS[2]);
          }
          return;
        }
        if (act === 'dbl-toggle') {
          hubState.doubles.transformed = !hubState.doubles.transformed;
          ReminderKit.playSound(hubState.doubles.transformed ? 'match' : 'tap', soundOn);
          renderActiveDemo(SECRETS[3]);
          return;
        }
        if (act === 'brw-animate') {
          if (hubState.borrow.animated) {
            hubState.borrow.animated = false;
            renderActiveDemo(SECRETS[4]);
            setTimeout(() => {
              hubState.borrow.animated = true;
              ReminderKit.playSound('match', soundOn);
              renderActiveDemo(SECRETS[4]);
            }, 220);
          } else {
            hubState.borrow.animated = true;
            ReminderKit.playSound('match', soundOn);
            renderActiveDemo(SECRETS[4]);
          }
          return;
        }
        if (act === 'brw-reset') {
          hubState.borrow.animated = false;
          renderActiveDemo(SECRETS[4]);
          return;
        }
        if (act === 'r10-next') {
          hubState.round10.step = (hubState.round10.step + 1) % 3;
          if (hubState.round10.step === 0) hubState.round10.step = 1;
          ReminderKit.playSound(hubState.round10.step === 2 ? 'match' : 'tap', soundOn);
          renderActiveDemo(SECRETS[6]);
          return;
        }
        if (act === 'cp-toggle') {
          hubState.chain.paired = !hubState.chain.paired;
          ReminderKit.playSound(hubState.chain.paired ? 'match' : 'tap', soundOn);
          renderActiveDemo(SECRETS[7]);
          return;
        }
      }

      // 4. 招式 03：9/8加几切换
      const f98Base = e.target.closest('[data-f98-base]');
      if (f98Base) {
        const base = Number(f98Base.dataset.f98Base);
        const other = Math.max(base === 9 ? 2 : 3, hubState.fast98.other);
        hubState.fast98 = { base, other, revealed: false };
        renderActiveDemo(SECRETS[2]);
        return;
      }
      const f98Other = e.target.closest('[data-f98-other]');
      if (f98Other) {
        hubState.fast98 = { ...hubState.fast98, other: Number(f98Other.dataset.f98Other), revealed: true };
        ReminderKit.playSound('tap', soundOn);
        renderActiveDemo(SECRETS[2]);
        return;
      }

      // 5. 招式 04：双胞胎与夹心数
      const dblMode = e.target.closest('[data-dbl-mode]');
      if (dblMode) {
        const mode = dblMode.dataset.dblMode;
        hubState.doubles = mode === 'near'
          ? { mode: 'near', a: 6, b: 7, transformed: false }
          : { mode: 'gap2', a: 6, b: 8, transformed: false };
        renderActiveDemo(SECRETS[3]);
        return;
      }
      const dblPair = e.target.closest('[data-dbl-pair]');
      if (dblPair) {
        const [a, b] = dblPair.dataset.dblPair.split(',').map(Number);
        hubState.doubles = { ...hubState.doubles, a, b, transformed: false };
        renderActiveDemo(SECRETS[3]);
        return;
      }

      // 6. 招式 05：退位减法
      const brwPreset = e.target.closest('[data-brw-preset]');
      if (brwPreset) {
        const [a, b] = brwPreset.dataset.brwPreset.split(',').map(Number);
        hubState.borrow = { ...hubState.borrow, a, b, animated: false };
        renderActiveDemo(SECRETS[4]);
        return;
      }
      const brwMethod = e.target.closest('[data-brw-method]');
      if (brwMethod) {
        hubState.borrow = { ...hubState.borrow, method: brwMethod.dataset.brwMethod, animated: false };
        renderActiveDemo(SECRETS[4]);
        return;
      }

      // 7. 招式 06：加减一家亲
      const famIdx = e.target.closest('[data-fam-idx]');
      if (famIdx) {
        hubState.family = { idx: Number(famIdx.dataset.famIdx) || 0, hiddenRole: '' };
        ReminderKit.playSound('tap', soundOn);
        renderActiveDemo(SECRETS[5]);
        return;
      }
      const famMask = e.target.closest('[data-fam-mask]');
      if (famMask) {
        const role = famMask.dataset.famMask;
        hubState.family.hiddenRole = hubState.family.hiddenRole === role ? '' : role;
        ReminderKit.playSound('tap', soundOn);
        renderActiveDemo(SECRETS[5]);
        return;
      }

      // 8. 招式 07：凑整魔法
      const r10Idx = e.target.closest('[data-r10-idx]');
      if (r10Idx) {
        hubState.round10 = { presetIdx: Number(r10Idx.dataset.r10Idx) || 0, step: 0 };
        renderActiveDemo(SECRETS[6]);
        return;
      }

      // 9. 招式 08：连算找好朋友
      const cpIdx = e.target.closest('[data-cp-idx]');
      if (cpIdx) {
        hubState.chain = { presetIdx: Number(cpIdx.dataset.cpIdx) || 0, paired: false };
        renderActiveDemo(SECRETS[7]);
        return;
      }

      // 10. 右栏：当场试招选项 & 操作
      const choiceBtn = e.target.closest('[data-trial-choice]');
      if (choiceBtn) {
        handleTrialChoice(choiceBtn.dataset.trialChoice, choiceBtn);
        return;
      }
      const trialAct = e.target.closest('[data-trial-action]');
      if (trialAct) {
        const a = trialAct.dataset.trialAction;
        const sec = SECRETS.find((s) => s.id === hubState.activeId);
        if (a === 'replay') {
          startTrialForSecret(hubState.activeId);
        } else if (a === 'jump-stage' && sec && hubState.onJumpToStage) {
          hubState.onJumpToStage(sec.targetStage);
        } else if (a === 'next-secret') {
          const idx = SECRETS.findIndex((s) => s.id === hubState.activeId);
          if (SECRETS[idx + 1]) selectSecret(SECRETS[idx + 1].id);
        }
        return;
      }

      // 11. 右栏：闪电配对游戏
      const matchModeBtn = e.target.closest('[data-match-mode]');
      if (matchModeBtn) {
        initMatchGame(matchModeBtn.dataset.matchMode);
        return;
      }
      const matchAct = e.target.closest('[data-match-action="restart"]');
      if (matchAct) {
        initMatchGame(hubState.matchMode);
        return;
      }
      const bubbleBtn = e.target.closest('[data-bubble-idx]');
      if (bubbleBtn) {
        handleBubbleClick(Number(bubbleBtn.dataset.bubbleIdx));
      }
    });

    // 招式 02 自选数字下拉监听
    panel.addEventListener('change', (e) => {
      if (e.target.id === 'move-custom-a') {
        const a = Number(e.target.value);
        let b = hubState.move.b;
        if (a + b <= 10) b = Math.min(9, 11 - a);
        hubState.move = { a, b, movedCount: 0 };
        renderActiveDemo(SECRETS[1]);
      } else if (e.target.id === 'move-custom-b') {
        hubState.move = { ...hubState.move, b: Number(e.target.value), movedCount: 0 };
        renderActiveDemo(SECRETS[1]);
      }
    });
  }

  /* ==================== 🖨️ 一键打印「一年级口算 8 大必杀招」A4 彩图秘籍卡 ==================== */

  const PRINT_EXAMPLES = {
    friends10: {
      demo: '1↔9 · 2↔8 · 3↔7 · 4↔6 · 5↔5',
      svg: `<svg viewBox="0 0 210 54" aria-hidden="true">
        <g font-family="sans-serif" font-weight="800" font-size="13" text-anchor="middle">
          <rect x="4" y="6" width="36" height="40" rx="8" fill="#fff7ed" stroke="#fb923c" stroke-width="1.5"/>
          <text x="22" y="23" fill="#c2410c">1+9</text><text x="22" y="40" fill="#ea580c">=10</text>
          <rect x="45" y="6" width="36" height="40" rx="8" fill="#eff6ff" stroke="#38bdf8" stroke-width="1.5"/>
          <text x="63" y="23" fill="#0369a1">2+8</text><text x="63" y="40" fill="#0284c7">=10</text>
          <rect x="86" y="6" width="36" height="40" rx="8" fill="#f0fdf4" stroke="#4ade80" stroke-width="1.5"/>
          <text x="104" y="23" fill="#15803d">3+7</text><text x="104" y="40" fill="#16a34a">=10</text>
          <rect x="127" y="6" width="36" height="40" rx="8" fill="#faf5ff" stroke="#c084fc" stroke-width="1.5"/>
          <text x="145" y="23" fill="#7e22ce">4+6</text><text x="145" y="40" fill="#9333ea">=10</text>
          <rect x="168" y="6" width="36" height="40" rx="8" fill="#fefce8" stroke="#facc15" stroke-width="1.5"/>
          <text x="186" y="23" fill="#a16207">5+5</text><text x="186" y="40" fill="#ca8a04">=10</text>
        </g>
      </svg>`,
    },
    move10: {
      demo: '例：8 + 5 → 把 5 分成 2 和 3 → 8+2=10 → 10+3=13',
      svg: `<svg viewBox="0 0 210 56" aria-hidden="true">
        <g font-family="sans-serif" font-weight="900" font-size="14" text-anchor="middle">
          <text x="24" y="20" fill="#1e293b">8</text>
          <text x="46" y="20" fill="#ea580c">+</text>
          <text x="72" y="20" fill="#0284c7">5</text>
          <text x="98" y="20" fill="#1e293b">=</text>
          <rect x="112" y="5" width="34" height="22" rx="6" fill="#fef08a" stroke="#f59e0b" stroke-width="1.5"/>
          <text x="129" y="21" fill="#b45309">13</text>
          <path d="M72 24 L56 40 M72 24 L88 40" stroke="#0284c7" stroke-width="1.8" stroke-linecap="round"/>
          <circle cx="56" cy="44" r="9" fill="#dbeafe" stroke="#38bdf8" stroke-width="1.4"/>
          <text x="56" y="48" font-size="11" fill="#0369a1">2</text>
          <circle cx="88" cy="44" r="9" fill="#ffedd5" stroke="#fb923c" stroke-width="1.4"/>
          <text x="88" y="48" font-size="11" fill="#c2410c">3</text>
          <path d="M24 25 Q38 48 47 44" fill="none" stroke="#16a34a" stroke-width="1.8" stroke-dasharray="3 2"/>
          <text x="174" y="44" font-size="11" fill="#15803d">8+2=10</text>
        </g>
      </svg>`,
    },
    fast98: {
      demo: '例：9 + 6 → 6 减 1 变 15；8 + 5 → 5 减 2 变 13',
      svg: `<svg viewBox="0 0 210 54" aria-hidden="true">
        <g font-family="sans-serif" font-weight="800" font-size="12" text-anchor="middle">
          <rect x="4" y="6" width="96" height="42" rx="9" fill="#fff7ed" stroke="#fb923c" stroke-width="1.5"/>
          <text x="52" y="23" fill="#9a3412">9 + 6 = 15</text>
          <text x="52" y="40" font-size="10.5" fill="#ea580c">小数 6−1=5 → 15</text>
          <rect x="108" y="6" width="98" height="42" rx="9" fill="#eff6ff" stroke="#38bdf8" stroke-width="1.5"/>
          <text x="157" y="23" fill="#075985">8 + 5 = 13</text>
          <text x="157" y="40" font-size="10.5" fill="#0284c7">小数 5−2=3 → 13</text>
        </g>
      </svg>`,
    },
    doubles: {
      demo: '例：6 + 7 = 6+6+1 = 13；6 + 8 = 7+7 = 14',
      svg: `<svg viewBox="0 0 210 54" aria-hidden="true">
        <g font-family="sans-serif" font-weight="800" font-size="12" text-anchor="middle">
          <rect x="4" y="6" width="96" height="42" rx="9" fill="#fdf2f8" stroke="#f472b6" stroke-width="1.5"/>
          <text x="52" y="23" fill="#9d174d">6 + 7 = 13</text>
          <text x="52" y="40" font-size="10.5" fill="#db2777">6+6=12 再加 1</text>
          <rect x="108" y="6" width="98" height="42" rx="9" fill="#faf5ff" stroke="#a855f7" stroke-width="1.5"/>
          <text x="157" y="23" fill="#6b21a8">6 + 8 = 14</text>
          <text x="157" y="40" font-size="10.5" fill="#7e22ce">移 1 变 7+7=14</text>
        </g>
      </svg>`,
    },
    borrow3: {
      demo: '例：13 − 8 → 拆 10 和 3 → 10−8=2 → 2+3=5',
      svg: `<svg viewBox="0 0 210 56" aria-hidden="true">
        <g font-family="sans-serif" font-weight="900" font-size="14" text-anchor="middle">
          <text x="26" y="20" fill="#dc2626">13</text>
          <text x="52" y="20" fill="#475569">−</text>
          <text x="72" y="20" fill="#1e293b">8</text>
          <text x="96" y="20" fill="#1e293b">=</text>
          <rect x="110" y="5" width="32" height="22" rx="6" fill="#dcfce7" stroke="#22c55e" stroke-width="1.5"/>
          <text x="126" y="21" fill="#15803d">5</text>
          <path d="M26 24 L14 40 M26 24 L42 40" stroke="#dc2626" stroke-width="1.8" stroke-linecap="round"/>
          <circle cx="14" cy="44" r="9.5" fill="#fee2e2" stroke="#f87171" stroke-width="1.4"/>
          <text x="14" y="48" font-size="10" fill="#b91c1c">10</text>
          <circle cx="42" cy="44" r="9" fill="#fef3c7" stroke="#fbbf24" stroke-width="1.4"/>
          <text x="42" y="48" font-size="11" fill="#b45309">3</text>
          <text x="150" y="44" font-size="10.5" fill="#0f766e">10−8=2, 2+3=5</text>
        </g>
      </svg>`,
    },
    family4: {
      demo: '例：7、8、15 → 7+8=15 · 8+7=15 · 15−7=8 · 15−8=7',
      svg: `<svg viewBox="0 0 210 56" aria-hidden="true">
        <g font-family="sans-serif" font-weight="800" text-anchor="middle">
          <polygon points="44,8 14,48 74,48" fill="#fef9c3" stroke="#eab308" stroke-width="1.8" stroke-linejoin="round"/>
          <text x="44" y="24" font-size="12" fill="#b45309">15</text>
          <text x="26" y="45" font-size="11" fill="#1e293b">7</text>
          <text x="62" y="45" font-size="11" fill="#1e293b">8</text>
          <text x="145" y="22" font-size="11.5" fill="#0369a1">7+8=15   8+7=15</text>
          <text x="145" y="43" font-size="11.5" fill="#c2410c">15−7=8   15−8=7</text>
        </g>
      </svg>`,
    },
    round10: {
      demo: '例：15 + 19 → 15+20=35 → 多加1减1 → 34',
      svg: `<svg viewBox="0 0 210 54" aria-hidden="true">
        <g font-family="sans-serif" font-weight="800" font-size="11.5" text-anchor="middle">
          <rect x="4" y="6" width="98" height="42" rx="9" fill="#eff6ff" stroke="#60a5fa" stroke-width="1.5"/>
          <text x="53" y="22" fill="#1d4ed8">15 + 19 = 34</text>
          <text x="53" y="40" font-size="10" fill="#2563eb">15+20−1 = 34</text>
          <rect x="108" y="6" width="98" height="42" rx="9" fill="#f0fdf4" stroke="#4ade80" stroke-width="1.5"/>
          <text x="157" y="22" fill="#15803d">34 − 19 = 15</text>
          <text x="157" y="40" font-size="10" fill="#16a34a">34−20+1 = 15</text>
        </g>
      </svg>`,
    },
    chainpair: {
      demo: '例：7 + 5 + 3 → 先算 7+3=10 → 10+5=15',
      svg: `<svg viewBox="0 0 210 54" aria-hidden="true">
        <g font-family="sans-serif" font-weight="800" font-size="12" text-anchor="middle">
          <rect x="4" y="6" width="98" height="42" rx="9" fill="#fefce8" stroke="#facc15" stroke-width="1.5"/>
          <text x="53" y="23" fill="#a16207">7 + 5 + 3</text>
          <text x="53" y="40" font-size="10.5" fill="#ca8a04">(7+3)+5 = 15</text>
          <rect x="108" y="6" width="98" height="42" rx="9" fill="#fdf2f8" stroke="#f472b6" stroke-width="1.5"/>
          <text x="157" y="23" fill="#9d174d">14 − 6 − 4</text>
          <text x="157" y="40" font-size="10.5" fill="#db2777">(14−4)−6 = 4</text>
        </g>
      </svg>`,
    },
  };

  function buildSecretsPrintHtml() {
    const today = MathEngine && typeof MathEngine.getTodayStr === 'function' ? MathEngine.getTodayStr() : '';
    const cardsHtml = SECRETS.map((sec) => {
      const ex = PRINT_EXAMPLES[sec.id] || { demo: sec.tagline, svg: '' };
      return `
        <article class="sp-card">
          <div class="sp-card-head">
            <span class="sp-num">${sec.icon} 第${sec.num}招</span>
            <strong>${sec.title}</strong>
            <span class="sp-tag">${sec.badge}</span>
          </div>
          <p class="sp-chant">🗣️ ${sec.chant}</p>
          <div class="sp-svg-wrap">${ex.svg}</div>
          <p class="sp-demo">${ex.demo}</p>
        </article>
      `;
    }).join('');

    return `
      <div class="a4-sheet secrets-a4-sheet">
        <header class="sp-header">
          <div>
            <h1>🚀 数学小飞船 · 一年级口算 8 大必杀招秘籍卡</h1>
            <p class="sp-sub">贴在书桌前每天读一读 · 告别掰手指，口算又快又稳！</p>
          </div>
          <div class="sp-meta">
            <span>小船长：__________</span>
            <span>日期：${today || '____-__-__'}</span>
          </div>
        </header>
        <div class="sp-grid">${cardsHtml}</div>
        <footer class="sp-footer">
          <span>🌟 每天 10 道口算 + 5 道综合思维，打开星际藏宝大地图收集全部 30 件星际宝物！</span>
        </footer>
      </div>
    `;
  }

  function printSecretsSheet() {
    let host = document.getElementById('secrets-print-sheet');
    if (!host) {
      host = document.createElement('section');
      host.id = 'secrets-print-sheet';
      host.className = 'secrets-print-host';
      document.body.appendChild(host);
    }
    host.innerHTML = buildSecretsPrintHtml();
    document.body.classList.remove('print-target-exam', 'print-target-ai');
    document.body.classList.add('print-target-secrets');
    const cleanup = () => {
      document.body.classList.remove('print-target-secrets');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1200);
    }, 60);
  }

  function init({ getState, saveState, onJumpToStage, onPrefsChanged }) {
    hubState.getState = getState;
    hubState.saveState = saveState;
    hubState.onJumpToStage = onJumpToStage;
    hubState.onPrefsChanged = onPrefsChanged || null;
    bindHubEvents();
    const printBtn = document.getElementById('btn-print-secrets');
    if (printBtn && !printBtn.dataset.boundPrint) {
      printBtn.dataset.boundPrint = '1';
      printBtn.addEventListener('click', () => {
        if (ReminderKit && hubState.getState) {
          ReminderKit.playSound('tap', hubState.getState().soundEnabled);
        }
        printSecretsSheet();
      });
    }
    selectSecret('friends10');
  }

  global.LearnHub = {
    SECRETS,
    init,
    selectSecret,
    printSecretsSheet,
    refresh: () => renderSecretDeck(),
  };
})(window);
