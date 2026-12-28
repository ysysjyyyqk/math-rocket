/* ==========================================================================
   math-engine.js — 小学低年级口算引擎（10以内加减、凑十好朋友、20以内进退位）
   ========================================================================== */

(function (global) {
  'use strict';

  const STORAGE_KEY = 'math_rocket_state_v1';

  /**
   * 36道核心20以内进位加法（两个加数均小于10，和在11~18之间）
   * 正好覆盖用户提到的 8+5、6+7 等全部单数进位题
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
   * 默认本地状态（熟练度、错题本、打卡记录、提醒配置）
   */
  function getDefaultState() {
    return {
      childName: '',
      // factId -> { attempts, correct, wrong, totalMs, lastSeen, manualMark: ''|'weak'|'mastered' }
      stats: {},
      // 每日打卡: { 'YYYY-MM-DD': { onlineCount, printedCount, bestTimeSec } }
      checkins: {},
      totalPrintedSheets: 0,
      reminder: {
        enabled: false,
        time: '19:00',
        days: [1, 2, 3, 4, 5, 6, 0], // 0=周日 .. 6=周六
        message: '宝贝，今天的5分钟口算小飞船起飞啦！',
        lastNotifiedDate: '',
      },
      soundEnabled: true,
      kidTheme: 'sky', // 'sky' | 'space' | 'meadow'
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
        checkins: parsed.checkins || {},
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
   * 分析一道题的巧算策略（凑十法 / 破十法 / 双胞胎近倍法 / 凑十好朋友）
   */
  function analyzeProblem(problem) {
    const { a, b, op, ans, kind } = problem;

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
        splitSide, // 'right' 表示拆 b 凑 a，'left' 表示拆 a 凑 b
        big,
        small,
        need,
        rest,
        isDouble,
        isNearDouble,
        altTip,
        shortTip: `把${small}分成${need}和${rest}，${big}+${need}=10，10+${rest}=${ans}`,
        steps: [
          `看大数 ${big}：它离 10 还差几？（好朋友是 ${need}）`,
          `分小数 ${small}：把 ${small} 分成 ${need} 和 ${rest}`,
          `凑成十：${big} + ${need} = 10`,
          `算得数：10 + ${rest} = ${ans}`,
        ],
      };
    }

    // 3. 20以内退位减法（11<=a<=18, b<10, a-b<10）
    if (op === '-' && a > 10 && b < 10 && a - b < 10) {
      const ones = a - 10;
      const tenMinusB = 10 - b;
      return {
        method: 'break10',
        methodName: '破十法',
        ones,
        ten: 10,
        tenMinusB,
        altTip: `想加算减：想 ${b} + (?) = ${a}，因为 ${b}+${ans}=${a}，所以得 ${ans}！`,
        shortTip: `把${a}分成10和${ones}，10-${b}=${tenMinusB}，${tenMinusB}+${ones}=${ans}`,
        steps: [
          `破十：把 ${a} 分成 10 和 ${ones}`,
          `先用 10 减：10 - ${b} = ${tenMinusB}`,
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
        shortTip: `记住 ${big}，再往后数 ${small} 个，或者想 ${a} 和 ${b} 组成 ${ans}`,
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

    // 6. 100以内两位数进位加法（如 15 + 19 = 34）
    if (op === '+' && (a >= 10 || b >= 10) && (a % 10) + (b % 10) >= 10) {
      const a1 = a % 10;
      const b1 = b % 10;
      const a10 = Math.floor(a / 10);
      const b10 = Math.floor(b / 10);
      const onesSum = a1 + b1;
      const onesDigit = onesSum % 10;
      const tensDigit = a10 + b10 + 1;
      // 如果某个数个位是 8 或 9，额外提供「凑整法」神技（如 15 + 19 = 15 + 20 - 1）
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

    // 7. 100以内两位数退位减法（如 34 - 19 = 15）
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

    // 8. 100以内不进位/不退位加减（如 23 + 15 = 38，48 - 13 = 35）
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
   * 评估某道题当前的掌握状态
   * 返回: 'mastered' | 'slow' | 'weak' | 'new'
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
   * 获取薄弱题/慢题列表（用于复习提醒与特训打印）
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

    // 易错排前面，其次偏慢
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
   * 构建不同阶段的题库池
   */
  function buildProblemPool(stage, options = {}, state = null) {
    const {
      carryFocus = 'all', // 'all' | '9' | '8' | '76' | 'doubles'
      within10Op = 'mix', // 'add' | 'sub' | 'mix'
      excludeTrivial = true, // 排除 +0 / -0 / +1 / -1（可选）
    } = options;

    const pool = [];

    if (stage === 'make10') {
      // 阶段 1A：凑十好朋友（1~9 凑成 10）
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
      // 阶段 1B：10以内加减法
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
      // 阶段 2A：20以内进位加法（两个加数都小于10，和在11~18）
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
      // 阶段 2B：20以内退位减法（十几减一位数，差<10）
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
      // 第5关：20以内进位加 + 退位减混合
      for (const f of CORE_CARRY_FACTS) {
        pool.push({ ...f, kind: 'normal', displayLeft: `${f.a} + ${f.b} =`, promptText: `${f.a} + ${f.b} = ?` });
      }
      for (const f of CORE_BORROW_FACTS) {
        pool.push({ ...f, kind: 'normal', displayLeft: `${f.a} - ${f.b} =`, promptText: `${f.a} - ${f.b} = ?` });
      }
      return pool;
    }

    if (stage === 'within100_basic') {
      // 第6关：100以内不进位不退位加减（23+5、34+12、48-15等）
      for (let a = 11; a <= 88; a++) {
        const a1 = a % 10;
        const a10 = Math.floor(a / 10);
        // 加法（不进位）
        for (let b = 2; b <= 65; b++) {
          if (a + b >= 100) continue;
          const b1 = b % 10;
          if (a1 + b1 < 10 && b1 > 0 && (b < 10 || Math.floor(b / 10) >= 1)) {
            if ((a + b) % 7 === 0 || (a * 3 + b) % 11 === 0) {
              pool.push({ id: `${a}+${b}`, a, b, op: '+', ans: a + b, kind: 'normal', displayLeft: `${a} + ${b} =`, promptText: `${a} + ${b} = ?` });
            }
          }
        }
        // 减法（不退位）
        for (let b = 2; b < a; b++) {
          const b1 = b % 10;
          if (b1 > 0 && a1 >= b1 && a10 >= Math.floor(b / 10)) {
            if ((a - b) % 7 === 0 || (a * 5 + b) % 13 === 0) {
              pool.push({ id: `${a}-${b}`, a, b, op: '-', ans: a - b, kind: 'normal', displayLeft: `${a} - ${b} =`, promptText: `${a} - ${b} = ?` });
            }
          }
        }
      }
      return pool;
    }

    if (stage === 'carry100') {
      // 第7关：100以内两位数进位加法（如 15+19、28+17、36+25）
      for (let a = 12; a <= 79; a++) {
        const a1 = a % 10;
        if (a1 < 2) continue;
        for (let b = 12; b <= 69; b++) {
          const b1 = b % 10;
          if (b1 < 2) continue;
          if (a + b <= 99 && a1 + b1 >= 10) {
            // 适度采样保持池子多样且覆盖 15+19 等高频代表题
            if ((a === 15 && b === 19) || (a + b * 3) % 9 === 0) {
              pool.push({ id: `${a}+${b}`, a, b, op: '+', ans: a + b, kind: 'normal', displayLeft: `${a} + ${b} =`, promptText: `${a} + ${b} = ?` });
            }
          }
        }
      }
      return pool;
    }

    if (stage === 'borrow100') {
      // 第8关：100以内两位数退位减法（如 34-19、52-27、41-16）
      for (let a = 21; a <= 95; a++) {
        const a1 = a % 10;
        if (a1 >= 8) continue;
        for (let b = 12; b < a - 5; b++) {
          const b1 = b % 10;
          if (b1 > a1 && b1 >= 2) {
            if ((a === 34 && b === 19) || (a * 3 + b) % 11 === 0) {
              pool.push({ id: `${a}-${b}`, a, b, op: '-', ans: a - b, kind: 'normal', displayLeft: `${a} - ${b} =`, promptText: `${a} - ${b} = ?` });
            }
          }
        }
      }
      return pool;
    }

    if (stage === 'weak') {
      // 薄弱题专项强化：先拉取所有标红和慢题，不够则补充最容易错的 6/7/8 进位加法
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
      // 补充经典高频易错题（8+5, 6+7, 7+8, 6+8, 7+5, 8+6, 9+6, 7+4, 8+7, 13-8, 13-6, 15-7 等）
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
      // 薄弱题优先全部排入，然后再洗牌补足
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
    } else {
      // 如果开启薄弱题加权，先把当前池子里命中的薄弱题多放一份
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

      // 优先不重复抽取；若题数大于池大小则循环洗牌补足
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
          // 尽量避免紧挨着完全相同的题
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
   * 记录一次在线作答结果，并更新今日打卡
   */
  function recordAnswer(state, factId, isCorrect, elapsedMs) {
    const now = Date.now();
    const prev = state.stats[factId] || {
      attempts: 0,
      correct: 0,
      wrong: 0,
      totalMs: 0,
      lastSeen: 0,
      manualMark: '',
    };
    const clampedMs = Math.min(Math.max(elapsedMs, 400), 20000);
    const next = {
      ...prev,
      attempts: prev.attempts + 1,
      correct: prev.correct + (isCorrect ? 1 : 0),
      wrong: prev.wrong + (isCorrect ? 0 : 1),
      totalMs: prev.totalMs + clampedMs,
      lastSeen: now,
      // 如果答错了自动取消手动已掌握标记；连续答对且快则清除手动薄弱标记
      manualMark: !isCorrect
        ? (prev.manualMark === 'mastered' ? '' : prev.manualMark)
        : (clampedMs <= 3200 && prev.manualMark === 'weak' ? '' : prev.manualMark),
    };
    state.stats[factId] = next;

    const today = getTodayStr();
    const dayLog = state.checkins[today] || { onlineCount: 0, printedCount: 0, bestTimeSec: null };
    dayLog.onlineCount += 1;
    state.checkins[today] = dayLog;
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
   * 计算连续打卡天数
   */
  function getStreakDays(state) {
    const checkins = state.checkins || {};
    let streak = 0;
    const d = new Date();
    // 如果今天还没打卡，允许从昨天开始算连续
    let key = getTodayStr(d);
    if (!checkins[key] || (checkins[key].onlineCount === 0 && checkins[key].printedCount === 0)) {
      d.setDate(d.getDate() - 1);
      key = getTodayStr(d);
    }
    while (checkins[key] && (checkins[key].onlineCount > 0 || checkins[key].printedCount > 0)) {
      streak++;
      d.setDate(d.getDate() - 1);
      key = getTodayStr(d);
    }
    return streak;
  }

  /**
   * 阶段元信息（严格遵循小学数学教学进阶顺序：10以内 -> 凑十 -> 20以内进退位 -> 100以内不进退位 -> 100以内两位数进退位）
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
      printTitle: '第4关 · 20以内退位减法专项训练（破十法）',
      tip: '破十法：把十几分成10和几，先用10减，再加上剩下的个位；也可以用「想加算减」！',
      defaultHintMode: 'branch-blank',
    },
    mix20: {
      name: '第5关：20以内进退位混合通关',
      shortName: '20以内混合',
      printTitle: '第5关 · 20以内进位加与退位减综合通关卷',
      tip: '看清加号（+）和减号（−），加法用凑十法，减法用破十法或想加算减！',
      defaultHintMode: 'none',
    },
    within100_basic: {
      name: '第6关：100以内不进位/不退位（23+15）',
      shortName: '100以内基础',
      printTitle: '第6关 · 100以内不进位/不退位加减法训练',
      tip: '相同数位对齐：个位算个位，十位算十位（如 23+15：3+5=8，20+10=30，合起来 38）！',
      defaultHintMode: 'branch-blank',
    },
    carry100: {
      name: '第7关：100以内两位数进位加（15+19）',
      shortName: '两位数进位加',
      printTitle: '第7关 · 100以内两位数进位加法（满十进一）',
      tip: '相同数位对齐，从个位加起，个位满 10 向十位进 1！例如 15+19：5+9=14 写4进1，十位 1+1+1=3，得 34。',
      defaultHintMode: 'branch-blank',
    },
    borrow100: {
      name: '第8关：100以内两位数退位减（34−19）',
      shortName: '两位数退位减',
      printTitle: '第8关 · 100以内两位数退位减法（退一当十）',
      tip: '相同数位对齐，从个位减起，个位不够减向十位借 1 当 10！例如 34−19：14−9=5，十位 2−1=1，得 15。',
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
    STAGE_META,
    loadState,
    saveState,
    getTodayStr,
    analyzeProblem,
    getFactStatus,
    getWeakAndSlowFacts,
    generateProblems,
    recordAnswer,
    recordPrintOrPaperCheckin,
    getStreakDays,
  };
})(window);
