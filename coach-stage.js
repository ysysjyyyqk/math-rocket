/* ==========================================================================
   coach-stage.js — 小学低年级「三级温柔扶梯 · 参数化动画白板」引擎
   覆盖全平台两大核心场景：
   1. 综合思维 18 种题型（7 套通用动态教具）：
      - 第 1 级（tier 1）：只给拆解/看图动效，绝不剧透最终答案！
      - 第 2 级（tier 2，「🤔 还是不会」）：降维手把手微互动 + 配合主界面「🪄 划掉 2 个错项」
      - 第 3 级（tier 3，「👀 告诉我答案」）：温柔揭晓完整动画 + 趁热打铁再练 1 道同款
   2. 算术口算 12 大关卡（纯图形色块动画，去大人长句术语）：
      - 第 1 级：凑十点子飞移 / 破十块划掉 / 竖式对齐高亮 / 部分整体条（不剧透答案）
      - 第 2 级（「🤔 还是不会」）：拆成 2 选 1 小步互动，或 10 以内「👆 点一点数小星星」托底
      - 第 3 级（「👀 告诉我答案」）：温柔揭晓 + 回去亲手按出来 + 自动插入 1 道趁热同款题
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

  /* ==================== 综合教具 1：排队 / 最大能填几（反例退 1） ==================== */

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
        // 前两步不标总编号，防止直接看到最后一个数字剧透答案！
        const dotTxt = isHero ? '★' : (stepIdx >= 2 ? String(i + 1) : (isFront ? String(i + 1) : String(i - a)));
        nodes.push(`
          <g class="${cls}" style="--d:${delay}">
            ${isHero && stepIdx >= 1 ? `<circle cx="${cx}" cy="64" r="16" fill="#fef3c7" class="cs-pulse-ring"/>` : ''}
            <circle cx="${cx}" cy="64" r="${isHero ? 11 : 9}" fill="${fill}" stroke="#fff" stroke-width="1.8"/>
            <text x="${cx}" y="68" text-anchor="middle" fill="#fff" font-size="${isHero ? 11 : 9.5}" font-weight="800">${dotTxt}</text>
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
        ? `<g class="cs-pop" style="--d:0.2s"><rect x="64" y="4" width="192" height="26" rx="13" fill="#ecfdf5" stroke="#10b981" stroke-width="1.8"/><text x="160" y="21.5" text-anchor="middle" fill="#047857" font-size="13.5" font-weight="900">${a} + ${b} + 1 = ${a + b + 1} 人</text></g>`
        : (stepIdx === 1 ? `<g class="cs-pop"><rect x="74" y="4" width="172" height="24" rx="12" fill="#fff7ed" stroke="#fb923c" stroke-width="1.6"/><text x="160" y="20" text-anchor="middle" fill="#c2410c" font-size="12.5" font-weight="900">${a} + ${b} + 1 = ?</text></g>` : '');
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
        const dotTxt = isHero ? '★' : (stepIdx >= 2 ? String(i + 1) : '•');
        nodes.push(`
          <g class="cs-node ${isHero && stepIdx >= 1 ? 'cs-hero-jump' : 'cs-pop'}" style="--d:${(i * 0.05).toFixed(2)}s">
            <circle cx="${cx}" cy="66" r="${isHero ? 11 : 8.5}" fill="${fill}" stroke="#fff" stroke-width="1.8"/>
            <text x="${cx}" y="70" text-anchor="middle" fill="#fff" font-size="${isHero ? 11 : 9}" font-weight="800">${dotTxt}</text>
          </g>
        `);
      }
      const arcFront = `<path d="M${startX - 8},48 Q${(startX + heroX) / 2},24 ${heroX + 8},48" fill="none" stroke="#2563eb" stroke-width="2.4" class="cs-draw"/>
        <text x="${(startX + heroX) / 2}" y="22" text-anchor="middle" fill="#1d4ed8" font-size="11" font-weight="800">从前数 ${a} 人</text>`;
      const arcBack = `<path d="M${heroX - 8},84 Q${(heroX + endX) / 2},106 ${endX + 8},84" fill="none" stroke="#ea580c" stroke-width="2.4" class="cs-draw" style="--d:0.2s"/>
        <text x="${(heroX + endX) / 2}" y="114" text-anchor="middle" fill="#c2410c" font-size="11" font-weight="800">从后数 ${b} 人</text>`;
      const dupBadge = stepIdx === 0
        ? `<g class="cs-shake"><rect x="${Math.max(8, heroX - 44)}" y="34" width="88" height="20" rx="10" fill="#fef2f2" stroke="#ef4444" stroke-width="1.5"/><text x="${heroX}" y="48" text-anchor="middle" fill="#b91c1c" font-size="10.5" font-weight="900">${kName}数了2次!</text></g>`
        : '';
      const ghostFly = stepIdx >= 1
        ? `<g class="cs-ghost-fly"><circle cx="${heroX}" cy="66" r="10" fill="#fecaca" stroke="#ef4444" stroke-width="1.8" stroke-dasharray="3 2"/><text x="${heroX}" y="70" text-anchor="middle" fill="#b91c1c" font-size="10" font-weight="900">−1</text></g>
           <g class="cs-pop" style="--d:0.25s"><rect x="64" y="96" width="192" height="24" rx="12" fill="${stepIdx >= 2 ? '#ecfdf5' : '#fff7ed'}" stroke="${stepIdx >= 2 ? '#10b981' : '#fb923c'}" stroke-width="1.8"/><text x="160" y="112" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#c2410c'}" font-size="13" font-weight="900">${stepIdx >= 2 ? `${a} + ${b} − 1 = ${total} 人` : `${a} + ${b} − 1 = ?`}</text></g>`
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
      const cls = isEdge ? 'cs-node cs-dim-half' : (stepIdx >= 1 ? 'cs-node cs-hero-jump' : 'cs-node cs-pop');
      nodes.push(`
        <g class="${cls}" style="--d:${isEdge ? '0s' : `${((midIdx - 1) * 0.16).toFixed(2)}s`}">
          <circle cx="${cx}" cy="64" r="${isEdge ? 10 : 12}" fill="${fill}" stroke="#fff" stroke-width="2"/>
          <text x="${cx}" y="68" text-anchor="middle" fill="${isEdge ? '#475569' : '#fff'}" font-size="10.5" font-weight="800">${num}</text>
          ${isEdge ? `<path d="M${cx - 8},56 L${cx + 8},72 M${cx + 8},56 L${cx - 8},72" stroke="#ef4444" stroke-width="2.2" stroke-linecap="round"/><text x="${cx}" y="90" text-anchor="middle" fill="#dc2626" font-size="10" font-weight="800">不算</text>` : ''}
          ${!isEdge && stepIdx >= 1 ? `<text x="${cx}" y="42" text-anchor="middle" fill="#047857" font-size="11" font-weight="900">${stepIdx >= 2 ? ('①②③④⑤⑥⑦⑧'[midIdx - 1] || String(midIdx)) : '★'}</text>` : ''}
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
        <text x="160" y="96" text-anchor="middle" fill="#b91c1c" font-size="13" font-weight="800">填 ${eqNum} 就一样大啦，要比 ${eqNum} 小一点！</text>
      </svg>`;
    }

    if (stepIdx === 1) {
      // 第 2 级不提前剧透 ans，用 "?" 等孩子点出微互动再揭晓！
      const labels = [Math.max(0, ans - 1), '?', eqNum, eqNum + 1];
      const xs = [64, 128, 192, 256];
      return `<svg class="cs-svg" viewBox="0 0 320 116" aria-hidden="true">
        <line x1="36" y1="74" x2="284" y2="74" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/>
        ${labels.map((v, i) => `
          <g class="${i === 1 ? 'cs-hero-jump' : ''}">
            <circle cx="${xs[i]}" cy="74" r="${i === 1 ? 16 : 13}" fill="${i === 1 ? '#10b981' : (i === 2 ? '#fecaca' : '#f1f5f9')}" stroke="${i === 1 ? '#047857' : (i === 2 ? '#ef4444' : '#94a3b8')}" stroke-width="2"/>
            <text x="${xs[i]}" y="79" text-anchor="middle" fill="${i === 1 ? '#fff' : '#1e293b'}" font-size="14" font-weight="900">${v}</text>
          </g>
        `).join('')}
        <path d="M192,56 Q160,18 132,52" fill="none" stroke="#ea580c" stroke-width="3" stroke-linecap="round" class="cs-draw"/>
        <polygon points="128,55 139,53 132,44" fill="#ea580c" class="cs-pop" style="--d:0.35s"/>
        <rect x="138" y="10" width="44" height="22" rx="11" fill="#fff7ed" stroke="#f97316" stroke-width="1.8" class="cs-pop" style="--d:0.2s"/>
        <text x="160" y="25" text-anchor="middle" fill="#c2410c" font-size="12.5" font-weight="900">− 1</text>
      </svg>`;
    }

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

  /* ==================== 综合教具 2：对应消去 / 移多补少飞移 / 逆向合并条 ==================== */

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
      const cls = isExtra && stepIdx >= 1 ? 'cs-hero-jump' : 'cs-pop';
      topItems.push(`<circle cx="${cx}" cy="34" r="8.5" fill="${isExtra && stepIdx >= 1 ? '#f97316' : '#3b82f6'}" stroke="#fff" stroke-width="1.5" class="${cls}" style="--d:${(i * 0.05).toFixed(2)}s"/>`);
    }
    for (let i = 0; i < b; i++) {
      const cx = sx + i * gap;
      const isExtra = i >= minC;
      const cls = isExtra && stepIdx >= 1 ? 'cs-hero-jump' : 'cs-pop';
      botItems.push(`<circle cx="${cx}" cy="84" r="8.5" fill="${isExtra && stepIdx >= 1 ? '#f97316' : '#10b981'}" stroke="#fff" stroke-width="1.5" class="${cls}" style="--d:${(i * 0.05).toFixed(2)}s"/>`);
    }
    for (let i = 0; i < minC; i++) {
      const cx = sx + i * gap;
      lines.push(`<line x1="${cx}" y1="44" x2="${cx}" y2="74" stroke="#94a3b8" stroke-width="1.8" stroke-dasharray="3 3" class="cs-draw" style="--d:${(i * 0.07).toFixed(2)}s"/>`);
    }
    let extraBox = '';
    if (stepIdx >= 1) {
      const exX = sx + minC * gap - 13;
      const exW = (maxC - minC - 1) * gap + 26;
      const exY = a > b ? 20 : 70;
      const boxLbl = stepIdx >= 2 ? `多出 ${diffVal} 个` : '数一数多出几个？';
      extraBox = `<rect x="${exX}" y="${exY}" width="${exW}" height="28" rx="14" fill="none" stroke="#ea580c" stroke-width="2.2" stroke-dasharray="5 3" class="cs-pop"/>
        <text x="${exX + exW / 2}" y="${a > b ? 14 : 112}" text-anchor="middle" fill="#c2410c" font-size="11.5" font-weight="900">${boxLbl}</text>`;
    }
    return `<svg class="cs-svg" viewBox="0 0 320 118" aria-hidden="true">
      <text x="14" y="38" fill="#1e3a8a" font-size="12" font-weight="800">${esc(topName)}(${a})</text>
      <text x="14" y="88" fill="#065f46" font-size="12" font-weight="800">${esc(botName)}(${b})</text>
      ${lines.join('')}${topItems.join('')}${botItems.join('')}${extraBox}
    </svg>`;
  }

  function renderMoveToEqualSVG(spec, stepIdx) {
    const { n1, n2, big, small, give } = spec;
    const extra = big - small;
    const gap = Math.min(20, Math.floor(228 / Math.max(big, 1)));
    const sx = 64;
    const target = small + give;
    const items = [];

    for (let i = 0; i < small; i++) {
      items.push(`<circle cx="${sx + i * gap}" cy="86" r="7.5" fill="#10b981" stroke="#fff" stroke-width="1.4"/>`);
    }
    for (let i = 0; i < small; i++) {
      items.push(`<circle cx="${sx + i * gap}" cy="34" r="7.5" fill="#3b82f6" stroke="#fff" stroke-width="1.4"/>`);
    }
    const divX = sx + small * gap - gap / 2;
    items.push(`<line x1="${divX}" y1="16" x2="${divX}" y2="102" stroke="#94a3b8" stroke-width="1.8" stroke-dasharray="4 3"/>`);

    for (let i = 0; i < give; i++) {
      const cx = sx + (small + i) * gap;
      items.push(`<circle cx="${cx}" cy="34" r="7.5" fill="#f59e0b" stroke="#fff" stroke-width="1.4" class="${stepIdx >= 1 ? 'cs-pop' : ''}"/>`);
    }

    for (let i = 0; i < give; i++) {
      const fromX = sx + (small + give + i) * gap;
      const toX = sx + (small + i) * gap;
      const dx = toX - fromX;
      const dy = 86 - 34;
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
          <rect x="64" y="6" width="192" height="24" rx="12" fill="${stepIdx >= 2 ? '#ecfdf5' : '#eff6ff'}" stroke="${stepIdx >= 2 ? '#10b981' : '#3b82f6'}" stroke-width="1.8"/>
          <text x="160" y="22.5" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#1d4ed8'}" font-size="13" font-weight="900">${stepIdx >= 2 ? `原来 = ${gave} + ${left} = ${orig} 张` : `原来 = ${gave} + ${left} = ?`}</text>
        </g>
      ` : `<text x="160" y="24" text-anchor="middle" fill="#475569" font-size="12.5" font-weight="800">原来的贴纸分成了这两段</text>`}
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
      const isWin = name === winner && stepIdx >= 2;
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

  /* ==================== 综合教具 3：3D 积木分层起飞 + 幽灵补块落下 ==================== */

  function renderVoxelAnimSVG(spec, stepIdx) {
    const { mode, voxels, total, used, ans } = spec;
    const unit = 19;
    const dx = unit * 0.92;
    const dy = unit * 0.48;
    const dz = unit * 0.98;

    if (mode === 'wordsub' && stepIdx >= 1) {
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
      const headerTxt = stepIdx >= 2 ? `还剩 ${total} − ${used} = ${ans} 个` : `划掉用了的 ${used} 个：${total} − ${used} = ?`;
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <rect x="44" y="4" width="232" height="24" rx="12" fill="${stepIdx >= 2 ? '#ecfdf5' : '#fff7ed'}" stroke="${stepIdx >= 2 ? '#10b981' : '#fb923c'}" stroke-width="1.8"/>
        <text x="160" y="20.5" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#c2410c'}" font-size="12.5" font-weight="900">${headerTxt}</text>
        ${boxes.join('')}
      </svg>`;
    }

    const explode = true;
    const showMissingGhosts = mode === 'missing' && stepIdx >= 1;
    const showLayerLabels = (mode === 'count' && stepIdx >= 1) || (mode !== 'count' && stepIdx >= 2);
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
    const extraRight = showLayerLabels ? 82 : 0;
    const w = Math.ceil(maxX - minX + pad * 2 + extraRight);
    const h = Math.ceil(maxY - minY + pad * 2);
    const ox = -minX + pad;
    const oy = -minY + pad;
    const fmt = (pts) => pts.map(([px, py]) => `${(px + ox).toFixed(1)},${(py + oy).toFixed(1)}`).join(' ');

    let ghostIdx = 0;
    const body = polys.map((cp) => {
      if (cp.ghost) {
        const idxNow = ++ghostIdx;
        const d = ((idxNow - 1) * 0.22).toFixed(2);
        return `<g class="cs-ghost-drop" style="--d:${d}s">
          <polygon points="${fmt(cp.top)}" fill="#bbf7d0" fill-opacity="0.72" stroke="#059669" stroke-width="1.6" stroke-dasharray="4 2"/>
          <polygon points="${fmt(cp.left)}" fill="#86efac" fill-opacity="0.65" stroke="#059669" stroke-width="1.5" stroke-dasharray="4 2"/>
          <polygon points="${fmt(cp.right)}" fill="#4ade80" fill-opacity="0.65" stroke="#059669" stroke-width="1.5" stroke-dasharray="4 2"/>
          <text x="${(cp.center.px + ox).toFixed(1)}" y="${(cp.center.py + oy + 4).toFixed(1)}" text-anchor="middle" fill="#065f46" font-size="11" font-weight="900">${stepIdx >= 2 ? `+${idxNow}` : '?'}</text>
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
    if (showLayerLabels) {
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

  /* ==================== 综合教具 4：规律分组节拍器 & 点阵跳跃 ==================== */

  function renderSeqAnimHTML(spec, stepIdx) {
    const svg = global.ExamSvg;
    const { seq, unit, ansType, ask2nd } = spec;
    const groups = [];
    for (let g = 0; g < Math.ceil(seq.length / unit.length); g++) {
      const slice = seq.slice(g * unit.length, (g + 1) * unit.length);
      groups.push(`
        <span class="cs-seq-grp is-boxed cs-pop" style="--d:${(g * 0.2).toFixed(2)}s">
          <small class="cs-grp-idx">第${g + 1}组</small>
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
    const jumps = diffs.map((d, i) => `
      <span class="cs-jump-pill ${i === 2 && stepIdx === 0 ? 'cs-dim-soft' : 'cs-pop'}" style="--d:${(i * 0.18).toFixed(2)}s">
        ${arr[i]} <b>+${d}</b> → ${i === 2 && stepIdx < 2 ? '?' : arr[i + 1]}
      </span>
    `).join('');
    return `<div class="cs-dot-wrap">${baseSvg}<div class="cs-jump-row">${jumps}</div></div>`;
  }

  /* ==================== 综合教具 5：拼图探照灯 / 九宫格路径 / 立体特征 ==================== */

  function renderSpotlightPicSVG(spec, stepIdx) {
    const { theme, targetKey } = spec;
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
      if (isHit) {
        hitNum += 1;
        const d = ((hitNum - 1) * 0.24).toFixed(2);
        shapes.push(`<g class="cs-spot-hit" style="--d:${d}s">${it.tag}</g>`);
        if (stepIdx >= 1) {
          badges.push(`<g class="cs-pop" style="--d:${d}s">
            <circle cx="${it.cx}" cy="${it.cy}" r="8.5" fill="#dc2626" stroke="#fff" stroke-width="1.6"/>
            <text x="${it.cx}" y="${it.cy + 3.5}" text-anchor="middle" fill="#fff" font-size="10" font-weight="900">${stepIdx >= 2 ? hitNum : '★'}</text>
          </g>`);
        }
      } else {
        shapes.push(`<g class="cs-spot-dim">${it.tag}</g>`);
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
        const sym = given[key] || (isTarget ? (stepIdx >= 2 ? targetSym : '?') : '');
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
        <span class="cs-flow-arrow cs-pop">➔ 4个平面</span>
        <div class="${stepIdx >= 2 ? 'cs-hero-jump' : 'cs-dim-soft'}">${stepIdx >= 2 ? svg.renderSolidSVG('cuboid-v', 56) : '<span class="cs-seq-q">?</span>'}</div>
      </div>`;
    }
    if (mode === 'roll0') {
      return `<div class="cs-dual-stage">
        <div class="${stepIdx === 0 ? 'cs-pop' : 'cs-dim-half'}">${svg.renderPaperFoldDiagram('roll0')}</div>
        <span class="cs-flow-arrow cs-pop">➔ 弯弯一圈</span>
        <div class="${stepIdx >= 2 ? 'cs-hero-jump' : 'cs-dim-soft'}">${stepIdx >= 2 ? svg.renderSolidSVG('cylinder-v', 56) : '<span class="cs-seq-q">?</span>'}</div>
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
        ${stepIdx >= 1 ? `<ellipse cx="98" cy="91" rx="20" ry="5.5" fill="none" stroke="#dc2626" stroke-width="2.6" class="cs-pop" style="--d:0.35s"/>` : ''}
        ${stepIdx >= 2 ? `<text x="98" y="109" text-anchor="middle" fill="#047857" font-size="11" font-weight="900">✓ 圆柱平底印出圆!</text>` : ''}
        <g class="${stepIdx >= 1 ? 'cs-roll-away' : ''}">
          <circle cx="206" cy="54" r="22" fill="#fed7aa" stroke="#ea580c" stroke-width="1.8"/>
          <text x="206" y="59" text-anchor="middle" fill="#9a3412" font-size="12" font-weight="900">球</text>
        </g>
        <text x="206" y="109" text-anchor="middle" fill="#dc2626" font-size="11" font-weight="800">✗ 没平面乱滚</text>
      </svg>`;
    }
    return `<div class="cs-dual-stage">
      <div class="cs-stab-card ${stepIdx >= 1 ? 'is-bad cs-shake' : ''}">${svg.renderStackStabilitySVG('sphere-bottom')}<small>✗ 球会滚</small></div>
      <div class="cs-stab-card ${stepIdx >= 1 ? 'is-bad cs-shake' : ''}" style="--d:0.12s">${svg.renderStackStabilitySVG('cyl-roll')}<small>✗ 横圆柱滚</small></div>
      <div class="cs-stab-card ${stepIdx >= 2 ? 'is-good cs-hero-jump' : ''}" style="--d:0.25s">${svg.renderStackStabilitySVG('stable')}<small>${stepIdx >= 2 ? '✓ 平面最稳' : '看底部'}</small></div>
    </div>`;
  }

  /* ==================== 综合教具 6：钟面转动 / 计数器占位 / 大括号 / 一图三式 ==================== */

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
      <g transform="rotate(${minAngle} 64 64)" class="${stepIdx === 0 ? 'cs-pulse-hand' : 'cs-dim-half'}">
        <line x1="64" y1="64" x2="64" y2="26" stroke="#2563eb" stroke-width="3.4" stroke-linecap="round"/>
      </g>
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
        : `<g class="cs-hero-jump"><circle cx="196" cy="56" r="16" fill="#fef3c7" stroke="#f59e0b" stroke-width="2.2" stroke-dasharray="4 2"/><text x="196" y="62" text-anchor="middle" fill="#b45309" font-size="18" font-weight="900">0</text></g>`;
      return `<svg class="cs-svg" viewBox="0 0 292 118" aria-hidden="true">
        <line x1="96" y1="16" x2="96" y2="84" stroke="#64748b" stroke-width="3" stroke-linecap="round"/>
        <line x1="196" y1="16" x2="196" y2="84" stroke="#64748b" stroke-width="3" stroke-linecap="round"/>
        <rect x="46" y="84" width="200" height="24" rx="8" fill="#f1f5f9" stroke="#94a3b8" stroke-width="1.8"/>
        <text x="96" y="100" text-anchor="middle" fill="#c2410c" font-size="12.5" font-weight="900">十位: ${tens}</text>
        <text x="196" y="100" text-anchor="middle" fill="#1d4ed8" font-size="12.5" font-weight="900">个位: ${stepIdx >= 1 ? ones : '?'}</text>
        ${tensBeads}${onesBeads}
        ${stepIdx >= 2 ? `<g class="cs-pop"><rect x="116" y="4" width="60" height="26" rx="13" fill="#10b981"/><text x="146" y="22" text-anchor="middle" fill="#fff" font-size="16" font-weight="900">${n}</text></g>` : ''}
      </svg>`;
    }
    return `<svg class="cs-svg" viewBox="0 0 300 112" aria-hidden="true">
      <g class="${stepIdx === 0 ? 'cs-hero-jump' : ''}">
        <rect x="38" y="24" width="54" height="58" rx="10" fill="#ffedd5" stroke="#ea580c" stroke-width="2.2"/>
        <line x1="42" y1="53" x2="88" y2="53" stroke="#dc2626" stroke-width="4" stroke-linecap="round"/>
        <text x="65" y="98" text-anchor="middle" fill="#c2410c" font-size="12.5" font-weight="900">${tens}捆 = ${tens * 10}根</text>
      </g>
      <text x="122" y="60" text-anchor="middle" fill="#64748b" font-size="22" font-weight="900">+</text>
      <g class="${stepIdx === 1 ? 'cs-hero-jump' : ''}">
        ${Array.from({ length: ones }, (_, i) => `<line x1="${152 + i * 10}" y1="26" x2="${152 + i * 10}" y2="80" stroke="#2563eb" stroke-width="4" stroke-linecap="round" class="${stepIdx === 1 ? 'cs-pop' : ''}" style="--d:${(i * 0.06).toFixed(2)}s"/>`).join('')}
        <text x="${152 + Math.max(0, ones - 1) * 5}" y="98" text-anchor="middle" fill="#1d4ed8" font-size="12.5" font-weight="900">${stepIdx >= 1 ? `散着 ${ones} 根` : '数右边几根?'}</text>
      </g>
      ${stepIdx >= 2 ? `<g class="cs-pop"><rect x="234" y="38" width="56" height="32" rx="14" fill="#10b981"/><text x="262" y="59" text-anchor="middle" fill="#fff" font-size="17" font-weight="900">= ${n}</text></g>` : ''}
    </svg>`;
  }

  function renderBraceAnimSVG(spec, stepIdx) {
    const { mode, left, right, total } = spec;
    const isPart = mode === 'find-part';
    return `<svg class="cs-svg" viewBox="0 0 320 118" aria-hidden="true">
      <rect x="34" y="20" width="110" height="40" rx="12" fill="${isPart ? '#fef3c7' : '#dbeafe'}" stroke="${isPart ? '#f59e0b' : '#3b82f6'}" stroke-width="2.2" class="${isPart && stepIdx === 0 ? 'cs-hero-jump' : ''}"/>
      <text x="89" y="45" text-anchor="middle" fill="${isPart ? '#b45309' : '#1e40af'}" font-size="15" font-weight="900">${isPart ? (stepIdx >= 2 ? `${left} 个` : '? 个') : `左边 ${left} 个`}</text>
      <rect x="176" y="20" width="110" height="40" rx="12" fill="#d1fae5" stroke="#10b981" stroke-width="2.2" class="${isPart && stepIdx >= 1 ? 'cs-merge-r' : ''}"/>
      <text x="231" y="45" text-anchor="middle" fill="#065f46" font-size="15" font-weight="900">右边 ${right} 个</text>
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
      <g class="cs-pop" style="--d:0.38s"><rect x="168" y="54" width="132" height="40" rx="12" fill="#fef3c7" stroke="#f59e0b" stroke-width="2"/><text x="234" y="79" text-anchor="middle" fill="#b45309" font-size="15" font-weight="900">${stepIdx >= 2 ? `${sum} − ${b} = ${a}` : `${sum} − ? = ?`}</text></g>
    </svg>`;
  }

  /* ==================== 综合教具 7：天平翘起 → 三强排行榜 ==================== */

  function renderScaleAnimSVG(spec, stepIdx) {
    const { items, askLight } = spec;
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

  /* ==================== 综合教具 7B：太空商店人民币凑钱 / 找零动效 ==================== */

  function renderCoinAnimSVG(spec, stepIdx) {
    const { mode, bills, ones, jiao5, total, pay, price, change } = spec;
    if (mode === 'change') {
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <g class="cs-pop">
          <rect x="24" y="26" width="84" height="44" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/>
          <text x="66" y="53" text-anchor="middle" fill="#1e40af" font-size="16" font-weight="900">付 ${pay}元</text>
        </g>
        <text x="128" y="54" text-anchor="middle" fill="#dc2626" font-size="22" font-weight="900">−</text>
        <g class="${stepIdx >= 1 ? 'cs-merge-r' : 'cs-pop'}" style="--d:0.12s">
          <rect x="148" y="26" width="84" height="44" rx="10" fill="#ffedd5" stroke="#ea580c" stroke-width="2"/>
          <text x="190" y="53" text-anchor="middle" fill="#9a3412" font-size="15" font-weight="900">花 ${price}元</text>
        </g>
        <text x="249" y="54" text-anchor="middle" fill="#059669" font-size="20" font-weight="900">=</text>
        <g class="${stepIdx >= 2 ? 'cs-hero-jump' : 'cs-pop'}" style="--d:0.22s">
          <rect x="262" y="26" width="44" height="44" rx="12" fill="${stepIdx >= 2 ? '#d1fae5' : '#fef3c7'}" stroke="${stepIdx >= 2 ? '#10b981' : '#f59e0b'}" stroke-width="2.2"/>
          <text x="284" y="54" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#b45309'}" font-size="17" font-weight="900">${stepIdx >= 2 ? `${change}` : '?'}</text>
        </g>
        <text x="160" y="96" text-anchor="middle" fill="#475569" font-size="12.5" font-weight="800">${stepIdx >= 2 ? `应找回 ${pay} − ${price} = ${change} 元 ✨` : '付出的钱减去物品价钱 = 找回的钱！'}</text>
      </svg>`;
    }

    // 凑钱总计（纸币 + 1元硬币 + 5角硬币）
    const elems = [];
    let x = 22;
    (bills || []).forEach((val, idx) => {
      const fill = val === 10 ? '#ccfbf1' : '#ede9fe';
      const stroke = val === 10 ? '#0d9488' : '#7c3aed';
      const col = val === 10 ? '#0f766e' : '#5b21b6';
      elems.push(`<g class="${stepIdx === 0 ? 'cs-hero-jump' : 'cs-pop'}" style="--d:${(idx * 0.12).toFixed(2)}s">
        <rect x="${x}" y="30" width="60" height="36" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="2"/>
        <text x="${x + 30}" y="53" text-anchor="middle" fill="${col}" font-size="14" font-weight="900">${val}元</text>
      </g>`);
      x += 68;
    });
    for (let i = 0; i < (ones || 0); i++) {
      elems.push(`<g class="${stepIdx === 1 ? 'cs-hero-jump' : 'cs-pop'}" style="--d:${(i * 0.1).toFixed(2)}s">
        <circle cx="${x + 15}" cy="48" r="15" fill="#fef3c7" stroke="#d97706" stroke-width="2"/>
        <text x="${x + 15}" y="52" text-anchor="middle" fill="#92400e" font-size="11.5" font-weight="900">1元</text>
      </g>`);
      x += 34;
    }
    if ((jiao5 || 0) >= 2) {
      elems.push(`<g class="${stepIdx >= 1 ? 'cs-hero-jump' : 'cs-pop'}">
        <rect x="${x - 2}" y="26" width="66" height="44" rx="12" fill="#fff7ed" stroke="#f97316" stroke-width="1.8" stroke-dasharray="4 2"/>
        <circle cx="${x + 15}" cy="48" r="12" fill="#fde68a" stroke="#ca8a04" stroke-width="1.6"/>
        <text x="${x + 15}" y="52" text-anchor="middle" fill="#854d0e" font-size="9.5" font-weight="900">5角</text>
        <circle cx="${x + 45}" cy="48" r="12" fill="#fde68a" stroke="#ca8a04" stroke-width="1.6"/>
        <text x="${x + 45}" y="52" text-anchor="middle" fill="#854d0e" font-size="9.5" font-weight="900">5角</text>
        <text x="${x + 30}" y="84" text-anchor="middle" fill="#c2410c" font-size="11" font-weight="900">= 1元!</text>
      </g>`);
    }
    const billSum = (bills || []).reduce((s, v) => s + v, 0);
    const coinSum = (ones || 0) + Math.floor((jiao5 || 0) / 2);
    const banner = stepIdx >= 2
      ? `一共 ${billSum} + ${coinSum} = ${total} 元 ✨`
      : (stepIdx === 1 ? `大面额 ${billSum} 元 + 硬币 ${coinSum} 元 = ?` : `先数大纸币：一共 ${billSum} 元！`);
    return `<svg class="cs-svg" viewBox="0 0 320 108" aria-hidden="true">
      <rect x="44" y="2" width="232" height="22" rx="11" fill="${stepIdx >= 2 ? '#ecfdf5' : '#fff7ed'}" stroke="${stepIdx >= 2 ? '#10b981' : '#fb923c'}" stroke-width="1.6"/>
      <text x="160" y="17" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#c2410c'}" font-size="12" font-weight="900">${banner}</text>
      ${elems.join('')}
    </svg>`;
  }

  /* ==================== P0 教具 8：图形代换 & 天平定量代换动效 ==================== */

  function renderSymbolReplaceCoachSVG(spec, stepIdx) {
    if (spec.mode === 'quant-scale') {
      const { c3, ans, step1Text, step2Text } = spec;
      const line1 = step1Text.length > 28 ? step1Text.slice(0, 28) : step1Text;
      const line2 = step2Text.length > 28 ? step2Text.slice(0, 28) : step2Text;
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <g class="cs-pop">
          <rect x="14" y="10" width="292" height="32" rx="9" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.8"/>
          <text x="160" y="30" text-anchor="middle" fill="#1e40af" font-size="11.5" font-weight="900">① ${esc(line1)}</text>
        </g>
        ${stepIdx >= 1 ? `<g class="cs-pop" style="--d:0.12s">
          <rect x="14" y="48" width="292" height="32" rx="9" fill="#fff7ed" stroke="#f97316" stroke-width="1.8"/>
          <text x="160" y="68" text-anchor="middle" fill="#9a3412" font-size="11.5" font-weight="900">② ${esc(line2)}</text>
        </g>` : ''}
        <g class="${stepIdx >= 2 ? 'cs-hero-jump' : 'cs-pop'}">
          <rect x="76" y="85" width="168" height="23" rx="11" fill="${stepIdx >= 2 ? '#d1fae5' : '#fef3c7'}" stroke="${stepIdx >= 2 ? '#10b981' : '#f59e0b'}" stroke-width="1.8"/>
          <text x="160" y="101" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#b45309'}" font-size="12.5" font-weight="900">${stepIdx >= 2 ? `答案：${ans} 个 ${esc(c3)} ✨` : `把天平①打包代进天平②！`}</text>
        </g>
      </svg>`;
    }

    if (spec.mode === 'eq3') {
      const { c3, c, step1Text, step2Text, step3Text } = spec;
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <g class="cs-pop">
          <rect x="14" y="8" width="292" height="28" rx="8" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.8"/>
          <text x="160" y="26" text-anchor="middle" fill="#1e40af" font-size="11.5" font-weight="900">① ${esc(step1Text)}</text>
        </g>
        ${stepIdx >= 1 ? `<g class="cs-pop" style="--d:0.1s">
          <rect x="14" y="42" width="292" height="28" rx="8" fill="#fff7ed" stroke="#f97316" stroke-width="1.8"/>
          <text x="160" y="60" text-anchor="middle" fill="#9a3412" font-size="12.5" font-weight="900">② 代入：${esc(step2Text)}</text>
        </g>` : ''}
        <g class="${stepIdx >= 2 ? 'cs-hero-jump' : 'cs-pop'}">
          <rect x="52" y="77" width="216" height="28" rx="12" fill="${stepIdx >= 2 ? '#d1fae5' : '#fef3c7'}" stroke="${stepIdx >= 2 ? '#10b981' : '#f59e0b'}" stroke-width="1.8"/>
          <text x="160" y="95" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#b45309'}" font-size="13" font-weight="900">${stepIdx >= 2 ? `${esc(c3)} = ${esc(step3Text)} ✨` : `一步步代入，算出 ${esc(c3)} = ?`}</text>
        </g>
      </svg>`;
    }

    // eq2：双算式图形代换
    const { c1, c2, v1, v2, eq1Str, eq2Str, step1Text, step2Text } = spec;
    return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
      <g class="cs-pop">
        <rect x="18" y="10" width="132" height="44" rx="10" fill="#eff6ff" stroke="#3b82f6" stroke-width="2"/>
        <text x="84" y="29" text-anchor="middle" fill="#1e40af" font-size="13" font-weight="900">${esc(eq1Str)}</text>
        <text x="84" y="47" text-anchor="middle" fill="#059669" font-size="12" font-weight="900">⇒ ${esc(c1)} = ${v1}</text>
      </g>
      <text x="160" y="37" text-anchor="middle" fill="#f97316" font-size="18" font-weight="900">➔</text>
      <g class="${stepIdx >= 1 ? 'cs-pop' : ''}" style="--d:0.12s">
        <rect x="170" y="10" width="132" height="44" rx="10" fill="${stepIdx >= 1 ? '#fff7ed' : '#f8fafc'}" stroke="${stepIdx >= 1 ? '#f97316' : '#cbd5e1'}" stroke-width="2"/>
        <text x="236" y="29" text-anchor="middle" fill="#9a3412" font-size="13" font-weight="900">${esc(eq2Str)}</text>
        <text x="236" y="47" text-anchor="middle" fill="#c2410c" font-size="11.5" font-weight="900">${stepIdx >= 1 ? `把 ${esc(c1)} 换成 ${v1}!` : '先突破左边'}</text>
      </g>
      <g class="${stepIdx >= 2 ? 'cs-hero-jump' : 'cs-pop'}">
        <rect x="44" y="68" width="232" height="32" rx="12" fill="${stepIdx >= 2 ? '#d1fae5' : '#fef3c7'}" stroke="${stepIdx >= 2 ? '#10b981' : '#f59e0b'}" stroke-width="2"/>
        <text x="160" y="89" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#b45309'}" font-size="13.5" font-weight="900">${stepIdx >= 2 ? `${esc(c2)} = ${esc(step2Text)} ✨` : (stepIdx === 1 ? `算一算：${esc(c2)} = ?` : `先破译：${esc(step1Text)}`)}</text>
      </g>
    </svg>`;
  }

  /* ==================== P0 教具 9：算理反推 & 拨珠推理动效 ==================== */

  function renderCalcReasonCoachSVG(spec, stepIdx) {
    if (spec.mode === 'step-reverse') {
      const { step1, step2, ansExpr, hintStep1 } = spec;
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <g class="cs-pop">
          <rect x="14" y="10" width="136" height="40" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="1.8"/>
          <text x="82" y="26" text-anchor="middle" fill="#1e40af" font-size="10.5" font-weight="800">① 先算</text>
          <text x="82" y="43" text-anchor="middle" fill="#1e3a8a" font-size="14" font-weight="900">${esc(step1)}</text>
        </g>
        <text x="160" y="36" text-anchor="middle" fill="#f59e0b" font-size="18" font-weight="900">➔</text>
        <g class="cs-pop" style="--d:0.1s">
          <rect x="170" y="10" width="136" height="40" rx="10" fill="#ffedd5" stroke="#ea580c" stroke-width="1.8"/>
          <text x="238" y="26" text-anchor="middle" fill="#9a3412" font-size="10.5" font-weight="800">② 再算</text>
          <text x="238" y="43" text-anchor="middle" fill="#7c2d12" font-size="14" font-weight="900">${esc(step2)}</text>
        </g>
        <g class="${stepIdx >= 2 ? 'cs-hero-jump' : 'cs-pop'}">
          <rect x="18" y="64" width="284" height="36" rx="12" fill="${stepIdx >= 2 ? '#d1fae5' : '#fef3c7'}" stroke="${stepIdx >= 2 ? '#10b981' : '#f59e0b'}" stroke-width="2"/>
          <text x="160" y="87" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#92400e'}" font-size="${stepIdx >= 2 ? '16' : '11.5'}" font-weight="900">${stepIdx >= 2 ? `拼回原算式：${esc(ansExpr)} ✨` : esc(hintStep1.slice(0, 26))}</text>
        </g>
      </svg>`;
    }

    if (spec.mode === 'abacus-add1') {
      const { base, vOnes, vTens, ans } = spec;
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <g class="cs-pop">
          <rect x="14" y="14" width="136" height="50" rx="10" fill="#ecfdf5" stroke="#10b981" stroke-width="2"/>
          <text x="82" y="34" text-anchor="middle" fill="#047857" font-size="12" font-weight="900">放【十位】(+10)</text>
          <text x="82" y="54" text-anchor="middle" fill="#065f46" font-size="16" font-weight="900">${base} + 10 = ${vTens} ✓</text>
        </g>
        <g class="${stepIdx >= 1 ? 'cs-pop' : ''}" style="--d:0.12s">
          <rect x="170" y="14" width="136" height="50" rx="10" fill="#eff6ff" stroke="#3b82f6" stroke-width="2"/>
          <text x="238" y="34" text-anchor="middle" fill="#1d4ed8" font-size="12" font-weight="900">放【个位】(+1)</text>
          <text x="238" y="54" text-anchor="middle" fill="#1e3a8a" font-size="16" font-weight="900">${base} + 1 = ${vOnes} ✓</text>
        </g>
        <g class="${stepIdx >= 2 ? 'cs-hero-jump' : 'cs-pop'}">
          <rect x="44" y="75" width="232" height="28" rx="12" fill="${stepIdx >= 2 ? '#fee2e2' : '#fef3c7'}" stroke="${stepIdx >= 2 ? '#ef4444' : '#f59e0b'}" stroke-width="2"/>
          <text x="160" y="93" text-anchor="middle" fill="${stepIdx >= 2 ? '#b91c1c' : '#92400e'}" font-size="13" font-weight="900">${stepIdx >= 2 ? `只有 ${vOnes} 和 ${vTens} 能拨出 → ${ans} 不可能!` : '只有十位、个位 2 个去处，排除掉就找到答案！'}</text>
        </g>
      </svg>`;
    }

    if (spec.mode === 'abacus-count') {
      const { n, tens, ones, ans } = spec;
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <g class="cs-pop">
          <rect x="20" y="14" width="120" height="48" rx="10" fill="#ede9fe" stroke="#7c3aed" stroke-width="2"/>
          <text x="80" y="34" text-anchor="middle" fill="#5b21b6" font-size="12" font-weight="900">十位（1 颗顶 10）</text>
          <text x="80" y="53" text-anchor="middle" fill="#4c1d95" font-size="16" font-weight="900">${tens} 颗珠</text>
        </g>
        <text x="160" y="45" text-anchor="middle" fill="#f97316" font-size="22" font-weight="900">+</text>
        <g class="${stepIdx >= 1 ? 'cs-pop' : ''}">
          <rect x="180" y="14" width="120" height="48" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/>
          <text x="240" y="34" text-anchor="middle" fill="#1e40af" font-size="12" font-weight="900">个位（1 颗顶 1）</text>
          <text x="240" y="53" text-anchor="middle" fill="#1e3a8a" font-size="16" font-weight="900">${ones} 颗珠</text>
        </g>
        <g class="${stepIdx >= 2 ? 'cs-hero-jump' : 'cs-pop'}">
          <rect x="44" y="74" width="232" height="28" rx="12" fill="${stepIdx >= 2 ? '#d1fae5' : '#fef3c7'}" stroke="${stepIdx >= 2 ? '#10b981' : '#f59e0b'}" stroke-width="2"/>
          <text x="160" y="92" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#92400e'}" font-size="13.5" font-weight="900">${stepIdx >= 2 ? `拨出 ${n} 一共需要 ${tens} + ${ones} = ${ans} 颗珠 ✨` : `把十位和个位的珠子数加起来！`}</text>
        </g>
      </svg>`;
    }

    if (spec.mode === 'sym-placeval') {
      const { tens, ones, ans } = spec;
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <g class="cs-pop">
          <rect x="20" y="14" width="120" height="48" rx="10" fill="#fef3c7" stroke="#f59e0b" stroke-width="2"/>
          <text x="80" y="34" text-anchor="middle" fill="#92400e" font-size="13" font-weight="900">${tens} 个 ★</text>
          <text x="80" y="53" text-anchor="middle" fill="#b45309" font-size="15" font-weight="900">= ${tens * 10}</text>
        </g>
        <text x="160" y="45" text-anchor="middle" fill="#2563eb" font-size="22" font-weight="900">+</text>
        <g class="cs-pop" style="--d:0.1s">
          <rect x="180" y="14" width="120" height="48" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/>
          <text x="240" y="34" text-anchor="middle" fill="#1e40af" font-size="13" font-weight="900">${ones} 个 ●</text>
          <text x="240" y="53" text-anchor="middle" fill="#1e3a8a" font-size="15" font-weight="900">= ${ones}</text>
        </g>
        <g class="${stepIdx >= 2 ? 'cs-hero-jump' : 'cs-pop'}">
          <rect x="52" y="74" width="216" height="28" rx="12" fill="${stepIdx >= 2 ? '#d1fae5' : '#fff7ed'}" stroke="${stepIdx >= 2 ? '#10b981' : '#fb923c'}" stroke-width="2"/>
          <text x="160" y="92" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#c2410c'}" font-size="14" font-weight="900">${stepIdx >= 2 ? `${tens * 10} + ${ones} = ${ans} ✨` : '1 个 ★ 顶 10，合起来算！'}</text>
        </g>
      </svg>`;
    }

    // method-trap
    const { total, cut, ans, winLabel, winDesc } = spec;
    return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
      <g class="cs-pop">
        <rect x="26" y="12" width="268" height="36" rx="10" fill="#eff6ff" stroke="#3b82f6" stroke-width="2"/>
        <text x="160" y="35" text-anchor="middle" fill="#1e40af" font-size="14" font-weight="900">目标算式：${total} − ${cut} = ${ans}</text>
      </g>
      <g class="${stepIdx >= 2 ? 'cs-hero-jump' : 'cs-pop'}">
        <rect x="16" y="58" width="288" height="40" rx="10" fill="${stepIdx >= 2 ? '#fee2e2' : '#fef3c7'}" stroke="${stepIdx >= 2 ? '#ef4444' : '#f59e0b'}" stroke-width="2"/>
        <text x="160" y="83" text-anchor="middle" fill="${stepIdx >= 2 ? '#b91c1c' : '#92400e'}" font-size="12" font-weight="900">${stepIdx >= 2 ? `${esc(winLabel)} 有漏洞：${esc(winDesc.slice(0, 22))}` : '核对：圆点划掉数 / 加法凑数 / 数轴起跳点！'}</text>
      </g>
    </svg>`;
  }

  /* ==================== P0 教具 10：策略选优与目标凑数动效 ==================== */

  function renderStrategyPickCoachSVG(spec, stepIdx) {
    if (spec.mode === 'vehicles') {
      const { kids, pairs, bestLabel } = spec;
      const rows = pairs.map((pr, idx) => {
        const y = 10 + idx * 31;
        const ok = pr.sum >= kids;
        const isBest = pr.label === bestLabel;
        const fill = stepIdx >= 2 && isBest ? '#d1fae5' : (ok ? '#eff6ff' : '#fef2f2');
        const stroke = stepIdx >= 2 && isBest ? '#10b981' : (ok ? '#60a5fa' : '#fca5a5');
        const status = !ok ? `不够 (${pr.sum}<${kids})` : (isBest && stepIdx >= 2 ? `最合适! 余${pr.sum - kids}座 ✨` : `够坐 (余${pr.sum - kids}座)`);
        return `<g class="cs-pop" style="--d:${(idx * 0.08).toFixed(2)}s">
          <rect x="16" y="${y}" width="288" height="26" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>
          <text x="28" y="${y + 17}" fill="#1e293b" font-size="12" font-weight="900">${esc(pr.label)} = ${pr.sum} 座</text>
          <text x="292" y="${y + 17}" text-anchor="end" fill="${!ok ? '#dc2626' : '#047857'}" font-size="11.5" font-weight="900">${stepIdx >= 1 ? status : '算总座位数'}</text>
        </g>`;
      });
      return `<svg class="cs-svg" viewBox="0 0 320 108" aria-hidden="true">${rows.join('')}</svg>`;
    }

    if (spec.mode === 'chars-minmax') {
      const { askMin, sorted, pair, ans } = spec;
      const pills = sorted.map((it, idx) => {
        const x = 18 + idx * 72;
        const picked = askMin ? idx < 2 : idx >= 2;
        const hi = stepIdx >= 1 && picked;
        return `<g class="${hi ? 'cs-hero-jump' : 'cs-pop'}" style="--d:${(idx * 0.08).toFixed(2)}s">
          <rect x="${x}" y="14" width="64" height="44" rx="9" fill="${hi ? '#d1fae5' : '#f8fafc'}" stroke="${hi ? '#10b981' : '#cbd5e1'}" stroke-width="2"/>
          <text x="${x + 32}" y="35" text-anchor="middle" fill="#1e293b" font-size="15" font-weight="900">${esc(it.ch)}</text>
          <text x="${x + 32}" y="52" text-anchor="middle" fill="${hi ? '#047857' : '#64748b'}" font-size="11" font-weight="900">${it.strokes} 笔</text>
        </g>`;
      });
      return `<svg class="cs-svg" viewBox="0 0 320 108" aria-hidden="true">
        ${pills.join('')}
        <g class="${stepIdx >= 2 ? 'cs-hero-jump' : 'cs-pop'}">
          <rect x="30" y="70" width="260" height="28" rx="12" fill="${stepIdx >= 2 ? '#d1fae5' : '#fef3c7'}" stroke="${stepIdx >= 2 ? '#10b981' : '#f59e0b'}" stroke-width="2"/>
          <text x="160" y="88" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#92400e'}" font-size="13" font-weight="900">${stepIdx >= 2 ? `${pair[0].strokes} + ${pair[1].strokes} = ${ans} 笔 ✨` : `按笔画排好队，挑【${askMin ? '最小' : '最大'}】的两个不同字！`}</text>
        </g>
      </svg>`;
    }

    // poker-make10
    const { groups } = spec;
    const rows = groups.map((g, idx) => {
      const y = 10 + idx * 31;
      const cardsTxt = g.cards.map((v) => (v === 1 ? 'A' : v)).join(' · ');
      const ok = !g.isBad;
      const badge = ok
        ? (stepIdx >= 1 ? `${g.make.map((v) => (v === 1 ? 'A' : v)).join('+')}=10 ✓` : '试着凑 10')
        : (stepIdx >= 2 ? '凑不出 10 ✗' : '试着凑 10');
      const fill = stepIdx >= 2 && g.isBad ? '#fee2e2' : (stepIdx >= 1 && ok ? '#ecfdf5' : '#f8fafc');
      const stroke = stepIdx >= 2 && g.isBad ? '#ef4444' : (stepIdx >= 1 && ok ? '#10b981' : '#cbd5e1');
      return `<g class="cs-pop" style="--d:${(idx * 0.08).toFixed(2)}s">
        <rect x="16" y="${y}" width="288" height="26" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>
        <text x="28" y="${y + 17}" fill="#1e293b" font-size="12" font-weight="900">${esc(g.label)}：[ ${cardsTxt} ]</text>
        <text x="292" y="${y + 17}" text-anchor="end" fill="${g.isBad ? '#dc2626' : '#047857'}" font-size="11.5" font-weight="900">${badge}</text>
      </g>`;
    });
    return `<svg class="cs-svg" viewBox="0 0 320 108" aria-hidden="true">${rows.join('')}</svg>`;
  }

  /* ==================== P1 教具 11：间隔生长规律 & 遮挡珠子动效 ==================== */

  function renderIntervalGrowthCoachSVG(spec, stepIdx) {
    if (spec.mode === 'handkerchief') {
      const { askReverse, n, clips, ans } = spec;
      const formula = askReverse ? `手帕数 = 夹子数 − 1` : `夹子数 = 手帕数 + 1`;
      const calc = askReverse ? `${clips} − 1 = ${ans} 块` : `${n} + 1 = ${ans} 个`;
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <g class="cs-pop">
          <rect x="16" y="10" width="90" height="36" rx="9" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.8"/>
          <text x="61" y="32" text-anchor="middle" fill="#1e40af" font-size="12" font-weight="900">1块 → 2夹</text>
        </g>
        <g class="cs-pop" style="--d:0.08s">
          <rect x="115" y="10" width="90" height="36" rx="9" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.8"/>
          <text x="160" y="32" text-anchor="middle" fill="#1e40af" font-size="12" font-weight="900">2块 → 3夹</text>
        </g>
        <g class="cs-pop" style="--d:0.16s">
          <rect x="214" y="10" width="90" height="36" rx="9" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.8"/>
          <text x="259" y="32" text-anchor="middle" fill="#1e40af" font-size="12" font-weight="900">3块 → 4夹</text>
        </g>
        <g class="${stepIdx >= 2 ? 'cs-hero-jump' : 'cs-pop'}">
          <rect x="34" y="60" width="252" height="38" rx="12" fill="${stepIdx >= 2 ? '#d1fae5' : '#fef3c7'}" stroke="${stepIdx >= 2 ? '#10b981' : '#f59e0b'}" stroke-width="2"/>
          <text x="160" y="84" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#92400e'}" font-size="14" font-weight="900">${stepIdx >= 2 ? `${calc} ✨` : (stepIdx === 1 ? formula : '夹子永远比手帕多 1 个！')}</text>
        </g>
      </svg>`;
    }

    if (spec.mode === 'matchstick-add') {
      const { k, step, ans } = spec;
      const pills = Array.from({ length: k }, (_, i) => {
        const w = Math.min(62, Math.floor(260 / k) - 8);
        const totalW = k * w + (k - 1) * 10;
        const x = (320 - totalW) / 2 + i * (w + 10);
        return `<g class="${stepIdx >= 1 ? 'cs-hero-jump' : 'cs-pop'}" style="--d:${(i * 0.1).toFixed(2)}s">
          <rect x="${x}" y="14" width="${w}" height="40" rx="10" fill="#fff7ed" stroke="#f97316" stroke-width="2"/>
          <text x="${x + w / 2}" y="39" text-anchor="middle" fill="#9a3412" font-size="14" font-weight="900">+${step}根</text>
        </g>`;
      }).join('');
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        ${pills}
        <g class="${stepIdx >= 2 ? 'cs-hero-jump' : 'cs-pop'}">
          <rect x="38" y="68" width="244" height="32" rx="12" fill="${stepIdx >= 2 ? '#d1fae5' : '#eff6ff'}" stroke="${stepIdx >= 2 ? '#10b981' : '#3b82f6'}" stroke-width="2"/>
          <text x="160" y="89" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#1e40af'}" font-size="13.5" font-weight="900">${stepIdx >= 2 ? `${Array(k).fill(step).join(' + ')} = ${ans} 根 ✨` : `共用 1 条边，后面每个只需加 ${step} 根！`}</text>
        </g>
      </svg>`;
    }

    if (spec.mode === 'matchstick-seq') {
      const { step, seq, n, ans } = spec;
      const fullSeq = Array.from({ length: n }, (_, i) => seq[0] + i * step);
      const count = fullSeq.length;
      const w = Math.min(46, Math.floor(284 / count) - 6);
      const totalW = count * w + (count - 1) * 6;
      const sx = (320 - totalW) / 2;
      const boxes = fullSeq.map((val, i) => {
        const x = sx + i * (w + 6);
        const isAns = i === count - 1;
        const show = !isAns || stepIdx >= 2;
        return `<g class="${isAns && stepIdx >= 2 ? 'cs-hero-jump' : 'cs-pop'}" style="--d:${(i * 0.08).toFixed(2)}s">
          <rect x="${x}" y="18" width="${w}" height="38" rx="8" fill="${isAns ? (stepIdx >= 2 ? '#d1fae5' : '#fef3c7') : '#eff6ff'}" stroke="${isAns ? (stepIdx >= 2 ? '#10b981' : '#f59e0b') : '#3b82f6'}" stroke-width="1.8"/>
          <text x="${x + w / 2}" y="42" text-anchor="middle" fill="${isAns ? (stepIdx >= 2 ? '#047857' : '#b45309') : '#1e40af'}" font-size="15" font-weight="900">${show ? val : '?'}</text>
        </g>`;
      }).join('');
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        ${boxes}
        <g class="cs-pop">
          <rect x="44" y="70" width="232" height="30" rx="12" fill="${stepIdx >= 2 ? '#d1fae5' : '#fff7ed'}" stroke="${stepIdx >= 2 ? '#10b981' : '#fb923c'}" stroke-width="1.8"/>
          <text x="160" y="90" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#c2410c'}" font-size="13" font-weight="900">${stepIdx >= 2 ? `每次 +${step}，第 ${n} 个是 ${ans} 根 ✨` : `规律：每多摆 1 个，小棒每次 +${step} 根！`}</text>
        </g>
      </svg>`;
    }

    // bead-box：揭开盒子露出隐藏珠子！
    const { unitDesc, period, hiddenBeads, ans } = spec;
    const step = 28;
    const sx = 160 - ((hiddenBeads.length - 1) * step) / 2;
    const beadsSvg = hiddenBeads.map((b, i) => `
      <circle cx="${sx + i * step}" cy="44" r="10.5" fill="${b === 'B' ? '#1e293b' : '#ffffff'}" stroke="#1e293b" stroke-width="2" class="cs-hero-jump" style="--d:${(i * 0.1).toFixed(2)}s"/>
    `).join('');
    return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
      <rect x="64" y="16" width="192" height="54" rx="12" fill="${stepIdx >= 1 ? '#fefce8' : '#f1f5f9'}" stroke="${stepIdx >= 1 ? '#eab308' : '#94a3b8'}" stroke-width="2" stroke-dasharray="5 3"/>
      ${stepIdx >= 1 ? beadsSvg : `<text x="160" y="48" text-anchor="middle" fill="#64748b" font-size="14" font-weight="900">规律：「${esc(unitDesc)}」（${period}颗一组）</text>`}
      <text x="160" y="96" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#92400e'}" font-size="13" font-weight="900">${stepIdx >= 2 ? `打开盒子数一数：最少藏了 ${ans} 颗珠子 ✨` : '按每组规律补齐盒子里断开的珠子！'}</text>
    </svg>`;
  }

  /* ==================== P1 教具 12：一维位置大一统（数轴/页码/中点/猫鼠追及） ==================== */

  function renderLinearPosCoachSVG(spec, stepIdx) {
    if (spec.mode === 'chase') {
      const { v1, v2, d, meet, jumps, catPath, mousePath } = spec;
      const showSteps = stepIdx === 0 ? 1 : (stepIdx === 1 ? Math.max(2, jumps - 1) : jumps);
      const colW = Math.min(52, Math.floor(240 / jumps));
      const startX = 76;
      const cells = [];
      for (let i = 0; i < jumps; i++) {
        const x = startX + i * colW;
        const vis = i < showSteps;
        const isHit = i === jumps - 1 && stepIdx >= 2;
        cells.push(`<text x="${x + colW / 2}" y="20" text-anchor="middle" fill="#64748b" font-size="10.5" font-weight="800">第${i + 1}跳</text>`);
        cells.push(`<rect x="${x + 3}" y="26" width="${colW - 6}" height="24" rx="6" fill="${isHit ? '#d1fae5' : '#eff6ff'}" stroke="${isHit ? '#10b981' : '#93c5fd'}" stroke-width="1.5"/>`);
        cells.push(`<text x="${x + colW / 2}" y="42" text-anchor="middle" fill="${isHit ? '#047857' : '#1e40af'}" font-size="13" font-weight="900">${vis ? catPath[i] : '?'}</text>`);
        cells.push(`<rect x="${x + 3}" y="56" width="${colW - 6}" height="24" rx="6" fill="${isHit ? '#d1fae5' : '#fff7ed'}" stroke="${isHit ? '#10b981' : '#fdba74'}" stroke-width="1.5"/>`);
        cells.push(`<text x="${x + colW / 2}" y="72" text-anchor="middle" fill="${isHit ? '#047857' : '#9a3412'}" font-size="13" font-weight="900">${vis ? mousePath[i] : '?'}</text>`);
      }
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <text x="14" y="42" fill="#1e40af" font-size="12" font-weight="900">🐱 0 (+${v1})</text>
        <text x="14" y="72" fill="#9a3412" font-size="12" font-weight="900">🐭 ${d} (+${v2})</text>
        ${cells.join('')}
        <text x="160" y="102" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#475569'}" font-size="12.5" font-weight="900">${stepIdx >= 2 ? `第 ${jumps} 跳同时落到 ${meet}，正好追上！✨` : '每次同时跳，对齐找一样的数字！'}</text>
      </svg>`;
    }

    if (spec.mode === 'mid-parity') {
      const { low, high, ans, sideCnt } = spec;
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <g class="cs-pop">
          <rect x="20" y="20" width="94" height="42" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="1.8"/>
          <text x="67" y="45" text-anchor="middle" fill="#1e40af" font-size="13" font-weight="900">${stepIdx >= 2 ? `左边 ${sideCnt} 个` : '左边同样多'}</text>
        </g>
        <circle cx="160" cy="41" r="16" fill="#fb923c" stroke="#c2410c" stroke-width="2" class="cs-hero-jump"/>
        <text x="160" y="46" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="900">中 1</text>
        <g class="cs-pop" style="--d:0.1s">
          <rect x="206" y="20" width="94" height="42" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="1.8"/>
          <text x="253" y="45" text-anchor="middle" fill="#1e40af" font-size="13" font-weight="900">${stepIdx >= 2 ? `右边 ${sideCnt} 个` : '右边同样多'}</text>
        </g>
        <text x="160" y="92" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#92400e'}" font-size="12.5" font-weight="900">${stepIdx >= 2 ? `${sideCnt} + 1 + ${sideCnt} = ${ans} 个（${low} 与 ${high} 之间的单数）✨` : `左右相等 + 中间 1 个 → 总数一定是【单数】！`}</text>
      </svg>`;
    }

    if (spec.mode === 'pages') {
      const { a, b, ans } = spec;
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <rect x="22" y="18" width="276" height="44" rx="12" fill="#eff6ff" stroke="#3b82f6" stroke-width="2"/>
        <text x="160" y="45" text-anchor="middle" fill="#1e3a8a" font-size="15" font-weight="900">第 ${a} 页 ━━━▶ 第 ${b} 页（两头都读了！）</text>
        <g class="${stepIdx >= 2 ? 'cs-hero-jump' : 'cs-pop'}">
          <rect x="34" y="72" width="252" height="30" rx="12" fill="${stepIdx >= 2 ? '#d1fae5' : '#fef3c7'}" stroke="${stepIdx >= 2 ? '#10b981' : '#f59e0b'}" stroke-width="2"/>
          <text x="160" y="92" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#92400e'}" font-size="14" font-weight="900">${stepIdx >= 2 ? `${b} − ${a} + 1 = ${ans} 页 ✨` : `列式：${b} − ${a} + 1 = ?（别忘把第${a}页加回来!）`}</text>
        </g>
      </svg>`;
    }

    if (spec.mode === 'elevator') {
      const { low, high, ans } = spec;
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <rect x="36" y="16" width="96" height="44" rx="10" fill="#ffedd5" stroke="#ea580c" stroke-width="2"/>
        <text x="84" y="43" text-anchor="middle" fill="#9a3412" font-size="16" font-weight="900">出发 ${high}楼</text>
        <text x="160" y="44" text-anchor="middle" fill="#2563eb" font-size="22" font-weight="900">⬇</text>
        <rect x="188" y="16" width="96" height="44" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/>
        <text x="236" y="43" text-anchor="middle" fill="#1e40af" font-size="16" font-weight="900">到达 ${low}楼</text>
        <text x="160" y="92" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#475569'}" font-size="14" font-weight="900">${stepIdx >= 2 ? `下降了 ${high} − ${low} = ${ans} 层 ✨` : `直接相减：${high} − ${low} = ?`}</text>
      </svg>`;
    }

    if (spec.mode === 'frog-jump') {
      const { step, jumps, ans } = spec;
      const pts = Array.from({ length: jumps }, (_, i) => (i + 1) * step);
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <rect x="18" y="16" width="284" height="44" rx="12" fill="#ecfdf5" stroke="#10b981" stroke-width="2"/>
        <text x="160" y="43" text-anchor="middle" fill="#065f46" font-size="15" font-weight="900">🐸 0 ➔ ${stepIdx >= 1 ? pts.join(' ➔ ') : `${step} ➔ ${step * 2} ➔ …`}</text>
        <text x="160" y="90" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#92400e'}" font-size="14" font-weight="900">${stepIdx >= 2 ? `第 ${jumps} 次正好跳到 ${ans} ✨` : `每次 +${step}，一共往右跳 ${jumps} 次！`}</text>
      </svg>`;
    }

    // est-nl & nl-to-eq
    const mainTxt = spec.mode === 'nl-to-eq' ? (stepIdx >= 2 ? `算式：${spec.ansExpr} ✨` : spec.stepsDesc.slice(0, 26)) : (stepIdx >= 2 ? `答案是 ${spec.target} ✨` : (spec.isSemi ? `从 ${spec.anchor} 往右数 ${spec.target - spec.anchor} 格` : `以正中间 5 为参考：${spec.desc || ''}`));
    return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
      <rect x="18" y="24" width="284" height="58" rx="14" fill="${stepIdx >= 2 ? '#d1fae5' : '#eff6ff'}" stroke="${stepIdx >= 2 ? '#10b981' : '#3b82f6'}" stroke-width="2"/>
      <text x="160" y="59" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#1e40af'}" font-size="13.5" font-weight="900">${esc(mainTxt)}</text>
    </svg>`;
  }

  /* ==================== P1 教具 13：两堆积木拼合 & 立体叠放方位动效 ==================== */

  function renderSolidCombineCoachSVG(spec, stepIdx) {
    if (spec.mode === 'pile-combine') {
      const { c1, c2, total, winLabel } = spec;
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <rect x="20" y="18" width="84" height="44" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/>
        <text x="62" y="45" text-anchor="middle" fill="#1e40af" font-size="15" font-weight="900">图1: ${c1}块</text>
        <text x="122" y="46" text-anchor="middle" fill="#f97316" font-size="22" font-weight="900">+</text>
        <rect x="140" y="18" width="84" height="44" rx="10" fill="#ffedd5" stroke="#ea580c" stroke-width="2"/>
        <text x="182" y="45" text-anchor="middle" fill="#9a3412" font-size="15" font-weight="900">图2: ${c2}块</text>
        <text x="241" y="46" text-anchor="middle" fill="#059669" font-size="20" font-weight="900">=</text>
        <rect x="256" y="18" width="48" height="44" rx="10" fill="${stepIdx >= 1 ? '#d1fae5' : '#fef3c7'}" stroke="${stepIdx >= 1 ? '#10b981' : '#f59e0b'}" stroke-width="2"/>
        <text x="280" y="45" text-anchor="middle" fill="${stepIdx >= 1 ? '#047857' : '#b45309'}" font-size="15" font-weight="900">${stepIdx >= 1 ? `${total}块` : '?'}</text>
        <text x="160" y="92" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#475569'}" font-size="13" font-weight="900">${stepIdx >= 2 ? `共 ${total} 块，对应 ${esc(winLabel)} ✨` : '先算总块数排雷，再核对上层形状！'}</text>
      </svg>`;
    }

    if (spec.mode === 'solid-stack3') {
      const { botName, midName, topName, winLabel } = spec;
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <rect x="92" y="8" width="136" height="24" rx="7" fill="${stepIdx >= 1 ? '#d1fae5' : '#f8fafc'}" stroke="#10b981" stroke-width="1.6"/>
        <text x="160" y="24" text-anchor="middle" fill="#047857" font-size="12.5" font-weight="900">顶层：${esc(topName)}</text>
        <rect x="92" y="36" width="136" height="24" rx="7" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.6"/>
        <text x="160" y="52" text-anchor="middle" fill="#1e40af" font-size="12.5" font-weight="900">中间：${esc(midName)}</text>
        <rect x="92" y="64" width="136" height="24" rx="7" fill="#fff7ed" stroke="#f97316" stroke-width="1.6"/>
        <text x="160" y="80" text-anchor="middle" fill="#9a3412" font-size="12.5" font-weight="900">底层：${esc(botName)}</text>
        <text x="160" y="106" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#64748b'}" font-size="12" font-weight="900">${stepIdx >= 2 ? `对照三层顺序 → 选 ${esc(winLabel)} ✨` : '从下往上逐层对照，绝不看反！'}</text>
      </svg>`;
    }

    const { dirWord, leftName, rightName, winLabel } = spec;
    return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
      <rect x="44" y="10" width="108" height="28" rx="8" fill="${stepIdx >= 1 ? '#d1fae5' : '#f8fafc'}" stroke="#10b981" stroke-width="1.8"/>
      <text x="98" y="28" text-anchor="middle" fill="#047857" font-size="12.5" font-weight="900">上左：${esc(leftName)}</text>
      <rect x="168" y="10" width="108" height="28" rx="8" fill="${stepIdx >= 1 ? '#d1fae5' : '#f8fafc'}" stroke="#10b981" stroke-width="1.8"/>
      <text x="222" y="28" text-anchor="middle" fill="#047857" font-size="12.5" font-weight="900">上右：${esc(rightName)}</text>
      <rect x="64" y="44" width="192" height="22" rx="7" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.6"/>
      <text x="160" y="59" text-anchor="middle" fill="#1e40af" font-size="12" font-weight="900">中层：长方体 ⬇ 底层：正方体</text>
      <text x="160" y="96" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#92400e'}" font-size="12.5" font-weight="900">${stepIdx >= 2 ? `圆柱在球的${dirWord}面 → 选 ${esc(winLabel)} ✨` : `第一步查上下，第二步查「圆柱在球的${dirWord}面」！`}</text>
    </svg>`;
  }

  /* ==================== P2 教具 14：比较、分类与视觉估算动效 ==================== */

  function renderCompareClassifyCoachSVG(spec, stepIdx) {
    if (spec.mode === 'grid-area') {
      const { items, askMax, winLabel } = spec;
      const pills = items.map((it, idx) => {
        const x = 18 + idx * 98;
        const hi = stepIdx >= 2 && it.isWin;
        return `<g class="${hi ? 'cs-hero-jump' : 'cs-pop'}" style="--d:${(idx * 0.08).toFixed(2)}s">
          <rect x="${x}" y="14" width="88" height="48" rx="10" fill="${hi ? '#d1fae5' : '#eff6ff'}" stroke="${hi ? '#10b981' : '#3b82f6'}" stroke-width="2"/>
          <text x="${x + 44}" y="35" text-anchor="middle" fill="#1e293b" font-size="13" font-weight="900">${esc(it.label)}</text>
          <text x="${x + 44}" y="53" text-anchor="middle" fill="${hi ? '#047857' : '#1d4ed8'}" font-size="13.5" font-weight="900">${stepIdx >= 1 ? `${it.area} 格` : '数一数'}</text>
        </g>`;
      }).join('');
      return `<svg class="cs-svg" viewBox="0 0 320 110" aria-hidden="true">
        ${pills}
        <text x="160" y="92" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#92400e'}" font-size="13" font-weight="900">${stepIdx >= 2 ? `面积${askMax ? '最大' : '最小'}的是 ${esc(winLabel)} ✨` : '记住：2 个半格正好拼成 1 整格！'}</text>
      </svg>`;
    }

    if (spec.mode === 'height-box') {
      const { kids, askTall, winner } = spec;
      const pills = kids.map((k, idx) => {
        const x = 18 + idx * 98;
        const hi = stepIdx >= 2 && k.name === winner;
        return `<g class="${hi ? 'cs-hero-jump' : 'cs-pop'}" style="--d:${(idx * 0.08).toFixed(2)}s">
          <rect x="${x}" y="14" width="88" height="48" rx="10" fill="${hi ? '#d1fae5' : '#fff7ed'}" stroke="${hi ? '#10b981' : '#f97316'}" stroke-width="2"/>
          <text x="${x + 44}" y="35" text-anchor="middle" fill="#1e293b" font-size="13" font-weight="900">${esc(k.name)}</text>
          <text x="${x + 44}" y="53" text-anchor="middle" fill="${hi ? '#047857' : '#9a3412'}" font-size="12" font-weight="900">垫 ${k.boxLevels} 层箱</text>
        </g>`;
      }).join('');
      return `<svg class="cs-svg" viewBox="0 0 320 110" aria-hidden="true">
        ${pills}
        <text x="160" y="92" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#92400e'}" font-size="12.5" font-weight="900">${stepIdx >= 2 ? `头顶齐平时垫得越少越高 → ${esc(winner)}${askTall ? '最高' : '最矮'} ✨` : '头顶一样齐：脚下垫得越少，其实人越高！'}</text>
      </svg>`;
    }

    if (spec.mode === 'run-speed') {
      const { cards, askFast, winner, targetTime } = spec;
      const pills = cards.map((c, idx) => {
        const x = 18 + idx * 98;
        const hi = stepIdx >= 2 && c.isWin;
        return `<g class="${hi ? 'cs-hero-jump' : 'cs-pop'}" style="--d:${(idx * 0.08).toFixed(2)}s">
          <rect x="${x}" y="14" width="88" height="48" rx="10" fill="${hi ? '#d1fae5' : '#eff6ff'}" stroke="${hi ? '#10b981' : '#3b82f6'}" stroke-width="2"/>
          <text x="${x + 44}" y="35" text-anchor="middle" fill="#1e293b" font-size="13" font-weight="900">${esc(c.name)}</text>
          <text x="${x + 44}" y="53" text-anchor="middle" fill="${hi ? '#047857' : '#1e40af'}" font-size="14" font-weight="900">${c.time} 秒</text>
        </g>`;
      }).join('');
      return `<svg class="cs-svg" viewBox="0 0 320 110" aria-hidden="true">
        ${pills}
        <text x="160" y="92" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#92400e'}" font-size="12.5" font-weight="900">${stepIdx >= 2 ? `${targetTime} 秒${askFast ? '最短' : '最长'} → ${esc(winner)}跑得${askFast ? '最快' : '最慢'} ✨` : '记住：赛跑用时越少越快，用时越多越慢！'}</text>
      </svg>`;
    }

    if (spec.mode === 'visual-est') {
      const { smallCount, mult, ans } = spec;
      const segs = Array.from({ length: mult }, (_, i) => {
        const w = Math.floor(252 / mult) - 6;
        const x = 34 + i * (w + 6);
        return `<g class="${stepIdx >= 1 ? 'cs-hero-jump' : 'cs-pop'}" style="--d:${(i * 0.1).toFixed(2)}s">
          <rect x="${x}" y="18" width="${w}" height="38" rx="8" fill="#fff7ed" stroke="#f97316" stroke-width="2"/>
          <text x="${x + w / 2}" y="42" text-anchor="middle" fill="#9a3412" font-size="14" font-weight="900">${smallCount} 球</text>
        </g>`;
      }).join('');
      return `<svg class="cs-svg" viewBox="0 0 320 110" aria-hidden="true">
        ${segs}
        <text x="160" y="88" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#1e40af'}" font-size="13.5" font-weight="900">${stepIdx >= 2 ? `大盒约 ${mult} 个小盒长 → ${ans} 个球 ✨` : `比比长度：大盒大约是 ${mult} 个小盒接在一起！`}</text>
      </svg>`;
    }

    const txt1 = spec.mode === 'odd-one-out'
      ? `三个同类都是「${spec.mainName}」`
      : `三行共同规律：${spec.ruleDesc}`;
    const txt2 = spec.mode === 'odd-one-out'
      ? `只有「${spec.oddItem}」是${spec.oddName} ✨`
      : `异类是「${spec.oddStr}」(${spec.oddDesc}) ✨`;
    return `<svg class="cs-svg" viewBox="0 0 320 110" aria-hidden="true">
      <rect x="20" y="14" width="280" height="36" rx="10" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.8"/>
      <text x="160" y="37" text-anchor="middle" fill="#1e40af" font-size="13" font-weight="900">${esc(txt1)}</text>
      <rect x="20" y="60" width="280" height="36" rx="10" fill="${stepIdx >= 2 ? '#d1fae5' : '#fef3c7'}" stroke="${stepIdx >= 2 ? '#10b981' : '#f59e0b'}" stroke-width="1.8"/>
      <text x="160" y="83" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#92400e'}" font-size="13" font-weight="900">${stepIdx >= 2 ? esc(txt2) : '把符合共同规律的 3 个划掉，剩下的就是异类！'}</text>
    </svg>`;
  }

  /* ==================== P2 教具 15：微型数阵图 / 逻辑排序 / 3×3 趣味扫雷动效 ==================== */

  function renderMindLogicCoachSVG(spec, stepIdx) {
    if (spec.mode === 'number-web') {
      const { S, knownA, knownB, ans } = spec;
      const sumAB = knownA + knownB;
      return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
        <g class="cs-pop">
          <rect x="18" y="14" width="130" height="44" rx="10" fill="#eff6ff" stroke="#3b82f6" stroke-width="2"/>
          <text x="83" y="32" text-anchor="middle" fill="#1e40af" font-size="11" font-weight="800">① 已知两数相加</text>
          <text x="83" y="50" text-anchor="middle" fill="#1e3a8a" font-size="14.5" font-weight="900">${knownA} + ${knownB} = ${sumAB}</text>
        </g>
        <text x="160" y="42" text-anchor="middle" fill="#f97316" font-size="18" font-weight="900">➔</text>
        <g class="${stepIdx >= 1 ? 'cs-pop' : ''}">
          <rect x="172" y="14" width="130" height="44" rx="10" fill="#fff7ed" stroke="#f97316" stroke-width="2"/>
          <text x="237" y="32" text-anchor="middle" fill="#9a3412" font-size="11" font-weight="800">② 总和减去它</text>
          <text x="237" y="50" text-anchor="middle" fill="#7c2d12" font-size="14.5" font-weight="900">${S} − ${sumAB} = ${stepIdx >= 2 ? ans : '?'}</text>
        </g>
        <text x="160" y="92" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#475569'}" font-size="13.5" font-weight="900">${stepIdx >= 2 ? `“?”里填 ${ans}（${knownA}+${knownB}+${ans}=${S}）✨` : `盯紧含“?”的直线，3 个数合起来要等于 ${S}！`}</text>
      </svg>`;
    }

    if (spec.mode === 'logic-tower') {
      const { order, askFloor, ans } = spec;
      const rows = order.map((name, idx) => {
        const fl = 4 - idx;
        const isEnd = fl === 4 || fl === 1;
        const show = isEnd || stepIdx >= 1;
        const hi = fl === askFloor && stepIdx >= 2;
        const y = 6 + idx * 25;
        return `<g class="${hi ? 'cs-hero-jump' : 'cs-pop'}">
          <rect x="54" y="${y}" width="212" height="21" rx="6" fill="${hi ? '#d1fae5' : (isEnd ? '#eff6ff' : '#fff7ed')}" stroke="${hi ? '#10b981' : '#94a3b8'}" stroke-width="1.5"/>
          <text x="160" y="${y + 15}" text-anchor="middle" fill="${hi ? '#047857' : '#1e293b'}" font-size="12.5" font-weight="900">${fl} 楼：${show ? esc(name) : '?'}${hi ? ' ✨' : ''}</text>
        </g>`;
      }).join('');
      return `<svg class="cs-svg" viewBox="0 0 320 110" aria-hidden="true">${rows}</svg>`;
    }

    if (spec.mode === 'logic-age') {
      const { oldest, mid, youngest, askType, ans } = spec;
      const items = [
        { tag: '① 最大', name: oldest, win: askType === 'oldest' },
        { tag: '② 中间', name: mid, win: false },
        { tag: '③ 最小', name: youngest, win: askType === 'youngest' },
      ];
      const boxes = items.map((it, i) => {
        const x = 18 + i * 100;
        const hi = stepIdx >= 2 && it.win;
        const show = i === 1 || stepIdx >= 1;
        return `<g class="${hi ? 'cs-hero-jump' : 'cs-pop'}">
          <rect x="${x}" y="18" width="84" height="50" rx="10" fill="${hi ? '#d1fae5' : '#eff6ff'}" stroke="${hi ? '#10b981' : '#3b82f6'}" stroke-width="2"/>
          <text x="${x + 42}" y="38" text-anchor="middle" fill="#64748b" font-size="11" font-weight="800">${it.tag}</text>
          <text x="${x + 42}" y="58" text-anchor="middle" fill="${hi ? '#047857' : '#1e293b'}" font-size="14" font-weight="900">${show ? esc(it.name) : '?'}</text>
        </g>`;
      }).join('');
      return `<svg class="cs-svg" viewBox="0 0 320 110" aria-hidden="true">
        ${boxes}
        <text x="110" y="48" text-anchor="middle" fill="#f97316" font-size="18" font-weight="900">&gt;</text>
        <text x="210" y="48" text-anchor="middle" fill="#f97316" font-size="18" font-weight="900">&gt;</text>
        <text x="160" y="96" text-anchor="middle" fill="${stepIdx >= 2 ? '#047857' : '#92400e'}" font-size="12.5" font-weight="900">${stepIdx >= 2 ? `排好队啦 → 年龄${askType === 'oldest' ? '最大' : '最小'}的是 ${esc(ans)} ✨` : `先把中间人「${esc(mid)}」放中间，再排大和小！`}</text>
      </svg>`;
    }

    // mini-mine：揭晓全部 💣 位置！
    const { clues, marks, mines, askSafe, winLetter, tip } = spec;
    const gridSvg = global.ExamSvg?.renderMiniMineSVG({
      clues,
      marks: stepIdx >= 2 ? {} : marks,
      showMines: stepIdx >= 2 ? mines : [],
      width: 96,
    }) || '';
    return `<div class="cs-mine-wrap">
      ${gridSvg}
      <div class="cs-mine-note">${stepIdx >= 2 ? `💣 全标出来啦！${askSafe ? '一定安全' : '一定藏雷'}的是 <strong>格子 ${esc(winLetter)}</strong> ✨` : esc(tip)}</div>
    </div>`;
  }

  /* ==================== 综合题错因精准诊断（踩坑瞬间直击要害！） ==================== */

  function buildMistakeHint(q, wrongLabel) {
    if (!q || !wrongLabel) return '';
    const wStr = String(wrongLabel).trim();
    const wNum = parseInt(wStr.replace(/[^\d-]/g, ''), 10);
    const spec = q.coachSpec || {};

    if (spec.tpl === 'queue') {
      if (spec.mode === 'front-back' && wNum === spec.a + spec.b) {
        return `差一点！你算的 ${spec.a}+${spec.b}=${wNum} 忘加上 ${spec.kid} 自己啦 (+1)`;
      }
      if (spec.mode === 'overlap' && wNum === spec.a + spec.b) {
        return `差一点！${spec.kid} 被重复数了 2 次，要减掉 1 次 (−1)`;
      }
      if (spec.mode === 'between' && wNum === spec.b - spec.a) {
        return `差一点！「之间」不算两头，要多减 1 哦！`;
      }
    }
    if (spec.tpl === 'maxfill' && wNum === spec.lim - spec.a) {
      return `差一点！填 ${wNum} 就和 ${spec.lim} 一样大了，还要再退 1 格！`;
    }
    if (spec.tpl === 'move-or-rev' && spec.mode === 'move' && wNum === spec.give * 2) {
      return `哈哈！把多出的 ${wNum} 颗全给出去就反超啦，要分一半哦！`;
    }
    if (spec.tpl === 'placeval' && spec.useAbacus && spec.ones === 0 && wNum === spec.tens) {
      return `差一点！个位空着忘了写 0 占位哦！`;
    }
    if (spec.tpl === 'clock' && spec.mode === 'half' && wStr.includes(`${spec.nextH}`)) {
      return `差一点！短针还没走到 ${spec.nextH}，刚走过 ${spec.h} 哦！`;
    }
    if (spec.tpl === 'brace') {
      return spec.mode === 'find-part'
        ? `看问号在上面（求部分），应该用减法哦！`
        : `看问号在下面（求一共），要把两边合起来用加法哦！`;
    }
    if (spec.tpl === 'symbol-replace') {
      if (spec.mode === 'quant-scale') {
        return `别猜啦！先看天平①，把一样的图形“打包换进”天平②！`;
      }
      if (spec.mode === 'eq2' && wNum === spec.v1) {
        return `差一点！${wNum} 是第一个图形（${spec.c1}）的数，还要代进去算 ${spec.c2} 哦！`;
      }
      return `先从只有 1 种图形的算式算出第一个数，再代进去哦！`;
    }
    if (spec.tpl === 'calc-reason') {
      if (spec.mode === 'abacus-count' && wNum === spec.n) {
        return `哈哈踩坑啦！十位上 1 颗珠子就顶 10，不需要拨 ${spec.n} 颗哦！`;
      }
      if (spec.mode === 'abacus-add1' && (wNum === spec.vOnes || wNum === spec.vTens)) {
        return `仔细看题！${wNum} 是【能】拨出来的，题目问的是【不可能】的那个哦！`;
      }
      if (spec.mode === 'sym-placeval' && wNum === spec.tens + spec.ones) {
        return `差一点！不能直接数图形个数，★ 1 个就表示 10 哦！`;
      }
    }
    if (spec.tpl === 'strategy-pick') {
      if (spec.mode === 'chars-minmax') {
        return `注意要选 2 个【不同】的字，不能把同一个字写 2 遍哦！`;
      }
      if (spec.mode === 'vehicles') {
        return `把两辆车座位加起来比一比：既要够 ${spec.kids} 人坐，又要空座最少哦！`;
      }
      if (spec.mode === 'poker-make10') {
        return `那一组其实能凑出 10 哦！题目要找【不能】凑出 10 的那一组！`;
      }
    }
    if (spec.tpl === 'interval-growth') {
      if (spec.mode === 'handkerchief' && !spec.askReverse && wNum === spec.n) {
        return `差 1 个！相邻手帕共用夹子，但两头还各要夹住，所以夹子比手帕多 1 个！`;
      }
      if (spec.mode === 'handkerchief' && !spec.askReverse && wNum === spec.n * 2) {
        return `哈哈！中间两块手帕共用 1 个夹子，不用每块都单独拿 2 个哦！`;
      }
      if (spec.mode === 'matchstick-add' && wNum === 4 * spec.k) {
        return `注意共用边！后面每接 1 个正方形只需要再加 3 根小棒，不是 4 根哦！`;
      }
      if (spec.mode === 'bead-box') {
        return `先找出每组重复规律，再把盒子里断开的那一段补齐数一数！`;
      }
    }
    if (spec.tpl === 'linear-pos') {
      if (spec.mode === 'pages' && wNum === spec.b - spec.a) {
        return `差 1 页！直接相减把第 ${spec.a} 页减掉了，两头都读了要 +1 哦！`;
      }
      if (spec.mode === 'mid-parity' && wNum % 2 === 0) {
        return `哈哈踩坑啦！${wNum} 是双数，排一排时正中间是空的，放不下单个圆点哦！`;
      }
      if (spec.mode === 'chase') {
        return `小猫和小老鼠是一起跳的！一步步写出它们每次落到几，找到相同的数！`;
      }
    }
    if (spec.tpl === 'solid-combine') {
      return spec.mode === 'pile-combine'
        ? `先算图 1 + 图 2 一共有 ${spec.total} 块，把块数不对的选项先排除掉！`
        : `别看反上下和左右哦，从最底层往上逐层对照检查！`;
    }
    if (spec.tpl === 'compare-classify') {
      if (spec.mode === 'run-speed') {
        return `哈哈踩坑啦！赛跑时间【越少】跑得【越快】，数字小的才是冠军哦！`;
      }
      if (spec.mode === 'height-box') {
        return `头顶一样齐时，脚下垫的箱子越少，说明本人其实越高哦！`;
      }
      if (spec.mode === 'grid-area') {
        return `别忘了把 2 个斜切半格拼成 1 整格，再把三块草地格数比一比！`;
      }
      return `先找出 3 个相同的共同点，剩下的那 1 个就是异类！`;
    }
    if (spec.tpl === 'mind-logic') {
      if (spec.mode === 'number-web') {
        return `先算已知那两个数加起来是多少，再用总和 ${spec.S} 减去它哦！`;
      }
      if (spec.mode === 'mini-mine') {
        return `先找角上的数字「3」或「0」，看看它周围 8 个格子里有几颗 💣！`;
      }
      return `先钉住最确定的人物位置，再顺着线索一步步排！`;
    }
    return `刚才选的「${wStr}」差一点点，跟着图再看一眼！`;
  }

  /* ==================== 综合题核心入口：全部 18 种题型「三级温柔扶梯分镜」 ==================== */
  // 严格分级：tier 1（思路点拨，不剧透）→ tier 2（还是不会，降维手把手）→ tier 3（温柔揭晓最终答案）

  function buildSteps(q) {
    if (!q) return [];
    const spec = q.coachSpec;
    if (!spec || !spec.tpl) {
      return [{
        tier: 1,
        badge: '💡 思路点拨',
        caption: esc((q.coachTitle || '仔细看提示').slice(0, 18)),
        speak: q.coachText || q.coachTitle || '',
        stageHtml: q.coachVisualHtml || q.visualHtml || '<div class="cs-ai-hero-emo cs-hero-jump">💡</div>',
      }, {
        tier: 3,
        isReveal: true,
        badge: '✨ 答案揭晓',
        caption: esc((q.coachText || '').slice(0, 22)),
        speak: q.coachText || '',
        stageHtml: q.coachVisualHtml || q.visualHtml || '<div class="cs-ai-hero-emo cs-hero-jump">✨</div>',
      }];
    }

    switch (spec.tpl) {
      case 'clock': {
        const { mode, h, nextH } = spec;
        if (mode === 'oclock') {
          return [
            { tier: 1, badge: '💡 先看长针', caption: '蓝色长针指着 <em>12</em> → 整时', speak: '蓝色长分针指着 12，说明是整时。', stageHtml: renderClockAnimSVG(spec, 0) },
            { tier: 2, badge: '🤝 再看短针', caption: '看看红色短针正指着数字几？', speak: '现在盯紧红色短时针，它正指着几？', stageHtml: renderClockAnimSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `短针指着 <em>${h}</em> → <em>${h} 时</em> ✨`, speak: `短针指着 ${h}，所以是 ${h} 时！`, stageHtml: renderClockAnimSVG(spec, 1) },
          ];
        }
        if (mode === 'half') {
          return [
            { tier: 1, badge: '💡 先看长针', caption: '蓝色长针指着 <em>6</em> → 半时', speak: '蓝色长分针指着 6，就是半时。', stageHtml: renderClockAnimSVG(spec, 0) },
            { tier: 2, badge: '🤝 找短针', caption: `看短针「刚刚走过」几，还没到 ${nextH}？`, speak: `红色短时针刚走过谁、还没到 ${nextH}？`, stageHtml: renderClockAnimSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `刚走过 <em>${h}</em> → <em>${h} 时半</em> ✨`, speak: `刚走过 ${h}，所以是 ${h} 时半！`, stageHtml: renderClockAnimSVG(spec, 1) },
          ];
        }
        if (mode === 'almost') {
          return [
            { tier: 1, badge: '💡 看长针', caption: '长针快到 <em>12</em>，还没超过！', speak: '长分针快走到 12，还没超过，是快几时了。', stageHtml: renderClockAnimSVG(spec, 0) },
            { tier: 2, badge: '🤝 看短针', caption: '看短针马上就要指到哪个数字？', speak: '再看红色短针马上指到几？', stageHtml: renderClockAnimSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `短针靠近 <em>${nextH}</em> → <em>快 ${nextH} 时了</em>`, speak: `所以是快 ${nextH} 时了！`, stageHtml: renderClockAnimSVG(spec, 1) },
          ];
        }
        return [
          { tier: 1, badge: '💡 先认现在', caption: `现在短针指着 <em>${h}</em>，是 ${h} 时`, speak: `先认出钟面，现在是 ${h} 时。`, stageHtml: renderClockAnimSVG(spec, 0) },
          { tier: 2, badge: '🤝 顺转 1 格', caption: `过 1 小时，短针顺时针转到几？`, speak: `看红色短针顺时针转 1 大格，指到几？`, stageHtml: renderClockAnimSVG(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `顺转 1 格 → <em>${nextH} 时</em> ✨`, speak: `${h} 加 1 等于 ${nextH} 时！`, stageHtml: renderClockAnimSVG(spec, 1) },
        ];
      }

      case 'placeval': {
        const { useAbacus, n, tens, ones } = spec;
        if (useAbacus) {
          return [
            { tier: 1, badge: '💡 先看十位', caption: `十位有 <em>${tens}</em> 颗珠 → 十位写 <em>${tens}</em>`, speak: `先看十位，有 ${tens} 颗珠子。`, stageHtml: renderPlaceValAnimSVG(spec, 0) },
            {
              tier: 2,
              badge: '🤝 再看个位',
              caption: ones === 0 ? '个位空空的 → 必须写 <em>0</em> 占位!' : `个位有 <em>${ones}</em> 颗珠 → 个位写 <em>${ones}</em>`,
              speak: ones === 0 ? '个位没珠子要写 0 占位！' : `个位有 ${ones} 颗珠子。`,
              stageHtml: renderPlaceValAnimSVG(spec, 1),
            },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `合起来写作 <em>${n}</em> ✨`, speak: `合起来是 ${n}！`, stageHtml: renderPlaceValAnimSVG(spec, 2) },
          ];
        }
        return [
          { tier: 1, badge: '💡 捆就是 10', caption: `<em>${tens}</em> 捆小棒就是 <em>${tens * 10}</em> 根，不用数！`, speak: `一捆就是 10 根，再数右边散着的。`, stageHtml: renderPlaceValAnimSVG(spec, 0) },
          { tier: 2, badge: '🤝 数散着的', caption: `右边散着 <em>${ones}</em> 根 → ${tens * 10} + ${ones} = ?`, speak: `右边散着 ${ones} 根，合起来是多少？`, stageHtml: renderPlaceValAnimSVG(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `<em>${tens * 10} + ${ones} = ${n}</em> 根 ✨`, speak: `一共 ${n} 根！`, stageHtml: renderPlaceValAnimSVG(spec, 2) },
        ];
      }

      case 'compare': {
        const { a, b, diffVal } = spec;
        return [
          { tier: 1, badge: '💡 一一对齐', caption: '用虚线 <em>配成一对一对</em>！', speak: '把上下一样的先用虚线配成一对。', stageHtml: renderCompareAnimSVG(spec, 0) },
          { tier: 2, badge: '🤝 数红框', caption: '数一数橙色框里 <em>多出几个</em>？', speak: '数一数框里多出来的圆点有几个！', stageHtml: renderCompareAnimSVG(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `多出 <em>${diffVal}</em> 个（${Math.max(a, b)}−${Math.min(a, b)}=${diffVal}）`, speak: `多出 ${diffVal} 个！`, stageHtml: renderCompareAnimSVG(spec, 2) },
        ];
      }

      case 'maxfill': {
        const { a, lim, ans } = spec;
        const eqNum = lim - a;
        return [
          { tier: 1, badge: '💡 先避坑', caption: `填 <em>${eqNum}</em> 会一样大 <em>✗ 不行</em>`, speak: `填 ${eqNum} 就一样大了，要小一点！`, stageHtml: renderMaxFillAnimSVG(spec, 0) },
          {
            tier: 2,
            badge: '🤝 退 1 格',
            caption: `要小于 ${lim}，往回 <em>退 1 格</em>！`,
            speak: `比 ${eqNum} 少 1 是几？`,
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
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `最大填 <em>${ans}</em>（${ans}+${a}=${ans + a}&lt;${lim}）`, speak: `最大填 ${ans}！`, stageHtml: renderMaxFillAnimSVG(spec, 2) },
        ];
      }

      case 'voxel': {
        const { mode, count, need, total, used, ans } = spec;
        if (mode === 'count') {
          return [
            { tier: 1, badge: '💡 分层看', caption: '上层掀开！别漏红橙色 <em>「藏!」</em> 块', speak: '把上层掀起来，数数一共有几块！', stageHtml: renderVoxelAnimSVG(spec, 0) },
            { tier: 2, badge: '🤝 分层加', caption: '看右边每层块数，把它们 <em>加起来</em>！', speak: '把右边每层的块数加在一起！', stageHtml: renderVoxelAnimSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `合起来一共 <em>${count}</em> 个小正方体 ✨`, speak: `一共 ${count} 个！`, stageHtml: renderVoxelAnimSVG(spec, 1) },
          ];
        }
        if (mode === 'missing') {
          return [
            { tier: 1, badge: '💡 拼满要 8 块', caption: '先分层数清：现在已有几块？', speak: '拼满大正方体要 8 块，先数现在有几块。', stageHtml: renderVoxelAnimSVG(spec, 0) },
            { tier: 2, badge: '🤝 绿色补块', caption: '数一数空中落下的 <em>绿色缺块</em> 有几个？', speak: '数一数落进去的绿色方块有几块！', stageHtml: renderVoxelAnimSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `<em>8 − ${count} = ${need}</em> 块 ✨`, speak: `还需要 ${need} 块！`, stageHtml: renderVoxelAnimSVG(spec, 2) },
          ];
        }
        return [
          { tier: 1, badge: '💡 先数积木', caption: '上层掀开，先数清 <em>用了几块</em>！', speak: '先把积木分层拆开数清用了几块。', stageHtml: renderVoxelAnimSVG(spec, 0) },
          { tier: 2, badge: '🤝 划掉已用', caption: `总共 ${total} 划掉 ${used}，数剩几个绿块？`, speak: `划掉用掉的 ${used} 个，还剩几个？`, stageHtml: renderVoxelAnimSVG(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `还剩 <em>${total} − ${used} = ${ans}</em> 个 ✨`, speak: `还剩 ${ans} 个！`, stageHtml: renderVoxelAnimSVG(spec, 2) },
        ];
      }

      case 'gridpath': {
        const { refSym, targetSym, useReverse, reverseHint } = spec;
        const dirText = { down: '往下走 1 格', up: '往上走 1 格', left: '往左走 1 格', right: '往右走 1 格' }[spec.arrowDir] || '走 1 格';
        return [
          {
            tier: 1,
            badge: '💡 找起点',
            caption: useReverse ? `反话正说：<em>${esc(reverseHint)}</em>` : `先找到参考图形 <em>${esc(refSym)}</em>`,
            speak: useReverse ? `${reverseHint}。` : `先找到 ${refSym}。`,
            stageHtml: renderGridPathSVG(spec, 0),
          },
          { tier: 2, badge: '🤝 跟着箭头', caption: `从 ${esc(refSym)} 出发 <em>${dirText}</em>！`, speak: `顺着橙色箭头${dirText}！`, stageHtml: renderGridPathSVG(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `绿色格子就是 <em>${esc(targetSym)}</em> 的家 ✨`, speak: `点绿色格子放入 ${targetSym}！`, stageHtml: renderGridPathSVG(spec, 2) },
        ];
      }

      case 'solidfeat': {
        const m = spec.mode;
        const stepsMap = {
          fold4: [
            { tier: 1, badge: '💡 数平面', caption: '虚线分出 <em>4 个长方形</em> 侧面', speak: '虚线把纸分成了 4 个平平的长方形。', stageHtml: renderSolidFeatureSVG(spec, 0) },
            { tier: 2, badge: '🤝 想一想', caption: '折起 4 条直直的棱，像哪种积木？', speak: '有 4 条直直的棱，是哪一种立体？', stageHtml: renderSolidFeatureSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: '围成竖立的 <em>长方体</em> ✨', speak: '是长方体！', stageHtml: renderSolidFeatureSVG(spec, 2) },
          ],
          roll0: [
            { tier: 1, badge: '💡 看折痕', caption: '没有折痕 → <em>没有尖尖的棱</em>', speak: '平滑卷起来没有棱角。', stageHtml: renderSolidFeatureSVG(spec, 0) },
            { tier: 2, badge: '🤝 想一想', caption: '弯弯一圈、两头圆圆的像什么？', speak: '弯弯一圈两头圆，是什么形状？', stageHtml: renderSolidFeatureSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: '平滑卷起来就是 <em>圆柱</em> ✨', speak: '是圆柱！', stageHtml: renderSolidFeatureSVG(spec, 2) },
          ],
          'stamp-circle': [
            { tier: 1, badge: '💡 找平底', caption: '印图案必须有 <em>平平的圆底面</em>！', speak: '要想印出圆形，底面必须平平的。', stageHtml: renderSolidFeatureSVG(spec, 0) },
            { tier: 2, badge: '🤝 看演示', caption: '球会乱滚印不出，左边是谁在盖章？', speak: '看看左边平底盖章的是谁？', stageHtml: renderSolidFeatureSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: '<em>圆柱</em> 平底一按出圆 ✨', speak: '选圆柱！', stageHtml: renderSolidFeatureSVG(spec, 2) },
          ],
          stable: [
            { tier: 1, badge: '💡 看底部', caption: '谁垫在下面会 <em>咕噜噜滚走</em>？', speak: '先看最底下的积木，谁容易滚？', stageHtml: renderSolidFeatureSVG(spec, 0) },
            { tier: 2, badge: '🤝 找平面', caption: '把会滚的排除掉，留 <em>平面贴平面</em>！', speak: '排除掉球和横圆柱！', stageHtml: renderSolidFeatureSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: '<em>长方体在下</em> 平面贴合最稳 ✨', speak: '长方体在下最稳！', stageHtml: renderSolidFeatureSVG(spec, 2) },
          ],
        };
        return stepsMap[m] || stepsMap.stable;
      }

      case 'spotlight': {
        const { name, targetName, ans } = spec;
        return [
          { tier: 1, badge: '💡 探照灯', caption: `只点亮 <em>${esc(targetName)}</em>，自己数一数！`, speak: `别的图形变暗啦，自己数一数亮着的${targetName}！`, stageHtml: renderSpotlightPicSVG(spec, 0) },
          { tier: 2, badge: '🤝 红点标记', caption: `跟着红星逐个点，不重不漏！`, speak: `跟着红星从上往下数！`, stageHtml: renderSpotlightPicSVG(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `一共有 <em>${ans}</em> 个${esc(targetName)} ✨`, speak: `一共 ${ans} 个！`, stageHtml: renderSpotlightPicSVG(spec, 2) },
        ];
      }

      case 'seq': {
        const { unit, names, ansType, ask2nd } = spec;
        return [
          { tier: 1, badge: '💡 框一组', caption: `每 <em>${unit.length} 个</em> 一组重复出现！`, speak: `每 ${unit.length} 个框成一组。`, stageHtml: renderSeqAnimHTML(spec, 0) },
          { tier: 2, badge: '🤝 顺着排', caption: `照着每组顺序，${ask2nd ? '往后第 2 个' : '下一个'}是谁？`, speak: `照着每组的顺序接下去！`, stageHtml: renderSeqAnimHTML(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `答案正好是 <em>${esc(names[ansType])}</em> ✨`, speak: `是 ${names[ansType]}！`, stageHtml: renderSeqAnimHTML(spec, 2) },
        ];
      }

      case 'eqbar': {
        const { isRemainMode, askMost, winner } = spec;
        return [
          { tier: 1, badge: '💡 原本一样', caption: '先想成 3 根 <em>一样长</em> 的条条', speak: '三人原本分到同样多。', stageHtml: renderEqualBarAnimSVG(spec, 0) },
          {
            tier: 2,
            badge: '🤝 比长短',
            caption: isRemainMode
              ? `比橙色吃掉的：谁的 <em>最${askMost ? '长' : '短'}</em>？`
              : `比绿色剩下的：谁的 <em>最${askMost ? '长' : '短'}</em>？`,
            speak: `比一比谁的彩色条条最${askMost ? '长' : '短'}！`,
            stageHtml: renderEqualBarAnimSVG(spec, 1),
          },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `👑 答案是 <em>${esc(winner)}</em> ✨`, speak: `所以是 ${winner}！`, stageHtml: renderEqualBarAnimSVG(spec, 2) },
        ];
      }

      case 'scale': {
        const { items, askLight, ans } = spec;
        return [
          { tier: 1, badge: '💡 左天平', caption: `沉下去更重：<em>${esc(items[0])} &gt; ${esc(items[1])}</em>`, speak: `${items[0]} 比 ${items[1]} 重。`, stageHtml: renderScaleAnimSVG(spec, 0) },
          { tier: 2, badge: '🤝 右天平', caption: `沉下去更重：<em>${esc(items[1])} &gt; ${esc(items[2])}</em>`, speak: `${items[1]} 比 ${items[2]} 重，谁最${askLight ? '轻' : '重'}？`, stageHtml: renderScaleAnimSVG(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `最${askLight ? '轻' : '重'}的是 <em>${esc(ans)}</em> ✨`, speak: `最${askLight ? '轻' : '重'}的是 ${ans}！`, stageHtml: renderScaleAnimSVG(spec, 2) },
        ];
      }

      case 'dotpat': {
        const { ans, rule } = spec;
        return [
          { tier: 1, badge: '💡 找跳数', caption: '看下面胶囊：每次 <em>多画几个点</em>？', speak: '看每一幅比前一幅多了几个黑点。', stageHtml: renderDotPatAnimHTML(spec, 0) },
          { tier: 2, badge: '🤝 算下一幅', caption: '按最后那个「+」号算一算！', speak: '顺着规律再加一次是多少？', stageHtml: renderDotPatAnimHTML(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `第 4 幅一共 <em>${ans}</em> 个黑点 ✨`, speak: rule, stageHtml: renderDotPatAnimHTML(spec, 2) },
        ];
      }

      case 'brace': {
        const { mode, left, right, total } = spec;
        const isPart = mode === 'find-part';
        return [
          {
            tier: 1,
            badge: '💡 找问号',
            caption: isPart ? '问号在 <em>上面</em> → 求部分！' : '问号在 <em>下面</em> → 求一共！',
            speak: isPart ? '问号在上面是求部分。' : '问号在下面是求一共。',
            stageHtml: renderBraceAnimSVG(spec, 0),
          },
          {
            tier: 2,
            badge: '🤝 选方法',
            caption: isPart ? `用减法：<em>${total} − ${right} = ?</em>` : `用加法：<em>${left} + ${right} = ?</em>`,
            speak: isPart ? '求部分用减法！' : '求一共用加法！',
            stageHtml: renderBraceAnimSVG(spec, 1),
            choice: {
              prompt: '这道题应该用加法还是减法？',
              options: [
                { label: '➕ 加法（合起来）', ok: !isPart },
                { label: '➖ 减法（求部分）', ok: isPart },
              ],
              okMsg: isPart ? '答对啦！求部分用减法 ✨' : '答对啦！求一共用加法 ✨',
              wrongMsg: isPart ? '一共已经知道啦，求里面部分要用减法哦～' : '问号在大括号最下面，合起来用加法哦～',
            },
          },
          {
            tier: 3,
            isReveal: true,
            badge: '✨ 答案揭晓',
            caption: isPart ? `<em>${total} − ${right} = ${left}</em> ✨` : `<em>${left} + ${right} = ${total}</em> ✨`,
            speak: isPart ? `${total} 减 ${right} 等于 ${left}！` : `${left} 加 ${right} 等于 ${total}！`,
            stageHtml: renderBraceAnimSVG(spec, 2),
          },
        ];
      }

      case 'threeeq': {
        const { a, b, sum } = spec;
        return [
          { tier: 1, badge: '💡 去重规律', caption: '两道加法意思一样 → <em>只写 1 道加</em>', speak: '两道加法意思一样，只写 1 道加法。', stageHtml: renderThreeEqAnimSVG(spec, 0) },
          { tier: 2, badge: '🤝 1 加配 2 减', caption: `1 道加法配 <em>2 道不同的减法</em>！`, speak: `用总数 ${sum} 分别减去 ${a} 和 ${b}！`, stageHtml: renderThreeEqAnimSVG(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `<em>${sum}−${a}=${b}</em> 与 <em>${sum}−${b}=${a}</em> ✨`, speak: `两道减法是 ${sum} 减 ${a} 和 ${sum} 减 ${b}！`, stageHtml: renderThreeEqAnimSVG(spec, 2) },
        ];
      }

      case 'queue': {
        const { mode, a, b, kid, ans } = spec;
        if (mode === 'front-back') {
          return [
            { tier: 1, badge: '💡 画小人', caption: `前 <em>${a}</em> 人 + 后 <em>${b}</em> 人，别忘中间的 <em>${esc(kid)}</em>！`, speak: `前面 ${a} 人后面 ${b} 人，还要算上中间的自己。`, stageHtml: renderQueueAnimSVG(spec, 0) },
            {
              tier: 2,
              badge: '🤝 加还是减',
              caption: `全队人数：<em>${a} + ${b} + 1 = ?</em>`,
              speak: `别忘把 ${kid} 自己加进去！`,
              stageHtml: renderQueueAnimSVG(spec, 1),
              choice: {
                prompt: `算全队人数，要怎么处理${kid}自己？`,
                options: [
                  { label: '➕ 加上自己 (+1)', ok: true },
                  { label: '➖ 减掉自己 (−1)', ok: false },
                ],
                okMsg: '完全正确！前面后面都没算自己，要 +1 ✨',
                wrongMsg: '前面和后面都没数到自己，要加上哦～',
              },
            },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `<em>${a} + ${b} + 1 = ${ans}</em> 人 ✨`, speak: `一共 ${ans} 人！`, stageHtml: renderQueueAnimSVG(spec, 2) },
          ];
        }
        if (mode === 'overlap') {
          return [
            { tier: 1, badge: '💡 找重复', caption: `从前数又从后数，<em>${esc(kid)} 数了 2 次!</em>`, speak: `${kid} 被重复数了两次！`, stageHtml: renderQueueAnimSVG(spec, 0) },
            { tier: 2, badge: '🤝 减掉 1 次', caption: `去掉多算的 1 次：<em>${a} + ${b} − 1 = ?</em>`, speak: `所以要 ${a} 加 ${b} 再减 1！`, stageHtml: renderQueueAnimSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `<em>${a} + ${b} − 1 = ${ans}</em> 人 ✨`, speak: `一共 ${ans} 人！`, stageHtml: renderQueueAnimSVG(spec, 2) },
          ];
        }
        return [
          { tier: 1, badge: '💡 划两头', caption: `「之间」<em>不算</em> 第 ${a} 和第 ${b} 两头！`, speak: '两头这两个人都不算哦。', stageHtml: renderQueueAnimSVG(spec, 0) },
          { tier: 2, badge: '🤝 数绿球', caption: '自己数一数中间有几个绿球？', speak: '数一数中间亮着的绿球有几个！', stageHtml: renderQueueAnimSVG(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `<em>${b} − ${a} − 1 = ${ans}</em> 名 ✨`, speak: `中间有 ${ans} 名！`, stageHtml: renderQueueAnimSVG(spec, 2) },
        ];
      }

      case 'move-or-rev': {
        if (spec.mode === 'move') {
          const { n1, n2, big, small, give } = spec;
          const extra = big - small;
          return [
            { tier: 1, badge: '💡 先找多出', caption: `${esc(n1)} 多出 <em>${extra}</em> 颗，不能全给哦！`, speak: `${n1} 多出 ${extra} 颗，不能全给出去。`, stageHtml: renderMoveToEqualSVG(spec, 0) },
            {
              tier: 2,
              badge: '🤝 对半分',
              caption: `把多出的 <em>${extra}</em> 颗 <em>对半分一半</em>！`,
              speak: `把多出的 ${extra} 颗分一半是几颗？`,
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
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `给 ${esc(n2)} <em>${give}</em> 颗，两人都是 ${small + give} 颗 ✨`, speak: `给 ${give} 颗就同样多啦！`, stageHtml: renderMoveToEqualSVG(spec, 2) },
          ];
        }
        const { gave, left, orig } = spec;
        return [
          { tier: 1, badge: '💡 看两段', caption: `原来的分成：送走 <em>${gave}</em> + 还剩 <em>${left}</em>`, speak: `送走的 ${gave} 张和剩下的 ${left} 张原本在一起。`, stageHtml: renderReverseMergeSVG(spec, 0) },
          { tier: 2, badge: '🤝 合起来', caption: `求「原来」用加法：<em>${gave} + ${left} = ?</em>`, speak: `把两部分合起来，${gave} 加 ${left} 是多少？`, stageHtml: renderReverseMergeSVG(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `原来有 <em>${gave} + ${left} = ${orig}</em> 张 ✨`, speak: `原来有 ${orig} 张！`, stageHtml: renderReverseMergeSVG(spec, 2) },
        ];
      }

      case 'coin': {
        const { mode, bills, ones, jiao5, total, pay, price, change } = spec;
        if (mode === 'change') {
          return [
            { tier: 1, badge: '💡 找零用减法', caption: `付 <em>${pay}</em> 元花掉 <em>${price}</em> 元，用减法！`, speak: `找零钱就是付的钱减去花掉的钱。`, stageHtml: renderCoinAnimSVG(spec, 0) },
            {
              tier: 2,
              badge: '🤝 列算式',
              caption: `算一算：<em>${pay} − ${price} = ?</em>`,
              speak: `${pay} 减 ${price} 等于多少？`,
              stageHtml: renderCoinAnimSVG(spec, 1),
              choice: {
                prompt: '买东西算找回多少钱，用加法还是减法？',
                options: [
                  { label: '➖ 减法（付−花）', ok: true },
                  { label: '➕ 加法（付+花）', ok: false },
                ],
                okMsg: `对啦！算 ${pay} − ${price} 就知道找回几元 ✨`,
                wrongMsg: `钱花出去会变少，算找回要用减法哦～`,
              },
            },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `应找回 <em>${pay} − ${price} = ${change}</em> 元 ✨`, speak: `应找回 ${change} 元！`, stageHtml: renderCoinAnimSVG(spec, 2) },
          ];
        }
        const billSum = (bills || []).reduce((s, v) => s + v, 0);
        const hasJiao = (jiao5 || 0) >= 2;
        return [
          { tier: 1, badge: '💡 先数大纸币', caption: `先算大面额纸币：一共 <em>${billSum}</em> 元！`, speak: `先数大的纸币，一共 ${billSum} 元。`, stageHtml: renderCoinAnimSVG(spec, 0) },
          {
            tier: 2,
            badge: hasJiao ? '🤝 5角变1元' : '🤝 加上硬币',
            caption: hasJiao ? '记住：<em>2 枚 5 角 = 1 元</em>，合起来算！' : `大纸币 ${billSum} 元 + ${ones} 枚 1 元 = ?`,
            speak: hasJiao ? '两枚 5 角刚好凑成 1 元，再和纸币加起来！' : `把纸币和 1 元硬币加在一起！`,
            stageHtml: renderCoinAnimSVG(spec, 1),
          },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `合起来一共 <em>${total}</em> 元 ✨`, speak: `一共 ${total} 元！`, stageHtml: renderCoinAnimSVG(spec, 2) },
        ];
      }

      case 'symbol-replace': {
        if (spec.mode === 'quant-scale') {
          return [
            { tier: 1, badge: '💡 打包代换', caption: '把天平①的等量关系 <em>换进天平②</em>！', speak: spec.step1Text, stageHtml: renderSymbolReplaceCoachSVG(spec, 0) },
            { tier: 2, badge: '🤝 全部换算', caption: `都换成 <em>${esc(spec.c3)}</em> 再相加！`, speak: spec.step2Text, stageHtml: renderSymbolReplaceCoachSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `需要放 <em>${spec.ans} 个 ${esc(spec.c3)}</em> ✨`, speak: `答案是 ${spec.ans} 个！`, stageHtml: renderSymbolReplaceCoachSVG(spec, 2) },
          ];
        }
        if (spec.mode === 'eq3') {
          return [
            { tier: 1, badge: '💡 先破前两关', caption: `一步步破译：<em>${esc(spec.step1Text)}</em>`, speak: spec.step1Text, stageHtml: renderSymbolReplaceCoachSVG(spec, 0) },
            { tier: 2, badge: '🤝 代进第 3 条', caption: `代入得 <em>${esc(spec.step2Text)}</em>`, speak: `代入第三条算式算一算！`, stageHtml: renderSymbolReplaceCoachSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `<em>${esc(spec.c3)} = ${spec.c}</em> ✨`, speak: `所以结果是 ${spec.c}！`, stageHtml: renderSymbolReplaceCoachSVG(spec, 2) },
          ];
        }
        return [
          { tier: 1, badge: '💡 先破第 1 条', caption: `先算单一图形：<em>${esc(spec.c1)} = ${spec.v1}</em>`, speak: `先从第一条算式算出第一个图形等于 ${spec.v1}。`, stageHtml: renderSymbolReplaceCoachSVG(spec, 0) },
          { tier: 2, badge: '🤝 代进第 2 条', caption: `把 ${esc(spec.c1)} 换成 <em>${spec.v1}</em> 再算 ${esc(spec.c2)}！`, speak: `把 ${spec.v1} 代进第二条算式！`, stageHtml: renderSymbolReplaceCoachSVG(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `<em>${esc(spec.c2)} = ${spec.v2}</em> ✨`, speak: `答案是 ${spec.v2}！`, stageHtml: renderSymbolReplaceCoachSVG(spec, 2) },
        ];
      }

      case 'calc-reason': {
        if (spec.mode === 'step-reverse') {
          return [
            { tier: 1, badge: '💡 拆解回看', caption: `${esc(spec.hintStep1)}`, speak: spec.hintStep1, stageHtml: renderCalcReasonCoachSVG(spec, 0) },
            { tier: 2, badge: '🤝 拼回原式', caption: `${esc(spec.hintStep2)}`, speak: spec.hintStep2, stageHtml: renderCalcReasonCoachSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `原算式是 <em>${esc(spec.ansExpr)}</em> ✨`, speak: `原算式是 ${spec.ansExpr}！`, stageHtml: renderCalcReasonCoachSVG(spec, 2) },
          ];
        }
        if (spec.mode === 'abacus-add1') {
          return [
            { tier: 1, badge: '💡 找 2 个去处', caption: `珠子放十位变 <em>${spec.vTens}</em>，放个位变 <em>${spec.vOnes}</em>`, speak: `再拨一颗珠子只能放十位变成 ${spec.vTens}，或放个位变成 ${spec.vOnes}。`, stageHtml: renderCalcReasonCoachSVG(spec, 0) },
            { tier: 2, badge: '🤝 排除能拨的', caption: `划掉 ${spec.vOnes} 和 ${spec.vTens}，剩下的就是不可能！`, speak: `排除掉能拨出来的两个数，剩下的就是答案！`, stageHtml: renderCalcReasonCoachSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `不可能表示 <em>${spec.ans}</em> ✨`, speak: `不可能表示 ${spec.ans}！`, stageHtml: renderCalcReasonCoachSVG(spec, 2) },
          ];
        }
        if (spec.mode === 'abacus-count') {
          return [
            { tier: 1, badge: '💡 十位顶 10', caption: `十位只需 <em>1 颗珠</em> 就能表示 10！`, speak: `记住十位上一颗珠子就代表 10。`, stageHtml: renderCalcReasonCoachSVG(spec, 0) },
            {
              tier: 2,
              badge: '🤝 加起珠子数',
              caption: `十位 1 颗 + 个位 <em>${spec.ones}</em> 颗 = ?`,
              speak: `十位 1 颗加上个位 ${spec.ones} 颗，一共几颗？`,
              stageHtml: renderCalcReasonCoachSVG(spec, 1),
              choice: {
                prompt: `十位拨 1 颗，个位拨 ${spec.ones} 颗，共几颗珠子？`,
                options: [
                  { label: `${spec.ans} 颗`, ok: true },
                  { label: `${spec.n} 颗`, ok: false },
                ],
                okMsg: `太聪明了！1 + ${spec.ones} = ${spec.ans} 颗 ✨`,
                wrongMsg: `十位 1 颗就顶 10，不需要拨 ${spec.n} 颗哦～`,
              },
            },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `一共只需 <em>${spec.ans} 颗</em> 珠子 ✨`, speak: `一共需要 ${spec.ans} 颗珠子！`, stageHtml: renderCalcReasonCoachSVG(spec, 2) },
          ];
        }
        if (spec.mode === 'sym-placeval') {
          return [
            { tier: 1, badge: '💡 先看大符号', caption: `<em>${spec.tens}</em> 个 ★ = <em>${spec.tens * 10}</em>`, speak: `1 个五角星表示 10。`, stageHtml: renderCalcReasonCoachSVG(spec, 0) },
            { tier: 2, badge: '🤝 加上小圆点', caption: `再加上 <em>${spec.ones}</em> 个 ● → ${spec.tens * 10} + ${spec.ones} = ?`, speak: `再加上 ${spec.ones} 个圆点是多少？`, stageHtml: renderCalcReasonCoachSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `一共表示 <em>${spec.ans}</em> ✨`, speak: `一共表示 ${spec.ans}！`, stageHtml: renderCalcReasonCoachSVG(spec, 2) },
          ];
        }
        return [
          { tier: 1, badge: '💡 明确目标', caption: `先算准结果：<em>${spec.total} − ${spec.cut} = ${spec.ans}</em>`, speak: `先记住目标算式是 ${spec.total} 减 ${spec.cut} 等于 ${spec.ans}。`, stageHtml: renderCalcReasonCoachSVG(spec, 0) },
          { tier: 2, badge: '🤝 逐个找漏洞', caption: '核对划掉数量、起跳起点和加法口诀！', speak: `一张张检查，找出画错或算错的那张卡片！`, stageHtml: renderCalcReasonCoachSVG(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `<em>${esc(spec.winLabel)}</em> 不能算出 ✨`, speak: `${spec.winLabel} 不能算出，因为 ${spec.winDesc}`, stageHtml: renderCalcReasonCoachSVG(spec, 2) },
        ];
      }

      case 'strategy-pick': {
        if (spec.mode === 'vehicles') {
          return [
            { tier: 1, badge: '💡 分别相加', caption: '先把每两辆车的 <em>总座位数</em> 算出来！', speak: `先把每两辆车的座位数加一加。`, stageHtml: renderStrategyPickCoachSVG(spec, 0) },
            { tier: 2, badge: '🤝 比空座最少', caption: `坐得下 ${spec.kids} 人，还要挑 <em>空座最少</em> 的！`, speak: `选出大于等于 ${spec.kids} 且最接近 ${spec.kids} 的组合！`, stageHtml: renderStrategyPickCoachSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `选 <em>${esc(spec.bestLabel)}</em> 最合适 ✨`, speak: `选 ${spec.bestLabel} 最合适！`, stageHtml: renderStrategyPickCoachSVG(spec, 2) },
          ];
        }
        if (spec.mode === 'chars-minmax') {
          const word = spec.askMin ? '最少' : '最多';
          return [
            { tier: 1, badge: '💡 先排大小', caption: '把 4 个生字的笔画 <em>从小到大排好队</em>！', speak: `先把四个字的笔画从小到大排好队。`, stageHtml: renderStrategyPickCoachSVG(spec, 0) },
            { tier: 2, badge: '🤝 挑两个不同', caption: `要选 2 个不同字，挑 <em>${spec.askMin ? '最小' : '最大'}的 2 个</em>！`, speak: `挑出${spec.askMin ? '最小' : '最大'}的两个不同字加起来！`, stageHtml: renderStrategyPickCoachSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `${word}是 <em>${spec.pair[0].strokes} + ${spec.pair[1].strokes} = ${spec.ans} 笔</em> ✨`, speak: `${word}是 ${spec.ans} 笔！`, stageHtml: renderStrategyPickCoachSVG(spec, 2) },
          ];
        }
        return [
          { tier: 1, badge: '💡 先找好朋友', caption: '先在每组里找 <em>2 张凑 10</em>，再试 3 张！', speak: `在每组牌里先找两张凑十好朋友，找不到再试三张合十。`, stageHtml: renderStrategyPickCoachSVG(spec, 0) },
          { tier: 2, badge: '🤝 划掉能凑的', caption: '能凑出 10 的两组画 ✓，看谁凑不出！', speak: `把能凑出 10 的两组排除掉！`, stageHtml: renderStrategyPickCoachSVG(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `<em>${esc(spec.badLabel)}</em> 凑不出 10 ✨`, speak: `${spec.badLabel} 凑不出 10！`, stageHtml: renderStrategyPickCoachSVG(spec, 2) },
        ];
      }

      case 'interval-growth': {
        if (spec.mode === 'handkerchief') {
          return [
            { tier: 1, badge: '💡 找规律', caption: '1块配2夹、2块配3夹 → <em>夹子比手帕多 1</em>！', speak: `观察规律，夹子永远比手帕多 1 个。`, stageHtml: renderIntervalGrowthCoachSVG(spec, 0) },
            {
              tier: 2,
              badge: '🤝 用规律算',
              caption: spec.askReverse ? `手帕 = ${spec.clips} − 1 = ?` : `夹子 = ${spec.n} + 1 = ?`,
              speak: spec.askReverse ? `用夹子数减 1 就是手帕块数！` : `用手帕块数加 1 就是夹子个数！`,
              stageHtml: renderIntervalGrowthCoachSVG(spec, 1),
              choice: {
                prompt: '相邻两块手帕共用夹子，夹子数比手帕数？',
                options: [
                  { label: '多 1 个', ok: true },
                  { label: '一样多', ok: false },
                ],
                okMsg: '太棒了！夹子永远比手帕多 1 个 ✨',
                wrongMsg: '数一数 1 块手帕用 2 个夹子，比手帕多 1 个哦～',
              },
            },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `答案是 <em>${spec.ans}</em> ✨`, speak: `答案是 ${spec.ans}！`, stageHtml: renderIntervalGrowthCoachSVG(spec, 2) },
          ];
        }
        if (spec.mode === 'matchstick-add') {
          return [
            { tier: 1, badge: '💡 看共享边', caption: `后面每接 1 个正方形，只需加 <em>${spec.step} 根</em>！`, speak: `因为共用一条边，后面每加一个正方形只需要 3 根小棒。`, stageHtml: renderIntervalGrowthCoachSVG(spec, 0) },
            { tier: 2, badge: '🤝 连加起来', caption: `再摆 ${spec.k} 个：<em>${Array(spec.k).fill(spec.step).join(' + ')} = ?</em>`, speak: `把 ${spec.k} 个 3 加起来是多少？`, stageHtml: renderIntervalGrowthCoachSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `还需要 <em>${spec.ans} 根</em>小棒 ✨`, speak: `还需要 ${spec.ans} 根小棒！`, stageHtml: renderIntervalGrowthCoachSVG(spec, 2) },
          ];
        }
        if (spec.mode === 'matchstick-seq') {
          return [
            { tier: 1, badge: '💡 找跳数', caption: `每多摆 1 个${esc(spec.shapeName)}，小棒每次 <em>+${spec.step}</em>！`, speak: `观察每次增加了 ${spec.step} 根小棒。`, stageHtml: renderIntervalGrowthCoachSVG(spec, 0) },
            { tier: 2, badge: '🤝 顺着往后加', caption: `顺着每次 +${spec.step} 推到第 ${spec.n} 个！`, speak: `顺着每次加 ${spec.step} 往后算！`, stageHtml: renderIntervalGrowthCoachSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `一共需要 <em>${spec.ans} 根</em> ✨`, speak: `一共需要 ${spec.ans} 根小棒！`, stageHtml: renderIntervalGrowthCoachSVG(spec, 2) },
          ];
        }
        return [
          { tier: 1, badge: '💡 先分组', caption: `每 <em>${spec.period} 颗</em> 一组（${esc(spec.unitDesc)}）重复！`, speak: `先看左边找出规律，每 ${spec.period} 颗为一组。`, stageHtml: renderIntervalGrowthCoachSVG(spec, 0) },
          { tier: 2, badge: '🤝 透视盒子', caption: '把盒子里断开的珠子补齐，数数有几颗！', speak: `打开盒子看看补齐了哪几颗珠子！`, stageHtml: renderIntervalGrowthCoachSVG(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `盒子里最少藏了 <em>${spec.ans} 颗</em> ✨`, speak: `最少藏了 ${spec.ans} 颗珠子！`, stageHtml: renderIntervalGrowthCoachSVG(spec, 2) },
        ];
      }

      case 'linear-pos': {
        if (spec.mode === 'chase') {
          return [
            { tier: 1, badge: '💡 同步列表', caption: `第 1 跳：🐱 到 <em>${spec.catPath[0]}</em>，🐭 到 <em>${spec.mousePath[0]}</em>`, speak: `一次一次同步写出小猫和小老鼠的落点。`, stageHtml: renderLinearPosCoachSVG(spec, 0) },
            { tier: 2, badge: '🤝 接着往下跳', caption: '再跳几步，看它们在哪个数相遇？', speak: `继续同步往后跳，看看在哪个数撞在一起！`, stageHtml: renderLinearPosCoachSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `第 ${spec.jumps} 跳在 <em>${spec.meet}</em> 追上 ✨`, speak: `小猫跳到 ${spec.meet} 时追上小老鼠！`, stageHtml: renderLinearPosCoachSVG(spec, 2) },
          ];
        }
        if (spec.mode === 'mid-parity') {
          return [
            { tier: 1, badge: '💡 对称秘密', caption: '● 在正中间 → 左右一样多 → <em>总数必是单数</em>！', speak: `圆点在正中间，左右两边个数相同，加上中间一个，总数一定是单数。`, stageHtml: renderLinearPosCoachSVG(spec, 0) },
            { tier: 2, badge: '🤝 排除双数', caption: `在 ${spec.low} 和 ${spec.high} 之间找【单数】！`, speak: `把双数和超范围的数都排除掉！`, stageHtml: renderLinearPosCoachSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `可能是 <em>${spec.ans} 个</em> ✨`, speak: `可能是 ${spec.ans} 个！`, stageHtml: renderLinearPosCoachSVG(spec, 2) },
          ];
        }
        if (spec.mode === 'pages') {
          return [
            { tier: 1, badge: '💡 两头都算', caption: `第 ${spec.a} 页和第 ${spec.b} 页 <em>都读了</em>！`, speak: `第 ${spec.a} 页自己也读了，不能直接减完就结束。`, stageHtml: renderLinearPosCoachSVG(spec, 0) },
            {
              tier: 2,
              badge: '🤝 别忘 +1',
              caption: `大数减小数再加 1：<em>${spec.b} − ${spec.a} + 1 = ?</em>`,
              speak: `用 ${spec.b} 减 ${spec.a} 再加 1 是多少？`,
              stageHtml: renderLinearPosCoachSVG(spec, 1),
              choice: {
                prompt: `算从第 ${spec.a} 页到第 ${spec.b} 页一共读了几页？`,
                options: [
                  { label: `${spec.b} − ${spec.a} + 1`, ok: true },
                  { label: `${spec.b} − ${spec.a}`, ok: false },
                ],
                okMsg: `太稳啦！两头都算必须 +1 ✨`,
                wrongMsg: `直接相减会把第 ${spec.a} 页减掉，要加回 1 哦～`,
              },
            },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `一共读了 <em>${spec.ans} 页</em> ✨`, speak: `一共读了 ${spec.ans} 页！`, stageHtml: renderLinearPosCoachSVG(spec, 2) },
          ];
        }
        return [
          { tier: 1, badge: '💡 找基准', caption: '顺着数轴起点和方向一步步数！', speak: q.coachTitle, stageHtml: renderLinearPosCoachSVG(spec, 0) },
          { tier: 2, badge: '🤝 跟着算', caption: '核对每一步的方向和格数！', speak: q.coachText, stageHtml: renderLinearPosCoachSVG(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `答案揭晓 ✨`, speak: q.coachText, stageHtml: renderLinearPosCoachSVG(spec, 2) },
        ];
      }

      case 'solid-combine': {
        if (spec.mode === 'pile-combine') {
          return [
            { tier: 1, badge: '💡 先算总块数', caption: `图 1（${spec.c1}块）+ 图 2（${spec.c2}块）= <em>${spec.total} 块</em>！`, speak: `先把两堆积木的块数加起来，一共 ${spec.total} 块。`, stageHtml: renderSolidCombineCoachSVG(spec, 0) },
            { tier: 2, badge: '🤝 排除错块数', caption: `数选项块数，只留 <em>${spec.total} 块</em> 的图形！`, speak: `把不是 ${spec.total} 块的选项排除掉！`, stageHtml: renderSolidCombineCoachSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `拼出的是 <em>${esc(spec.winLabel)}</em> ✨`, speak: `拼出的是 ${spec.winLabel}！`, stageHtml: renderSolidCombineCoachSVG(spec, 2) },
          ];
        }
        return [
          { tier: 1, badge: '💡 排好层次', caption: '从最下面一层一层往上看！', speak: q.coachTitle, stageHtml: renderSolidCombineCoachSVG(spec, 0) },
          { tier: 2, badge: '🤝 逐层核对', caption: '对照上下位置和左右方向排除错误图！', speak: q.coachText, stageHtml: renderSolidCombineCoachSVG(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `正确摆法是 <em>${esc(spec.winLabel)}</em> ✨`, speak: `正确摆法是 ${spec.winLabel}！`, stageHtml: renderSolidCombineCoachSVG(spec, 2) },
        ];
      }

      case 'compare-classify': {
        if (spec.mode === 'run-speed') {
          return [
            { tier: 1, badge: '💡 防踩坑', caption: '赛跑成绩：用时 <em>越少</em> 跑得 <em>越快</em>！', speak: '赛跑比的是谁花的时间更少，用时越少跑得越快。', stageHtml: renderCompareClassifyCoachSVG(spec, 0) },
            {
              tier: 2,
              badge: '🤝 选大还是选小',
              caption: spec.askFast ? '找跑得最快 → 挑时间【最小】的！' : '找跑得最慢 → 挑时间【最大】的！',
              speak: spec.askFast ? '找跑得最快的，要挑秒数最小的！' : '找跑得最慢的，要挑秒数最大的！',
              stageHtml: renderCompareClassifyCoachSVG(spec, 1),
              choice: {
                prompt: '百米赛跑，谁跑得最快？',
                options: [
                  { label: '秒数最少的', ok: true },
                  { label: '秒数最多的', ok: false },
                ],
                okMsg: '完全正确！时间用得越少，跑得越快 ✨',
                wrongMsg: '花的时间越长说明跑得越慢哦～',
              },
            },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `<em>${esc(spec.winner)}</em>（${spec.targetTime}秒）✨`, speak: `${spec.winner}跑得${spec.askFast ? '最快' : '最慢'}！`, stageHtml: renderCompareClassifyCoachSVG(spec, 2) },
          ];
        }
        return [
          { tier: 1, badge: '💡 抓标准', caption: esc((q.coachTitle || '').slice(0, 22)), speak: q.coachTitle, stageHtml: renderCompareClassifyCoachSVG(spec, 0) },
          { tier: 2, badge: '🤝 逐个比一比', caption: '按统一标准算清或排好再选！', speak: q.coachText, stageHtml: renderCompareClassifyCoachSVG(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `答案揭晓 ✨`, speak: q.coachText, stageHtml: renderCompareClassifyCoachSVG(spec, 2) },
        ];
      }

      case 'mind-logic': {
        if (spec.mode === 'number-web') {
          const sumAB = spec.knownA + spec.knownB;
          return [
            { tier: 1, badge: '💡 先加已知两数', caption: `先把这条线上已知两数相加：<em>${spec.knownA} + ${spec.knownB} = ${sumAB}</em>`, speak: `先算 ${spec.knownA} 加 ${spec.knownB} 等于 ${sumAB}。`, stageHtml: renderMindLogicCoachSVG(spec, 0) },
            { tier: 2, badge: '🤝 用总和来减', caption: `每条线和是 ${spec.S}：<em>${spec.S} − ${sumAB} = ?</em>`, speak: `用 ${spec.S} 减去 ${sumAB} 等于几？`, stageHtml: renderMindLogicCoachSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `“?”里填 <em>${spec.ans}</em> ✨`, speak: `问号里填 ${spec.ans}！`, stageHtml: renderMindLogicCoachSVG(spec, 2) },
          ];
        }
        if (spec.mode === 'mini-mine') {
          return [
            { tier: 1, badge: '💡 找突破口', caption: '先盯角上的 <em>「3」或「0」</em>！', speak: spec.tip, stageHtml: renderMindLogicCoachSVG(spec, 0) },
            { tier: 2, badge: '🤝 数周围 8 格', caption: '「3」旁全有雷、「0」旁全安全！', speak: '把确定有雷和确定安全的格子逐一标出来！', stageHtml: renderMindLogicCoachSVG(spec, 1) },
            { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `答案是 <em>格子 ${esc(spec.winLetter)}</em> ✨`, speak: `答案是格子 ${spec.winLetter}！`, stageHtml: renderMindLogicCoachSVG(spec, 2) },
          ];
        }
        return [
          { tier: 1, badge: '💡 找基准人', caption: '先钉住最确定的位置或中间人！', speak: q.coachTitle, stageHtml: renderMindLogicCoachSVG(spec, 0) },
          { tier: 2, badge: '🤝 顺着排好队', caption: '把每个人的顺序排出来再看问题！', speak: q.coachText, stageHtml: renderMindLogicCoachSVG(spec, 1) },
          { tier: 3, isReveal: true, badge: '✨ 答案揭晓', caption: `答案是 <em>${esc(spec.ans)}</em> ✨`, speak: `答案是 ${spec.ans}！`, stageHtml: renderMindLogicCoachSVG(spec, 2) },
        ];
      }

      default:
        return [{
          tier: 1,
          badge: '💡 思路',
          caption: esc((q.coachTitle || '').slice(0, 18)),
          speak: q.coachText || '',
          stageHtml: q.coachVisualHtml || q.visualHtml || '<div class="cs-ai-hero-emo cs-hero-jump">💡</div>',
        }];
    }
  }

  /* ==================== 算术口算「三级温柔扶梯」参数化动画引擎 ==================== */

  /**
   * 凑十法「动态枝形拆解图」（第1级直接对照课本拆数，不剧透答案；第3级完整填满亮绿）
   * 严格保持原算式左右顺序（splitSide === 'right' 如 8+5；splitSide === 'left' 如 5+8）
   */
  function renderMake10BranchAnimSVG(p, reveal) {
    const a = p.a;
    const b = p.b;
    const info = p.analysis || {};
    const splitSide = info.splitSide || (a >= b ? 'right' : 'left');
    const need = info.need != null ? info.need : (10 - Math.max(a, b));
    const rest = info.rest != null ? info.rest : (Math.min(a, b) - need);

    const aX = 48;
    const opX = 84;
    const bX = 120;
    const eqX = 158;
    const ansBoxX = 180;
    const topY = 33;
    const boxY = 60;
    const bracketY = 104;

    const ansFill = reveal ? '#ecfdf5' : '#fffbeb';
    const ansStroke = reveal ? '#10b981' : '#f59e0b';
    const ansColor = reveal ? '#047857' : '#d97706';
    const ansText = reveal ? String(p.ans) : '?';
    const ansDash = reveal ? '' : 'stroke-dasharray="5 3"';

    const eqChip = reveal
      ? `<g class="cs-pop" style="--d:0.55s"><rect x="172" y="88" width="94" height="26" rx="13" fill="#ecfdf5" stroke="#10b981" stroke-width="1.8"/><text x="219" y="105" text-anchor="middle" fill="#047857" font-size="13.5" font-weight="900">10 + ${rest} = ${p.ans}</text></g>`
      : `<g class="cs-pop" style="--d:0.78s"><rect x="174" y="88" width="90" height="26" rx="13" fill="#fff7ed" stroke="#fb923c" stroke-width="1.6"/><text x="219" y="105" text-anchor="middle" fill="#c2410c" font-size="13.5" font-weight="900">10 + ${rest} = ?</text></g>`;

    if (splitSide === 'right') {
      const c1X = 95;
      const c2X = 146;
      const midX = (aX + c1X) / 2;
      return `<svg class="cs-svg" viewBox="0 0 280 122" aria-hidden="true">
        <text x="${aX}" y="${topY}" text-anchor="middle" fill="#0f172a" font-size="27" font-weight="900">${a}</text>
        <text x="${opX}" y="${topY - 1}" text-anchor="middle" fill="#475569" font-size="24" font-weight="900">+</text>
        <text x="${bX}" y="${topY}" text-anchor="middle" fill="#ea580c" font-size="27" font-weight="900">${b}</text>
        <text x="${eqX}" y="${topY - 1}" text-anchor="middle" fill="#475569" font-size="24" font-weight="900">=</text>
        <g class="${reveal ? 'cs-hero-jump' : ''}" style="--d:0.45s">
          <rect x="${ansBoxX}" y="8" width="66" height="33" rx="9" fill="${ansFill}" stroke="${ansStroke}" stroke-width="2.4" ${ansDash}/>
          <text x="${ansBoxX + 33}" y="${topY - 1}" text-anchor="middle" fill="${ansColor}" font-size="24" font-weight="900">${ansText}</text>
        </g>

        <line x1="${bX}" y1="39" x2="${c1X}" y2="${boxY}" stroke="#64748b" stroke-width="2.2" stroke-linecap="round" class="cs-draw" style="--d:0.1s"/>
        <line x1="${bX}" y1="39" x2="${c2X}" y2="${boxY}" stroke="#64748b" stroke-width="2.2" stroke-linecap="round" class="cs-draw" style="--d:0.15s"/>

        <g class="cs-pop" style="--d:0.24s">
          <rect x="${c1X - 18}" y="${boxY}" width="36" height="27" rx="7" fill="#ecfdf5" stroke="#10b981" stroke-width="2.2"/>
          <text x="${c1X}" y="${boxY + 19}" text-anchor="middle" fill="#047857" font-size="18" font-weight="900">${need}</text>
        </g>
        <g class="cs-pop" style="--d:0.34s">
          <rect x="${c2X - 18}" y="${boxY}" width="36" height="27" rx="7" fill="#fff7ed" stroke="#f59e0b" stroke-width="2"/>
          <text x="${c2X}" y="${boxY + 19}" text-anchor="middle" fill="#b45309" font-size="18" font-weight="900">${rest}</text>
        </g>

        <path d="M ${aX} 41 L ${aX} ${bracketY} L ${c1X} ${bracketY} L ${c1X} ${boxY + 27}" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" class="cs-draw" style="--d:0.44s"/>
        <g class="cs-pop" style="--d:0.62s">
          <rect x="${midX - 20}" y="${bracketY - 12}" width="40" height="24" rx="12" fill="#d1fae5" stroke="#10b981" stroke-width="2"/>
          <text x="${midX}" y="${bracketY + 5}" text-anchor="middle" fill="#047857" font-size="15.5" font-weight="900">10</text>
        </g>
        ${eqChip}
      </svg>`;
    }

    // 小数在左侧（如 5 + 8：拆左边 5 为 rest 和 need，need 与右侧 8 凑 10！）
    const c1X = 28;
    const c2X = 76;
    const midX = (c2X + bX) / 2;
    return `<svg class="cs-svg" viewBox="0 0 280 122" aria-hidden="true">
      <text x="${aX}" y="${topY}" text-anchor="middle" fill="#ea580c" font-size="27" font-weight="900">${a}</text>
      <text x="${opX}" y="${topY - 1}" text-anchor="middle" fill="#475569" font-size="24" font-weight="900">+</text>
      <text x="${bX}" y="${topY}" text-anchor="middle" fill="#0f172a" font-size="27" font-weight="900">${b}</text>
      <text x="${eqX}" y="${topY - 1}" text-anchor="middle" fill="#475569" font-size="24" font-weight="900">=</text>
      <g class="${reveal ? 'cs-hero-jump' : ''}" style="--d:0.45s">
        <rect x="${ansBoxX}" y="8" width="66" height="33" rx="9" fill="${ansFill}" stroke="${ansStroke}" stroke-width="2.4" ${ansDash}/>
        <text x="${ansBoxX + 33}" y="${topY - 1}" text-anchor="middle" fill="${ansColor}" font-size="24" font-weight="900">${ansText}</text>
      </g>

      <line x1="${aX}" y1="39" x2="${c1X}" y2="${boxY}" stroke="#64748b" stroke-width="2.2" stroke-linecap="round" class="cs-draw" style="--d:0.1s"/>
      <line x1="${aX}" y1="39" x2="${c2X}" y2="${boxY}" stroke="#64748b" stroke-width="2.2" stroke-linecap="round" class="cs-draw" style="--d:0.15s"/>

      <g class="cs-pop" style="--d:0.34s">
        <rect x="${c1X - 18}" y="${boxY}" width="36" height="27" rx="7" fill="#fff7ed" stroke="#f59e0b" stroke-width="2"/>
        <text x="${c1X}" y="${boxY + 19}" text-anchor="middle" fill="#b45309" font-size="18" font-weight="900">${rest}</text>
      </g>
      <g class="cs-pop" style="--d:0.24s">
        <rect x="${c2X - 18}" y="${boxY}" width="36" height="27" rx="7" fill="#ecfdf5" stroke="#10b981" stroke-width="2.2"/>
        <text x="${c2X}" y="${boxY + 19}" text-anchor="middle" fill="#047857" font-size="18" font-weight="900">${need}</text>
      </g>

      <path d="M ${c2X} ${boxY + 27} L ${c2X} ${bracketY} L ${bX} ${bracketY} L ${bX} 41" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" class="cs-draw" style="--d:0.44s"/>
      <g class="cs-pop" style="--d:0.62s">
        <rect x="${midX - 20}" y="${bracketY - 12}" width="40" height="24" rx="12" fill="#d1fae5" stroke="#10b981" stroke-width="2"/>
        <text x="${midX}" y="${bracketY + 5}" text-anchor="middle" fill="#047857" font-size="15.5" font-weight="900">10</text>
      </g>
      ${eqChip}
    </svg>`;
  }

  /**
   * 破十法「动态枝形拆解图」（拆被减数 13 -> 3 和 10，10 与减数 8 牵线算得 2，再算 2+3=?）
   */
  function renderBreak10BranchAnimSVG(p, reveal) {
    const a = p.a;
    const b = p.b;
    const ones = a - 10;
    const rem10 = 10 - b;

    const aX = 52;
    const opX = 92;
    const bX = 126;
    const eqX = 160;
    const ansBoxX = 180;
    const topY = 33;
    const c1X = 30;
    const c2X = 78;
    const boxY = 60;
    const bracketY = 104;
    const midX = (c2X + bX) / 2;

    const ansFill = reveal ? '#ecfdf5' : '#fffbeb';
    const ansStroke = reveal ? '#10b981' : '#f59e0b';
    const ansColor = reveal ? '#047857' : '#d97706';
    const ansText = reveal ? String(p.ans) : '?';
    const ansDash = reveal ? '' : 'stroke-dasharray="5 3"';

    const eqChip = reveal
      ? `<g class="cs-pop" style="--d:0.55s"><rect x="174" y="88" width="90" height="26" rx="13" fill="#ecfdf5" stroke="#10b981" stroke-width="1.8"/><text x="219" y="105" text-anchor="middle" fill="#047857" font-size="13.5" font-weight="900">${rem10} + ${ones} = ${p.ans}</text></g>`
      : `<g class="cs-pop" style="--d:0.78s"><rect x="176" y="88" width="86" height="26" rx="13" fill="#fff7ed" stroke="#fb923c" stroke-width="1.6"/><text x="219" y="105" text-anchor="middle" fill="#c2410c" font-size="13.5" font-weight="900">${rem10} + ${ones} = ?</text></g>`;

    return `<svg class="cs-svg" viewBox="0 0 280 122" aria-hidden="true">
      <text x="${aX}" y="${topY}" text-anchor="middle" fill="#ea580c" font-size="27" font-weight="900">${a}</text>
      <text x="${opX}" y="${topY - 1}" text-anchor="middle" fill="#475569" font-size="24" font-weight="900">−</text>
      <text x="${bX}" y="${topY}" text-anchor="middle" fill="#0f172a" font-size="27" font-weight="900">${b}</text>
      <text x="${eqX}" y="${topY - 1}" text-anchor="middle" fill="#475569" font-size="24" font-weight="900">=</text>
      <g class="${reveal ? 'cs-hero-jump' : ''}" style="--d:0.45s">
        <rect x="${ansBoxX}" y="8" width="66" height="33" rx="9" fill="${ansFill}" stroke="${ansStroke}" stroke-width="2.4" ${ansDash}/>
        <text x="${ansBoxX + 33}" y="${topY - 1}" text-anchor="middle" fill="${ansColor}" font-size="24" font-weight="900">${ansText}</text>
      </g>

      <line x1="${aX}" y1="39" x2="${c1X}" y2="${boxY}" stroke="#64748b" stroke-width="2.2" stroke-linecap="round" class="cs-draw" style="--d:0.1s"/>
      <line x1="${aX}" y1="39" x2="${c2X}" y2="${boxY}" stroke="#64748b" stroke-width="2.2" stroke-linecap="round" class="cs-draw" style="--d:0.15s"/>

      <g class="cs-pop" style="--d:0.32s">
        <rect x="${c1X - 18}" y="${boxY}" width="36" height="27" rx="7" fill="#fff7ed" stroke="#f59e0b" stroke-width="2"/>
        <text x="${c1X}" y="${boxY + 19}" text-anchor="middle" fill="#b45309" font-size="18" font-weight="900">${ones}</text>
      </g>
      <g class="cs-pop" style="--d:0.22s">
        <rect x="${c2X - 20}" y="${boxY}" width="40" height="27" rx="7" fill="#ecfdf5" stroke="#10b981" stroke-width="2.2"/>
        <text x="${c2X}" y="${boxY + 19}" text-anchor="middle" fill="#047857" font-size="18" font-weight="900">10</text>
      </g>

      <path d="M ${c2X} ${boxY + 27} L ${c2X} ${bracketY} L ${bX} ${bracketY} L ${bX} 41" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" class="cs-draw" style="--d:0.44s"/>
      <g class="cs-pop" style="--d:0.62s">
        <rect x="${midX - 20}" y="${bracketY - 12}" width="40" height="24" rx="12" fill="#d1fae5" stroke="#10b981" stroke-width="2"/>
        <text x="${midX}" y="${bracketY + 5}" text-anchor="middle" fill="#047857" font-size="15.5" font-weight="900">${rem10}</text>
      </g>
      ${eqChip}
    </svg>`;
  }

  /**
   * 两位数加一位数进位「动态枝形拆解图」（如 15 + 8：拆 15 为 10 和 5，先算 5+8=13，再算 10+13=?）
   * 直接复用孩子刚练熟的 20 以内进位加，比一上来列竖式更直观！
   */
  function renderCarry100_1dBranchSVG(p, reveal) {
    const a = p.a;
    const b = p.b;
    const tensVal = Math.floor(a / 10) * 10;
    const ones = a % 10;
    const onesSum = ones + b;

    const aX = 52;
    const opX = 92;
    const bX = 126;
    const eqX = 160;
    const ansBoxX = 180;
    const topY = 33;
    const c1X = 30;
    const c2X = 78;
    const boxY = 60;
    const bracketY = 104;
    const midX = (c2X + bX) / 2;

    const ansFill = reveal ? '#ecfdf5' : '#fffbeb';
    const ansStroke = reveal ? '#10b981' : '#f59e0b';
    const ansColor = reveal ? '#047857' : '#d97706';
    const ansText = reveal ? String(p.ans) : '?';
    const ansDash = reveal ? '' : 'stroke-dasharray="5 3"';

    const eqChip = reveal
      ? `<g class="cs-pop" style="--d:0.55s"><rect x="166" y="88" width="104" height="26" rx="13" fill="#ecfdf5" stroke="#10b981" stroke-width="1.8"/><text x="218" y="105" text-anchor="middle" fill="#047857" font-size="13" font-weight="900">${tensVal} + ${onesSum} = ${p.ans}</text></g>`
      : `<g class="cs-pop" style="--d:0.78s"><rect x="168" y="88" width="100" height="26" rx="13" fill="#fff7ed" stroke="#fb923c" stroke-width="1.6"/><text x="218" y="105" text-anchor="middle" fill="#c2410c" font-size="13" font-weight="900">${tensVal} + ${onesSum} = ?</text></g>`;

    return `<svg class="cs-svg" viewBox="0 0 280 122" aria-hidden="true">
      <text x="${aX}" y="${topY}" text-anchor="middle" fill="#ea580c" font-size="27" font-weight="900">${a}</text>
      <text x="${opX}" y="${topY - 1}" text-anchor="middle" fill="#475569" font-size="24" font-weight="900">+</text>
      <text x="${bX}" y="${topY}" text-anchor="middle" fill="#0f172a" font-size="27" font-weight="900">${b}</text>
      <text x="${eqX}" y="${topY - 1}" text-anchor="middle" fill="#475569" font-size="24" font-weight="900">=</text>
      <g class="${reveal ? 'cs-hero-jump' : ''}" style="--d:0.45s">
        <rect x="${ansBoxX}" y="8" width="66" height="33" rx="9" fill="${ansFill}" stroke="${ansStroke}" stroke-width="2.4" ${ansDash}/>
        <text x="${ansBoxX + 33}" y="${topY - 1}" text-anchor="middle" fill="${ansColor}" font-size="24" font-weight="900">${ansText}</text>
      </g>

      <line x1="${aX}" y1="39" x2="${c1X}" y2="${boxY}" stroke="#64748b" stroke-width="2.2" stroke-linecap="round" class="cs-draw" style="--d:0.1s"/>
      <line x1="${aX}" y1="39" x2="${c2X}" y2="${boxY}" stroke="#64748b" stroke-width="2.2" stroke-linecap="round" class="cs-draw" style="--d:0.15s"/>

      <g class="cs-pop" style="--d:0.32s">
        <rect x="${c1X - 20}" y="${boxY}" width="40" height="27" rx="7" fill="#fff7ed" stroke="#f59e0b" stroke-width="2"/>
        <text x="${c1X}" y="${boxY + 19}" text-anchor="middle" fill="#b45309" font-size="17" font-weight="900">${tensVal}</text>
      </g>
      <g class="cs-pop" style="--d:0.22s">
        <rect x="${c2X - 18}" y="${boxY}" width="36" height="27" rx="7" fill="#ecfdf5" stroke="#10b981" stroke-width="2.2"/>
        <text x="${c2X}" y="${boxY + 19}" text-anchor="middle" fill="#047857" font-size="18" font-weight="900">${ones}</text>
      </g>

      <path d="M ${c2X} ${boxY + 27} L ${c2X} ${bracketY} L ${bX} ${bracketY} L ${bX} 41" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" class="cs-draw" style="--d:0.44s"/>
      <g class="cs-pop" style="--d:0.62s">
        <rect x="${midX - 20}" y="${bracketY - 12}" width="40" height="24" rx="12" fill="#d1fae5" stroke="#10b981" stroke-width="2"/>
        <text x="${midX}" y="${bracketY + 5}" text-anchor="middle" fill="#047857" font-size="15.5" font-weight="900">${onesSum}</text>
      </g>
      ${eqChip}
    </svg>`;
  }

  /**
   * 两位数减一位数退位「动态枝形拆解图」（如 23 - 8：拆 23 为 10 和 13，先算 13-8=5，再算 10+5=?）
   * 直接衔接 20 以内退位减，零门槛跨进 100 以内退位口算！
   */
  function renderBorrow100_1dBranchSVG(p, reveal) {
    const a = p.a;
    const b = p.b;
    const a10 = Math.floor(a / 10);
    const a1 = a % 10;
    const borrowTen = (a10 - 1) * 10;
    const teen = 10 + a1;
    const onesDiff = teen - b;

    const aX = 52;
    const opX = 92;
    const bX = 126;
    const eqX = 160;
    const ansBoxX = 180;
    const topY = 33;
    const c1X = 30;
    const c2X = 78;
    const boxY = 60;
    const bracketY = 104;
    const midX = (c2X + bX) / 2;

    const ansFill = reveal ? '#ecfdf5' : '#fffbeb';
    const ansStroke = reveal ? '#10b981' : '#f59e0b';
    const ansColor = reveal ? '#047857' : '#d97706';
    const ansText = reveal ? String(p.ans) : '?';
    const ansDash = reveal ? '' : 'stroke-dasharray="5 3"';

    const eqChip = reveal
      ? `<g class="cs-pop" style="--d:0.55s"><rect x="168" y="88" width="100" height="26" rx="13" fill="#ecfdf5" stroke="#10b981" stroke-width="1.8"/><text x="218" y="105" text-anchor="middle" fill="#047857" font-size="13" font-weight="900">${borrowTen} + ${onesDiff} = ${p.ans}</text></g>`
      : `<g class="cs-pop" style="--d:0.78s"><rect x="170" y="88" width="96" height="26" rx="13" fill="#fff7ed" stroke="#fb923c" stroke-width="1.6"/><text x="218" y="105" text-anchor="middle" fill="#c2410c" font-size="13" font-weight="900">${borrowTen} + ${onesDiff} = ?</text></g>`;

    return `<svg class="cs-svg" viewBox="0 0 280 122" aria-hidden="true">
      <text x="${aX}" y="${topY}" text-anchor="middle" fill="#ea580c" font-size="27" font-weight="900">${a}</text>
      <text x="${opX}" y="${topY - 1}" text-anchor="middle" fill="#475569" font-size="24" font-weight="900">−</text>
      <text x="${bX}" y="${topY}" text-anchor="middle" fill="#0f172a" font-size="27" font-weight="900">${b}</text>
      <text x="${eqX}" y="${topY - 1}" text-anchor="middle" fill="#475569" font-size="24" font-weight="900">=</text>
      <g class="${reveal ? 'cs-hero-jump' : ''}" style="--d:0.45s">
        <rect x="${ansBoxX}" y="8" width="66" height="33" rx="9" fill="${ansFill}" stroke="${ansStroke}" stroke-width="2.4" ${ansDash}/>
        <text x="${ansBoxX + 33}" y="${topY - 1}" text-anchor="middle" fill="${ansColor}" font-size="24" font-weight="900">${ansText}</text>
      </g>

      <line x1="${aX}" y1="39" x2="${c1X}" y2="${boxY}" stroke="#64748b" stroke-width="2.2" stroke-linecap="round" class="cs-draw" style="--d:0.1s"/>
      <line x1="${aX}" y1="39" x2="${c2X}" y2="${boxY}" stroke="#64748b" stroke-width="2.2" stroke-linecap="round" class="cs-draw" style="--d:0.15s"/>

      <g class="cs-pop" style="--d:0.32s">
        <rect x="${c1X - 20}" y="${boxY}" width="40" height="27" rx="7" fill="#fff7ed" stroke="#f59e0b" stroke-width="2"/>
        <text x="${c1X}" y="${boxY + 19}" text-anchor="middle" fill="#b45309" font-size="17" font-weight="900">${borrowTen}</text>
      </g>
      <g class="cs-pop" style="--d:0.22s">
        <rect x="${c2X - 20}" y="${boxY}" width="40" height="27" rx="7" fill="#ecfdf5" stroke="#10b981" stroke-width="2.2"/>
        <text x="${c2X}" y="${boxY + 19}" text-anchor="middle" fill="#047857" font-size="17" font-weight="900">${teen}</text>
      </g>

      <path d="M ${c2X} ${boxY + 27} L ${c2X} ${bracketY} L ${bX} ${bracketY} L ${bX} 41" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" class="cs-draw" style="--d:0.44s"/>
      <g class="cs-pop" style="--d:0.62s">
        <rect x="${midX - 20}" y="${bracketY - 12}" width="40" height="24" rx="12" fill="#d1fae5" stroke="#10b981" stroke-width="2"/>
        <text x="${midX}" y="${bracketY + 5}" text-anchor="middle" fill="#047857" font-size="15.5" font-weight="900">${onesDiff}</text>
      </g>
      ${eqChip}
    </svg>`;
  }

  function renderMake10DotsSVG(big, small, need, rest, reveal) {
    // 左十格阵（big 蓝点 + need 飞入橙点 = 10），右框（rest 剩橙点）
    const cell = 24;
    const lx = 20, ly = 34;
    const rx = 186, ry = 34;
    const leftGrid = [];
    for (let i = 0; i < 10; i++) {
      const r = Math.floor(i / 5), c = i % 5;
      const x = lx + c * cell, y = ly + r * cell;
      leftGrid.push(`<rect x="${x}" y="${y}" width="${cell - 2}" height="${cell - 2}" rx="5" fill="#eff6ff" stroke="#93c5fd" stroke-width="1.3"/>`);
      if (i < big) {
        leftGrid.push(`<circle cx="${x + 11}" cy="${y + 11}" r="7" fill="#3b82f6"/>`);
      } else {
        const fi = i - big;
        leftGrid.push(`<circle cx="${x + 11}" cy="${y + 11}" r="7.5" fill="#f97316" class="cs-pop" style="--d:${(fi * 0.14).toFixed(2)}s"/>`);
      }
    }
    const rightGrid = [];
    for (let i = 0; i < rest; i++) {
      const r = Math.floor(i / 5), c = i % 5;
      const x = rx + c * cell, y = ry + r * cell;
      rightGrid.push(`<rect x="${x}" y="${y}" width="${cell - 2}" height="${cell - 2}" rx="5" fill="#fff7ed" stroke="#fdba74" stroke-width="1.3"/>`);
      rightGrid.push(`<circle cx="${x + 11}" cy="${y + 11}" r="7.5" fill="#f97316" class="cs-pop" style="--d:${(0.25 + i * 0.08).toFixed(2)}s"/>`);
    }
    const topEq = reveal
      ? `<rect x="74" y="2" width="172" height="24" rx="12" fill="#ecfdf5" stroke="#10b981" stroke-width="1.8"/><text x="160" y="18.5" text-anchor="middle" fill="#047857" font-size="13.5" font-weight="900">10 + ${rest} = ${10 + rest} ✨</text>`
      : `<rect x="84" y="2" width="152" height="24" rx="12" fill="#fff7ed" stroke="#fb923c" stroke-width="1.6"/><text x="160" y="18.5" text-anchor="middle" fill="#c2410c" font-size="13" font-weight="900">凑成 10 + ${rest} = ?</text>`;
    return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
      ${topEq}
      ${leftGrid.join('')}
      <text x="80" y="102" text-anchor="middle" fill="#1d4ed8" font-size="12" font-weight="900">凑满 10 颗!</text>
      <path d="M180,62 Q162,48 145,62" fill="none" stroke="#ea580c" stroke-width="2.4" stroke-linecap="round" class="cs-draw"/>
      <polygon points="142,63 151,57 151,66" fill="#ea580c" class="cs-pop" style="--d:0.25s"/>
      <text x="162" y="48" text-anchor="middle" fill="#c2410c" font-size="11.5" font-weight="900">借${need}</text>
      ${rightGrid.join('')}
      <text x="${rx + Math.min(rest, 5) * 12}" y="102" text-anchor="middle" fill="#c2410c" font-size="12" font-weight="900">还剩 ${rest} 颗</text>
    </svg>`;
  }

  function renderBreak10DotsSVG(a, b, ones, rem10, reveal) {
    // 左 10 格（划掉 b 颗红叉，剩 rem10 颗绿点）+ 右 ones 颗蓝点
    const cell = 24;
    const lx = 20, ly = 34;
    const rx = 186, ry = 34;
    const leftGrid = [];
    for (let i = 0; i < 10; i++) {
      const r = Math.floor(i / 5), c = i % 5;
      const x = lx + c * cell, y = ly + r * cell;
      const isCut = i < b;
      leftGrid.push(`<rect x="${x}" y="${y}" width="${cell - 2}" height="${cell - 2}" rx="5" fill="${isCut ? '#fef2f2' : '#ecfdf5'}" stroke="${isCut ? '#fca5a5' : '#34d399'}" stroke-width="1.3"/>`);
      leftGrid.push(`<circle cx="${x + 11}" cy="${y + 11}" r="7" fill="${isCut ? '#fca5a5' : '#10b981'}" class="${isCut ? 'cs-dim-half' : 'cs-hero-jump'}" style="--d:${(i * 0.05).toFixed(2)}s"/>`);
      if (isCut) leftGrid.push(`<path d="M${x + 5},${y + 5} L${x + 17},${y + 17}" stroke="#dc2626" stroke-width="2" stroke-linecap="round"/>`);
    }
    const rightGrid = [];
    for (let i = 0; i < ones; i++) {
      const r = Math.floor(i / 5), c = i % 5;
      const x = rx + c * cell, y = ry + r * cell;
      rightGrid.push(`<rect x="${x}" y="${y}" width="${cell - 2}" height="${cell - 2}" rx="5" fill="#eff6ff" stroke="#93c5fd" stroke-width="1.3"/>`);
      rightGrid.push(`<circle cx="${x + 11}" cy="${y + 11}" r="7.5" fill="#3b82f6" class="cs-pop" style="--d:${(0.25 + i * 0.07).toFixed(2)}s"/>`);
    }
    const topEq = reveal
      ? `<rect x="64" y="2" width="192" height="24" rx="12" fill="#ecfdf5" stroke="#10b981" stroke-width="1.8"/><text x="160" y="18.5" text-anchor="middle" fill="#047857" font-size="13.5" font-weight="900">${rem10} + ${ones} = ${rem10 + ones} ✨</text>`
      : `<rect x="64" y="2" width="192" height="24" rx="12" fill="#fff7ed" stroke="#fb923c" stroke-width="1.6"/><text x="160" y="18.5" text-anchor="middle" fill="#c2410c" font-size="12.5" font-weight="900">10 − ${b} = ${rem10}，再加 ${ones} = ?</text>`;
    return `<svg class="cs-svg" viewBox="0 0 320 112" aria-hidden="true">
      ${topEq}
      ${leftGrid.join('')}
      <text x="80" y="102" text-anchor="middle" fill="#047857" font-size="12" font-weight="900">10 里剩 ${rem10} 颗</text>
      <text x="163" y="64" text-anchor="middle" fill="#ea580c" font-size="22" font-weight="900">+</text>
      ${rightGrid.join('')}
      <text x="${rx + Math.min(ones, 5) * 12}" y="102" text-anchor="middle" fill="#1d4ed8" font-size="12" font-weight="900">旁边 ${ones} 颗</text>
    </svg>`;
  }

  function renderWithin10VisualSVG(p, reveal) {
    const { a, b, op, ans } = p;
    if (op === '+') {
      const total = a + b;
      const gap = Math.min(26, Math.floor(260 / Math.max(total, 1)));
      const sx = Math.round((320 - (total - 1) * gap) / 2);
      const stars = [];
      for (let i = 0; i < total; i++) {
        const cx = sx + i * gap;
        const isA = i < a;
        stars.push(`<g class="${isA ? 'cs-merge-l' : 'cs-merge-r'}" style="--d:${(i * 0.05).toFixed(2)}s"><circle cx="${cx}" cy="60" r="10" fill="${isA ? '#f97316' : '#3b82f6'}" stroke="#fff" stroke-width="1.8"/><text x="${cx}" y="64" text-anchor="middle" fill="#fff" font-size="10" font-weight="900">${reveal ? (i + 1) : '★'}</text></g>`);
      }
      return `<svg class="cs-svg" viewBox="0 0 320 104" aria-hidden="true">
        <text x="160" y="24" text-anchor="middle" fill="${reveal ? '#047857' : '#c2410c'}" font-size="14" font-weight="900">${reveal ? `${a} + ${b} = ${ans} ✨` : `左 ${a} 颗 + 右 ${b} 颗，合起来数！`}</text>
        ${stars.join('')}
      </svg>`;
    }
    // 减法
    const gap = Math.min(26, Math.floor(260 / Math.max(a, 1)));
    const sx = Math.round((320 - (a - 1) * gap) / 2);
    const stars = [];
    for (let i = 0; i < a; i++) {
      const cx = sx + i * gap;
      const cut = i >= a - b;
      stars.push(`<g class="${cut ? 'cs-dim-half' : 'cs-hero-jump'}" style="--d:${(i * 0.05).toFixed(2)}s"><circle cx="${cx}" cy="60" r="10" fill="${cut ? '#fca5a5' : '#10b981'}" stroke="#fff" stroke-width="1.8"/><text x="${cx}" y="64" text-anchor="middle" fill="#fff" font-size="10" font-weight="900">${cut ? '✕' : (reveal ? (i + 1) : '★')}</text></g>`);
    }
    return `<svg class="cs-svg" viewBox="0 0 320 104" aria-hidden="true">
      <text x="160" y="24" text-anchor="middle" fill="${reveal ? '#047857' : '#c2410c'}" font-size="14" font-weight="900">${reveal ? `${a} − ${b} = ${ans} ✨` : `划掉 ${b} 颗，数剩几颗绿星！`}</text>
      ${stars.join('')}
    </svg>`;
  }

  function renderMake10BlankSVG(a, ans, reveal) {
    const cell = 32;
    const sx = 80, sy = 30;
    const boxes = [];
    for (let i = 0; i < 10; i++) {
      const r = Math.floor(i / 5), c = i % 5;
      const x = sx + c * cell, y = sy + r * cell;
      const filled = i < a;
      boxes.push(`<rect x="${x}" y="${y}" width="${cell - 3}" height="${cell - 3}" rx="6" fill="${filled ? '#eff6ff' : '#fffbeb'}" stroke="${filled ? '#60a5fa' : '#f59e0b'}" stroke-width="1.8" ${filled ? '' : 'stroke-dasharray="4 2"'}/>`);
      if (filled) {
        boxes.push(`<circle cx="${x + 14.5}" cy="${y + 14.5}" r="9" fill="#3b82f6"/>`);
      } else {
        boxes.push(`<text x="${x + 14.5}" y="${y + 19}" text-anchor="middle" fill="#d97706" font-size="13" font-weight="900" class="cs-hero-jump" style="--d:${((i - a) * 0.1).toFixed(2)}s">${reveal ? (i - a + 1) : '?'}</text>`);
      }
    }
    return `<svg class="cs-svg" viewBox="0 0 320 108" aria-hidden="true">
      <text x="160" y="20" text-anchor="middle" fill="${reveal ? '#047857' : '#c2410c'}" font-size="13.5" font-weight="900">${reveal ? `${a} + ${ans} = 10 ✨` : `已经填满 ${a} 格，还空几格凑成 10？`}</text>
      ${boxes.join('')}
    </svg>`;
  }

  function renderVerticalAnimSVG(p, reveal) {
    const aT = Math.floor(p.a / 10), aO = p.a % 10;
    const bT = Math.floor(p.b / 10), bO = p.b % 10;
    const ansT = Math.floor(p.ans / 10), ansO = p.ans % 10;
    const isCarry = p.op === '+' && (aO + bO >= 10);
    const isBorrow = p.op === '-' && (aO < bO);
    return `<svg class="cs-svg" viewBox="0 0 280 118" aria-hidden="true">
      <rect x="132" y="10" width="44" height="96" rx="10" fill="#fff7ed" stroke="#fdba74" stroke-width="1.6" stroke-dasharray="4 2" class="cs-pop"/>
      <text x="108" y="22" text-anchor="middle" fill="#64748b" font-size="11" font-weight="800">十位</text>
      <text x="154" y="22" text-anchor="middle" fill="#c2410c" font-size="11" font-weight="900">个位先算</text>
      ${isBorrow ? `<circle cx="108" cy="30" r="3.5" fill="#dc2626" class="cs-hero-jump"/>` : ''}
      <text x="108" y="50" text-anchor="middle" fill="#1e293b" font-size="22" font-weight="900">${aT || ''}</text>
      <text x="154" y="50" text-anchor="middle" fill="#c2410c" font-size="22" font-weight="900">${aO}</text>
      <text x="72" y="76" text-anchor="middle" fill="#ea580c" font-size="22" font-weight="900">${p.op === '-' ? '−' : '+'}</text>
      <text x="108" y="76" text-anchor="middle" fill="#1e293b" font-size="22" font-weight="900">${bT || ''}</text>
      <text x="154" y="76" text-anchor="middle" fill="#c2410c" font-size="22" font-weight="900">${bO}</text>
      ${isCarry ? `<text x="128" y="80" text-anchor="middle" fill="#dc2626" font-size="12" font-weight="900" class="cs-hero-jump">₁</text>` : ''}
      <line x1="62" y1="84" x2="180" y2="84" stroke="#334155" stroke-width="2.6" stroke-linecap="round"/>
      <text x="108" y="106" text-anchor="middle" fill="${reveal ? '#047857' : '#94a3b8'}" font-size="22" font-weight="900">${reveal ? (ansT || '') : '?'}</text>
      <text x="154" y="106" text-anchor="middle" fill="${reveal ? '#047857' : '#ea580c'}" font-size="22" font-weight="900">${reveal ? ansO : '?'}</text>
    </svg>`;
  }

  function renderUnknownBarSVG(p, reveal) {
    const isFindTotal = p.kind === 'unknown-sub-left';
    const big = isFindTotal ? p.ans : p.b;
    const part1 = isFindTotal ? p.a : p.a;
    const part2 = isFindTotal ? p.b : p.ans;
    return `<svg class="cs-svg" viewBox="0 0 320 108" aria-hidden="true">
      <rect x="30" y="14" width="260" height="30" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/>
      <text x="160" y="34" text-anchor="middle" fill="#1e40af" font-size="14" font-weight="900">总数：${isFindTotal && !reveal ? '?' : big}</text>
      <rect x="30" y="54" width="124" height="34" rx="10" fill="#ffedd5" stroke="#ea580c" stroke-width="2" class="cs-pop"/>
      <text x="92" y="76" text-anchor="middle" fill="#9a3412" font-size="14" font-weight="900">${part1}</text>
      <rect x="166" y="54" width="124" height="34" rx="10" fill="#d1fae5" stroke="#10b981" stroke-width="2" class="cs-hero-jump"/>
      <text x="228" y="76" text-anchor="middle" fill="#065f46" font-size="14" font-weight="900">${!isFindTotal && !reveal ? '?' : part2}</text>
    </svg>`;
  }

  function renderChainAnimSVG(p, step1Val, reveal) {
    const op1 = p.op1 === '-' ? '−' : '+';
    const op2 = p.op2 === '-' ? '−' : '+';
    return `<svg class="cs-svg" viewBox="0 0 320 108" aria-hidden="true">
      <rect x="32" y="18" width="126" height="40" rx="12" fill="#fff7ed" stroke="#f97316" stroke-width="2.2" class="cs-hero-jump"/>
      <text x="95" y="44" text-anchor="middle" fill="#c2410c" font-size="20" font-weight="900">${p.a} ${op1} ${p.b}</text>
      <text x="196" y="44" text-anchor="middle" fill="#334155" font-size="20" font-weight="900">${op2} ${p.c}</text>
      <text x="258" y="44" text-anchor="middle" fill="${reveal ? '#047857' : '#94a3b8'}" font-size="20" font-weight="900">= ${reveal ? p.ans : '?'}</text>
      <path d="M95,60 L95,74" stroke="#ea580c" stroke-width="2.5" stroke-linecap="round"/>
      <rect x="52" y="76" width="86" height="24" rx="12" fill="#ecfdf5" stroke="#10b981" stroke-width="1.8" class="cs-pop"/>
      <text x="95" y="92" text-anchor="middle" fill="#047857" font-size="13" font-weight="900">${reveal ? `先算 = ${step1Val}` : '第 1 步先算它'}</text>
    </svg>`;
  }

  function renderCompare20AnimSVG(p, showVals, reveal) {
    const sym = p.ansSymbol || '=';
    return `<svg class="cs-svg" viewBox="0 0 320 108" aria-hidden="true">
      <g class="cs-pop">
        <rect x="20" y="20" width="112" height="48" rx="12" fill="#eff6ff" stroke="#3b82f6" stroke-width="2"/>
        <text x="76" y="49" text-anchor="middle" fill="#1e40af" font-size="18" font-weight="900">${esc(p.leftExpr)}</text>
        ${showVals ? `<text x="76" y="90" text-anchor="middle" fill="#2563eb" font-size="15" font-weight="900">= ${p.leftVal}</text>` : ''}
      </g>
      <circle cx="160" cy="44" r="20" fill="${reveal ? '#d1fae5' : '#fef3c7'}" stroke="${reveal ? '#10b981' : '#f59e0b'}" stroke-width="2.4" class="cs-hero-jump"/>
      <text x="160" y="51" text-anchor="middle" fill="${reveal ? '#047857' : '#b45309'}" font-size="22" font-weight="900">${reveal ? esc(sym) : '?'}</text>
      <g class="cs-pop" style="--d:0.15s">
        <rect x="188" y="20" width="112" height="48" rx="12" fill="#fff7ed" stroke="#f97316" stroke-width="2"/>
        <text x="244" y="49" text-anchor="middle" fill="#c2410c" font-size="18" font-weight="900">${esc(p.rightExpr)}</text>
        ${showVals ? `<text x="244" y="90" text-anchor="middle" fill="#ea580c" font-size="15" font-weight="900">= ${p.rightVal}</text>` : ''}
      </g>
    </svg>`;
  }

  /**
   * 为算术口算闯关的任意一道题 p，构建完整的「三级温柔扶梯」（1 点拨 → 2 还是不会手把手/点数星星 → 3 温柔揭晓）
   */
  function buildArithCoach(p, wrongVal) {
    if (!p) return null;
    const a = p.analysis || {};
    const ansLabel = p.kind === 'compare' ? (p.ansSymbol || '=') : String(p.ans);
    let mistakeHint = '';
    if (wrongVal !== null && wrongVal !== undefined && wrongVal !== '') {
      const w = String(wrongVal);
      if (p.kind !== 'compare' && Number.isFinite(Number(w))) {
        const diff = Number(w) - p.ans;
        if (Math.abs(diff) === 1) mistakeHint = `差一点点！你填的 ${w} 只差 1 啦，再仔细算一次！`;
        else if (Math.abs(diff) === 10) mistakeHint = `十位进/退位差了 1 个十哦，看十位！`;
        else mistakeHint = `刚才填了「${w}」，跟着小动画一步步来～`;
      } else {
        mistakeHint = `刚才选了「${w}」，两边分别算完再比哦！`;
      }
    }

    // 1. 20 以内进位加（第1级：课本标准动态枝形图直给思路不剧透 → 第2级：十格阵搬家托底+小步确认 → 第3级：完整枝形图揭晓）
    if (a.method === 'make10') {
      const big = a.big, small = a.small, need = 10 - big, rest = small - need;
      const titleText = big === small
        ? `凑十法：把 ${big} 凑成 10！`
        : `凑十法：看大数 ${big}，分小数 ${small}！`;
      return {
        title: titleText,
        mistakeHint,
        rungs: [
          {
            badge: '💡 第 1 级 · 枝形图',
            caption: `${big} 和 ${need} 凑成 <em>10</em>，再算 <em>10 + ${rest} = ?</em>`,
            stageHtml: renderMake10BranchAnimSVG(p, false),
          },
          {
            badge: '🤝 第 2 级 · 搬满10',
            caption: `把 <em>${need}</em> 颗橙点搬进左框凑满 <em>10</em>，右边剩 <em>${rest}</em> 颗`,
            stageHtml: renderMake10DotsSVG(big, small, need, rest, false),
            choice: {
              prompt: `先确认：${big} 缺几凑成 10？`,
              options: [
                { label: `${need}`, ok: true },
                { label: `${need === 1 ? 2 : need - 1}`, ok: false },
              ],
              okMsg: `对啦！${big}+${need}=10，接着算 10 + ${rest} 就出答案啦 ✨`,
              wrongMsg: `想想 ${big} 的凑十好朋友是谁哦～`,
            },
          },
          {
            badge: '✨ 第 3 级 · 答案揭晓',
            caption: `答案是 <em>${p.ans}</em>（${big}+${need}=10，10+${rest}=${p.ans}）`,
            stageHtml: renderMake10BranchAnimSVG(p, true),
            isReveal: true,
            revealVal: ansLabel,
          },
        ],
      };
    }

    // 2. 20 以内退位减（第1级：课本标准破十枝形图直给不剧透 → 第2级：十格阵划点托底+小步确认 → 第3级：完整枝形图揭晓）
    if (a.method === 'break10') {
      const ones = p.a - 10, rem10 = 10 - p.b;
      return {
        title: `破十法：把 ${p.a} 分成 ${ones} 和 10！`,
        mistakeHint,
        rungs: [
          {
            badge: '💡 第 1 级 · 枝形图',
            caption: `先算 10 − ${p.b} = <em>${rem10}</em>，再算 <em>${rem10} + ${ones} = ?</em>`,
            stageHtml: renderBreak10BranchAnimSVG(p, false),
          },
          {
            badge: '🤝 第 2 级 · 划掉数',
            caption: `10 颗里划掉 <em>${p.b}</em> 颗剩 <em>${rem10}</em> 颗，加上旁边 <em>${ones}</em> 颗`,
            stageHtml: renderBreak10DotsSVG(p.a, p.b, ones, rem10, false),
            choice: {
              prompt: `第 1 小步：10 − ${p.b} 等于几？`,
              options: [
                { label: `${rem10}`, ok: true },
                { label: `${rem10 + 1}`, ok: false },
              ],
              okMsg: `真棒！10−${p.b}=${rem10}，再加上旁边 ${ones} 就能算出啦 ✨`,
              wrongMsg: `看看左边绿点剩几颗哦～`,
            },
          },
          {
            badge: '✨ 第 3 级 · 答案揭晓',
            caption: `答案是 <em>${p.ans}</em>（10−${p.b}=${rem10}，${rem10}+${ones}=${p.ans}）`,
            stageHtml: renderBreak10BranchAnimSVG(p, true),
            isReveal: true,
            revealVal: ansLabel,
          },
        ],
      };
    }

    // 3. 10 以内加减法（第 2 级降维成「👆 点一点数小星星」托底！）
    if (p.kind === 'normal' && p.a <= 10 && p.b <= 10 && p.ans <= 10) {
      return {
        title: p.op === '+' ? '把两边小星星合起来数！' : `拿走 ${p.b} 颗，数剩下的！`,
        mistakeHint,
        rungs: [
          {
            badge: '💡 第 1 级 · 看星星图',
            caption: p.op === '+' ? `左边 <em>${p.a}</em> 颗 + 右边 <em>${p.b}</em> 颗` : `一共 <em>${p.a}</em> 颗，划掉 <em>${p.b}</em> 颗`,
            stageHtml: renderWithin10VisualSVG(p, false),
          },
          {
            badge: '👆 第 2 级 · 点一点数星星',
            caption: '用手指一颗一颗点亮，数出总数！',
            tapCount: {
              count: p.ans,
              groupA: p.op === '+' ? p.a : p.ans,
              crossed: p.op === '-' ? p.b : 0,
            },
          },
          {
            badge: '✨ 第 3 级 · 答案揭晓',
            caption: `<em>${p.a} ${p.op === '-' ? '−' : '+'} ${p.b} = ${p.ans}</em> ✨`,
            stageHtml: renderWithin10VisualSVG(p, true),
            isReveal: true,
            revealVal: ansLabel,
          },
        ],
      };
    }

    // 4. 凑十填空（a + ? = 10）
    if (p.kind === 'make10-blank') {
      return {
        title: '凑十好朋友：还差几格满 10？',
        mistakeHint,
        rungs: [
          {
            badge: '💡 第 1 级 · 看空位',
            caption: `已经填了 <em>${p.a}</em> 格，数空着几格？`,
            stageHtml: renderMake10BlankSVG(p.a, p.ans, false),
          },
          {
            badge: '👆 第 2 级 · 点亮空格子',
            caption: '把空着的星星一颗颗点亮数一数！',
            tapCount: { count: p.ans, groupA: p.ans, crossed: 0 },
          },
          {
            badge: '✨ 第 3 级 · 答案揭晓',
            caption: `<em>${p.a} + ${p.ans} = 10</em> ✨`,
            stageHtml: renderMake10BlankSVG(p.a, p.ans, true),
            isReveal: true,
            revealVal: ansLabel,
          },
        ],
      };
    }

    // 5. 连加连减（先算前两数）
    if (a.method === 'chain20') {
      const s1 = p.op1 === '-' ? p.a - p.b : p.a + p.b;
      const op1Sym = p.op1 === '-' ? '−' : '+';
      const op2Sym = p.op2 === '-' ? '−' : '+';
      return {
        title: '连加连减：从左往右分两步算！',
        mistakeHint,
        rungs: [
          {
            badge: '💡 第 1 级 · 先算前面',
            caption: `先把框里的 <em>${p.a} ${op1Sym} ${p.b}</em> 算出来！`,
            stageHtml: renderChainAnimSVG(p, s1, false),
          },
          {
            badge: '🤝 第 2 级 · 拆出第 1 步',
            caption: `前面算得 <em>${s1}</em>，再算 <em>${s1} ${op2Sym} ${p.c} = ?</em>`,
            stageHtml: renderChainAnimSVG(p, s1, false),
            choice: {
              prompt: `第 1 步：${p.a} ${op1Sym} ${p.b} 等于几？`,
              options: [
                { label: `${s1}`, ok: true },
                { label: `${s1 + 1}`, ok: false },
              ],
              okMsg: `对啦！接着算 ${s1} ${op2Sym} ${p.c} 就搞定 ✨`,
              wrongMsg: `仔细算算框里的 ${p.a} ${op1Sym} ${p.b} 哦～`,
            },
          },
          {
            badge: '✨ 第 3 级 · 答案揭晓',
            caption: `先算 <em>${s1}</em>，再算 ${s1} ${op2Sym} ${p.c} = <em>${p.ans}</em> ✨`,
            stageHtml: renderChainAnimSVG(p, s1, true),
            isReveal: true,
            revealVal: ansLabel,
          },
        ],
      };
    }

    // 6. 算式比大小
    if (a.method === 'compare20') {
      return {
        title: '比大小：两边分别算出来再比！',
        mistakeHint,
        rungs: [
          {
            badge: '💡 第 1 级 · 分别算',
            caption: `先算左边 <em>${esc(p.leftExpr)}</em>，再看右边！`,
            stageHtml: renderCompare20AnimSVG(p, false, false),
          },
          {
            badge: '🤝 第 2 级 · 亮出得数',
            caption: `左边是 <em>${p.leftVal}</em>，右边是 <em>${p.rightVal}</em>，谁大？`,
            stageHtml: renderCompare20AnimSVG(p, true, false),
          },
          {
            badge: '✨ 第 3 级 · 答案揭晓',
            caption: `<em>${p.leftVal} ${esc(ansLabel)} ${p.rightVal}</em> ✨`,
            stageHtml: renderCompare20AnimSVG(p, true, true),
            isReveal: true,
            revealVal: ansLabel,
          },
        ],
      };
    }

    // 7. 括号填空（求未知数）
    if (a.method === 'unknown20') {
      const isFindTotal = p.kind === 'unknown-sub-left';
      const eqHint = isFindTotal ? `${p.a} + ${p.b}` : `${p.b} − ${p.a}`;
      return {
        title: isFindTotal ? '求总数：把两边合起来加！' : '求部分：用总数减掉已知部分！',
        mistakeHint,
        rungs: [
          {
            badge: '💡 第 1 级 · 看关系条',
            caption: isFindTotal ? '问号在上面（求总数）→ 合起来！' : '问号在下面（求部分）→ 用减法！',
            stageHtml: renderUnknownBarSVG(p, false),
          },
          {
            badge: '🤝 第 2 级 · 变算式',
            caption: `只要算 <em>${eqHint} = ?</em> 就行啦！`,
            stageHtml: renderUnknownBarSVG(p, false),
            choice: {
              prompt: '这道题应该怎么算？',
              options: [
                { label: `➕ 加法 (${p.a}+${p.b})`, ok: isFindTotal },
                { label: `➖ 减法 (${p.b}−${p.a})`, ok: !isFindTotal },
              ],
              okMsg: `太棒了！算 ${eqHint} 就能得出答案 ✨`,
              wrongMsg: isFindTotal ? '被减数是总数，要把两边合起来加哦～' : '已经知道总数啦，求另一半用减法哦～',
            },
          },
          {
            badge: '✨ 第 3 级 · 答案揭晓',
            caption: `<em>${eqHint} = ${p.ans}</em> ✨`,
            stageHtml: renderUnknownBarSVG(p, true),
            isReveal: true,
            revealVal: ansLabel,
          },
        ],
      };
    }

    // 7B. 两位数加一位数进位（如 15+8、16+9、28+5：第1级口算枝形拆解 → 第2级竖式对齐确认 → 第3级枝形揭晓）
    if (a.method === 'carry100_1d') {
      const tensVal = Math.floor(p.a / 10) * 10;
      const ones = p.a % 10;
      const onesSum = ones + p.b;
      return {
        title: `拆十口算：把 ${p.a} 分成 ${tensVal} 和 ${ones}！`,
        mistakeHint,
        rungs: [
          {
            badge: '💡 第 1 级 · 枝形图',
            caption: `先算 <em>${ones} + ${p.b} = ${onesSum}</em>，再算 <em>${tensVal} + ${onesSum} = ?</em>`,
            stageHtml: renderCarry100_1dBranchSVG(p, false),
          },
          {
            badge: '🤝 第 2 级 · 竖式对齐',
            caption: `个位先算 <em>${ones} + ${p.b}</em>，满十向十位进 1！`,
            stageHtml: renderVerticalAnimSVG(p, false),
            choice: {
              prompt: `先算个位：${ones} + ${p.b} 等于几？`,
              options: [
                { label: `${onesSum}`, ok: true },
                { label: `${onesSum - 1}`, ok: false },
              ],
              okMsg: `对啦！${ones}+${p.b}=${onesSum}，加上 ${tensVal} 就出答案啦 ✨`,
              wrongMsg: `用刚才练熟的凑十法算一算 ${ones} + ${p.b} 哦～`,
            },
          },
          {
            badge: '✨ 第 3 级 · 答案揭晓',
            caption: `<em>${p.a} + ${p.b} = ${p.ans}</em>（${ones}+${p.b}=${onesSum}，${tensVal}+${onesSum}=${p.ans}）`,
            stageHtml: renderCarry100_1dBranchSVG(p, true),
            isReveal: true,
            revealVal: ansLabel,
          },
        ],
      };
    }

    // 7C. 两位数减一位数退位（如 23-8、43-8：第1级口算枝形拆出十几减几 → 第2级借一当十确认 → 第3级枝形揭晓）
    if (a.method === 'borrow100_1d') {
      const a10 = Math.floor(p.a / 10);
      const a1 = p.a % 10;
      const borrowTen = (a10 - 1) * 10;
      const teen = 10 + a1;
      const onesDiff = teen - p.b;
      return {
        title: `拆十退位：把 ${p.a} 分成 ${borrowTen} 和 ${teen}！`,
        mistakeHint,
        rungs: [
          {
            badge: '💡 第 1 级 · 枝形图',
            caption: `先算 <em>${teen} − ${p.b} = ${onesDiff}</em>，再算 <em>${borrowTen} + ${onesDiff} = ?</em>`,
            stageHtml: renderBorrow100_1dBranchSVG(p, false),
          },
          {
            badge: '🤝 第 2 级 · 借一当十',
            caption: `借 1 当 10 变成 <em>${teen} − ${p.b}</em>，再加 ${borrowTen}！`,
            stageHtml: renderVerticalAnimSVG(p, false),
            choice: {
              prompt: `先算退位：${teen} − ${p.b} 等于几？`,
              options: [
                { label: `${onesDiff}`, ok: true },
                { label: `${onesDiff + 1}`, ok: false },
              ],
              okMsg: `真棒！${teen}−${p.b}=${onesDiff}，加上 ${borrowTen} 就出答案啦 ✨`,
              wrongMsg: `用破十法想一想 ${teen} − ${p.b} 哦～`,
            },
          },
          {
            badge: '✨ 第 3 级 · 答案揭晓',
            caption: `<em>${p.a} − ${p.b} = ${p.ans}</em>（${teen}−${p.b}=${onesDiff}，${borrowTen}+${onesDiff}=${p.ans}）`,
            stageHtml: renderBorrow100_1dBranchSVG(p, true),
            isReveal: true,
            revealVal: ansLabel,
          },
        ],
      };
    }

    // 8. 100 以内两位数加减（进位/退位/不进退位）
    const aO = p.a % 10, bO = p.b % 10;
    const isCarry = p.op === '+' && (aO + bO >= 10);
    const isBorrow = p.op === '-' && (aO < bO);
    const onesRes = isCarry ? (aO + bO) : (isBorrow ? (10 + aO - bO) : (p.op === '+' ? aO + bO : aO - bO));
    return {
      title: '两位数计算：先对齐算个位，再算十位！',
      mistakeHint,
      rungs: [
        {
          badge: '💡 第 1 级 · 先算个位',
          caption: isBorrow
            ? `个位 ${aO} 不够减 ${bO}，向十位 <em>借 1 当 10</em>！`
            : (isCarry ? `先算个位 <em>${aO} + ${bO}</em>，满十进 1！` : `先算橙框个位：<em>${aO} ${p.op === '-' ? '−' : '+'} ${bO}</em>`),
          stageHtml: renderVerticalAnimSVG(p, false),
        },
        {
          badge: '🤝 第 2 级 · 拆出个位',
          caption: isBorrow
            ? `借 1 当 10 后算 <em>${10 + aO} − ${bO} = ?</em>`
            : `个位先算：<em>${aO} ${p.op === '-' ? '−' : '+'} ${bO} = ?</em>`,
          stageHtml: renderVerticalAnimSVG(p, false),
          choice: {
            prompt: isBorrow ? `个位 ${10 + aO} − ${bO} 等于几？` : `个位 ${aO} ${p.op === '-' ? '−' : '+'} ${bO} 等于几？`,
            options: [
              { label: `${onesRes}`, ok: true },
              { label: `${onesRes + 1}`, ok: false },
            ],
            okMsg: isCarry
              ? `对！个位写 ${onesRes % 10}，十位别忘加进上来的 1 ✨`
              : (isBorrow ? `对！个位写 ${onesRes}，十位别忘退走 1 哦 ✨` : `对！个位写 ${onesRes}，再算十位就出来啦 ✨`),
            wrongMsg: `再数一数个位哦～`,
          },
        },
        {
          badge: '✨ 第 3 级 · 答案揭晓',
          caption: `<em>${p.a} ${p.op === '-' ? '−' : '+'} ${p.b} = ${p.ans}</em> ✨`,
          stageHtml: renderVerticalAnimSVG(p, true),
          isReveal: true,
          revealVal: ansLabel,
        },
      ],
    };
  }

  function buildAiStoryboardSteps(res, q) {
    const baseSteps = q ? buildSteps(q) : [];
    const rawSteps = Array.isArray(res && res.steps) && res.steps.length > 0 ? res.steps : null;
    if (!rawSteps) return baseSteps;
    return rawSteps.slice(0, 4).map((st, idx) => {
      const fb = baseSteps[Math.min(idx, Math.max(0, baseSteps.length - 1))];
      return {
        tier: idx + 1,
        badge: String(st.badge || `第 ${idx + 1} 步`),
        caption: esc(String(st.caption || '').trim()),
        speak: String(st.speak || st.caption || '').trim(),
        stageHtml: fb ? fb.stageHtml : '<div class="cs-ai-hero-emo cs-hero-jump">🦄</div>',
      };
    });
  }

  global.CoachStage = {
    buildSteps,
    buildMistakeHint,
    buildArithCoach,
    buildAiStoryboardSteps,
    escapeHtml: esc,
  };
})(window);
