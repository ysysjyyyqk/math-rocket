/* ==========================================================================
   exam-engine.js — 小学一年级数学综合试卷一键出卷引擎
   支持 4 档难度梯度（基础巩固 / 标准同步 / 思维进阶 / 培优挑战）、
   六大标准板块（选一选 / 填一填 / 口算大闯关 / 操作题 / 看图列式 / 解决问题）
   共 20 题完整生成、数学正确性自检、A4 双页试卷 + 第 3 页家长答案解析排版
   ========================================================================== */

(function (global) {
  'use strict';

  const MODULES_META = {
    num: {
      id: 'num',
      icon: '🔢',
      name: '数感与钟表',
      fullName: '模块一 · 数感与钟表专项',
      shortDesc: '看图写数、算理反推与拨珠推理、认识钟表、数轴组成、比多少与括号填空',
    },
    space: {
      id: 'space',
      icon: '🧱',
      name: '图形与空间',
      fullName: '模块二 · 图形与空间专项',
      shortDesc: '立体图形特征、3D积木分层数数（含隐藏块）、几和第几、九宫格方位与平面拼图',
    },
    logic: {
      id: 'logic',
      icon: '🔍',
      name: '规律与推理',
      fullName: '模块三 · 规律与推理专项',
      shortDesc: '图形代换与天平定量代换、周期与递增规律、点阵规律、数列分合砖块与同样多反推',
    },
    apply: {
      id: 'apply',
      icon: '📖',
      name: '图式与应用',
      fullName: '模块四 · 图式与应用专项',
      shortDesc: '策略选优与目标凑数、一图三式/大括号看图列式、积木减法、两问应用题与排队移多补少',
    },
  };

  const DIFFICULTY_META = {
    basic: {
      id: 'basic',
      label: '基础巩固',
      badge: '🌱 基础巩固卷',
      shortDesc: '10~20以内不进退位为主，图形规律直观，重在建立审题与计算信心',
      defaultTitle: '一年级数学第一学期综合练习（基础巩固卷）',
    },
    standard: {
      id: 'standard',
      label: '标准同步',
      badge: '📘 标准同步卷',
      shortDesc: '1:1 对标期末真题难度与六大题型，覆盖立体图形、数轴、一图三式与两步应用题',
      defaultTitle: '2026-2027 学年第一学期一年级数学综合练习',
    },
    advanced: {
      id: 'advanced',
      label: '思维进阶',
      badge: '🚀 思维进阶卷',
      shortDesc: '适当提高难度：20以内进退位、隐藏方块数数、反向方位、最大能填几、大括号列式与排队问题',
      defaultTitle: '一年级数学第一学期综合提优练习（思维进阶卷）',
    },
    challenge: {
      id: 'challenge',
      label: '培优挑战',
      badge: '🏆 培优挑战卷',
      shortDesc: '期末压轴拔高：3层隐藏积木、二阶数列、平衡等式、最大/最小能填几、排队重叠与逆向还原',
      defaultTitle: '一年级数学第一学期期末培优卷（拓展挑战）',
    },
  };

  /* ==================== 工具函数 ==================== */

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

  function escHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtOp(op) {
    return op === '-' ? '−' : '+';
  }

  /**
   * 经过重力支撑校验的 3D 积木堆叠库（每个 z>0 方块下方均有支撑）
   */
  const CUBE_PILES = {
    // 4 块（基础）
    p4_a: {
      count: 4,
      hidden: 0,
      voxels: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]],
      desc: '底层3个（角上压着1个）+ 上层1个 = 4个',
    },
    // 5 块（经典 Q18：后角 (0,0,0) 被完全遮挡）
    p5_step: {
      count: 5,
      hidden: 1,
      voxels: [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0], [0, 0, 1]],
      desc: '上层1个，底层有4个（上层下面藏着1个），共 1+4=5 个',
    },
    p5_sq: {
      count: 5,
      hidden: 1,
      voxels: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1]],
      desc: '底层摆成2×2共4个（后角藏着1个），上层1个，共 4+1=5 个',
      missingFor8: 3,
    },
    // 6 块（进阶/标准）
    p6_two: {
      count: 6,
      hidden: 1,
      voxels: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1]],
      desc: '底层4个（后角藏着1个），上层2个，共 4+2=6 个',
      missingFor8: 2,
    },
    p6_tower: {
      count: 6,
      hidden: 1,
      voxels: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [0, 0, 2]],
      desc: '底层4个（塔底藏着1个），第2层1个，第3层1个，共 4+1+1=6 个',
    },
    // 7 块（进阶/培优）
    p7_almost8: {
      count: 7,
      hidden: 1,
      voxels: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1]],
      desc: '底层4个（后角藏着1个），上层3个，共 4+3=7 个',
      missingFor8: 1,
    },
    p7_stairs: {
      count: 7,
      hidden: 2,
      voxels: [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1]],
      desc: '底层5个（里面藏着2个支撑块），上层2个，共 5+2=7 个',
    },
    // 8 块（培优 3 层）
    p8_tower: {
      count: 8,
      hidden: 2,
      voxels: [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 0, 2]],
      desc: '底层5个，第2层2个，第3层1个，共 5+2+1=8 个',
    },
    // 9 块（培优大阶梯）
    p9_stairs: {
      count: 9,
      hidden: 3,
      voxels: [
        [0, 0, 0], [1, 0, 0], [2, 0, 0],
        [0, 1, 0], [1, 1, 0],
        [0, 2, 0],
        [0, 0, 1], [1, 0, 1], [0, 1, 1],
      ],
      desc: '底层6个（里面压着3个），上层3个，共 6+3=9 个',
    },
  };

  /* ==================== 一、选一选（Q1 ~ Q5） ==================== */

  function genQ1(diff, svg) {
    const variants = diff === 'basic'
      ? ['fold4', 'roll0', 'stable']
      : diff === 'standard'
        ? ['fold4', 'roll0', 'stamp-circle', 'stable']
        : ['fold4', 'fold3', 'roll0', 'stamp-circle', 'stamp-square', 'stable'];
    const v = pick(variants);

    if (v === 'fold4') {
      const opts = shuffle([
        { html: svg.renderSolidSVG('cuboid-v', 40), label: '长方体', correct: true },
        { html: svg.renderSolidSVG('cylinder-v', 40), label: '圆柱', correct: false },
        { html: svg.renderSolidSVG('cuboid-h', 34), label: '矮长方体', correct: false },
      ]);
      return {
        qNum: 1,
        layout: 'visual-choice',
        promptHtml: `一张长方形纸沿折痕围起来，可以围成什么形状？<span class="ex-inline-diag">${svg.renderPaperFoldDiagram('fold4')}</span>`,
        options: opts,
        answerText: `选第 ${opts.findIndex((o) => o.correct) + 1} 个（竖立长方体）`,
        explainText: '纸上有 3 条折痕，把纸分成 4 个相等的长方形侧面，围起来正好是一个四面竖立的长方体。',
      };
    }

    if (v === 'roll0') {
      const opts = shuffle([
        { html: svg.renderSolidSVG('cylinder-v', 40), label: '圆柱', correct: true },
        { html: svg.renderSolidSVG('cuboid-v', 40), label: '长方体', correct: false },
        { html: svg.renderSolidSVG('sphere', 38), label: '球', correct: false },
      ]);
      return {
        qNum: 1,
        layout: 'visual-choice',
        promptHtml: `把一张长方形纸不折痕、平滑地卷起来，可以卷成什么形状？<span class="ex-inline-diag">${svg.renderPaperFoldDiagram('roll0')}</span>`,
        options: opts,
        answerText: `选第 ${opts.findIndex((o) => o.correct) + 1} 个（圆柱）`,
        explainText: '没有棱角、平滑弯曲围起来形成曲面，上下两头是圆的，所以是圆柱。',
      };
    }

    if (v === 'fold3') {
      const opts = shuffle([
        { html: svg.renderSolidSVG('prism', 40), label: '三棱柱', correct: true },
        { html: svg.renderSolidSVG('cuboid-v', 40), label: '长方体', correct: false },
        { html: svg.renderSolidSVG('cylinder-v', 40), label: '圆柱', correct: false },
      ]);
      return {
        qNum: 1,
        layout: 'visual-choice',
        promptHtml: `一张长方形纸沿 2 条折痕围起来，可以围成什么形状？<span class="ex-inline-diag">${svg.renderPaperFoldDiagram('fold3')}</span>`,
        options: opts,
        answerText: `选第 ${opts.findIndex((o) => o.correct) + 1} 个（三棱柱）`,
        explainText: '2 条折痕把纸分成 3 个侧面，首尾相接形成上下三角形的三棱柱。',
      };
    }

    if (v === 'stable') {
      const opts = shuffle([
        { html: svg.renderStackStabilitySVG('stable'), label: '长方体在下、正方体在上', correct: true },
        { html: svg.renderStackStabilitySVG('sphere-bottom'), label: '球在下、正方体在上', correct: false },
        { html: svg.renderStackStabilitySVG('cyl-roll'), label: '横放圆柱在下、正方体在上', correct: false },
      ]);
      return {
        qNum: 1,
        layout: 'visual-choice',
        promptHtml: '下面哪一组积木搭得最稳，不容易滚落？',
        options: opts,
        answerText: `选第 ${opts.findIndex((o) => o.correct) + 1} 个（长方体垫底最稳）`,
        explainText: '球和横放的圆柱都有曲面容易滚动，只有平平的面贴在一起才搭得最稳。',
      };
    }

    // stamp-circle / stamp-square
    const targetShape = v === 'stamp-circle' ? 'circle' : 'square';
    const targetName = targetShape === 'circle' ? '圆形' : '正方形';
    const rightSolid = targetShape === 'circle' ? 'cylinder-v' : 'cube';
    const wrong1 = targetShape === 'circle' ? 'cube' : 'cylinder-v';
    const wrong2 = 'sphere';
    const opts = shuffle([
      { html: svg.renderSolidSVG(rightSolid, 40), label: targetShape === 'circle' ? '圆柱' : '正方体', correct: true },
      { html: svg.renderSolidSVG(wrong1, 40), label: targetShape === 'circle' ? '正方体' : '圆柱', correct: false },
      { html: svg.renderSolidSVG(wrong2, 38), label: '球', correct: false },
    ]);
    return {
      qNum: 1,
      layout: 'visual-choice',
      promptHtml: `用下面哪个立体图形的底面，可以直接印画出 ${svg.renderFlatShapeSVG(targetShape, 20)}（${targetName}）？`,
      options: opts,
      answerText: `选第 ${opts.findIndex((o) => o.correct) + 1} 个（${targetShape === 'circle' ? '圆柱' : '正方体'}）`,
      explainText: targetShape === 'circle'
        ? '圆柱上下两个平平的面是圆形；球没有平面印不出来，正方体印出的是正方形。'
        : '正方体 6 个面都是平平的正方形，可以直接印画出正方形。',
    };
  }

  function genQ2(diff, svg) {
    if (diff === 'basic') {
      const mode = pick(['bigcube', 'count4']);
      if (mode === 'bigcube') {
        const opts = [
          { text: '4 个', correct: false },
          { text: '8 个', correct: true },
          { text: '6 个', correct: false },
        ];
        return {
          qNum: 2,
          layout: 'text-choice',
          promptHtml: '至少用几个相同的小正方体，可以拼成一个较大的正方体？',
          options: opts,
          answerText: '8 个',
          explainText: '大正方体需要前排2个、后排2个（底层4个），上面再摆同样的4个，共 4+4=8 个。',
        };
      }
      const pile = CUBE_PILES.p4_a;
      const opts = [
        { text: '3 个', correct: false },
        { text: '4 个', correct: true },
        { text: '5 个', correct: false },
      ];
      return {
        qNum: 2,
        layout: 'text-choice',
        promptHtml: `数一数，右图一共用了几个相同的小正方体？<span class="ex-inline-diag">${svg.renderCubePileSVG(pile.voxels, 12)}</span>`,
        options: opts,
        answerText: '4 个',
        explainText: pile.desc,
      };
    }

    if (diff === 'standard') {
      const mode = pick(['bigcube', 'count5']);
      if (mode === 'bigcube') {
        const opts = [
          { text: '4 个', correct: false },
          { text: '8 个', correct: true },
          { text: '9 个', correct: false },
        ];
        return {
          qNum: 2,
          layout: 'text-choice',
          promptHtml: '至少用几个相同的小正方体可以拼成一个较大的正方体？',
          options: opts,
          answerText: '8 个',
          explainText: '拼成一个较大正方体需要 2 层、每层 4 个，至少 4+4=8 个小正方体。',
        };
      }
      const pile = pick([CUBE_PILES.p5_sq, CUBE_PILES.p6_two]);
      const ans = pile.count;
      const opts = [
        { text: `${ans - 1} 个`, correct: false },
        { text: `${ans} 个`, correct: true },
        { text: `${ans + 1} 个`, correct: false },
      ];
      return {
        qNum: 2,
        layout: 'text-choice',
        promptHtml: `数一数，右图一共用了几个相同的小正方体？<span class="ex-inline-diag">${svg.renderCubePileSVG(pile.voxels, 12)}</span>`,
        options: opts,
        answerText: `${ans} 个`,
        explainText: `${pile.desc}（提醒孩子分层数，别漏掉压在底下的方块）。`,
      };
    }

    // advanced / challenge：不完整 2x2x2 补缺（至少再添几个）或 3层隐藏方块计数
    const mode = pick(['missing', 'count-hard']);
    if (mode === 'missing') {
      const pile = pick([CUBE_PILES.p5_sq, CUBE_PILES.p6_two, CUBE_PILES.p7_almost8]);
      const need = pile.missingFor8;
      const rawChoices = need === 1 ? [1, 2, 3] : (need === 2 ? [1, 2, 3] : [2, 3, 4]);
      const opts = rawChoices.map((n) => ({ text: `${n} 个`, correct: n === need }));
      return {
        qNum: 2,
        layout: 'text-choice',
        promptHtml: `要拼成一个较大的正方体，右图至少还需要再添几个小正方体？<span class="ex-inline-diag">${svg.renderCubePileSVG(pile.voxels, 12)}</span>`,
        options: opts,
        answerText: `${need} 个`,
        explainText: `拼大正方体一共需要 8 个，图中已有 ${pile.count} 个（${pile.desc}），还差 8−${pile.count}=${need} 个。`,
      };
    }

    const pile = diff === 'challenge'
      ? pick([CUBE_PILES.p8_tower, CUBE_PILES.p9_stairs])
      : pick([CUBE_PILES.p6_tower, CUBE_PILES.p7_stairs]);
    const ans = pile.count;
    const opts = [
      { text: `${ans - 2} 个`, correct: false },
      { text: `${ans - 1} 个`, correct: false },
      { text: `${ans} 个`, correct: true },
    ];
    return {
      qNum: 2,
      layout: 'text-choice',
      promptHtml: `仔细观察，右图一共用了几个相同的小正方体？<span class="ex-inline-diag">${svg.renderCubePileSVG(pile.voxels, 11)}</span>`,
      options: opts,
      answerText: `${ans} 个`,
      explainText: `${pile.desc}。分层数最不容易漏掉被遮挡的底层积木！`,
    };
  }

  function genQ3(diff) {
    const scenarios = [
      { act: '拍皮球', verb: '拍了', unit: '下' },
      { act: '跳绳', verb: '跳了', unit: '下' },
      { act: '踢毽子', verb: '踢了', unit: '个' },
      { act: '折纸鹤', verb: '折了', unit: '只' },
    ];
    const names = shuffle(['小优', '小可', '小新', '乐乐', '朵朵', '天天', '轩轩', '果果']).slice(0, 3);
    const sc = pick(scenarios);

    if (diff === 'basic' || diff === 'standard') {
      const low = randInt(10, 14);
      const high = low + randInt(4, 6);
      const ans = randInt(low + 1, high - 1);
      const d1 = low - randInt(1, 2);
      const d2 = high + randInt(1, 2);
      const opts = [
        { text: `${d1}${sc.unit}`, correct: false },
        { text: `${ans}${sc.unit}`, correct: true },
        { text: `${d2}${sc.unit}`, correct: false },
      ];
      return {
        qNum: 3,
        layout: 'text-choice',
        promptHtml: `小朋友们${sc.act}，${names[0]}${sc.verb} ${low} ${sc.unit}，${names[1]}${sc.verb} ${high} ${sc.unit}，${names[2]}${sc.verb.replace('了', '')}的数量比${names[0]}多，比${names[1]}少。${names[2]}可能${sc.verb}多少${sc.unit}？`,
        options: opts,
        answerText: `${ans}${sc.unit}`,
        explainText: `比 ${low} 多且比 ${high} 少的数在 ${low + 1}~${high - 1} 之间，选项中只有 ${ans} 符合。`,
      };
    }

    // advanced / challenge：双重条件（区间 + 单双数/更接近谁）
    const low = randInt(10, 13);
    const high = low + 6; // 区间宽 5 个数，必有单数也有双数
    const wantEven = pick([true, false]);
    const validInRange = [];
    const wrongInRange = [];
    for (let x = low + 1; x < high; x++) {
      if ((x % 2 === 0) === wantEven) validInRange.push(x);
      else wrongInRange.push(x);
    }
    const ans = pick(validInRange);
    const d1 = pick(wrongInRange); // 落在区间内但奇偶不符（防只看区间不看后半句！）
    const d2 = high + randInt(1, 2);
    const sortedOpts = [d1, ans, d2].sort((a, b) => a - b);
    const opts = sortedOpts.map((v) => ({ text: `${v}${sc.unit}`, correct: v === ans }));
    const parityTxt = wantEven ? '双数' : '单数';

    return {
      qNum: 3,
      layout: 'text-choice',
      promptHtml: `小朋友们${sc.act}，${names[0]}${sc.verb} ${low} ${sc.unit}，${names[1]}${sc.verb} ${high} ${sc.unit}，${names[2]}${sc.verb.replace('了', '')}的比${names[0]}多、比${names[1]}少，而且是个<strong>${parityTxt}</strong>。${names[2]}可能${sc.verb}多少${sc.unit}？`,
      options: opts,
      answerText: `${ans}${sc.unit}`,
      explainText: `同时满足“在 ${low} 和 ${high} 之间”且是“${parityTxt}”，${d1} 虽然在区间内但不是${parityTxt}，只有 ${ans} 符合！`,
    };
  }

  function genQ4(diff, svg) {
    const solidNames = {
      'cuboid-h': '长方体',
      'cuboid-v': '竖长方体',
      'cube': '正方体',
      'cylinder-h': '圆柱',
      'cylinder-v': '竖圆柱',
      'sphere': '球',
    };

    let unit, shownLen, askOffset;
    if (diff === 'basic') {
      const pool = shuffle(['cuboid-h', 'cube', 'cylinder-h', 'sphere']).slice(0, 2);
      unit = [pool[0], pool[1]];
      shownLen = 6;
      askOffset = 0; // 下一个
    } else if (diff === 'standard') {
      const pool = shuffle(['cuboid-h', 'cube', 'cylinder-h', 'sphere']).slice(0, 3);
      unit = [pool[0], pool[1], pool[2]];
      shownLen = 8; // A B C A B C A B -> C（完全对标原卷！）
      askOffset = 0;
    } else if (diff === 'advanced') {
      const pool = shuffle(['cuboid-h', 'cube', 'cylinder-h', 'sphere']).slice(0, 3);
      const mode = pick(['abc-2nd', 'aabb']);
      if (mode === 'abc-2nd') {
        unit = [pool[0], pool[1], pool[2]];
        shownLen = 7; // A B C A B C A -> 下一个B，第2个是C！
        askOffset = 1;
      } else {
        unit = [pool[0], pool[0], pool[1], pool[2]];
        shownLen = 9; // A A B C A A B C A -> 下一个A
        askOffset = 0;
      }
    } else {
      const pool = shuffle(['cuboid-h', 'cube', 'cylinder-h', 'sphere']).slice(0, 3);
      unit = [pool[0], pool[1], pool[1], pool[2]];
      shownLen = 9; // A B B C A B B C A -> 第2个是B
      askOffset = 1;
    }

    const seq = [];
    for (let i = 0; i < shownLen; i++) seq.push(unit[i % unit.length]);
    const ansType = unit[(shownLen + askOffset) % unit.length];
    const uniqueTypes = Array.from(new Set(unit));
    while (uniqueTypes.length < 3) {
      const extra = pick(['cuboid-h', 'cube', 'cylinder-h', 'sphere']);
      if (!uniqueTypes.includes(extra)) uniqueTypes.push(extra);
    }
    const opts = shuffle(uniqueTypes.slice(0, 3)).map((t) => ({
      html: svg.renderSolidSVG(t, 34),
      label: solidNames[t],
      correct: t === ansType,
    }));

    const seqHtml = seq.map((t) => svg.renderSolidSVG(t, 28)).join('');
    const askText = askOffset === 0
      ? '按照图形的排列规律接着往后摆，下一个摆什么？'
      : '按照图形的排列规律接着往后摆，<strong>后面第 2 个</strong>摆什么？';

    const unitNames = unit.map((t) => solidNames[t]).join('、');
    return {
      qNum: 4,
      layout: 'seq-choice',
      seqHtml,
      promptHtml: askText,
      options: opts,
      answerText: `选第 ${opts.findIndex((o) => o.correct) + 1} 个（${solidNames[ansType]}）`,
      explainText: `每 ${unit.length} 个为一组重复出现（${unitNames}），分组圈出来数，答案是 ${solidNames[ansType]}。`,
    };
  }

  function genQ5(diff, svg) {
    const kids = shuffle(['小军', '小红', '小华', '乐乐', '天天', '朵朵']).slice(0, 3);
    const items = [
      { thing: '饼干', unit: '块', verb: '吃了' },
      { thing: '草莓', unit: '颗', verb: '吃了' },
      { thing: '贴纸', unit: '张', verb: '用了' },
      { thing: '糖果', unit: '颗', verb: '吃了' },
    ];
    const it = pick(items);
    const nums = shuffle([2, 3, 4, 5, 6, 7, 8]).slice(0, 3);

    const askMost = diff === 'basic' ? true : pick([true, false]);
    const reversePrompt = (diff === 'advanced' || diff === 'challenge') && pick([true, false]);

    let promptHtml, opts, answerText, explainText;

    if (!reversePrompt) {
      // 标准原卷型：分到同样多，告诉吃了多少，问谁剩下的最多/最少
      const targetVal = askMost ? Math.min(...nums) : Math.max(...nums);
      promptHtml = `3 名同学分到了<strong>同样多</strong>的${it.thing}，谁剩下的${it.thing}${askMost ? '最多' : '最少'}？`;
      opts = kids.map((name, i) => ({
        name,
        svg: svg.renderKidSpeechSVG(i, `我${it.verb}${nums[i]}${it.unit}。`),
        correct: nums[i] === targetVal,
      }));
      const winner = kids[nums.indexOf(targetVal)];
      answerText = winner;
      explainText = askMost
        ? `原本同样多，${it.verb.replace('了', '')}得越少，剩下的就越多！${winner}只${it.verb}${targetVal}${it.unit}，所以剩得最多。`
        : `原本同样多，${it.verb.replace('了', '')}得越多，剩下的就越少！${winner}${it.verb}${targetVal}${it.unit}，所以剩得最少。`;
    } else {
      // 进阶逆向型：分到同样多，告诉还剩多少，问谁吃得最多/最少
      const targetVal = askMost ? Math.min(...nums) : Math.max(...nums);
      promptHtml = `3 名同学分到了<strong>同样多</strong>的${it.thing}，谁${it.verb.replace('了', '')}得${askMost ? '最多' : '最少'}？`;
      opts = kids.map((name, i) => ({
        name,
        svg: svg.renderKidSpeechSVG(i, `我还剩${nums[i]}${it.unit}。`),
        correct: nums[i] === targetVal,
      }));
      const winner = kids[nums.indexOf(targetVal)];
      answerText = winner;
      explainText = askMost
        ? `原本同样多，剩下的越少说明${it.verb.replace('了', '')}得越多！${winner}只剩${targetVal}${it.unit}，所以${it.verb.replace('了', '')}得最多。`
        : `原本同样多，剩下的越多说明${it.verb.replace('了', '')}得越少！${winner}还剩${targetVal}${it.unit}，所以${it.verb.replace('了', '')}得最少。`;
    }

    return {
      qNum: 5,
      layout: 'speech-choice',
      promptHtml,
      options: opts,
      answerText,
      explainText,
    };
  }

  /* ==================== 二、填一填（Q6 ~ Q11） ==================== */

  function genQ6(diff, svg) {
    // 4 幅图：果盘(5~9) / 计数器(10或20或11~19) / 小棒(11~19) / 分组图标(11~18)
    const n1 = randInt(5, 9);
    const n2 = diff === 'basic'
      ? pick([10, 12, 13, 14, 15])
      : pick([10, 20, 11, 14, 16, 18, 19]);
    let n3 = randInt(11, 19);
    while (n3 === n2) n3 = randInt(11, 19);
    let n4 = randInt(11, 18);
    while (n4 === n2 || n4 === n3) n4 = randInt(11, 18);

    const items = [
      { svg: svg.renderFruitPlateSVG(n1, pick(['apple', 'tomato'])), ans: n1 },
      { svg: svg.renderAbacusSVG(n2), ans: n2 },
      { svg: svg.renderSticksSVG(n3), ans: n3 },
      { svg: svg.renderGroupedIconsSVG(n4, pick(['pear', 'cherry', 'star'])), ans: n4 },
    ];

    return {
      qNum: 6,
      items,
      answerText: items.map((x) => x.ans).join('、'),
      explainText: `依次为 ${items.map((x) => x.ans).join('、')}（注意计数器个位无珠子时要写 0 占位，一捆小棒是 10 根）。`,
    };
  }

  function genQ7(diff, svg) {
    const start = pick([8, 9, 10]);
    const count = 11; // 如 9..19
    const blanks = [start + 1, start + 2, start + 6, start + 7]; // 4个空位，如 10,11,15,16
    const nonBlanks = [];
    for (let i = 0; i < count; i++) {
      const v = start + i;
      if (!blanks.includes(v) && v >= 11 && v <= 19) nonBlanks.push(v);
    }
    const compNum = pick(nonBlanks);
    const compTens = Math.floor(compNum / 10);
    const compOnes = compNum % 10;

    // Sub-question (2)
    let sub2Prompt, sub2Ans;
    if (diff === 'basic' || diff === 'standard') {
      sub2Prompt = `${compNum} 是由（　　）个十和（　　）个一组成的。`;
      sub2Ans = `${compTens}、${compOnes}`;
    } else {
      sub2Prompt = `由 ${compTens} 个十和 ${compOnes} 个一组成的数是（　　），与它相邻的两个数是（　　）和（　　）。`;
      sub2Ans = `${compNum}、${compNum - 1}、${compNum + 1}`;
    }

    // Sub-question (3)
    let sub3Prompt, sub3Ans;
    if (diff === 'basic' || diff === 'standard') {
      const k = pick([8, 9, 14, 15, 19]);
      sub3Prompt = `${k} 个一是（　　），再添上 1 个一是（　　）。`;
      sub3Ans = `${k}、${k + 1}`;
    } else {
      const add = pick([2, 3, 4]);
      const base = 20 - add;
      sub3Prompt = `${base} 里面有（　　）个一，再添上 ${add} 个一就是（　　），也就是（　　）个十。`;
      sub3Ans = `${base}、20、2`;
    }

    // Sub-question (4)：确保最接近 refNum 的填入数严格唯一
    const maxB = Math.max(...blanks);
    const minB = Math.min(...blanks);
    const refNum = blanks[2] - 1; // 距离 blanks[2] 为 1，距离其他填入数 >= 2
    const closest = blanks[2];
    const sub4Prompt = `填出的数中，最大的是（　　），最小的是（　　），（　　）最接近 ${refNum}。`;
    const sub4Ans = `${maxB}、${minB}、${closest}`;

    return {
      qNum: 7,
      nlSvg: svg.renderFillNumberLineSVG(start, count, blanks),
      subPrompts: [
        '在 □ 里填上合适的数。',
        sub2Prompt,
        sub3Prompt,
        sub4Prompt,
      ],
      answerText: `(1) ${blanks.join('、')}；(2) ${sub2Ans}；(3) ${sub3Ans}；(4) ${sub4Ans}`,
      explainText: `第(4)问只从“填出的 4 个数（${blanks.join('、')}）”里找最大、最小和最接近 ${refNum} 的数，别选成题目原本印好的数！`,
    };
  }

  function genQ8(diff, svg) {
    // (1) 数列规律
    let seqGiven, seqAns, seqRule;
    if (diff === 'basic') {
      const step = pick([1, 2]);
      const s0 = step === 1 ? randInt(8, 13) : pick([2, 4, 6]);
      seqGiven = [0, 1, 2, 3].map((i) => s0 + i * step);
      seqAns = [4, 5].map((i) => s0 + i * step);
      seqRule = `每次加 ${step}`;
    } else if (diff === 'standard') {
      const mode = pick(['add3', 'sub2', 'add2']);
      if (mode === 'add3') {
        const s0 = randInt(1, 4);
        seqGiven = [0, 1, 2, 3].map((i) => s0 + i * 3);
        seqAns = [4, 5].map((i) => s0 + i * 3);
        seqRule = '每次加 3';
      } else if (mode === 'sub2') {
        const s0 = pick([18, 19, 20]);
        seqGiven = [0, 1, 2, 3].map((i) => s0 - i * 2);
        seqAns = [4, 5].map((i) => s0 - i * 2);
        seqRule = '每次减 2';
      } else {
        const s0 = pick([3, 5, 7]);
        seqGiven = [0, 1, 2, 3].map((i) => s0 + i * 2);
        seqAns = [4, 5].map((i) => s0 + i * 2);
        seqRule = '每次加 2';
      }
    } else if (diff === 'advanced') {
      const mode = pick(['inc-diff', 'sub3']);
      if (mode === 'inc-diff') {
        const s0 = pick([1, 2]);
        // +1, +2, +3, +4, +5
        const full = [s0, s0 + 1, s0 + 3, s0 + 6, s0 + 10, s0 + 15];
        seqGiven = full.slice(0, 4);
        seqAns = full.slice(4);
        seqRule = '相邻两数依次多加 1、2、3、4、5';
      } else {
        const s0 = pick([19, 20]);
        seqGiven = [0, 1, 2, 3].map((i) => s0 - i * 3);
        seqAns = [4, 5].map((i) => s0 - i * 3);
        seqRule = '每次减 3';
      }
    } else {
      const mode = pick(['fib', 'twin']);
      if (mode === 'fib') {
        seqGiven = [1, 2, 3, 5];
        seqAns = [8, 13];
        seqRule = '前两个数相加等于后一个数（1+2=3, 2+3=5, 3+5=8, 5+8=13）';
      } else {
        seqGiven = [2, 10, 4, 10, 6, 10];
        seqAns = [8, 10];
        seqRule = '隔一个看：单数位每次加 2（2,4,6,8），双数位不变都是 10';
      }
    }

    // (2) 图形递增规律（原卷扣分点强化！）
    const [symA, symB] = pick([['△', '○'], ['□', '★'], ['○', '◇'], ['△', '□']]);
    const blankCnt = (diff === 'basic' || diff === 'standard') ? 5 : 6;
    const patShown = `${symA} ${symB} ${symA} ${symB} ${symB} ${symA} ${symB} ${symB} ${symB}`;
    const patAnsArr = blankCnt === 5
      ? [symA, symB, symB, symB, symB]
      : [symA, symB, symB, symB, symB, symA];
    const patBlanks = Array(blankCnt).fill('（　）').join('');

    // (3) 数字分合砖块塔
    const makePair = (lo, hi) => {
      const top = randInt(lo, hi);
      const left = randInt(1, top - 1);
      return { top, left, right: top - left };
    };
    const hiBound = (diff === 'basic') ? 10 : 18;
    const b1 = { ...makePair(6, 9), blank: 'none' };
    const b2 = { ...makePair(7, 10), blank: 'none' };
    const b3 = { ...makePair(diff === 'basic' ? 6 : 11, hiBound), blank: 'top' };
    const b4 = { ...makePair(diff === 'basic' ? 8 : 13, hiBound), blank: pick(['left', 'right']) };
    const bricks = [b1, b2, b3, b4];
    const b4Ans = b4.blank === 'left' ? b4.left : b4.right;

    return {
      qNum: 8,
      sub1Html: `${seqGiven.join('、')}、（　　）、（　　）。`,
      sub2Html: `${patShown} ${patBlanks}`,
      bricksSvg: svg.renderNumberBricksSVG(bricks, false),
      bricksAnsSvg: svg.renderNumberBricksSVG(bricks, true),
      answerText: `(1) ${seqAns.join('、')}；(2) ${patAnsArr.join(' ')}；(3) 上填 ${b3.top}，下填 ${b4Ans}`,
      explainText: `(1) ${seqRule}；(2) ${symA} 每次都是 1 个不变，${symB} 每次多 1 个（1→2→3→4个）；(3) 上面数等于下面两数之和。`,
    };
  }

  function genQ9(diff) {
    const items = [];
    const usedKey = new Set();

    const pushItem = (leftText, leftVal, rightText, rightVal) => {
      const key = `${leftText}|${rightText}`;
      if (usedKey.has(key)) return false;
      usedKey.add(key);
      const sym = leftVal > rightVal ? '>' : (leftVal < rightVal ? '<' : '=');
      items.push({ leftText, leftVal, rightText, rightVal, sym });
      return true;
    };

    const makeNumPair = () => {
      let a = randInt(4, 19);
      let b = randInt(4, 19);
      if (a === b) b = Math.min(20, b + 1);
      return [String(a), a, String(b), b];
    };

    const makeCarryExpr = () => {
      const a = randInt(4, 9);
      const b = randInt(11 - a, 9);
      return [`${a}+${b}`, a + b];
    };

    const makeBorrowExpr = () => {
      const a = randInt(11, 18);
      const b = randInt(a - 9, 9);
      return [`${a}−${b}`, a - b];
    };

    const makeSimpleExpr = () => {
      if (pick([true, false])) {
        const a = randInt(10, 15);
        const b = randInt(1, 19 - a);
        return [`${a}+${b}`, a + b];
      }
      const a = randInt(12, 19);
      const b = randInt(1, a % 10 || 4);
      return [`${a}−${b}`, a - b];
    };

    if (diff === 'basic') {
      while (items.length < 4) pushItem(...makeNumPair());
      while (items.length < 8) {
        const a = randInt(2, 8);
        const b = randInt(1, 10 - a);
        const target = a + b + pick([-1, 0, 1]);
        pushItem(`${a}+${b}`, a + b, String(Math.max(1, target)), Math.max(1, target));
      }
    } else if (diff === 'standard') {
      // 4 道纯数比大小 + 4 道算式比大小（含巧比和相等）
      while (items.length < 4) pushItem(...makeNumPair());
      // 1 道加一个正数一定变大
      const c1 = randInt(11, 15);
      const d1 = randInt(2, 4);
      pushItem(`${c1}+${d1}`, c1 + d1, String(c1), c1);
      // 1 道同被减数比减数（减得越多剩得越少）
      const c2 = randInt(14, 18);
      const s1 = randInt(3, 5);
      pushItem(`${c2}−${s1}`, c2 - s1, `${c2}−${s1 - 1}`, c2 - (s1 - 1));
      // 1 道凑十相等
      const e1 = randInt(2, 8);
      const e2 = 10 - e1;
      const e3 = randInt(12, 18);
      pushItem(`${e1}+${e2}`, 10, `${e3}−${e3 - 10}`, 10);
      // 1 道减法与原数比
      const c3 = randInt(10, 16);
      pushItem(`${c3}−1`, c3 - 1, String(c3), c3);
    } else {
      // advanced / challenge：全部为双边/进退位算式比较（保证包含 > < =）
      // 1. 同数加不同数 / 同数减不同数
      const base = randInt(13, 17);
      const k = randInt(5, 8);
      pushItem(`${base}−${k}`, base - k, `${base}−${k + 1}`, base - (k + 1));
      // 2. 相等（进位加 = 进位加）
      const a1 = randInt(6, 9);
      const b1 = randInt(12 - a1, 8);
      const sum1 = a1 + b1;
      const a2 = a1 > 6 ? a1 - 1 : a1 + 1;
      const b2 = sum1 - a2;
      pushItem(`${a1}+${b1}`, sum1, `${a2}+${b2}`, sum1);
      // 3. 退位减相等
      const m1 = randInt(13, 17);
      const n1 = randInt(5, 8);
      pushItem(`${m1}−${n1}`, m1 - n1, `${m1 - 1}−${n1 - 1}`, m1 - n1);
      // 4~8. 进退位算式对比
      let guard = 0;
      while (items.length < 8 && guard++ < 60) {
        const [le, lv] = pick([true, false]) ? makeCarryExpr() : makeBorrowExpr();
        const useRightExpr = diff === 'challenge' || items.length >= 5;
        if (useRightExpr) {
          const [re, rv] = lv >= 11 ? makeCarryExpr() : makeBorrowExpr();
          if (Math.abs(lv - rv) <= 3 && le !== re) pushItem(le, lv, re, rv);
        } else {
          const rv = lv + pick([-2, -1, 0, 1, 2]);
          if (rv >= 2 && rv <= 20) pushItem(le, lv, String(rv), rv);
        }
      }
      while (items.length < 8) {
        const [le, lv] = makeSimpleExpr();
        const rv = lv + pick([-1, 0, 1]);
        pushItem(le, lv, String(rv), rv);
      }
    }

    const ordered = shuffle(items);
    return {
      qNum: 9,
      items: ordered,
      answerText: ordered.map((x) => x.sym).join('  '),
      explainText: '做算式比大小时，先把算式得数轻轻写在下面再比较，能观察规律（如被减数相同、减得越多剩得越少）的题更快更准！',
    };
  }

  function genQ10(diff, svg) {
    // 严格保证：4类图形全出现，且用来问“从左数第几个 / 从右数第几个”的 2 个目标图形在整排中唯一出现！
    const total = diff === 'basic' ? 7 : (diff === 'standard' ? 8 : 9);
    // 固定包含 1 个唯一的 'sphere' 和 1 个唯一的 'cuboid-h'（躺着的长方体），其余为 cuboid-v / cube / cylinder-v / cylinder-h
    const baseRow = ['sphere', 'cuboid-h', 'cube', 'cylinder-v', 'cuboid-v'];
    const fillers = ['cube', 'cylinder-v', 'cylinder-h', 'cuboid-v'];
    while (baseRow.length < total) {
      baseRow.push(pick(fillers));
    }

    // 洗牌直到 sphere 和 cuboid-h 的位置间距 >= 2（便于进阶问“它们之间有几个”）
    let row = shuffle(baseRow);
    for (let tries = 0; tries < 25; tries++) {
      const p1 = row.indexOf('cuboid-h');
      const p2 = row.indexOf('sphere');
      if (Math.abs(p1 - p2) >= 2 && p1 > 0 && p2 < total - 1) break;
      row = shuffle(baseRow);
    }

    const cntCuboid = row.filter((t) => t === 'cuboid-v' || t === 'cuboid-h').length;
    const cntCube = row.filter((t) => t === 'cube').length;
    const cntCyl = row.filter((t) => t === 'cylinder-v' || t === 'cylinder-h').length;
    const cntSphere = row.filter((t) => t === 'sphere').length;

    const idxCuboidH = row.indexOf('cuboid-h'); // 0-based
    const idxSphere = row.indexOf('sphere');
    const leftPosCuboidH = idxCuboidH + 1;
    const rightPosSphere = total - idxSphere;
    const betweenCnt = Math.abs(idxCuboidH - idxSphere) - 1;

    // 第 (3) 问：圈与涂，保证不撞车
    const circleFromLeft = randInt(3, total - 2);
    let shadeFromRight = randInt(2, total - 1);
    while (total + 1 - shadeFromRight === circleFromLeft) {
      shadeFromRight = randInt(2, total - 1);
    }
    const useQtyVsOrd = diff === 'advanced' || diff === 'challenge';
    const circleQty = randInt(2, 3);

    const rowHtml = row.map((t) => svg.renderSolidSVG(t, 34)).join('');
    const miniCuboidH = svg.renderSolidSVG('cuboid-h', 18);
    const miniSphere = svg.renderSolidSVG('sphere', 18);

    const sub2Html = useQtyVsOrd
      ? `从左数起，${miniCuboidH} 是第（　　）个；从右数起，${miniSphere} 是第（　　）个；它们之间有（　　）个图形。`
      : `从左数起，${miniCuboidH} 是第（　　）个；从右数起，${miniSphere} 是第（　　）个。`;

    const sub3Html = useQtyVsOrd
      ? `把从左数起的<strong>前 ${circleQty} 个</strong>图形圈起来；从右数起，给<strong>第 ${shadeFromRight} 个</strong>图形涂色。`
      : `从左数起，把第 ${circleFromLeft} 个图形圈出来；从右数起，给第 ${shadeFromRight} 个图形涂色。`;

    const sub2Ans = useQtyVsOrd
      ? `第 ${leftPosCuboidH} 个；第 ${rightPosSphere} 个；之间有 ${betweenCnt} 个`
      : `第 ${leftPosCuboidH} 个；第 ${rightPosSphere} 个`;
    const sub3Ans = useQtyVsOrd
      ? `圈前 ${circleQty} 个；涂从左数第 ${total + 1 - shadeFromRight} 个`
      : `圈左起第 ${circleFromLeft} 个；涂左起第 ${total + 1 - shadeFromRight} 个`;

    return {
      qNum: 10,
      rowHtml,
      sub1Html: '一共有（　　）个图形，长方体有（　　）个，正方体有（　　）个，圆柱有（　　）个，球有（　　）个。',
      sub2Html,
      sub3Html,
      answerText: `(1) 共${total}个，长方体${cntCuboid}、正方体${cntCube}、圆柱${cntCyl}、球${cntSphere}；(2) ${sub2Ans}；(3) ${sub3Ans}`,
      explainText: '数完各类后把 4 个数加起来核对是否等于总数；注意区分“前几个（数量）”和“第几个（单个位置）”。',
    };
  }

  function genQ11(diff) {
    if (diff === 'basic') {
      const a1 = randInt(2, 6);
      const s1 = randInt(a1 + 2, 10);
      const a2 = randInt(7, 10);
      const d2 = randInt(2, a2 - 2);
      const a3 = randInt(2, 4);
      const lim3 = randInt(a3 + 3, 9);
      return {
        qNum: 11,
        promptTitle: '在（　）里填上合适的数。',
        items: [
          { html: `（　　）+ ${a1} = ${s1}`, ans: String(s1 - a1) },
          { html: `${a2} −（　　）= ${d2}`, ans: String(a2 - d2) },
          { html: `（　　）+ ${a3} &lt; ${lim3}`, ans: `0~${lim3 - a3 - 1}（最大填 ${lim3 - a3 - 1}）` },
        ],
        answerText: `${s1 - a1}；${a2 - d2}；0~${lim3 - a3 - 1} 均可`,
        explainText: '第 3 题是不等式填数，先想“几加它等于右边”，再减 1 就是最大能填的数。',
      };
    }

    if (diff === 'standard') {
      const r1 = randInt(3, 9);
      const s1 = 10 + r1;
      const a2 = randInt(7, 10);
      const d2 = randInt(2, a2 - 2);
      const a3 = randInt(2, 5);
      const lim3 = randInt(a3 + 4, 11);
      const max3 = lim3 - a3 - 1;
      return {
        qNum: 11,
        promptTitle: '在（　）里填上合适的数。',
        items: [
          { html: `（　　）+ 10 = ${s1}`, ans: String(r1) },
          { html: `${a2} −（　　）= ${d2}`, ans: String(a2 - d2) },
          { html: `（　　）+ ${a3} &lt; ${lim3}`, ans: `0~${max3}` },
        ],
        answerText: `${r1}；${a2 - d2}；0~${max3} 均可`,
        explainText: '先用想加算减求出前两题，第 3 题只要让左边得数小于右边即可（最大可填 ' + max3 + '）。',
      };
    }

    if (diff === 'advanced') {
      const a1 = randInt(6, 9);
      const s1 = randInt(12, a1 + 9);
      const b2 = randInt(5, 8);
      const d2 = randInt(5, 9); // 被减数 b2+d2 在 10~17
      const a3 = randInt(4, 8);
      const lim3 = randInt(12, 16);
      const max3 = lim3 - a3 - 1;
      // 平衡等式：p + q = ( ) + r
      const p = randInt(6, 9);
      const q = randInt(5, 8);
      const sum4 = p + q;
      const r = randInt(4, Math.min(9, sum4 - 4));
      return {
        qNum: 11,
        promptTitle: '在（　）里填上合适的数（带 ★ 的填最大能填的数）。',
        items: [
          { html: `${a1} +（　　）= ${s1}`, ans: String(s1 - a1) },
          { html: `（　　）− ${b2} = ${d2}`, ans: String(b2 + d2) },
          { html: `★（　　）+ ${a3} &lt; ${lim3}`, ans: String(max3) },
          { html: `${p} + ${q} =（　　）+ ${r}`, ans: String(sum4 - r) },
        ],
        answerText: `${s1 - a1}；${b2 + d2}；最大填 ${max3}；${sum4 - r}`,
        explainText: `第 2 题求减号前面的总数要相加（${b2}+${d2}=${b2 + d2}）；第 3 题最大填 ${lim3}−1−${a3}=${max3}；第 4 题先算左边=${sum4}，再算 ${sum4}−${r}=${sum4 - r}。`,
      };
    }

    // challenge：含最大能填几 + 最小能填几 + 双边减法平衡
    const b1 = randInt(6, 9);
    const d1 = randInt(5, 9);
    const a2 = randInt(5, 8);
    const lim2 = randInt(13, 17);
    const max2 = lim2 - a2 - 1;
    const b3 = randInt(4, 7);
    const lim3 = randInt(6, 10);
    const min3 = b3 + lim3 + 1;
    const m4 = randInt(14, 18);
    const n4 = randInt(11, m4 - 2);
    const k4 = randInt(3, 6);
    const diff4 = n4 - k4;
    const ans4 = m4 - diff4;
    return {
      qNum: 11,
      promptTitle: '在（　）里填上合适的数（按括号要求填最大或最小数）。',
      items: [
        { html: `（　　）− ${b1} = ${d1}`, ans: String(b1 + d1) },
        { html: `最大填：（　　）+ ${a2} &lt; ${lim2}`, ans: String(max2) },
        { html: `最小填：（　　）− ${b3} &gt; ${lim3}`, ans: String(min3) },
        { html: `${m4} −（　　）= ${n4} − ${k4}`, ans: String(ans4) },
      ],
      answerText: `${b1 + d1}；${max2}；${min3}；${ans4}`,
      explainText: `“最小填”先想几减 ${b3} 等于 ${lim3 + 1}，得 ${min3}；第 4 题先算右边 ${n4}−${k4}=${diff4}，再算 ${m4}−${diff4}=${ans4}。`,
    };
  }

  /* ==================== 三、口算大闯关（Q12，15 道，3×5） ==================== */

  function genQ12(diff) {
    const eqs = [];
    const seen = new Set();

    const addEq = (expr, ans) => {
      if (seen.has(expr) || ans < 0 || ans > 30) return false;
      seen.add(expr);
      eqs.push({ expr, ans });
      return true;
    };

    const genAddWithin10 = () => {
      const a = randInt(1, 8);
      const b = randInt(1, 10 - a);
      return [`${a} + ${b} =`, a + b];
    };
    const genSubWithin10 = () => {
      const a = randInt(4, 10);
      const b = randInt(1, a - 1);
      return [`${a} − ${b} =`, a - b];
    };
    const genZeroOp = () => {
      const a = randInt(6, 19);
      return pick([true, false]) ? [`${a} + 0 =`, a] : [`${a} − 0 =`, a];
    };
    const genTeenBasicAdd = () => {
      const a = randInt(11, 16);
      const b = randInt(2, 19 - a);
      return [`${a} + ${b} =`, a + b];
    };
    const genTeenBasicSub = () => {
      const a = randInt(12, 19);
      const o = a % 10;
      const b = pick([true, false]) && o >= 2 ? randInt(1, o) : 10;
      return [`${a} − ${b} =`, a - b];
    };
    const genCarry20 = () => {
      const a = randInt(4, 9);
      const b = randInt(11 - a, 9);
      return [`${a} + ${b} =`, a + b];
    };
    const genBorrow20 = () => {
      const a = randInt(11, 18);
      const b = randInt(a - 9, 9);
      return [`${a} − ${b} =`, a - b];
    };
    const genChainBasic = () => {
      const mode = pick(['add', 'sub', 'mix']);
      if (mode === 'add') {
        const a = randInt(2, 5);
        const b = randInt(1, 4);
        const c = randInt(1, 10 - a - b);
        if (c < 1) return null;
        return [`${a} + ${b} + ${c} =`, a + b + c];
      }
      if (mode === 'sub') {
        const a = randInt(7, 10);
        const b = randInt(1, 4);
        const c = randInt(1, a - b - 1);
        if (c < 1) return null;
        return [`${a} − ${b} − ${c} =`, a - b - c];
      }
      const a = randInt(11, 16);
      const b = randInt(2, a % 10 || 3);
      const c = randInt(2, 5);
      return [`${a} − ${b} + ${c} =`, a - b + c];
    };
    const genChainHard = () => {
      const mode = pick(['add-sub', 'sub-add', 'sub-sub', 'add-add']);
      if (mode === 'add-sub') {
        const a = randInt(6, 9);
        const b = randInt(11 - a, 8);
        const c = randInt(3, 7);
        return [`${a} + ${b} − ${c} =`, a + b - c];
      }
      if (mode === 'sub-add') {
        const a = randInt(12, 17);
        const b = randInt(a - 9, 9);
        const c = randInt(4, 8);
        return [`${a} − ${b} + ${c} =`, a - b + c];
      }
      if (mode === 'sub-sub') {
        const a = randInt(15, 19);
        const b = randInt(6, 9);
        const c = randInt(2, a - b - 1);
        return [`${a} − ${b} − ${c} =`, a - b - c];
      }
      const a = randInt(5, 8);
      const b = randInt(4, 7);
      const c = randInt(2, 5);
      return [`${a} + ${b} + ${c} =`, a + b + c];
    };

    // 3 行 × 5 列，每行最后一列放连算（完全对齐原卷布局！）
    const generatorsByCol = {
      basic: [
        genSubWithin10, genAddWithin10, genAddWithin10, genZeroOp, genChainBasic,
        genSubWithin10, genAddWithin10, genTeenBasicSub, genTeenBasicAdd, genChainBasic,
        genSubWithin10, genSubWithin10, genTeenBasicAdd, genTeenBasicSub, genChainBasic,
      ],
      standard: [
        genSubWithin10, genAddWithin10, genAddWithin10, genZeroOp, genChainBasic,
        genSubWithin10, genAddWithin10, genTeenBasicSub, genTeenBasicSub, genChainBasic,
        genZeroOp, genSubWithin10, genTeenBasicAdd, genTeenBasicSub, genChainBasic,
      ],
      advanced: [
        genCarry20, genBorrow20, genCarry20, genBorrow20, genChainHard,
        genBorrow20, genCarry20, genBorrow20, genCarry20, genChainHard,
        genCarry20, genBorrow20, genCarry20, genBorrow20, genChainHard,
      ],
      challenge: [
        genCarry20, genBorrow20, genCarry20, genBorrow20, genChainHard,
        genBorrow20, genCarry20, genBorrow20, genCarry20, genChainHard,
        genCarry20, genBorrow20, genChainHard, genChainHard, genChainHard,
      ],
    };

    const plan = generatorsByCol[diff] || generatorsByCol.standard;
    for (let i = 0; i < 15; i++) {
      let ok = false;
      for (let t = 0; t < 40 && !ok; t++) {
        const res = plan[i]();
        if (res) ok = addEq(res[0], res[1]);
      }
      if (!ok) {
        const fallbackA = randInt(3, 9);
        const fallbackB = randInt(2, 8);
        addEq(`${fallbackA} + ${fallbackB} =`, fallbackA + fallbackB);
      }
    }

    return {
      qNum: 12,
      items: eqs,
      answerText: eqs.map((e, i) => `${e.ans}${(i + 1) % 5 === 0 && i < 14 ? ' ｜ ' : ' '}`).join('').trim(),
      explainText: '按行依次核对得数，连加连减题建议孩子把第一步得数轻轻标在下面，能大幅减少马虎。',
    };
  }

  /* ==================== 四、操作题（Q13 ~ Q15） ==================== */

  function genQ13(diff, svg) {
    // (1)(2) 补画图形凑数
    const isHard = diff === 'advanced' || diff === 'challenge';
    const target1 = isHard ? randInt(12, 14) : 10;
    const base1 = isHard ? randInt(6, 9) : randInt(6, 8);
    const ans1 = target1 - base1;

    const target2 = isHard ? randInt(11, 13) : randInt(8, 10);
    const base2 = isHard ? randInt(4, 7) : randInt(4, 6);
    const ans2 = target2 - base2;

    // (3) 数轴跳格加法
    const nlStart3 = isHard ? randInt(6, 8) : 10;
    const from3 = isHard ? randInt(nlStart3 + 1, 9) : randInt(11, 14);
    const step3 = isHard ? randInt(11 - from3, Math.min(6, nlStart3 + 9 - from3)) : randInt(2, Math.min(5, nlStart3 + 9 - from3));
    const ans3 = from3 + step3;

    // (4) 数轴跳格减法
    const nlStart4 = isHard ? randInt(6, 8) : 10;
    const from4 = isHard ? randInt(12, nlStart4 + 9) : randInt(15, 19);
    const step4 = isHard ? randInt(from4 - 9, Math.min(8, from4 - nlStart4)) : randInt(3, Math.min(7, from4 - nlStart4));
    const ans4 = from4 - step4;

    return {
      qNum: 13,
      sub1: {
        svg: svg.renderDrawMoreSVG('circle', base1),
        eqHtml: `${base1} +（　　）= ${target1}`,
        ans: ans1,
        desc: `再画 ${ans1} 个 ○，填 ${ans1}`,
      },
      sub2: {
        svg: svg.renderDrawMoreSVG('square', base2),
        eqHtml: `${base2} +（　　）= ${target2}`,
        ans: ans2,
        desc: `再画 ${ans2} 个 □，填 ${ans2}`,
      },
      sub3: {
        svg: svg.renderJumpNumberLineSVG(nlStart3, 10, null),
        ansSvg: svg.renderJumpNumberLineSVG(nlStart3, 10, { from: from3, steps: step3, dir: 1 }),
        eqHtml: `${from3} + ${step3} = ____`,
        ans: ans3,
        desc: `从 ${from3} 向右跳 ${step3} 格到 ${ans3}`,
      },
      sub4: {
        svg: svg.renderJumpNumberLineSVG(nlStart4, 10, null),
        ansSvg: svg.renderJumpNumberLineSVG(nlStart4, 10, { from: from4, steps: step4, dir: -1 }),
        eqHtml: `${from4} − ${step4} = ____`,
        ans: ans4,
        desc: `从 ${from4} 向左跳 ${step4} 格到 ${ans4}`,
      },
      answerText: `(1) 补画${ans1}个○，填${ans1}；(2) 补画${ans2}个□，填${ans2}；(3) ${ans3}（向右跳${step3}格）；(4) ${ans4}（向左跳${step4}格）`,
      explainText: '加法在数轴上向右跳格，减法向左跳格，提醒孩子数清跳的“格数”而不是数“点数”。',
    };
  }

  function genQ14(diff, svg) {
    // 3x3 九宫格：中心 (1,1) 放 ☆，严格坐标推导 4 条指令（0 冲突、0 歧义）
    const templates = [
      // 模板 A：左△、右○、左下□、右下◇（完全对标原卷！）
      {
        placed: { '1,1': '☆', '1,0': '△', '1,2': '○', '2,0': '□', '2,2': '◇' },
        basic: [
          '在 ☆ 的左边画 △；',
          '在 ☆ 的右边画 ○；',
          '在 △ 的下面画 □；',
          '在 ○ 的下面画 ◇。',
        ],
        standard: [
          '在 ☆ 的左边画 △；',
          '在 ☆ 的右边画 ○；',
          '画 □，△ 在 □ 的上面；',
          '画 ◇，○ 的下面是 ◇。',
        ],
        advanced: [
          '在 ☆ 的左边画 △；',
          '画 ○，☆ 在 ○ 的左边；',
          '画 □，△ 在 □ 的上面；',
          '画 ◇，◇ 在 ○ 的下面。',
        ],
        challenge: [
          '画 △，☆ 在 △ 的右边；',
          '画 ○，☆ 在 ○ 的左边；',
          '画 □，△ 在 □ 的上面；',
          '画 ◇，○ 在 ◇ 的上面。',
        ],
      },
      // 模板 B：上△、下○、左上□、右下◇
      {
        placed: { '1,1': '☆', '0,1': '△', '2,1': '○', '0,0': '□', '2,2': '◇' },
        basic: [
          '在 ☆ 的上面画 △；',
          '在 ☆ 的下面画 ○；',
          '在 △ 的左边画 □；',
          '在 ○ 的右边画 ◇。',
        ],
        standard: [
          '在 ☆ 的上面画 △；',
          '在 ☆ 的下面画 ○；',
          '画 □，△ 在 □ 的右边；',
          '画 ◇，○ 的右边是 ◇。',
        ],
        advanced: [
          '画 △，☆ 在 △ 的下面；',
          '在 ☆ 的下面画 ○；',
          '画 □，△ 在 □ 的右边；',
          '画 ◇，○ 在 ◇ 的左边。',
        ],
        challenge: [
          '画 △，☆ 在 △ 的下面；',
          '画 ○，☆ 在 ○ 的上面；',
          '画 □，△ 在 □ 的右边；',
          '画 ◇，○ 在 ◇ 的左边。',
        ],
      },
      // 模板 C：右△、上○、右上□、左下◇
      {
        placed: { '1,1': '☆', '1,2': '△', '0,1': '○', '0,2': '□', '2,1': '◇' },
        basic: [
          '在 ☆ 的右边画 △；',
          '在 ☆ 的上面画 ○；',
          '在 △ 的上面画 □；',
          '在 ☆ 的下面画 ◇。',
        ],
        standard: [
          '在 ☆ 的右边画 △；',
          '在 ☆ 的上面画 ○；',
          '画 □，△ 在 □ 的下面；',
          '画 ◇，☆ 的下面是 ◇。',
        ],
        advanced: [
          '画 △，☆ 在 △ 的左边；',
          '画 ○，☆ 在 ○ 的下面；',
          '画 □，△ 在 □ 的下面；',
          '画 ◇，☆ 在 ◇ 的上面。',
        ],
        challenge: [
          '画 △，☆ 在 △ 的左边；',
          '画 ○，○ 在 ☆ 的上面；',
          '画 □，○ 在 □ 的左边；',
          '画 ◇，☆ 在 ◇ 的上面。',
        ],
      },
    ];

    const tpl = pick(templates);
    const rules = tpl[diff] || tpl.standard;

    return {
      qNum: 14,
      rules,
      blankGridSvg: svg.renderGrid3x3SVG({ '1,1': '☆' }, 82),
      answerGridSvg: svg.renderGrid3x3SVG(tpl.placed, 58),
      answerText: '见下方九宫格参考图',
      explainText: '遇到反向表述（如“△ 在 □ 的上面”），教孩子转化成“□ 在 △ 的下面”，逐句勾选确认。',
    };
  }

  function genQ15(diff, svg) {
    const patternPool = {
      basic: ['stairs2', 'lshape'],
      standard: ['triangle', 'lshape'],
      advanced: ['triangle', 'square'],
      challenge: ['square', 'triangle'],
    };
    const patType = pick(patternPool[diff] || ['triangle']);
    const meta = {
      stairs2: { ans: 8, rule: '每次增加 2 个点（2→4→6→8），画 4 行每行 2 个点' },
      lshape: { ans: 7, rule: 'L 形每条边每次多 1 个点（1→3→5→7），每次加 2' },
      triangle: { ans: 10, rule: '三角形点阵每次在最底下多画一排（+2、+3、+4），1+2+3+4=10' },
      square: { ans: 16, rule: '正方形点阵（1×1=1、2×2=4、3×3=9、4×4=16），画 4 行每行 4 个点' },
    }[patType];

    return {
      qNum: 15,
      promptHtml: '接下来该怎么摆？先在 □ 里画一画，再在括号里填数。',
      patternSvg: svg.renderDotPatternSVG(patType, false),
      answerSvg: svg.renderDotPatternSVG(patType, true),
      answerText: `${meta.ans}`,
      explainText: meta.rule,
    };
  }

  /* ==================== 五、看图列式（Q16） ==================== */

  function genQ16(diff, svg) {
    const isHard = diff === 'advanced' || diff === 'challenge';

    // (1) 连加看图列式
    let a1, b1, c1;
    if (isHard) {
      a1 = randInt(4, 6);
      b1 = randInt(3, 5);
      c1 = randInt(3, 5); // 和 11~16
    } else {
      a1 = randInt(2, 4);
      b1 = randInt(2, 4);
      c1 = randInt(1, Math.min(3, 10 - a1 - b1));
    }
    const sum1 = a1 + b1 + c1;
    const p1 = {
      svg: svg.renderGroupPictSVG([a1, b1, c1], pick(['star', 'flag', 'apple'])),
      eqKind: 'chain',
      answer: `${a1} + ${b1} + ${c1} = ${sum1}`,
    };

    // (2) 连减看图列式
    const total2 = isHard ? randInt(12, 16) : randInt(9, 10);
    const cut1 = randInt(2, 4);
    const cut2 = randInt(2, Math.min(5, total2 - cut1 - 2));
    const rem2 = total2 - cut1 - cut2;
    const p2 = {
      svg: svg.renderChainSubPictSVG(total2, cut1, cut2, pick(['balloon', 'apple', 'flower'])),
      eqKind: 'chain',
      answer: `${total2} − ${cut1} − ${cut2} = ${rem2}`,
    };

    // (3) 一图三式（1道加法 + 2道减法，直击原卷红笔批注重难点！）
    let left3, right3;
    if (isHard) {
      left3 = randInt(4, 8);
      right3 = randInt(11 - left3, 9);
      if (left3 === right3) right3 = Math.min(9, right3 + 1);
    } else {
      const sum3 = randInt(7, 10);
      left3 = randInt(2, Math.floor((sum3 - 1) / 2));
      right3 = sum3 - left3;
    }
    const sum3 = left3 + right3;
    const p3 = {
      svg: svg.renderGroupPictSVG([left3, right3], pick(['flower', 'star', 'apple'])),
      eqKind: 'three',
      answer: `${left3}+${right3}=${sum3}（或${right3}+${left3}=${sum3}）；${sum3}−${left3}=${right3}；${sum3}−${right3}=${left3}`,
    };

    // (4) 进阶/培优增加大括号“？”看图列式
    let p4 = null;
    if (isHard) {
      const mode4 = pick(['find-part', 'find-part', 'find-total']);
      const left4 = randInt(5, 9);
      const right4 = randInt(4, 8);
      const total4 = left4 + right4;
      const unit4 = '个';
      p4 = {
        svg: svg.renderBracePictSVG({ mode: mode4, left: left4, right: right4, total: total4, unit: unit4, pictType: 'apple' }),
        eqKind: 'single',
        answer: mode4 === 'find-part' ? `${total4} − ${right4} = ${left4}` : `${left4} + ${right4} = ${total4}`,
      };
    }

    const ansParts = [
      `① ${p1.answer}`,
      `② ${p2.answer}`,
      `③ 一图三式：${p3.answer}`,
    ];
    if (p4) ansParts.push(`④ 大括号：${p4.answer}`);

    return {
      qNum: 16,
      p1,
      p2,
      p3,
      p4,
      answerText: ansParts.join(' ｜ '),
      explainText: '一图三式只写 1 道加法和 2 道减法（因为两道加法意思一样，两道减法意思不同）；大括号“？”在上面求部分用减法，在下面求总数用加法。',
    };
  }

  /* ==================== 六、解决问题（Q17 ~ Q20） ==================== */

  function genQ17(diff) {
    const [n1, n2] = shuffle(['小花', '小丽', '小明', '乐乐', '朵朵', '天天']).slice(0, 2);

    if (diff === 'basic' || diff === 'standard') {
      const stories = [
        { scene: '周末为社区做小旗', act: '做了', unit: '面' },
        { scene: '在手工课折纸船', act: '折了', unit: '只' },
        { scene: '在海边捡贝壳', act: '捡了', unit: '个' },
      ];
      const st = pick(stories);
      const a = diff === 'basic' ? randInt(3, 6) : randInt(4, 8);
      const b = diff === 'basic' ? randInt(2, 10 - a) : randInt(3, 9);
      const sum = a + b;
      return {
        qNum: 17,
        promptHtml: `${n1}和${n2}${st.scene}，${n1}${st.act} ${a} ${st.unit}，${n2}${st.act} ${b} ${st.unit}，他们一共${st.act}多少${st.unit}？`,
        eqKind: 'single',
        unit: st.unit,
        replyTemplate: `口答：他们一共${st.act}（　　）${st.unit}。`,
        answerText: `${a} + ${b} = ${sum}（${st.unit}）`,
        explainText: '把两人做的合起来求“一共”，用加法计算。',
      };
    }

    // advanced / challenge：逆向“求原来有多少” 或 “排队前后求总数(+1)”
    if (pick([true, false])) {
      const gave = randInt(5, 8);
      const left = randInt(6, 9);
      const orig = gave + left;
      return {
        qNum: 17,
        promptHtml: `${n1}送给${n2} ${gave} 张贴纸后，自己还剩 ${left} 张贴纸。${n1}<strong>原来</strong>有多少张贴纸？`,
        eqKind: 'single',
        unit: '张',
        replyTemplate: `口答：${n1}原来有（　　）张贴纸。`,
        answerText: `${gave} + ${left} = ${orig}（张）`,
        explainText: '看到“送给别人、还剩”不要盲目减！求“原来有多少”要把送出去的和剩下的合起来，用加法。',
      };
    }

    const front = randInt(5, 8);
    const back = randInt(4, 7);
    const total = front + back + 1;
    return {
      qNum: 17,
      promptHtml: `小朋友们排成一队做操，${n1}的前面有 ${front} 人，后面有 ${back} 人。这一队一共有多少人？`,
      eqKind: 'chain',
      unit: '人',
      replyTemplate: '口答：这一队一共有（　　）人。',
      answerText: `${front} + ${back} + 1 = ${total}（人）`,
      explainText: `排队问题经典易错点：前面 ${front} 人 + 后面 ${back} 人，别忘了加上${n1}自己这 1 人！`,
    };
  }

  function genQ18(diff, svg) {
    const kid = pick(['明明', '浩浩', '亮亮', '轩轩']);
    const poolByDiff = {
      basic: [CUBE_PILES.p4_a, CUBE_PILES.p5_step],
      standard: [CUBE_PILES.p5_step, CUBE_PILES.p5_sq, CUBE_PILES.p6_two],
      advanced: [CUBE_PILES.p6_two, CUBE_PILES.p6_tower, CUBE_PILES.p7_stairs],
      challenge: [CUBE_PILES.p7_stairs, CUBE_PILES.p8_tower, CUBE_PILES.p9_stairs],
    };
    const pile = pick(poolByDiff[diff] || poolByDiff.standard);
    const used = pile.count;
    // 在进阶/培优难度刻意触发 20 以内退位减法（如 15 - 7 = 8）
    let total;
    if (diff === 'advanced' || diff === 'challenge') {
      total = randInt(Math.max(12, used + 4), Math.min(18, used + 9));
      if (total % 10 >= used) total = Math.max(used + 3, 10 + used - randInt(1, Math.min(3, used - 1)));
    } else {
      total = randInt(used + 7, 19);
    }
    const remain = total - used;
    const miniCube = svg.renderSolidSVG('cube', 16);

    return {
      qNum: 18,
      promptHtml: `${kid}有 ${total} 个 ${miniCube}，用其中一些堆成了如右图所示的物体后，还剩多少个 ${miniCube}？`,
      pileSvg: svg.renderCubePileSVG(pile.voxels, 12.5),
      eqKind: 'single',
      unit: '个',
      replyTemplate: '口答：还剩（　　）个。',
      answerText: `${total} − ${used} = ${remain}（个）`,
      explainText: `先仔细数出堆成的立体用了 ${used} 个小正方体（${pile.desc}），再算 ${total} − ${used} = ${remain}。`,
    };
  }

  function genQ19(diff) {
    const isHard = diff === 'advanced' || diff === 'challenge';
    const scenario = pick(['bus', 'library']);

    if (scenario === 'bus') {
      let init, off, on;
      if (isHard) {
        init = randInt(12, 16);
        off = randInt(init - 9, 8); // 退位减
        on = randInt(11 - (init - off), 9); // 进位加
      } else {
        init = randInt(5, 9);
        off = randInt(2, init - 2);
        on = randInt(4, 9);
      }
      const mid = init - off;
      const fin = mid + on;
      return {
        qNum: 19,
        promptHtml: `一辆公交车上原来有 ${init} 人，到体育馆站下车 ${off} 人。`,
        sub1Prompt: '现在公交车上有多少人？',
        sub2Prompt: `又上来了 ${on} 人，这时公交车上有多少人？`,
        unit: '人',
        answerText: `(1) ${init} − ${off} = ${mid}（人）；(2) ${mid} + ${on} = ${fin}（人）`,
        explainText: `第 (2) 问要用第 (1) 问剩下的 ${mid} 人接着加上新上车的 ${on} 人，别误用原来的 ${init} 人！`,
      };
    }

    // library
    let init, outCnt, inCnt;
    if (isHard) {
      init = randInt(13, 17);
      outCnt = randInt(init - 9, 9);
      inCnt = randInt(11 - (init - outCnt), 8);
    } else {
      init = randInt(7, 10);
      outCnt = randInt(2, init - 2);
      inCnt = randInt(3, 8);
    }
    const mid = init - outCnt;
    const fin = mid + inCnt;
    return {
      qNum: 19,
      promptHtml: `班级图书角原来有 ${init} 本绘本，课间借走了 ${outCnt} 本。`,
      sub1Prompt: '现在图书角还剩多少本绘本？',
      sub2Prompt: `老师又新买来 ${inCnt} 本，这时图书角有多少本绘本？`,
      unit: '本',
      answerText: `(1) ${init} − ${outCnt} = ${mid}（本）；(2) ${mid} + ${inCnt} = ${fin}（本）`,
      explainText: `先算借走后剩下的 ${mid} 本，再加上新买来的 ${inCnt} 本。`,
    };
  }

  function genQ20(diff) {
    if (diff === 'challenge' && pick([true, false])) {
      // 培优压轴：排队重叠问题（从前往后第 a，从后往前第 b，求总数 = a + b - 1）
      const kid = pick(['乐乐', '朵朵', '小优', '天天']);
      const a = randInt(6, 9);
      const b = randInt(5, 8);
      const ans = a + b - 1;
      return {
        qNum: 20,
        promptHtml: `同学们排成一排参观博物馆，从前往后数${kid}排第 ${a}，从后往前数${kid}排第 ${b}。这一排一共有多少名同学？`,
        eqKind: 'chain',
        unit: '名',
        replyTemplate: '口答：这一排一共有（　　）名同学。',
        answerText: `${a} + ${b} − 1 = ${ans}（名）`,
        explainText: `经典重叠问题：${kid}被前后各数了一次（多数了 1 次），所以要 ${a} + ${b} − 1 = ${ans}！`,
      };
    }

    const stories = [
      { actor: '妈妈', aTxt: '上午买了', bTxt: '下午又买了', cTxt: '晚上吃了', thing: '苹果', unit: '个' },
      { actor: '水果店', aTxt: '原有', bTxt: '上午又运来', cTxt: '卖出', thing: '西瓜', unit: '个' },
      { actor: '小红', aTxt: '原来有', bTxt: '姐姐又给了她', cTxt: '她送给同学', thing: '彩笔', unit: '支' },
    ];
    const st = pick(stories);

    let a, b, c;
    if (diff === 'basic') {
      a = randInt(5, 9);
      b = randInt(2, 5);
      c = randInt(2, Math.min(4, a + b - 3));
    } else if (diff === 'standard') {
      a = 10;
      b = randInt(4, 8);
      c = randInt(3, 7);
    } else {
      // advanced / challenge：进位加 + 退位减混合
      a = randInt(7, 9);
      b = randInt(11 - a, 9); // a+b 在 12~18
      const s = a + b;
      c = randInt(s - 9, Math.min(9, s - 3)); // 退位减
    }
    const ans = a + b - c;
    return {
      qNum: 20,
      promptHtml: `${st.actor}${st.aTxt} ${a} ${st.unit}${st.thing}，${st.bTxt} ${b} ${st.unit}${st.thing}，${st.cTxt} ${c} ${st.unit}后，还剩多少${st.unit}${st.thing}？`,
      eqKind: 'chain',
      unit: st.unit,
      replyTemplate: `口答：还剩（　　）${st.unit}${st.thing}。`,
      answerText: `${a} + ${b} − ${c} = ${ans}（${st.unit}）`,
      explainText: `先合起来算一共有 ${a}+${b}=${a + b} ${st.unit}，再减去 ${c} ${st.unit}，剩下 ${ans} ${st.unit}。`,
    };
  }

  /* ==================== P0 共享参数化母题引擎（双端共用：线上互动 + A4 组卷） ==================== */

  const SYM_META = {
    circle: { ch: '●', name: '圆' },
    square: { ch: '■', name: '方块' },
    tri: { ch: '▲', name: '三角' },
    star: { ch: '★', name: '五角星' },
  };

  function makeChoiceNums(correct, minVal, maxVal, count = 4, unit = '', forcedTraps = []) {
    const safeMin = Math.min(minVal, correct);
    const safeMax = Math.max(maxVal, correct, safeMin + count);
    const set = new Set([correct]);
    for (const t of forcedTraps) {
      if (set.size >= count) break;
      if (Number.isInteger(t) && t >= safeMin && t <= safeMax && t !== correct) set.add(t);
    }
    const offsets = shuffle([-2, -1, 1, 2, 3, -3, 4]);
    for (const d of offsets) {
      if (set.size >= count) break;
      const cand = correct + d;
      if (cand >= safeMin && cand <= safeMax) set.add(cand);
    }
    for (let v = safeMin; set.size < count; v++) set.add(v);
    return Array.from(set)
      .sort((a, b) => a - b)
      .map((val) => ({
        id: String(val),
        val,
        label: unit ? `${val} ${unit}` : String(val),
        text: unit ? `${val}${unit}` : String(val),
        correct: val === correct,
      }));
  }

  function pickPrintChoices(opts, maxCount = 3) {
    if (!Array.isArray(opts) || opts.length <= maxCount) return opts || [];
    const correct = opts.find((o) => o.correct);
    const wrongs = opts.filter((o) => !o.correct).slice(0, maxCount - 1);
    const out = correct ? [correct, ...wrongs] : opts.slice(0, maxCount);
    if (out.every((o) => typeof o.val === 'number')) {
      return out.sort((a, b) => a.val - b.val);
    }
    return shuffle(out);
  }

  /**
   * P0 母题引擎 1：图形代换 & 天平定量等量代换（归属 logic）
   * 自动裂变 4 大变式：单步代入 / 同形倍分 / 三元链式 / 天平定量等量代换
   */
  function genSymbolReplace(diff = 'standard', svg = global.ExamSvg, optMode = null) {
    const modePool = diff === 'basic'
      ? ['single-step', 'double-sub']
      : diff === 'standard'
        ? ['single-step', 'double-sub', 'quant-scale']
        : diff === 'advanced'
          ? ['double-sub', 'triple-chain', 'quant-scale', 'quant-scale']
          : ['triple-chain', 'quant-scale', 'quant-scale'];
    const mode = optMode || pick(modePool);
    const [s1, s2, s3] = shuffle(['circle', 'square', 'tri', 'star']);
    const c1 = SYM_META[s1].ch;
    const c2 = SYM_META[s2].ch;
    const c3 = SYM_META[s3].ch;

    if (mode === 'single-step') {
      const v1 = randInt(2, 5);
      const k = randInt(2, 5);
      const sum1 = v1 + k;
      const useSub = pick([true, false]);
      let v2, row2Tokens, row2Txt, step2Calc;
      if (useSub) {
        const d = randInt(1, 5);
        v2 = v1 + d;
        row2Tokens = [
          { type: 'sym', val: s2 }, { type: 'text', val: '−' },
          { type: 'sym', val: s1 }, { type: 'text', val: '=' }, { type: 'text', val: String(d) },
        ];
        row2Txt = `${c2} − ${c1} = ${d}`;
        step2Calc = `${d} + ${v1} = ${v2}`;
      } else {
        v2 = randInt(2, 8);
        if (v2 === v1) v2 += 1;
        const sum2 = v1 + v2;
        row2Tokens = [
          { type: 'sym', val: s1 }, { type: 'text', val: '+' },
          { type: 'sym', val: s2 }, { type: 'text', val: '=' }, { type: 'text', val: String(sum2) },
        ];
        row2Txt = `${c1} + ${c2} = ${sum2}`;
        step2Calc = `${sum2} − ${v1} = ${v2}`;
      }
      const rows = [
        [{ type: 'sym', val: s1 }, { type: 'text', val: '+' }, { type: 'text', val: String(k) }, { type: 'text', val: '=' }, { type: 'text', val: String(sum1) }],
        row2Tokens,
      ];
      const visualSvg = svg.renderSymbolEqSVG({ rows, askSym: s2, width: 256 });
      const printSvg = svg.renderSymbolEqSVG({ rows, askSym: s2, width: 205, compact: true });
      const options = makeChoiceNums(v2, 1, 15, 4, '', [v1, Math.abs(v2 - v1) || 1]);
      return {
        family: 'symbol-replace',
        mode,
        badge: '🧩 图形代换',
        prompt: `先算出第一个图形是几，再推一推：${c2} 表示几？`,
        promptHtml: `想一想，填一填：根据算式推算出 ${c2} =（　　）。`,
        speakText: `先算出第一个图形表示几，再推一推问号里的图形表示几？`,
        visualHtml: visualSvg,
        printVisualHtml: printSvg,
        options,
        answer: v2,
        answerText: `${c1}=${v1}，${c2}=${v2}`,
        explainText: `先看第 1 条：${c1} + ${k} = ${sum1}，得出 ${c1} = ${v1}；再代入第 2 条（${row2Txt}），算出 ${c2} = ${step2Calc}！`,
        coachTitle: '图形代换口诀：先挑“只有 1 种图形”的算式突破！',
        coachText: `第 1 条算式只有 ${c1}，算出 ${c1} = ${v1}；把它代进第 2 条，${c2} = ${step2Calc}！`,
        coachSpec: {
          tpl: 'symbol-replace',
          mode: 'eq2',
          s1, s2, c1, c2, v1, v2,
          eq1Str: `${c1} + ${k} = ${sum1}`,
          eq2Str: row2Txt,
          step1Text: `${sum1} − ${k} = ${v1}`,
          step2Text: step2Calc,
        },
      };
    }

    if (mode === 'double-sub') {
      const v1 = randInt(2, diff === 'basic' ? 5 : 8);
      const dbl = v1 * 2;
      let v2 = randInt(1, diff === 'basic' ? 6 : 9);
      if (v2 === v1) v2 = v1 >= 8 ? v1 - 1 : v1 + 1;
      const sum2 = v1 + v2;
      const rows = [
        [{ type: 'sym', val: s1 }, { type: 'text', val: '+' }, { type: 'sym', val: s1 }, { type: 'text', val: '=' }, { type: 'text', val: String(dbl) }],
        [{ type: 'sym', val: s1 }, { type: 'text', val: '+' }, { type: 'sym', val: s2 }, { type: 'text', val: '=' }, { type: 'text', val: String(sum2) }],
      ];
      const visualSvg = svg.renderSymbolEqSVG({ rows, askSym: s2, width: 256 });
      const printSvg = svg.renderSymbolEqSVG({ rows, askSym: s2, width: 205, compact: true });
      const options = makeChoiceNums(v2, 1, 15, 4, '', [v1, Math.max(1, sum2 - dbl)]);
      return {
        family: 'symbol-replace',
        mode,
        badge: '🧩 图形代换',
        prompt: `相同的图形表示相同的数。想一想，${c2} 表示几？`,
        promptHtml: `相同的图形表示相同的数，推一推：${c2} =（　　）。`,
        speakText: `相同的图形表示相同的数，想一想，问号里的图形表示几？`,
        visualHtml: visualSvg,
        printVisualHtml: printSvg,
        options,
        answer: v2,
        answerText: `${c1}=${v1}，${c2}=${v2}`,
        explainText: `两个一样的 ${c1} 相加得 ${dbl}，对半分得出 ${c1} = ${v1}；再代入 ${c1} + ${c2} = ${sum2}，得出 ${c2} = ${sum2} − ${v1} = ${v2}。`,
        coachTitle: '双胞胎图形相加：对半分先抓出第一个数！',
        coachText: `${c1} + ${c1} = ${dbl}，把 ${dbl} 对半分得 ${c1} = ${v1}；再算 ${sum2} − ${v1} = ${v2}！`,
        coachSpec: {
          tpl: 'symbol-replace',
          mode: 'eq2',
          s1, s2, c1, c2, v1, v2,
          eq1Str: `${c1} + ${c1} = ${dbl}`,
          eq2Str: `${c1} + ${c2} = ${sum2}`,
          step1Text: `${dbl} 对半分 → ${v1}`,
          step2Text: `${sum2} − ${v1} = ${v2}`,
        },
      };
    }

    if (mode === 'triple-chain') {
      const useThreeSame = pick([true, false]);
      let rows, a, b, c, eq1Str, eq2Str, eq3Str, step1Text, step2Text, step3Text;
      if (useThreeSame) {
        a = randInt(2, 4);
        b = randInt(2, 6);
        if (b === a) b += 1;
        c = randInt(1, 6);
        while (c === a || c === b) c = (c % 6) + 1;
        const t3 = a * 3;
        const t2 = b * 2;
        const sum3 = a + b + c;
        rows = [
          [{ type: 'sym', val: s1 }, { type: 'text', val: '+' }, { type: 'sym', val: s1 }, { type: 'text', val: '+' }, { type: 'sym', val: s1 }, { type: 'text', val: '=' }, { type: 'text', val: String(t3) }],
          [{ type: 'sym', val: s2 }, { type: 'text', val: '+' }, { type: 'sym', val: s2 }, { type: 'text', val: '=' }, { type: 'text', val: String(t2) }],
          [{ type: 'sym', val: s2 }, { type: 'text', val: '+' }, { type: 'sym', val: s1 }, { type: 'text', val: '+' }, { type: 'sym', val: s3 }, { type: 'text', val: '=' }, { type: 'text', val: String(sum3) }],
        ];
        eq1Str = `${c1}+${c1}+${c1}=${t3}`;
        eq2Str = `${c2}+${c2}=${t2}`;
        eq3Str = `${c2}+${c1}+${c3}=${sum3}`;
        step1Text = `3个${c1}=${t3} → ${c1}=${a}；2个${c2}=${t2} → ${c2}=${b}`;
        step2Text = `${b} + ${a} + ${c3} = ${sum3}`;
        step3Text = `${sum3} − ${a + b} = ${c}`;
      } else {
        a = randInt(3, 6);
        const d = randInt(1, a - 1);
        b = a - d;
        c = randInt(2, 8);
        while (c === a || c === b) c = (c % 8) + 1;
        const sumBC = b + c;
        rows = [
          [{ type: 'sym', val: s1 }, { type: 'text', val: '+' }, { type: 'sym', val: s1 }, { type: 'text', val: '=' }, { type: 'text', val: String(a * 2) }],
          [{ type: 'sym', val: s1 }, { type: 'text', val: '−' }, { type: 'sym', val: s2 }, { type: 'text', val: '=' }, { type: 'text', val: String(d) }],
          [{ type: 'sym', val: s2 }, { type: 'text', val: '+' }, { type: 'sym', val: s3 }, { type: 'text', val: '=' }, { type: 'text', val: String(sumBC) }],
        ];
        eq1Str = `${c1}+${c1}=${a * 2}`;
        eq2Str = `${c1}−${c2}=${d}`;
        eq3Str = `${c2}+${c3}=${sumBC}`;
        step1Text = `${c1}=${a}，代入得 ${c2}=${a}−${d}=${b}`;
        step2Text = `${b} + ${c3} = ${sumBC}`;
        step3Text = `${sumBC} − ${b} = ${c}`;
      }
      const visualSvg = svg.renderSymbolEqSVG({ rows, askSym: s3, width: 268 });
      const printSvg = svg.renderSymbolEqSVG({ rows, askSym: s3, width: 215, compact: true });
      const options = makeChoiceNums(c, 1, 14, 4, '', [a, b]);
      return {
        family: 'symbol-replace',
        mode,
        badge: '🧩 三元图形代换',
        prompt: `顺着算式一步步往下推，想一想：${c3} 表示几？`,
        promptHtml: `思维代换：根据下面三道算式，推算出 ${c3} =（　　）。`,
        speakText: `顺着算式一步步往下推，想一想，最后一个图形表示几？`,
        visualHtml: visualSvg,
        printVisualHtml: printSvg,
        options,
        answer: c,
        answerText: `${c1}=${a}，${c2}=${b}，${c3}=${c}`,
        explainText: `${step1Text}；再代入第 3 条（${eq3Str}），算出 ${c3} = ${step3Text}！`,
        coachTitle: '连环代换像多米诺骨牌：一块推倒下一块！',
        coachText: `${step1Text}；最后 ${step3Text}，所以 ${c3} = ${c}！`,
        coachSpec: {
          tpl: 'symbol-replace',
          mode: 'eq3',
          s1, s2, s3, c1, c2, c3, a, b, c,
          eq1Str, eq2Str, eq3Str, step1Text, step2Text, step3Text,
        },
      };
    }

    // quant-scale：天平定量等量代换（对标《小学生数学报》P8 压轴经典！）
    const tplChoice = diff === 'standard' ? pick(['mult', 'p8-classic']) : pick(['p8-classic', 'p8-ext', 'mult-sum']);
    let scales, ans, explainText, step1Text, step2Text;

    if (tplChoice === 'p8-classic') {
      // s1=2, s3=1, s2=3：天平1 [s1,s3]=[s2]；天平2 [s1,s1]=[s2,s3]；问 [s1,s2]=?个s3 -> 5
      scales = [
        { left: [s1, s3], right: [s2] },
        { left: [s1, s1], right: [s2, s3] },
        { left: [s1, s2], right: [], askRightSym: s3 },
      ];
      ans = 5;
      step1Text = `把①的 ${c2}=${c1}+${c3} 换进② → 消掉1个${c1}，得出 1个${c1} = 2个${c3}`;
      step2Text = `回到①得出 1个${c2} = 3个${c3}，所以 ${c1}+${c2} = 2+3 = 5个${c3}`;
      explainText = `${step1Text}；${step2Text}！`;
    } else if (tplChoice === 'p8-ext') {
      // s1=3, s3=1, s2=4：天平1 [s1,s3]=[s2]；天平2 [s1,s1]=[s2,s3,s3]；问 [s1,s2]=?个s3 -> 7
      scales = [
        { left: [s1, s3], right: [s2] },
        { left: [s1, s1], right: [s2, s3, s3] },
        { left: [s1, s2], right: [], askRightSym: s3 },
      ];
      ans = 7;
      step1Text = `把①的 ${c2}=${c1}+${c3} 换进② → 消掉1个${c1}，得出 1个${c1} = 3个${c3}`;
      step2Text = `回到①得出 1个${c2} = 4个${c3}，所以 ${c1}+${c2} = 3+4 = 7个${c3}`;
      explainText = `${step1Text}；${step2Text}！`;
    } else if (tplChoice === 'mult') {
      // 连环倍换：1个s2 = m个s1，1个s1 = n个s3，问 1个s2 = ?个s3
      const m = pick([2, 3]);
      const n = pick([2, 3]);
      ans = m * n;
      scales = [
        { left: [s2], right: Array(m).fill(s1) },
        { left: [s1], right: Array(n).fill(s3) },
        { left: [s2], right: [], askRightSym: s3 },
      ];
      step1Text = `由①知 1个${c2} = ${m}个${c1}，由②知 1个${c1} = ${n}个${c3}`;
      step2Text = `把 ${m} 个 ${c1} 全部换成 ${c3}：${Array(m).fill(n).join('+')} = ${ans} 个${c3}`;
      explainText = `${step1Text}；${step2Text}！`;
    } else {
      // mult-sum：1个s2 = 2个s1，1个s1 = n个s3 (n=2或3)，问 [s2, s1] = ?个s3
      const n = pick([2, 3]);
      ans = 3 * n;
      scales = [
        { left: [s2], right: [s1, s1] },
        { left: [s1], right: Array(n).fill(s3) },
        { left: [s2, s1], right: [], askRightSym: s3 },
      ];
      step1Text = `把左盘的 ${c2} 换成 2个${c1} → 左盘一共相当于 3个${c1}`;
      step2Text = `每个${c1} 换 ${n}个${c3} → ${n}+${n}+${n} = ${ans} 个${c3}`;
      explainText = `${step1Text}；${step2Text}！`;
    }

    const visualSvg = svg.renderQuantScaleSVG({ scales, width: 344 });
    const printSvg = svg.renderQuantScaleSVG({ scales, width: 300 });
    const options = makeChoiceNums(ans, 2, 10, 4, `个`, [ans - 1, ans + 1, Math.max(2, ans - 2)]);
    return {
      family: 'symbol-replace',
      mode: 'quant-scale',
      badge: '⚖️ 天平等量代换',
      prompt: `前两个天平保持平衡，要使第三个天平也平衡，“?”处应放几个 ${c3}？`,
      promptHtml: `前两个天平保持平衡，要使第三个天平平衡，“?”处应放（　　）个 ${c3}。`,
      speakText: `前两个天平保持平衡，要使第三个天平也平衡，问号处应该放几个？`,
      visualHtml: visualSvg,
      printVisualHtml: printSvg,
      options,
      answer: ans,
      answerText: `${ans} 个`,
      explainText,
      coachTitle: '天平等量代换绝招：把一样的图形“打包换进去”！',
      coachText: explainText,
      coachSpec: {
        tpl: 'symbol-replace',
        mode: 'quant-scale',
        s1, s2, s3, c1, c2, c3, ans, scales, step1Text, step2Text,
      },
    };
  }

  /**
   * P0 母题引擎 2：算理互译、步骤反推与计数器拨珠推理（归属 num）
   * 自动裂变 4 大变式：口算步骤反推原式 / 算理排雷辨析 / 计数器拨珠约束 / 符号位值表征
   */
  function genCalcReason(diff = 'standard', svg = global.ExamSvg, optMode = null) {
    const modePool = diff === 'basic'
      ? ['abacus-bead', 'sym-placeval', 'method-trap']
      : diff === 'standard'
        ? ['step-reverse', 'method-trap', 'abacus-bead', 'sym-placeval']
        : ['step-reverse', 'step-reverse', 'method-trap', 'abacus-bead'];
    const mode = optMode || pick(modePool);

    if (mode === 'step-reverse') {
      const subPool = diff === 'challenge'
        ? ['sub-teen', 'make10', 'break10']
        : diff === 'advanced'
          ? ['sub-teen', 'add-teen', 'make10']
          : ['sub-teen', 'add-teen'];
      const subType = pick(subPool);
      const kid = pick(['文文', '乐乐', '朵朵', '轩轩', '小可']);
      let step1, step2, ansExpr, traps, explainText, hintStep1, hintStep2;

      if (subType === 'sub-teen') {
        const ones = randInt(5, 9);
        const sub = randInt(2, ones - 1);
        const d1 = ones - sub;
        const a = 10 + ones;
        const res = 10 + d1;
        step1 = `${ones} − ${sub} = ${d1}`;
        step2 = `10 + ${d1} = ${res}`;
        ansExpr = `${a} − ${sub}`;
        traps = [
          `${10 + d1} − ${ones}`,
          `${10 + sub} − ${ones}`,
          d1 !== sub ? `${a} − ${d1}` : `${a} + ${sub}`,
        ];
        hintStep1 = `第二步加回 10，说明被减数原本藏着 1 个十（10 + ${ones} = ${a}）`;
        hintStep2 = `个位减去 ${sub}，所以原算式是 ${a} − ${sub} = ${res}`;
        explainText = `先算个位 ${step1}，再把十位的 10 加回来（${step2}），原来的被减数是 10+${ones}=${a}，减数是 ${sub}，所以算的是 ${ansExpr}。`;
      } else if (subType === 'add-teen') {
        const ones = randInt(1, 6);
        const add = randInt(2, 9 - ones);
        const s1 = ones + add;
        const a = 10 + ones;
        const res = 10 + s1;
        step1 = `${ones} + ${add} = ${s1}`;
        step2 = `10 + ${s1} = ${res}`;
        ansExpr = `${a} + ${add}`;
        traps = [
          `${10 + add} + ${s1}`,
          `${a} + ${s1}`,
          `${res} − ${add}`,
        ];
        hintStep1 = `第二步加回 10，说明原来的数是 10 + ${ones} = ${a}`;
        hintStep2 = `再加上 ${add}，原算式就是 ${a} + ${add} = ${res}`;
        explainText = `先把十几拆成 10 和 ${ones}，个位算 ${step1}，再加回 10 得 ${res}，所以原算式是 ${ansExpr}。`;
      } else if (subType === 'make10') {
        const big = pick([8, 9]);
        const need = 10 - big;
        const rest = randInt(2, 6);
        const small = need + rest;
        const res = 10 + rest;
        step1 = `${big} + ${need} = 10`;
        step2 = `10 + ${rest} = ${res}`;
        ansExpr = `${big} + ${small}`;
        traps = [
          `${big} + ${rest}`,
          `${big} + ${small + 1}`,
          `10 + ${small}`,
        ];
        hintStep1 = `凑十法拆了第二个数：分出 ${need} 去凑十，还剩 ${rest}`;
        hintStep2 = `把拆开的两份合回去：${need} + ${rest} = ${small}，原式是 ${big} + ${small}`;
        explainText = `凑十法把加数拆成了 ${need} 和 ${rest}，合回去是 ${need}+${rest}=${small}，所以原算式是 ${ansExpr} = ${res}。`;
      } else {
        // break10
        const sub = pick([7, 8, 9]);
        const rem10 = 10 - sub;
        const ones = randInt(1, sub - 1);
        const a = 10 + ones;
        const res = rem10 + ones;
        step1 = `10 − ${sub} = ${rem10}`;
        step2 = `${rem10} + ${ones} = ${res}`;
        ansExpr = `${a} − ${sub}`;
        traps = [
          `${10 + rem10} − ${sub}`,
          `${a} − ${res}`,
          `${10 + sub} − ${ones}`,
        ];
        hintStep1 = `破十法先用 10 减 ${sub}，再把剩下的 ${ones} 加回来`;
        hintStep2 = `原来被减数是 10 + ${ones} = ${a}，减去 ${sub}，即 ${a} − ${sub}`;
        explainText = `破十法把十几拆成 10 和 ${ones}，先算 ${step1}，再算 ${step2}，所以原算式是 ${ansExpr} = ${res}。`;
      }

      const uniq = [ansExpr];
      for (const t of traps) {
        if (!uniq.includes(t)) uniq.push(t);
      }
      while (uniq.length < 4) uniq.push(`${randInt(11, 18)} − ${randInt(2, 6)}`);
      const opts = shuffle(uniq.slice(0, 4)).map((expr) => ({
        id: expr,
        label: expr,
        text: expr,
        correct: expr === ansExpr,
      }));
      const printOpts = opts.slice(0, 3);
      if (!printOpts.some((o) => o.correct)) {
        printOpts[0] = opts.find((o) => o.correct);
      }

      const visualHtml = `<div class="comp-reason-card">
        <div class="comp-reason-step"><span>① 先算</span><strong>${step1}</strong></div>
        <div class="comp-reason-arrow">➔</div>
        <div class="comp-reason-step"><span>② 再算</span><strong>${step2}</strong></div>
      </div>`;

      return {
        family: 'calc-reason',
        mode,
        badge: '🧠 算理反推',
        prompt: `${kid}在算一道口算题时，先算 ${step1}，再算 ${step2}。${kid}算的是哪道算式？`,
        promptHtml: `${kid}计算一道题时，先算 <strong>${step1}</strong>，再算 <strong>${step2}</strong>，${kid}计算的是哪个算式？`,
        speakText: `${kid}算一道口算题时，先算 ${step1}，再算 ${step2}，他算的是哪道算式？`,
        visualHtml,
        layout: 'text-choice',
        options: opts,
        printOptions: shuffle(printOpts),
        answer: ansExpr,
        answerText: ansExpr,
        explainText,
        coachTitle: '算理反推绝招：把拆开的两部分“拼回原样”！',
        coachText: explainText,
        coachSpec: {
          tpl: 'calc-reason',
          mode: 'step-reverse',
          step1, step2, ansExpr, hintStep1, hintStep2,
        },
      };
    }

    if (mode === 'method-trap') {
      const total = pick([8, 9, 10]);
      const cut = randInt(2, 4);
      const ans = total - cut;
      const trapKind = pick(['dots', 'numline', 'text']);
      const wrongCut = cut + 1;

      const cardDots = {
        id: 'dots',
        correct: trapKind === 'dots',
        html: svg.renderMathMethodCardSVG({ kind: 'dots-cross', total, cross: trapKind === 'dots' ? wrongCut : cut, width: 128 }),
        printHtml: svg.renderMathMethodCardSVG({ kind: 'dots-cross', total, cross: trapKind === 'dots' ? wrongCut : cut, width: 118 }),
        desc: trapKind === 'dots' ? `圆点图划掉了 ${wrongCut} 个，算的是 ${total}−${wrongCut}` : `圆点图共 ${total} 个划掉 ${cut} 个，正确`,
      };
      const cardText = {
        id: 'text',
        correct: trapKind === 'text',
        html: svg.renderMathMethodCardSVG({
          kind: 'text-step',
          line1: trapKind === 'text' ? `因为 ${cut + 1}+${ans}=${total}` : `因为 ${cut}+${ans}=${total}`,
          line2: `所以 ${total}−${cut}=${ans}`,
          width: 128,
        }),
        printHtml: svg.renderMathMethodCardSVG({
          kind: 'text-step',
          line1: trapKind === 'text' ? `因为 ${cut + 1}+${ans}=${total}` : `因为 ${cut}+${ans}=${total}`,
          line2: `所以 ${total}−${cut}=${ans}`,
          width: 118,
        }),
        desc: trapKind === 'text' ? `想加算减写成了 ${cut + 1}+${ans}=${total}（实际是 ${cut + 1 + ans}）` : `想加算减 ${cut}+${ans}=${total}，正确`,
      };
      const cardNL = {
        id: 'numline',
        correct: trapKind === 'numline',
        html: svg.renderMathMethodCardSVG({
          kind: 'numline-jump',
          maxVal: 10,
          from: trapKind === 'numline' ? total - 1 : total,
          steps: cut,
          dir: -1,
          width: 128,
        }),
        printHtml: svg.renderMathMethodCardSVG({
          kind: 'numline-jump',
          maxVal: 10,
          from: trapKind === 'numline' ? total - 1 : total,
          steps: cut,
          dir: -1,
          width: 118,
        }),
        desc: trapKind === 'numline' ? `数轴从 ${total - 1} 起跳（不是从 ${total} 起跳！），算的是 ${total - 1}−${cut}` : `数轴从 ${total} 往回跳 ${cut} 格到 ${ans}，正确`,
      };

      const shuffled = shuffle([cardDots, cardText, cardNL]).map((c, idx) => ({
        ...c,
        label: `方法 ${['A', 'B', 'C'][idx]}`,
      }));
      const winIdx = shuffled.findIndex((o) => o.correct);
      const winCard = shuffled[winIdx];
      return {
        family: 'calc-reason',
        mode,
        badge: '🔎 算理排雷',
        prompt: `下面哪种方法【不能】正确算出“${total} − ${cut}”？`,
        promptHtml: `下面哪种方法<strong>不能</strong>计算出“${total} − ${cut}”？`,
        speakText: `仔细看三种方法，哪一种不能正确算出 ${total} 减 ${cut}？`,
        visualHtml: `<div class="comp-big-eq">${total} − ${cut} = ?</div>`,
        layout: 'visual-choice',
        options: shuffled.map((o) => ({ id: o.id, label: o.label, html: o.html, correct: o.correct })),
        printOptions: shuffled.map((o) => ({ html: o.printHtml, correct: o.correct })),
        answer: winCard.label,
        answerText: `选第 ${winIdx + 1} 个（${winCard.desc}）`,
        explainText: `逐个核对：${winCard.desc}，所以这种方法不能算出 ${total} − ${cut}！`,
        coachTitle: '算理排雷：盯着总数、起点和划掉/跳格的次数！',
        coachText: `${winCard.desc}，其余两种方法都正确表示了 ${total} − ${cut} = ${ans}！`,
        coachSpec: {
          tpl: 'calc-reason',
          mode: 'method-trap',
          total, cut, ans, trapKind, winLabel: winCard.label, winDesc: winCard.desc,
        },
      };
    }

    if (mode === 'abacus-bead') {
      const subMode = pick(['add-one-impossible', 'bead-count']);
      if (subMode === 'add-one-impossible') {
        const base = randInt(2, 8);
        const vOnes = base + 1;
        const vTens = base + 10;
        const impossiblePool = [base + 11, base + 9, base + 2].filter((x) => x <= 20 && x !== vOnes && x !== vTens);
        const ans = pick(impossiblePool);
        const opts = [vOnes, vTens, ans].sort((a, b) => a - b).map((v) => ({
          id: String(v),
          label: String(v),
          text: String(v),
          correct: v === ans,
        }));
        const abSvg = svg.renderAbacusSVG(base);
        return {
          family: 'calc-reason',
          mode,
          badge: '🧮 拨珠推理',
          prompt: `在下面计数器上【再拨 1 颗珠子】，不可能表示的数是哪一个？`,
          promptHtml: `在计数器上再拨 1 颗珠子，<strong>不可能</strong>表示的数是哪一个？<span class="ex-inline-diag">${abSvg}</span>`,
          speakText: `在计数器上再拨一颗珠子，不可能表示的数是哪一个？`,
          visualHtml: `<div class="comp-scale-art">${abSvg}</div>`,
          layout: 'text-choice',
          options: opts,
          printOptions: opts,
          answer: ans,
          answerText: `${ans}`,
          explainText: `现在计数器上是 ${base}。再拨 1 颗珠子只有 2 种放法：放个位变成 ${vOnes}，放十位变成 ${vTens}；所以不可能变成 ${ans}！`,
          coachTitle: '再拨 1 颗珠子只有 2 个去处：个位 +1 或十位 +10！',
          coachText: `现在是 ${base}：珠子放个位 → ${vOnes}；放十位 → ${vTens}。剩下的 ${ans} 就是不可能的数！`,
          coachSpec: {
            tpl: 'calc-reason',
            mode: 'abacus-add1',
            base, vOnes, vTens, ans,
          },
        };
      }

      // bead-count：拨出 15 需要几颗珠子
      const n = randInt(11, 18);
      const ones = n % 10;
      const ans = 1 + ones;
      const opts = makeChoiceNums(ans, 2, 19, 4, '颗', [n, ones, ans + 1]);
      const printOpts = shuffle([ans, ones, n]).sort((a, b) => a - b).map((v) => ({
        text: `${v} 颗`,
        correct: v === ans,
      }));
      const emptyAb = svg.renderAbacusSVG(0);
      return {
        family: 'calc-reason',
        mode,
        badge: '🧮 拨珠计数',
        prompt: `在计数器上拨出【${n}】，一共需要用多少颗珠子？`,
        promptHtml: `在计数器上拨出 <strong>${n}</strong>，一共需要用多少颗珠子？<span class="ex-inline-diag">${emptyAb}</span>`,
        speakText: `在计数器上拨出 ${n}，一共需要用多少颗珠子？`,
        visualHtml: `<div class="comp-big-eq">拨出 <span class="comp-eq-blank">${n}</span> 需要几颗珠？</div>`,
        layout: 'text-choice',
        options: opts,
        printOptions: printOpts,
        answer: ans,
        answerText: `${ans} 颗`,
        explainText: `${n} 由 1 个十和 ${ones} 个一组成：十位拨 1 颗珠子，个位拨 ${ones} 颗珠子，一共 1 + ${ones} = ${ans} 颗（不是 ${n} 颗哦）！`,
        coachTitle: '十位上 1 颗珠子就能顶 10！',
        coachText: `十位只需 1 颗珠子表示 10，个位拨 ${ones} 颗表示 ${ones}，合起来只要 1 + ${ones} = ${ans} 颗珠子！`,
        coachSpec: {
          tpl: 'calc-reason',
          mode: 'abacus-count',
          n, tens: 1, ones, ans,
        },
      };
    }

    // sym-placeval：自定符号位值表征（★=10, ●=1）
    const ones = randInt(2, 8);
    const ans = 10 + ones;
    const visualSvg = svg.renderSymbolPlaceValSVG({ tens: 1, ones, width: 252 });
    const printSvg = svg.renderSymbolPlaceValSVG({ tens: 1, ones, width: 196 });
    const opts = makeChoiceNums(ans, 4, 20, 4, '', [1 + ones, ans + 1, ans - 1]);
    return {
      family: 'calc-reason',
      mode,
      badge: '✨ 符号位值',
      prompt: `如果用 ★ 表示 10，● 表示 1，下图一共表示几？`,
      promptHtml: `如果用 ★ 表示 10，● 表示 1，下面图形表示的数是（　　）。`,
      speakText: `如果用五角星表示 10，圆点表示 1，下面的图形一共表示几？`,
      visualHtml: visualSvg,
      printVisualHtml: printSvg,
      layout: 'text-choice',
      options: opts,
      printOptions: pickPrintChoices(opts, 3),
      answer: ans,
      answerText: `${ans}`,
      explainText: `1 个 ★ 表示 10，${ones} 个 ● 表示 ${ones}，合起来是 10 + ${ones} = ${ans}（别直接数成 ${1 + ones} 个图形哦）！`,
      coachTitle: '看清图例：大符号 1 个顶 10！',
      coachText: `1 颗 ★ = 10，${ones} 颗 ● = ${ones}，10 + ${ones} = ${ans}！`,
      coachSpec: {
        tpl: 'calc-reason',
        mode: 'sym-placeval',
        tens: 1, ones, ans,
      },
    };
  }

  /**
   * P0 母题引擎 3：策略选优与目标凑数（归属 apply）
   * 自动裂变 3 大生活皮肤：选两辆车最合适 / 选 2 个不同生字笔画最值 / 扑克牌凑 10 排除
   */
  function genStrategyPick(diff = 'standard', svg = global.ExamSvg, optMode = null) {
    const modePool = diff === 'basic'
      ? ['chars-minmax', 'vehicles']
      : diff === 'standard'
        ? ['vehicles', 'chars-minmax', 'poker-make10']
        : ['vehicles', 'chars-minmax', 'poker-make10', 'poker-make10'];
    const mode = optMode || pick(modePool);

    if (mode === 'vehicles') {
      const presets = [
        { seats: [4, 7, 10], kids: 15 }, // 7+10=17 唯一够坐
        { seats: [4, 6, 10], kids: 13 }, // 4+10=14(空1) 优于 6+10=16(空3)
        { seats: [5, 7, 10], kids: 14 }, // 5+10=15(空1) 优于 7+10=17(空3)
        { seats: [4, 8, 10], kids: 11 }, // 4+8=12(空1) 优于 4+10=14(空3)
        { seats: [5, 6, 9], kids: 13 },  // 5+9=14(空1) 优于 6+9=15(空2)
        { seats: [3, 7, 9], kids: 15 },  // 7+9=16 唯一够坐
      ];
      const p = pick(presets);
      const tags = ['A车', 'B车', 'C车'];
      const items = p.seats.map((s, i) => ({ tag: tags[i], seats: s }));
      const pairs = [
        { i: 0, j: 1, sum: p.seats[0] + p.seats[1], label: `${p.seats[0]}座 和 ${p.seats[1]}座` },
        { i: 0, j: 2, sum: p.seats[0] + p.seats[2], label: `${p.seats[0]}座 和 ${p.seats[2]}座` },
        { i: 1, j: 2, sum: p.seats[1] + p.seats[2], label: `${p.seats[1]}座 和 ${p.seats[2]}座` },
      ];
      // 唯一最优：sum >= kids 且 sum 最小
      const valid = pairs.filter((x) => x.sum >= p.kids).sort((a, b) => a.sum - b.sum);
      const best = valid[0];
      const options = pairs.map((pr) => ({
        id: `${pr.i}-${pr.j}`,
        label: pr.label,
        text: pr.label,
        correct: pr === best,
      }));
      const visualSvg = svg.renderStrategyCardsSVG({ skin: 'vehicles', items, width: 320 });
      const printSvg = svg.renderStrategyCardsSVG({ skin: 'vehicles', items, width: 266 });
      const calcSummary = pairs.map((pr) => `${pr.label}共${pr.sum}座`).join('，');
      return {
        family: 'strategy-pick',
        mode,
        badge: '🚌 选车策略',
        prompt: `有 ${p.kids} 个小朋友去春游，租下面哪【两辆车】最合适（坐得下又最不浪费座位）？`,
        promptHtml: `有 <strong>${p.kids}</strong> 个小朋友乘车，选下面哪两辆车比较合适？`,
        speakText: `有 ${p.kids} 个小朋友乘车，选下面哪两辆车最合适，既坐得下又最不浪费空座？`,
        visualHtml: visualSvg,
        printVisualHtml: printSvg,
        layout: 'text-choice',
        options,
        printOptions: options,
        answer: best.label,
        answerText: `${best.label}（共 ${best.sum} 座）`,
        explainText: `把两辆车座位分别相加：${calcSummary}。要坐下 ${p.kids} 人且空座最少，选 ${best.label}（共 ${best.sum} 座，空 ${best.sum - p.kids} 座）最合适！`,
        coachTitle: '选两辆车秘籍：先算每种组合的总座位，选“刚够坐、空座最少”的！',
        coachText: `${calcSummary}。${best.sum} ≥ ${p.kids} 且最接近 ${p.kids}，所以选 ${best.label}！`,
        coachSpec: {
          tpl: 'strategy-pick',
          mode: 'vehicles',
          kids: p.kids,
          pairs,
          bestLabel: best.label,
          bestSum: best.sum,
        },
      };
    }

    if (mode === 'chars-minmax') {
      const charBank = [
        { ch: '人', strokes: 2 },
        { ch: '大', strokes: 3 },
        { ch: '书', strokes: 4 },
        { ch: '正', strokes: 5 },
        { ch: '米', strokes: 6 },
        { ch: '花', strokes: 7 },
        { ch: '雨', strokes: 8 },
        { ch: '是', strokes: 9 },
        { ch: '家', strokes: 10 },
      ];
      const chosen = shuffle(charBank).slice(0, 4);
      const sorted = chosen.slice().sort((a, b) => a.strokes - b.strokes);
      const askMin = pick([true, false]);
      const pair = askMin ? [sorted[0], sorted[1]] : [sorted[2], sorted[3]];
      const ans = pair[0].strokes + pair[1].strokes;
      const trapSame = askMin ? sorted[0].strokes * 2 : sorted[3].strokes * 2;
      const trapMid = askMin ? sorted[0].strokes + sorted[2].strokes : sorted[1].strokes + sorted[3].strokes;
      const options = makeChoiceNums(ans, 4, 20, 4, '笔', [trapSame, trapMid, ans + (askMin ? 1 : -1)]);
      const visualSvg = svg.renderStrategyCardsSVG({ skin: 'chars', items: chosen, width: 300 });
      const printSvg = svg.renderStrategyCardsSVG({ skin: 'chars', items: chosen, width: 248 });
      const word = askMin ? '最少' : '最多';
      return {
        family: 'strategy-pick',
        mode,
        badge: '✍️ 策略最值',
        prompt: `从下面 4 个生字中抄写 2 个【不同】的字，${word}一共要写多少笔？`,
        promptHtml: `从下面抄写 2 个<strong>不同</strong>的生字，${word}是几笔？`,
        speakText: `从下面 4 个生字中抄写 2 个不同的字，${word}一共要写多少笔？`,
        visualHtml: visualSvg,
        printVisualHtml: printSvg,
        layout: 'text-choice',
        options,
        printOptions: pickPrintChoices(options, 3),
        answer: ans,
        answerText: `${ans} 笔（${pair[0].ch} ${pair[0].strokes}笔 + ${pair[1].ch} ${pair[1].strokes}笔）`,
        explainText: `要求抄 2 个“不同”的字，求${word}就挑笔画${askMin ? '最小' : '最大'}的两个字：「${pair[0].ch}」(${pair[0].strokes}笔) + 「${pair[1].ch}」(${pair[1].strokes}笔) = ${ans} 笔！`,
        coachTitle: `审题抓关键词：「不同」+「${word}」= 挑${askMin ? '最小' : '最大'}的 2 个相加！`,
        coachText: `先按笔画排队：${sorted.map((x) => `${x.ch}(${x.strokes})`).join(' < ')}；选${word}的两个不同字：${pair[0].strokes} + ${pair[1].strokes} = ${ans} 笔！`,
        coachSpec: {
          tpl: 'strategy-pick',
          mode: 'chars-minmax',
          askMin,
          sorted,
          pair,
          ans,
        },
      };
    }

    // poker-make10：三组扑克牌，哪一组任选 2~3 张【不能】凑成 10（程序严格穷举校验！）
    function findSubsetSum10(cards) {
      const n = cards.length;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          if (cards[i] + cards[j] === 10) return [cards[i], cards[j]];
        }
      }
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          for (let k = j + 1; k < n; k++) {
            if (cards[i] + cards[j] + cards[k] === 10) return [cards[i], cards[j], cards[k]];
          }
        }
      }
      return null;
    }

    const goodHandsPool = [
      [1, 3, 6, 8], // 1+3+6=10
      [2, 4, 6, 9], // 4+6=10
      [1, 2, 7, 5], // 1+2+7=10
      [3, 5, 7, 2], // 3+7=10
      [1, 4, 5, 8], // 1+4+5=10
      [2, 3, 5, 9], // 2+3+5=10
      [4, 6, 3, 8], // 4+6=10
    ];
    const badHandsPool = [
      [2, 4, 7, 9], // pairs:6,9,11,11,13,16; triples:13,15,18,20 -> NONE 10!
      [1, 4, 7, 8], // pairs:5,8,9,11,12,15; triples:12,13,16,19 -> NONE 10!
      [2, 5, 6, 9], // pairs:7,8,11,11,14,15; triples:13,16,17,20 -> NONE 10!
      [3, 4, 8, 9], // pairs:7,11,12,12,13,17; triples:15,16,20,21 -> NONE 10!
      [1, 5, 6, 8], // pairs:6,7,9,11,13,14; triples:12,14,15,19 -> NONE 10!
    ];
    const gHands = shuffle(goodHandsPool).slice(0, 2).map((h) => shuffle(h));
    const bHand = shuffle(pick(badHandsPool));
    const groups = shuffle([
      { cards: gHands[0], make: findSubsetSum10(gHands[0]), isBad: false },
      { cards: gHands[1], make: findSubsetSum10(gHands[1]), isBad: false },
      { cards: bHand, make: null, isBad: true },
    ]).map((g, idx) => ({
      ...g,
      id: `g${idx}`,
      label: `第 ${idx + 1} 组`,
      html: svg.renderStrategyCardsSVG({ skin: 'poker', items: g.cards, width: 132 }),
      printHtml: svg.renderStrategyCardsSVG({ skin: 'poker', items: g.cards, width: 118 }),
      correct: g.isBad,
    }));
    const badIdx = groups.findIndex((g) => g.correct);
    const goodExps = groups
      .filter((g) => !g.correct)
      .map((g) => `${g.label}可凑 ${g.make.join('+')}=10`)
      .join('；');

    return {
      family: 'strategy-pick',
      mode,
      badge: '🃏 扑克凑十排雷',
      prompt: `下面三组扑克牌（A 看成 1），每组任选 2 张或 3 张，【哪一组不能】相加等于 10？`,
      promptHtml: `下面三组扑克牌中（A 看成 1），每组任选两张或三张，<strong>哪一组不能</strong>通过相加等于 10？`,
      speakText: `下面三组扑克牌中，A 看成 1，每组任选两张或三张，哪一组不能相加等于 10？`,
      visualHtml: `<div class="comp-big-eq">目标：选 2~3 张凑成 <span class="comp-eq-blank">10</span></div>`,
      layout: 'visual-choice',
      options: groups.map((g) => ({ id: g.id, label: g.label, html: g.html, correct: g.correct })),
      printOptions: groups.map((g) => ({ html: g.printHtml, correct: g.correct })),
      answer: groups[badIdx].label,
      answerText: `选第 ${badIdx + 1} 组（[${groups[badIdx].cards.map((v) => (v === 1 ? 'A' : v)).join(', ')}] 无法凑出 10）`,
      explainText: `${goodExps}；只有第 ${badIdx + 1} 组无论挑 2 张还是 3 张都凑不出 10！`,
      coachTitle: '扑克凑 10 秘籍：先找“2 张凑十好朋友”，再试“3 张合十”！',
      coachText: `${goodExps}，所以不能凑出 10 的是第 ${badIdx + 1} 组！`,
      coachSpec: {
        tpl: 'strategy-pick',
        mode: 'poker-make10',
        groups: groups.map((g) => ({ label: g.label, cards: g.cards, make: g.make, isBad: g.isBad })),
        badLabel: groups[badIdx].label,
      },
    };
  }

  /* ==================== 整卷生成主入口 ==================== */

  function generateExamPaper(config = {}) {
    const svg = global.ExamSvg;
    const diff = DIFFICULTY_META[config.difficulty] ? config.difficulty : 'standard';
    const meta = DIFFICULTY_META[diff];
    const seedCode = `E${randInt(100, 999)}`;
    const now = new Date();
    const dateLabel = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`;

    const sections = {
      sec1: config.sec1 !== false,
      sec2: config.sec2 !== false,
      sec3: config.sec3 !== false,
      sec4: config.sec4 !== false,
      sec5: config.sec5 !== false,
      sec6: config.sec6 !== false,
      sec7: config.sec7 !== false,
    };

    // 让「一、选一选」第 3 题在同步/进阶/培优时智能轮换融入 P0 新素养题（算理反推/拨珠推理/策略选优），实现一键换卷千变万化！
    let q3;
    if (diff !== 'basic' && pick([true, false])) {
      const p0Choice = pick(['calc-reason', 'strategy-pick']);
      const raw = p0Choice === 'calc-reason'
        ? genCalcReason(diff, svg, pick(['step-reverse', 'abacus-bead', 'method-trap']))
        : genStrategyPick(diff, svg, pick(['vehicles', 'poker-make10']));
      q3 = {
        qNum: 3,
        layout: raw.layout === 'visual-choice' ? 'visual-choice' : 'text-choice',
        promptHtml: raw.promptHtml,
        extraVisualHtml: raw.printVisualHtml || '',
        options: raw.printOptions || raw.options,
        answerText: raw.answerText,
        explainText: raw.explainText,
      };
    } else {
      q3 = genQ3(diff);
    }

    // 附加板块七：⭐ 思维拓展营（图形代换 / 天平定量代换）
    const q21Raw = genSymbolReplace(diff, svg);
    const q21 = {
      qNum: 21,
      badge: q21Raw.badge,
      promptHtml: q21Raw.promptHtml,
      visualHtml: q21Raw.printVisualHtml || q21Raw.visualHtml,
      answerText: q21Raw.answerText,
      explainText: q21Raw.explainText,
    };

    return {
      seedCode,
      difficulty: diff,
      difficultyMeta: meta,
      title: (config.customTitle || '').trim() || meta.defaultTitle,
      dateLabel,
      sections,
      q1: genQ1(diff, svg),
      q2: genQ2(diff, svg),
      q3,
      q4: genQ4(diff, svg),
      q5: genQ5(diff, svg),
      q6: genQ6(diff, svg),
      q7: genQ7(diff, svg),
      q8: genQ8(diff, svg),
      q9: genQ9(diff),
      q10: genQ10(diff, svg),
      q11: genQ11(diff),
      q12: genQ12(diff),
      q13: genQ13(diff, svg),
      q14: genQ14(diff, svg),
      q15: genQ15(diff, svg),
      q16: genQ16(diff, svg),
      q17: genQ17(diff),
      q18: genQ18(diff, svg),
      q19: genQ19(diff),
      q20: genQ20(diff),
      q21,
    };
  }

  /* ==================== 试卷 HTML 渲染器（精准 A4 双页 + 答案解析页） ==================== */

  function renderEqBoxes(kind, unit = '') {
    const u = unit ? `<span class="ex-unit">（${unit}）</span>` : '';
    if (kind === 'chain') {
      return `<span class="ex-eq-boxes"><span class="ex-sq"></span><span class="ex-cir"></span><span class="ex-sq"></span><span class="ex-cir"></span><span class="ex-sq"></span><span class="ex-eq-sign">=</span><span class="ex-sq"></span>${u}</span>`;
    }
    return `<span class="ex-eq-boxes"><span class="ex-sq"></span><span class="ex-cir"></span><span class="ex-sq"></span><span class="ex-eq-sign">=</span><span class="ex-sq"></span>${u}</span>`;
  }

  function renderChoiceRow(q) {
    if (q.layout === 'visual-choice') {
      return `<div class="ex-choice-row ex-choice-row--visual">
        ${q.options.map((o) => `
          <div class="ex-choice-item">
            <div class="ex-choice-art">${o.html}</div>
            <span class="ex-tick-box" aria-hidden="true"></span>
          </div>
        `).join('')}
      </div>`;
    }
    if (q.layout === 'seq-choice') {
      return `
        <div class="ex-seq-line"><strong>${q.qNum}、</strong><div class="ex-seq-strip">${q.seqHtml}</div></div>
        <div class="ex-q-subtext">${q.promptHtml}</div>
        <div class="ex-choice-row ex-choice-row--visual">
          ${q.options.map((o) => `
            <div class="ex-choice-item">
              <div class="ex-choice-art">${o.html}</div>
              <span class="ex-tick-box" aria-hidden="true"></span>
            </div>
          `).join('')}
        </div>
      `;
    }
    if (q.layout === 'speech-choice') {
      return `<div class="ex-choice-row ex-choice-row--speech">
        ${q.options.map((o) => `
          <div class="ex-speech-item">
            <div class="ex-speech-art">${o.svg}</div>
            <div class="ex-speech-foot"><span>${o.name}</span><span class="ex-tick-box" aria-hidden="true"></span></div>
          </div>
        `).join('')}
      </div>`;
    }
    // text-choice
    return `<div class="ex-choice-row ex-choice-row--text">
      ${q.options.map((o) => `
        <div class="ex-choice-text-item">
          <span>${o.text}</span><span class="ex-tick-box" aria-hidden="true"></span>
        </div>
      `).join('')}
    </div>`;
  }

  function renderExamSheetsHTML(exam, options = {}) {
    const {
      childName = '',
      className = '',
      showAnswerKey = true,
      monoInk = false,
      showParentNote = true,
    } = options;

    const monoCls = monoInk ? ' sheet--mono exam-mono' : '';
    const sec = exam.sections;
    const nameDisp = childName ? escHtml(childName) : '________';
    const classDisp = className ? escHtml(className) : '______';

    // 统计启用的大题号（中文大写动态顺序，保证关掉某个板块时题号也依然连贯！）
    const cnNums = ['一', '二', '三', '四', '五', '六', '七'];
    let secCursor = 0;
    const nextSecCn = () => cnNums[secCursor++];
    const sec1Cn = sec.sec1 ? nextSecCn() : '';
    const sec2Cn = sec.sec2 ? nextSecCn() : '';
    const sec3Cn = sec.sec3 ? nextSecCn() : '';
    const sec4Cn = sec.sec4 ? nextSecCn() : '';
    const sec5Cn = sec.sec5 ? nextSecCn() : '';
    const sec6Cn = sec.sec6 ? nextSecCn() : '';
    const sec7Cn = sec.sec7 ? nextSecCn() : '';

    // ==================== 第 1 页：卷头 + 一、选一选 + 二、填一填（6~10） ====================
    const page1Parts = [];

    if (sec.sec1) {
      page1Parts.push(`
        <section class="ex-section">
          <h3 class="ex-sec-title">${sec1Cn}、选一选。<span class="ex-sec-hint">（在正确答案下面的 □ 中画 “√”）</span></h3>
          <div class="ex-q-grid-2">
            <div class="ex-q">
              <div class="ex-q-prompt"><strong>1、</strong>${exam.q1.promptHtml}</div>
              ${renderChoiceRow(exam.q1)}
            </div>
            <div class="ex-q">
              <div class="ex-q-prompt"><strong>2、</strong>${exam.q2.promptHtml}</div>
              ${renderChoiceRow(exam.q2)}
            </div>
          </div>
          <div class="ex-q">
            <div class="ex-q-prompt"><strong>3、</strong>${exam.q3.promptHtml}</div>
            ${exam.q3.extraVisualHtml ? `<div class="ex-p0-extra-art">${exam.q3.extraVisualHtml}</div>` : ''}
            ${renderChoiceRow(exam.q3)}
          </div>
          <div class="ex-q">
            ${renderChoiceRow(exam.q4)}
          </div>
          <div class="ex-q">
            <div class="ex-q-prompt"><strong>5、</strong>${exam.q5.promptHtml}</div>
            ${renderChoiceRow(exam.q5)}
          </div>
        </section>
      `);
    }

    if (sec.sec2) {
      page1Parts.push(`
        <section class="ex-section">
          <h3 class="ex-sec-title">${sec2Cn}、填一填。</h3>

          <div class="ex-q">
            <div class="ex-q-prompt"><strong>6、</strong>看图写数。</div>
            <div class="ex-count-grid">
              ${exam.q6.items.map((it) => `
                <div class="ex-count-card">
                  <div class="ex-count-art">${it.svg}</div>
                  <div class="ex-tianzi-box" aria-hidden="true"></div>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="ex-q">
            <div class="ex-q-prompt ex-q-prompt--flex"><strong>7、</strong>${exam.q7.nlSvg}</div>
            <div class="ex-sub-list">
              ${exam.q7.subPrompts.map((txt, idx) => `<div class="ex-sub-row">(${idx + 1}) ${txt}</div>`).join('')}
            </div>
          </div>

          <div class="ex-q">
            <div class="ex-q-prompt"><strong>8、</strong>找规律填数或画图。</div>
            <div class="ex-sub-list">
              <div class="ex-sub-row">(1) ${exam.q8.sub1Html}</div>
              <div class="ex-sub-row">(2) ${exam.q8.sub2Html}</div>
              <div class="ex-sub-row ex-sub-row--bricks">(3) ${exam.q8.bricksSvg}</div>
            </div>
          </div>

          <div class="ex-q">
            <div class="ex-q-prompt"><strong>9、</strong>在 ○ 里填上 “&gt;” “&lt;” 或 “=”。</div>
            <div class="ex-cmp-grid">
              ${exam.q9.items.map((c) => `
                <div class="ex-cmp-item"><span>${c.leftText}</span><span class="ex-cir-sm"></span><span>${c.rightText}</span></div>
              `).join('')}
            </div>
          </div>

          <div class="ex-q">
            <div class="ex-solid-line"><strong>10、</strong><div class="ex-solid-row">${exam.q10.rowHtml}</div></div>
            <div class="ex-sub-list">
              <div class="ex-sub-row">(1) ${exam.q10.sub1Html}</div>
              <div class="ex-sub-row">(2) ${exam.q10.sub2Html}</div>
              <div class="ex-sub-row">(3) ${exam.q10.sub3Html}</div>
            </div>
          </div>
        </section>
      `);
    }

    const page1Html = page1Parts.length > 0 ? `
      <article class="a4-sheet exam-sheet${monoCls}" aria-label="${escHtml(exam.title)} 第1页">
        <header class="exam-header">
          <div class="exam-title-row">
            <h2 class="exam-title">${escHtml(exam.title)}</h2>
            <span class="exam-diff-badge">${exam.difficultyMeta.badge}</span>
          </div>
          <div class="exam-meta-row">
            <span>班级：<strong class="meta-fill">${classDisp}</strong></span>
            <span>姓名：<strong class="meta-fill">${nameDisp}</strong></span>
            <span>学号：<strong class="meta-fill">_____</strong></span>
            <span>日期：<strong class="meta-fill">${exam.dateLabel}</strong></span>
            <span>成绩：<strong class="meta-fill">_______</strong></span>
          </div>
        </header>
        <div class="exam-body">${page1Parts.join('')}</div>
        <footer class="sheet-footer exam-footer">
          <span>第 1 页（共 2 页）· 请认真读题、仔细检查</span>
          <span>数学小飞船 · 综合试卷 #${exam.seedCode}</span>
        </footer>
      </article>
    ` : '';

    // ==================== 第 2 页：Q11 + 三、口算 + 四、操作 + 五、看图列式 + 六、解决问题 ====================
    const page2Parts = [];

    if (sec.sec2) {
      page2Parts.push(`
        <section class="ex-section ex-section--tight">
          <div class="ex-q">
            <div class="ex-q-prompt"><strong>11、</strong>${exam.q11.promptTitle}</div>
            <div class="ex-blank-eq-row cols-${exam.q11.items.length}">
              ${exam.q11.items.map((it) => `<span class="ex-blank-eq">${it.html}</span>`).join('')}
            </div>
          </div>
        </section>
      `);
    }

    if (sec.sec3) {
      page2Parts.push(`
        <section class="ex-section">
          <h3 class="ex-sec-title">${sec3Cn}、口算大闯关。</h3>
          <div class="ex-oral-wrap">
            <strong class="ex-oral-num">12、</strong>
            <div class="ex-oral-grid">
              ${exam.q12.items.map((it) => `<div class="ex-oral-item">${it.expr}</div>`).join('')}
            </div>
          </div>
        </section>
      `);
    }

    if (sec.sec4) {
      page2Parts.push(`
        <section class="ex-section">
          <h3 class="ex-sec-title">${sec4Cn}、操作题。</h3>

          <div class="ex-q">
            <div class="ex-q-prompt"><strong>13、</strong>看算式，画一画，填一填。</div>
            <div class="ex-op-grid">
              <div class="ex-op-row"><span>(1)</span>${exam.q13.sub1.svg}<span class="ex-op-eq">${exam.q13.sub1.eqHtml}</span></div>
              <div class="ex-op-row"><span>(2)</span>${exam.q13.sub2.svg}<span class="ex-op-eq">${exam.q13.sub2.eqHtml}</span></div>
              <div class="ex-op-row"><span>(3)</span>${exam.q13.sub3.svg}<span class="ex-op-eq">${exam.q13.sub3.eqHtml}</span></div>
              <div class="ex-op-row"><span>(4)</span>${exam.q13.sub4.svg}<span class="ex-op-eq">${exam.q13.sub4.eqHtml}</span></div>
            </div>
          </div>

          <div class="ex-q ex-q14-row">
            <div class="ex-q14-left">
              <div class="ex-q-prompt"><strong>14、</strong>按要求在右边的方格里画一画。</div>
              <div class="ex-sub-list">
                ${exam.q14.rules.map((r, i) => `<div class="ex-sub-row">(${i + 1}) ${r}</div>`).join('')}
              </div>
            </div>
            <div class="ex-q14-right">${exam.q14.blankGridSvg}</div>
          </div>

          <div class="ex-q">
            <div class="ex-q-prompt"><strong>15、</strong>${exam.q15.promptHtml}</div>
            <div class="ex-dotpat-wrap">${exam.q15.patternSvg}</div>
          </div>
        </section>
      `);
    }

    if (sec.sec5) {
      const q16Cards = [
        `<div class="ex-pict-card">
          <div class="ex-pict-art">${exam.q16.p1.svg}</div>
          <div class="ex-pict-eqs">${renderEqBoxes(exam.q16.p1.eqKind)}</div>
        </div>`,
        `<div class="ex-pict-card">
          <div class="ex-pict-art">${exam.q16.p2.svg}</div>
          <div class="ex-pict-eqs">${renderEqBoxes(exam.q16.p2.eqKind)}</div>
        </div>`,
        `<div class="ex-pict-card ex-pict-card--three">
          <div class="ex-pict-three-wrap">
            <div class="ex-pict-art">${exam.q16.p3.svg}<div class="ex-pict-note">一图三式（1加2减）</div></div>
            <div class="ex-pict-eqs ex-pict-eqs--stack">
              ${renderEqBoxes('single')}
              ${renderEqBoxes('single')}
              ${renderEqBoxes('single')}
            </div>
          </div>
        </div>`,
      ];
      if (exam.q16.p4) {
        q16Cards.push(`
          <div class="ex-pict-card">
            <div class="ex-pict-art">${exam.q16.p4.svg}</div>
            <div class="ex-pict-eqs">${renderEqBoxes('single')}</div>
          </div>
        `);
      }

      page2Parts.push(`
        <section class="ex-section">
          <h3 class="ex-sec-title">${sec5Cn}、看图列式。</h3>
          <div class="ex-pict-grid ${exam.q16.p4 ? 'is-four' : 'is-three'}">
            <strong class="ex-pict-num">16、</strong>
            <div class="ex-pict-cells">${q16Cards.join('')}</div>
          </div>
        </section>
      `);
    }

    if (sec.sec6) {
      page2Parts.push(`
        <section class="ex-section">
          <h3 class="ex-sec-title">${sec6Cn}、解决问题。</h3>

          <div class="ex-word-item">
            <div class="ex-q-prompt"><strong>17、</strong>${exam.q17.promptHtml}</div>
            <div class="ex-word-ans">${renderEqBoxes(exam.q17.eqKind, exam.q17.unit)}<span class="ex-reply">${exam.q17.replyTemplate}</span></div>
          </div>

          <div class="ex-word-item ex-word-item--pile">
            <div class="ex-word-main">
              <div class="ex-q-prompt"><strong>18、</strong>${exam.q18.promptHtml}</div>
              <div class="ex-word-ans">${renderEqBoxes('single', exam.q18.unit)}<span class="ex-reply">${exam.q18.replyTemplate}</span></div>
            </div>
            <div class="ex-word-side">${exam.q18.pileSvg}</div>
          </div>

          <div class="ex-word-item">
            <div class="ex-q-prompt"><strong>19、</strong>${exam.q19.promptHtml}</div>
            <div class="ex-word-sub">
              <span>(1) ${exam.q19.sub1Prompt}</span>
              ${renderEqBoxes('single', exam.q19.unit)}
            </div>
            <div class="ex-word-sub">
              <span>(2) ${exam.q19.sub2Prompt}</span>
              ${renderEqBoxes('single', exam.q19.unit)}
            </div>
          </div>

          <div class="ex-word-item">
            <div class="ex-q-prompt"><strong>20、</strong>${exam.q20.promptHtml}</div>
            <div class="ex-word-ans">${renderEqBoxes(exam.q20.eqKind, exam.q20.unit)}<span class="ex-reply">${exam.q20.replyTemplate}</span></div>
          </div>
        </section>
      `);
    }

    if (sec.sec7 && exam.q21) {
      page2Parts.push(`
        <section class="ex-section ex-bonus-section">
          <h3 class="ex-sec-title ex-sec-title--bonus">${sec7Cn}、思维拓展营（附加题 10☆）</h3>
          <div class="ex-bonus-row">
            <div class="ex-bonus-main">
              <div class="ex-q-prompt"><strong>21、</strong>${exam.q21.promptHtml}</div>
            </div>
            <div class="ex-bonus-art">${exam.q21.visualHtml}</div>
          </div>
        </section>
      `);
    }

    const parentBoxHtml = showParentNote ? `
      <div class="ex-parent-note-box">
        <span><strong>家长批改与复盘：</strong></span>
        <span>□ 空间积木</span>
        <span>□ 图形规律</span>
        <span>□ 审题细心</span>
        <span>□ 一图三式</span>
        <span>□ 解决问题</span>
        <span class="ex-sign-blank">家长签字：____________</span>
      </div>
    ` : '';

    const page2Html = page2Parts.length > 0 ? `
      <article class="a4-sheet exam-sheet${monoCls}" aria-label="${escHtml(exam.title)} 第2页">
        <div class="exam-body">${page2Parts.join('')}</div>
        ${parentBoxHtml}
        <footer class="sheet-footer exam-footer">
          <span>第 ${page1Html ? '2' : '1'} 页（共 ${page1Html ? '2' : '1'} 页）· 做完从头到尾检查一遍哦！</span>
          <span>数学小飞船 · 综合试卷 #${exam.seedCode}</span>
        </footer>
      </article>
    ` : '';

    // ==================== 第 3 页（可选）：家长批改参考答案与解析 ====================
    let answerHtml = '';
    if (showAnswerKey) {
      const rows = [];
      const pushAns = (q, extraVisual = '') => {
        rows.push(`
          <div class="ex-ans-card">
            <div class="ex-ans-head"><strong>第 ${q.qNum} 题：</strong><span>${escHtml(q.answerText)}</span></div>
            <div class="ex-ans-exp">${escHtml(q.explainText)}</div>
            ${extraVisual ? `<div class="ex-ans-vis">${extraVisual}</div>` : ''}
          </div>
        `);
      };
      if (sec.sec1) {
        pushAns(exam.q1); pushAns(exam.q2); pushAns(exam.q3); pushAns(exam.q4); pushAns(exam.q5);
      }
      if (sec.sec2) {
        pushAns(exam.q6); pushAns(exam.q7);
        pushAns(exam.q8, exam.q8.bricksAnsSvg);
        pushAns(exam.q9); pushAns(exam.q10); pushAns(exam.q11);
      }
      if (sec.sec3) pushAns(exam.q12);
      if (sec.sec4) {
        pushAns(exam.q13, `<div class="ex-ans-nl-pair">${exam.q13.sub3.ansSvg}${exam.q13.sub4.ansSvg}</div>`);
        pushAns(exam.q14, exam.q14.answerGridSvg);
        pushAns(exam.q15, exam.q15.answerSvg);
      }
      if (sec.sec5) pushAns(exam.q16);
      if (sec.sec6) {
        pushAns(exam.q17); pushAns(exam.q18); pushAns(exam.q19); pushAns(exam.q20);
      }
      if (sec.sec7 && exam.q21) {
        pushAns(exam.q21);
      }

      answerHtml = `
        <article class="a4-sheet answer-sheet exam-answer-sheet${monoCls}" aria-label="家长批改参考答案与解析">
          <header class="sheet-header">
            <div class="sheet-title-row">
              <h2 class="sheet-title">${escHtml(exam.title)} — 家长参考答案与解析</h2>
              <span class="sheet-badge">卷号 #${exam.seedCode}</span>
            </div>
            <p class="answer-subtitle">难度：${exam.difficultyMeta.badge} · 含每题标准答案、易错点讲解与操作题参考图示，方便家长快速批改与辅导。</p>
          </header>
          <div class="ex-ans-grid">${rows.join('')}</div>
        </article>
      `;
    }

    return page1Html + page2Html + answerHtml;
  }

  /* ==================== 一年级上册新增扩展题型 + 四大模块专项打印卷 ==================== */

  function genClockTrio(diff, svg) {
    const isHard = diff === 'advanced' || diff === 'challenge';
    const items = [];
    const usedH = new Set();
    const pickH = () => {
      let h = randInt(1, 11);
      while (usedH.has(h)) h = randInt(1, 11);
      usedH.add(h);
      return h;
    };

    // 第 1 个：整时
    const h1 = pickH();
    items.push({
      svg: svg.renderClockSVG(h1, 0, { size: 70 }),
      ask: '现在是（　　）时',
      ans: `${h1} 时`,
      explain: `分针（长针）指着 12，时针（短针）指着 ${h1}，正好是 ${h1} 时。`,
    });

    // 第 2 个：半时 或 整时+1小时
    const h2 = pickH();
    if (diff === 'basic') {
      items.push({
        svg: svg.renderClockSVG(h2, 0, { size: 70 }),
        ask: '现在是（　　）时',
        ans: `${h2} 时`,
        explain: `分针指着 12，时针指着 ${h2}，是 ${h2} 时。`,
      });
    } else {
      items.push({
        svg: svg.renderClockSVG(h2, 30, { size: 70 }),
        ask: '现在是（　　）时半',
        ans: `${h2} 时半`,
        explain: `分针指着 6 是半时，时针刚走过 ${h2}、在 ${h2} 和 ${h2 + 1} 正中间，是 ${h2} 时半。`,
      });
    }

    // 第 3 个：过 1 小时是几时 / 快几时了
    const h3 = pickH();
    if (isHard) {
      const nextH = h3 === 12 ? 1 : h3 + 1;
      items.push({
        svg: svg.renderClockSVG(h3, 0, { size: 70 }),
        ask: '再过 1 小时是（　　）时',
        ans: `${nextH} 时`,
        explain: `现在是 ${h3} 时，再过 1 小时时针往前走 1 大格，是 ${nextH} 时。`,
      });
    } else {
      items.push({
        svg: svg.renderClockSVG(h3, 55, { size: 70 }),
        ask: '快（　　）时了',
        ans: `快 ${h3 === 12 ? 1 : h3 + 1} 时了`,
        explain: `分针快走到 12，时针马上指到 ${h3 === 12 ? 1 : h3 + 1}，所以快 ${h3 === 12 ? 1 : h3 + 1} 时了。`,
      });
    }

    return {
      items,
      answerText: items.map((x) => x.ans).join('；'),
      explainText: '看钟表口诀：短针是时针，长针是分针；分针指 12 看时针是整时，分针指 6 时针过几是几时半。',
    };
  }

  function genCompareRowsItem(diff, svg) {
    const pairs = [
      { topName: '星星', botName: '苹果', topIcon: 'star', botIcon: 'apple' },
      { topName: '小旗', botName: '小花', topIcon: 'flag', botIcon: 'flower' },
    ];
    const p = pick(pairs);
    const a = randInt(5, diff === 'basic' ? 8 : 10);
    let b = randInt(3, diff === 'basic' ? 8 : 10);
    while (Math.abs(a - b) < 2) b = randInt(3, 9);
    const moreName = a > b ? p.topName : p.botName;
    const lessName = a > b ? p.botName : p.topName;
    const diffVal = Math.abs(a - b);
    const isHard = diff === 'advanced' || diff === 'challenge';
    return {
      svg: svg.renderCompareRowsSVG({ ...p, topCount: a, botCount: b }),
      promptHtml: isHard
        ? `比一比：${moreName}比${lessName}多（　　）个；${lessName}再添上（　　）个就和${moreName}同样多。`
        : `比一比：${p.topName}有（　　）个，${p.botName}有（　　）个，${moreName}比${lessName}多（　　）个。`,
      answerText: isHard ? `${diffVal}；${diffVal}` : `${a}；${b}；${diffVal}`,
      explainText: `用一一对应对齐数，${p.topName} ${a} 个，${p.botName} ${b} 个，相差 ${Math.max(a, b)}−${Math.min(a, b)}=${diffVal} 个。`,
    };
  }

  function genScaleLogicItem(diff, svg) {
    const animals = shuffle([
      { name: '西瓜', emoji: '西瓜' },
      { name: '菠萝', emoji: '菠萝' },
      { name: '苹果', emoji: '苹果' },
      { name: '梨子', emoji: '梨子' },
    ]).slice(0, 3);
    // animals[0] > animals[1] > animals[2]
    const askLight = pick([true, false]);
    const s1 = svg.renderScaleBalanceSVG({ leftLabel: animals[0].name, rightLabel: animals[1].name, tilt: 'left', width: 138 });
    const s2 = svg.renderScaleBalanceSVG({ leftLabel: animals[2].name, rightLabel: animals[1].name, tilt: 'right', width: 138 });
    const ans = askLight ? animals[2].name : animals[0].name;
    return {
      svgs: [s1, s2],
      promptHtml: `看跷跷板比轻重：下面三种水果中，最<strong>${askLight ? '轻' : '重'}</strong>的是（　　）。`,
      answerText: ans,
      explainText: `跷跷板压下去的那边更重！从图 1 知 ${animals[0].name} > ${animals[1].name}，从图 2 知 ${animals[1].name} > ${animals[2].name}，所以 ${animals[0].name} 最重、${animals[2].name} 最轻。`,
    };
  }

  function genFlatCountItem(svg) {
    const theme = pick(['house', 'rocket', 'train']);
    const comp = svg.renderCompositeFlatSVG(theme, 110);
    const c = comp.counts;
    return {
      svg: comp.svg,
      promptHtml: `数一数右图“${comp.name}”里的平面图形：三角形有（　）个，正方形有（　）个，长方形有（　）个，圆有（　）个。`,
      answerText: `三角形 ${c.triangle}、正方形 ${c.square}、长方形 ${c.rect}、圆 ${c.circle}`,
      explainText: '按从上到下、从外到里的顺序数平面图形，数完一个轻轻打个小勾防漏数。',
    };
  }

  function genSpecialWordProblem(diff) {
    const isHard = diff === 'advanced' || diff === 'challenge';
    const mode = pick(isHard ? ['between', 'pages', 'move-equal'] : ['between', 'move-equal']);
    if (mode === 'between') {
      const a = randInt(3, 6);
      const b = randInt(a + 4, Math.min(16, a + 8));
      const ans = b - a - 1;
      return {
        promptHtml: `小朋友排队买票，乐乐排第 ${a}，朵朵排第 ${b}，乐乐和朵朵<strong>之间</strong>有几名小朋友？`,
        eqKind: 'chain',
        unit: '名',
        replyTemplate: '口答：他们之间有（　　）名小朋友。',
        answerText: `${b} − ${a} − 1 = ${ans}（名）`,
        explainText: `求“之间”不算两头（不算第 ${a} 和第 ${b}），可以数 ${a + 1}~${b - 1}，或列式 ${b}−${a}−1=${ans}。`,
      };
    }
    if (mode === 'pages') {
      const a = randInt(4, 8);
      const b = randInt(a + 4, Math.min(18, a + 8));
      const ans = b - a + 1;
      return {
        promptHtml: `天天今天看故事书，从第 ${a} 页看到了第 ${b} 页，他今天一共看了多少页？`,
        eqKind: 'chain',
        unit: '页',
        replyTemplate: '口答：他今天一共看了（　　）页。',
        answerText: `${b} − ${a} + 1 = ${ans}（页）`,
        explainText: `“从第 ${a} 页看到第 ${b} 页”两头都看了，所以要加 1：${b}−${a}+1=${ans} 页！`,
      };
    }
    // move-equal：移多补少
    const give = randInt(2, 4);
    const small = randInt(4, 7);
    const big = small + give * 2;
    return {
      promptHtml: `小红有 ${big} 颗糖，小华有 ${small} 颗糖。小红给小华几颗糖，两人的糖就<strong>同样多</strong>？`,
      eqKind: 'single',
      unit: '颗',
      replyTemplate: '口答：小红给小华（　　）颗糖。',
      answerText: `${give} 颗（相差 ${big}−${small}=${give * 2} 颗，分一半给对方）`,
      explainText: `移多补少口诀：先算多几颗（${big}−${small}=${give * 2} 颗），再把多出的一半分给对方，所以给 ${give} 颗（两人都是 ${small + give} 颗）！`,
    };
  }

  /**
   * 按 4 大知识模块一键生成「单页专项提优卷」数据
   * @param {'num'|'space'|'logic'|'apply'} moduleId
   * @param {object} config
   */
  function generateModuleSheet(moduleId, config = {}) {
    const svg = global.ExamSvg;
    const modKey = MODULES_META[moduleId] ? moduleId : 'space';
    const modMeta = MODULES_META[modKey];
    const diff = DIFFICULTY_META[config.difficulty] ? config.difficulty : 'standard';
    const diffMeta = DIFFICULTY_META[diff];
    const seedCode = `M${randInt(100, 999)}`;
    const now = new Date();
    const dateLabel = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`;
    const title = (config.customTitle || '').trim() || `一年级数学 · ${modMeta.name}专项提优卷（${diffMeta.label}）`;

    let tasks = [];
    if (modKey === 'num') {
      const q6 = genQ6(diff, svg);
      const clock = genClockTrio(diff, svg);
      const q7 = genQ7(diff, svg);
      const reasonRaw = genCalcReason(diff, svg);
      const reasonTask = {
        layout: reasonRaw.layout === 'visual-choice' ? 'visual-choice' : 'text-choice',
        promptHtml: reasonRaw.promptHtml,
        extraVisualHtml: reasonRaw.printVisualHtml || '',
        options: reasonRaw.printOptions || reasonRaw.options,
        answerText: reasonRaw.answerText,
        explainText: reasonRaw.explainText,
      };
      const q9 = genQ9(diff);
      const q11 = genQ11(diff);
      tasks = [
        { kind: 'count4', title: '看图写数。', data: q6 },
        { kind: 'clock3', title: '认一认钟表，填一填时间。', data: clock },
        { kind: 'numline', title: '看数轴填一填。', data: q7 },
        { kind: 'p0-choice', title: '算理辨析与拨珠推理（在 □ 里画 “√”）。', data: reasonTask },
        { kind: 'compare8', title: '在 ○ 里填上 “>” “<” 或 “=”。', data: q9 },
        { kind: 'blanks', title: q11.promptTitle, data: q11 },
      ];
    } else if (modKey === 'space') {
      const q1 = genQ1(diff, svg);
      const q2 = genQ2(diff, svg);
      const q10 = genQ10(diff, svg);
      const q14 = genQ14(diff, svg);
      const flat = genFlatCountItem(svg);
      const q18 = genQ18(diff, svg);
      tasks = [
        { kind: 'choice', title: '选一选（在正确答案下面的 □ 中画 “√”）。', data: q1 },
        { kind: 'choice', title: '立体拼搭与空间计数（在 □ 中画 “√”）。', data: q2 },
        { kind: 'solids-row', title: '认识立体图形与位置。', data: q10 },
        { kind: 'grid3x3', title: '按要求在右边的九宫格里画一画。', data: q14 },
        { kind: 'flat-count', title: '认识平面图形，数一数填一填。', data: flat },
        { kind: 'cube-word', title: '立体积木减法应用题。', data: q18 },
      ];
    } else if (modKey === 'logic') {
      const q4 = genQ4(diff, svg);
      const q5 = genQ5(diff, svg);
      const symEq = genSymbolReplace(diff, svg, diff === 'basic' ? 'single-step' : pick(['double-sub', 'triple-chain']));
      const quantScale = genSymbolReplace(diff === 'basic' ? 'standard' : diff, svg, 'quant-scale');
      const q8 = genQ8(diff, svg);
      const q15 = genQ15(diff, svg);
      tasks = [
        { kind: 'seq-choice', title: '图形周期规律（在正确答案下面画 “√”）。', data: q4 },
        { kind: 'choice', title: '反推推理（在正确答案下面画 “√”）。', data: q5 },
        { kind: 'p0-bonus', title: '图形代换推理。', data: { ...symEq, visualHtml: symEq.printVisualHtml || symEq.visualHtml } },
        { kind: 'p0-bonus', title: '天平等量代换。', data: { ...quantScale, visualHtml: quantScale.printVisualHtml || quantScale.visualHtml } },
        { kind: 'pattern3', title: '找规律填数、画图与分合砖块。', data: q8 },
        { kind: 'dotpat', title: '点阵规律画一画、填一填。', data: q15 },
      ];
    } else {
      // apply: 图式与应用
      const q16 = genQ16(diff === 'basic' ? 'standard' : 'advanced', svg);
      const stratRaw = genStrategyPick(diff, svg);
      const stratTask = {
        layout: stratRaw.layout === 'visual-choice' ? 'visual-choice' : 'text-choice',
        promptHtml: stratRaw.promptHtml,
        extraVisualHtml: stratRaw.printVisualHtml || '',
        options: stratRaw.printOptions || stratRaw.options,
        answerText: stratRaw.answerText,
        explainText: stratRaw.explainText,
      };
      const q18 = genQ18(diff, svg);
      const q19 = genQ19(diff);
      const q20 = genQ20(diff);
      const sp = genSpecialWordProblem(diff);
      tasks = [
        { kind: 'pict', title: '看图列式（含连加、连减、一图三式与大括号）。', data: q16 },
        { kind: 'p0-choice', title: '生活策略选优（在 □ 里画 “√”）。', data: stratTask },
        { kind: 'cube-word', title: '数积木与减法应用题。', data: q18 },
        { kind: 'word2', title: '两问连续应用题。', data: q19 },
        { kind: 'word', title: '两步加减混合应用题。', data: q20 },
        { kind: 'word', title: '一年级高频思维应用题。', data: sp },
      ];
    }

    return {
      isModuleSheet: true,
      seedCode,
      moduleId: modKey,
      moduleMeta: modMeta,
      difficulty: diff,
      difficultyMeta: diffMeta,
      title,
      dateLabel,
      tasks,
    };
  }

  function renderModuleSheetHTML(sheet, options = {}) {
    const {
      childName = '',
      className = '',
      showAnswerKey = true,
      monoInk = false,
      showParentNote = true,
    } = options;
    const monoCls = monoInk ? ' sheet--mono exam-mono' : '';
    const nameDisp = childName ? escHtml(childName) : '________';
    const classDisp = className ? escHtml(className) : '______';

    const bodyHtml = sheet.tasks
      .map((t, idx) => {
        const num = idx + 1;
        const d = t.data;
        if (t.kind === 'count4') {
          return `<div class="ex-q">
            <div class="ex-q-prompt"><strong>${num}、</strong>${t.title}</div>
            <div class="ex-count-grid">${d.items.map((it) => `<div class="ex-count-card"><div class="ex-count-art">${it.svg}</div><div class="ex-tianzi-box"></div></div>`).join('')}</div>
          </div>`;
        }
        if (t.kind === 'clock3') {
          return `<div class="ex-q">
            <div class="ex-q-prompt"><strong>${num}、</strong>${t.title}</div>
            <div class="ex-clock-grid">${d.items.map((it) => `<div class="ex-clock-card">${it.svg}<span>${it.ask}</span></div>`).join('')}</div>
          </div>`;
        }
        if (t.kind === 'numline') {
          return `<div class="ex-q">
            <div class="ex-q-prompt ex-q-prompt--flex"><strong>${num}、</strong>${d.nlSvg}</div>
            <div class="ex-sub-list">${d.subPrompts.map((txt, i) => `<div class="ex-sub-row">(${i + 1}) ${txt}</div>`).join('')}</div>
          </div>`;
        }
        if (t.kind === 'cmprow') {
          return `<div class="ex-q">
            <div class="ex-q-prompt"><strong>${num}、</strong>${d.promptHtml}</div>
            <div class="ex-cmprow-art">${d.svg}</div>
          </div>`;
        }
        if (t.kind === 'compare8') {
          return `<div class="ex-q">
            <div class="ex-q-prompt"><strong>${num}、</strong>${t.title}</div>
            <div class="ex-cmp-grid">${d.items.map((c) => `<div class="ex-cmp-item"><span>${c.leftText}</span><span class="ex-cir-sm"></span><span>${c.rightText}</span></div>`).join('')}</div>
          </div>`;
        }
        if (t.kind === 'blanks') {
          return `<div class="ex-q">
            <div class="ex-q-prompt"><strong>${num}、</strong>${d.promptTitle}</div>
            <div class="ex-blank-eq-row cols-${d.items.length}">${d.items.map((it) => `<span class="ex-blank-eq">${it.html}</span>`).join('')}</div>
          </div>`;
        }
        if (t.kind === 'choice') {
          return `<div class="ex-q">
            <div class="ex-q-prompt"><strong>${num}、</strong>${d.promptHtml}</div>
            ${renderChoiceRow(d)}
          </div>`;
        }
        if (t.kind === 'p0-choice') {
          return `<div class="ex-q">
            <div class="ex-q-prompt"><strong>${num}、</strong>${d.promptHtml}</div>
            ${d.extraVisualHtml ? `<div class="ex-p0-extra-art">${d.extraVisualHtml}</div>` : ''}
            ${renderChoiceRow(d)}
          </div>`;
        }
        if (t.kind === 'p0-bonus') {
          return `<div class="ex-q ex-bonus-row">
            <div class="ex-bonus-main"><div class="ex-q-prompt"><strong>${num}、</strong>${d.promptHtml}</div></div>
            <div class="ex-bonus-art">${d.visualHtml}</div>
          </div>`;
        }
        if (t.kind === 'seq-choice') {
          return `<div class="ex-q">${renderChoiceRow({ ...d, qNum: num })}</div>`;
        }
        if (t.kind === 'solids-row') {
          return `<div class="ex-q">
            <div class="ex-solid-line"><strong>${num}、</strong><div class="ex-solid-row">${d.rowHtml}</div></div>
            <div class="ex-sub-list">
              <div class="ex-sub-row">(1) ${d.sub1Html}</div>
              <div class="ex-sub-row">(2) ${d.sub2Html}</div>
              <div class="ex-sub-row">(3) ${d.sub3Html}</div>
            </div>
          </div>`;
        }
        if (t.kind === 'grid3x3') {
          return `<div class="ex-q ex-q14-row">
            <div class="ex-q14-left">
              <div class="ex-q-prompt"><strong>${num}、</strong>${t.title}</div>
              <div class="ex-sub-list">${d.rules.map((r, i) => `<div class="ex-sub-row">(${i + 1}) ${r}</div>`).join('')}</div>
            </div>
            <div class="ex-q14-right">${d.blankGridSvg}</div>
          </div>`;
        }
        if (t.kind === 'flat-count') {
          return `<div class="ex-q ex-word-item--pile">
            <div class="ex-word-main"><div class="ex-q-prompt"><strong>${num}、</strong>${d.promptHtml}</div></div>
            <div class="ex-word-side">${d.svg}</div>
          </div>`;
        }
        if (t.kind === 'scale') {
          return `<div class="ex-q">
            <div class="ex-q-prompt"><strong>${num}、</strong>${d.promptHtml}</div>
            <div class="ex-scale-pair">${d.svgs.join('')}</div>
          </div>`;
        }
        if (t.kind === 'pattern3') {
          return `<div class="ex-q">
            <div class="ex-q-prompt"><strong>${num}、</strong>${t.title}</div>
            <div class="ex-sub-list">
              <div class="ex-sub-row">(1) ${d.sub1Html}</div>
              <div class="ex-sub-row">(2) ${d.sub2Html}</div>
              <div class="ex-sub-row ex-sub-row--bricks">(3) ${d.bricksSvg}</div>
            </div>
          </div>`;
        }
        if (t.kind === 'dotpat') {
          return `<div class="ex-q">
            <div class="ex-q-prompt"><strong>${num}、</strong>${d.promptHtml}</div>
            <div class="ex-dotpat-wrap">${d.patternSvg}</div>
          </div>`;
        }
        if (t.kind === 'pict') {
          const cards = [
            `<div class="ex-pict-card"><div class="ex-pict-art">${d.p1.svg}</div><div class="ex-pict-eqs">${renderEqBoxes(d.p1.eqKind)}</div></div>`,
            `<div class="ex-pict-card"><div class="ex-pict-art">${d.p2.svg}</div><div class="ex-pict-eqs">${renderEqBoxes(d.p2.eqKind)}</div></div>`,
            `<div class="ex-pict-card ex-pict-card--three"><div class="ex-pict-three-wrap"><div class="ex-pict-art">${d.p3.svg}<div class="ex-pict-note">一图三式（1加2减）</div></div><div class="ex-pict-eqs ex-pict-eqs--stack">${renderEqBoxes('single')}${renderEqBoxes('single')}${renderEqBoxes('single')}</div></div></div>`,
          ];
          if (d.p4) {
            cards.push(`<div class="ex-pict-card"><div class="ex-pict-art">${d.p4.svg}</div><div class="ex-pict-eqs">${renderEqBoxes('single')}</div></div>`);
          }
          return `<div class="ex-q">
            <div class="ex-q-prompt"><strong>${num}、</strong>${t.title}</div>
            <div class="ex-pict-grid ${d.p4 ? 'is-four' : 'is-three'}"><div class="ex-pict-cells">${cards.join('')}</div></div>
          </div>`;
        }
        if (t.kind === 'cube-word') {
          return `<div class="ex-word-item ex-word-item--pile">
            <div class="ex-word-main">
              <div class="ex-q-prompt"><strong>${num}、</strong>${d.promptHtml}</div>
              <div class="ex-word-ans">${renderEqBoxes('single', d.unit)}<span class="ex-reply">${d.replyTemplate}</span></div>
            </div>
            <div class="ex-word-side">${d.pileSvg}</div>
          </div>`;
        }
        if (t.kind === 'word2') {
          return `<div class="ex-word-item">
            <div class="ex-q-prompt"><strong>${num}、</strong>${d.promptHtml}</div>
            <div class="ex-word-sub"><span>(1) ${d.sub1Prompt}</span>${renderEqBoxes('single', d.unit)}</div>
            <div class="ex-word-sub"><span>(2) ${d.sub2Prompt}</span>${renderEqBoxes('single', d.unit)}</div>
          </div>`;
        }
        return `<div class="ex-word-item">
          <div class="ex-q-prompt"><strong>${num}、</strong>${d.promptHtml}</div>
          <div class="ex-word-ans">${renderEqBoxes(d.eqKind || 'single', d.unit || '')}<span class="ex-reply">${d.replyTemplate || ''}</span></div>
        </div>`;
      })
      .join('');

    const parentBoxHtml = showParentNote ? `
      <div class="ex-parent-note-box">
        <span><strong>${sheet.moduleMeta.icon} ${sheet.moduleMeta.name}专项复盘：</strong></span>
        <span>□ 独立全对</span>
        <span>□ 需加强读题</span>
        <span>□ 需再练同款</span>
        <span class="ex-sign-blank">家长签字：____________</span>
      </div>
    ` : '';

    const page1 = `
      <article class="a4-sheet exam-sheet exam-module-sheet${monoCls}" aria-label="${escHtml(sheet.title)}">
        <header class="exam-header">
          <div class="exam-title-row">
            <h2 class="exam-title">${escHtml(sheet.title)}</h2>
            <span class="exam-diff-badge">${sheet.moduleMeta.icon} ${sheet.difficultyMeta.label}</span>
          </div>
          <div class="exam-meta-row">
            <span>班级：<strong class="meta-fill">${classDisp}</strong></span>
            <span>姓名：<strong class="meta-fill">${nameDisp}</strong></span>
            <span>日期：<strong class="meta-fill">${sheet.dateLabel}</strong></span>
            <span>专项得分：<strong class="meta-fill">_______</strong></span>
          </div>
        </header>
        <div class="exam-body exam-module-body">${bodyHtml}</div>
        ${parentBoxHtml}
        <footer class="sheet-footer exam-footer">
          <span>${sheet.moduleMeta.fullName} · 专攻薄弱点，做完记得再查一遍！</span>
          <span>数学小飞船 · 专项卷 #${sheet.seedCode}</span>
        </footer>
      </article>
    `;

    let answerHtml = '';
    if (showAnswerKey) {
      const cards = sheet.tasks
        .map((t, idx) => {
          const d = t.data;
          let vis = '';
          if (t.kind === 'grid3x3') vis = d.answerGridSvg;
          else if (t.kind === 'pattern3') vis = d.bricksAnsSvg;
          else if (t.kind === 'dotpat') vis = d.answerSvg;
          return `<div class="ex-ans-card">
            <div class="ex-ans-head"><strong>第 ${idx + 1} 题：</strong><span>${escHtml(d.answerText)}</span></div>
            <div class="ex-ans-exp">${escHtml(d.explainText)}</div>
            ${vis ? `<div class="ex-ans-vis">${vis}</div>` : ''}
          </div>`;
        })
        .join('');
      answerHtml = `
        <article class="a4-sheet answer-sheet exam-answer-sheet${monoCls}" aria-label="家长参考答案与解析">
          <header class="sheet-header">
            <div class="sheet-title-row">
              <h2 class="sheet-title">${escHtml(sheet.title)} — 家长答案解析</h2>
              <span class="sheet-badge">卷号 #${sheet.seedCode}</span>
            </div>
            <p class="answer-subtitle">所属模块：${sheet.moduleMeta.icon} ${sheet.moduleMeta.name} · 难度：${sheet.difficultyMeta.badge}</p>
          </header>
          <div class="ex-ans-grid">${cards}</div>
        </article>
      `;
    }

    return page1 + answerHtml;
  }

  global.ExamEngine = {
    MODULES_META,
    DIFFICULTY_META,
    CUBE_PILES,
    P0: {
      genSymbolReplace,
      genCalcReason,
      genStrategyPick,
    },
    generateExamPaper,
    renderExamSheetsHTML,
    generateModuleSheet,
    renderModuleSheetHTML,
  };
})(window);
