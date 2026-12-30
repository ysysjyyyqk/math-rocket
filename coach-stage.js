/* ==========================================================================
   coach-stage.js — 小学低年级「参数化分步动画白板」引擎（7 套通用动态教具 + AI 分镜剧场）
   核心理念：
   1. 拒绝一长串文字轰炸：每步「动态画布 + ≤16字超大短句 + 极短语音」，3 秒看懂！
   2. 参数驱动零手工画图：7 套参数化 SVG 动态教具自动适配全部 18 种题型与任意数字。
   3. 题型差异化：视觉空间类纯动效直给、关系应用类带微互动轻点、陷阱题用反例红叉→绿勾！
   4. AI 分镜导演模式：Gemini 返回 3 步结构化分镜 JSON，复用同一套动效剧场演出来！
   ========================================================================== */

(function (global) {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ==================== 教具 1：排队 / 最大能填几（反例退 1）动效 ==================== */

  function renderQueueAnimSVG(spec, stepIdx) {
    const { mode, a, b, kid } = spec;
    const kName = esc(kid || '乐乐');

    if (mode === 'front-back') {
      const total = a + b + 1;
      const gap = Math.min(26, Math.floor(290 / Math.max(total, 1)));
      const startX = Math.round((320 - (total - 1) * gap) / 2);
      const nodes = [];
      for (let i = 0; i < total; i++) {
        const cx = startX + i * gap;
        const isHero = i === a;
        const isFront = i < a;
        const fill = isHero ? '#f59e0b' : (isFront ? '#3b82f6' : '#10b981');
        const delay = isHero ? '0.15s' : `${((isFront ? i : i - a - 1) * 0.08).toFixed(2)}s`;
        let cls = 'cs-node';
        if (stepIdx === 0) cls = isHero ? 'cs-node cs-dim-soft' : 'cs-node cs-pop';
        else if (stepIdx === 1) cls = isHero ? 'cs-node cs-hero-jump' : 'cs-node cs-dim-half';
        else cls = 'cs-node cs-pop';
        nodes.push(`
          <g class="${cls}" style="--d:${delay}">
            ${isHero && stepIdx >= 1 ? `<circle cx="${cx}" cy="64" r="16" fill="#fef3c7" class="cs-pulse-ring"/>` : ''}
            <circle cx="${cx}" cy="64" r="${isHero ? 11 : 9}" fill="${fill}" stroke="#fff" stroke-width="1.8"/>
            <text x="${cx}" y="68" text-anchor="middle" fill="#fff" font-size="${isHero ? 11 : 9.5}" font-weight="800">${isHero ? '★' : (i + 1)}</text>
            ${isHero ? `<text x="${cx}" y="42" text-anchor="middle" fill="#b45309" font-size="11" font-weight="800">${kName}(+1)</text>` : ''}
          </g>
        `);
      }
      const frontEnd = startX + (a - 1) * gap;
      const backStart = startX + (a + 1) * gap;
      const backEnd = startX + (total - 1) * gap;
      const brackets = `
        <path d="M${startX - 8},84 Q${(startX + frontEnd) / 2},97 ${frontEnd + 8},84" fill="none" stroke="#2563eb" stroke-width="2.2" class="cs-draw"/>
        <text x="${(startX + frontEnd) / 2}" y="109" text-anchor="middle" fill="#1d4ed8" font-size="11.5" font-weight="800">前面 ${a} 人</text>
        <path d="M${backStart - 8},84 Q${(backStart + backEnd) / 2},97 ${backEnd + 8},84" fill="none" stroke="#059669" stroke-width="2.2" class="cs-draw" style="--d:0.25s"/>
        <text x="${(backStart + backEnd) / 2}" y="109" text-anchor="middle" fill="#047857" font-size="11.5" font-weight="800">后面 ${b} 人</text>
      `;
      const eqBadge = stepIdx >= 2
        ? `<g class="cs-pop" style="--d:0.2s"><rect x="64" y="4" width="192" height="26" rx="13" fill="#fff7ed" stroke="#fb923c" stroke-width="1.8"/><text x="160" y="21.5" text-anchor="middle" fill="#c2410c" font-size="13.5" font-weight="900">${a} + ${b} + 1 = ${a + b + 1} 人</text></g>`
        : '';
      return `<svg class="cs-svg" viewBox="0 0 320 122" aria-hidden="true">${eqBadge}${nodes.join('')}${brackets}</svg>`;
    }

    if (mode === 'overlap') {
      const total = a + b - 1;
      const heroIdx = a - 1;
      const gap = Math.min(26, Math.floor(290 / Math.max(total, 1)));
      const startX = Math.round((320 - (total - 1) * gap) / 2);
      const heroX = startX + heroIdx * gap;
      const endX = startX + (total - 1) * gap;
      const nodes = [];
      for (let i = 0; i < total; i++) {
        const cx = startX + i * gap;
        const isHero = i === heroIdx;
        const fill = isHero ? (stepIdx >= 1 ? '#dc2626' : '#f59e0b') : '#64748b';
        nodes.push(`
          <g class="cs-node ${isHero && stepIdx >= 1 ? 'cs-hero-jump' : 'cs-pop'}" style="--d:${(i * 0.05).toFixed(2)}s">
            <circle cx="${cx}" cy="66" r="${isHero ? 11 : 8.5}" fill="${fill}" stroke="#fff" stroke-width="1.8"/>
            <text x="${cx}" y="70" text-anchor="middle" fill="#fff" font-size="${isHero ? 11 : 9}" font-weight="800">${isHero ? '★' : (i + 1)}</text>
          </g>
        `);
      }
      const arcFront = `<path d="M${startX - 8},48 Q${(startX + heroX) / 2},24 ${heroX + 8},48" fill="none" stroke="#2563eb" stroke-width="2.4" class="cs-draw"/>
        <text x="${(startX + heroX) / 2}" y="22" text-anchor="middle" fill="#1d4ed8" font-size="11" font-weight="800">从前数 ${a} 人</text>`;
      const arcBack = stepIdx >= 1
        ? `<path d="M${heroX - 8},84 Q${(heroX + endX) / 2},106 ${endX + 8},84" fill="none" stroke="#ea580c" stroke-width="2.4" class="cs-draw"/>
           <text x="${(heroX + endX) / 2}" y="114" text-anchor="middle" fill="#c2410c" font-size="11" font-weight="800">从后数 ${b} 人</text>`
        : '';
      const dupBadge = stepIdx === 1
        ? `<g class="cs-shake"><rect x="${Math.max(8, heroX - 42)}" y="34" width="84" height="20" rx="10" fill="#fef2f2" stroke="#ef4444" stroke-width="1.5"/><text x="${heroX}" y="48" text-anchor="middle" fill="#b91c1c" font-size="10.5" font-weight="900">${kName}重算了!</text></g>`
        : '';
      const ghostFly = stepIdx >= 2
        ? `<g class="cs-ghost-fly"><circle cx="${heroX}" cy="66" r="10" fill="#fecaca" stroke="#ef4444" stroke-width="1.8" stroke-dasharray="3 2"/><text x="${heroX}" y="70" text-anchor="middle" fill="#b91c1c" font-size="10" font-weight="900">−1</text></g>
           <g class="cs-pop" style="--d:0.25s"><rect x="64" y="96" width="192" height="24" rx="12" fill="#ecfdf5" stroke="#10b981" stroke-width="1.8"/><text x="160" y="112" text-anchor="middle" fill="#047857" font-size="13" font-weight="900">${a} + ${b} − 1 = ${total} 人</text></g>`
        : '';
      return `<svg class="cs-svg" viewBox="0 0 320 124" aria-hidden="true">${arcFront}${arcBack}${nodes.join('')}${dupBadge}${ghostFly}</svg>`;
    }

    // between：第 a 和第 b 之间
    const count = b - a + 1;
    const gap = Math.min(34, Math.floor(276 / Math.max(count, 1)));
    const startX = Math.round((320 - (count - 1) * gap) / 2);
    const nodes = [];
    for (let i = 0; i < count; i++) {
      const num = a + i;
      const cx = startX + i * gap;
      const isEdge = num === a || num === b;
      const midIdx = i;
      const fill = isEdge ? '#cbd5e1' : '#10b981';
      const cls = isEdge
        ? (stepIdx >= 0 ? 'cs-node cs-dim-half' : 'cs-node')
        : (stepIdx >= 1 ? 'cs-node cs-hero-jump' : 'cs-node cs-pop');
      nodes.push(`
        <g class="${cls}" style="--d:${isEdge ? '0s' : `${((midIdx - 1) * 0.16).toFixed(2)}s`}">
          <circle cx="${cx}" cy="64" r="${isEdge ? 10 : 12}" fill="${fill}" stroke="#fff" stroke-width="2"/>
          <text x="${cx}" y="68" text-anchor="middle" fill="${isEdge ? '#475569' : '#fff'}" font-size="10.5" font-weight="800">${num}</text>
          ${isEdge ? `<path d="M${cx - 8},56 L${cx + 8},72 M${cx + 8},56 L${cx - 8},72" stroke="#ef4444" stroke-width="2.2" stroke-linecap="round"/><text x="${cx}" y="90" text-anchor="middle" fill="#dc2626" font-size="10" font-weight="800">不算</text>` : ''}
          ${!isEdge && stepIdx >= 1 ? `<text x="${cx}" y="42" text-anchor="middle" fill="#047857" font-size="11" font-weight="900">${'①②③④⑤⑥⑦⑧'[midIdx - 1] || String(midIdx)}</text>` : ''}
        </g>
      `);
    }
    const eqBadge = stepIdx >= 2
      ? `<g class="cs-pop" style="--d:0.15s"><rect x="64" y="4" width="192" height="26" rx="13" fill="#ecfdf5" stroke="#10b981" stroke-width="1.8"/><text x="160" y="21.5" text-anchor="middle" fill="#047857" font-size="13.5" font-weight="900">${b} − ${a} − 1 = ${b - a - 1} 名</text></g>`
      : '';
    return `<svg class="cs-svg" viewBox="0 0 320 108" aria-hidden="true">${eqBadge}${nodes.join('')}</svg>`;
  }

  function renderMaxFillAnimSVG(spec, stepIdx) {
    const { a, lim, ans } = spec;
    const eqNum = lim - a;

    if (stepIdx === 0) {
      // 第 1 步反例演示：填入 eqNum 导致两边一样大，红叉摇晃！
      return `<svg class="cs-svg" viewBox="0 0 320 116" aria-hidden="true">
        <g class="cs-shake">
          <rect x="42" y="24" width="46" height="44" rx="12" fill="#fee2e2" stroke="#ef4444" stroke-width="2.5"/>
          <text x="65" y="53" text-anchor="middle" fill="#b91c1c" font-size="22" font-weight="900">${eqNum}</text>
          <text x="112" y="53" text-anchor="middle" fill="#1e293b" font-size="22" font-weight="900">+ ${a}</text>
          <text x="168" y="53" text-anchor="middle" fill="#ef4444" font-size="22" font-weight="900">=</text>
          <text x="204" y="53" text-anchor="middle" fill="#1e293b" font-size="22" font-weight="900">${lim}</text>
          <g class="cs-pop" style="--d:0.25s">
            <rect x="234" y="28" width="66" height="36" rx="18" fill="#ef4444"/>
            <text x="267" y="51" text-anchor="middle" fill="#fff" font-size="14" font-weight="900">✗ 不行</text>
          </g>
        </g>
        <text x="160" y="96" text-anchor="middle" fill="#b91c1c" font-size="13" font-weight="800">填 ${eqNum} 就和 ${lim} 一样大了，题目要「小于」!</text>
      </svg>`;
    }

    if (stepIdx === 1) {
      // 第 2 步：数轴往回跳 1 格（−1）
      const nums = [Math.max(0, ans - 1), ans, eqNum, eqNum + 1];
      const xs = [64, 128, 192, 256];
      return `<svg class="cs-svg" viewBox="0 0 320 116" aria-hidden="true">
        <line x1="36" y1="74" x2="284" y2="74" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/>
        ${nums.map((v, i) => `
          <g class="${v === ans ? 'cs-hero-jump' : ''}">
            <circle cx="${xs[i]}" cy="74" r="${v === ans ? 16 : 13}" fill="${v === ans ? '#10b981' : (v === eqNum ? '#fecaca' : '#f1f5f9')}" stroke="${v === ans ? '#047857' : (v === eqNum ? '#ef4444' : '#94a3b8')}" stroke-width="2"/>
            <text x="${xs[i]}" y="79" text-anchor="middle" fill="${v === ans ? '#fff' : '#1e293b'}" font-size="14" font-weight="900">${v}</text>
          </g>
        `).join('')}
        <path d="M192,56 Q160,18 132,52" fill="none" stroke="#ea580c" stroke-width="3" stroke-linecap="round" class="cs-draw"/>
        <polygon points="128,55 139,53 132,44" fill="#ea580c" class="cs-pop" style="--d:0.35s"/>
        <rect x="138" y="10" width="44" height="22" rx="11" fill="#fff7ed" stroke="#f97316" stroke-width="1.8" class="cs-pop" style="--d:0.2s"/>
        <text x="160" y="25" text-anchor="middle" fill="#c2410c" font-size="12.5" font-weight="900">− 1</text>
      </svg>`;
    }

    // 第 3 步：绿勾验证通过！
    return `<svg class="cs-svg" viewBox="0 0 320 116" aria-hidden="true">
      <g class="cs-pop">
        <rect x="34" y="24" width="48" height="44" rx="12" fill="#d1fae5" stroke="#10b981" stroke-width="2.6"/>
        <text x="58" y="53" text-anchor="middle" fill="#047857" font-size="23" font-weight="900">${ans}</text>
        <text x="108" y="53" text-anchor="middle" fill="#1e293b" font-size="22" font-weight="900">+ ${a}</text>
        <text x="158" y="53" text-anchor="middle" fill="#059669" font-size="22" font-weight="900">&lt;</text>
        <text x="196" y="53" text-anchor="middle" fill="#1e293b" font-size="22" font-weight="900">${lim}</text>
        <rect x="226" y="28" width="72" height="36" rx="18" fill="#10b981"/>
        <text x="262" y="51" text-anchor="middle" fill="#fff" font-size="14" font-weight="900">✓ 刚好!</text>
      </g>
      <text x="160" y="96" text-anchor="middle" fill="#047857" font-size="13.5" font-weight="800">${ans} + ${a} = ${ans + a}，比 ${lim} 刚好少 1！</text>
    </svg>`;
  }

  /* ==================== 教具 2：对应消去 / 移多补少飞移 / 逆向合并条 ==================== */

  function renderCompareAnimSVG(spec, stepIdx) {
    const { topName, botName, a, b, diffVal } = spec;
    const minC = Math.min(a, b);
    const maxC = Math.max(a, b);
    const gap = Math.min(24, Math.floor(230 / Math.max(maxC, 1)));
    const sx = 68;
    const topItems = [];
    const botItems = [];
    const lines = [];

    for (let i = 0; i < a; i++) {
      const cx = sx + i * gap;
      const isExtra = i >= minC;
      const cls = isExtra && stepIdx >= 2 ? 'cs-hero-jump' : 'cs-pop';
      topItems.push(`<circle cx="${cx}" cy="34" r="8.5" fill="${isExtra && stepIdx >= 2 ? '#f97316' : '#3b82f6'}" stroke="#fff" stroke-width="1.5" class="${cls}" style="--d:${(i * 0.05).toFixed(2)}s"/>`);
    }
    for (let i = 0; i < b; i++) {
      const cx = sx + i * gap;
      const isExtra = i >= minC;
      const cls = isExtra && stepIdx >= 2 ? 'cs-hero-jump' : 'cs-pop';
      botItems.push(`<circle cx="${cx}" cy="84" r="8.5" fill="${isExtra && stepIdx >= 2 ? '#f97316' : '#10b981'}" stroke="#fff" stroke-width="1.5" class="${cls}" style="--d:${(i * 0.05).toFixed(2)}s"/>`);
    }
    if (stepIdx >= 1) {
      for (let i = 0; i < minC; i++) {
        const cx = sx + i * gap;
        lines.push(`<line x1="${cx}" y1="44" x2="${cx}" y2="74" stroke="#94a3b8" stroke-width="1.8" stroke-dasharray="3 3" class="cs-draw" style="--d:${(i * 0.07).toFixed(2)}s"/>`);
      }
    }
    let extraBox = '';
    if (stepIdx >= 2) {
      const exX = sx + minC * gap - 13;
      const exW = (maxC - minC - 1) * gap + 26;
      const exY = a > b ? 20 : 70;
      extraBox = `<rect x="${exX}" y="${exY}" width="${exW}" height="28" rx="14" fill="none" stroke="#ea580c" stroke-width="2.2" stroke-dasharray="5 3" class="cs-pop"/>
        <text x="${exX + exW / 2}" y="${a > b ? 14 : 112}" text-anchor="middle" fill="#c2410c" font-size="11.5" font-weight="900">多出 ${diffVal} 个</text>`;
    }
    return `<svg class="cs-svg" viewBox="0 0 320 118" aria-hidden="true">
      <text x="14" y="38" fill="#1e3a8a" font-size="12" font-weight="800">${esc(topName)}(${a})</text>
      <text x="14" y="88" fill="#065f46" font-size="12" font-weight="800">${esc(botName)}(${b})</text>
      ${lines.join('')}${topItems.join('')}${botItems.join('')}${extraBox}
    </svg>`;
  }

  function renderMoveToEqualSVG(spec, stepIdx) {
    const { n1, n2, big, small, give } = spec;
    const extra = big - small; // = give * 2
    const gap = Math.min(20, Math.floor(228 / Math.max(big, 1)));
    const sx = 64;
    const target = small + give;
    const items = [];

    // 底部 small 颗（始终不动）
    for (let i = 0; i < small; i++) {
      items.push(`<circle cx="${sx + i * gap}" cy="86" r="7.5" fill="#10b981" stroke="#fff" stroke-width="1.4"/>`);
    }
    // 顶部左侧 small 颗（对齐区）
    for (let i = 0; i < small; i++) {
      items.push(`<circle cx="${sx + i * gap}" cy="34" r="7.5" fill="#3b82f6" stroke="#fff" stroke-width="1.4"/>`);
    }
    // 虚线分割对齐区与多出区
    const divX = sx + small * gap - gap / 2;
    items.push(`<line x1="${divX}" y1="16" x2="${divX}" y2="102" stroke="#94a3b8" stroke-width="1.8" stroke-dasharray="4 3"/>`);

    // 顶部多出区的左半（留下来 give 颗）
    for (let i = 0; i < give; i++) {
      const cx = sx + (small + i) * gap;
      items.push(`<circle cx="${cx}" cy="34" r="7.5" fill="#f59e0b" stroke="#fff" stroke-width="1.4" class="${stepIdx >= 1 ? 'cs-pop' : ''}"/>`);
    }

    // 顶部多出区的右半（第 3 步真正“飞下去”补给下面！）
    for (let i = 0; i < give; i++) {
      const fromX = sx + (small + give + i) * gap;
      const toX = sx + (small + i) * gap;
      const dx = toX - fromX;
      const dy = 86 - 34; // +52px
      if (stepIdx >= 2) {
        items.push(`
          <g class="cs-candy-fly" style="--fx:${dx}px; --fy:${dy}px; --d:${(i * 0.14).toFixed(2)}s">
            <circle cx="${fromX}" cy="34" r="8" fill="#fb7185" stroke="#fff" stroke-width="1.6"/>
          </g>
        `);
      } else {
        items.push(`<circle cx="${fromX}" cy="34" r="7.5" fill="#fb7185" stroke="#fff" stroke-width="1.4" class="${stepIdx === 1 ? 'cs-hero-jump' : ''}" style="--d:${(i * 0.1).toFixed(2)}s"/>`);
      }
    }

    let overlay = '';
    if (stepIdx === 0) {
      const exX = sx + small * gap - 10;
      const exW = (extra - 1) * gap + 20;
      overlay = `<rect x="${exX}" y="20" width="${exW}" height="28" rx="14" fill="none" stroke="#f97316" stroke-width="2" stroke-dasharray="4 3" class="cs-pop"/>
        <text x="${exX + exW / 2}" y="14" text-anchor="middle" fill="#c2410c" font-size="11.5" font-weight="900">多出 ${extra} 颗</text>`;
    } else if (stepIdx === 1) {
      const midX = sx + (small + give) * gap - gap / 2;
      overlay = `<line x1="${midX}" y1="16" x2="${midX}" y2="54" stroke="#e11d48" stroke-width="2.4" stroke-dasharray="3 2" class="cs-draw"/>
        <text x="${midX}" y="13" text-anchor="middle" fill="#be123c" font-size="11" font-weight="900">✂️ 对半分一半!</text>`;
    } else {
      overlay = `<g class="cs-pop" style="--d:0.55s"><rect x="198" y="48" width="112" height="24" rx="12" fill="#ecfdf5" stroke="#10b981" stroke-width="1.8"/><text x="254" y="64" text-anchor="middle" fill="#047857" font-size="11.5" font-weight="900">✓ 都是 ${target} 颗!</text></g>`;
    }

    return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
      <text x="10" y="38" fill="#1e3a8a" font-size="12" font-weight="800">${esc(n1)}(${big})</text>
      <text x="10" y="90" fill="#065f46" font-size="12" font-weight="800">${esc(n2)}(${small})</text>
      ${items.join('')}${overlay}
    </svg>`;
  }

  function renderReverseMergeSVG(spec, stepIdx) {
    const { gave, left, orig } = spec;
    const totalW = 240;
    const w1 = Math.max(76, Math.round((gave / orig) * totalW));
    const w2 = totalW - w1;
    const gap = stepIdx === 0 ? 22 : 0;
    const x1 = Math.round((320 - (w1 + w2 + gap)) / 2);
    const x2 = x1 + w1 + gap;
    return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
      <g class="${stepIdx >= 1 ? 'cs-merge-l' : 'cs-pop'}">
        <rect x="${x1}" y="38" width="${w1}" height="38" rx="10" fill="#fed7aa" stroke="#ea580c" stroke-width="2"/>
        <text x="${x1 + w1 / 2}" y="61" text-anchor="middle" fill="#9a3412" font-size="13" font-weight="900">送走 ${gave} 张</text>
      </g>
      <g class="${stepIdx >= 1 ? 'cs-merge-r' : 'cs-pop'}" style="--d:0.15s">
        <rect x="${x2}" y="38" width="${w2}" height="38" rx="10" fill="#bbf7d0" stroke="#16a34a" stroke-width="2"/>
        <text x="${x2 + w2 / 2}" y="61" text-anchor="middle" fill="#166534" font-size="13" font-weight="900">还剩 ${left} 张</text>
      </g>
      ${stepIdx >= 1 ? `
        <path d="M${x1},86 Q160,104 ${x2 + w2},86" fill="none" stroke="#2563eb" stroke-width="2.4" class="cs-draw"/>
        <g class="cs-pop" style="--d:0.25s">
          <rect x="64" y="6" width="192" height="24" rx="12" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.8"/>
          <text x="160" y="22.5" text-anchor="middle" fill="#1d4ed8" font-size="13" font-weight="900">原来 = ${gave} + ${left} = ${orig} 张</text>
        </g>
      ` : `<text x="160" y="24" text-anchor="middle" fill="#475569" font-size="12.5" font-weight="800">原来的贴纸被分成了这 2 部分</text>`}
    </svg>`;
  }

  function renderEqualBarAnimSVG(spec, stepIdx) {
    const { kids, nums, isRemainMode, winner } = spec;
    const totalW = 190;
    const maxRef = Math.max(10, Math.max(...nums) + 3);
    const rows = kids.map((name, i) => {
      const y = 16 + i * 32;
      const val = nums[i];
      const usedW = Math.round((val / maxRef) * totalW);
      const remW = totalW - usedW;
      const isWin = name === winner && stepIdx >= 1;
      return `
        <g class="${isWin ? 'cs-pop' : ''}">
          <text x="14" y="${y + 17}" fill="${isWin ? '#b45309' : '#334155'}" font-size="12.5" font-weight="900">${isWin ? '👑' : ''}${esc(name)}</text>
          <rect x="66" y="${y}" width="${totalW}" height="24" rx="7" fill="#f1f5f9" stroke="${isWin ? '#f59e0b' : '#cbd5e1'}" stroke-width="${isWin ? 2.2 : 1.5}"/>
          ${stepIdx >= 1 ? (
            isRemainMode
              ? `<rect x="66" y="${y + 1}" width="${remW}" height="22" rx="6" fill="#fed7aa" class="cs-bar-grow"/>
                 <rect x="${66 + remW}" y="${y + 1}" width="${usedW}" height="22" rx="6" fill="#86efac"/>
                 <text x="${66 + remW + usedW / 2}" y="${y + 16}" text-anchor="middle" fill="#166534" font-size="10.5" font-weight="800">剩${val}</text>`
              : `<rect x="66" y="${y + 1}" width="${usedW}" height="22" rx="6" fill="#fecaca"/>
                 <rect x="${66 + usedW}" y="${y + 1}" width="${remW}" height="22" rx="6" fill="#86efac" class="cs-bar-grow"/>
                 <text x="${66 + usedW / 2}" y="${y + 16}" text-anchor="middle" fill="#991b1b" font-size="10.5" font-weight="800">吃${val}</text>`
          ) : `<text x="${66 + totalW / 2}" y="${y + 16}" text-anchor="middle" fill="#64748b" font-size="11" font-weight="700">原本一样多</text>`}
        </g>
      `;
    });
    return `<svg class="cs-svg" viewBox="0 0 280 112" aria-hidden="true">${rows.join('')}</svg>`;
  }

  /* ==================== 教具 3：3D 积木分层起飞 + 幽灵补块落下 ==================== */

  function renderVoxelAnimSVG(spec, stepIdx) {
    const { mode, voxels, total, used, ans } = spec;
    const unit = 19;
    const dx = unit * 0.92;
    const dy = unit * 0.48;
    const dz = unit * 0.98;

    // cubeWordSub 第 3 步：直接用方块减法条演示 total - used = ans
    if (mode === 'wordsub' && stepIdx >= 2) {
      const cols = Math.min(total, 10);
      const cell = 24;
      const sx = Math.round((320 - cols * cell) / 2);
      const boxes = [];
      for (let i = 0; i < total; i++) {
        const r = Math.floor(i / 10);
        const c = i % 10;
        const x = sx + c * cell;
        const y = 38 + r * 28;
        const isUsed = i < used;
        boxes.push(`<rect x="${x}" y="${y}" width="19" height="19" rx="4" fill="${isUsed ? '#fecaca' : '#34d399'}" stroke="${isUsed ? '#ef4444' : '#059669'}" stroke-width="1.6" class="${isUsed ? 'cs-dim-half' : 'cs-pop'}" style="--d:${(i * 0.03).toFixed(2)}s"/>`);
        if (isUsed) boxes.push(`<line x1="${x + 3}" y1="${y + 3}" x2="${x + 16}" y2="${y + 16}" stroke="#dc2626" stroke-width="1.8"/>`);
      }
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <rect x="64" y="4" width="192" height="24" rx="12" fill="#ecfdf5" stroke="#10b981" stroke-width="1.8"/>
        <text x="160" y="20.5" text-anchor="middle" fill="#047857" font-size="13" font-weight="900">还剩 ${total} − ${used} = ${ans} 个</text>
        ${boxes.join('')}
      </svg>`;
    }

    const explode = stepIdx >= 1;
    const showMissingGhosts = mode === 'missing' && stepIdx >= 2;
    const explodeGap = explode ? unit * 1.35 : 0;

    const keySet = new Set(voxels.map((v) => v.join(',')));
    const allItems = voxels.map((v) => ({ v, ghost: false }));
    if (showMissingGhosts) {
      for (let z = 0; z <= 1; z++) {
        for (let x = 0; x <= 1; x++) {
          for (let y = 0; y <= 1; y++) {
            if (!keySet.has(`${x},${y},${z}`)) {
              allItems.push({ v: [x, y, z], ghost: true });
            }
          }
        }
      }
    }

    const isHiddenSupport = ([x, y, z]) => {
      const hasAbove = keySet.has(`${x},${y},${z + 1}`);
      const hasFrontR = keySet.has(`${x + 1},${y},${z}`);
      const hasFrontL = keySet.has(`${x},${y + 1},${z}`);
      return hasAbove && (hasFrontR || hasFrontL);
    };

    const sorted = [...allItems].sort((A, B) => {
      const a = A.v, b = B.v;
      if (explode && a[2] !== b[2]) return a[2] - b[2];
      const da = a[0] + a[1];
      const db = b[0] + b[1];
      if (da !== db) return da - db;
      if (a[2] !== b[2]) return a[2] - b[2];
      return a[0] - b[0];
    });

    const proj = (x, y, z) => ({
      px: (x - y) * dx,
      py: (x + y) * dy - z * (dz + explodeGap),
    });

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const polys = sorted.map((item) => {
      const [x, y, z] = item.v;
      const c = proj(x, y, z);
      const top = [[c.px, c.py - dy], [c.px + dx, c.py], [c.px, c.py + dy], [c.px - dx, c.py]];
      const left = [[c.px - dx, c.py], [c.px, c.py + dy], [c.px, c.py + dy + dz], [c.px - dx, c.py + dz]];
      const right = [[c.px, c.py + dy], [c.px + dx, c.py], [c.px + dx, c.py + dz], [c.px, c.py + dy + dz]];
      for (const pts of [top, left, right]) {
        for (const [px, py] of pts) {
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
      }
      return { z, ghost: item.ghost, hidden: !item.ghost && isHiddenSupport(item.v), center: c, top, left, right };
    });

    const pad = 12;
    const extraRight = explode ? 82 : 0;
    const w = Math.ceil(maxX - minX + pad * 2 + extraRight);
    const h = Math.ceil(maxY - minY + pad * 2);
    const ox = -minX + pad;
    const oy = -minY + pad;
    const fmt = (pts) => pts.map(([px, py]) => `${(px + ox).toFixed(1)},${(py + oy).toFixed(1)}`).join(' ');

    let ghostIdx = 0;
    const body = polys.map((cp) => {
      if (cp.ghost) {
        const d = (ghostIdx++ * 0.22).toFixed(2);
        return `<g class="cs-ghost-drop" style="--d:${d}s">
          <polygon points="${fmt(cp.top)}" fill="#bbf7d0" fill-opacity="0.72" stroke="#059669" stroke-width="1.6" stroke-dasharray="4 2"/>
          <polygon points="${fmt(cp.left)}" fill="#86efac" fill-opacity="0.65" stroke="#059669" stroke-width="1.5" stroke-dasharray="4 2"/>
          <polygon points="${fmt(cp.right)}" fill="#4ade80" fill-opacity="0.65" stroke="#059669" stroke-width="1.5" stroke-dasharray="4 2"/>
          <text x="${(cp.center.px + ox).toFixed(1)}" y="${(cp.center.py + oy + 4).toFixed(1)}" text-anchor="middle" fill="#065f46" font-size="11" font-weight="900">+${ghostIdx}</text>
        </g>`;
      }
      const isUpper = explode && cp.z > 0;
      const isHid = explode && cp.hidden;
      const clsTop = isHid ? 'ex-3d-hidden-top' : (isUpper ? 'ex-3d-ghost-top' : 'ex-3d-top');
      const clsLeft = isHid ? 'ex-3d-hidden-left' : (isUpper ? 'ex-3d-ghost-left' : 'ex-3d-left');
      const clsRight = isHid ? 'ex-3d-hidden-right' : (isUpper ? 'ex-3d-ghost-right' : 'ex-3d-right');
      const animCls = isUpper ? 'cs-layer-lift' : (isHid ? 'cs-hero-jump' : '');
      const badge = isHid
        ? `<text x="${(cp.center.px + ox).toFixed(1)}" y="${(cp.center.py + oy + 3).toFixed(1)}" class="ex-hidden-tag">藏!</text>`
        : '';
      return `<g class="${animCls}" style="--lift:${cp.z * 18}px">
        <polygon points="${fmt(cp.top)}" class="${clsTop}"/>
        <polygon points="${fmt(cp.left)}" class="${clsLeft}"/>
        <polygon points="${fmt(cp.right)}" class="${clsRight}"/>
        ${badge}
      </g>`;
    }).join('');

    let labels = '';
    if (explode) {
      const countsByZ = {};
      const avgYByZ = {};
      for (const cp of polys) {
        if (cp.ghost) continue;
        countsByZ[cp.z] = (countsByZ[cp.z] || 0) + 1;
        avgYByZ[cp.z] = (avgYByZ[cp.z] || 0) + cp.center.py + oy + dz * 0.4;
      }
      const lx = Math.ceil(maxX - minX + pad * 2) + 4;
      labels = Object.keys(countsByZ).map(Number).sort((a, b) => b - a).map((z, idx) => {
        const yPos = avgYByZ[z] / countsByZ[z];
        return `<text x="${lx}" y="${yPos.toFixed(1)}" class="ex-layer-lbl cs-pop" style="--d:${(idx * 0.18).toFixed(2)}s">${z === 0 ? '底层' : `第${z + 1}层`}: ${countsByZ[z]}块</text>`;
      }).join('');
    }
    return `<svg class="cs-svg ex-cube-interactive" viewBox="0 0 ${w} ${h}" aria-hidden="true">${body}${labels}</svg>`;
  }

  /* ==================== 教具 4：规律分组节拍器 & 点阵跳跃 ==================== */

  function renderSeqAnimHTML(spec, stepIdx) {
    const svg = global.ExamSvg;
    const { seq, unit, ansType, ask2nd } = spec;
    const groups = [];
    for (let g = 0; g < Math.ceil(seq.length / unit.length); g++) {
      const slice = seq.slice(g * unit.length, (g + 1) * unit.length);
      const isGrouped = stepIdx >= 1;
      groups.push(`
        <span class="cs-seq-grp ${isGrouped ? 'is-boxed cs-pop' : ''}" style="--d:${(g * 0.22).toFixed(2)}s">
          ${isGrouped ? `<small class="cs-grp-idx">第${g + 1}组</small>` : ''}
          <span class="cs-seq-items">${slice.map((t) => svg.renderSolidSVG(t, 28)).join('')}</span>
        </span>
      `);
    }
    const nextSlot = stepIdx >= 2
      ? `<span class="cs-seq-ans cs-hero-jump">${svg.renderSolidSVG(ansType, 30)}</span>`
      : `<span class="cs-seq-q">${ask2nd ? '? ?' : '?'}</span>`;
    return `<div class="cs-seq-stage">${groups.join('')}${nextSlot}</div>`;
  }

  function renderDotPatAnimHTML(spec, stepIdx) {
    const svg = global.ExamSvg;
    const countsMap = {
      stairs2: [2, 4, 6, 8],
      lshape: [1, 3, 5, 7],
      triangle: [1, 3, 6, 10],
      square: [1, 4, 9, 16],
    };
    const arr = countsMap[spec.pat] || [2, 4, 6, 8];
    const diffs = [arr[1] - arr[0], arr[2] - arr[1], arr[3] - arr[2]];
    const baseSvg = svg.renderDotPatternSVG(spec.pat, stepIdx >= 2);
    if (stepIdx === 0) return `<div class="cs-dot-wrap">${baseSvg}</div>`;
    const jumps = diffs.map((d, i) => `
      <span class="cs-jump-pill ${i === 2 && stepIdx < 2 ? 'cs-dim-soft' : 'cs-pop'}" style="--d:${(i * 0.2).toFixed(2)}s">
        ${arr[i]} <b>+${d}</b> → ${i === 2 && stepIdx < 2 ? '?' : arr[i + 1]}
      </span>
    `).join('');
    return `<div class="cs-dot-wrap">${baseSvg}<div class="cs-jump-row">${jumps}</div></div>`;
  }

  /* ==================== 教具 5：拼图探照灯 / 九宫格路径小手 / 立体特征动效 ==================== */

  function renderSpotlightPicSVG(spec, stepIdx) {
    const { theme, targetKey } = spec;
    // 为每幅拼图的每个图元标注类型 + 中心点，第 2 步聚光灯高亮目标并弹出 ① ② ③！
    const scenes = {
      rocket: {
        vb: '0 0 120 120',
        items: [
          { type: 'triangle', tag: '<polygon points="60,8 40,36 80,36" class="ex-comp-tri"/>', cx: 60, cy: 26 },
          { type: 'rect', tag: '<rect x="40" y="36" width="40" height="50" class="ex-comp-rect"/>', cx: 60, cy: 61 },
          { type: 'circle', tag: '<circle cx="60" cy="51" r="8" class="ex-comp-cir"/>', cx: 60, cy: 51 },
          { type: 'circle', tag: '<circle cx="60" cy="71" r="8" class="ex-comp-cir"/>', cx: 60, cy: 71 },
          { type: 'triangle', tag: '<polygon points="40,62 20,86 40,86" class="ex-comp-tri"/>', cx: 33, cy: 78 },
          { type: 'triangle', tag: '<polygon points="80,62 100,86 80,86" class="ex-comp-tri"/>', cx: 87, cy: 78 },
          { type: 'square', tag: '<rect x="48" y="86" width="24" height="24" class="ex-comp-sq"/>', cx: 60, cy: 98 },
        ],
      },
      train: {
        vb: '0 0 150 96',
        items: [
          { type: 'rect', tag: '<rect x="26" y="16" width="14" height="22" class="ex-comp-rect"/>', cx: 33, cy: 27 },
          { type: 'rect', tag: '<rect x="18" y="38" width="66" height="30" class="ex-comp-rect"/>', cx: 51, cy: 53 },
          { type: 'square', tag: '<rect x="84" y="28" width="40" height="40" class="ex-comp-sq"/>', cx: 104, cy: 48 },
          { type: 'triangle', tag: '<polygon points="18,68 4,68 18,52" class="ex-comp-tri"/>', cx: 13, cy: 63 },
          { type: 'circle', tag: '<circle cx="34" cy="78" r="10" class="ex-comp-cir"/>', cx: 34, cy: 78 },
          { type: 'circle', tag: '<circle cx="66" cy="78" r="10" class="ex-comp-cir"/>', cx: 66, cy: 78 },
          { type: 'circle', tag: '<circle cx="104" cy="78" r="10" class="ex-comp-cir"/>', cx: 104, cy: 78 },
        ],
      },
      house: {
        vb: '0 0 150 112',
        items: [
          { type: 'circle', tag: '<circle cx="126" cy="24" r="12" class="ex-comp-cir"/>', cx: 126, cy: 24 },
          { type: 'triangle', tag: '<polygon points="56,14 14,50 98,50" class="ex-comp-tri"/>', cx: 56, cy: 36 },
          { type: 'square', tag: '<rect x="26" y="50" width="60" height="52" class="ex-comp-sq"/>', cx: 56, cy: 76 },
          { type: 'square', tag: '<rect x="34" y="60" width="16" height="16" class="ex-comp-sq"/>', cx: 42, cy: 68 },
          { type: 'rect', tag: '<rect x="58" y="66" width="18" height="36" class="ex-comp-rect"/>', cx: 67, cy: 84 },
          { type: 'triangle', tag: '<polygon points="122,46 104,78 140,78" class="ex-comp-tri"/>', cx: 122, cy: 66 },
          { type: 'rect', tag: '<rect x="116" y="78" width="12" height="24" class="ex-comp-rect"/>', cx: 122, cy: 90 },
        ],
      },
    };
    const sc = scenes[theme] || scenes.house;
    let hitNum = 0;
    const shapes = [];
    const badges = [];
    for (const it of sc.items) {
      const isHit = it.type === targetKey;
      if (stepIdx >= 1) {
        if (isHit) {
          hitNum += 1;
          const d = ((hitNum - 1) * 0.28).toFixed(2);
          shapes.push(`<g class="cs-spot-hit" style="--d:${d}s">${it.tag}</g>`);
          badges.push(`<g class="cs-pop" style="--d:${d}s">
            <circle cx="${it.cx}" cy="${it.cy}" r="8.5" fill="#dc2626" stroke="#fff" stroke-width="1.6"/>
            <text x="${it.cx}" y="${it.cy + 3.5}" text-anchor="middle" fill="#fff" font-size="10" font-weight="900">${hitNum}</text>
          </g>`);
        } else {
          shapes.push(`<g class="cs-spot-dim">${it.tag}</g>`);
        }
      } else {
        shapes.push(it.tag);
      }
    }
    return `<svg class="cs-svg cs-svg--tall" viewBox="${sc.vb}" aria-hidden="true">${shapes.join('')}${badges.join('')}</svg>`;
  }

  function renderGridPathSVG(spec, stepIdx) {
    const { given, refCell, targetCell, targetSym } = spec;
    const [rr, rc] = refCell.split(',').map(Number);
    const [tr, tc] = targetCell.split(',').map(Number);
    const cellSz = 34;
    const ox = 22;
    const oy = 8;
    const cells = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const key = `${r},${c}`;
        const x = ox + c * cellSz;
        const y = oy + r * cellSz;
        const isRef = key === refCell;
        const isTarget = key === targetCell && stepIdx >= 1;
        const sym = given[key] || (isTarget && stepIdx >= 2 ? targetSym : '');
        const fill = isTarget ? '#d1fae5' : (isRef ? '#fef3c7' : '#ffffff');
        const stroke = isTarget ? '#059669' : (isRef ? '#f59e0b' : '#cbd5e1');
        cells.push(`
          <rect x="${x}" y="${y}" width="${cellSz - 3}" height="${cellSz - 3}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${isRef || isTarget ? 2.4 : 1.4}" class="${isRef && stepIdx === 0 ? 'cs-hero-jump' : (isTarget ? 'cs-pop' : '')}"/>
          ${sym ? `<text x="${x + (cellSz - 3) / 2}" y="${y + 21}" text-anchor="middle" fill="${isTarget ? '#047857' : '#1e293b'}" font-size="16" font-weight="900">${esc(sym)}</text>` : ''}
        `);
      }
    }
    const x1 = ox + rc * cellSz + (cellSz - 3) / 2;
    const y1 = oy + rr * cellSz + (cellSz - 3) / 2;
    const x2 = ox + tc * cellSz + (cellSz - 3) / 2;
    const y2 = oy + tr * cellSz + (cellSz - 3) / 2;
    const arrow = stepIdx >= 1
      ? `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ea580c" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="4 3" class="cs-draw"/>
         <circle cx="${x2}" cy="${y2}" r="4.5" fill="#ea580c" class="cs-pop" style="--d:0.35s"/>`
      : '';
    return `<svg class="cs-svg cs-svg--tall" viewBox="0 0 146 118" aria-hidden="true">${cells.join('')}${arrow}</svg>`;
  }

  function renderSolidFeatureSVG(spec, stepIdx) {
    const svg = global.ExamSvg;
    const { mode } = spec;
    if (mode === 'fold4') {
      return `<div class="cs-dual-stage">
        <div class="${stepIdx === 0 ? 'cs-pop' : 'cs-dim-half'}">${svg.renderPaperFoldDiagram('fold4')}</div>
        <span class="cs-flow-arrow ${stepIdx >= 1 ? 'cs-pop' : 'cs-dim-soft'}">➔ 4个平面</span>
        <div class="${stepIdx >= 1 ? 'cs-hero-jump' : 'cs-dim-soft'}">${svg.renderSolidSVG('cuboid-v', 56)}</div>
      </div>`;
    }
    if (mode === 'roll0') {
      return `<div class="cs-dual-stage">
        <div class="${stepIdx === 0 ? 'cs-pop' : 'cs-dim-half'}">${svg.renderPaperFoldDiagram('roll0')}</div>
        <span class="cs-flow-arrow ${stepIdx >= 1 ? 'cs-pop' : 'cs-dim-soft'}">➔ 弯弯一圈</span>
        <div class="${stepIdx >= 1 ? 'cs-hero-jump' : 'cs-dim-soft'}">${svg.renderSolidSVG('cylinder-v', 56)}</div>
      </div>`;
    }
    if (mode === 'stamp-circle') {
      return `<svg class="cs-svg" viewBox="0 0 300 112" aria-hidden="true">
        <rect x="28" y="84" width="244" height="14" rx="5" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.6"/>
        <g class="${stepIdx >= 1 ? 'cs-stamp-down' : ''}">
          <ellipse cx="98" cy="30" rx="22" ry="7" fill="#bfdbfe" stroke="#2563eb" stroke-width="1.8"/>
          <rect x="76" y="30" width="44" height="34" fill="#93c5fd" stroke="#2563eb" stroke-width="1.8"/>
          <ellipse cx="98" cy="64" rx="22" ry="7" fill="#60a5fa" stroke="#2563eb" stroke-width="1.8"/>
        </g>
        ${stepIdx >= 1 ? `<ellipse cx="98" cy="91" rx="20" ry="5.5" fill="none" stroke="#dc2626" stroke-width="2.6" class="cs-pop" style="--d:0.35s"/><text x="98" y="109" text-anchor="middle" fill="#047857" font-size="11" font-weight="900">✓ 平底印出圆!</text>` : ''}
        <g class="${stepIdx >= 1 ? 'cs-roll-away' : ''}">
          <circle cx="206" cy="54" r="22" fill="#fed7aa" stroke="#ea580c" stroke-width="1.8"/>
          <text x="206" y="59" text-anchor="middle" fill="#9a3412" font-size="12" font-weight="900">球</text>
        </g>
        <text x="206" y="109" text-anchor="middle" fill="#dc2626" font-size="11" font-weight="800">✗ 没平面乱滚</text>
      </svg>`;
    }
    // stable
    return `<div class="cs-dual-stage">
      <div class="cs-stab-card ${stepIdx >= 1 ? 'is-bad cs-shake' : ''}">${svg.renderStackStabilitySVG('sphere-bottom')}<small>✗ 球会滚</small></div>
      <div class="cs-stab-card ${stepIdx >= 1 ? 'is-bad cs-shake' : ''}" style="--d:0.12s">${svg.renderStackStabilitySVG('cyl-roll')}<small>✗ 横圆柱滚</small></div>
      <div class="cs-stab-card ${stepIdx >= 1 ? 'is-good cs-hero-jump' : ''}" style="--d:0.25s">${svg.renderStackStabilitySVG('stable')}<small>✓ 平面最稳</small></div>
    </div>`;
  }

  /* ==================== 教具 6：钟面转动 / 计数器占位 / 大括号 / 一图三式 ==================== */

  function renderClockAnimSVG(spec, stepIdx) {
    const { mode, h, nextH } = spec;
    const min = mode === 'half' ? 30 : (mode === 'almost' ? 55 : 0);
    const minAngle = min * 6;
    const hrAngleStart = (h % 12) * 30 + min * 0.5;
    const hrAngleEnd = (nextH % 12) * 30;
    const turnDelta = ((hrAngleEnd - hrAngleStart + 360) % 360) || 30;
    const isPlus1Move = mode === 'plus1' && stepIdx >= 1;

    const ticks = Array.from({ length: 12 }, (_, idx) => {
      const n = idx === 0 ? 12 : idx;
      const rad = ((idx * 30 - 90) * Math.PI) / 180;
      const tx = 64 + Math.cos(rad) * 42;
      const ty = 64 + Math.sin(rad) * 42 + 4;
      const hlMin = stepIdx === 0 && ((min === 0 && n === 12) || (min === 30 && n === 6) || (min === 55 && n === 12));
      const hlHr = stepIdx >= 1 && ((mode === 'plus1' && n === nextH) || (mode !== 'plus1' && n === (mode === 'almost' ? nextH : h)));
      return `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" fill="${hlHr ? '#dc2626' : (hlMin ? '#2563eb' : '#334155')}" font-size="${hlHr || hlMin ? 13 : 10.5}" font-weight="${hlHr || hlMin ? 900 : 700}">${n}</text>`;
    }).join('');

    return `<svg class="cs-svg cs-svg--tall" viewBox="0 0 128 128" aria-hidden="true">
      <circle cx="64" cy="64" r="56" fill="#fffdf7" stroke="#94a3b8" stroke-width="3"/>
      ${ticks}
      <!-- 蓝色长分针 -->
      <g transform="rotate(${minAngle} 64 64)" class="${stepIdx === 0 ? 'cs-pulse-hand' : 'cs-dim-half'}">
        <line x1="64" y1="64" x2="64" y2="26" stroke="#2563eb" stroke-width="3.4" stroke-linecap="round"/>
      </g>
      <!-- 红色短时针（plus1 第 2 步顺时针真旋转 1 大格！） -->
      <g style="transform-origin:64px 64px; --a0:${hrAngleStart}deg; --a1:${hrAngleStart + turnDelta}deg" class="${isPlus1Move ? 'cs-clock-turn' : ''}" transform="${isPlus1Move ? '' : `rotate(${hrAngleStart} 64 64)`}">
        <line x1="64" y1="64" x2="64" y2="37" stroke="#dc2626" stroke-width="4.6" stroke-linecap="round" class="${stepIdx >= 1 && !isPlus1Move ? 'cs-pulse-hand' : ''}"/>
      </g>
      <circle cx="64" cy="64" r="4.5" fill="#1e293b"/>
    </svg>`;
  }

  function renderPlaceValAnimSVG(spec, stepIdx) {
    const { useAbacus, n, tens, ones } = spec;
    if (useAbacus) {
      const tensBeads = Array.from({ length: tens }, (_, i) =>
        `<ellipse cx="96" cy="${78 - i * 11}" rx="14" ry="4.8" fill="#f97316" stroke="#9a3412" stroke-width="1.3" class="${stepIdx === 0 ? 'cs-ghost-drop' : ''}" style="--d:${(i * 0.12).toFixed(2)}s"/>`
      ).join('');
      const onesBeads = ones > 0
        ? Array.from({ length: ones }, (_, i) =>
            `<ellipse cx="196" cy="${78 - i * 8}" rx="13" ry="4" fill="#3b82f6" stroke="#1e40af" stroke-width="1.2" class="${stepIdx === 1 ? 'cs-ghost-drop' : ''}" style="--d:${(i * 0.08).toFixed(2)}s"/>`
          ).join('')
        : (stepIdx >= 1 ? `<g class="cs-hero-jump"><circle cx="196" cy="56" r="16" fill="#fef3c7" stroke="#f59e0b" stroke-width="2.2" stroke-dasharray="4 2"/><text x="196" y="62" text-anchor="middle" fill="#b45309" font-size="18" font-weight="900">0</text></g>` : '');
      return `<svg class="cs-svg" viewBox="0 0 292 118" aria-hidden="true">
        <line x1="96" y1="16" x2="96" y2="84" stroke="#64748b" stroke-width="3" stroke-linecap="round"/>
        <line x1="196" y1="16" x2="196" y2="84" stroke="#64748b" stroke-width="3" stroke-linecap="round"/>
        <rect x="46" y="84" width="200" height="24" rx="8" fill="#f1f5f9" stroke="#94a3b8" stroke-width="1.8"/>
        <text x="96" y="100" text-anchor="middle" fill="#c2410c" font-size="12.5" font-weight="900">十位: ${tens}</text>
        <text x="196" y="100" text-anchor="middle" fill="#1d4ed8" font-size="12.5" font-weight="900">个位: ${ones}</text>
        ${tensBeads}${onesBeads}
        ${stepIdx >= 2 ? `<g class="cs-pop"><rect x="116" y="4" width="60" height="26" rx="13" fill="#10b981"/><text x="146" y="22" text-anchor="middle" fill="#fff" font-size="16" font-weight="900">${n}</text></g>` : ''}
      </svg>`;
    }
    // 小棒捆
    return `<svg class="cs-svg" viewBox="0 0 300 112" aria-hidden="true">
      <g class="${stepIdx === 0 ? 'cs-hero-jump' : ''}">
        <rect x="38" y="24" width="54" height="58" rx="10" fill="#ffedd5" stroke="#ea580c" stroke-width="2.2"/>
        <line x1="42" y1="53" x2="88" y2="53" stroke="#dc2626" stroke-width="4" stroke-linecap="round"/>
        <text x="65" y="98" text-anchor="middle" fill="#c2410c" font-size="12.5" font-weight="900">${tens}捆 = ${tens * 10}根</text>
      </g>
      <text x="122" y="60" text-anchor="middle" fill="#64748b" font-size="22" font-weight="900">+</text>
      <g class="${stepIdx === 1 ? 'cs-hero-jump' : ''}">
        ${Array.from({ length: ones }, (_, i) => `<line x1="${152 + i * 10}" y1="26" x2="${152 + i * 10}" y2="80" stroke="#2563eb" stroke-width="4" stroke-linecap="round" class="${stepIdx === 1 ? 'cs-pop' : ''}" style="--d:${(i * 0.06).toFixed(2)}s"/>`).join('')}
        <text x="${152 + Math.max(0, ones - 1) * 5}" y="98" text-anchor="middle" fill="#1d4ed8" font-size="12.5" font-weight="900">散着 ${ones} 根</text>
      </g>
      ${stepIdx >= 2 ? `<g class="cs-pop"><rect x="234" y="38" width="56" height="32" rx="14" fill="#10b981"/><text x="262" y="59" text-anchor="middle" fill="#fff" font-size="17" font-weight="900">= ${n}</text></g>` : ''}
    </svg>`;
  }

  function renderBraceAnimSVG(spec, stepIdx) {
    const { mode, left, right, total } = spec;
    const isPart = mode === 'find-part';
    return `<svg class="cs-svg" viewBox="0 0 320 118" aria-hidden="true">
      <!-- 左右两块 -->
      <rect x="34" y="20" width="110" height="40" rx="12" fill="${isPart ? '#fef3c7' : '#dbeafe'}" stroke="${isPart ? '#f59e0b' : '#3b82f6'}" stroke-width="2.2" class="${isPart && stepIdx === 0 ? 'cs-hero-jump' : ''}"/>
      <text x="89" y="45" text-anchor="middle" fill="${isPart ? '#b45309' : '#1e40af'}" font-size="15" font-weight="900">${isPart ? (stepIdx >= 2 ? `${left} 个` : '? 个') : `左边 ${left} 个`}</text>
      <rect x="176" y="20" width="110" height="40" rx="12" fill="#d1fae5" stroke="#10b981" stroke-width="2.2" class="${isPart && stepIdx >= 1 ? 'cs-merge-r' : ''}"/>
      <text x="231" y="45" text-anchor="middle" fill="#065f46" font-size="15" font-weight="900">右边 ${right} 个</text>
      <!-- 大括号 -->
      <path d="M36,68 Q36,80 160,80 Q284,80 284,68" fill="none" stroke="#475569" stroke-width="2.4" class="cs-draw"/>
      <rect x="108" y="84" width="104" height="28" rx="14" fill="${!isPart ? '#fef3c7' : '#eff6ff'}" stroke="${!isPart ? '#f59e0b' : '#3b82f6'}" stroke-width="2" class="${!isPart && stepIdx === 0 ? 'cs-hero-jump' : ''}"/>
      <text x="160" y="102" text-anchor="middle" fill="${!isPart ? '#b45309' : '#1d4ed8'}" font-size="13.5" font-weight="900">${!isPart && stepIdx < 2 ? '一共 ? 个' : `一共 ${total} 个`}</text>
      ${stepIdx >= 1 ? `<text x="160" y="46" text-anchor="middle" fill="${isPart ? '#dc2626' : '#059669'}" font-size="22" font-weight="900" class="cs-pop">${isPart ? '−' : '+'}</text>` : ''}
    </svg>`;
  }

  function renderThreeEqAnimSVG(spec, stepIdx) {
    const { a, b, sum } = spec;
    if (stepIdx === 0) {
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <g class="cs-merge-l"><rect x="24" y="22" width="114" height="38" rx="12" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/><text x="81" y="46" text-anchor="middle" fill="#1e40af" font-size="16" font-weight="900">${a} + ${b} = ${sum}</text></g>
        <g class="cs-merge-r"><rect x="182" y="22" width="114" height="38" rx="12" fill="#fee2e2" stroke="#ef4444" stroke-width="2" stroke-dasharray="4 2"/><text x="239" y="46" text-anchor="middle" fill="#b91c1c" font-size="16" font-weight="900">${b} + ${a} = ${sum}</text><line x1="194" y1="28" x2="284" y2="54" stroke="#dc2626" stroke-width="2.6"/></g>
        <text x="160" y="88" text-anchor="middle" fill="#b91c1c" font-size="13" font-weight="900">两道加法意思一样 → 只留 1 道加法!</text>
      </svg>`;
    }
    return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
      <g class="cs-pop"><rect x="20" y="14" width="280" height="28" rx="12" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/><text x="160" y="33" text-anchor="middle" fill="#1e40af" font-size="14" font-weight="900">1 道加法：${a} + ${b} = ${sum}</text></g>
      <g class="cs-pop" style="--d:0.2s"><rect x="20" y="54" width="132" height="40" rx="12" fill="#d1fae5" stroke="#10b981" stroke-width="2"/><text x="86" y="79" text-anchor="middle" fill="#065f46" font-size="15" font-weight="900">${sum} − ${a} = ${b}</text></g>
      <g class="cs-pop" style="--d:0.38s"><rect x="168" y="54" width="132" height="40" rx="12" fill="#fef3c7" stroke="#f59e0b" stroke-width="2"/><text x="234" y="79" text-anchor="middle" fill="#b45309" font-size="15" font-weight="900">${sum} − ${b} = ${a}</text></g>
    </svg>`;
  }

  /* ==================== 教具 7：天平翘起 → 三强排行榜 ==================== */

  function renderScaleAnimSVG(spec, stepIdx) {
    const { items, askLight, ans } = spec;
    const [heavy, mid, light] = items;
    if (stepIdx <= 1) {
      const leftName = stepIdx === 0 ? heavy : light;
      const rightName = mid;
      const tiltCls = stepIdx === 0 ? 'cs-tilt-l' : 'cs-tilt-r';
      const rel = stepIdx === 0 ? `${heavy} 比 ${mid} 重` : `${mid} 比 ${light} 重`;
      return `<svg class="cs-svg" viewBox="0 0 300 116" aria-hidden="true">
        <polygon points="150,74 134,104 166,104" fill="#94a3b8"/>
        <g style="transform-origin:150px 74px" class="${tiltCls}">
          <line x1="56" y1="74" x2="244" y2="74" stroke="#334155" stroke-width="5" stroke-linecap="round"/>
          <rect x="40" y="42" width="76" height="28" rx="10" fill="#ffedd5" stroke="#ea580c" stroke-width="2"/>
          <text x="78" y="61" text-anchor="middle" fill="#9a3412" font-size="13.5" font-weight="900">${esc(leftName)}</text>
          <rect x="184" y="42" width="76" height="28" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/>
          <text x="222" y="61" text-anchor="middle" fill="#1e40af" font-size="13.5" font-weight="900">${esc(rightName)}</text>
        </g>
        <g class="cs-pop" style="--d:0.3s">
          <rect x="84" y="4" width="132" height="24" rx="12" fill="#fef3c7" stroke="#f59e0b" stroke-width="1.6"/>
          <text x="150" y="20" text-anchor="middle" fill="#b45309" font-size="12.5" font-weight="900">${esc(rel)}</text>
        </g>
      </svg>`;
    }
    // 第 3 步：重→轻 领奖台排行
    return `<svg class="cs-svg" viewBox="0 0 320 114" aria-hidden="true">
      ${[
        { name: heavy, x: 24, h: 66, lbl: '最重', medal: '🥇', hit: !askLight },
        { name: mid, x: 120, h: 48, lbl: '中间', medal: '🥈', hit: false },
        { name: light, x: 216, h: 32, lbl: '最轻', medal: '🥉', hit: askLight },
      ].map((p, i) => `
        <g class="${p.hit ? 'cs-hero-jump' : 'cs-pop'}" style="--d:${(i * 0.16).toFixed(2)}s">
          <rect x="${p.x}" y="${100 - p.h}" width="80" height="${p.h}" rx="10" fill="${p.hit ? '#fef3c7' : '#f1f5f9'}" stroke="${p.hit ? '#f59e0b' : '#cbd5e1'}" stroke-width="${p.hit ? 2.6 : 1.6}"/>
          <text x="${p.x + 40}" y="${92 - p.h}" text-anchor="middle" fill="${p.hit ? '#b45309' : '#334155'}" font-size="14" font-weight="900">${p.medal} ${esc(p.name)}</text>
          <text x="${p.x + 40}" y="94" text-anchor="middle" fill="${p.hit ? '#c2410c' : '#64748b'}" font-size="11.5" font-weight="800">${p.lbl}</text>
        </g>
      `).join('')}
      <text x="111" y="64" text-anchor="middle" fill="#f59e0b" font-size="18" font-weight="900">&gt;</text>
      <text x="207" y="64" text-anchor="middle" fill="#f59e0b" font-size="18" font-weight="900">&gt;</text>
    </svg>`;
  }

  /* ==================== 教具 8：AI 分镜剧场通用动效（给 Gemini 故事 / 自由应用题演戏） ==================== */

  function renderAiStorySceneHTML(step, fallbackStageHtml, themeEmoji) {
    const emo = esc(step.emoji || themeEmoji || '🦄');
    const a = Number(step.items_a) || 0;
    const b = Number(step.items_b) || 0;
    const op = step.op || 'none';
    const formula = step.formula ? `<div class="cs-ai-formula cs-pop">${esc(step.formula)}</div>` : '';

    // 如果 Gemini 给出了数量与动作参数（且在可视范围内），实时演出对应动效！
    if (a > 0 && a <= 16 && (op === '+' || op === '-' || op === 'move' || op === 'compare')) {
      const renderIcons = (cnt, cls, baseDelay = 0) =>
        Array.from({ length: Math.min(cnt, 12) }, (_, i) =>
          `<span class="cs-emo-tok ${cls}" style="--d:${(baseDelay + i * 0.06).toFixed(2)}s">${emo}</span>`
        ).join('') + (cnt > 12 ? `<span class="cs-emo-more">+${cnt - 12}</span>` : '');

      if (op === '+') {
        return `<div class="cs-ai-scene">
          <div class="cs-ai-groups">
            <div class="cs-ai-box is-blue cs-merge-l">${renderIcons(a, 'cs-pop')}</div>
            <span class="cs-ai-op cs-pop">+</span>
            <div class="cs-ai-box is-green cs-merge-r">${renderIcons(b || 1, 'cs-pop', 0.15)}</div>
          </div>
          ${formula}
        </div>`;
      }
      if (op === '-') {
        const keep = Math.max(0, a - b);
        const drop = Math.min(a, b || 1);
        return `<div class="cs-ai-scene">
          <div class="cs-ai-groups">
            <div class="cs-ai-box is-green">${renderIcons(keep, 'cs-pop')}</div>
            <div class="cs-ai-box is-red cs-ghost-fly">${renderIcons(drop, 'cs-dim-half', 0.15)}</div>
          </div>
          ${formula}
        </div>`;
      }
      if (op === 'move' || op === 'compare') {
        return `<div class="cs-ai-scene">
          <div class="cs-ai-rows">
            <div class="cs-ai-row">${renderIcons(a, 'cs-pop')}</div>
            <div class="cs-ai-row">${renderIcons(b || 1, 'cs-pop', 0.15)}</div>
          </div>
          ${formula}
        </div>`;
      }
    }

    // 否则把本题原本的参数化动态 SVG 与 AI 主题徽章 + 算式融合成一屏！
    if (fallbackStageHtml) {
      return `<div class="cs-ai-combo">
        <span class="cs-ai-theme-pill cs-pop">${emo} ${esc(step.badge || '故事画面')}</span>
        <div class="cs-ai-combo-stage">${fallbackStageHtml}</div>
        ${formula}
      </div>`;
    }
    return `<div class="cs-ai-scene">
      <div class="cs-ai-hero-emo cs-hero-jump">${emo}</div>
      ${formula}
    </div>`;
  }

  /* ==================== 核心入口：为全部 18 种题型生成「2~3 步微动画分镜」 ==================== */

  function buildSteps(q) {
    if (!q) return [];
    const spec = q.coachSpec;
    if (!spec || !spec.tpl) {
      // 安全兜底（任意无 coachSpec 的老题目）
      return [{
        badge: '💡 思路',
        caption: (q.coachTitle || '仔细看提示').slice(0, 18),
        speak: q.coachText || q.coachTitle || '',
        stageHtml: q.coachVisualHtml || q.visualHtml || '<div class="cs-ai-hero-emo cs-hero-jump">💡</div>',
      }];
    }

    switch (spec.tpl) {
      case 'clock': {
        const { mode, h, nextH } = spec;
        if (mode === 'oclock') {
          return [
            { badge: '第 1 步', caption: '蓝色长针指着 <em>12</em> → 整时', speak: '先看蓝色长分针，正指着 12，说明是整时。', stageHtml: renderClockAnimSVG(spec, 0) },
            { badge: '第 2 步', caption: `红色短针指着 <em>${h}</em> → <em>${h} 时</em>`, speak: `再看红色短时针，正指着 ${h}，所以是 ${h} 时！`, stageHtml: renderClockAnimSVG(spec, 1) },
          ];
        }
        if (mode === 'half') {
          return [
            { badge: '第 1 步', caption: '蓝色长针指着 <em>6</em> → 半时', speak: '蓝色长分针指着 6，就是半时。', stageHtml: renderClockAnimSVG(spec, 0) },
            { badge: '第 2 步', caption: `短针刚走过 <em>${h}</em> → <em>${h} 时半</em>`, speak: `红色短时针刚走过 ${h}、还没到 ${nextH}，所以是 ${h} 时半！`, stageHtml: renderClockAnimSVG(spec, 1) },
          ];
        }
        if (mode === 'almost') {
          return [
            { badge: '第 1 步', caption: '长针快到 <em>12</em>，还没超过！', speak: '蓝色长分针快到 12 了，但还没超过 12。', stageHtml: renderClockAnimSVG(spec, 0) },
            { badge: '第 2 步', caption: `短针靠近 <em>${nextH}</em> → <em>快 ${nextH} 时了</em>`, speak: `红色短时针快指到 ${nextH}，所以是快 ${nextH} 时了！`, stageHtml: renderClockAnimSVG(spec, 1) },
          ];
        }
        return [
          { badge: '第 1 步', caption: `现在短针指着 <em>${h}</em>，是 ${h} 时`, speak: `先认出钟面，现在是 ${h} 时。`, stageHtml: renderClockAnimSVG(spec, 0) },
          { badge: '第 2 步', caption: `过 1 小时顺转 1 格 → <em>${nextH} 时</em>`, speak: `再过 1 小时，时针顺时针转 1 大格，变成 ${nextH} 时！`, stageHtml: renderClockAnimSVG(spec, 1) },
        ];
      }

      case 'placeval': {
        const { useAbacus, n, tens, ones } = spec;
        if (useAbacus) {
          return [
            { badge: '第 1 步', caption: `十位有 <em>${tens}</em> 颗珠 → 写 <em>${tens}</em>`, speak: `先看十位，有 ${tens} 颗珠子，表示 ${tens * 10}。`, stageHtml: renderPlaceValAnimSVG(spec, 0) },
            {
              badge: '第 2 步',
              caption: ones === 0 ? '个位空空的 → 必须写 <em>0</em> 占位!' : `个位有 <em>${ones}</em> 颗珠 → 写 <em>${ones}</em>`,
              speak: ones === 0 ? '个位没有珠子，千万记住写 0 占位！' : `再看个位，有 ${ones} 颗珠子，写 ${ones}。`,
              stageHtml: renderPlaceValAnimSVG(spec, 1),
            },
            { badge: '第 3 步', caption: `合起来写作 <em>${n}</em> ✨`, speak: `合起来就是 ${n}！`, stageHtml: renderPlaceValAnimSVG(spec, 2) },
          ];
        }
        return [
          { badge: '第 1 步', caption: `1 捆小棒就是 <em>10</em> 根，不用数！`, speak: `左边 ${tens} 捆小棒，正好是 ${tens * 10} 根。`, stageHtml: renderPlaceValAnimSVG(spec, 0) },
          { badge: '第 2 步', caption: `右边散着 <em>${ones}</em> 根小棒`, speak: `再数右边散着的，一共有 ${ones} 根。`, stageHtml: renderPlaceValAnimSVG(spec, 1) },
          { badge: '第 3 步', caption: `<em>${tens * 10} + ${ones} = ${n}</em> 根 ✨`, speak: `${tens * 10} 加 ${ones} 等于 ${n} 根！`, stageHtml: renderPlaceValAnimSVG(spec, 2) },
        ];
      }

      case 'compare': {
        const { a, b, diffVal } = spec;
        return [
          { badge: '第 1 步', caption: `上排 <em>${a}</em> 个，下排 <em>${b}</em> 个`, speak: `先数两排各有几个，上面 ${a} 个，下面 ${b} 个。`, stageHtml: renderCompareAnimSVG(spec, 0) },
          { badge: '第 2 步', caption: '用虚线 <em>一一对齐</em> 配好对！', speak: '用虚线把上下一样的先配成一对一对。', stageHtml: renderCompareAnimSVG(spec, 1) },
          { badge: '第 3 步', caption: `框里多出 <em>${diffVal}</em> 个（${Math.max(a, b)}−${Math.min(a, b)}）`, speak: `看红框里多出来的部分，正好是 ${diffVal} 个！`, stageHtml: renderCompareAnimSVG(spec, 2) },
        ];
      }

      case 'maxfill': {
        const { a, lim, ans } = spec;
        const eqNum = lim - a;
        return [
          { badge: '第 1 步 · 避坑', caption: `填 <em>${eqNum}</em> 会一样大 <em>✗ 不行</em>`, speak: `如果填 ${eqNum}，${eqNum} 加 ${a} 等于 ${lim}，一样大了不行！`, stageHtml: renderMaxFillAnimSVG(spec, 0) },
          {
            badge: '第 2 步 · 退 1',
            caption: `要小于 ${lim}，往回 <em>退 1 格</em>！`,
            speak: `因为左边要小于 ${lim}，所以要比 ${eqNum} 少 1。`,
            stageHtml: renderMaxFillAnimSVG(spec, 1),
            choice: {
              prompt: `比 ${eqNum} 少 1 是几？`,
              options: [
                { label: `${ans}`, ok: true },
                { label: `${eqNum + 1}`, ok: false },
              ],
              okMsg: `太机灵了！${eqNum} − 1 = ${ans} ✨`,
              wrongMsg: `往左退 1 格变小哦，不是变大～`,
            },
          },
          { badge: '第 3 步 · 验证', caption: `最大填 <em>${ans}</em>（${ans}+${a}=${ans + a}&lt;${lim}）`, speak: `填 ${ans} 刚好小于 ${lim}，所以最大能填 ${ans}！`, stageHtml: renderMaxFillAnimSVG(spec, 2) },
        ];
      }

      case 'voxel': {
        const { mode, count, need, total, used, ans, desc } = spec;
        if (mode === 'count') {
          return [
            { badge: '第 1 步', caption: '直接数容易漏掉 <em>压在底下的</em>！', speak: '上层积木下面，一定压着支撑块，直接数容易漏！', stageHtml: renderVoxelAnimSVG(spec, 0) },
            { badge: '第 2 步 · 分层', caption: `上层起飞！亮出红橙色 <em>「藏!」</em> 块`, speak: `把上层掀起来，看底下的红橙色隐藏块，${desc}，一共 ${count} 个！`, stageHtml: renderVoxelAnimSVG(spec, 1) },
          ];
        }
        if (mode === 'missing') {
          return [
            { badge: '第 1 步 · 拆层', caption: `先数已有 <em>${count}</em> 块（大正方体要 8 块）`, speak: `先分层数清，现在已经有 ${count} 块，拼满大正方体要 8 块。`, stageHtml: renderVoxelAnimSVG(spec, 1) },
            { badge: '第 2 步 · 补块', caption: `绿色缺块落位：<em>8 − ${count} = ${need}</em> 块！`, speak: `看绿色方块落进去补满，还需要 ${need} 块！`, stageHtml: renderVoxelAnimSVG(spec, 2) },
          ];
        }
        // wordsub
        return [
          { badge: '第 1 步 · 拆层', caption: `分层数清：堆物体用了 <em>${used}</em> 块`, speak: `先把积木分层拆开数，堆这个物体一共用了 ${used} 块。`, stageHtml: renderVoxelAnimSVG(spec, 1) },
          { badge: '第 2 步 · 算剩余', caption: `总共 ${total} 划掉 ${used} → 剩 <em>${ans}</em> 个`, speak: `原来有 ${total} 个，用掉 ${used} 个，还剩 ${ans} 个！`, stageHtml: renderVoxelAnimSVG(spec, 2) },
        ];
      }

      case 'gridpath': {
        const { refSym, targetSym, useReverse, reverseHint } = spec;
        const dirText = { down: '往下走 1 格', up: '往上走 1 格', left: '往左走 1 格', right: '往右走 1 格' }[spec.arrowDir] || '走 1 格';
        return [
          {
            badge: '第 1 步 · 找起点',
            caption: useReverse ? `反话正说：<em>${esc(reverseHint)}</em>` : `先找到参考图形 <em>${esc(refSym)}</em>`,
            speak: useReverse ? `${reverseHint}，先在九宫格里找到 ${refSym}。` : `先在九宫格里找到 ${refSym}。`,
            stageHtml: renderGridPathSVG(spec, 0),
          },
          { badge: '第 2 步 · 跟着走', caption: `从 ${esc(refSym)} 出发 <em>${dirText}</em>`, speak: `顺着橙色箭头，从 ${refSym} 出发${dirText}！`, stageHtml: renderGridPathSVG(spec, 1) },
          { badge: '第 3 步 · 放进去', caption: `绿色格子就是 <em>${esc(targetSym)}</em> 的家！`, speak: `回到题目，点这个绿色格子放上 ${targetSym} 就对啦！`, stageHtml: renderGridPathSVG(spec, 2) },
        ];
      }

      case 'solidfeat': {
        const m = spec.mode;
        const stepsMap = {
          fold4: [
            { badge: '第 1 步', caption: '数一数：虚线分出 <em>4 个长方形</em>', speak: '虚线把纸分成了 4 个平平的长方形侧面。', stageHtml: renderSolidFeatureSVG(spec, 0) },
            { badge: '第 2 步', caption: '折起 4 条直棱 → <em>长方体</em>！', speak: '沿着虚线一折，有 4 条直直的棱，围成竖立的长方体！', stageHtml: renderSolidFeatureSVG(spec, 1) },
          ],
          roll0: [
            { badge: '第 1 步', caption: '没有折痕 → <em>没有尖尖的棱</em>', speak: '纸上没有折痕，平滑卷起来就没有棱角。', stageHtml: renderSolidFeatureSVG(spec, 0) },
            { badge: '第 2 步', caption: '弯弯一圈、两头圆 → <em>圆柱</em>！', speak: '平滑卷成一圈，两头圆圆的，就是圆柱！', stageHtml: renderSolidFeatureSVG(spec, 1) },
          ],
          'stamp-circle': [
            { badge: '第 1 步', caption: '印图案必须有 <em>平平的底面</em>！', speak: '要想印出图形，底面一定要是平平的。', stageHtml: renderSolidFeatureSVG(spec, 0) },
            { badge: '第 2 步', caption: '<em>圆柱</em> 平底一按出圆，球会滚！', speak: '圆柱平平的圆底一按就印出圆形，球没平面印不出来哦！', stageHtml: renderSolidFeatureSVG(spec, 1) },
          ],
          stable: [
            { badge: '第 1 步', caption: '看看谁在下面会 <em>咕噜噜滚</em>？', speak: '先看最底下的积木，谁圆圆的容易滚？', stageHtml: renderSolidFeatureSVG(spec, 0) },
            { badge: '第 2 步', caption: '<em>平面贴平面</em> 才最稳不倒！', speak: '球和横放圆柱都会滚走，只有长方体平面贴平面最稳！', stageHtml: renderSolidFeatureSVG(spec, 1) },
          ],
        };
        return stepsMap[m] || stepsMap.stable;
      }

      case 'spotlight': {
        const { name, targetName, ans } = spec;
        return [
          { badge: '第 1 步', caption: `先看整幅「${esc(name)}」，找 <em>${esc(targetName)}</em>`, speak: `我们在${name}里，只找${targetName}。`, stageHtml: renderSpotlightPicSVG(spec, 0) },
          { badge: '第 2 步 · 探照灯', caption: `亮灯逐个数：一共 <em>${ans}</em> 个${esc(targetName)}！`, speak: `把别的图形变暗，跟着红点一起数，一共有 ${ans} 个${targetName}！`, stageHtml: renderSpotlightPicSVG(spec, 1) },
        ];
      }

      case 'seq': {
        const { unit, names, ansType, ask2nd } = spec;
        return [
          { badge: '第 1 步', caption: '别一个一个瞎猜，先找 <em>重复的一组</em>', speak: '找规律的小秘籍，就是先把重复出现的一组框起来。', stageHtml: renderSeqAnimHTML(spec, 0) },
          { badge: '第 2 步 · 框分组', caption: `每 <em>${unit.length} 个</em> 一组（${unit.map((t) => names[t]).join('·')}）`, speak: `每 ${unit.length} 个为一组不断重复。`, stageHtml: renderSeqAnimHTML(spec, 1) },
          { badge: '第 3 步 · 接下去', caption: `${ask2nd ? '往后第 2 个' : '下一个'}正好是 <em>${esc(names[ansType])}</em>！`, speak: `按每组的顺序接着往下摆，答案是 ${names[ansType]}！`, stageHtml: renderSeqAnimHTML(spec, 2) },
        ];
      }

      case 'eqbar': {
        const { isRemainMode, askMost, winner } = spec;
        return [
          { badge: '第 1 步', caption: '画出 3 根 <em>一样长</em> 的条条', speak: '三人分到同样多，先想象 3 根一样长的条条。', stageHtml: renderEqualBarAnimSVG(spec, 0) },
          {
            badge: '第 2 步 · 比长短',
            caption: isRemainMode
              ? `剩得越${askMost ? '少' : '多'} → 吃得越${askMost ? '多' : '少'} → <em>${esc(winner)}</em>`
              : `吃得越${askMost ? '少' : '多'} → 绿条剩越${askMost ? '长' : '短'} → <em>${esc(winner)}</em>`,
            speak: isRemainMode
              ? `原本同样多，剩下的越${askMost ? '少' : '多'}吃得越${askMost ? '多' : '少'}，所以是 ${winner}！`
              : `原本同样多，吃得越${askMost ? '少' : '多'}，绿色剩下的越${askMost ? '长' : '短'}，所以是 ${winner}！`,
            stageHtml: renderEqualBarAnimSVG(spec, 1),
          },
        ];
      }

      case 'scale': {
        const { items, askLight, ans } = spec;
        return [
          { badge: '第 1 步 · 左天平', caption: `沉下去更重：<em>${esc(items[0])} &gt; ${esc(items[1])}</em>`, speak: `看左边跷跷板，${items[0]} 沉下去，所以 ${items[0]} 比 ${items[1]} 重。`, stageHtml: renderScaleAnimSVG(spec, 0) },
          { badge: '第 2 步 · 右天平', caption: `沉下去更重：<em>${esc(items[1])} &gt; ${esc(items[2])}</em>`, speak: `看右边跷跷板，${items[1]} 比 ${items[2]} 重。`, stageHtml: renderScaleAnimSVG(spec, 1) },
          { badge: '第 3 步 · 排排队', caption: `最${askLight ? '轻' : '重'}的是 <em>${esc(ans)}</em> ✨`, speak: `排排队，${items[0]} 最重，${items[2]} 最轻，所以选 ${ans}！`, stageHtml: renderScaleAnimSVG(spec, 2) },
        ];
      }

      case 'dotpat': {
        const { ans, rule } = spec;
        return [
          { badge: '第 1 步', caption: '先数前 3 幅图，各有几个黑点？', speak: '先数一数前面三幅图分别有几个黑点。', stageHtml: renderDotPatAnimHTML(spec, 0) },
          { badge: '第 2 步 · 找跳数', caption: '看看每次 <em>多了几个点</em>？', speak: '算一算每一幅比前一幅多了几个黑点。', stageHtml: renderDotPatAnimHTML(spec, 1) },
          { badge: '第 3 步 · 揭晓', caption: `按规律往下加 → 一共 <em>${ans}</em> 个点！`, speak: rule, stageHtml: renderDotPatAnimHTML(spec, 2) },
        ];
      }

      case 'brace': {
        const { mode, left, right, total } = spec;
        const isPart = mode === 'find-part';
        return [
          {
            badge: '第 1 步 · 找问号',
            caption: isPart ? '问号在 <em>上面</em>（求部分）→ 用 <em>减法</em>' : '问号在 <em>下面</em>（求一共）→ 用 <em>加法</em>',
            speak: isPart ? '记住大括号口诀：问号在上面求部分，用减法！' : '记住大括号口诀：问号在下面求一共，用加法！',
            stageHtml: renderBraceAnimSVG(spec, 0),
            choice: {
              prompt: '这道题应该用加法还是减法？',
              options: [
                { label: '➕ 加法（合起来）', ok: !isPart },
                { label: '➖ 减法（求部分）', ok: isPart },
              ],
              okMsg: isPart ? '答对啦！知道一共求部分用减法 ✨' : '答对啦！求一共合起来用加法 ✨',
              wrongMsg: isPart ? '看问号藏在上面，总共已经知道啦，要减掉右边哦～' : '看问号在大括号最下面，要把左右合起来哦～',
            },
          },
          {
            badge: '第 2 步 · 列算式',
            caption: isPart ? `<em>${total} − ${right} = ${left}</em> ✨` : `<em>${left} + ${right} = ${total}</em> ✨`,
            speak: isPart ? `一共 ${total} 减去右边 ${right}，等于 ${left}！` : `左边 ${left} 加上右边 ${right}，等于 ${total}！`,
            stageHtml: renderBraceAnimSVG(spec, 2),
          },
        ];
      }

      case 'threeeq': {
        const { a, b, sum } = spec;
        return [
          { badge: '第 1 步 · 去重', caption: `${a}+${b} 和 ${b}+${a} 意思一样，<em>只写 1 道加</em>`, speak: `两道加法意思完全一样，一图三式只写 1 道加法。`, stageHtml: renderThreeEqAnimSVG(spec, 0) },
          { badge: '第 2 步 · 凑 3 式', caption: `1 加 + 2 减：<em>${sum}−${a}=${b}</em>、<em>${sum}−${b}=${a}</em>`, speak: `配上两道减法：${sum} 减 ${a} 等于 ${b}，和 ${sum} 减 ${b} 等于 ${a}！`, stageHtml: renderThreeEqAnimSVG(spec, 1) },
        ];
      }

      case 'queue': {
        const { mode, a, b, kid, ans } = spec;
        if (mode === 'front-back') {
          return [
            { badge: '第 1 步', caption: `前面 <em>${a}</em> 人，后面 <em>${b}</em> 人`, speak: `先画出前面的 ${a} 人和后面的 ${b} 人。`, stageHtml: renderQueueAnimSVG(spec, 0) },
            {
              badge: '第 2 步 · 别漏自己',
              caption: `中间还有 <em>${esc(kid)} 自己 (+1)</em>！`,
              speak: `千万别忘了把中间的 ${kid} 自己也加上！`,
              stageHtml: renderQueueAnimSVG(spec, 1),
              choice: {
                prompt: `算全队人数，要怎么处理${kid}自己？`,
                options: [
                  { label: '➕ 加上自己 (+1)', ok: true },
                  { label: '➖ 减掉自己 (−1)', ok: false },
                ],
                okMsg: '完全正确！前面和后面都没数到自己，要 +1 ✨',
                wrongMsg: '前面和后面都没算自己，漏掉啦要加上哦～',
              },
            },
            { badge: '第 3 步', caption: `<em>${a} + ${b} + 1 = ${ans}</em> 人 ✨`, speak: `${a} 加 ${b} 再加 1，一共 ${ans} 人！`, stageHtml: renderQueueAnimSVG(spec, 2) },
          ];
        }
        if (mode === 'overlap') {
          return [
            { badge: '第 1 步', caption: `从前数到 ${esc(kid)} 有 <em>${a}</em> 人`, speak: `从前数到 ${kid}，一共数了 ${a} 个人。`, stageHtml: renderQueueAnimSVG(spec, 0) },
            { badge: '第 2 步 · 找重复', caption: `从后又数一遍，<em>${esc(kid)} 重算了!</em>`, speak: `从后往前数又把 ${kid} 数了一次，重算了！`, stageHtml: renderQueueAnimSVG(spec, 1) },
            { badge: '第 3 步 · 减 1', caption: `去掉多算的 1 次：<em>${a}+${b}−1 = ${ans}</em>`, speak: `去掉重算的 1 次，${a} 加 ${b} 减 1 等于 ${ans} 人！`, stageHtml: renderQueueAnimSVG(spec, 2) },
          ];
        }
        // between
        return [
          { badge: '第 1 步 · 划两头', caption: `「之间」<em>不算</em> 第 ${a} 和第 ${b} 两头！`, speak: `求他们之间有几人，两头这两个人都不算。`, stageHtml: renderQueueAnimSVG(spec, 0) },
          { badge: '第 2 步 · 数中间', caption: `跟着绿球数中间：正好 <em>${ans}</em> 名！`, speak: `数一数中间夹着的小朋友，正好有 ${ans} 名。`, stageHtml: renderQueueAnimSVG(spec, 1) },
          { badge: '第 3 步 · 算式', caption: `减两头：<em>${b} − ${a} − 1 = ${ans}</em> 名 ✨`, speak: `用算式就是 ${b} 减 ${a} 再减 1，等于 ${ans} 名！`, stageHtml: renderQueueAnimSVG(spec, 2) },
        ];
      }

      case 'move-or-rev': {
        if (spec.mode === 'move') {
          const { n1, n2, big, small, give } = spec;
          const extra = big - small;
          return [
            { badge: '第 1 步 · 找多出', caption: `${esc(n1)} 比 ${esc(n2)} 多出 <em>${extra}</em> 颗`, speak: `先对齐看看，${n1} 比 ${n2} 多出 ${extra} 颗糖。`, stageHtml: renderMoveToEqualSVG(spec, 0) },
            {
              badge: '第 2 步 · 分一半',
              caption: `多出的 ${extra} 颗不能全给，要 <em>分一半</em>！`,
              speak: `多出的 ${extra} 颗如果全给就反超啦，要对半分一半！`,
              stageHtml: renderMoveToEqualSVG(spec, 1),
              choice: {
                prompt: `多出 ${extra} 颗，分一半给对方是几颗？`,
                options: [
                  { label: `${give} 颗`, ok: true },
                  { label: `${extra} 颗`, ok: false },
                ],
                okMsg: `太棒了！快看 ${give} 颗糖飞下去齐平 ✨`,
                wrongMsg: `全给 ${extra} 颗就变成下面更多啦，分一半哦～`,
              },
            },
            { badge: '第 3 步 · 飞去齐平', caption: `飞给 ${esc(n2)} <em>${give}</em> 颗，两人都是 ${small + give} 颗！`, speak: `把多出的一半 ${give} 颗飞过去，两人就同样多啦！`, stageHtml: renderMoveToEqualSVG(spec, 2) },
          ];
        }
        // reverse
        const { gave, left, orig } = spec;
        return [
          { badge: '第 1 步', caption: `分成两段：送走 <em>${gave}</em> + 还剩 <em>${left}</em>`, speak: `原来的贴纸分成了两部分：送走的 ${gave} 张，和还剩的 ${left} 张。`, stageHtml: renderReverseMergeSVG(spec, 0) },
          { badge: '第 2 步 · 合起来', caption: `求「原来」要合起来：<em>${gave} + ${left} = ${orig}</em>`, speak: `求原来有多少，把两部分合起来用加法，${gave} 加 ${left} 等于 ${orig} 张！`, stageHtml: renderReverseMergeSVG(spec, 1) },
        ];
      }

      default:
        return [{
          badge: '💡 思路',
          caption: esc((q.coachTitle || '').slice(0, 18)),
          speak: q.coachText || '',
          stageHtml: q.coachVisualHtml || q.visualHtml || '<div class="cs-ai-hero-emo cs-hero-jump">💡</div>',
        }];
    }
  }

  /**
   * 将 Gemini 4 返回的「3 步分镜 JSON」渲染进同一套动画小剧场！
   */
  function buildAiStoryboardSteps(res, q) {
    const themeEmojiMap = { dino: '🦕', lego: '🧱', space: '🚀', cat: '🐱' };
    const themeEmoji = (res && res.theme_emoji) || themeEmojiMap[(res && res.theme) || 'lego'] || '🦄';
    const baseSteps = q ? buildSteps(q) : [];
    const rawSteps = Array.isArray(res && res.steps) && res.steps.length > 0 ? res.steps : null;

    if (rawSteps) {
      return rawSteps.slice(0, 4).map((st, idx) => {
        const fb = baseSteps[Math.min(idx, Math.max(0, baseSteps.length - 1))];
        const caption = String(st.caption || '').trim() || String(st.speak || '').slice(0, 18);
        const speak = String(st.speak || st.caption || '').trim();
        return {
          badge: String(st.badge || `第 ${idx + 1} 步`),
          caption: esc(caption),
          speak,
          stageHtml: renderAiStorySceneHTML(st, fb ? fb.stageHtml : '', themeEmoji),
        };
      });
    }

    // 兼容旧格式（仅返回 reply 文本时，按句切成 2~3 步配动画图）
    const chunks = (Array.isArray(res && res.tts_chunks) && res.tts_chunks.length > 0)
      ? res.tts_chunks.slice(0, 3)
      : String((res && res.reply) || (q && q.coachText) || '').split(/[。！？!?]+/).map((s) => s.trim()).filter(Boolean).slice(0, 3);
    return (chunks.length ? chunks : ['慢慢想，你一定可以的！']).map((txt, idx) => {
      const fb = baseSteps[Math.min(idx, Math.max(0, baseSteps.length - 1))];
      return {
        badge: `第 ${idx + 1} 步`,
        caption: esc(txt.length > 22 ? `${txt.slice(0, 21)}…` : txt),
        speak: txt,
        stageHtml: renderAiStorySceneHTML({ badge: `第 ${idx + 1} 步` }, fb ? fb.stageHtml : '', themeEmoji),
      };
    });
  }

  global.CoachStage = {
    buildSteps,
    buildAiStoryboardSteps,
    escapeHtml: esc,
  };
})(window);
