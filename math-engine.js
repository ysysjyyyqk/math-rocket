/* ==========================================================================
   math-engine.js — 小学低年级口算引擎（1~12关课标进阶、精准错因诊断、巧算拆解）
   ========================================================================== */

(function (global) {
  'use strict';

  const STORAGE_KEY = 'math_rocket_state_v1';

  /**
   * 36道核心20以内进位加法（两个加数均小于10，和在11~18之间）
   */
  const CORE_CARRY_FACTS = [];
  for (let a = 2; a <= 9; a++) {
    for (let b = 2; b <= 9; b++) {
      if (a + b > 10) {
        CORE_CARRY_FACTS.push({
          id: `${a}+${b}`,
          a,
          b,
          op: '+',
          ans: a + b,
        });
      }
    }
  }

  /**
   * 36道核心20以内退位减法（十几减一位数，差小于10）
   */
  const CORE_BORROW_FACTS = [];
  for (let ans = 2; ans <= 9; ans++) {
    for (let b = 2; b <= 9; b++) {
      const a = ans + b;
      if (a > 10 && a <= 18) {
        CORE_BORROW_FACTS.push({
          id: `${a}-${b}`,
          a,
          b,
          op: '-',
          ans,
        });
      }
    }
  }

  /**
   * 经典「加减一家亲（Fact Family）」核心三元组（记1组会4题）
   */
  const CORE_FACT_FAMILIES = [
    { a: 8, b: 5, sum: 13 },
    { a: 6, b: 7, sum: 13 },
    { a: 7, b: 8, sum: 15 },
    { a: 6, b: 8, sum: 14 },
    { a: 9, b: 6, sum: 15 },
    { a: 7, b: 5, sum: 12 },
    { a: 9, b: 4, sum: 13 },
    { a: 8, b: 4, sum: 12 },
    { a: 9, b: 7, sum: 16 },
    { a: 8, b: 9, sum: 17 },
    { a: 7, b: 4, sum: 11 },
    { a: 6, b: 5, sum: 11 },
  ];

  /**
   * 课标进阶关卡顺序（用于“挑战下一关”和提示延时分级）
   */
  const STAGE_ORDER = [
    'within10',
    'make10',
    'carry20',
    'borrow20',
    'mix20',
    'unknown20',
    'chain20',
    'compare20',
    'within100_1d',
    'within100_basic',
    'carry100',
    'borrow100',
  ];

  const STAGE_NUDGE_MS = {
    within10: 6000,
    make10: 6000,
    carry20: 8000,
    borrow20: 8500,
    mix20: 8500,
    unknown20: 9500,
    chain20: 11500,
    compare20: 10500,
    within100_1d: 11500,
    within100_basic: 11500,
    carry100: 15000,
    borrow100: 15000,
    daily: 9000,
    adaptive: 9000,
    weak: 9000,
  };

  /**
   * 8 大星际航行站点（累计纯金星解锁星球站点与飞船外观）
   */
  const PLANET_STATIONS = [
    { id: 'moon', name: '月球基地', icon: '🌙', needStars: 0, ship: '🚀', shipName: '经典小火箭', desc: '启航出发，点亮第一颗纯金星！' },
    { id: 'mercury', name: '水星前哨', icon: '☄️', needStars: 10, ship: '🛸', shipName: '探索飞碟', desc: '累计 10 颗金星，首站轻松降落！' },
    { id: 'venus', name: '金星云城', icon: '🌕', needStars: 30, ship: '🛰️', shipName: '轨道空间站', desc: '坚持 3 天就能抵达金色云海！' },
    { id: 'mars', name: '火星红谷', icon: '🔴', needStars: 60, ship: '🌠', shipName: '彗星快艇', desc: '稳稳练习 1 周，征服红色星球！' },
    { id: 'saturn', name: '土星光环', icon: '🪐', needStars: 100, ship: '⚡', shipName: '闪电巡洋舰', desc: '百星达人！穿越土星冰晶光环！' },
    { id: 'jupiter', name: '木星风暴', icon: '🌀', needStars: 160, ship: '🐉', shipName: '神龙星舰', desc: '口算高手！驾驭太阳系最大行星！' },
    { id: 'uranus', name: '天王冰星', icon: '❄️', needStars: 240, ship: '🦄', shipName: '独角兽星舰', desc: '又快又细心，冰蓝星域畅通无阻！' },
    { id: 'galaxy', name: '银河司令部', icon: '🌌', needStars: 360, ship: '👑', shipName: '银河总司令', desc: '传说级口算大王，称霸星辰大海！' },
  ];

  function getPlanetProgress(totalGoldStars = 0) {
    const stars = Math.max(0, Number(totalGoldStars) || 0);
    let current = PLANET_STATIONS[0];
    let next = null;
    const unlocked = [];
    for (const st of PLANET_STATIONS) {
      if (stars >= st.needStars) {
        current = st;
        unlocked.push(st);
      } else if (!next) {
        next = st;
      }
    }
    const starsToNext = next ? Math.max(0, next.needStars - stars) : 0;
    const segmentSpan = next ? Math.max(1, next.needStars - current.needStars) : 1;
    const segmentPct = next ? Math.min(100, Math.round(((stars - current.needStars) / segmentSpan) * 100)) : 100;
    return {
      stars,
      current,
      next,
      unlocked,
      unlockedShips: unlocked.map((s) => s.ship),
      starsToNext,
      segmentPct,
    };
  }

  /**
   * 默认本地状态（熟练度、错题本、打卡记录、提醒配置、错因计数、个人最佳纪录、星际进度、纸质卷档案）
   */
  function getDefaultState() {
    return {
      childName: '',
      stats: {},
      checkins: {},
      totalPrintedSheets: 0,
      reminder: {
        enabled: false,
        time: '19:00',
        days: [1, 2, 3, 4, 5, 6, 0],
        message: '宝贝，今天的5分钟口算小飞船起飞啦！',
        lastNotifiedDate: '',
      },
      soundEnabled: true,
      kidTheme: 'sky',
      showQuizTimer: false,
      lastStage: 'carry20',
      verticalMode: true,
      totalGoldStars: 0,
      activeShip: '🚀',
      bestRoundSec: {},
      lastWarmupDate: '', // 每日首次打开「点火热身题」日期 YYYY-MM-DD
      shieldUsedDates: [], // 使用「连胜保护盾」补签的日期列表 YYYY-MM-DD
      dismissPwaTip: false,
      localErrorLogs: [], // 本地最近 60 条错答记录，离线也能看错因分析
      localAttemptLogs: [], // 本地最近 150 条口算细粒度日志（离线也能看四象限与快慢分析）
      localCompLogs: [], // 本地最近 150 条综合题细粒度日志（含用时/读题/看答案）
      learnedSecrets: [], // 已点亮的口算提速秘籍招式 ID
      secretPractice: {}, // 8 大秘籍试招/配对记录
      paperSheets: [], // 最近 20 份打印卷号档案（支持纸质卷错题回录）
      dailyMissions: [], // 最近 60 次「今日任务」完成分析记录（支持家长查看与历史选择）
      activeDailyMissionId: '', // 当前进行中（第1站已完成、等待第2站）的今日任务ID
      compStats: {}, // 综合练习四大模块掌握度：{ num/space/logic/apply: { attempts, correct } }
      compKindStats: {}, // 综合练习 28 细分题型汇总
      treasureBox: {
        owned: {},
        lastOpenDate: '',
        lastTheme: '',
        companionId: '',
        slotMap: {},
        rocketSlotId: '',
        activeQuest: { slotId: '', theme: '', date: '', leg1Done: false, leg2Done: false, isBonusEgg: false },
      }, // 星际宝箱藏品、大地图安家点位与半路锁存进度
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return getDefaultState();
      const parsed = JSON.parse(raw);
      const def = getDefaultState();
      return {
        ...def,
        ...parsed,
        reminder: { ...def.reminder, ...(parsed.reminder || {}) },
        stats: parsed.stats || {},
        compStats: parsed.compStats && typeof parsed.compStats === 'object' ? parsed.compStats : {},
        compKindStats: parsed.compKindStats && typeof parsed.compKindStats === 'object' ? parsed.compKindStats : {},
        secretPractice: parsed.secretPractice && typeof parsed.secretPractice === 'object' ? parsed.secretPractice : {},
        treasureBox: parsed.treasureBox && typeof parsed.treasureBox === 'object'
          ? {
              owned: parsed.treasureBox.owned && typeof parsed.treasureBox.owned === 'object' ? parsed.treasureBox.owned : {},
              lastOpenDate: typeof parsed.treasureBox.lastOpenDate === 'string' ? parsed.treasureBox.lastOpenDate : '',
              lastTheme: typeof parsed.treasureBox.lastTheme === 'string' ? parsed.treasureBox.lastTheme : '',
              companionId: typeof parsed.treasureBox.companionId === 'string' ? parsed.treasureBox.companionId : '',
              slotMap: parsed.treasureBox.slotMap && typeof parsed.treasureBox.slotMap === 'object' ? parsed.treasureBox.slotMap : {},
              rocketSlotId: typeof parsed.treasureBox.rocketSlotId === 'string' ? parsed.treasureBox.rocketSlotId : '',
              activeQuest: parsed.treasureBox.activeQuest && typeof parsed.treasureBox.activeQuest === 'object'
                ? {
                    slotId: typeof parsed.treasureBox.activeQuest.slotId === 'string' ? parsed.treasureBox.activeQuest.slotId : '',
                    theme: typeof parsed.treasureBox.activeQuest.theme === 'string' ? parsed.treasureBox.activeQuest.theme : '',
                    date: typeof parsed.treasureBox.activeQuest.date === 'string' ? parsed.treasureBox.activeQuest.date : '',
                    leg1Done: Boolean(parsed.treasureBox.activeQuest.leg1Done),
                    leg2Done: Boolean(parsed.treasureBox.activeQuest.leg2Done),
                    isBonusEgg: Boolean(parsed.treasureBox.activeQuest.isBonusEgg),
                  }
                : { slotId: '', theme: '', date: '', leg1Done: false, leg2Done: false, isBonusEgg: false },
            }
          : {
              owned: {},
              lastOpenDate: '',
              lastTheme: '',
              companionId: '',
              slotMap: {},
              rocketSlotId: '',
              activeQuest: { slotId: '', theme: '', date: '', leg1Done: false, leg2Done: false, isBonusEgg: false },
            },
        checkins: parsed.checkins || {},
        bestRoundSec: parsed.bestRoundSec || {},
        lastWarmupDate: typeof parsed.lastWarmupDate === 'string' ? parsed.lastWarmupDate : '',
        shieldUsedDates: Array.isArray(parsed.shieldUsedDates) ? parsed.shieldUsedDates.slice(-30) : [],
        dismissPwaTip: Boolean(parsed.dismissPwaTip),
        localErrorLogs: Array.isArray(parsed.localErrorLogs) ? parsed.localErrorLogs.slice(-60) : [],
        localAttemptLogs: Array.isArray(parsed.localAttemptLogs) ? parsed.localAttemptLogs.slice(-150) : [],
        localCompLogs: Array.isArray(parsed.localCompLogs) ? parsed.localCompLogs.slice(-150) : [],
        learnedSecrets: Array.isArray(parsed.learnedSecrets) ? parsed.learnedSecrets : [],
        paperSheets: Array.isArray(parsed.paperSheets) ? parsed.paperSheets.slice(0, 20) : [],
        dailyMissions: Array.isArray(parsed.dailyMissions) ? parsed.dailyMissions.slice(0, 60) : [],
        activeDailyMissionId: typeof parsed.activeDailyMissionId === 'string' ? parsed.activeDailyMissionId : '',
        totalGoldStars: Math.max(0, Number(parsed.totalGoldStars) || 0),
        lastStage: typeof parsed.lastStage === 'string' && parsed.lastStage ? parsed.lastStage : 'carry20',
        activeShip: typeof parsed.activeShip === 'string' && parsed.activeShip ? parsed.activeShip : '🚀',
        verticalMode: parsed.verticalMode !== false,
      };
    } catch {
      return getDefaultState();
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  function getTodayStr(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /**
   * 比较符数值互转（数据库 ans 字段保持整数兼容）
   */
  function compareSymbolToInt(sym) {
    if (sym === '>') return 1;
    if (sym === '<') return -1;
    return 0;
  }

  function compareIntToSymbol(val) {
    if (val > 0) return '>';
    if (val < 0) return '<';
    return '=';
  }

  /**
   * 分析一道题的巧算策略（凑十法 / 破十法 / 平十法 / 双胞胎近倍法 / 逆向填空 / 连算分步 / 比大小 / 两位数巧算）
   */
  function analyzeProblem(problem) {
    const { a, b, op, ans, kind } = problem;

    // 0A. 20以内括号填空（求未知数）
    if (kind === 'unknown-add-right') {
      // a + ( ) = b, ans = b - a
      return {
        method: 'unknown20',
        methodName: '想加算减 / 补数法',
        shortTip: `想 ${a} 加几等于 ${b}，也可以用 ${b} − ${a} = ${ans}`,
        steps: [
          `先看等号右边是总数 ${b}，左边已有 ${a}`,
          `想一想：${a} 再添上几凑到 ${b}？（或算 ${b} − ${a}）`,
          `算出来括号里填 ${ans}！`,
        ],
      };
    }
    if (kind === 'unknown-add-left') {
      // ( ) + a = b, ans = b - a
      return {
        method: 'unknown20',
        methodName: '想加算减 / 补数法',
        shortTip: `想几加 ${a} 等于 ${b}，可以用 ${b} − ${a} = ${ans}`,
        steps: [
          `等号右边是总数 ${b}，其中一个加数是 ${a}`,
          `求另一个加数，就用总数减已知数：${b} − ${a}`,
          `算出来括号里填 ${ans}！`,
        ],
      };
    }
    if (kind === 'unknown-sub-right') {
      // a - ( ) = b, ans = a - b
      return {
        method: 'unknown20',
        methodName: '被减数减差',
        shortTip: `${a} 拿走几还剩 ${b}？用 ${a} − ${b} = ${ans}`,
        steps: [
          `原来有 ${a}，拿走一部分后还剩 ${b}`,
          `求拿走了多少，用 ${a} − ${b} 就能算出来`,
          `算出来括号里填 ${ans}！`,
        ],
      };
    }
    if (kind === 'unknown-sub-left') {
      // ( ) - a = b, ans = a + b
      return {
        method: 'unknown20',
        methodName: '倒推合起来',
        shortTip: `拿走 ${a} 还剩 ${b}，原来一共有 ${a} + ${b} = ${ans}`,
        steps: [
          `括号在减号前面，它代表原来的总数（最大的那个数！）`,
          `把拿走的 ${a} 和剩下的 ${b} 合起来：${a} + ${b}`,
          `算出来括号里填 ${ans}！`,
        ],
      };
    }

    // 0B. 20以内连加连减 / 加减混合
    if (kind === 'chain') {
      const s1 = problem.op1 === '-' ? '−' : '+';
      const s2 = problem.op2 === '-' ? '−' : '+';
      return {
        method: 'chain20',
        methodName: '从左往右分步算',
        step1Expr: `${problem.a} ${s1} ${problem.b}`,
        mid: problem.mid,
        shortTip: `先算 ${problem.a}${s1}${problem.b}=${problem.mid}，再算 ${problem.mid}${s2}${problem.c}=${ans}`,
        steps: [
          `第 1 步（看前两个数）：先算 ${problem.a} ${s1} ${problem.b} = ${problem.mid}`,
          `心里记住中间得数 ${problem.mid}！`,
          `第 2 步（看清第二个符号）：再算 ${problem.mid} ${s2} ${problem.c} = ${ans}`,
        ],
      };
    }

    // 0C. 20以内比大小（> < =）
    if (kind === 'compare') {
      const sym = problem.ansSymbol || compareIntToSymbol(ans);
      const shortcut = problem.shortcutTip || '';
      return {
        method: 'compare20',
        methodName: shortcut ? '观察规律巧比大小' : '先算两边再比大小',
        altTip: shortcut,
        shortTip: `左边 ${problem.leftExpr} = ${problem.leftVal}，右边 ${problem.rightExpr} = ${problem.rightVal}，填 ${sym}`,
        steps: shortcut
          ? [
              `巧观察：${shortcut}`,
              `也可以分别算：左边 = ${problem.leftVal}，右边 = ${problem.rightVal}`,
              `因为 ${problem.leftVal} ${sym} ${problem.rightVal}，所以填「${sym}」！`,
            ]
          : [
              `先算左边：${problem.leftExpr} = ${problem.leftVal}`,
              `再看右边：${problem.rightExpr}${problem.rightExpr.includes('+') || problem.rightExpr.includes('−') || problem.rightExpr.includes('-') ? ` = ${problem.rightVal}` : ''}`,
              `比较 ${problem.leftVal} 和 ${problem.rightVal}，应填「${sym}」！`,
            ],
      };
    }

    // 1. 凑十好朋友填空题，如 8 + ( ) = 10
    if (kind === 'make10-blank') {
      return {
        method: 'make10-friend',
        methodName: '好朋友凑十',
        shortTip: `${a}的好朋友是${ans}，${a}+${ans}=10`,
        steps: [
          `看数字 ${a}，想一想「凑十歌」`,
          `${a} 和 ${ans} 是好朋友，合起来正好是 10！`,
        ],
      };
    }

    // 2. 20以内进位加法（a<10, b<10, a+b>10）
    if (op === '+' && a < 10 && b < 10 && a + b > 10) {
      const splitSide = a >= b ? 'right' : 'left';
      const big = Math.max(a, b);
      const small = Math.min(a, b);
      const need = 10 - big;
      const rest = small - need;

      const isDouble = a === b;
      const isNearDouble = Math.abs(a - b) === 1;
      let altTip = '';
      if (isDouble) {
        altTip = `双胞胎数：两个 ${a} 相加直接记 ${ans}！`;
      } else if (isNearDouble) {
        altTip = `近倍法：想 ${small}+${small}=${small * 2}，再加 1 就是 ${ans}！`;
      }

      return {
        method: 'make10',
        methodName: '凑十法',
        splitSide,
        big,
        small,
        need,
        rest,
        isDouble,
        isNearDouble,
        altTip,
        factFamily: [a, b, ans],
        shortTip: `把${small}分成${need}和${rest}，${big}+${need}=10，10+${rest}=${ans}`,
        steps: [
          `看大数 ${big}：它离 10 还差几？（好朋友是 ${need}）`,
          `分小数 ${small}：把 ${small} 分成 ${need} 和 ${rest}`,
          `凑成十：${big} + ${need} = 10`,
          `算得数：10 + ${rest} = ${ans}`,
        ],
      };
    }

    // 3. 20以内退位减法（11<=a<=18, b<10, a-b<10）——同时提供破十法、平十法、想加算减
    if (op === '-' && a > 10 && b < 10 && a - b < 10) {
      const ones = a - 10;
      const tenMinusB = 10 - b;
      const flatRest = b - ones;
      return {
        method: 'break10',
        methodName: '破十法 / 平十法',
        ones,
        ten: 10,
        tenMinusB,
        flatPart1: ones,
        flatPart2: flatRest,
        factFamily: [ans, b, a],
        altTip: `平十法：把 ${b} 分成 ${ones} 和 ${flatRest}，${a}−${ones}=10，10−${flatRest}=${ans}；或想加算减：${b}+${ans}=${a}！`,
        flatTip: `把${b}分成${ones}和${flatRest}，${a}−${ones}=10，10−${flatRest}=${ans}`,
        flatSteps: [
          `平十：看被减数 ${a} 的个位是 ${ones}，先把 ${b} 分成 ${ones} 和 ${flatRest}`,
          `先减到整十：${a} − ${ones} = 10`,
          `再减剩下的：10 − ${flatRest} = ${ans}`,
        ],
        add2subSteps: [
          `想加算减：看到 ${a} − ${b}，反过来想「${b} 加几等于 ${a}？」`,
          `因为 ${b} + ${ans} = ${a}`,
          `所以 ${a} − ${b} = ${ans}！`,
        ],
        shortTip: `把${a}分成10和${ones}，10−${b}=${tenMinusB}，${tenMinusB}+${ones}=${ans}`,
        steps: [
          `破十：把 ${a} 分成 10 和 ${ones}`,
          `先用 10 减：10 − ${b} = ${tenMinusB}`,
          `再加上剩下的个位：${tenMinusB} + ${ones} = ${ans}`,
        ],
      };
    }

    // 4. 10以内加法
    if (op === '+' && a + b <= 10) {
      const big = Math.max(a, b);
      const small = Math.min(a, b);
      return {
        method: 'within10-add',
        methodName: '接着数 / 数的组成',
        shortTip: `记住 ${big}，再往后数 ${small} 个，或想 ${a} 和 ${b} 组成 ${ans}`,
        steps: [
          `记住大数 ${big}，往后接着数 ${small} 个数`,
          `${a} 和 ${b} 合起来组成 ${ans}`,
        ],
      };
    }

    // 5. 10以内减法
    if (op === '-' && a <= 10) {
      return {
        method: 'within10-sub',
        methodName: '数的分解 / 想加算减',
        shortTip: `想 ${a} 可以分成 ${b} 和几？或想 ${b} + (?) = ${a}`,
        steps: [
          `把 ${a} 分成两部分，拿走 ${b}，还剩 ${ans}`,
          `也可以想加算减：${b} 加 ${ans} 等于 ${a}`,
        ],
      };
    }

    // 6A. 两位数加一位数进位（如 28 + 5 = 33）
    if (op === '+' && a >= 10 && b < 10 && (a % 10) + b >= 10) {
      const a1 = a % 10;
      const a10 = Math.floor(a / 10);
      const need = 10 - a1;
      const rest = b - need;
      const nextTen = (a10 + 1) * 10;
      const onesSum = a1 + b;
      return {
        method: 'carry100_1d',
        methodName: '两位数加一位数进位',
        a1,
        b1: b,
        a10,
        b10: 0,
        onesSum,
        onesDigit: onesSum % 10,
        tensDigit: a10 + 1,
        altTip: `凑整十口算：把 ${b} 分成 ${need} 和 ${rest}，${a} + ${need} = ${nextTen}，${nextTen} + ${rest} = ${ans}！`,
        shortTip: `个位 ${a1}+${b}=${onesSum}，${a10 * 10}+${onesSum}=${ans}（或凑整 ${a}+${need}=${nextTen}，再+${rest}）`,
        steps: [
          `方法一（先算个位）：${a1} + ${b} = ${onesSum}，再加上 ${a10 * 10} 得 ${ans}`,
          `方法二（凑整十）：把 ${b} 分成 ${need} 和 ${rest}，${a} + ${need} = ${nextTen}，${nextTen} + ${rest} = ${ans}`,
        ],
      };
    }

    // 6B. 两位数减一位数退位（如 43 - 8 = 35）
    if (op === '-' && a >= 20 && b < 10 && (a % 10) < b) {
      const a1 = a % 10;
      const a10 = Math.floor(a / 10);
      const borrowTen = (a10 - 1) * 10;
      const teen = 10 + a1;
      const onesDiff = teen - b;
      return {
        method: 'borrow100_1d',
        methodName: '两位数减一位数退位',
        a1,
        b1: b,
        a10,
        b10: 0,
        borrowOnes: teen,
        onesDigit: onesDiff,
        tensDigit: a10 - 1,
        altTip: `平十法：把 ${b} 分成 ${a1} 和 ${b - a1}，先算 ${a} − ${a1} = ${a10 * 10}，再减 ${b - a1} 得 ${ans}！`,
        shortTip: `把 ${a} 分成 ${borrowTen} 和 ${teen}，先算 ${teen}−${b}=${onesDiff}，再算 ${borrowTen}+${onesDiff}=${ans}`,
        steps: [
          `看个位：${a1} 减 ${b} 不够减，从 ${a} 里拆出 1 个十变成 ${borrowTen} 和 ${teen}`,
          `先算 20 以内退位减：${teen} − ${b} = ${onesDiff}`,
          `再合起来：${borrowTen} + ${onesDiff} = ${ans}！`,
        ],
      };
    }

    // 7. 100以内两位数进位加法（如 15 + 19 = 34）
    if (op === '+' && (a >= 10 || b >= 10) && (a % 10) + (b % 10) >= 10) {
      const a1 = a % 10;
      const b1 = b % 10;
      const a10 = Math.floor(a / 10);
      const b10 = Math.floor(b / 10);
      const onesSum = a1 + b1;
      const onesDigit = onesSum % 10;
      const tensDigit = a10 + b10 + 1;
      let altTip = '';
      if (b1 === 9 || b1 === 8) {
        const up = b + (10 - b1);
        altTip = `凑整巧算：把 ${b} 看成 ${up}，先算 ${a} + ${up} = ${a + up}，再减去多加的 ${10 - b1}，得 ${ans}！`;
      } else if (a1 === 9 || a1 === 8) {
        const up = a + (10 - a1);
        altTip = `凑整巧算：把 ${a} 看成 ${up}，先算 ${up} + ${b} = ${up + b}，再减去多加的 ${10 - a1}，得 ${ans}！`;
      }
      return {
        method: 'carry100',
        methodName: '满十进一（竖式/口算）',
        a1,
        b1,
        a10,
        b10,
        onesSum,
        onesDigit,
        tensDigit,
        altTip,
        shortTip: `个位 ${a1}+${b1}=${onesSum} 写${onesDigit}进1，十位 ${a10}+${b10}+1=${tensDigit}，得 ${ans}`,
        steps: [
          `先算个位：${a1} + ${b1} = ${onesSum}（满 10，个位写 ${onesDigit}，向十位进 1）`,
          `再算十位：${a10} + ${b10} + 进位的 1 = ${tensDigit}`,
          `合起来就是 ${ans}！`,
        ],
      };
    }

    // 8. 100以内两位数退位减法（如 34 - 19 = 15）
    if (op === '-' && a >= 20 && (a % 10) < (b % 10)) {
      const a1 = a % 10;
      const b1 = b % 10;
      const a10 = Math.floor(a / 10);
      const b10 = Math.floor(b / 10);
      const borrowOnes = 10 + a1;
      const onesDigit = borrowOnes - b1;
      const tensDigit = a10 - 1 - b10;
      let altTip = '';
      if (b1 === 9 || b1 === 8) {
        const up = b + (10 - b1);
        altTip = `凑整巧算：先减 ${up}（${a} − ${up} = ${a - up}），再把多减的 ${10 - b1} 加回来，得 ${ans}！`;
      }
      return {
        method: 'borrow100',
        methodName: '退一当十（竖式/口算）',
        a1,
        b1,
        a10,
        b10,
        borrowOnes,
        onesDigit,
        tensDigit,
        altTip,
        shortTip: `个位 ${a1}不够减${b1}，借1当10：${borrowOnes}−${b1}=${onesDigit}，十位 ${a10}−1−${b10}=${tensDigit}，得 ${ans}`,
        steps: [
          `看个位：${a1} 减 ${b1} 不够减，向十位借 1 当 10，变成 ${borrowOnes}`,
          `算个位：${borrowOnes} − ${b1} = ${onesDigit}`,
          `算十位：${a10} 借走 1 剩 ${a10 - 1}，${a10 - 1} − ${b10} = ${tensDigit}，合起来是 ${ans}！`,
        ],
      };
    }

    // 9. 100以内不进位/不退位加减
    return {
      method: 'within100-basic',
      methodName: '个位算个位，十位算十位',
      shortTip: `个位 ${a % 10}${op}${b % 10}=${ans % 10}，十位 ${Math.floor(a / 10)}${op}${Math.floor(b / 10)}=${Math.floor(ans / 10)}，得 ${ans}`,
      steps: [
        `先算个位：${a % 10} ${op === '-' ? '−' : '+'} ${b % 10} = ${ans % 10}`,
        `再算十位：${Math.floor(a / 10)} ${op === '-' ? '−' : '+'} ${Math.floor(b / 10)} = ${Math.floor(ans / 10)}`,
        `结果是 ${ans}！`,
      ],
    };
  }

  /**
   * 精准错因一句话诊断（直击“不仔细”与经典计算误区）
   * 返回 { code, message }
   */
  function diagnoseWrongInput(problem, wrongVal) {
    const { a, b, op, ans, kind } = problem;
    const methodName = problem.analysis?.methodName || '巧算';

    // 1. 比大小题
    if (kind === 'compare') {
      const sym = String(wrongVal);
      if (problem.leftVal === problem.rightVal) {
        return {
          code: 'compare_eq',
          message: `👀 仔细算一算，左边和右边其实一样大哦（都是 ${problem.leftVal}）！`,
        };
      }
      if (sym === '=') {
        return {
          code: 'compare_neq',
          message: `🔍 两边不一样大哦！再分别算一算左边和右边分别是几～`,
        };
      }
      return {
        code: 'compare_flip',
        message: `🐊 鳄鱼大嘴要朝向大的那边哦！再核对一下左边和右边谁更大！`,
      };
    }

    const val = Number(wrongVal);

    // 2. 括号填空题（求未知数）
    if (kind === 'unknown-add-right' || kind === 'unknown-add-left') {
      if (val === a + b) {
        return {
          code: 'unknown_reverse',
          message: `👀 问号在等号左边哦！想「${a} 加几等于 ${b}」，不是算 ${a}+${b}！`,
        };
      }
    } else if (kind === 'unknown-sub-right') {
      if (val === a + b) {
        return {
          code: 'sign_confusion',
          message: `👀 看清减号哦！想「${a} 减几等于 ${b}」，用 ${a}−${b} 来算！`,
        };
      }
    } else if (kind === 'unknown-sub-left') {
      if (val === Math.abs(b - a)) {
        return {
          code: 'unknown_reverse',
          message: `👀 问号在减号最前面，它比 ${a} 和 ${b} 都大！要把它们合起来哦！`,
        };
      }
    }

    // 3. 连加连减 / 加减混合
    if (kind === 'chain') {
      const s1 = problem.op1 === '-' ? '−' : '+';
      const s2 = problem.op2 === '-' ? '−' : '+';
      if (val === problem.mid) {
        return {
          code: 'chain_half',
          message: `🧩 你只算了第一步（${a}${s1}${b}=${problem.mid}），别忘了继续算「${s2}${problem.c}」哦！`,
        };
      }
      const flip2 = problem.op2 === '-' ? problem.mid + problem.c : problem.mid - problem.c;
      if (val === flip2) {
        return {
          code: 'sign_confusion',
          message: `👀 第二步看错符号啦！后面是「${problem.op2 === '-' ? '减号 −' : '加号 +'}」不是反过来哦！`,
        };
      }
      const flipMid = problem.op1 === '-' ? a + b : a - b;
      const flip1 = problem.op2 === '-' ? flipMid - problem.c : flipMid + problem.c;
      if (val === flip1) {
        return {
          code: 'sign_confusion',
          message: `👀 第一步看错符号啦！前面是「${problem.op1 === '-' ? '减号 −' : '加号 +'}」哦！`,
        };
      }
    }

    // 4. 20 以内进位加法：漏写十位 1（优先于符号看混，避免 8+5 填 3 同时命中 8-5=3 与 13-10=3）
    if (kind === 'normal' && op === '+' && a < 10 && b < 10 && ans >= 10 && val === ans - 10) {
      return {
        code: 'forgot_ten',
        message: `🔟 已经满十啦！别忘了写十位上的「1」哦！`,
      };
    }

    // 5. 加减符号看混（经典粗心！）
    if (kind === 'normal') {
      if (op === '-' && val === a + b) {
        return {
          code: 'sign_confusion',
          message: `👀 看错符号啦！这道是减号「−」，不是加号哦！`,
        };
      }
      if (op === '+' && val === Math.abs(a - b) && a !== b) {
        return {
          code: 'sign_confusion',
          message: `👀 看错符号啦！这道是加号「+」，不是减号哦！`,
        };
      }
    }

    // 6. 两位数退位减法：倒减（如 34 - 19 = 25）与退位忘减 1
    if (op === '-' && a >= 20 && (a % 10) < (b % 10)) {
      const a1 = a % 10;
      const b1 = b % 10;
      const a10 = Math.floor(a / 10);
      const b10 = Math.floor(b / 10);
      const invertedVal = (a10 - b10) * 10 + (b1 - a1);
      if (val === invertedVal) {
        return {
          code: 'borrow_inverted',
          message: `🔄 个位 ${a1} 不够减 ${b1}，要向十位借 1 当 10，不能反着用 ${b1}−${a1} 哦！`,
        };
      }
      if (val === ans + 10) {
        return {
          code: 'borrow_forgot_ten',
          message: `⚡ 个位借走了十位的 1，算十位时记得先减 1 哦！`,
        };
      }
    }

    // 7. 两位数进位加法：进位忘加 1
    if (op === '+' && (a >= 10 || b >= 10) && (a % 10) + (b % 10) >= 10) {
      if (val === ans - 10) {
        return {
          code: 'carry_forgot_ten',
          message: `⚡ 个位满十要向十位进 1，十位别忘加上这个 1 哦！`,
        };
      }
      if (val === ans + 10) {
        return {
          code: 'ten_slip',
          message: `🔎 个位算对啦，十位多加了 1 个十，再核对一下！`,
        };
      }
    }

    // 8. 结果差 1（暗数/拆数偏移）
    if (Math.abs(val - ans) === 1) {
      return {
        code: 'off_by_one',
        message: `🤏 只差 1 个数啦！静下心再仔细核对一遍～`,
      };
    }

    // 9. 十位差 10（其他两位数十位粗心）
    if (ans >= 10 && Math.abs(val - ans) === 10) {
      return {
        code: 'ten_slip',
        message: `🔎 个位算对啦，十位差了 1 个十，再看一眼十位！`,
      };
    }

    // 10. 按本题实际方法兜底（不再一律说“凑十提示”）
    return {
      code: 'other',
      message: `差一点点哦，看看下面的「${methodName}」小提示再算一次！`,
    };
  }

  /**
   * 获取合理的最大输入位数（防手滑多敲出 133 等荒谬值，但保留捕捉看错符号的空间）
   */
  function getMaxInputDigits(problem) {
    if (!problem || problem.kind === 'compare') return 1;
    if (problem.kind === 'make10-blank') return 2;
    const maxPossible = problem.kind === 'chain'
      ? (problem.a + problem.b + problem.c)
      : (problem.a + problem.b);
    return maxPossible >= 100 || problem.ans >= 100 ? 3 : 2;
  }

  /**
   * 评估某道题当前的掌握状态
   */
  function getFactStatus(stat) {
    if (!stat) return 'new';
    if (stat.manualMark === 'weak') return 'weak';
    if (stat.manualMark === 'mastered') return 'mastered';
    if (!stat.attempts) return 'new';
    const avgMs = stat.totalMs / Math.max(1, stat.attempts);
    const acc = stat.correct / stat.attempts;
    if (stat.wrong > 0 && acc < 0.8) return 'weak';
    if (avgMs > 3800) return 'slow';
    if (stat.correct >= 1 && avgMs <= 3800 && acc >= 0.8) return 'mastered';
    return 'slow';
  }

  /**
   * 获取薄弱题/慢题列表
   */
  function getWeakAndSlowFacts(state) {
    const result = [];
    const allKnown = [...CORE_CARRY_FACTS, ...CORE_BORROW_FACTS];
    const mapById = new Map(allKnown.map((f) => [f.id, f]));

    for (const [factId, stat] of Object.entries(state.stats || {})) {
      const status = getFactStatus(stat);
      if (status === 'weak' || status === 'slow') {
        let base = mapById.get(factId);
        if (!base) {
          const m = factId.match(/^(\d+)([+-])(\d+)$/);
          if (m) {
            const a = Number(m[1]);
            const op = m[2];
            const b = Number(m[3]);
            base = { id: factId, a, b, op, ans: op === '+' ? a + b : a - b };
          }
        }
        if (base) {
          result.push({
            ...base,
            status,
            avgSec: stat.attempts ? (stat.totalMs / stat.attempts / 1000).toFixed(1) : null,
            wrong: stat.wrong || 0,
            lastSeen: stat.lastSeen || 0,
          });
        }
      }
    }

    result.sort((x, y) => {
      if (x.status !== y.status) return x.status === 'weak' ? -1 : 1;
      return (y.wrong - x.wrong) || ((Number(y.avgSec) || 0) - (Number(x.avgSec) || 0));
    });
    return result;
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /**
   * 构建不同阶段的题库池（全量均匀采样，无取模偏斜）
   */
  function buildProblemPool(stage, options = {}, state = null) {
    const {
      carryFocus = 'all',
      within10Op = 'mix',
      excludeTrivial = true,
    } = options;

    const pool = [];

    if (stage === 'make10') {
      for (let a = 1; a <= 9; a++) {
        const ans = 10 - a;
        pool.push({
          id: `m10:${a}+?`,
          a,
          b: ans,
          op: '+',
          ans,
          kind: 'make10-blank',
          displayLeft: `${a} + (  ) = 10`,
          promptText: `${a} + ( ? ) = 10`,
        });
        pool.push({
          id: `10-${a}`,
          a: 10,
          b: a,
          op: '-',
          ans,
          kind: 'normal',
          displayLeft: `10 - ${a} =`,
          promptText: `10 - ${a} = ?`,
        });
      }
      return pool;
    }

    if (stage === 'within10') {
      const minVal = excludeTrivial ? 2 : 1;
      if (within10Op === 'add' || within10Op === 'mix') {
        for (let a = minVal; a <= 9; a++) {
          for (let b = minVal; b <= 9; b++) {
            if (a + b <= 10) {
              pool.push({
                id: `${a}+${b}`,
                a,
                b,
                op: '+',
                ans: a + b,
                kind: 'normal',
                displayLeft: `${a} + ${b} =`,
                promptText: `${a} + ${b} = ?`,
              });
            }
          }
        }
      }
      if (within10Op === 'sub' || within10Op === 'mix') {
        for (let a = 3; a <= 10; a++) {
          for (let b = minVal; b < a; b++) {
            if (excludeTrivial && a - b < 1) continue;
            pool.push({
              id: `${a}-${b}`,
              a,
              b,
              op: '-',
              ans: a - b,
              kind: 'normal',
              displayLeft: `${a} - ${b} =`,
              promptText: `${a} - ${b} = ?`,
            });
          }
        }
      }
      return pool;
    }

    if (stage === 'carry20') {
      for (const f of CORE_CARRY_FACTS) {
        let keep = true;
        if (carryFocus === '9') keep = f.a === 9 || f.b === 9;
        else if (carryFocus === '8') keep = f.a === 8 || f.b === 8;
        else if (carryFocus === '76') keep = (f.a === 7 || f.b === 7 || f.a === 6 || f.b === 6) && f.a <= 8 && f.b <= 8;
        else if (carryFocus === 'doubles') keep = Math.abs(f.a - f.b) <= 1;

        if (keep) {
          pool.push({
            ...f,
            kind: 'normal',
            displayLeft: `${f.a} + ${f.b} =`,
            promptText: `${f.a} + ${f.b} = ?`,
          });
        }
      }
      return pool;
    }

    if (stage === 'borrow20') {
      for (const f of CORE_BORROW_FACTS) {
        pool.push({
          ...f,
          kind: 'normal',
          displayLeft: `${f.a} - ${f.b} =`,
          promptText: `${f.a} - ${f.b} = ?`,
        });
      }
      return pool;
    }

    if (stage === 'mix20') {
      for (const f of CORE_CARRY_FACTS) {
        pool.push({ ...f, kind: 'normal', displayLeft: `${f.a} + ${f.b} =`, promptText: `${f.a} + ${f.b} = ?` });
      }
      for (const f of CORE_BORROW_FACTS) {
        pool.push({ ...f, kind: 'normal', displayLeft: `${f.a} - ${f.b} =`, promptText: `${f.a} - ${f.b} = ?` });
      }
      return pool;
    }

    if (stage === 'unknown20') {
      // 第6关：20以内括号填空（求未知数），涵盖 4 种典型逆向位置
      for (const f of CORE_CARRY_FACTS) {
        // a + ( ) = sum
        pool.push({
          id: `unk:${f.a}+?=${f.ans}`,
          a: f.a,
          b: f.ans,
          op: '+',
          ans: f.b,
          kind: 'unknown-add-right',
          displayLeft: `${f.a} + (  ) = ${f.ans}`,
          promptText: `${f.a} + ( ? ) = ${f.ans}`,
        });
        // ( ) + b = sum
        pool.push({
          id: `unk:?+${f.b}=${f.ans}`,
          a: f.b,
          b: f.ans,
          op: '+',
          ans: f.a,
          kind: 'unknown-add-left',
          displayLeft: `(  ) + ${f.b} = ${f.ans}`,
          promptText: `( ? ) + ${f.b} = ${f.ans}`,
        });
      }
      for (const f of CORE_BORROW_FACTS) {
        // a - ( ) = ans
        pool.push({
          id: `unk:${f.a}-?=${f.ans}`,
          a: f.a,
          b: f.ans,
          op: '-',
          ans: f.b,
          kind: 'unknown-sub-right',
          displayLeft: `${f.a} − (  ) = ${f.ans}`,
          promptText: `${f.a} − ( ? ) = ${f.ans}`,
        });
        // ( ) - b = ans (原数在 11~18)
        pool.push({
          id: `unk:?-${f.b}=${f.ans}`,
          a: f.b,
          b: f.ans,
          op: '-',
          ans: f.a,
          kind: 'unknown-sub-left',
          displayLeft: `(  ) − ${f.b} = ${f.ans}`,
          promptText: `( ? ) − ${f.b} = ${f.ans}`,
        });
      }
      return pool;
    }

    if (stage === 'chain20') {
      // 第7关：20以内连加连减与加减混合（训练工作记忆与看清两步符号）
      const seen = new Set();
      const pushChain = (a, op1, b, op2, c) => {
        const mid = op1 === '+' ? a + b : a - b;
        const ans = op2 === '+' ? mid + c : mid - c;
        if (mid < 2 || mid > 18 || ans < 2 || ans > 19) return;
        const id = `${a}${op1}${b}${op2}${c}`;
        if (seen.has(id)) return;
        seen.add(id);
        const s1 = op1 === '-' ? '−' : '+';
        const s2 = op2 === '-' ? '−' : '+';
        pool.push({
          id,
          a,
          b,
          c,
          op: `${op1}${op2}`,
          op1,
          op2,
          mid,
          ans,
          kind: 'chain',
          displayLeft: `${a} ${s1} ${b} ${s2} ${c} =`,
          promptText: `${a} ${s1} ${b} ${s2} ${c} = ?`,
        });
      };

      // 进位加再减（如 8 + 5 - 4 = 9）
      for (const f of CORE_CARRY_FACTS) {
        for (let c = 2; c <= 8; c++) {
          if (f.ans - c >= 2 && f.ans - c <= 14) {
            pushChain(f.a, '+', f.b, '-', c);
          }
        }
      }
      // 退位减再加（如 14 - 6 + 5 = 13）
      for (const f of CORE_BORROW_FACTS) {
        for (let c = 3; c <= 9; c++) {
          if (f.ans + c > 10 && f.ans + c <= 18) {
            pushChain(f.a, '-', f.b, '+', c);
          }
        }
      }
      // 连加（含凑十巧算，如 6 + 4 + 7 = 17, 5 + 7 + 4 = 16）
      for (let a = 3; a <= 9; a++) {
        for (let b = 2; b <= 8; b++) {
          if (a + b >= 8 && a + b <= 14) {
            for (let c = 2; c <= 7; c++) {
              if (a + b + c > 11 && a + b + c <= 19) {
                pushChain(a, '+', b, '+', c);
              }
            }
          }
        }
      }
      // 连减（如 16 - 7 - 4 = 5）
      for (let a = 12; a <= 19; a++) {
        for (let b = 3; b <= 9; b++) {
          const mid = a - b;
          if (mid >= 5 && mid <= 11) {
            for (let c = 2; c <= mid - 2; c++) {
              pushChain(a, '-', b, '-', c);
            }
          }
        }
      }
      return pool;
    }

    if (stage === 'compare20') {
      // 第8关：20以内算式比大小（>、<、=），平衡三类结果并混入规律观察题
      const seen = new Set();
      const addCmp = (leftExpr, rightExpr, leftVal, rightVal, shortcutTip = '') => {
        const sym = leftVal > rightVal ? '>' : (leftVal < rightVal ? '<' : '=');
        const key = `cmp:${leftExpr.replace(/\s+/g, '')}|${rightExpr.replace(/\s+/g, '')}`;
        if (seen.has(key)) return;
        seen.add(key);
        pool.push({
          id: key,
          a: leftVal,
          b: rightVal,
          op: 'cmp',
          ans: compareSymbolToInt(sym),
          ansSymbol: sym,
          leftExpr,
          rightExpr,
          leftVal,
          rightVal,
          shortcutTip,
          kind: 'compare',
          displayLeft: `${leftExpr}  ○  ${rightExpr}`,
          promptText: `${leftExpr} ? ${rightExpr}`,
        });
      };

      // A. 算式 vs 数字（进位加 & 退位减）
      for (const f of shuffle(CORE_CARRY_FACTS).slice(0, 18)) {
        for (const delta of [-2, -1, 0, 1, 2]) {
          const target = f.ans + delta;
          if (target >= 10 && target <= 19) {
            addCmp(`${f.a} + ${f.b}`, String(target), f.ans, target);
          }
        }
      }
      for (const f of shuffle(CORE_BORROW_FACTS).slice(0, 16)) {
        for (const delta of [-1, 0, 1, 2]) {
          const target = f.ans + delta;
          if (target >= 2 && target <= 11) {
            addCmp(`${f.a} − ${f.b}`, String(target), f.ans, target);
          }
        }
      }

      // B. 算式 vs 算式（数感观察：同加数、交换律、同被减数、混合比大小）
      for (const f of shuffle(CORE_CARRY_FACTS).slice(0, 16)) {
        // 交换律相等
        if (f.a !== f.b) {
          addCmp(`${f.a} + ${f.b}`, `${f.b} + ${f.a}`, f.ans, f.ans, `两边加数只是交换了位置，和一定相等！`);
        }
        // 同加数比较（6+7 vs 6+8）
        if (f.b + 1 <= 9) {
          addCmp(`${f.a} + ${f.b}`, `${f.a} + ${f.b + 1}`, f.ans, f.ans + 1, `两边都有 ${f.a}，直接比 ${f.b} 和 ${f.b + 1} 就能看出来！`);
        }
        if (f.b - 1 >= 2) {
          addCmp(`${f.a} + ${f.b}`, `${f.a} + ${f.b - 1}`, f.ans, f.ans - 1, `两边都有 ${f.a}，直接比 ${f.b} 和 ${f.b - 1} 就能看出来！`);
        }
        // 同和不同式（如 8+5 vs 6+7）
        const sameSum = CORE_CARRY_FACTS.find((o) => o.ans === f.ans && o.a !== f.a && o.a !== f.b);
        if (sameSum) {
          addCmp(`${f.a} + ${f.b}`, `${sameSum.a} + ${sameSum.b}`, f.ans, sameSum.ans);
        }
      }
      for (const f of shuffle(CORE_BORROW_FACTS).slice(0, 14)) {
        // 同被减数比较（减得越多，剩得越少！）
        if (f.b + 1 <= 9 && f.a - (f.b + 1) >= 2) {
          addCmp(`${f.a} − ${f.b}`, `${f.a} − ${f.b + 1}`, f.ans, f.ans - 1, `都是 ${f.a} 去减，减得越少剩得越多哦！`);
        }
        if (f.b - 1 >= 2 && f.a - (f.b - 1) <= 9) {
          addCmp(`${f.a} − ${f.b}`, `${f.a} − ${f.b - 1}`, f.ans, f.ans + 1, `都是 ${f.a} 去减，减得越多剩得越少哦！`);
        }
      }

      // 平衡三类符号比例（> / < / = 大约各 1/3）
      const gt = shuffle(pool.filter((p) => p.ansSymbol === '>')).slice(0, 22);
      const lt = shuffle(pool.filter((p) => p.ansSymbol === '<')).slice(0, 22);
      const eq = shuffle(pool.filter((p) => p.ansSymbol === '=')).slice(0, 18);
      return shuffle([...gt, ...lt, ...eq]);
    }

    if (stage === 'within100_1d') {
      // 第9关：两位数 ± 一位数进位/退位（20→100 最关键的课标桥接关！）
      // 支持 within1001dFocus: 'under30'（专攻 15+8、16+9、23-8 等 30 以内入门过渡） | 'all'（12~89 全范围）
      const onlyUnder30 = options.within1001dFocus === 'under30';
      const maxAddA = onlyUnder30 ? 28 : 89;
      const maxAddSum = onlyUnder30 ? 30 : 98;
      const maxSubA = onlyUnder30 ? 30 : 89;

      for (let a = 12; a <= maxAddA; a++) {
        const a1 = a % 10;
        if (a1 >= 2) {
          for (let b = 10 - a1; b <= 9; b++) {
            if (a + b <= maxAddSum) {
              pool.push({
                id: `${a}+${b}`,
                a,
                b,
                op: '+',
                ans: a + b,
                kind: 'normal',
                isUnder30: a + b <= 30,
                displayLeft: `${a} + ${b} =`,
                promptText: `${a} + ${b} = ?`,
              });
            }
          }
        }
      }
      for (let a = 21; a <= maxSubA; a++) {
        const a1 = a % 10;
        if (a1 <= 7) {
          for (let b = a1 + 1; b <= 9; b++) {
            if (b >= 2) {
              pool.push({
                id: `${a}-${b}`,
                a,
                b,
                op: '-',
                ans: a - b,
                kind: 'normal',
                isUnder30: a <= 30,
                displayLeft: `${a} - ${b} =`,
                promptText: `${a} - ${b} = ?`,
              });
            }
          }
        }
      }
      return pool;
    }

    if (stage === 'within100_basic') {
      // 第10关：100以内不进位不退位加减（全量无偏采样）
      for (let a = 11; a <= 88; a++) {
        const a1 = a % 10;
        const a10 = Math.floor(a / 10);
        for (let b = 2; b <= 65; b++) {
          if (a + b >= 100) continue;
          const b1 = b % 10;
          if (a1 + b1 < 10 && b1 > 0 && (b < 10 || Math.floor(b / 10) >= 1)) {
            pool.push({ id: `${a}+${b}`, a, b, op: '+', ans: a + b, kind: 'normal', displayLeft: `${a} + ${b} =`, promptText: `${a} + ${b} = ?` });
          }
        }
        for (let b = 2; b < a; b++) {
          const b1 = b % 10;
          if (b1 > 0 && a1 >= b1 && a10 >= Math.floor(b / 10)) {
            pool.push({ id: `${a}-${b}`, a, b, op: '-', ans: a - b, kind: 'normal', displayLeft: `${a} - ${b} =`, promptText: `${a} - ${b} = ?` });
          }
        }
      }
      return pool;
    }

    if (stage === 'carry100') {
      // 第11关：100以内两位数进位加法（全量无偏采样）
      for (let a = 12; a <= 79; a++) {
        const a1 = a % 10;
        if (a1 < 2) continue;
        for (let b = 12; b <= 69; b++) {
          const b1 = b % 10;
          if (b1 < 2) continue;
          if (a + b <= 99 && a1 + b1 >= 10) {
            pool.push({ id: `${a}+${b}`, a, b, op: '+', ans: a + b, kind: 'normal', displayLeft: `${a} + ${b} =`, promptText: `${a} + ${b} = ?` });
          }
        }
      }
      return pool;
    }

    if (stage === 'borrow100') {
      // 第12关：100以内两位数退位减法（全量无偏采样）
      for (let a = 21; a <= 95; a++) {
        const a1 = a % 10;
        if (a1 >= 8) continue;
        for (let b = 12; b < a - 5; b++) {
          const b1 = b % 10;
          if (b1 > a1 && b1 >= 2) {
            pool.push({ id: `${a}-${b}`, a, b, op: '-', ans: a - b, kind: 'normal', displayLeft: `${a} - ${b} =`, promptText: `${a} - ${b} = ?` });
          }
        }
      }
      return pool;
    }

    if (stage === 'weak') {
      const weakFacts = state ? getWeakAndSlowFacts(state) : [];
      for (const wf of weakFacts) {
        pool.push({
          id: wf.id,
          a: wf.a,
          b: wf.b,
          op: wf.op,
          ans: wf.ans,
          kind: 'normal',
          isWeakPriority: true,
          displayLeft: `${wf.a} ${wf.op} ${wf.b} =`,
          promptText: `${wf.a} ${wf.op} ${wf.b} = ?`,
        });
      }
      const classicHard = [
        [8, '+', 5], [6, '+', 7], [7, '+', 8], [8, '+', 7], [6, '+', 8], [7, '+', 5],
        [5, '+', 8], [7, '+', 6], [8, '+', 6], [5, '+', 7], [9, '+', 6], [6, '+', 9],
        [7, '+', 4], [8, '+', 4], [9, '+', 4], [9, '+', 7], [13, '-', 8], [13, '-', 6],
        [15, '-', 7], [14, '-', 6], [15, '-', 8], [12, '-', 7], [13, '-', 5], [14, '-', 8],
      ];
      const existing = new Set(pool.map((p) => p.id));
      for (const [a, op, b] of classicHard) {
        const id = `${a}${op}${b}`;
        if (!existing.has(id)) {
          pool.push({
            id,
            a,
            b,
            op,
            ans: op === '+' ? a + b : a - b,
            kind: 'normal',
            displayLeft: `${a} ${op} ${b} =`,
            promptText: `${a} ${op} ${b} = ?`,
          });
        }
      }
      return pool;
    }

    return pool;
  }

  /**
   * 生成指定数量的题目（支持优先混入薄弱题 + 防相邻重复）
   */
  function generateProblems(stage, count, options = {}, state = null) {
    const pool = buildProblemPool(stage, options, state);
    if (pool.length === 0) return [];

    const boostWeak = Boolean(options.boostWeak && state);
    let selected = [];

    if (stage === 'weak') {
      const priority = pool.filter((p) => p.isWeakPriority);
      const fallback = shuffle(pool.filter((p) => !p.isWeakPriority));
      const base = [...shuffle(priority), ...fallback];
      while (selected.length < count) {
        const batch = selected.length === 0 ? base : shuffle(base);
        for (const item of batch) {
          if (selected.length >= count) break;
          selected.push({ ...item });
        }
      }
    } else if (stage === 'within100_1d' && options.within1001dFocus !== 'under30') {
      // 第9关全范围出题时采用「阶梯起步」：前 40% 先出 30 以内入门过渡题（如 15+8、16+9、23-8）建立信心，再升到 31~89！
      const starterCount = Math.max(2, Math.round(count * 0.4));
      const starterPool = shuffle(pool.filter((p) => p.isUnder30));
      const restPool = shuffle(pool.filter((p) => !p.isUnder30));
      const usedFirstPass = new Set();

      const pickBalanced = (src, needN) => {
        const addList = src.filter((p) => p.op === '+');
        const subList = src.filter((p) => p.op === '-');
        let ai = 0, si = 0;
        let picked = 0;
        while (picked < needN && (ai < addList.length || si < subList.length)) {
          const item = (picked % 2 === 0 && ai < addList.length)
            ? addList[ai++]
            : (si < subList.length ? subList[si++] : addList[ai++]);
          if (item && !usedFirstPass.has(item.id)) {
            usedFirstPass.add(item.id);
            selected.push({ ...item });
            picked += 1;
          }
        }
      };

      pickBalanced(starterPool, Math.min(starterCount, count));
      if (selected.length < count) {
        pickBalanced(restPool, count - selected.length);
      }
      while (selected.length < count) {
        const extra = shuffle(pool);
        for (const item of extra) {
          if (selected.length >= count) break;
          if (selected.length > 0 && selected[selected.length - 1].id === item.id && pool.length > 1) continue;
          selected.push({ ...item });
        }
      }
    } else {
      let weightedPool = shuffle(pool);
      if (boostWeak && state && state.stats) {
        const poolWeak = pool.filter((p) => {
          const st = getFactStatus(state.stats[p.id]);
          return st === 'weak' || st === 'slow';
        });
        if (poolWeak.length > 0) {
          weightedPool = [...shuffle(poolWeak), ...weightedPool];
        }
      }

      const usedFirstPass = new Set();
      for (const item of weightedPool) {
        if (selected.length >= count) break;
        if (!usedFirstPass.has(item.id)) {
          usedFirstPass.add(item.id);
          selected.push({ ...item });
        }
      }
      while (selected.length < count) {
        const extra = shuffle(pool);
        for (const item of extra) {
          if (selected.length >= count) break;
          if (selected.length > 0 && selected[selected.length - 1].id === item.id && pool.length > 1) {
            continue;
          }
          selected.push({ ...item });
        }
      }
    }

    return selected.map((p, idx) => ({
      ...p,
      index: idx + 1,
      analysis: analyzeProblem(p),
    }));
  }

  /**
   * 为任意题目匹配最对口的「8 大秘籍」招式 ID（用于错题随身锦囊一键直达）
   */
  function recommendSecretForProblem(problem) {
    if (!problem) return null;
    const { a, b, op, kind, analysis } = problem;
    const method = analysis ? analysis.method : '';

    if (kind === 'make10-blank' || (op === '-' && a === 10) || (op === '+' && problem.ans === 10)) {
      return { id: 'friends10', title: '凑十好朋友' };
    }
    if (kind && kind.startsWith('unknown-')) {
      return { id: 'family4', title: '加减一家亲' };
    }
    if (kind === 'chain') {
      return { id: 'chainpair', title: '连算先找好朋友' };
    }
    if (method === 'make10') {
      const big = Math.max(a, b);
      if (Math.abs(a - b) <= 2 && a >= 5 && b >= 5) {
        return { id: 'doubles', title: '双胞胎与夹心数' };
      }
      if (big === 9 || big === 8) {
        return { id: 'fast98', title: '9和8加几秒杀' };
      }
      return { id: 'move10', title: '点子搬家凑十' };
    }
    if (method === 'break10') {
      return { id: 'borrow3', title: '退位减法三绝招' };
    }
    if (method === 'carry100' || method === 'borrow100' || method === 'carry100_1d' || method === 'borrow100_1d') {
      return { id: 'round10', title: '两位数凑整魔法' };
    }
    return null;
  }

  /**
   * 生成「🚀 第 1 站 · 飞船能源充能」（保底 10 道均匀分配算术题）：
   * 1 题点火热身(+2⭐) + 最多 2 题错慢复习 + 5 题主攻关核心 + 2 题相邻变式轻挑战（去重、不扎堆！）
   */
  function generateDailyMission(state, primaryStage = 'carry20', count = 10) {
    const finalCount = Math.max(10, Number(count) || 10);
    const safePrimary = STAGE_ORDER.includes(primaryStage) ? primaryStage : 'carry20';
    const weakList = state ? getWeakAndSlowFacts(state) : [];
    const today = getTodayStr();
    const needWarmup = Boolean(state && state.lastWarmupDate !== today);

    const reviewPicked = [];
    const usedIds = new Set();
    let warmupProblem = null;

    // 1. 每日首题「🎁 点火热身题」：优先抽一道孩子已掌握的自信题，答对立送 +2⭐
    if (needWarmup) {
      const masteredIds = Object.entries((state && state.stats) || {})
        .filter(([, st]) => getFactStatus(st) === 'mastered')
        .map(([fid]) => fid);
      const knownMap = new Map([...CORE_CARRY_FACTS, ...CORE_BORROW_FACTS].map((f) => [f.id, f]));
      const masteredFacts = masteredIds.map((id) => knownMap.get(id)).filter(Boolean);
      if (masteredFacts.length > 0) {
        const picked = shuffle(masteredFacts)[0];
        warmupProblem = {
          ...picked,
          kind: 'normal',
          isWarmup: true,
          reasonLabel: '🎁 点火热身 · 答对立送 +2⭐！',
        };
      } else {
        const friendlyPool = [
          { id: '9+3', a: 9, b: 3, op: '+', ans: 12, kind: 'normal' },
          { id: '9+4', a: 9, b: 4, op: '+', ans: 13, kind: 'normal' },
          { id: '9+5', a: 9, b: 5, op: '+', ans: 14, kind: 'normal' },
          { id: '8+2', a: 8, b: 2, op: '+', ans: 10, kind: 'normal' },
          { id: '7+3', a: 7, b: 3, op: '+', ans: 10, kind: 'normal' },
        ];
        const picked = shuffle(friendlyPool)[0];
        warmupProblem = {
          ...picked,
          kind: 'normal',
          isWarmup: true,
          reasonLabel: '🎁 点火热身 · 答对立送 +2⭐！',
        };
      }
      warmupProblem.analysis = analyzeProblem(warmupProblem);
      usedIds.add(warmupProblem.id);
    }

    // 2. 最多 2 道错慢复习巩固（若暂无薄弱题，则补 1 道凑十/基础保持手感）
    for (const wf of shuffle(weakList).slice(0, 2)) {
      if (usedIds.has(wf.id)) continue;
      usedIds.add(wf.id);
      const p = {
        id: wf.id,
        a: wf.a,
        b: wf.b,
        op: wf.op,
        ans: wf.ans,
        kind: 'normal',
        reasonLabel: wf.status === 'weak' ? '🛡️ 能量修补 · 稳稳拿下' : '⚡ 速度升级 · 越来越快',
      };
      p.analysis = analyzeProblem(p);
      reviewPicked.push(p);
    }
    if (reviewPicked.length === 0) {
      const keepStage = safePrimary === 'within10' ? 'within10' : (safePrimary === 'make10' ? 'within10' : 'make10');
      const keepCands = generateProblems(keepStage, 4, { boostWeak: false }, state);
      for (const kp of keepCands) {
        if (usedIds.has(kp.id)) continue;
        usedIds.add(kp.id);
        reviewPicked.push({ ...kp, reasonLabel: '🌟 引擎预热 · 基础稳稳的' });
        break;
      }
    }

    // 3. 2 道相邻变式轻探险题（第 5~8 关自动融入 1~2 道「30以内跃迁」如 15+8、16+9、23-8，平滑跨越 20→100！）
    const daySeed = Number(today.replace(/-/g, '')) || 1;
    const varietyMap = {
      within10: ['make10', 'within10'],
      make10: ['within10', 'carry20'],
      carry20: ['unknown20', daySeed % 2 === 0 ? 'compare20' : 'chain20'],
      borrow20: ['unknown20', daySeed % 2 === 0 ? 'chain20' : 'compare20'],
      mix20: ['under30_1d', daySeed % 2 === 0 ? 'unknown20' : 'compare20'],
      unknown20: ['under30_1d', daySeed % 2 === 0 ? 'mix20' : 'compare20'],
      chain20: ['under30_1d', daySeed % 2 === 0 ? 'under30_1d' : 'unknown20'],
      compare20: ['under30_1d', daySeed % 2 === 0 ? 'under30_1d' : 'chain20'],
      within100_1d: ['mix20', 'within100_basic'],
      within100_basic: ['within100_1d', 'carry100'],
      carry100: ['within100_1d', 'borrow100'],
      borrow100: ['within100_1d', 'carry100'],
    };
    const varietyStages = varietyMap[safePrimary] || ['unknown20', 'compare20'];
    const varietyPicked = [];
    for (const vStage of varietyStages) {
      if (varietyPicked.length >= 2) break;
      const isUnder30Bridge = vStage === 'under30_1d';
      const vCands = isUnder30Bridge
        ? generateProblems('within100_1d', 6, { within1001dFocus: 'under30', boostWeak: false }, state)
        : generateProblems(vStage, 5, { boostWeak: false }, state);
      const vShort = isUnder30Bridge
        ? '30以内跃迁'
        : ((STAGE_META[vStage] && STAGE_META[vStage].shortName) || '变式探险');
      for (const vp of vCands) {
        if (usedIds.has(vp.id)) continue;
        usedIds.add(vp.id);
        varietyPicked.push({
          ...vp,
          reasonLabel: isUnder30Bridge ? '🚀 30以内跃迁 · 试试看' : `🛸 星际变式 · ${vShort}`,
        });
        break;
      }
    }

    // 4. 其余全部由主攻关卡核心题补足（至少 5 题，加减混合均匀）
    const reserved = (warmupProblem ? 1 : 0) + reviewPicked.length + varietyPicked.length;
    const needMain = Math.max(2, finalCount - reserved);
    const mainCandidates = generateProblems(safePrimary, needMain + 10, { boostWeak: false }, state);
    const mainPicked = [];
    const stageShort = (STAGE_META[safePrimary] && STAGE_META[safePrimary].shortName) || '主航道';
    for (const mp of mainCandidates) {
      if (mainPicked.length >= needMain) break;
      if (usedIds.has(mp.id)) continue;
      usedIds.add(mp.id);
      mainPicked.push({
        ...mp,
        reasonLabel: `⚡ 主航道充能 · ${stageShort}`,
      });
    }

    // 科学排序：第 1 题热身 → 中段穿插主线与复习 → 尾段 2 题新鲜变式压轴！
    const middle = shuffle([...reviewPicked, ...mainPicked]);
    const combined = [];
    if (warmupProblem) combined.push(warmupProblem);
    else if (middle.length > 0) combined.push(middle.shift());
    combined.push(...middle, ...varietyPicked);
    return combined.slice(0, finalCount).map((item, idx) => ({ ...item, index: idx + 1 }));
  }

  /* ==================== 🚀 今日星际航程（每天两小站自动串联 + 7 天太空主题轮换） ==================== */

  const VOYAGE_THEMES = [
    { id: 'meteor', icon: '☄️', leg1Name: '陨石能量站', leg2Name: '神秘积木星', bonusMod: 'space', tag: '空间探宝日' },
    { id: 'lightspeed', icon: '⚡', leg1Name: '光速充能站', leg2Name: '时光钟表城', bonusMod: 'num', tag: '数感探秘日' },
    { id: 'nebula', icon: '🌌', leg1Name: '星云加油站', leg2Name: '规律密码岛', bonusMod: 'logic', tag: '密码破译日' },
    { id: 'solar', icon: '☀️', leg1Name: '太阳风基地', leg2Name: '奇趣故事村', bonusMod: 'apply', tag: '故事冒险日' },
    { id: 'quantum', icon: '🛸', leg1Name: '量子推进港', leg2Name: '空间积木湾', bonusMod: 'space', tag: '飞船拼装日' },
    { id: 'galaxy', icon: '🌟', leg1Name: '银河灯塔站', leg2Name: '太空小商店', bonusMod: 'num', tag: '星际购物日' },
    { id: 'comet', icon: '🌠', leg1Name: '彗星快艇港', leg2Name: '童话应用星', bonusMod: 'apply', tag: '思维冲刺日' },
  ];

  function dayIndexFromDateStr(dateStr) {
    const parts = String(dateStr || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return 0;
    return Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000);
  }

  function getDailyVoyageState(state) {
    const today = getTodayStr();
    const dayIdx = dayIndexFromDateStr(today);
    const theme = VOYAGE_THEMES[((dayIdx % VOYAGE_THEMES.length) + VOYAGE_THEMES.length) % VOYAGE_THEMES.length];
    const tomorrowTheme = VOYAGE_THEMES[(((dayIdx + 1) % VOYAGE_THEMES.length) + VOYAGE_THEMES.length) % VOYAGE_THEMES.length];

    const log = (state && state.voyageLog && state.voyageLog[today]) || {};
    const leg1Done = Boolean(log.leg1Done);
    const leg2Done = Boolean(log.leg2Done);
    const bothDone = leg1Done && leg2Done;

    // 主攻算术关卡：优先用家长指定的今日航道，否则自动跟随孩子当前阶段（默认第3关20以内进位加）
    const override = state && state.voyageStageOverride;
    const lastSt = state && state.lastStage;
    const primaryStage = STAGE_ORDER.includes(override)
      ? override
      : (STAGE_ORDER.includes(lastSt) ? lastSt : 'carry20');
    const stageMeta = STAGE_META[primaryStage] || STAGE_META.carry20;

    // 智能加练模块：如果孩子某综合模块「需要扶助」最多，第 5 题优先补它；否则按今日主题轮换
    let bonusModule = theme.bonusMod;
    const cs = (state && state.compStats) || {};
    let worstScore = 0;
    for (const mk of ['num', 'space', 'logic', 'apply']) {
      const m = cs[mk];
      if (!m || !m.attempts) continue;
      const needHelp = (m.stuck2 || 0) * 2 + (m.revealed3 || 0) * 3 + Math.max(0, m.attempts - (m.correct || 0));
      if (needHelp > worstScore) {
        worstScore = needHelp;
        bonusModule = mk;
      }
    }

    return {
      today,
      theme,
      tomorrowTheme,
      primaryStage,
      stageShortName: stageMeta.shortName,
      bonusModule,
      leg1Count: 10,
      leg2Count: 5,
      leg1Done,
      leg2Done,
      bothDone,
      leg1Stars: Number(log.leg1Stars) || 0,
      leg2Stars: Number(log.leg2Stars) || 0,
      nextLeg: !leg1Done ? 1 : (!leg2Done ? 2 : 0),
    };
  }

  function markVoyageLegDone(state, leg, starsEarned = 0) {
    if (!state) return;
    const today = getTodayStr();
    if (!state.voyageLog || typeof state.voyageLog !== 'object') state.voyageLog = {};
    if (!state.voyageLog[today]) state.voyageLog[today] = {};
    const entry = state.voyageLog[today];
    if (leg === 'leg1') {
      entry.leg1Done = true;
      entry.leg1Stars = Math.max(entry.leg1Stars || 0, Number(starsEarned) || 0);
    } else if (leg === 'leg2') {
      entry.leg2Done = true;
      entry.leg2Stars = Math.max(entry.leg2Stars || 0, Number(starsEarned) || 0);
    }
    entry.updatedAt = Date.now();
    // 清理 30 天前的旧航行日志，保持本地存储轻盈
    const keys = Object.keys(state.voyageLog).sort();
    if (keys.length > 35) {
      keys.slice(0, keys.length - 35).forEach((k) => delete state.voyageLog[k]);
    }
    saveState(state);
  }

  function recalcDailyMissionTotals(rec) {
    if (!rec) return rec;
    const l1 = rec.leg1 && typeof rec.leg1 === 'object' ? rec.leg1 : null;
    const l2 = rec.leg2 && typeof rec.leg2 === 'object' ? rec.leg2 : null;
    const l1Cnt = l1 ? Math.max(0, Number(l1.count) || 0) : 0;
    const l2Cnt = l2 ? Math.max(0, Number(l2.count) || 0) : 0;
    const totalCount = l1Cnt + l2Cnt;
    const completedCount =
      (l1 ? Math.max(0, Number(l1.completedCount != null ? l1.completedCount : l1Cnt) || 0) : 0) +
      (l2 ? Math.max(0, Number(l2.completedCount != null ? l2.completedCount : l2Cnt) || 0) : 0);
    const correctCount =
      (l1 ? Math.max(0, Number(l1.correct) || 0) : 0) +
      (l2 ? Math.max(0, Number(l2.correct) || 0) : 0);
    const wrongCount = Math.max(0, totalCount - correctCount);
    const errorRatePct = totalCount > 0 ? Math.round((wrongCount / totalCount) * 100) : 0;
    const accuracyPct = totalCount > 0 ? Math.max(0, 100 - errorRatePct) : 0;
    const hintCount =
      (l1 ? Math.max(0, Number(l1.hintCount) || 0) : 0) +
      (l2 ? Math.max(0, Number(l2.hintCount) || 0) : 0);
    const revealCount =
      (l1 ? Math.max(0, Number(l1.revealCount) || 0) : 0) +
      (l2 ? Math.max(0, Number(l2.revealCount) || 0) : 0);
    const totalDurationSec =
      (l1 ? Math.max(0, Number(l1.durationSec) || 0) : 0) +
      (l2 ? Math.max(0, Number(l2.durationSec) || 0) : 0);
    const weightedSec =
      (l1 ? (Number(l1.avgSec) || 0) * l1Cnt : 0) +
      (l2 ? (Number(l2.avgSec) || 0) * l2Cnt : 0);
    const avgSecPerQ = totalCount > 0 ? Number((weightedSec / totalCount).toFixed(1)) : 0;

    rec.completedCount = completedCount;
    rec.totalCount = totalCount;
    rec.correctCount = correctCount;
    rec.wrongCount = wrongCount;
    rec.errorRatePct = errorRatePct;
    rec.accuracyPct = accuracyPct;
    rec.hintCount = hintCount;
    rec.revealCount = revealCount;
    rec.totalDurationSec = totalDurationSec;
    rec.avgSecPerQ = avgSecPerQ;
    rec.status = l1 && l2 ? 'completed' : (l1 ? 'leg1_only' : 'completed');
    return rec;
  }

  function recordDailyMissionLeg1(state, payload = {}) {
    if (!state) return null;
    const now = Number(payload.completedAt) || Date.now();
    const today = payload.dateStr || getTodayStr(new Date(now));
    const id = `dm_${now.toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const rec = recalcDailyMissionTotals({
      id,
      dateStr: today,
      status: 'leg1_only',
      stage: String(payload.stage || 'carry20'),
      stageName: String(payload.stageName || ''),
      themeName: String(payload.themeName || ''),
      treasureName: '',
      startedAt: Number(payload.startedAt) || now,
      completedAt: now,
      leg1: payload.leg1 || null,
      leg2: null,
    });
    if (!Array.isArray(state.dailyMissions)) state.dailyMissions = [];
    state.dailyMissions.unshift(rec);
    state.dailyMissions = state.dailyMissions.slice(0, 60);
    state.activeDailyMissionId = id;
    saveState(state);
    return rec;
  }

  function recordDailyMissionLeg2(state, payload = {}) {
    if (!state) return null;
    const now = Number(payload.completedAt) || Date.now();
    const today = payload.dateStr || getTodayStr(new Date(now));
    if (!Array.isArray(state.dailyMissions)) state.dailyMissions = [];

    let target = null;
    const preferredId = payload.missionId || state.activeDailyMissionId || '';
    if (preferredId) {
      target = state.dailyMissions.find((m) => m && m.id === preferredId && m.status === 'leg1_only') || null;
    }
    if (!target) {
      target = state.dailyMissions.find((m) => m && m.dateStr === today && m.status === 'leg1_only') || null;
    }

    if (target) {
      target.leg2 = payload.leg2 || null;
      target.completedAt = now;
      if (payload.treasureName) target.treasureName = String(payload.treasureName);
      if (payload.themeName && !target.themeName) target.themeName = String(payload.themeName);
      recalcDailyMissionTotals(target);
      state.dailyMissions.sort((a, b) => (Number(b.completedAt) || 0) - (Number(a.completedAt) || 0));
    } else {
      const id = `dm_${now.toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      target = recalcDailyMissionTotals({
        id,
        dateStr: today,
        status: 'completed',
        stage: String(payload.stage || 'carry20'),
        stageName: String(payload.stageName || ''),
        themeName: String(payload.themeName || ''),
        treasureName: String(payload.treasureName || ''),
        startedAt: Number(payload.startedAt) || now,
        completedAt: now,
        leg1: null,
        leg2: payload.leg2 || null,
      });
      state.dailyMissions.unshift(target);
      state.dailyMissions = state.dailyMissions.slice(0, 60);
    }

    state.activeDailyMissionId = '';
    saveState(state);
    return target;
  }

  function mergeDailyMissions(state, incomingList = []) {
    if (!state || !Array.isArray(incomingList)) return [];
    const byId = new Map();
    const existing = Array.isArray(state.dailyMissions) ? state.dailyMissions : [];
    for (const m of existing) {
      if (m && m.id) byId.set(String(m.id), m);
    }
    for (const m of incomingList) {
      if (!m || !m.id) continue;
      const key = String(m.id);
      const prev = byId.get(key);
      if (!prev) {
        byId.set(key, m);
      } else {
        const prevScore = (prev.status === 'completed' ? 2 : 1) * 1e13 + (Number(prev.completedAt) || 0);
        const nextScore = (m.status === 'completed' ? 2 : 1) * 1e13 + (Number(m.completedAt) || 0);
        if (nextScore >= prevScore) byId.set(key, m);
      }
    }
    // 如果同一日期已有正式记录，去除该日的 legacy_ 兜底汇总避免重复
    const realDates = new Set();
    for (const m of byId.values()) {
      if (!m.isLegacy && m.dateStr) realDates.add(String(m.dateStr));
    }
    const merged = Array.from(byId.values())
      .filter((m) => !(m.isLegacy && m.dateStr && realDates.has(String(m.dateStr))))
      .sort((a, b) => (Number(b.completedAt) || 0) - (Number(a.completedAt) || 0))
      .slice(0, 60);
    state.dailyMissions = merged;
    return merged;
  }

  function getDailyMissionHistory(state, compKindLabelFn = null) {
    const list = Array.isArray(state && state.dailyMissions) ? state.dailyMissions.slice() : [];
    const coveredDates = new Set(list.map((m) => String(m && m.dateStr || '')).filter(Boolean));

    // 为离线本地已完成的旧今日任务（localAttemptLogs / localCompLogs）补全历史记录
    const aLogs = Array.isArray(state && state.localAttemptLogs) ? state.localAttemptLogs : [];
    const cLogs = Array.isArray(state && state.localCompLogs) ? state.localCompLogs : [];
    const legacyByDate = {};

    for (const a of aLogs) {
      if (!a || a.stage !== 'daily') continue;
      const tsMs = (Number(a.created_at) || 0) * 1000;
      if (!tsMs) continue;
      const dStr = getTodayStr(new Date(tsMs));
      if (coveredDates.has(dStr)) continue;
      if (!legacyByDate[dStr]) legacyByDate[dStr] = { leg1: [], leg2: [] };
      legacyByDate[dStr].leg1.push(a);
    }
    for (const c of cLogs) {
      if (!c || c.source !== 'voyage_leg2') continue;
      const tsMs = (Number(c.created_at) || 0) * 1000;
      if (!tsMs) continue;
      const dStr = getTodayStr(new Date(tsMs));
      if (coveredDates.has(dStr)) continue;
      if (!legacyByDate[dStr]) legacyByDate[dStr] = { leg1: [], leg2: [] };
      legacyByDate[dStr].leg2.push(c);
    }

    for (const [dStr, bucket] of Object.entries(legacyByDate)) {
      let leg1 = null;
      let leg2 = null;
      let latestTs = 0;

      if (bucket.leg1.length > 0) {
        let netSum = 0;
        let durSum = 0;
        let correct = 0;
        let hints = 0;
        let reveals = 0;
        let compCnt = 0;
        const items = bucket.leg1.map((x) => {
          const ts = (Number(x.created_at) || 0) * 1000;
          if (ts > latestTs) latestTs = ts;
          const tot = Math.min(60000, Math.max(400, Number(x.total_ms) || 0));
          const dwell = Math.max(0, Number(x.coach_dwell_ms) || 0);
          const net = Math.min(30000, Math.max(400, tot > dwell ? tot - dwell : tot));
          const ok = Boolean(x.is_correct) && !Boolean(x.revealed_answer);
          if (ok) correct += 1;
          if ((Number(x.hint_level) || 0) > 0) hints += 1;
          if (x.revealed_answer) reveals += 1;
          else compCnt += 1;
          netSum += net;
          durSum += tot;
          return {
            label: String(x.fact_id || ''),
            ok,
            sec: Number((net / 1000).toFixed(1)),
            hint: Number(x.hint_level) || 0,
            revealed: Boolean(x.revealed_answer),
            wrongInputs: Array.isArray(x.wrong_inputs) ? x.wrong_inputs.slice(0, 4) : [],
          };
        });
        const cnt = items.length;
        const wrong = Math.max(0, cnt - correct);
        leg1 = {
          done: true,
          completedCount: compCnt,
          count: cnt,
          correct,
          wrong,
          errorRatePct: cnt ? Math.round((wrong / cnt) * 100) : 0,
          hintCount: hints,
          revealCount: reveals,
          avgSec: cnt ? Number((netSum / cnt / 1000).toFixed(1)) : 0,
          durationSec: Math.max(1, Math.round(durSum / 1000)),
          stars: correct,
          items: items.slice(-20),
        };
      }

      if (bucket.leg2.length > 0) {
        let netSum = 0;
        let durSum = 0;
        let correct = 0;
        let hints = 0;
        let reveals = 0;
        let compCnt = 0;
        const items = bucket.leg2.map((x) => {
          const ts = (Number(x.created_at) || 0) * 1000;
          if (ts > latestTs) latestTs = ts;
          const tot = Math.min(120000, Math.max(500, Number(x.total_ms) || 0));
          const dwell = Math.max(0, Number(x.coach_dwell_ms) || 0);
          const net = Math.min(90000, Math.max(500, tot > dwell ? tot - dwell : tot));
          const ok = Boolean(x.is_correct) && !Boolean(x.revealed_answer);
          if (ok) correct += 1;
          if ((Number(x.help_tier) || 0) > 0) hints += 1;
          if (x.revealed_answer) reveals += 1;
          else compCnt += 1;
          netSum += net;
          durSum += tot;
          const kKey = String(x.kind_key || '');
          const label = typeof compKindLabelFn === 'function' ? compKindLabelFn(kKey) : kKey;
          return {
            label: label || kKey,
            kindKey: kKey,
            module: String(x.module || 'space'),
            ok,
            sec: Number((net / 1000).toFixed(1)),
            hint: Number(x.help_tier) || 0,
            revealed: Boolean(x.revealed_answer),
            wrongCount: Number(x.wrong_count) || 0,
          };
        });
        const cnt = items.length;
        const wrong = Math.max(0, cnt - correct);
        leg2 = {
          done: true,
          completedCount: compCnt,
          count: cnt,
          correct,
          wrong,
          errorRatePct: cnt ? Math.round((wrong / cnt) * 100) : 0,
          hintCount: hints,
          revealCount: reveals,
          avgSec: cnt ? Number((netSum / cnt / 1000).toFixed(1)) : 0,
          durationSec: Math.max(1, Math.round(durSum / 1000)),
          stars: correct,
          items: items.slice(-12),
        };
      }

      if (leg1 || leg2) {
        list.push(recalcDailyMissionTotals({
          id: `legacy_${dStr}`,
          dateStr: dStr,
          stage: 'daily',
          stageName: '今日星际航程',
          themeName: '',
          treasureName: '',
          startedAt: latestTs,
          completedAt: latestTs,
          leg1,
          leg2,
          isLegacy: true,
        }));
      }
    }

    return list.sort((a, b) => (Number(b.completedAt) || 0) - (Number(a.completedAt) || 0)).slice(0, 60);
  }

  /**
   * 获取今日星际航程进度（每天 10 题算术 + 5 题综合 = 15 题，或两小站均通关，或完成 1 份纸质卷即达标）
   */
  function getTodayGoalProgress(state) {
    const today = getTodayStr();
    const log = (state && state.checkins && state.checkins[today]) || { onlineCount: 0, printedCount: 0 };
    const vlog = (state && state.voyageLog && state.voyageLog[today]) || {};
    const online = Number(log.onlineCount) || 0;
    const printed = Number(log.printedCount) || 0;
    const goal = 15;
    const done = Boolean((vlog.leg1Done && vlog.leg2Done) || online >= goal || printed >= 1);
    return {
      online,
      printed,
      goal,
      remain: done ? 0 : Math.max(0, goal - online),
      pct: done ? 100 : Math.min(100, Math.round((online / goal) * 100)),
      done,
    };
  }

  /**
   * 检查本周是否可用「🛡️ 连胜保护盾」救回昨天漏签的连续记录
   */
  function getStreakShieldStatus(state) {
    const checkins = (state && state.checkins) || {};
    const shields = new Set((state && state.shieldUsedDates) || []);
    const isDayActive = (k) => Boolean(shields.has(k) || (checkins[k] && (checkins[k].onlineCount > 0 || checkins[k].printedCount > 0)));

    const now = new Date();
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    const yestKey = getTodayStr(yest);
    const prev2 = new Date(now);
    prev2.setDate(now.getDate() - 2);
    const prev2Key = getTodayStr(prev2);

    // 统计近 7 天内是否已经用过保护盾（每周免费 1 次）
    let usedIn7Days = false;
    for (let i = 0; i < 7; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      if (shields.has(getTodayStr(d))) {
        usedIn7Days = true;
        break;
      }
    }

    const canRescueYesterday = !isDayActive(yestKey) && isDayActive(prev2Key) && !usedIn7Days;
    return {
      canRescueYesterday,
      yesterdayKey: yestKey,
      usedIn7Days,
      availableCount: usedIn7Days ? 0 : 1,
    };
  }

  function applyStreakShield(state) {
    const info = getStreakShieldStatus(state);
    if (!info.canRescueYesterday) return false;
    if (!Array.isArray(state.shieldUsedDates)) state.shieldUsedDates = [];
    if (!state.shieldUsedDates.includes(info.yesterdayKey)) {
      state.shieldUsedDates.push(info.yesterdayKey);
      state.shieldUsedDates = state.shieldUsedDates.slice(-30);
    }
    saveState(state);
    return true;
  }

  /**
   * 序列化打印卷并存入本地历史卷号档案（支持后续纸质卷错题回录）
   */
  function savePrintedSheetsToState(state, sheetRecords) {
    if (!Array.isArray(state.paperSheets)) state.paperSheets = [];
    for (const rec of sheetRecords) {
      const compactProblems = (rec.problems || []).map((p) => ({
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
      }));
      const entry = {
        seedCode: String(rec.seedCode),
        title: rec.title || '口算题单',
        stage: rec.stage || 'carry20',
        dateStr: rec.dateStr || getTodayStr(),
        problems: compactProblems,
        wrongIds: [],
        slowIds: [],
        reviewedAt: 0,
        createdAt: Date.now(),
      };
      const existingIdx = state.paperSheets.findIndex((s) => s.seedCode === entry.seedCode);
      if (existingIdx >= 0) {
        state.paperSheets[existingIdx] = entry;
      } else {
        state.paperSheets.unshift(entry);
      }
    }
    state.paperSheets = state.paperSheets.slice(0, 20);
    saveState(state);
  }

  /**
   * 本地回录纸质卷错题/慢题并同步更新熟练度
   */
  function applyPaperSheetReview(state, seedCode, wrongIds = [], slowIds = []) {
    if (!Array.isArray(state.paperSheets)) return { updated: 0 };
    const sheet = state.paperSheets.find((s) => String(s.seedCode) === String(seedCode));
    if (!sheet) return { updated: 0 };

    const wrongSet = new Set(wrongIds.map(String));
    const slowSet = new Set(slowIds.map(String));
    let updated = 0;
    const now = Date.now();

    for (const p of sheet.problems || []) {
      const fid = String(p.id || '');
      if (!fid) continue;
      const isWrong = wrongSet.has(fid);
      const isSlow = !isWrong && slowSet.has(fid);
      if (!isWrong && !isSlow) continue;

      const prev = state.stats[fid] || {
        attempts: 0,
        correct: 0,
        wrong: 0,
        totalMs: 0,
        lastSeen: 0,
        manualMark: '',
      };
      state.stats[fid] = {
        ...prev,
        attempts: prev.attempts + 1,
        correct: prev.correct + (isWrong ? 0 : 1),
        wrong: prev.wrong + (isWrong ? 1 : 0),
        totalMs: prev.totalMs + (isWrong ? 6500 : 5200),
        lastSeen: now,
        manualMark: isWrong ? 'weak' : prev.manualMark,
      };
      updated += 1;
    }

    sheet.wrongIds = Array.from(wrongSet);
    sheet.slowIds = Array.from(slowSet).filter((id) => !wrongSet.has(id));
    sheet.reviewedAt = now;

    // 顺手完成今日纸质打卡
    const today = getTodayStr();
    const dayLog = state.checkins[today] || { onlineCount: 0, printedCount: 0, bestTimeSec: null };
    dayLog.printedCount = Math.max(1, dayLog.printedCount || 0);
    state.checkins[today] = dayLog;
    saveState(state);
    return { updated, sheet };
  }

  /**
   * 判断一道题是否支持「两位数竖式对齐答题模式」
   */
  function supportsVerticalQuiz(problem) {
    if (!problem || problem.kind !== 'normal') return false;
    if (problem.op !== '+' && problem.op !== '-') return false;
    // 仅对真正两位数运算（第 9~12 关：如 28+5、43-8、23+15、15+19、34-19）启用竖式板，
    // 避免 10-5（第2关）或 13-8（第4关 20以内退位减）误弹两位数竖式格
    return (problem.a >= 20 || problem.b >= 10) && problem.ans >= 0 && problem.ans < 100 && problem.a < 100 && problem.b < 100;
  }

  /**
   * 生成「一图四式 / 加减一家亲」打印题组
   */
  function generateFactFamilies(count = 6) {
    const picked = shuffle(CORE_FACT_FAMILIES).slice(0, Math.min(count, CORE_FACT_FAMILIES.length));
    return picked.map((f, idx) => ({
      ...f,
      index: idx + 1,
    }));
  }

  /**
   * 记录一次完整的在线作答结果（每题只记一次，修复重复计错隐患），并记录本地错因日志
   */
  function recordAnswer(state, factId, isCorrect, elapsedMs, meta = null) {
    const now = Date.now();
    const revealed = Boolean(meta && meta.revealedAnswer);
    const effCorrect = Boolean(isCorrect && !revealed);
    const coachDwellMs = Math.max(0, Number(meta && meta.coachDwellMs) || 0);
    const rawNetMs = coachDwellMs > 0 && elapsedMs > coachDwellMs ? (elapsedMs - coachDwellMs) : elapsedMs;

    const prev = state.stats[factId] || {
      attempts: 0,
      correct: 0,
      wrong: 0,
      totalMs: 0,
      lastSeen: 0,
      manualMark: '',
    };
    const clampedMs = Math.min(Math.max(rawNetMs, 400), 25000);
    const next = {
      ...prev,
      attempts: prev.attempts + 1,
      correct: prev.correct + (effCorrect ? 1 : 0),
      wrong: prev.wrong + (effCorrect ? 0 : 1),
      totalMs: prev.totalMs + clampedMs,
      lastSeen: now,
      manualMark: !effCorrect
        ? (prev.manualMark === 'mastered' ? '' : prev.manualMark)
        : (clampedMs <= 3200 && prev.manualMark === 'weak' ? '' : prev.manualMark),
    };
    state.stats[factId] = next;

    if (!Array.isArray(state.localAttemptLogs)) state.localAttemptLogs = [];
    if (meta && typeof meta === 'object') {
      state.localAttemptLogs.push({
        fact_id: factId,
        a: Number(meta.a || 0),
        b: Number(meta.b || 0),
        op: String(meta.op || '+'),
        ans: Number(meta.ans || 0),
        kind: String(meta.kind || 'normal'),
        stage: String(meta.stage || 'carry20'),
        is_correct: effCorrect,
        first_key_ms: Number(meta.firstKeyMs || rawNetMs),
        total_ms: Number(elapsedMs || 0),
        coach_dwell_ms: coachDwellMs,
        backspace_count: Number(meta.backspaceCount || 0),
        hint_level: Number(meta.hintLevel || 0),
        nudge_triggered: Boolean(meta.nudgeTriggered),
        op_flipped: Boolean(meta.opFlipped),
        input_mode: String(meta.inputMode || 'horiz'),
        vert_mark_used: Boolean(meta.vertMarkUsed),
        revealed_answer: revealed,
        wrong_inputs: Array.isArray(meta.wrongInputs) ? meta.wrongInputs.slice(0, 6) : [],
        source: String(meta.source || 'online'),
        q_index: Number(meta.qIndex || 0),
        created_at: Math.floor(now / 1000),
      });
      if (state.localAttemptLogs.length > 150) {
        state.localAttemptLogs = state.localAttemptLogs.slice(-150);
      }
    }

    if (meta && meta.errorCode) {
      if (!Array.isArray(state.localErrorLogs)) state.localErrorLogs = [];
      state.localErrorLogs.push({
        factId,
        code: meta.errorCode,
        wrongVal: meta.wrongVal,
        ans: meta.ans,
        ts: now,
      });
      if (state.localErrorLogs.length > 60) {
        state.localErrorLogs = state.localErrorLogs.slice(-60);
      }
    }

    // 直接看答案的题不计入今日完成题数
    if (!revealed) {
      const today = getTodayStr();
      const dayLog = state.checkins[today] || { onlineCount: 0, printedCount: 0, bestTimeSec: null };
      dayLog.onlineCount += 1;
      state.checkins[today] = dayLog;
    }
    saveState(state);
    return next;
  }

  /**
   * 记录打印卷打卡或纸质计时打卡
   */
  function recordPrintOrPaperCheckin(state, durationSec = null) {
    const today = getTodayStr();
    const dayLog = state.checkins[today] || { onlineCount: 0, printedCount: 0, bestTimeSec: null };
    dayLog.printedCount += 1;
    if (typeof durationSec === 'number' && durationSec > 0) {
      dayLog.bestTimeSec = dayLog.bestTimeSec ? Math.min(dayLog.bestTimeSec, durationSec) : durationSec;
    }
    state.checkins[today] = dayLog;
    state.totalPrintedSheets = (state.totalPrintedSheets || 0) + 1;
    saveState(state);
  }

  /**
   * 计算连续打卡天数（计入「🛡️ 连胜保护盾」补签日期）
   */
  function getStreakDays(state) {
    const checkins = (state && state.checkins) || {};
    const shields = new Set((state && state.shieldUsedDates) || []);
    const isDayDone = (k) => Boolean(shields.has(k) || (checkins[k] && (checkins[k].onlineCount > 0 || checkins[k].printedCount > 0)));
    let streak = 0;
    const d = new Date();
    let key = getTodayStr(d);
    if (!isDayDone(key)) {
      d.setDate(d.getDate() - 1);
      key = getTodayStr(d);
    }
    while (isDayDone(key)) {
      streak++;
      d.setDate(d.getDate() - 1);
      key = getTodayStr(d);
    }
    return streak;
  }

  /**
   * 1~12 关完整课标进阶元信息
   */
  const STAGE_META = {
    within10: {
      name: '第1关：10以内加减法（一年级地基）',
      shortName: '10以内加减',
      printTitle: '第1关 · 10以内加减法基础口算训练',
      tip: '先建立 1~10 的数感，打牢基础告别掰手指，建议练到每题 2 秒内张口就来！',
      defaultHintMode: 'tenframe',
    },
    make10: {
      name: '第2关：凑十好朋友（进位桥梁）',
      shortName: '凑十好朋友',
      printTitle: '第2关 · 10的组成与「凑十好朋友」专项训练',
      tip: '背熟好朋友：1↔9，2↔8，3↔7，4↔6，5↔5，为下一步 20 以内进位加法搭好桥梁！',
      defaultHintMode: 'tenframe',
    },
    carry20: {
      name: '第3关：20以内进位加法（5+8、6+7核心）',
      shortName: '20以内进位加',
      printTitle: '第3关 · 20以内进位加法专项训练（凑十法）',
      tip: '口诀：看大数，分小数，凑成十，算得数！例如 5+8：把5分成3和2，8+2=10，10+3=13。',
      defaultHintMode: 'branch-blank',
    },
    borrow20: {
      name: '第4关：20以内退位减法（13−8、15−7）',
      shortName: '20以内退位减',
      printTitle: '第4关 · 20以内退位减法专项训练（破十/平十法）',
      tip: '破十法（先用10减再加个位）、平十法（先减个位到10再继续减）与「想加算减」任选顺手的一种！',
      defaultHintMode: 'branch-blank',
    },
    mix20: {
      name: '第5关：20以内进退位混合通关',
      shortName: '20以内混合',
      printTitle: '第5关 · 20以内进位加与退位减综合通关卷',
      tip: '先看清加号（+）和减号（−）再动笔！加法用凑十法，减法用破十法或想加算减！',
      defaultHintMode: 'none',
    },
    unknown20: {
      name: '第6关：20以内括号填空（求未知数）',
      shortName: '括号填空',
      printTitle: '第6关 · 20以内括号填空（求未知数）专项训练',
      tip: '看清括号的位置：在加号旁用“总数−已知数”，在减号最前面把两个数合起来！',
      defaultHintMode: 'none',
    },
    chain20: {
      name: '第7关：20以内连加连减 / 加减混合',
      shortName: '连加连减混合',
      printTitle: '第7关 · 20以内连加连减与加减混合训练',
      tip: '从左往右分两步算！先把前两个数的得数写在小括号/横线下面，再看清第二个符号接着算！',
      defaultHintMode: 'branch-blank',
    },
    compare20: {
      name: '第8关：20以内算式比大小（>、<、=）',
      shortName: '算式比大小',
      printTitle: '第8关 · 20以内算式比大小专项训练（填 >、<、=）',
      tip: '先观察有没有相同数字或交换律可以一眼看出来；否则先算出两边得数写在下面再比大小！',
      defaultHintMode: 'branch-blank',
    },
    within100_1d: {
      name: '第9关：两位数 ± 一位数进退位（28+5、43−8）',
      shortName: '两位±一位进退',
      printTitle: '第9关 · 100以内两位数加减一位数进退位专项训练',
      tip: '20以内向100以内的关键桥梁！加法满十进一（28+5→33），减法不够减拆出一个十（43−8→30+13−8=35）！',
      defaultHintMode: 'branch-blank',
    },
    within100_basic: {
      name: '第10关：100以内不进位/不退位（23+15）',
      shortName: '100以内基础',
      printTitle: '第10关 · 100以内不进位/不退位加减法训练',
      tip: '相同数位对齐：个位算个位，十位算十位（如 23+15：3+5=8，20+10=30，合起来 38）！',
      defaultHintMode: 'branch-blank',
    },
    carry100: {
      name: '第11关：100以内两位数进位加（15+19）',
      shortName: '两位数进位加',
      printTitle: '第11关 · 100以内两位数进位加法（满十进一）',
      tip: '相同数位对齐，从个位加起，个位满 10 向十位进 1！例如 15+19：5+9=14 写4进1，十位 1+1+1=3，得 34。',
      defaultHintMode: 'branch-blank',
    },
    borrow100: {
      name: '第12关：100以内两位数退位减（34−19）',
      shortName: '两位数退位减',
      printTitle: '第12关 · 100以内两位数退位减法（退一当十）',
      tip: '相同数位对齐，从个位减起，个位不够减向十位借 1 当 10！切记不能反着用大个位减小个位！',
      defaultHintMode: 'branch-blank',
    },
    weak: {
      name: '专属强化：举一反三 · 薄弱特训卷',
      shortName: '举一反三特训',
      printTitle: '专属薄弱项「举一反三」精准提分特训卷',
      tip: '自动围绕孩子平时偏慢或易错的题目，生成原题 + 交换律 + 加减互逆 + 同招迁移特训卷！',
      defaultHintMode: 'branch-blank',
    },
  };

  global.MathEngine = {
    CORE_CARRY_FACTS,
    CORE_BORROW_FACTS,
    CORE_FACT_FAMILIES,
    PLANET_STATIONS,
    STAGE_ORDER,
    STAGE_NUDGE_MS,
    STAGE_META,
    loadState,
    saveState,
    getTodayStr,
    getPlanetProgress,
    compareSymbolToInt,
    compareIntToSymbol,
    analyzeProblem,
    diagnoseWrongInput,
    recommendSecretForProblem,
    getMaxInputDigits,
    supportsVerticalQuiz,
    getFactStatus,
    getWeakAndSlowFacts,
    generateProblems,
    generateDailyMission,
    getDailyVoyageState,
    markVoyageLegDone,
    recordDailyMissionLeg1,
    recordDailyMissionLeg2,
    mergeDailyMissions,
    getDailyMissionHistory,
    getTodayGoalProgress,
    getStreakShieldStatus,
    applyStreakShield,
    generateFactFamilies,
    savePrintedSheetsToState,
    applyPaperSheetReview,
    recordAnswer,
    recordPrintOrPaperCheckin,
    getStreakDays,
  };
})(window);
