/* ==========================================================================
   comprehensive-hub.js — 数学小飞船 · 儿童端「🧩 综合练习」在线互动闯关
   覆盖一年级上册四大核心模块（数感与钟表 / 图形与空间 / 规律与推理 / 图式与应用），
   内置语音读题、互动九宫格点摆、3D 积木分层拆解透视动画、时钟指针高亮、
   排队画小人图解、等长对比条与「再练一道同款题」举一反三机制。
   ========================================================================== */

(function (global) {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function makeDistinctNumOptions(correct, minVal, maxVal, unit = '') {
    const safeMin = Math.min(minVal, correct);
    const safeMax = Math.max(maxVal, correct, safeMin + 3);
    const set = new Set([correct]);
    const offsets = shuffle([-2, -1, 1, 2, 3, -3]);
    for (const d of offsets) {
      if (set.size >= 4) break;
      const cand = correct + d;
      if (cand >= safeMin && cand <= safeMax) set.add(cand);
    }
    let guard = 0;
    while (set.size < 4 && guard < 40) {
      guard += 1;
      set.add(randInt(safeMin, safeMax));
    }
    for (let v = safeMin; set.size < 4; v += 1) {
      set.add(v);
    }
    return Array.from(set)
      .sort((a, b) => a - b)
      .map((val) => ({
        id: String(val),
        label: unit ? `${val} ${unit}` : String(val),
        correct: val === correct,
      }));
  }

  /* ==================== 四大模块互动题库生成器 ==================== */

  const QUESTION_BUILDERS = {
    // -------------------- 模块 1：数感与钟表 (num) --------------------
    clockRead(diff) {
      const svg = global.ExamSvg;
      const h = randInt(1, 11);
      const nextH = h === 12 ? 1 : h + 1;
      const modePool = diff === 'basic'
        ? ['oclock', 'oclock', 'half']
        : diff === 'standard'
          ? ['oclock', 'half', 'almost']
          : ['half', 'almost', 'plus1'];
      const mode = pick(modePool);

      if (mode === 'oclock') {
        const opts = shuffle([
          { id: `${h}时`, label: `${h} 时`, correct: true },
          { id: `${nextH}时`, label: `${nextH} 时`, correct: false },
          { id: `${h}时半`, label: `${h} 时半`, correct: false },
          { id: `${h === 1 ? 12 : h - 1}时`, label: `${h === 1 ? 12 : h - 1} 时`, correct: false },
        ]);
        return {
          module: 'num',
          kindKey: 'clockRead',
          type: 'choice',
          badge: '🕒 认识钟表',
          prompt: '看看这个小钟表，现在是几时？',
          speakText: '看看这个小钟表，现在是几时？',
          visualHtml: svg.renderClockSVG(h, 0, { size: 136 }),
          options: opts,
          coachVisualHtml: svg.renderClockSVG(h, 0, { size: 136, highlightGuide: true }),
          coachSpec: { tpl: 'clock', mode: 'oclock', h, nextH },
          coachTitle: '看钟表小口诀：短针是时针，长针是分针！',
          coachText: `长长的蓝色分针正指着 12，短短的红色时针正指着 ${h}，所以现在正好是 ${h} 时！`,
        };
      }

      if (mode === 'half') {
        const opts = shuffle([
          { id: `${h}时半`, label: `${h} 时半`, correct: true },
          { id: `${nextH}时半`, label: `${nextH} 时半`, correct: false },
          { id: `${h}时`, label: `${h} 时`, correct: false },
          { id: `${nextH}时`, label: `${nextH} 时`, correct: false },
        ]);
        return {
          module: 'num',
          kindKey: 'clockRead',
          type: 'choice',
          badge: '🕒 认识半时',
          prompt: '仔细看短针和长针，现在是几时半？',
          speakText: '仔细看短针和长针，现在是几时半？',
          visualHtml: svg.renderClockSVG(h, 30, { size: 136 }),
          options: opts,
          coachVisualHtml: svg.renderClockSVG(h, 30, { size: 136, highlightGuide: true }),
          coachSpec: { tpl: 'clock', mode: 'half', h, nextH },
          coachTitle: '半时别看错：看短针“刚刚走过谁”！',
          coachText: `长长的分针指着 6 就是“半时”；短短的红色时针刚走过 ${h}、还没到 ${nextH}，所以是 ${h} 时半！`,
        };
      }

      if (mode === 'almost') {
        const opts = shuffle([
          { id: `快${nextH}时了`, label: `快 ${nextH} 时了`, correct: true },
          { id: `${nextH}时刚过`, label: `${nextH} 时刚过`, correct: false },
          { id: `${h}时半`, label: `${h} 时半`, correct: false },
          { id: `快${h}时了`, label: `快 ${h} 时了`, correct: false },
        ]);
        return {
          module: 'num',
          kindKey: 'clockRead',
          type: 'choice',
          badge: '🕒 钟表观察',
          prompt: '看分针离 12 只差一点点，现在大约是什么时间？',
          speakText: '看分针离12只差一点点，现在大约是什么时间？',
          visualHtml: svg.renderClockSVG(h, 55, { size: 136 }),
          options: opts,
          coachVisualHtml: svg.renderClockSVG(h, 55, { size: 136, highlightGuide: true }),
          coachSpec: { tpl: 'clock', mode: 'almost', h, nextH },
          coachTitle: '差一点到 12 是“快几时了”！',
          coachText: `长针快走到 12（还没超过 12），短针快指到 ${nextH}，所以是“快 ${nextH} 时了”！`,
        };
      }

      // plus1：过1小时是几时
      const opts = shuffle([
        { id: `${nextH}时`, label: `${nextH} 时`, correct: true },
        { id: `${h}时`, label: `${h} 时`, correct: false },
        { id: `${nextH === 12 ? 1 : nextH + 1}时`, label: `${nextH === 12 ? 1 : nextH + 1} 时`, correct: false },
        { id: `${h === 1 ? 12 : h - 1}时`, label: `${h === 1 ? 12 : h - 1} 时`, correct: false },
      ]);
      return {
        module: 'num',
        kindKey: 'clockRead',
        type: 'choice',
        badge: '🕒 时间推算',
        prompt: '先认出钟面上的时间：再过 1 小时是几时？',
        speakText: '先认出钟面上的时间，再过1小时是几时？',
        visualHtml: svg.renderClockSVG(h, 0, { size: 136 }),
        options: opts,
        coachVisualHtml: svg.renderClockSVG(nextH, 0, { size: 136, highlightGuide: true }),
        coachSpec: { tpl: 'clock', mode: 'plus1', h, nextH },
        coachTitle: '过 1 小时，时针顺时针多走 1 大格！',
        coachText: `现在钟面上是 ${h} 时，再过 1 小时就是 ${h} + 1 = ${nextH} 时！`,
      };
    },

    abacusOrSticks(diff) {
      const svg = global.ExamSvg;
      const useAbacus = pick([true, false]);
      const n = useAbacus
        ? (diff === 'basic' ? pick([10, 12, 14, 15, 16]) : pick([10, 20, 11, 13, 17, 19]))
        : randInt(11, 19);
      const tens = Math.floor(n / 10);
      const ones = n % 10;
      const traps = new Set([n]);
      if (ones === 0) traps.add(tens); // 10 -> 1, 20 -> 2 经典漏0陷阱！
      if (ones !== tens && ones * 10 + tens <= 30 && ones > 0) traps.add(ones * 10 + tens);
      if (n + 1 <= 20) traps.add(n + 1);
      if (n - 1 >= 1) traps.add(n - 1);
      while (traps.size < 4) traps.add(randInt(10, 20));
      const opts = Array.from(traps).slice(0, 4).sort((a, b) => a - b).map((v) => ({
        id: String(v),
        label: String(v),
        correct: v === n,
      }));
      return {
        module: 'num',
        kindKey: 'abacusOrSticks',
        type: 'choice',
        badge: useAbacus ? '🧮 计数器写数' : '🪵 小棒认数',
        prompt: useAbacus ? '看计数器上的珠子，它表示的数是几？' : '数一数，一共有多少根小棒？',
        speakText: useAbacus ? '看计数器上的珠子，它表示的数是几？' : '数一数，一共有多少根小棒？',
        visualHtml: useAbacus ? `<div class="comp-scale-art">${svg.renderAbacusSVG(n)}</div>` : `<div class="comp-scale-art">${svg.renderSticksSVG(n)}</div>`,
        options: opts,
        coachSpec: { tpl: 'placeval', useAbacus, n, tens, ones },
        coachTitle: useAbacus ? '记住：个位没有珠子，一定要写 0 占位！' : '一捆小棒正好是 10 根，不用一根根数！',
        coachText: useAbacus
          ? `十位上有 ${tens} 颗珠子表示 ${tens * 10}，个位上有 ${ones} 颗珠子表示 ${ones}，合起来写作 ${n}！`
          : `左边 ${tens} 捆是 ${tens * 10} 根，右边散着 ${ones} 根，${tens * 10} + ${ones} = ${n} 根！`,
      };
    },

    compareRows(diff) {
      const svg = global.ExamSvg;
      const pair = pick([
        { topName: '星星', botName: '苹果', topIcon: 'star', botIcon: 'apple' },
        { topName: '小旗', botName: '小花', topIcon: 'flag', botIcon: 'flower' },
      ]);
      const a = randInt(5, diff === 'basic' ? 8 : 10);
      let b = randInt(3, diff === 'basic' ? 8 : 10);
      while (Math.abs(a - b) < 2) b = randInt(3, 9);
      const moreName = a > b ? pair.topName : pair.botName;
      const lessName = a > b ? pair.botName : pair.topName;
      const diffVal = Math.abs(a - b);
      const askAdd = diff === 'advanced' && pick([true, false]);
      const prompt = askAdd
        ? `${lessName}再添上几个，就和${moreName}同样多？`
        : `${moreName}比${lessName}多几个？`;
      return {
        module: 'num',
        kindKey: 'compareRows',
        type: 'choice',
        badge: '⚖️ 比多少',
        prompt,
        speakText: prompt,
        visualHtml: svg.renderCompareRowsSVG({ ...pair, topCount: a, botCount: b, showMatchLines: false }),
        options: makeDistinctNumOptions(diffVal, 1, 9, '个'),
        coachVisualHtml: svg.renderCompareRowsSVG({ ...pair, topCount: a, botCount: b, showMatchLines: true }),
        coachSpec: { tpl: 'compare', topName: pair.topName, botName: pair.botName, a, b, diffVal, askAdd },
        coachTitle: '一一对应连连看，多出来的装进框！',
        coachText: `用虚线把上下对齐配对，${pair.topName}有 ${a} 个，${pair.botName}有 ${b} 个，多出来框里的部分就是 ${Math.max(a, b)} − ${Math.min(a, b)} = ${diffVal} 个！`,
      };
    },

    maxFillBlank(diff) {
      const a = diff === 'basic' ? randInt(2, 5) : randInt(4, 8);
      const lim = diff === 'basic' ? randInt(a + 3, 10) : randInt(12, 17);
      const ans = lim - a - 1;
      const prompt = `（　）+ ${a} < ${lim}，括号里【最大】能填几？`;
      return {
        module: 'num',
        kindKey: 'maxFillBlank',
        type: 'choice',
        badge: '🎯 最大能填几',
        prompt,
        speakText: `括号加 ${a} 小于 ${lim}，括号里最大能填几？`,
        visualHtml: `<div class="comp-big-eq"><span class="comp-eq-blank">?</span> + ${a} &lt; ${lim}</div>`,
        options: makeDistinctNumOptions(ans, 0, 15),
        coachSpec: { tpl: 'maxfill', a, lim, ans },
        coachTitle: '两步秒杀「最大能填几」：先变等号，再减 1！',
        coachText: `第 1 步先想「几 + ${a} = ${lim}」？是 ${lim - a}；第 2 步因为左边要【小于】${lim}，所以最大只能比 ${lim - a} 少 1，就是 ${lim - a} − 1 = ${ans}！`,
      };
    },

    coinCount(diff) {
      // 太空小商店：认识人民币元角凑钱与找零（一年级生活数学核心高频题！）
      const renderMoneyRow = (bills, ones, jiao5) => {
        const parts = [];
        bills.forEach((v) => {
          const cls = v === 10 ? 'is-bill10' : 'is-bill5';
          parts.push(`<span class="comp-money-bill ${cls}">¥${v}元</span>`);
        });
        for (let i = 0; i < ones; i++) parts.push('<span class="comp-money-coin is-yuan">1元</span>');
        for (let i = 0; i < jiao5; i++) parts.push('<span class="comp-money-coin is-jiao">5角</span>');
        return `<div class="comp-money-stage">${parts.join('')}</div>`;
      };

      if (diff === 'advanced' && pick([true, false])) {
        const pay = 20;
        const price = randInt(11, 17);
        const change = pay - price;
        const item = pick(['火箭贴纸', '恐龙模型', '星空绘本', '积木盲盒']);
        const prompt = `太空商店里 1 个「${item}」卖 ${price} 元，付了 1 张 ${pay} 元纸币，应找回多少元？`;
        return {
          module: 'num',
          kindKey: 'coinCount',
          type: 'choice',
          badge: '💰 太空商店找零',
          prompt,
          speakText: prompt,
          visualHtml: `<div class="comp-money-stage"><span class="comp-money-bill is-bill20">付 ¥${pay}元</span><span class="comp-money-tag">🏷️ 标价 ${price}元</span></div>`,
          options: makeDistinctNumOptions(change, 1, 12, '元'),
          coachSpec: { tpl: 'coin', mode: 'change', pay, price, change },
          coachTitle: '买东西算找零：付的钱 − 标价 = 找回的钱！',
          coachText: `付了 ${pay} 元，花掉 ${price} 元，应找回 ${pay} − ${price} = ${change} 元！`,
        };
      }

      const useJiao = diff !== 'basic' && pick([true, false]);
      const bills = diff === 'basic'
        ? [5]
        : pick([[10, 5], [10], [5, 5]]);
      const ones = randInt(1, 3);
      const jiao5 = useJiao ? 2 : 0;
      const total = bills.reduce((s, v) => s + v, 0) + ones + Math.floor(jiao5 / 2);
      const prompt = useJiao
        ? '数一数太空钱包里的钱（注意：2 枚 5 角 = 1 元），一共有多少元？'
        : '数一数太空钱包里的纸币和硬币，一共有多少元？';
      return {
        module: 'num',
        kindKey: 'coinCount',
        type: 'choice',
        badge: '💰 认识元角凑钱',
        prompt,
        speakText: prompt,
        visualHtml: renderMoneyRow(bills, ones, jiao5),
        options: makeDistinctNumOptions(total, Math.max(4, total - 3), total + 3, '元'),
        coachSpec: { tpl: 'coin', mode: 'sum', bills, ones, jiao5, total },
        coachTitle: useJiao ? '2 枚 5 角刚好凑成 1 元，先算大纸币！' : '数钱小诀窍：先算大面额纸币，再加硬币！',
        coachText: `纸币加起来 ${bills.reduce((s, v) => s + v, 0)} 元，硬币合起来 ${ones + Math.floor(jiao5 / 2)} 元，一共 ${total} 元！`,
      };
    },

    // -------------------- 模块 2：图形与空间 (space) --------------------
    cubeCount(diff) {
      const svg = global.ExamSvg;
      const piles = global.ExamEngine.CUBE_PILES;
      const pool = diff === 'basic'
        ? [piles.p4_a, piles.p5_step, piles.p5_sq]
        : diff === 'standard'
          ? [piles.p5_step, piles.p5_sq, piles.p6_two, piles.p6_tower]
          : [piles.p6_two, piles.p6_tower, piles.p7_stairs, piles.p8_tower, piles.p9_stairs];
      const pile = pick(pool);
      const ans = pile.count;
      return {
        module: 'space',
        kindKey: 'cubeCount',
        type: 'choice',
        badge: '🧱 3D 积木计数',
        prompt: '仔细数一数，这堆积木一共用了几个小正方体？（别漏掉压在底下的哦！）',
        speakText: '仔细数一数，这堆积木一共用了几个小正方体？别漏掉压在底下的哦！',
        visualHtml: svg.renderCubePileInteractiveSVG(pile.voxels, 22, { explode: false }),
        options: makeDistinctNumOptions(ans, Math.max(3, ans - 2), ans + 2, '个'),
        interactiveCubeVoxels: pile.voxels,
        coachVisualHtml: svg.renderCubePileInteractiveSVG(pile.voxels, 20, { explode: true, showLayerCount: true }),
        coachSpec: { tpl: 'voxel', mode: 'count', voxels: pile.voxels, desc: pile.desc, count: ans },
        coachTitle: '积木数数秘籍：分层数，上层下面一定压着一块！',
        coachText: `${pile.desc}。点开上面的「分层拆开看」，红橙色标着“藏!”的就是平时容易漏掉的底层支撑方块！`,
      };
    },

    cubeMissing(diff) {
      const svg = global.ExamSvg;
      const piles = global.ExamEngine.CUBE_PILES;
      const pile = pick([piles.p5_sq, piles.p6_two, piles.p7_almost8]);
      const need = pile.missingFor8;
      return {
        module: 'space',
        kindKey: 'cubeMissing',
        type: 'choice',
        badge: '🧱 拼大正方体',
        prompt: '要拼成一个较大的正方体，这堆积木【至少还需要再添】几个小正方体？',
        speakText: '要拼成一个较大的正方体，这堆积木至少还需要再添几个小正方体？',
        visualHtml: svg.renderCubePileInteractiveSVG(pile.voxels, 22, { explode: false }),
        options: makeDistinctNumOptions(need, 1, 5, '个'),
        interactiveCubeVoxels: pile.voxels,
        coachVisualHtml: svg.renderCubePileInteractiveSVG(pile.voxels, 20, { explode: true, showLayerCount: true }),
        coachSpec: { tpl: 'voxel', mode: 'missing', voxels: pile.voxels, desc: pile.desc, count: pile.count, need },
        coachTitle: '拼大正方体口诀：底层 4 块 + 上层 4 块 = 一共 8 块！',
        coachText: `图中现在已经有 ${pile.count} 块（${pile.desc}），离拼满 8 块还差 8 − ${pile.count} = ${need} 块！`,
      };
    },

    grid3x3Tap(diff) {
      // 互动九宫格：孩子直接点击 3×3 网格放置目标图形！
      const scenarios = [
        {
          given: { '1,1': '☆', '1,0': '△' },
          targetSym: '□',
          targetCell: '2,0',
          refCell: '1,0',
          refSym: '△',
          arrowDir: 'down',
          directPrompt: '请点击正确格子，在 △ 的【下面】放上 □！',
          reversePrompt: '请点击正确格子放上 □：要求「△ 在 □ 的上面」！',
          reverseTranslate: '反过来说：「△ 在 □ 的上面」就是「□ 在 △ 的【下面】」！',
        },
        {
          given: { '1,1': '☆', '1,2': '○' },
          targetSym: '◇',
          targetCell: '0,2',
          refCell: '1,2',
          refSym: '○',
          arrowDir: 'up',
          directPrompt: '请点击正确格子，在 ○ 的【上面】放上 ◇！',
          reversePrompt: '请点击正确格子放上 ◇：要求「○ 在 ◇ 的下面」！',
          reverseTranslate: '反过来说：「○ 在 ◇ 的下面」就是「◇ 在 ○ 的【上面】」！',
        },
        {
          given: { '1,1': '☆', '0,1': '△' },
          targetSym: '□',
          targetCell: '0,0',
          refCell: '0,1',
          refSym: '△',
          arrowDir: 'left',
          directPrompt: '请点击正确格子，在 △ 的【左边】放上 □！',
          reversePrompt: '请点击正确格子放上 □：要求「△ 在 □ 的右边」！',
          reverseTranslate: '反过来说：「△ 在 □ 的右边」就是「□ 在 △ 的【左边】」！',
        },
        {
          given: { '1,1': '☆', '2,1': '○' },
          targetSym: '◇',
          targetCell: '2,2',
          refCell: '2,1',
          refSym: '○',
          arrowDir: 'right',
          directPrompt: '请点击正确格子，在 ○ 的【右边】放上 ◇！',
          reversePrompt: '请点击正确格子放上 ◇：要求「○ 在 ◇ 的左边」！',
          reverseTranslate: '反过来说：「○ 在 ◇ 的左边」就是「◇ 在 ○ 的【右边】」！',
        },
      ];
      const sc = pick(scenarios);
      const useReverse = diff !== 'basic';
      const prompt = useReverse ? sc.reversePrompt : sc.directPrompt;
      return {
        module: 'space',
        kindKey: 'grid3x3Tap',
        type: 'grid-place',
        badge: '🧭 九宫格方位',
        prompt,
        speakText: prompt,
        gridGiven: sc.given,
        targetSym: sc.targetSym,
        targetCell: sc.targetCell,
        refCell: sc.refCell,
        coachSpec: {
          tpl: 'gridpath',
          given: sc.given,
          refCell: sc.refCell,
          refSym: sc.refSym,
          targetCell: sc.targetCell,
          targetSym: sc.targetSym,
          arrowDir: sc.arrowDir,
          useReverse,
          reverseHint: sc.reverseTranslate.replace('反过来说：', '').slice(0, 16),
        },
        coachTitle: useReverse ? '读懂反向方位小魔法：交换主角和方向！' : '找准参考图形，再看上下左右！',
        coachText: useReverse
          ? `${sc.reverseTranslate} 先找到 ${sc.refSym}，再点亮它旁边闪烁的绿色格子！`
          : `先在九宫格里找到 ${sc.refSym}，再点击闪烁提示的格子放入 ${sc.targetSym}！`,
      };
    },

    solidFeature() {
      const svg = global.ExamSvg;
      const mode = pick(['fold4', 'roll0', 'stamp-circle', 'stable']);
      if (mode === 'fold4') {
        const opts = shuffle([
          { id: 'cuboid-v', html: svg.renderSolidSVG('cuboid-v', 48), label: '长方体', correct: true },
          { id: 'cylinder-v', html: svg.renderSolidSVG('cylinder-v', 48), label: '圆柱', correct: false },
          { id: 'sphere', html: svg.renderSolidSVG('sphere', 46), label: '球', correct: false },
        ]);
        return {
          module: 'space',
          kindKey: 'solidFeature',
          type: 'choice',
          badge: '📦 折纸空间想象',
          prompt: '把这张沿虚线折出 4 格的长方形纸围起来，可以围成什么形状？',
          speakText: '把这张沿虚线折出4格的长方形纸围起来，可以围成什么形状？',
          visualHtml: `<div class="comp-scale-art">${svg.renderPaperFoldDiagram('fold4')}</div>`,
          options: opts,
          coachSpec: { tpl: 'solidfeat', mode: 'fold4' },
          coachTitle: '数一数有几个长方形面！',
          coachText: '折痕把纸分成 4 个平平的长方形侧面，围起来有 4 条直直的棱，所以是竖立的长方体！',
        };
      }
      if (mode === 'roll0') {
        const opts = shuffle([
          { id: 'cylinder-v', html: svg.renderSolidSVG('cylinder-v', 48), label: '圆柱', correct: true },
          { id: 'cuboid-v', html: svg.renderSolidSVG('cuboid-v', 48), label: '长方体', correct: false },
          { id: 'cube', html: svg.renderSolidSVG('cube', 46), label: '正方体', correct: false },
        ]);
        return {
          module: 'space',
          kindKey: 'solidFeature',
          type: 'choice',
          badge: '📦 卷纸空间想象',
          prompt: '把一张纸不折棱角、平滑地卷成一圈，会变成什么形状？',
          speakText: '把一张纸不折棱角、平滑地卷成一圈，会变成什么形状？',
          visualHtml: `<div class="comp-scale-art">${svg.renderPaperFoldDiagram('roll0')}</div>`,
          options: opts,
          coachSpec: { tpl: 'solidfeat', mode: 'roll0' },
          coachTitle: '没有折痕就没有尖尖的棱！',
          coachText: '平滑卷起来形成弯弯的曲面，上下两头都是圆圆的，这就是圆柱！',
        };
      }
      if (mode === 'stamp-circle') {
        const opts = shuffle([
          { id: 'cylinder-v', html: svg.renderSolidSVG('cylinder-v', 48), label: '圆柱', correct: true },
          { id: 'cube', html: svg.renderSolidSVG('cube', 46), label: '正方体', correct: false },
          { id: 'sphere', html: svg.renderSolidSVG('sphere', 46), label: '球', correct: false },
        ]);
        return {
          module: 'space',
          kindKey: 'solidFeature',
          type: 'choice',
          badge: '🎨 立体印平面',
          prompt: '想在纸上印出一个圆圆的 ○，应该选下面哪个立体图形？',
          speakText: '想在纸上印出一个圆圆的圆形，应该选下面哪个立体图形？',
          visualHtml: svg.renderFlatShapeSVG('circle', 48),
          options: opts,
          coachSpec: { tpl: 'solidfeat', mode: 'stamp-circle' },
          coachTitle: '球虽然圆，但没有平平的底面印不出来哦！',
          coachText: '只有圆柱上下两头有平平的圆形底面，沾上印泥一按就能印出完美的圆形！',
        };
      }
      const opts = shuffle([
        { id: 'stable', html: svg.renderStackStabilitySVG('stable'), label: '长方体在下', correct: true },
        { id: 'sphere', html: svg.renderStackStabilitySVG('sphere-bottom'), label: '球在下', correct: false },
        { id: 'cyl', html: svg.renderStackStabilitySVG('cyl-roll'), label: '横圆柱在下', correct: false },
      ]);
      return {
        module: 'space',
        kindKey: 'solidFeature',
        type: 'choice',
        badge: '🏗️ 积木搭得稳',
        prompt: '下面哪一组积木搭得最稳，不容易滚倒？',
        speakText: '下面哪一组积木搭得最稳，不容易滚倒？',
        visualHtml: '',
        options: opts,
        coachSpec: { tpl: 'solidfeat', mode: 'stable' },
        coachTitle: '平平的面贴平平的面才最稳！',
        coachText: '球到处乱滚，横着放的圆柱也会咕噜噜滚走；只有长方体和正方体的平面贴合最稳！',
      };
    },

    flatCountPic() {
      const svg = global.ExamSvg;
      const theme = pick(['house', 'rocket', 'train']);
      const comp = svg.renderCompositeFlatSVG(theme, 148);
      const shapeChoices = [
        { key: 'triangle', name: '三角形' },
        { key: 'circle', name: '圆形' },
        { key: 'rect', name: '长方形' },
      ];
      const target = pick(shapeChoices);
      const ans = comp.counts[target.key];
      return {
        module: 'space',
        kindKey: 'flatCountPic',
        type: 'choice',
        badge: '🔺 数平面图形',
        prompt: `数一数这幅“${comp.name}”图里，一共有几个【${target.name}】？`,
        speakText: `数一数这幅${comp.name}图里，一共有几个${target.name}？`,
        visualHtml: comp.svg,
        options: makeDistinctNumOptions(ans, 1, 5, '个'),
        coachSpec: { tpl: 'spotlight', theme, name: comp.name, targetKey: target.key, targetName: target.name, ans },
        coachTitle: '按从上到下的顺序指着数，不重不漏！',
        coachText: `仔细看${comp.name}里的蓝色三角形、绿色长方形、黄色正方形和红色圆形，数出来${target.name}正好有 ${ans} 个！`,
      };
    },

    // -------------------- 模块 3：规律与推理 (logic) --------------------
    solidSeq(diff) {
      const svg = global.ExamSvg;
      const names = { 'cuboid-h': '长方体', cube: '正方体', 'cylinder-h': '圆柱', sphere: '球' };
      const pool = shuffle(['cuboid-h', 'cube', 'cylinder-h', 'sphere']).slice(0, 3);
      const unit = diff === 'basic' ? [pool[0], pool[1]] : [pool[0], pool[1], pool[2]];
      const shownLen = diff === 'basic' ? 6 : 8;
      const ask2nd = diff === 'advanced';
      const seq = Array.from({ length: shownLen }, (_, i) => unit[i % unit.length]);
      const ansType = unit[(shownLen + (ask2nd ? 1 : 0)) % unit.length];
      const opts = shuffle(pool).map((t) => ({
        id: t,
        html: svg.renderSolidSVG(t, 44),
        label: names[t],
        correct: t === ansType,
      }));
      const groupedCoach = `<div class="comp-group-coach">${
        Array.from({ length: Math.ceil(shownLen / unit.length) }, (_, g) => {
          const slice = seq.slice(g * unit.length, (g + 1) * unit.length);
          return `<span class="comp-grp-box">${slice.map((t) => svg.renderSolidSVG(t, 28)).join('')}</span>`;
        }).join('')
      }</div>`;
      const prompt = ask2nd
        ? '按图形规律接着往后摆，后面【第 2 个】应该摆什么？'
        : '按照图形的排列规律接着往后摆，下一个应该摆什么？';
      return {
        module: 'logic',
        kindKey: 'solidSeq',
        type: 'choice',
        badge: '🔁 图形周期规律',
        prompt,
        speakText: prompt,
        visualHtml: `<div class="comp-seq-row">${seq.map((t) => svg.renderSolidSVG(t, 36)).join('')}<span class="comp-seq-q">?</span></div>`,
        options: opts,
        coachVisualHtml: groupedCoach,
        coachSpec: { tpl: 'seq', seq, unit, names, ansType, ask2nd },
        coachTitle: '找规律绝招：把重复出现的一组框起来！',
        coachText: `每 ${unit.length} 个为一组（${unit.map((t) => names[t]).join('、')}）不断重复，按组往下接，答案是 ${names[ansType]}！`,
      };
    },

    equalReverse(diff) {
      const svg = global.ExamSvg;
      const kids = shuffle(['小军', '小红', '小华', '乐乐', '天天', '朵朵']).slice(0, 3);
      const it = pick([
        { thing: '饼干', unit: '块' },
        { thing: '草莓', unit: '颗' },
        { thing: '糖果', unit: '颗' },
      ]);
      const nums = shuffle([2, 3, 4, 5, 6, 7]).slice(0, 3);
      const isRemainMode = diff === 'advanced' && pick([true, false]);
      const askMost = diff === 'basic' ? true : pick([true, false]);
      const targetVal = askMost ? Math.min(...nums) : Math.max(...nums);
      const winner = kids[nums.indexOf(targetVal)];

      const prompt = isRemainMode
        ? `3 名同学分到【同样多】的${it.thing}，谁吃得${askMost ? '最多' : '最少'}？`
        : `3 名同学分到【同样多】的${it.thing}，谁剩下的${it.thing}${askMost ? '最多' : '最少'}？`;
      const opts = kids.map((name, i) => ({
        id: name,
        html: svg.renderKidSpeechSVG(i, isRemainMode ? `我还剩${nums[i]}${it.unit}。` : `我吃了${nums[i]}${it.unit}。`),
        label: name,
        correct: nums[i] === targetVal,
      }));
      const coachBar = svg.renderEqualBarCoachingSVG({
        isRemainMode,
        items: kids.map((name, i) => ({ name, used: nums[i] })),
      });
      return {
        module: 'logic',
        kindKey: 'equalReverse',
        type: 'choice',
        badge: '🍪 同样多反推',
        prompt,
        speakText: `${prompt}${kids.map((n, i) => `${n}说${isRemainMode ? '我还剩' : '我吃了'}${nums[i]}${it.unit}`).join('，')}`,
        visualHtml: '',
        options: opts,
        coachVisualHtml: coachBar,
        coachSpec: { tpl: 'eqbar', kids, nums, thing: it.thing, unit: it.unit, isRemainMode, askMost, targetVal, winner },
        coachTitle: '画 3 根同样长的条条，一眼就看懂！',
        coachText: isRemainMode
          ? `原本同样多，剩下的越${askMost ? '少' : '多'}说明吃得越${askMost ? '多' : '少'}！${winner}只剩 ${targetVal} ${it.unit}，所以是 ${winner}！`
          : `原本同样多，吃得越${askMost ? '少' : '多'}，绿色剩下的部分就越${askMost ? '长' : '短'}！${winner}吃了 ${targetVal} ${it.unit}，所以选 ${winner}！`,
      };
    },

    scaleWeight() {
      const svg = global.ExamSvg;
      const items = shuffle(['西瓜', '菠萝', '苹果', '梨子', '芒果']).slice(0, 3);
      const askLight = pick([true, false]);
      const s1 = svg.renderScaleBalanceSVG({ leftLabel: items[0], rightLabel: items[1], tilt: 'left', width: 158 });
      const s2 = svg.renderScaleBalanceSVG({ leftLabel: items[2], rightLabel: items[1], tilt: 'right', width: 158 });
      const ans = askLight ? items[2] : items[0];
      const opts = shuffle(items).map((name) => ({ id: name, label: name, correct: name === ans }));
      const prompt = `看这两台跷跷板，三种水果里哪一个最【${askLight ? '轻' : '重'}】？`;
      return {
        module: 'logic',
        kindKey: 'scaleWeight',
        type: 'choice',
        badge: '⚖️ 天平轻重推理',
        prompt,
        speakText: prompt,
        visualHtml: `<div class="comp-scale-pair">${s1}${s2}</div>`,
        options: opts,
        coachSpec: { tpl: 'scale', items, askLight, ans },
        coachTitle: '跷跷板口诀：沉下去的重，翘起来的轻！',
        coachText: `左边图看出 ${items[0]} 比 ${items[1]} 重，右边图看出 ${items[1]} 比 ${items[2]} 重。排排队：${items[0]} > ${items[1]} > ${items[2]}，所以最${askLight ? '轻' : '重'}的是 ${ans}！`,
      };
    },

    dotPattern(diff) {
      const svg = global.ExamSvg;
      const pat = pick(diff === 'basic' ? ['stairs2', 'lshape'] : diff === 'standard' ? ['triangle', 'lshape'] : ['triangle', 'square']);
      const meta = {
        stairs2: { ans: 8, rule: '每次多画 2 个点：2 → 4 → 6 → 8！' },
        lshape: { ans: 7, rule: 'L 形每次多 2 个点：1 → 3 → 5 → 7！' },
        triangle: { ans: 10, rule: '三角形点阵每次在最下面多画一排：1 → 3(+2) → 6(+3) → 10(+4)！' },
        square: { ans: 16, rule: '正方形点阵：1×1=1、2×2=4、3×3=9，第 4 个是 4×4=16 个点！' },
      }[pat];
      return {
        module: 'logic',
        kindKey: 'dotPattern',
        type: 'choice',
        badge: '⚫ 点阵找规律',
        prompt: '观察前面 3 幅黑点的规律，第 4 个方框里应该画多少个黑点？',
        speakText: '观察前面3幅黑点的规律，第4个方框里应该画多少个黑点？',
        visualHtml: svg.renderDotPatternSVG(pat, false),
        options: makeDistinctNumOptions(meta.ans, Math.max(4, meta.ans - 3), meta.ans + 3, '个'),
        coachVisualHtml: svg.renderDotPatternSVG(pat, true),
        coachSpec: { tpl: 'dotpat', pat, ans: meta.ans, rule: meta.rule },
        coachTitle: '看每次多了几个点！',
        coachText: meta.rule,
      };
    },

    // -------------------- 模块 4：图式与应用 (apply) --------------------
    bracePict(diff) {
      const svg = global.ExamSvg;
      const mode = pick(['find-part', 'find-part', 'find-total']);
      const left = randInt(4, diff === 'basic' ? 6 : 9);
      const right = randInt(3, diff === 'basic' ? 5 : 8);
      const total = left + right;
      const rightEq = mode === 'find-part' ? `${total} − ${right} = ${left}` : `${left} + ${right} = ${total}`;
      const traps = mode === 'find-part'
        ? [`${total} + ${right} = ${total + right}`, `${total} − ${right} = ${left + 1}`, `${right} + ${left} = ${total}`]
        : [`${total} − ${right} = ${left}`, `${left} − ${right >= left ? 1 : right} = ${Math.max(1, left - (right >= left ? 1 : right))}`, `${left} + ${right} = ${total - 1}`];
      const opts = shuffle([
        { id: rightEq, label: rightEq, correct: true },
        ...traps.slice(0, 3).map((t) => ({ id: t, label: t, correct: false })),
      ]);
      const prompt = '看大括号和“？”的位置，下面哪道算式是正确的？';
      return {
        module: 'apply',
        kindKey: 'bracePict',
        type: 'choice',
        badge: '❓ 大括号看图列式',
        prompt,
        speakText: prompt,
        visualHtml: `<div class="comp-scale-art">${svg.renderBracePictSVG({ mode, left, right, total, unit: '个', pictType: 'apple' })}</div>`,
        options: opts,
        coachSpec: { tpl: 'brace', mode, left, right, total },
        coachTitle: '大括号绝招：问号在上用减法，问号在下用加法！',
        coachText: mode === 'find-part'
          ? `大括号下面已经告诉我们一共有 ${total} 个，问号藏在上面的盒子里（求部分），用减法：${total} − ${right} = ${left}！`
          : `左边 ${left} 个、右边 ${right} 个，问号在大括号最下面（求一共多少），合起来用加法：${left} + ${right} = ${total}！`,
      };
    },

    onePicThreeEq(diff) {
      const svg = global.ExamSvg;
      let a = randInt(3, diff === 'basic' ? 5 : 8);
      let b = randInt(2, diff === 'basic' ? 5 : 8);
      if (a === b) b = a + 1;
      const sum = a + b;
      const askMissing = pick([true, false]);

      if (askMissing) {
        const prompt = `看图写「一图三式」（1加2减）：已经写了 ${a}+${b}=${sum} 和 ${sum}−${a}=${b}，还缺哪一道？`;
        const ans = `${sum} − ${b} = ${a}`;
        const opts = shuffle([
          { id: ans, label: ans, correct: true },
          { id: `${b}+${a}=${sum}`, label: `${b} + ${a} = ${sum}`, correct: false },
          { id: `${sum}+${a}`, label: `${sum} + ${a} = ${sum + a}`, correct: false },
          { id: `${a}-${b}`, label: `${Math.max(a, b)} − ${Math.min(a, b)} = ${Math.abs(a - b)}`, correct: false },
        ]);
        return {
          module: 'apply',
          kindKey: 'onePicThreeEq',
          type: 'choice',
          badge: '✨ 一图三式专练',
          prompt,
          speakText: prompt,
          visualHtml: `<div class="comp-scale-art">${svg.renderGroupPictSVG([a, b], pick(['star', 'flower', 'apple']))}</div>`,
          options: opts,
          coachSpec: { tpl: 'threeeq', a, b, sum, askMissing: true },
          coachTitle: '老师划重点：一图三式只写 1 道加法 + 2 道减法！',
          coachText: `因为 ${a}+${b} 和 ${b}+${a} 意思一样，一图三式不再重复写第二道加法，而是写两道减法：${sum}−${a}=${b} 和 ${sum}−${b}=${a}！`,
        };
      }

      const prompt = '看图写「一图三式」，下面哪一道算式【不应该】写进去？';
      const badEq = `${b} + ${a} = ${sum}`;
      const opts = shuffle([
        { id: badEq, label: `第二道加法：${badEq}`, correct: true },
        { id: 'add1', label: `加法：${a} + ${b} = ${sum}`, correct: false },
        { id: 'sub1', label: `减法：${sum} − ${a} = ${b}`, correct: false },
        { id: 'sub2', label: `减法：${sum} − ${b} = ${a}`, correct: false },
      ]);
      return {
        module: 'apply',
        kindKey: 'onePicThreeEq',
        type: 'choice',
        badge: '✨ 一图三式排雷',
        prompt,
        speakText: prompt,
        visualHtml: `<div class="comp-scale-art">${svg.renderGroupPictSVG([a, b], pick(['star', 'flower', 'apple']))}</div>`,
        options: opts,
        coachSpec: { tpl: 'threeeq', a, b, sum, askMissing: false },
        coachTitle: '记牢：1 道加法 + 2 道减法 = 一图三式！',
        coachText: `两道加法意思完全相同，所以一图三式只要 1 道加法（${a}+${b}=${sum}）配 2 道意义不同的减法（${sum}−${a}=${b}、${sum}−${b}=${a}）！`,
      };
    },

    queueStory(diff) {
      const svg = global.ExamSvg;
      const kid = pick(['乐乐', '朵朵', '天天', '小优']);
      const mode = diff === 'basic'
        ? 'front-back'
        : diff === 'standard'
          ? pick(['front-back', 'between'])
          : pick(['front-back', 'overlap', 'between']);

      if (mode === 'front-back') {
        const a = randInt(3, 6);
        const b = randInt(3, 6);
        const ans = a + b + 1;
        const prompt = `小朋友排成一队做操，${kid}的前面有 ${a} 人，后面有 ${b} 人。这一队一共有多少人？`;
        return {
          module: 'apply',
          kindKey: 'queueStory',
          type: 'choice',
          badge: '🚶 排队问题',
          prompt,
          speakText: prompt,
          visualHtml: '',
          options: makeDistinctNumOptions(ans, Math.max(4, ans - 2), ans + 2, '人'),
          coachVisualHtml: svg.renderQueueVisualSVG({ mode: 'front-back', a, b, kidName: kid }),
          coachSpec: { tpl: 'queue', mode: 'front-back', a, b, kid, ans },
          coachTitle: '画小人图一眼秒懂：别忘了加上自己（+1）！',
          coachText: `前面有 ${a} 人，后面有 ${b} 人，还要加上中间的${kid}自己这 1 人：${a} + ${b} + 1 = ${ans} 人！`,
        };
      }

      if (mode === 'overlap') {
        const a = randInt(4, 7);
        const b = randInt(4, 7);
        const ans = a + b - 1;
        const prompt = `同学们排成一排，从前往后数${kid}排第 ${a}，从后往前数${kid}排第 ${b}。这一排一共有多少人？`;
        return {
          module: 'apply',
          kindKey: 'queueStory',
          type: 'choice',
          badge: '🚶 排队重叠',
          prompt,
          speakText: prompt,
          visualHtml: '',
          options: makeDistinctNumOptions(ans, Math.max(4, ans - 2), ans + 2, '人'),
          coachVisualHtml: svg.renderQueueVisualSVG({ mode: 'overlap', a, b, kidName: kid }),
          coachSpec: { tpl: 'queue', mode: 'overlap', a, b, kid, ans },
          coachTitle: '画图看重叠：自己被数了 2 次，要减 1！',
          coachText: `从前数到${kid}有 ${a} 人，从后数到${kid}有 ${b} 人，${kid}（★）被重复数了一次，所以 ${a} + ${b} − 1 = ${ans} 人！`,
        };
      }

      const a = randInt(3, 6);
      const b = randInt(a + 3, a + 6);
      const ans = b - a - 1;
      const prompt = `小朋友排队领奖，${kid}排第 ${a}，好朋友排第 ${b}。他们【之间】有几名小朋友？`;
      return {
        module: 'apply',
        kindKey: 'queueStory',
        type: 'choice',
        badge: '🚶 排队求之间',
        prompt,
        speakText: prompt,
        visualHtml: '',
        options: makeDistinctNumOptions(ans, 1, 8, '名'),
        coachVisualHtml: svg.renderQueueVisualSVG({ mode: 'between', a, b, kidName: kid }),
        coachSpec: { tpl: 'queue', mode: 'between', a, b, kid, ans },
        coachTitle: '“之间”不算两头，画出编号直接数！',
        coachText: `第 ${a} 和第 ${b} 两头都不算，中间夹着第 ${a + 1} 到第 ${b - 1}，用减法算：${b} − ${a} − 1 = ${ans} 名！`,
      };
    },

    cubeWordSub(diff) {
      const svg = global.ExamSvg;
      const piles = global.ExamEngine.CUBE_PILES;
      const pile = pick(diff === 'basic' ? [piles.p4_a, piles.p5_step] : [piles.p5_step, piles.p5_sq, piles.p6_two, piles.p7_stairs]);
      const used = pile.count;
      const total = diff === 'advanced' ? randInt(used + 5, Math.min(18, used + 8)) : randInt(used + 6, 18);
      const ans = total - used;
      const prompt = `明明一共有 ${total} 个小正方体，用其中一些堆成了下面这个物体后，还剩多少个小正方体？`;
      return {
        module: 'apply',
        kindKey: 'cubeWordSub',
        type: 'choice',
        badge: '🧱 积木减法应用',
        prompt,
        speakText: prompt,
        visualHtml: svg.renderCubePileInteractiveSVG(pile.voxels, 21, { explode: false }),
        options: makeDistinctNumOptions(ans, Math.max(2, ans - 2), ans + 2, '个'),
        interactiveCubeVoxels: pile.voxels,
        coachVisualHtml: svg.renderCubePileInteractiveSVG(pile.voxels, 19, { explode: true, showLayerCount: true }),
        coachSpec: { tpl: 'voxel', mode: 'wordsub', voxels: pile.voxels, desc: pile.desc, used, total, ans },
        coachTitle: '先分层数清用了几块，再做减法！',
        coachText: `第 1 步数积木：${pile.desc}（用了 ${used} 块）；第 2 步算剩下：${total} − ${used} = ${ans} 个！`,
      };
    },

    storyReverseOrMove(diff) {
      const [n1, n2] = shuffle(['乐乐', '朵朵', '小红', '小明', '天天']).slice(0, 2);
      if (diff !== 'basic' && pick([true, false])) {
        // 移多补少（同步与拔高都能体验超直观的糖果飞移分一半动画！）
        const give = diff === 'advanced' ? randInt(2, 4) : randInt(1, 3);
        const small = randInt(3, 6);
        const big = small + give * 2;
        const prompt = `${n1}有 ${big} 颗糖，${n2}有 ${small} 颗糖。${n1}给${n2}几颗糖，两人的糖就【同样多】？`;
        return {
          module: 'apply',
          kindKey: 'storyReverseOrMove',
          type: 'choice',
          badge: '🍬 移多补少',
          prompt,
          speakText: prompt,
          visualHtml: '',
          options: makeDistinctNumOptions(give, 1, give * 2 + 1, '颗'),
          coachSpec: { tpl: 'move-or-rev', mode: 'move', n1, n2, big, small, give },
          coachTitle: '移多补少秘籍：先算多几颗，再分【一半】！',
          coachText: `${n1}比${n2}多 ${big} − ${small} = ${give * 2} 颗，千万别全给出去哦！把多出的 ${give * 2} 颗分一半（${give} 颗）给${n2}，两人就都是 ${small + give} 颗啦！`,
        };
      }
      // 逆向求原来
      const gave = randInt(4, 8);
      const left = randInt(5, 9);
      const orig = gave + left;
      const prompt = `${n1}送给${n2} ${gave} 张贴纸后，自己还剩 ${left} 张。${n1}【原来】有多少张贴纸？`;
      return {
        module: 'apply',
        kindKey: 'storyReverseOrMove',
        type: 'choice',
        badge: '📖 逆向求原来',
        prompt,
        speakText: prompt,
        visualHtml: '',
        options: makeDistinctNumOptions(orig, Math.max(4, orig - 3), orig + 3, '张'),
        coachSpec: { tpl: 'move-or-rev', mode: 'reverse', n1, n2, gave, left, orig },
        coachTitle: '看到“送走、还剩”先看问题：求【原来】要合起来！',
        coachText: `原来的贴纸分成了两部分：送出去的 ${gave} 张 + 自己剩下的 ${left} 张。把两部分合起来用加法：${gave} + ${left} = ${orig} 张！`,
      };
    },

    // -------------------- P0 共享参数化母题（双端共用 ExamEngine.P0） --------------------
    calcReason(diff) {
      const p0 = global.ExamEngine?.P0?.genCalcReason(diff, global.ExamSvg);
      return {
        module: 'num',
        kindKey: 'calcReason',
        type: 'choice',
        badge: p0.badge,
        prompt: p0.prompt,
        speakText: p0.speakText,
        visualHtml: p0.visualHtml,
        options: p0.options,
        coachSpec: p0.coachSpec,
        coachTitle: p0.coachTitle,
        coachText: p0.coachText,
      };
    },

    symbolReplace(diff) {
      const p0 = global.ExamEngine?.P0?.genSymbolReplace(diff, global.ExamSvg);
      return {
        module: 'logic',
        kindKey: 'symbolReplace',
        type: 'choice',
        badge: p0.badge,
        prompt: p0.prompt,
        speakText: p0.speakText,
        visualHtml: p0.visualHtml,
        options: p0.options,
        coachSpec: p0.coachSpec,
        coachTitle: p0.coachTitle,
        coachText: p0.coachText,
      };
    },

    strategyPick(diff) {
      const p0 = global.ExamEngine?.P0?.genStrategyPick(diff, global.ExamSvg);
      return {
        module: 'apply',
        kindKey: 'strategyPick',
        type: 'choice',
        badge: p0.badge,
        prompt: p0.prompt,
        speakText: p0.speakText,
        visualHtml: p0.visualHtml,
        options: p0.options,
        coachSpec: p0.coachSpec,
        coachTitle: p0.coachTitle,
        coachText: p0.coachText,
      };
    },

    // -------------------- P1 共享参数化母题（双端共用 ExamEngine.P1） --------------------
    numberLineMaster(diff) {
      const p1 = global.ExamEngine?.P1?.genLinearPos(diff, global.ExamSvg, null, 'num');
      return {
        module: 'num',
        kindKey: 'numberLineMaster',
        type: 'choice',
        badge: p1.badge,
        prompt: p1.prompt,
        speakText: p1.speakText,
        visualHtml: p1.visualHtml,
        options: p1.options,
        coachSpec: p1.coachSpec,
        coachTitle: p1.coachTitle,
        coachText: p1.coachText,
      };
    },

    solidCombine(diff) {
      const p1 = global.ExamEngine?.P1?.genSolidCombine(diff, global.ExamSvg);
      return {
        module: 'space',
        kindKey: 'solidCombine',
        type: 'choice',
        badge: p1.badge,
        prompt: p1.prompt,
        speakText: p1.speakText,
        visualHtml: p1.visualHtml,
        options: p1.options,
        coachSpec: p1.coachSpec,
        coachTitle: p1.coachTitle,
        coachText: p1.coachText,
      };
    },

    intervalGrowth(diff) {
      const p1 = global.ExamEngine?.P1?.genIntervalGrowth(diff, global.ExamSvg);
      return {
        module: 'logic',
        kindKey: 'intervalGrowth',
        type: 'choice',
        badge: p1.badge,
        prompt: p1.prompt,
        speakText: p1.speakText,
        visualHtml: p1.visualHtml,
        options: p1.options,
        coachSpec: p1.coachSpec,
        coachTitle: p1.coachTitle,
        coachText: p1.coachText,
      };
    },

    linearPosStory(diff) {
      const p1 = global.ExamEngine?.P1?.genLinearPos(diff, global.ExamSvg, null, 'apply');
      return {
        module: 'apply',
        kindKey: 'linearPosStory',
        type: 'choice',
        badge: p1.badge,
        prompt: p1.prompt,
        speakText: p1.speakText,
        visualHtml: p1.visualHtml,
        options: p1.options,
        coachSpec: p1.coachSpec,
        coachTitle: p1.coachTitle,
        coachText: p1.coachText,
      };
    },

    // -------------------- P2 共享参数化母题（双端共用 ExamEngine.P2） --------------------
    compareClassify(diff) {
      const p2 = global.ExamEngine?.P2?.genCompareClassify(diff, global.ExamSvg);
      return {
        module: 'num',
        kindKey: 'compareClassify',
        type: 'choice',
        badge: p2.badge,
        prompt: p2.prompt,
        speakText: p2.speakText,
        visualHtml: p2.visualHtml,
        options: p2.options,
        coachSpec: p2.coachSpec,
        coachTitle: p2.coachTitle,
        coachText: p2.coachText,
      };
    },

    mindLogic(diff) {
      const p2 = global.ExamEngine?.P2?.genMindLogic(diff, global.ExamSvg);
      return {
        module: 'logic',
        kindKey: 'mindLogic',
        type: 'choice',
        badge: p2.badge,
        prompt: p2.prompt,
        speakText: p2.speakText,
        visualHtml: p2.visualHtml,
        options: p2.options,
        coachSpec: p2.coachSpec,
        coachTitle: p2.coachTitle,
        coachText: p2.coachText,
      };
    },
  };

  const MODULE_POOLS = {
    num: ['clockRead', 'abacusOrSticks', 'calcReason', 'numberLineMaster', 'compareClassify', 'compareRows', 'maxFillBlank', 'coinCount'],
    space: ['cubeCount', 'cubeMissing', 'solidCombine', 'grid3x3Tap', 'solidFeature', 'flatCountPic'],
    logic: ['solidSeq', 'symbolReplace', 'intervalGrowth', 'mindLogic', 'equalReverse', 'scaleWeight', 'dotPattern'],
    apply: ['bracePict', 'onePicThreeEq', 'strategyPick', 'linearPosStory', 'queueStory', 'cubeWordSub', 'storyReverseOrMove'],
  };

  /**
   * 为「🚀 今日星际航程 · 第 2 站（保底 5 题）」均匀出题：
   * 严格覆盖全部 4 大模块（数感/空间/规律/应用 各 1 题）+ 第 5 题智能补弱/每日主题加练，且 5 题 kindKey 绝不重复！
   */
  function buildDailyVoyageQuestions(diff = 'standard', bonusMod = 'space', count = 5) {
    const finalCount = Math.max(5, Number(count) || 5);
    const usedKinds = new Set();
    const out = [];
    const baseMods = shuffle(['num', 'space', 'logic', 'apply']);
    for (const mk of baseMods) {
      const pool = shuffle(MODULE_POOLS[mk] || []);
      const pickedKind = pool.find((k) => !usedKinds.has(k)) || pool[0];
      if (pickedKind && QUESTION_BUILDERS[pickedKind]) {
        usedKinds.add(pickedKind);
        out.push(QUESTION_BUILDERS[pickedKind](diff));
      }
    }
    const extraMods = [bonusMod, ...shuffle(['num', 'space', 'logic', 'apply'])];
    let guard = 0;
    while (out.length < finalCount && guard < 20) {
      const mk = extraMods[guard % extraMods.length];
      guard += 1;
      const pool = shuffle(MODULE_POOLS[mk] || []);
      const pickedKind = pool.find((k) => !usedKinds.has(k));
      if (pickedKind && QUESTION_BUILDERS[pickedKind]) {
        usedKinds.add(pickedKind);
        const q = QUESTION_BUILDERS[pickedKind](diff);
        q.isVoyageBonus = true;
        out.push(q);
      }
    }
    return out;
  }

  function buildRoundQuestions(moduleKey, diff, count = 8) {
    const out = [];
    const keys = moduleKey === 'all'
      ? [
          pick(MODULE_POOLS.num),
          pick(MODULE_POOLS.space),
          pick(MODULE_POOLS.logic),
          pick(MODULE_POOLS.apply),
          pick(MODULE_POOLS.num),
          pick(MODULE_POOLS.space),
          pick(MODULE_POOLS.logic),
          pick(MODULE_POOLS.apply),
        ]
      : Array.from({ length: count }, (_, i) => {
          const pool = MODULE_POOLS[moduleKey] || MODULE_POOLS.space;
          return pool[i % pool.length];
        });

    const orderedKeys = moduleKey === 'all' ? keys : shuffle(keys);
    for (let i = 0; i < Math.min(count, orderedKeys.length); i++) {
      const fn = QUESTION_BUILDERS[orderedKeys[i]];
      if (fn) out.push(fn(diff));
    }
    return out;
  }

  /* ==================== 互动闯关控制器 ==================== */

  let hubInstance = null;

  function init(callbacks = {}) {
    if (hubInstance) return hubInstance;
    const panel = $('#panel-comprehensive');
    if (!panel) return null;

    const ctx = {
      moduleKey: 'all',
      difficulty: 'standard',
      autoSpeak: false,
      aiTheme: 'lego',
      lastWrongLabel: '',
      lastAiReplyText: '',
      aiBusy: false,
      mediaRecorder: null,
      mediaChunks: [],
      mediaStream: null,
      recordTimerId: null,
      questions: [],
      idx: 0,
      results: [], // 'gold' | 'silver'
      hadWrong: false,
      usedCoach: false,
      answered: false,
      cubeExploded: false,
      gridPlacedCell: '',
      coachTab: 'visual', // 'visual' | 'ai' | 'voice'
      coachSteps: [],
      coachStepIdx: 0,
      helpTier: 0, // 0=未求助, 1=第1级点拨(不剧透), 2=第2级还是不会(降维+排除2错项), 3=第3级温柔揭晓
      usedReveal: false,
      isVoyageLeg2: false,
      eliminatedOpts: new Set(),
      aiStorySteps: null,
      aiStoryTitle: '',
      aiStoryTip: '',
      choiceAutoTimer: null,
      // 全链路细粒度埋点 + 「看答案不计入已做题数」状态
      sessionId: `comp_${Date.now().toString(36)}`,
      qStartTime: 0,
      firstActionMs: 0,
      coachOpenAt: 0,
      coachDwellMs: 0,
      wrongCount: 0,
      wrongLabels: [],
      speakCount: 0,
      proactiveHelp: false,
      usedExplode: false,
      pendingReplaceRevealed: false,
      missionAttempts: [],
      roundStartTime: 0,
    };

    function flushCompCoachDwell() {
      if (ctx.coachOpenAt > 0) {
        const delta = Math.max(0, Date.now() - ctx.coachOpenAt);
        ctx.coachDwellMs += Math.min(delta, 300000);
        ctx.coachOpenAt = 0;
      }
    }

    function buildFreshSameKind(q) {
      if (!q || !q.kindKey || !QUESTION_BUILDERS[q.kindKey] || q.isAiCustom) return null;
      let cand = QUESTION_BUILDERS[q.kindKey](ctx.difficulty);
      for (let tries = 0; tries < 4 && cand && cand.prompt === q.prompt; tries++) {
        cand = QUESTION_BUILDERS[q.kindKey](ctx.difficulty);
      }
      if (cand) {
        cand.isFollowup = true;
        cand.isHotFollowup = true;
        if (q.isVoyageBonus) cand.isVoyageBonus = true;
      }
      return cand;
    }

    const helpDlgEl = $('#comp-help-dialog');
    if (helpDlgEl) {
      helpDlgEl.addEventListener('close', () => flushCompCoachDwell());
    }

    function getCorrectAnswerSummary(q) {
      if (!q) return '';
      if (q.type === 'grid-place') return `把 ${q.targetSym} 放在坐标 ${q.targetCell}`;
      const hit = (q.options || []).find((o) => o.correct);
      return hit ? hit.label : '';
    }

    // 儿童端帮助弹窗暂时只保留「🎬 纯净动画图解」（隐藏 AI 故事剧场与语音问）
    const ENABLE_KID_AI_TABS = false;

    function getRealViewport() {
      const vv = window.visualViewport;
      return {
        vw: Math.round((vv && vv.width) || window.innerWidth || document.documentElement.clientWidth || 390),
        vh: Math.round((vv && vv.height) || window.innerHeight || document.documentElement.clientHeight || 660),
      };
    }

    /**
     * 实测真机可视区域，动态决定「横向左右双栏 vs 竖向上下排版」并精确算出动效画布高度，
     * 保证不同手机、不同浏览器顶底栏吃掉不同空间时，帮助弹窗每一步都 100% 一屏完整显示、零上下滑动！
     */
    function fitCoachDialogLayout() {
      const dlg = $('#comp-help-dialog');
      if (!dlg || !dlg.open) return;
      const content = dlg.querySelector('.comp-help-dialog-content');
      const coachBox = $('#comp-coach-box');
      const canvas = $('#coach-stage-canvas');
      if (!content || !coachBox || !canvas) return;

      const { vw, vh } = getRealViewport();
      // 横向宽屏或矮屏自动切换左右双栏；竖屏走紧凑上下单栏
      const isRow = vw >= 500 && (vh <= 520 || vw / Math.max(vh, 1) >= 1.24);
      dlg.dataset.layout = isRow ? 'row' : 'col';
      dlg.classList.toggle('is-tight', vh <= 580);

      // 按当前浏览器实测可用视口精确锁定弹窗上限（预留安全边距）
      const maxDlgH = Math.max(280, Math.floor(vh * 0.92));
      const maxDlgW = Math.min(Math.floor(vw * 0.94), isRow ? 620 : 520);
      dlg.style.maxBlockSize = `${maxDlgH}px`;
      dlg.style.inlineSize = `${maxDlgW}px`;
      dlg.style.maxInlineSize = `${maxDlgW}px`;
      content.style.maxBlockSize = `${maxDlgH}px`;

      // 先给画布一个合理初值，再通过真实测量精确扣减非画布元素所占高度
      const initialH = isRow
        ? Math.max(108, Math.min(188, maxDlgH - 132))
        : Math.max(96, Math.min(190, Math.floor(maxDlgH * 0.34)));
      canvas.style.blockSize = `${initialH}px`;

      const adjustOnce = () => {
        const boxOver = Math.ceil(coachBox.scrollHeight - coachBox.clientHeight);
        const dlgOver = Math.ceil(content.scrollHeight - content.clientHeight);
        const over = Math.max(boxOver, dlgOver);
        if (over > 0) {
          const curH = canvas.getBoundingClientRect().height || initialH;
          const nextH = Math.max(76, Math.floor(curH - over - 4));
          canvas.style.blockSize = `${nextH}px`;
          if (nextH <= 112) dlg.classList.add('is-tight');
        } else if (!isRow) {
          // 如果还有富余空间（如大手机/平板），温和放大画布让图解更舒展，但不超过 210px 且绝不溢出
          const spare = Math.floor(maxDlgH - content.scrollHeight);
          if (spare > 28) {
            const curH = canvas.getBoundingClientRect().height || initialH;
            const growH = Math.min(210, Math.floor(curH + Math.min(spare - 16, 48)));
            if (growH > curH + 4) canvas.style.blockSize = `${growH}px`;
          }
        }
      };

      adjustOnce();
      // 二次校验：切换 is-tight 或微互动提示出现后再复核一次，确保溢出严格归零
      const finalOver = Math.max(
        Math.ceil(coachBox.scrollHeight - coachBox.clientHeight),
        Math.ceil(content.scrollHeight - content.clientHeight)
      );
      if (finalOver > 0) {
        const curH = canvas.getBoundingClientRect().height || initialH;
        canvas.style.blockSize = `${Math.max(68, Math.floor(curH - finalOver - 2))}px`;
      }
    }

    function refreshAiStripVisibility() {
      const enabled = ENABLE_KID_AI_TABS && Boolean(global.ApiClient && global.ApiClient.isAiAvailable());
      const modeBar = $('#coach-mode-bar');
      if (modeBar) modeBar.hidden = !enabled;
      if (!enabled && ctx.coachTab !== 'visual') {
        setCoachTab('visual');
      } else {
        syncCoachTabPanes();
      }
    }

    function getActiveCoachSteps() {
      if (ctx.coachTab === 'ai' && Array.isArray(ctx.aiStorySteps) && ctx.aiStorySteps.length > 0) {
        return ctx.aiStorySteps;
      }
      return ctx.coachSteps || [];
    }

    function syncCoachTabPanes() {
      const enabled = ENABLE_KID_AI_TABS && Boolean(global.ApiClient && global.ApiClient.isAiAvailable());
      const strip = $('#comp-ai-strip');
      const theater = $('#coach-theater');
      const voicePane = $('#comp-voice-pane');
      const isAi = enabled && ctx.coachTab === 'ai';
      const isVoice = enabled && ctx.coachTab === 'voice';
      if (strip) strip.hidden = !isAi;
      if (voicePane) voicePane.hidden = !isVoice;
      if (theater) {
        // AI 模式下，拿到分镜前依然保持显示本题的动画剧场（不留空白），拿到分镜后无缝切为 AI 分镜！
        theater.hidden = isVoice;
      }
      $$('[data-coach-tab]').forEach((btn) => {
        const active = btn.dataset.coachTab === ctx.coachTab;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });
    }

    function setCoachTab(tabName) {
      clearTimeout(ctx.choiceAutoTimer);
      ctx.coachTab = tabName || 'visual';
      ctx.coachStepIdx = 0;
      const q = ctx.questions[ctx.idx];
      const titleEl = $('#comp-coach-title');
      if (titleEl) {
        if (ctx.coachTab === 'ai' && ctx.aiStoryTitle) {
          titleEl.textContent = ctx.aiStoryTitle;
        } else if (ctx.coachTab === 'voice') {
          titleEl.textContent = '🎤 语音问魔法小老师';
        } else if (q) {
          titleEl.textContent = `💡 ${q.coachTitle}`;
        }
      }
      syncCoachTabPanes();
      if (ctx.coachTab !== 'voice') {
        renderCoachStep();
      }
    }

    function castStrikeTwoMagic(q) {
      if (!q || q.type !== 'choice' || !Array.isArray(q.options) || q.options.length < 3) return 0;
      const wrongCandidates = [];
      q.options.forEach((o, i) => {
        if (!o.correct && !ctx.eliminatedOpts.has(i)) {
          const btn = $(`#comp-options [data-opt-idx="${i}"]`);
          if (!btn || !btn.disabled) wrongCandidates.push(i);
        }
      });
      const toRemove = shuffle(wrongCandidates).slice(0, Math.min(2, Math.max(0, wrongCandidates.length - (q.options.length <= 3 ? 1 : 0))));
      toRemove.forEach((idx) => {
        ctx.eliminatedOpts.add(idx);
        const btn = $(`#comp-options [data-opt-idx="${idx}"]`);
        if (btn) {
          btn.disabled = true;
          btn.classList.add('is-eliminated');
        }
      });
      return ctx.eliminatedOpts.size;
    }

    function applyRevealGuideOnArena(q) {
      if (!q) return;
      if (q.type === 'grid-place') {
        $('#comp-q-visual').innerHTML = renderInteractiveGrid(q);
        return;
      }
      $$('#comp-options .comp-opt-btn').forEach((btn, i) => {
        if (q.options && q.options[i]?.correct) {
          btn.classList.add('is-guide-glow');
        }
      });
    }

    function escalateCoachTier() {
      const q = ctx.questions[ctx.idx];
      const steps = getActiveCoachSteps();
      if (!steps.length) return;
      const maxTier = Math.min(3, steps.length);

      if (ctx.helpTier < 2 && maxTier >= 2) {
        ctx.helpTier = 2;
        ctx.coachStepIdx = Math.min(1, steps.length - 1);
        if (steps[ctx.coachStepIdx] && steps[ctx.coachStepIdx].isReveal) {
          ctx.helpTier = 3;
          ctx.usedReveal = true;
          applyRevealGuideOnArena(q);
          playSfx('tap');
        } else {
          castStrikeTwoMagic(q);
          playSfx('match');
        }
      } else if (ctx.helpTier < 3 && maxTier >= 3) {
        ctx.helpTier = 3;
        ctx.usedReveal = true;
        ctx.coachStepIdx = steps.length - 1;
        applyRevealGuideOnArena(q);
        playSfx('tap');
      } else {
        // 已在第 3 级：切回第 1 级重看一遍
        ctx.coachStepIdx = 0;
        playSfx('tap-back');
      }
      renderCoachStep();
    }

    function renderCoachStep() {
      clearTimeout(ctx.choiceAutoTimer);
      const q = ctx.questions[ctx.idx];
      const steps = getActiveCoachSteps();
      if (!steps.length) return;
      const unlockedMaxIdx = Math.min(steps.length - 1, Math.max(0, (ctx.helpTier || 1) - 1));
      ctx.coachStepIdx = Math.max(0, Math.min(ctx.coachStepIdx, unlockedMaxIdx));
      const step = steps[ctx.coachStepIdx];

      // 1. 错因精准点拨条（如果孩子刚选错了，直击踩坑原因）
      const mistakeEl = $('#coach-mistake-tip');
      if (mistakeEl) {
        const mHint = (ctx.lastWrongLabel && global.CoachStage && global.CoachStage.buildMistakeHint)
          ? global.CoachStage.buildMistakeHint(q, ctx.lastWrongLabel)
          : '';
        mistakeEl.hidden = !mHint;
        if (mHint) mistakeEl.textContent = `🎯 ${mHint}`;
      }

      const badgeEl = $('#coach-step-badge');
      const dotsEl = $('#coach-step-dots');
      const canvasEl = $('#coach-stage-canvas');
      const capEl = $('#coach-step-caption');
      const magicEl = $('#coach-magic-banner');
      const tipEl = $('#coach-step-tip');
      const choiceWrap = $('#coach-step-choice');
      const escBtn = $('#btn-coach-escalate');
      const okBtn = $('#btn-comp-help-ok');

      if (badgeEl) badgeEl.textContent = `${step.badge || `第 ${ctx.coachStepIdx + 1} 级`}（${ctx.coachStepIdx + 1}/${steps.length}）`;
      if (dotsEl) {
        dotsEl.innerHTML = steps.map((_, i) => {
          const locked = i > unlockedMaxIdx;
          const cls = i === ctx.coachStepIdx ? 'is-active' : (i < ctx.coachStepIdx ? 'is-done' : (locked ? 'is-locked' : ''));
          return `<button type="button" class="coach-dot ${cls}" data-step-jump="${i}" ${locked ? 'disabled' : ''} aria-label="第 ${i + 1} 级帮助"></button>`;
        }).join('');
      }
      if (canvasEl) {
        canvasEl.innerHTML = '';
        void canvasEl.offsetWidth;
        canvasEl.innerHTML = step.stageHtml || '';
      }
      if (capEl) capEl.innerHTML = step.caption || '';

      // 2. 第 2 级排除魔法 / 第 3 级温柔鼓励提示条
      if (magicEl) {
        if (ctx.coachStepIdx === steps.length - 1 && step.isReveal) {
          magicEl.hidden = false;
          magicEl.className = 'coach-magic-banner is-reveal';
          const targetTotal = ctx.questions.length || (ctx.isVoyageLeg2 ? 5 : 8);
          magicEl.textContent = `✨ 看懂答案啦！回去亲手选出来记住它（本题看了答案不算在 ${targetTotal} 题里，马上换 1 道同款新题让你自己赢星星！）`;
        } else if (ctx.helpTier >= 2 && ctx.coachStepIdx === 1) {
          magicEl.hidden = false;
          magicEl.className = 'coach-magic-banner is-magic';
          magicEl.textContent = ctx.eliminatedOpts.size > 0
            ? `🪄 魔法生效：已帮你划掉 ${ctx.eliminatedOpts.size} 个错选项，回去选超轻松！`
            : '🧭 跟着图里的箭头一步步找，你马上就能点对！';
        } else {
          magicEl.hidden = true;
        }
      }

      if (tipEl) tipEl.hidden = true;

      // 3. 关系/陷阱题专属微互动小考（点对不剧透最终答案，夸一句让孩子自己回题选！）
      const theaterEl = $('#coach-theater');
      const hasChoice = Boolean(step.choice && Array.isArray(step.choice.options));
      if (theaterEl) theaterEl.classList.toggle('has-choice', hasChoice);
      if (choiceWrap) {
        if (hasChoice) {
          choiceWrap.hidden = false;
          $('#coach-choice-prompt').textContent = step.choice.prompt || '';
          const fb = $('#coach-choice-fb');
          fb.textContent = '';
          fb.className = 'coach-choice-fb';
          const btnsWrap = $('#coach-choice-btns');
          btnsWrap.innerHTML = step.choice.options.map((opt, idx) =>
            `<button type="button" class="btn btn-sm coach-choice-btn" data-copt-idx="${idx}">${opt.label}</button>`
          ).join('');
          btnsWrap.querySelectorAll('.coach-choice-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              const opt = step.choice.options[Number(btn.dataset.coptIdx)];
              if (!opt) return;
              if (opt.ok) {
                playSfx('match');
                btn.classList.add('is-ok');
                btnsWrap.querySelectorAll('button').forEach((b) => { b.disabled = true; });
                fb.textContent = step.choice.okMsg || '答对啦！快回去选出答案吧 ✨';
                fb.className = 'coach-choice-fb is-ok';
                fitCoachDialogLayout();
              } else {
                playSfx('wrong');
                btn.classList.add('is-err');
                btn.disabled = true;
                fb.textContent = step.choice.wrongMsg || '再想一下下哦～';
                fb.className = 'coach-choice-fb is-err';
                fitCoachDialogLayout();
              }
            });
          });
        } else {
          choiceWrap.hidden = true;
        }
      }

      // 4. 三级温柔扶梯按钮文案
      if (escBtn) {
        const isFinalReveal = ctx.helpTier >= 3 && ctx.coachStepIdx === steps.length - 1;
        const nextIsReveal = steps.length === 2 || (ctx.helpTier >= 2 && steps.length >= 3);
        if (ctx.helpTier < 2 && steps.length >= 2) {
          escBtn.textContent = nextIsReveal ? '👀 还是不会，直接看答案' : '🤔 还是不会，再帮我一下';
          escBtn.className = `btn btn-sm coach-escalate-btn ${nextIsReveal ? 'is-tier2' : 'is-tier1'}`;
        } else if (ctx.helpTier < 3 && steps.length >= 3) {
          escBtn.textContent = '👀 还是不会，直接看答案';
          escBtn.className = 'btn btn-sm coach-escalate-btn is-tier2';
        } else if (isFinalReveal) {
          escBtn.textContent = '↺ 回去看第 1 步思路';
          escBtn.className = 'btn btn-sm btn-secondary coach-escalate-btn';
        } else {
          escBtn.textContent = '✨ 查看答案揭晓';
          escBtn.className = 'btn btn-sm coach-escalate-btn is-tier2';
        }
      }
      if (okBtn) {
        okBtn.textContent = ctx.usedReveal ? '👌 我懂了，去选对它' : '👌 我会啦，去答题';
      }

      // 同步按当前真机可视区重算画布与排版（零闪烁、零滚动）！
      fitCoachDialogLayout();
      requestAnimationFrame(fitCoachDialogLayout);
    }

    function speakCurrentCoachStep(triggerEl = null) {
      const steps = getActiveCoachSteps();
      const step = steps[ctx.coachStepIdx];
      if (step && step.speak) {
        speak(step.speak, 'coach', triggerEl, [step.speak]);
        return;
      }
      const q = ctx.questions[ctx.idx];
      if (q) speak(`${q.coachTitle}。${q.coachText}`, 'coach', triggerEl);
    }

    function stopRecordingCleanup() {
      clearTimeout(ctx.recordTimerId);
      ctx.recordTimerId = null;
      if (ctx.mediaStream) {
        ctx.mediaStream.getTracks().forEach((t) => t.stop());
        ctx.mediaStream = null;
      }
      ctx.mediaRecorder = null;
      const vBtn = $('#btn-comp-ai-voice');
      if (vBtn) {
        vBtn.classList.remove('is-recording');
        vBtn.textContent = '🎤 语音问老师';
      }
    }

    async function callAiTutor(mode) {
      const api = global.ApiClient;
      const q = ctx.questions[ctx.idx];
      if (!api || !api.isAiAvailable() || !q || ctx.aiBusy) return;
      ctx.aiBusy = true;
      const storyBtn = $('#btn-comp-ai-story');
      const socBtn = $('#btn-comp-ai-socratic');

      // 同步解锁移动端音频通道（拿到分镜后自动读第 1 步短句）
      if (global.ReminderKit && typeof global.ReminderKit.unlockAudio === 'function') {
        global.ReminderKit.unlockAudio(true);
      }

      // 弹出 Top-Layer 小飞船动画（浮在帮助弹窗之上！）
      let cancelled = false;
      if (global.AiWaitOverlay) {
        global.AiWaitOverlay.show(mode === 'socratic' ? 'socratic' : 'story', () => {
          cancelled = true;
          if (storyBtn) storyBtn.disabled = false;
          if (socBtn) socBtn.disabled = false;
          ctx.aiBusy = false;
        });
      }
      if (storyBtn) storyBtn.disabled = true;
      if (socBtn) socBtn.disabled = true;

      try {
        const res = await api.askAiTutor({
          mode,
          theme: ctx.aiTheme,
          module: q.module,
          kind_key: q.kindKey,
          prompt: q.prompt,
          correct_answer: getCorrectAnswerSummary(q),
          coach_text: q.coachText || '',
          wrong_answer: ctx.lastWrongLabel || '',
        });
        if (cancelled) return;
        // 升级为 3 步分镜剧场渲染（不再吐长段文字！）
        const sbSteps = global.CoachStage
          ? global.CoachStage.buildAiStoryboardSteps(res, q)
          : [{ badge: '第 1 步', caption: res.reply || q.coachText, speak: res.reply || q.coachText, stageHtml: '' }];
        ctx.aiStorySteps = sbSteps;
        ctx.aiStoryTitle = res.title || (mode === 'socratic' ? '🪜 一步步想一想' : '🦄 魔法老师小剧场');
        ctx.aiStoryTip = res.tip || '';
        ctx.lastAiReplyText = res.reply || q.coachText;
        ctx.lastAiChunks = Array.isArray(res.tts_chunks) ? res.tts_chunks : null;
        setCoachTab('ai');
        // 只读第 1 步的 15~25 字短句（服务端已并行预热，秒出声、不拖沓！）
        const firstSpeak = sbSteps[0] && sbSteps[0].speak;
        if (firstSpeak) {
          speak(firstSpeak, 'coach', $('#btn-comp-coach-speak'), [firstSpeak]);
        }
      } catch {
        if (!cancelled) {
          setCoachTab('visual');
        }
      } finally {
        if (global.AiWaitOverlay) global.AiWaitOverlay.hide();
        if (storyBtn) storyBtn.disabled = false;
        if (socBtn) socBtn.disabled = false;
        ctx.aiBusy = false;
      }
    }

    async function toggleVoiceQuestion() {
      const api = global.ApiClient;
      const q = ctx.questions[ctx.idx];
      const vBtn = $('#btn-comp-ai-voice');
      if (!api || !api.isAiAvailable() || !q || !vBtn) return;

      // 正在录音时点击 -> 停止并发送
      if (ctx.mediaRecorder && ctx.mediaRecorder.state === 'recording') {
        ctx.mediaRecorder.stop();
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
        const box = $('#comp-ai-reply');
        box.hidden = false;
        $('#comp-ai-reply-title').textContent = '🎤 语音提问提示';
        $('#comp-ai-reply-text').textContent = '当前浏览器不支持录音，可以直接点左边「换个故事讲」或「一步步带我算」哦！';
        $('#comp-ai-reply-tip').textContent = '';
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        ctx.mediaStream = stream;
        ctx.mediaChunks = [];
        const preferredMime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '');
        const rec = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);
        ctx.mediaRecorder = rec;
        vBtn.classList.add('is-recording');
        vBtn.textContent = '⏹️ 说完点我发送';

        rec.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) ctx.mediaChunks.push(ev.data);
        };
        rec.onstop = async () => {
          const mimeType = (rec.mimeType || preferredMime || 'audio/webm').split(';')[0];
          const blob = new Blob(ctx.mediaChunks, { type: mimeType });
          stopRecordingCleanup();
          if (blob.size < 400) return;

          const box = $('#comp-ai-reply');
          const replayBtn = $('#btn-comp-ai-replay');
          let cancelled = false;
          if (global.ReminderKit && typeof global.ReminderKit.unlockAudio === 'function') {
            global.ReminderKit.unlockAudio(true);
          }
          if (global.AiWaitOverlay) {
            global.AiWaitOverlay.show('voice', () => { cancelled = true; });
          }
          box.hidden = false;
          box.classList.add('is-loading');
          if (replayBtn) replayBtn.hidden = true;
          $('#comp-ai-reply-title').textContent = '🎤 魔法小老师正在认真听你的问题…';
          $('#comp-ai-reply-text').textContent = '马上就回答你 ✨';
          $('#comp-ai-reply-tip').textContent = '';

          try {
            const b64 = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ''));
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            });
            const res = await api.askAiVoiceQA({
              audio_b64: b64,
              mime_type: mimeType,
              prompt: q.prompt,
              correct_answer: getCorrectAnswerSummary(q),
              coach_text: q.coachText || '',
            });
            if (cancelled) return;
            box.classList.remove('is-loading');
            if (replayBtn) replayBtn.hidden = false;
            $('#comp-ai-reply-title').textContent = res.transcript ? `🗣️ 你问：「${res.transcript}」` : '🦄 魔法老师的回答';
            $('#comp-ai-reply-text').textContent = res.reply || q.coachText;
            $('#comp-ai-reply-tip').textContent = '点右边小喇叭可以再听一遍哦！';
            ctx.lastAiReplyText = res.reply || q.coachText;
            ctx.lastAiChunks = Array.isArray(res.tts_chunks) ? res.tts_chunks : null;
            box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            speak(ctx.lastAiReplyText, 'coach', replayBtn, ctx.lastAiChunks);
          } catch {
            if (!cancelled) {
              box.classList.remove('is-loading');
              $('#comp-ai-reply-title').textContent = '💡 老师没听清，给你文字小提示';
              $('#comp-ai-reply-text').textContent = q.coachText;
            }
          } finally {
            if (global.AiWaitOverlay) global.AiWaitOverlay.hide();
          }
        };

        rec.start();
        ctx.recordTimerId = setTimeout(() => {
          if (ctx.mediaRecorder && ctx.mediaRecorder.state === 'recording') {
            ctx.mediaRecorder.stop();
          }
        }, 10000);
      } catch {
        stopRecordingCleanup();
        const box = $('#comp-ai-reply');
        box.hidden = false;
        $('#comp-ai-reply-title').textContent = '🎤 需要麦克风权限';
        $('#comp-ai-reply-text').textContent = '请允许浏览器使用麦克风，或者先点「换个故事讲」听老师讲解哦！';
        $('#comp-ai-reply-tip').textContent = '';
      }
    }

    function getState() {
      return callbacks.getState ? callbacks.getState() : null;
    }

    function playSfx(kind) {
      const st = getState();
      if (global.ReminderKit) {
        global.ReminderKit.playSound(kind, st ? st.soundEnabled : true);
      }
    }

    function speak(text, style = 'read', triggerEl = null, chunks = null) {
      if (global.ReminderKit && text) {
        global.ReminderKit.speakZh(text, { style, triggerEl, chunks });
      }
    }

    function recordCompAttempt(q, firstTryClean, helpTier = 0, revealed = false) {
      flushCompCoachDwell();
      const st = getState();
      const now = Date.now();
      const totalMs = ctx.qStartTime > 0 ? Math.max(400, now - ctx.qStartTime) : 0;
      const firstActionMs = ctx.firstActionMs > 0 ? ctx.firstActionMs : totalMs;
      const coachDwellMs = Math.max(0, ctx.coachDwellMs || 0);
      const netMs = coachDwellMs > 0 && totalMs > coachDwellMs ? (totalMs - coachDwellMs) : totalMs;
      const modKey = (q && q.module) || 'space';
      const kindKey = (q && q.kindKey) || 'cubeCount';
      const subMode = (q && q.coachSpec && q.coachSpec.mode) ? String(q.coachSpec.mode) : '';
      const effCorrect = Boolean(firstTryClean && !revealed);
      const today = global.MathEngine.getTodayStr();
      const srcTag = ctx.isVoyageLeg2
        ? 'voyage_leg2'
        : (q && q.isAiCustom ? 'ai_custom' : (q && q.isFollowup ? 'similar' : 'practice'));

      if (ctx.isVoyageLeg2) {
        if (!Array.isArray(ctx.missionAttempts)) ctx.missionAttempts = [];
        ctx.missionAttempts.push({
          kindKey,
          module: modKey,
          ok: effCorrect,
          netMs: Math.min(90000, Math.max(500, netMs)),
          totalMs: Math.min(120000, Math.max(500, totalMs)),
          wrongCount: ctx.wrongCount || 0,
          helpTier: helpTier || 0,
          revealed: Boolean(revealed),
        });
      }

      if (st) {
        if (!st.compStats || typeof st.compStats !== 'object') st.compStats = {};
        if (!st.compStats[modKey]) st.compStats[modKey] = { attempts: 0, correct: 0, hint1: 0, stuck2: 0, revealed3: 0 };
        const ms = st.compStats[modKey];
        ms.attempts += 1;
        if (effCorrect) ms.correct += 1;
        else if (revealed || helpTier >= 3) ms.revealed3 = (ms.revealed3 || 0) + 1;
        else if (helpTier === 2) ms.stuck2 = (ms.stuck2 || 0) + 1;
        else if (helpTier === 1) ms.hint1 = (ms.hint1 || 0) + 1;

        if (!st.compKindStats || typeof st.compKindStats !== 'object') st.compKindStats = {};
        const prevK = st.compKindStats[kindKey] || {
          module: modKey,
          attempts: 0,
          correct: 0,
          wrong: 0,
          revealedTotal: 0,
          hintTotal: 0,
          speakTotal: 0,
          totalFirstMs: 0,
          totalNetMs: 0,
          lastSeen: 0,
        };
        st.compKindStats[kindKey] = {
          ...prevK,
          module: modKey,
          attempts: (prevK.attempts || 0) + 1,
          correct: (prevK.correct || 0) + (effCorrect ? 1 : 0),
          wrong: (prevK.wrong || 0) + (effCorrect ? 0 : 1),
          revealedTotal: (prevK.revealedTotal || 0) + (revealed ? 1 : 0),
          hintTotal: (prevK.hintTotal || 0) + (helpTier > 0 ? 1 : 0),
          speakTotal: (prevK.speakTotal || 0) + ((ctx.speakCount > 0 || ctx.autoSpeak) ? 1 : 0),
          totalFirstMs: (prevK.totalFirstMs || 0) + Math.min(firstActionMs, 90000),
          totalNetMs: (prevK.totalNetMs || 0) + Math.min(netMs, 90000),
          lastSeen: now,
        };

        if (!Array.isArray(st.localCompLogs)) st.localCompLogs = [];
        st.localCompLogs.push({
          module: modKey,
          kind_key: kindKey,
          sub_mode: subMode,
          difficulty: ctx.difficulty || 'standard',
          is_correct: effCorrect,
          wrong_count: ctx.wrongCount || 0,
          wrong_labels: (ctx.wrongLabels || []).slice(0, 6),
          first_action_ms: firstActionMs,
          total_ms: totalMs,
          coach_dwell_ms: coachDwellMs,
          help_tier: helpTier,
          proactive_help: Boolean(ctx.proactiveHelp),
          revealed_answer: Boolean(revealed),
          speak_count: ctx.speakCount || 0,
          auto_speak: Boolean(ctx.autoSpeak),
          exploded_cube: Boolean(ctx.usedExplode),
          is_followup: Boolean(q && q.isFollowup),
          source: srcTag,
          q_index: (ctx.results ? ctx.results.length : ctx.idx) + 1,
          created_at: Math.floor(now / 1000),
        });
        if (st.localCompLogs.length > 150) {
          st.localCompLogs = st.localCompLogs.slice(-150);
        }

        if (effCorrect) {
          st.totalGoldStars = (st.totalGoldStars || 0) + 1;
        }
        // 直接看答案的题不计入今日完成题数
        if (!revealed) {
          if (!st.checkins[today]) st.checkins[today] = { onlineCount: 0, printedCount: 0, bestSec: null };
          st.checkins[today].onlineCount = (st.checkins[today].onlineCount || 0) + 1;
        }

        if (callbacks.saveState) callbacks.saveState(st);
        if (callbacks.onProgressChanged) callbacks.onProgressChanged(st);
      }

      const api = global.ApiClient;
      const activeStudent = api && api.getActiveStudent && api.getActiveStudent();
      if (activeStudent && typeof api.logCompAttempt === 'function') {
        api.logCompAttempt(activeStudent.id, {
          module: modKey,
          kind_key: kindKey,
          sub_mode: subMode,
          difficulty: ctx.difficulty || 'standard',
          is_correct: effCorrect,
          wrong_count: ctx.wrongCount || 0,
          wrong_labels: (ctx.wrongLabels || []).slice(0, 6),
          first_action_ms: Math.min(300000, firstActionMs),
          total_ms: Math.min(600000, totalMs),
          coach_dwell_ms: Math.min(600000, coachDwellMs),
          help_tier: helpTier,
          proactive_help: Boolean(ctx.proactiveHelp),
          revealed_answer: Boolean(revealed),
          speak_count: ctx.speakCount || 0,
          auto_speak: Boolean(ctx.autoSpeak),
          exploded_cube: Boolean(ctx.usedExplode),
          is_followup: Boolean(q && q.isFollowup),
          source: srcTag,
          session_id: ctx.sessionId,
          q_index: (ctx.results ? ctx.results.length : ctx.idx) + 1,
          date_str: today,
        }).catch(() => {});
      }
    }

    function startSession(singleKindKey = null) {
      if (singleKindKey && QUESTION_BUILDERS[singleKindKey]) {
        // 「再练一道同款题」直接把新题插入当前位置并马上作答
        const freshQ = QUESTION_BUILDERS[singleKindKey](ctx.difficulty);
        freshQ.isFollowup = true;
        freshQ.isHotFollowup = true;
        ctx.questions[ctx.idx] = freshQ;
        ctx.hadWrong = false;
        ctx.usedCoach = false;
        ctx.answered = false;
        ctx.cubeExploded = false;
        ctx.gridPlacedCell = '';
        ctx.pendingReplaceRevealed = false;
        renderQuestion();
        return;
      }
      ctx.isVoyageLeg2 = false;
      ctx.sessionId = `comp_${Date.now().toString(36)}`;
      ctx.questions = buildRoundQuestions(ctx.moduleKey, ctx.difficulty, 8);
      ctx.idx = 0;
      ctx.results = [];
      ctx.roundFinished = false;
      ctx.hadWrong = false;
      ctx.usedCoach = false;
      ctx.answered = false;
      ctx.cubeExploded = false;
      ctx.gridPlacedCell = '';
      ctx.pendingReplaceRevealed = false;
      renderQuestion();
    }

    function renderProgress(pulseChest = false) {
      const total = ctx.questions.length || 8;
      const done = ctx.results.length;
      const idxEl = $('#comp-index-text');
      if (idxEl) {
        let questPrefix = '';
        if (ctx.isVoyageLeg2 && global.TreasureVault && typeof callbacks.getState === 'function') {
          const aq = global.TreasureVault.getActiveQuest(callbacks.getState());
          const sl = aq && global.TreasureVault.SLOT_BY_ID.get(aq.slotId);
          questPrefix = sl ? `${sl.zoneIcon}${done >= total ? '✨' : '🔓🔒'} ` : '🎁🔓🔒 ';
        }
        idxEl.textContent = questPrefix
          ? `${questPrefix}${Math.min(ctx.idx + 1, total)}/${total}`
          : `第 ${Math.min(ctx.idx + 1, total)} / ${total} 题`;
      }
      const fillEl = $('#comp-progress-fill');
      if (fillEl) fillEl.style.setProperty('--pct', `${Math.round((done / total) * 100)}%`);
      const staticGoal = $('#comp-goal-static');
      const questChest = $('#comp-quest-chest');
      const isQuest = Boolean(ctx.isVoyageLeg2);
      if (staticGoal) staticGoal.hidden = isQuest;
      if (questChest) {
        questChest.hidden = !isQuest;
        if (isQuest) {
          let zoneIcon = '🎁';
          if (global.TreasureVault && typeof callbacks.getState === 'function') {
            const q = global.TreasureVault.getActiveQuest(callbacks.getState());
            const slot = q && global.TreasureVault.SLOT_BY_ID.get(q.slotId);
            if (slot) zoneIcon = slot.zoneIcon;
          }
          questChest.textContent = done >= total ? `${zoneIcon} ✨` : `${zoneIcon} 🔓🔒`;
          if (pulseChest) {
            questChest.classList.remove('is-pulse');
            void questChest.offsetWidth;
            questChest.classList.add('is-pulse');
          }
        }
      }
      const starRow = $('#comp-star-row');
      if (starRow) {
        starRow.innerHTML = Array.from({ length: total }, (_, i) => {
          const r = ctx.results[i];
          if (r === 'gold') return '<span class="star-dot is-gold" title="一次答对">⭐</span>';
          if (r === 'silver') return '<span class="star-dot is-silver" title="看提示答对">🌟</span>';
          return '<span class="star-dot is-empty">☆</span>';
        }).join('');
      }
    }

    function renderInteractiveGrid(q) {
      const cells = [];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const key = `${r},${c}`;
          const fixedSym = q.gridGiven[key];
          const isPlaced = ctx.gridPlacedCell === key;
          const isCoachTarget = ctx.usedCoach && key === q.targetCell && !ctx.answered;
          const isRef = ctx.usedCoach && key === q.refCell;
          const sym = fixedSym || (isPlaced ? q.targetSym : '');
          const cls = [
            'comp-grid-cell',
            fixedSym ? 'is-fixed' : 'is-playable',
            isPlaced && key === q.targetCell ? 'is-correct' : '',
            isPlaced && key !== q.targetCell ? 'is-wrong' : '',
            isCoachTarget ? 'is-coach-hint' : '',
            isRef ? 'is-ref-cell' : '',
          ].filter(Boolean).join(' ');
          cells.push(`<button type="button" class="${cls}" data-grid-cell="${key}" ${fixedSym || ctx.answered ? 'disabled' : ''}>${sym || (isCoachTarget ? '点这里' : '')}</button>`);
        }
      }
      return `<div class="comp-tap-grid" role="group" aria-label="互动九宫格">${cells.join('')}</div>`;
    }

    function renderQuestion() {
      renderProgress();
      const q = ctx.questions[ctx.idx];
      if (!q) return;

      const modMeta = global.ExamEngine.MODULES_META[q.module];
      const arenaCard = $('#comp-arena-card');
      if (arenaCard) arenaCard.dataset.compModule = q.module || 'space';
      $('#comp-q-badge').textContent = q.isHotFollowup
        ? `🔥 趁热巩固 · ${q.badge}`
        : `${modMeta.icon} ${modMeta.name} · ${q.badge}`;
      $('#comp-q-prompt').textContent = q.prompt;

      const visualEl = $('#comp-q-visual');
      if (q.type === 'grid-place') {
        visualEl.innerHTML = renderInteractiveGrid(q);
        visualEl.hidden = false;
      } else if (q.interactiveCubeVoxels) {
        const cubeSvg = global.ExamSvg.renderCubePileInteractiveSVG(q.interactiveCubeVoxels, 22, {
          explode: ctx.cubeExploded,
          showLayerCount: ctx.cubeExploded,
        });
        visualEl.innerHTML = `
          <div class="comp-cube-stage">
            ${cubeSvg}
            ${ctx.usedCoach || ctx.answered ? `
              <button type="button" class="btn btn-sm btn-accent comp-explode-btn" id="btn-comp-explode">
                ${ctx.cubeExploded ? '🧲 合回原样' : '🪄 分层拆开看底层'}
              </button>
            ` : ''}
          </div>
        `;
        visualEl.hidden = false;
      } else if (q.visualHtml) {
        visualEl.innerHTML = q.visualHtml;
        visualEl.hidden = false;
      } else {
        visualEl.innerHTML = '';
        visualEl.hidden = true;
      }

      const optsEl = $('#comp-options');
      if (q.type === 'grid-place') {
        optsEl.innerHTML = '<p class="comp-grid-tip">👆 直接用手指点击上方九宫格里的空白格子！</p>';
      } else {
        const hasArt = q.options.some((o) => Boolean(o.html));
        optsEl.innerHTML = `<div class="comp-opt-grid ${hasArt ? 'has-art' : ''} cols-${Math.min(4, q.options.length)}">
          ${q.options.map((o, i) => `
            <button type="button" class="comp-opt-btn" data-opt-idx="${i}" ${ctx.answered ? 'disabled' : ''}>
              ${o.html ? `<span class="comp-opt-art">${o.html}</span>` : ''}
              <span class="comp-opt-lbl">${o.label}</span>
            </button>
          `).join('')}
        </div>`;
      }

      const fbEl = $('#comp-feedback');
      fbEl.textContent = '';
      fbEl.className = 'comp-feedback';

      const coachBox = $('#comp-coach-box');
      if (coachBox) coachBox.hidden = false;
      const helpDlg = $('#comp-help-dialog');
      if (helpDlg && helpDlg.open) helpDlg.close();
      const aiReply = $('#comp-ai-reply');
      if (aiReply) aiReply.hidden = true;
      ctx.lastWrongLabel = '';
      ctx.lastAiReplyText = '';
      ctx.helpTier = 0;
      ctx.usedReveal = false;
      ctx.eliminatedOpts = new Set();
      ctx.qStartTime = Date.now();
      ctx.firstActionMs = 0;
      ctx.coachOpenAt = 0;
      ctx.coachDwellMs = 0;
      ctx.wrongCount = 0;
      ctx.wrongLabels = [];
      ctx.speakCount = 0;
      ctx.proactiveHelp = false;
      ctx.usedExplode = false;
      ctx.pendingReplaceRevealed = false;
      stopRecordingCleanup();
      refreshAiStripVisibility();

      $('#btn-comp-next').hidden = true;
      $('#btn-comp-similar').hidden = true;
      const coachBtn = $('#btn-comp-coach');
      if (coachBtn) {
        coachBtn.hidden = false;
        coachBtn.textContent = '💡 帮帮我';
      }
      if (ctx.autoSpeak && q) {
        speak(q.speakText || q.prompt);
      }
    }

    function openCoach(autoExplodeCube = false, openDialog = true, isProactive = false) {
      const q = ctx.questions[ctx.idx];
      if (!q) return;
      if (!ctx.usedCoach && isProactive && !ctx.hadWrong) {
        ctx.proactiveHelp = true;
      }
      if (ctx.firstActionMs === 0 && ctx.qStartTime > 0) {
        ctx.firstActionMs = Date.now() - ctx.qStartTime;
      }
      ctx.usedCoach = true;
      if (ctx.helpTier < 1) ctx.helpTier = 1;
      if (q.interactiveCubeVoxels && autoExplodeCube) {
        ctx.cubeExploded = true;
        ctx.usedExplode = true;
      }
      // 刷新主视觉以显示「分层拆开看」按钮或九宫格高亮提示
      if (q.type === 'grid-place') {
        $('#comp-q-visual').innerHTML = renderInteractiveGrid(q);
      } else if (q.interactiveCubeVoxels) {
        const cubeSvg = global.ExamSvg.renderCubePileInteractiveSVG(q.interactiveCubeVoxels, 22, {
          explode: ctx.cubeExploded,
          showLayerCount: ctx.cubeExploded,
        });
        $('#comp-q-visual').innerHTML = `
          <div class="comp-cube-stage">
            ${cubeSvg}
            <button type="button" class="btn btn-sm btn-accent comp-explode-btn" id="btn-comp-explode">
              ${ctx.cubeExploded ? '🧲 合回原样' : '🪄 分层拆开看底层'}
            </button>
          </div>
        `;
      }

      $('#comp-coach-title').textContent = `💡 ${q.coachTitle}`;
      $('#comp-coach-text').textContent = q.coachText;
      ctx.aiStorySteps = null;
      ctx.aiStoryTitle = '';
      ctx.aiStoryTip = '';
      ctx.coachSteps = global.CoachStage ? global.CoachStage.buildSteps(q) : [];
      ctx.coachTab = 'visual';
      ctx.coachStepIdx = Math.min(ctx.coachSteps.length - 1, Math.max(0, ctx.helpTier - 1));

      refreshAiStripVisibility();
      setCoachTab('visual');
      $('#btn-comp-similar').hidden = false;

      if (openDialog) {
        const helpDlg = $('#comp-help-dialog');
        if (helpDlg && !helpDlg.open) {
          ctx.coachOpenAt = Date.now();
          helpDlg.showModal();
        }
        fitCoachDialogLayout();
        requestAnimationFrame(fitCoachDialogLayout);
      }
    }

    function markCorrect(extraMsg = '') {
      const q = ctx.questions[ctx.idx];
      ctx.answered = true;
      const revealed = Boolean(ctx.usedReveal || ctx.helpTier >= 3);
      const clean = !ctx.hadWrong && !ctx.usedCoach && !revealed;

      // 看答案的题照常记录进学情，但不计入本轮 5/8 题完成数，进度条与星星槽不推进！
      recordCompAttempt(q, clean, ctx.helpTier, revealed);

      $$('#comp-options .comp-opt-btn').forEach((btn, i) => {
        btn.disabled = true;
        btn.classList.remove('is-guide-glow');
        if (q.options && q.options[i]?.correct) btn.classList.add('is-correct');
      });

      const fbEl = $('#comp-feedback');
      const nextBtn = $('#btn-comp-next');

      if (revealed) {
        ctx.pendingReplaceRevealed = true;
        playSfx('match');
        renderProgress(false);
        const total = ctx.questions.length || (ctx.isVoyageLeg2 ? 5 : 8);
        fbEl.className = 'comp-feedback is-ok';
        fbEl.textContent = `👀 巩固成功！本题看过答案不计入 ${total} 题进度（保持 ${ctx.results.length}/${total}），换一道同款新题自己赢星星吧！`;
        nextBtn.textContent = `🔄 换一道同款新题（继续第 ${ctx.idx + 1}/${total} 题）`;
        nextBtn.hidden = false;
        $('#btn-comp-similar').hidden = true;
        const coachBtn = $('#btn-comp-coach');
        if (coachBtn) {
          coachBtn.hidden = false;
          coachBtn.textContent = '💡 看图解';
        }
        return;
      }

      ctx.pendingReplaceRevealed = false;
      ctx.results.push(clean ? 'gold' : 'silver');
      playSfx(clean ? 'correct' : 'match');
      renderProgress(true);

      fbEl.className = 'comp-feedback is-ok';
      fbEl.textContent = extraMsg || (
        clean ? '🎉 太棒了！一次独立答对，获得 1 颗纯金星 ⭐！' : '🌟 答对啦！弄懂思路最厉害，收获 1 颗努力银星！'
      );

      const isLast = ctx.idx >= ctx.questions.length - 1;
      if (isLast && ctx.isVoyageLeg2) {
        nextBtn.textContent = '🎁 打开星际宝箱 ➔';
        nextBtn.hidden = false;
        $('#btn-comp-similar').hidden = true;
        clearTimeout(ctx.autoFinishTimer);
        ctx.autoFinishTimer = setTimeout(() => {
          if (ctx.isVoyageLeg2 && ctx.answered && !ctx.pendingReplaceRevealed && ctx.idx >= ctx.questions.length - 1 && !ctx.roundFinished) {
            finishRound();
          }
        }, 780);
      } else {
        nextBtn.textContent = isLast ? '🏆 查看本轮星级战绩' : '下一题 ➔';
        nextBtn.hidden = false;
        $('#btn-comp-similar').hidden = false;
      }
      const coachBtn = $('#btn-comp-coach');
      if (coachBtn) {
        coachBtn.hidden = false;
        coachBtn.textContent = '💡 看图解';
      }
    }

    function handleOptionClick(optIdx, btnEl) {
      if (ctx.answered) return;
      const q = ctx.questions[ctx.idx];
      const opt = q.options[optIdx];
      if (!opt) return;
      if (ctx.firstActionMs === 0 && ctx.qStartTime > 0) {
        ctx.firstActionMs = Date.now() - ctx.qStartTime;
      }

      if (opt.correct) {
        btnEl.classList.add('is-correct');
        markCorrect();
      } else {
        ctx.hadWrong = true;
        ctx.wrongCount += 1;
        ctx.lastWrongLabel = opt.label || '';
        if (ctx.lastWrongLabel && !ctx.wrongLabels.includes(ctx.lastWrongLabel)) {
          ctx.wrongLabels.push(ctx.lastWrongLabel);
        }
        btnEl.classList.add('is-wrong');
        btnEl.disabled = true;
        playSfx('wrong');
        const fbEl = $('#comp-feedback');
        fbEl.className = 'comp-feedback is-err';
        fbEl.textContent = '🤔 差一点点！先看看下面的互动图解，再试一次吧～';
        openCoach(true, true, false);
      }
    }

    function handleGridClick(cellKey) {
      if (ctx.answered) return;
      const q = ctx.questions[ctx.idx];
      if (ctx.firstActionMs === 0 && ctx.qStartTime > 0) {
        ctx.firstActionMs = Date.now() - ctx.qStartTime;
      }
      ctx.gridPlacedCell = cellKey;
      if (cellKey === q.targetCell) {
        $('#comp-q-visual').innerHTML = renderInteractiveGrid(q);
        markCorrect();
      } else {
        ctx.hadWrong = true;
        ctx.wrongCount += 1;
        if (!ctx.wrongLabels.includes(`格(${cellKey})`)) {
          ctx.wrongLabels.push(`格(${cellKey})`);
        }
        playSfx('wrong');
        const fbEl = $('#comp-feedback');
        fbEl.className = 'comp-feedback is-err';
        fbEl.textContent = `🧭 差一点！${q.coachTitle}，绿色虚线格就是目标哦！`;
        // 九宫格直接在格子里高亮目标格，不弹遮挡弹窗，点「💡 不会，教教我」可看完整图解
        openCoach(false, false, false);
      }
    }

    function finishRound() {
      if (ctx.roundFinished) return;
      ctx.roundFinished = true;
      clearTimeout(ctx.autoFinishTimer);
      playSfx('celebrate');
      const total = ctx.results.length;
      const gold = ctx.results.filter((r) => r === 'gold').length;
      const silver = Math.max(0, total - gold);
      const modName = ctx.moduleKey === 'all' ? '全模块综合模拟' : global.ExamEngine.MODULES_META[ctx.moduleKey].name;
      // 温和定位本轮最需要加强的 1 个模块（仅在全模块模拟且存在错题/提示题时）
      let weakestModule = null;
      if (ctx.moduleKey === 'all' && silver > 0) {
        const missCounts = {};
        ctx.results.forEach((res, i) => {
          if (res !== 'gold' && ctx.questions[i]?.module) {
            const m = ctx.questions[i].module;
            missCounts[m] = (missCounts[m] || 0) + 1;
          }
        });
        const topEntry = Object.entries(missCounts).sort((a, b) => b[1] - a[1])[0];
        if (topEntry && global.ExamEngine.MODULES_META[topEntry[0]]) {
          weakestModule = {
            key: topEntry[0],
            name: global.ExamEngine.MODULES_META[topEntry[0]].name,
            icon: global.ExamEngine.MODULES_META[topEntry[0]].icon,
            count: topEntry[1],
          };
        }
      }
      if (callbacks.onRoundFinish) {
        callbacks.onRoundFinish({
          total,
          gold,
          silver,
          modName: ctx.isVoyageLeg2 ? '第 2 站 · 星球思维探宝' : modName,
          moduleKey: ctx.moduleKey,
          weakestModule,
          isVoyageLeg2: ctx.isVoyageLeg2,
          missionAttempts: ctx.isVoyageLeg2 ? (ctx.missionAttempts || []).slice() : [],
          durationSec: ctx.roundStartTime ? Math.max(1, Math.round((Date.now() - ctx.roundStartTime) / 1000)) : 0,
        });
      } else {
        startSession();
      }
    }

    // -------------------- 事件绑定 --------------------
    $$('[data-comp-mod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.moduleKey = btn.dataset.compMod;
        $$('[data-comp-mod]').forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        playSfx('tap');
        startSession();
      });
    });

    $$('[data-comp-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.difficulty = btn.dataset.compDiff;
        $$('[data-comp-diff]').forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        playSfx('tap');
        startSession();
      });
    });

    $('#comp-options')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-opt-idx]');
      if (!btn || btn.disabled) return;
      handleOptionClick(Number(btn.dataset.optIdx), btn);
    });

    $('#comp-q-visual')?.addEventListener('click', (e) => {
      const cellBtn = e.target.closest('[data-grid-cell]');
      if (cellBtn && !cellBtn.disabled) {
        handleGridClick(cellBtn.dataset.gridCell);
        return;
      }
      const explodeBtn = e.target.closest('#btn-comp-explode');
      if (explodeBtn) {
        const q = ctx.questions[ctx.idx];
        if (!q || !q.interactiveCubeVoxels) return;
        ctx.cubeExploded = !ctx.cubeExploded;
        if (ctx.cubeExploded) ctx.usedExplode = true;
        playSfx('tap');
        const cubeSvg = global.ExamSvg.renderCubePileInteractiveSVG(q.interactiveCubeVoxels, 22, {
          explode: ctx.cubeExploded,
          showLayerCount: ctx.cubeExploded,
        });
        $('#comp-q-visual').innerHTML = `
          <div class="comp-cube-stage">
            ${cubeSvg}
            <button type="button" class="btn btn-sm btn-accent comp-explode-btn" id="btn-comp-explode">
              ${ctx.cubeExploded ? '🧲 合回原样' : '🪄 分层拆开看底层'}
            </button>
          </div>
        `;
      }
    });

    $('#btn-comp-speak')?.addEventListener('click', (e) => {
      const q = ctx.questions[ctx.idx];
      if (q) {
        ctx.speakCount += 1;
        speak(q.speakText || q.prompt, 'read', e.currentTarget);
      }
    });

    $('#btn-comp-autospeak')?.addEventListener('click', (e) => {
      ctx.autoSpeak = !ctx.autoSpeak;
      e.currentTarget.classList.toggle('is-active', ctx.autoSpeak);
      e.currentTarget.setAttribute('aria-pressed', String(ctx.autoSpeak));
      $('#comp-autospeak-lbl').textContent = ctx.autoSpeak ? '自动读题开' : '自动读题关';
      if (ctx.autoSpeak) {
        const q = ctx.questions[ctx.idx];
        if (q) {
          ctx.speakCount += 1;
          speak(q.speakText || q.prompt);
        }
      }
    });

    $('#btn-comp-coach')?.addEventListener('click', () => {
      playSfx('tap');
      openCoach(true, true, true);
    });

    $('#btn-comp-coach-speak')?.addEventListener('click', (e) => {
      speakCurrentCoachStep(e.currentTarget);
    });

    $$('[data-coach-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playSfx('tap');
        if (global.ReminderKit) global.ReminderKit.stopSpeaking();
        setCoachTab(btn.dataset.coachTab || 'visual');
      });
    });

    $('#btn-coach-escalate')?.addEventListener('click', () => {
      escalateCoachTier();
    });

    $('#btn-coach-replay')?.addEventListener('click', () => {
      playSfx('tap');
      renderCoachStep();
    });

    $('#coach-step-dots')?.addEventListener('click', (e) => {
      const dot = e.target.closest('[data-step-jump]');
      if (!dot || dot.disabled) return;
      playSfx('tap');
      ctx.coachStepIdx = Number(dot.dataset.stepJump) || 0;
      renderCoachStep();
    });

    $$('[data-ai-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.aiTheme = btn.dataset.aiTheme || 'lego';
        $$('[data-ai-theme]').forEach((b) => b.classList.toggle('is-active', b === btn));
      });
    });

    $('#btn-comp-ai-story')?.addEventListener('click', () => {
      playSfx('tap');
      callAiTutor('story');
    });
    $('#btn-comp-ai-socratic')?.addEventListener('click', () => {
      playSfx('tap');
      callAiTutor('socratic');
    });
    $('#btn-comp-ai-voice')?.addEventListener('click', () => {
      playSfx('tap');
      toggleVoiceQuestion();
    });
    $('#btn-comp-ai-replay')?.addEventListener('click', (e) => {
      if (ctx.lastAiReplyText) speak(ctx.lastAiReplyText, 'coach', e.currentTarget, ctx.lastAiChunks);
    });

    $('#btn-comp-similar')?.addEventListener('click', () => {
      const q = ctx.questions[ctx.idx];
      playSfx('tap');
      if (q) startSession(q.kindKey);
    });

    $('#btn-comp-help-similar')?.addEventListener('click', () => {
      const helpDlg = $('#comp-help-dialog');
      if (helpDlg && helpDlg.open) helpDlg.close();
      const q = ctx.questions[ctx.idx];
      playSfx('tap');
      if (q) startSession(q.kindKey);
    });

    $('#btn-comp-next')?.addEventListener('click', () => {
      // 若本题直接看了答案，不推进 idx / results，直接用同款新题替换当前位置补考！
      if (ctx.pendingReplaceRevealed) {
        const currQ = ctx.questions[ctx.idx];
        const freshQ = buildFreshSameKind(currQ);
        if (freshQ) {
          ctx.questions[ctx.idx] = freshQ;
        } else if (ctx.questions.length - ctx.idx > 1) {
          const [moved] = ctx.questions.splice(ctx.idx, 1);
          moved.isFollowup = true;
          ctx.questions.push(moved);
        }
        ctx.pendingReplaceRevealed = false;
        ctx.hadWrong = false;
        ctx.usedCoach = false;
        ctx.answered = false;
        ctx.cubeExploded = false;
        ctx.gridPlacedCell = '';
        renderQuestion();
        return;
      }
      if (ctx.idx >= ctx.questions.length - 1) {
        finishRound();
      } else {
        ctx.idx += 1;
        ctx.hadWrong = false;
        ctx.usedCoach = false;
        ctx.answered = false;
        ctx.cubeExploded = false;
        ctx.gridPlacedCell = '';
        renderQuestion();
      }
    });

    $('#btn-comp-restart')?.addEventListener('click', () => {
      playSfx('tap');
      startSession();
    });

    window.addEventListener('mathrocket:viewport', () => {
      fitCoachDialogLayout();
    });

    startSession();

    hubInstance = {
      startSession,
      refreshAiStatus: refreshAiStripVisibility,
      selectModule(modKey) {
        ctx.moduleKey = modKey || 'all';
        $$('[data-comp-mod]').forEach((b) => {
          const active = b.dataset.compMod === ctx.moduleKey;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        startSession();
      },
      startDailyVoyage(diff = 'standard', bonusMod = 'space') {
        ctx.moduleKey = 'all';
        ctx.difficulty = diff || 'standard';
        ctx.isVoyageLeg2 = true;
        ctx.sessionId = `voy2_${Date.now().toString(36)}`;
        ctx.missionAttempts = [];
        ctx.roundStartTime = Date.now();
        ctx.questions = buildDailyVoyageQuestions(ctx.difficulty, bonusMod, 5);
        ctx.idx = 0;
        ctx.results = [];
        ctx.roundFinished = false;
        ctx.pendingReplaceRevealed = false;
        clearTimeout(ctx.autoFinishTimer);
        ctx.hadWrong = false;
        ctx.usedCoach = false;
        ctx.answered = false;
        ctx.cubeExploded = false;
        ctx.gridPlacedCell = '';
        renderQuestion();
      },
      practiceKind(modKey, kindKey) {
        ctx.isVoyageLeg2 = false;
        ctx.sessionId = `kind_${Date.now().toString(36)}`;
        ctx.moduleKey = modKey || 'all';
        $$('[data-comp-mod]').forEach((b) => {
          const active = b.dataset.compMod === ctx.moduleKey;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        ctx.questions = buildRoundQuestions(ctx.moduleKey, ctx.difficulty, 8);
        if (kindKey && QUESTION_BUILDERS[kindKey]) {
          // 把最需要加强的同款题放在前 3 题连续举一反三！
          ctx.questions[0] = QUESTION_BUILDERS[kindKey](ctx.difficulty);
          ctx.questions[1] = QUESTION_BUILDERS[kindKey](ctx.difficulty);
          ctx.questions[2] = QUESTION_BUILDERS[kindKey](ctx.difficulty);
        }
        ctx.idx = 0;
        ctx.results = [];
        ctx.roundFinished = false;
        ctx.pendingReplaceRevealed = false;
        clearTimeout(ctx.autoFinishTimer);
        ctx.hadWrong = false;
        ctx.usedCoach = false;
        ctx.answered = false;
        ctx.cubeExploded = false;
        ctx.gridPlacedCell = '';
        renderQuestion();
      },
      startCustomQuestions(aiProblems, customTitle = 'AI 定制思维特训') {
        const list = (Array.isArray(aiProblems) ? aiProblems : [])
          .filter((p) => p && p.prompt && Array.isArray(p.options) && p.options.length >= 2)
          .map((p) => ({
            module: 'apply',
            kindKey: 'storyReverseOrMove',
            isAiCustom: true,
            type: 'choice',
            badge: `🤖 ${p.category || 'AI 定制题'}`,
            prompt: p.prompt,
            speakText: p.prompt,
            visualHtml: '',
            options: p.options.map((o, idx) => ({
              id: String(idx),
              label: o.label,
              correct: Boolean(o.correct),
            })),
            coachTitle: p.equation ? `参考算式：${p.equation}` : '💡 思路小提示',
            coachText: `${p.explain || ''}${p.parent_tip ? `（${p.parent_tip}）` : ''}`.trim() || '一步步圈出关键数字再算哦！',
          }));
        if (!list.length) return false;
        ctx.isVoyageLeg2 = false;
        ctx.sessionId = `aic_${Date.now().toString(36)}`;
        ctx.moduleKey = 'all';
        $$('[data-comp-mod]').forEach((b) => {
          const active = b.dataset.compMod === 'all';
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        ctx.questions = list;
        ctx.idx = 0;
        ctx.results = [];
        ctx.roundFinished = false;
        ctx.pendingReplaceRevealed = false;
        clearTimeout(ctx.autoFinishTimer);
        ctx.hadWrong = false;
        ctx.usedCoach = false;
        ctx.answered = false;
        ctx.cubeExploded = false;
        ctx.gridPlacedCell = '';
        renderQuestion();
        const badgeEl = $('#comp-q-badge');
        if (badgeEl && customTitle) badgeEl.textContent = `🤖 ${customTitle}`;
        return true;
      },
    };
    return hubInstance;
  }

  global.ComprehensiveHub = {
    init,
    practiceKind(modKey, kindKey) {
      if (hubInstance) hubInstance.practiceKind(modKey, kindKey);
    },
  };
})(window);
