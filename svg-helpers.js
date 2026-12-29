/* ==========================================================================
   svg-helpers.js — 可打印 & 互动 SVG 教学图示（凑十/破十/平十枝形图、十格阵、竖式、连算、比大小、一图四式）
   ========================================================================== */

(function (global) {
  'use strict';

  /**
   * 渲染「凑十法」枝形拆解图 SVG（小学一年级教材标准样式）
   */
  function renderMake10BranchSVG(problem, mode = 'full') {
    const { a, b, analysis } = problem;
    const { splitSide, need, rest } = analysis;
    const isBlank = mode === 'blank';

    const aX = 28;
    const opX = 56;
    const bX = 84;
    const eqX = 112;

    if (splitSide === 'right') {
      const c1X = 64;
      const c2X = 104;
      const boxY = 44;
      const leftVal = isBlank ? '' : String(need);
      const rightVal = isBlank ? '' : String(rest);

      return `
        <svg class="hint-svg branch-svg" viewBox="0 0 186 96" width="186" height="96" aria-hidden="true">
          <text x="${aX}" y="22" class="svg-num">${a}</text>
          <text x="${opX}" y="22" class="svg-op">+</text>
          <text x="${bX}" y="22" class="svg-num svg-split-target">${b}</text>
          <text x="${eqX}" y="22" class="svg-op">=</text>
          <rect x="128" y="4" width="46" height="24" rx="5" class="svg-ans-box" />

          <line x1="${bX}" y1="27" x2="${c1X}" y2="${boxY}" class="svg-branch-line" />
          <line x1="${bX}" y1="27" x2="${c2X}" y2="${boxY}" class="svg-branch-line" />

          <rect x="${c1X - 13}" y="${boxY}" width="26" height="21" rx="4" class="svg-part-box svg-part-need" />
          <text x="${c1X}" y="${boxY + 15}" class="svg-part-num">${leftVal}</text>

          <rect x="${c2X - 13}" y="${boxY}" width="26" height="21" rx="4" class="svg-part-box" />
          <text x="${c2X}" y="${boxY + 15}" class="svg-part-num">${rightVal}</text>

          <path d="M ${aX} 28 L ${aX} 79 L ${c1X} 79 L ${c1X} ${boxY + 21}" class="svg-ten-arc" fill="none" />
          <rect x="${(aX + c1X) / 2 - 14}" y="70" width="28" height="19" rx="9" class="svg-ten-badge" />
          <text x="${(aX + c1X) / 2}" y="83" class="svg-ten-text">10</text>
        </svg>
      `;
    } else {
      const c1X = 14;
      const c2X = 50;
      const boxY = 44;
      const leftVal = isBlank ? '' : String(rest);
      const rightVal = isBlank ? '' : String(need);

      return `
        <svg class="hint-svg branch-svg" viewBox="0 0 186 96" width="186" height="96" aria-hidden="true">
          <text x="${aX}" y="22" class="svg-num svg-split-target">${a}</text>
          <text x="${opX}" y="22" class="svg-op">+</text>
          <text x="${bX}" y="22" class="svg-num">${b}</text>
          <text x="${eqX}" y="22" class="svg-op">=</text>
          <rect x="128" y="4" width="46" height="24" rx="5" class="svg-ans-box" />

          <line x1="${aX}" y1="27" x2="${c1X + 4}" y2="${boxY}" class="svg-branch-line" />
          <line x1="${aX}" y1="27" x2="${c2X}" y2="${boxY}" class="svg-branch-line" />

          <rect x="${c1X - 9}" y="${boxY}" width="26" height="21" rx="4" class="svg-part-box" />
          <text x="${c1X + 4}" y="${boxY + 15}" class="svg-part-num">${leftVal}</text>

          <rect x="${c2X - 13}" y="${boxY}" width="26" height="21" rx="4" class="svg-part-box svg-part-need" />
          <text x="${c2X}" y="${boxY + 15}" class="svg-part-num">${rightVal}</text>

          <path d="M ${c2X} ${boxY + 21} L ${c2X} 79 L ${bX} 79 L ${bX} 28" class="svg-ten-arc" fill="none" />
          <rect x="${(c2X + bX) / 2 - 14}" y="70" width="28" height="19" rx="9" class="svg-ten-badge" />
          <text x="${(c2X + bX) / 2}" y="83" class="svg-ten-text">10</text>
        </svg>
      `;
    }
  }

  /**
   * 渲染「破十法」枝形拆解图 SVG（拆被减数 13 -> 3 和 10，先算 10 - 8）
   */
  function renderBreak10BranchSVG(problem, mode = 'full') {
    const { a, b, analysis } = problem;
    const { ones, tenMinusB } = analysis;
    const isBlank = mode === 'blank';

    const aX = 32;
    const opX = 64;
    const bX = 90;
    const eqX = 116;
    const c1X = 18;
    const c2X = 52;
    const boxY = 44;

    const onesVal = isBlank ? '' : String(ones);
    const tenVal = isBlank ? '' : '10';
    const subResVal = isBlank ? '' : String(tenMinusB);

    return `
      <svg class="hint-svg branch-svg" viewBox="0 0 186 96" width="186" height="96" aria-hidden="true">
        <text x="${aX}" y="22" class="svg-num svg-split-target">${a}</text>
        <text x="${opX}" y="22" class="svg-op">−</text>
        <text x="${bX}" y="22" class="svg-num">${b}</text>
        <text x="${eqX}" y="22" class="svg-op">=</text>
        <rect x="132" y="4" width="44" height="24" rx="5" class="svg-ans-box" />

        <line x1="${aX}" y1="27" x2="${c1X}" y2="${boxY}" class="svg-branch-line" />
        <line x1="${aX}" y1="27" x2="${c2X}" y2="${boxY}" class="svg-branch-line" />

        <rect x="${c1X - 13}" y="${boxY}" width="26" height="21" rx="4" class="svg-part-box" />
        <text x="${c1X}" y="${boxY + 15}" class="svg-part-num">${onesVal}</text>

        <rect x="${c2X - 14}" y="${boxY}" width="28" height="21" rx="4" class="svg-part-box svg-part-need" />
        <text x="${c2X}" y="${boxY + 15}" class="svg-part-num">${tenVal}</text>

        <path d="M ${c2X} ${boxY + 21} L ${c2X} 79 L ${bX} 79 L ${bX} 28" class="svg-ten-arc" fill="none" />
        <rect x="${(c2X + bX) / 2 - 14}" y="70" width="28" height="19" rx="9" class="svg-ten-badge" />
        <text x="${(c2X + bX) / 2}" y="83" class="svg-ten-text">${subResVal}</text>
      </svg>
    `;
  }

  /**
   * 渲染「平十法（连减法）」枝形拆解图 SVG（拆减数 8 -> 3 和 5，先算 13 - 3 = 10，再算 10 - 5）
   */
  function renderFlat10BranchSVG(problem, mode = 'full') {
    const { a, b, analysis } = problem;
    const part1 = analysis.flatPart1;
    const part2 = analysis.flatPart2;
    const isBlank = mode === 'blank';

    const aX = 30;
    const opX = 62;
    const bX = 88;
    const eqX = 116;
    const c1X = 68;
    const c2X = 106;
    const boxY = 44;

    const p1Val = isBlank ? '' : String(part1);
    const p2Val = isBlank ? '' : String(part2);

    return `
      <svg class="hint-svg branch-svg" viewBox="0 0 186 96" width="186" height="96" aria-hidden="true">
        <text x="${aX}" y="22" class="svg-num">${a}</text>
        <text x="${opX}" y="22" class="svg-op">−</text>
        <text x="${bX}" y="22" class="svg-num svg-split-target">${b}</text>
        <text x="${eqX}" y="22" class="svg-op">=</text>
        <rect x="132" y="4" width="44" height="24" rx="5" class="svg-ans-box" />

        <!-- 从减数 b 向下分叉成 part1 (与被减数个位相同) 和 part2 -->
        <line x1="${bX}" y1="27" x2="${c1X}" y2="${boxY}" class="svg-branch-line" />
        <line x1="${bX}" y1="27" x2="${c2X}" y2="${boxY}" class="svg-branch-line" />

        <rect x="${c1X - 13}" y="${boxY}" width="26" height="21" rx="4" class="svg-part-box svg-part-need" />
        <text x="${c1X}" y="${boxY + 15}" class="svg-part-num">${p1Val}</text>

        <rect x="${c2X - 13}" y="${boxY}" width="26" height="21" rx="4" class="svg-part-box" />
        <text x="${c2X}" y="${boxY + 15}" class="svg-part-num">${p2Val}</text>

        <!-- a 减 part1 归十连线 -->
        <path d="M ${aX} 28 L ${aX} 79 L ${c1X} 79 L ${c1X} ${boxY + 21}" class="svg-ten-arc" fill="none" />
        <rect x="${(aX + c1X) / 2 - 14}" y="70" width="28" height="19" rx="9" class="svg-ten-badge" />
        <text x="${(aX + c1X) / 2}" y="83" class="svg-ten-text">10</text>
      </svg>
    `;
  }

  /**
   * 渲染「十格阵 (Ten-Frame)」SVG
   */
  function renderTenFrameSVG(problem, compact = true) {
    const { a, b, op, kind } = problem;
    const cell = compact ? 13 : 22;
    const gap = compact ? 2 : 3;
    const pad = compact ? 3 : 5;
    const frameW = pad * 2 + cell * 5 + gap * 4;
    const frameH = pad * 2 + cell * 2 + gap;

    if (kind === 'make10-blank' || (op === '+' && a + b <= 10) || (op === '-' && a <= 10)) {
      const cells = [];
      for (let i = 0; i < 10; i++) {
        const col = i % 5;
        const row = Math.floor(i / 5);
        const x = pad + col * (cell + gap);
        const y = pad + row * (cell + gap);
        const cx = x + cell / 2;
        const cy = y + cell / 2;
        const r = cell * 0.34;

        let dot = '';
        if (kind === 'make10-blank') {
          if (i < a) {
            dot = `<circle cx="${cx}" cy="${cy}" r="${r}" class="tf-dot-a" />`;
          } else {
            dot = `<circle cx="${cx}" cy="${cy}" r="${r * 0.85}" class="tf-dot-empty-hint" />`;
          }
        } else if (op === '+') {
          if (i < a) dot = `<circle cx="${cx}" cy="${cy}" r="${r}" class="tf-dot-a" />`;
          else if (i < a + b) dot = `<circle cx="${cx}" cy="${cy}" r="${r}" class="tf-dot-b" />`;
        } else if (op === '-') {
          if (i < a - b) {
            dot = `<circle cx="${cx}" cy="${cy}" r="${r}" class="tf-dot-a" />`;
          } else if (i < a) {
            dot = `<circle cx="${cx}" cy="${cy}" r="${r}" class="tf-dot-crossed" />
                   <line x1="${cx - r}" y1="${cy - r}" x2="${cx + r}" y2="${cy + r}" class="tf-cross-line" />`;
          }
        }
        cells.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" class="tf-cell" />${dot}`);
      }

      return `
        <svg class="hint-svg tenframe-svg" viewBox="0 0 ${frameW} ${frameH}" width="${frameW}" height="${frameH}" aria-hidden="true">
          <rect x="0.5" y="0.5" width="${frameW - 1}" height="${frameH - 1}" rx="4" class="tf-frame" />
          ${cells.join('')}
        </svg>
      `;
    }

    const frameGap = compact ? 8 : 14;
    const totalW = frameW * 2 + frameGap;

    const renderSingleFrame = (offsetX, filledA, filledB, crossedFrom, ghostNeed) => {
      const parts = [
        `<rect x="${offsetX + 0.5}" y="0.5" width="${frameW - 1}" height="${frameH - 1}" rx="4" class="tf-frame" />`,
      ];
      for (let i = 0; i < 10; i++) {
        const col = i % 5;
        const row = Math.floor(i / 5);
        const x = offsetX + pad + col * (cell + gap);
        const y = pad + row * (cell + gap);
        const cx = x + cell / 2;
        const cy = y + cell / 2;
        const r = cell * 0.34;

        let dot = '';
        if (crossedFrom !== null && i >= crossedFrom && i < filledA) {
          dot = `<circle cx="${cx}" cy="${cy}" r="${r}" class="tf-dot-crossed" />
                 <line x1="${cx - r}" y1="${cy - r}" x2="${cx + r}" y2="${cy + r}" class="tf-cross-line" />`;
        } else if (i < filledA) {
          dot = `<circle cx="${cx}" cy="${cy}" r="${r}" class="tf-dot-a" />`;
        } else if (i < filledA + filledB) {
          dot = `<circle cx="${cx}" cy="${cy}" r="${r}" class="tf-dot-b" />`;
        } else if (ghostNeed && i < 10) {
          dot = `<circle cx="${cx}" cy="${cy}" r="${r * 0.78}" class="tf-dot-empty-hint" />`;
        }
        parts.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" class="tf-cell" />${dot}`);
      }
      return parts.join('');
    };

    if (op === '+') {
      const bigFirst = a >= b;
      const leftCount = bigFirst ? a : b;
      const rightCount = bigFirst ? b : a;
      return `
        <svg class="hint-svg tenframe-svg" viewBox="0 0 ${totalW} ${frameH}" width="${totalW}" height="${frameH}" aria-hidden="true">
          ${renderSingleFrame(0, leftCount, 0, null, true)}
          ${renderSingleFrame(frameW + frameGap, 0, rightCount, null, false)}
        </svg>
      `;
    } else {
      const ones = a - 10;
      return `
        <svg class="hint-svg tenframe-svg" viewBox="0 0 ${totalW} ${frameH}" width="${totalW}" height="${frameH}" aria-hidden="true">
          ${renderSingleFrame(0, 10, 0, 10 - b, false)}
          ${renderSingleFrame(frameW + frameGap, ones, 0, null, false)}
        </svg>
      `;
    }
  }

  /**
   * 渲染小学标准「竖式计算格」SVG（支持两位数±两位数、两位数±一位数）
   */
  function renderVerticalColumnSVG(problem, mode = 'blank') {
    const { a, b, op, analysis } = problem;
    const isBlank = mode === 'blank';
    const a10 = Math.floor(a / 10);
    const a1 = a % 10;
    const b10 = Math.floor(b / 10);
    const b1 = b % 10;
    const isCarry = analysis.method === 'carry100' || analysis.method === 'carry100_1d';
    const isBorrow = analysis.method === 'borrow100' || analysis.method === 'borrow100_1d';
    const opSym = op === '-' ? '−' : '+';

    const markHTML = isCarry
      ? `<circle cx="96" cy="59" r="6.5" class="svg-ten-badge" />
         <text x="96" y="62.5" class="svg-ten-text" style="font-size:10px;">${isBlank ? '' : '1'}</text>`
      : isBorrow
        ? `<circle cx="80" cy="14" r="3.2" class="svg-split-target" />`
        : '';

    const ansTenText = isBlank ? '' : (Math.floor(problem.ans / 10) || '');
    const ansOneText = isBlank ? '' : String(problem.ans % 10);

    return `
      <svg class="hint-svg branch-svg vertical-svg" viewBox="0 0 186 100" width="186" height="100" aria-hidden="true">
        <text x="6" y="16" class="svg-part-num" style="text-anchor:start;font-size:11px;fill:#6e7582;">${a} ${opSym} ${b} =</text>
        <text x="80" y="12" class="svg-part-num" style="font-size:9px;fill:#8a919e;">十</text>
        <text x="112" y="12" class="svg-part-num" style="font-size:9px;fill:#8a919e;">个</text>

        <text x="80" y="34" class="svg-num">${a10 > 0 ? a10 : ''}</text>
        <text x="112" y="34" class="svg-num">${a1}</text>

        <text x="52" y="58" class="svg-op">${opSym}</text>
        <text x="80" y="58" class="svg-num">${b10 > 0 ? b10 : ''}</text>
        <text x="112" y="58" class="svg-num">${b1}</text>

        ${markHTML}

        <line x1="42" y1="67" x2="132" y2="67" class="svg-branch-line" style="stroke:#22262e;stroke-width:1.8;" />

        <rect x="66" y="73" width="28" height="23" rx="4" class="svg-part-box" />
        <text x="80" y="89" class="svg-part-num">${ansTenText}</text>

        <rect x="98" y="73" width="28" height="23" rx="4" class="svg-part-box svg-part-need" />
        <text x="112" y="89" class="svg-part-num">${ansOneText}</text>
      </svg>
    `;
  }

  /**
   * 渲染「连加连减 / 加减混合」带中间步骤框 SVG（帮孩子写下第一步得数防粗心）
   */
  function renderChainStepSVG(problem, mode = 'blank') {
    const s1 = problem.op1 === '-' ? '−' : '+';
    const s2 = problem.op2 === '-' ? '−' : '+';
    const isBlank = mode === 'blank';
    const midVal = isBlank ? '' : String(problem.mid);

    return `
      <svg class="hint-svg branch-svg chain-svg" viewBox="0 0 212 82" width="212" height="82" aria-hidden="true">
        <text x="20" y="24" class="svg-num">${problem.a}</text>
        <text x="45" y="24" class="svg-op">${s1}</text>
        <text x="70" y="24" class="svg-num">${problem.b}</text>
        <text x="95" y="24" class="svg-op">${s2}</text>
        <text x="118" y="24" class="svg-num">${problem.c}</text>
        <text x="142" y="24" class="svg-op">=</text>
        <rect x="158" y="6" width="44" height="24" rx="5" class="svg-ans-box" />

        <!-- 第一步横线与中间结果小框 -->
        <path d="M 10 34 L 10 42 L 80 42 L 80 34" class="svg-ten-arc" fill="none" />
        <line x1="45" y1="42" x2="45" y2="52" class="svg-branch-line" />
        <rect x="29" y="52" width="32" height="22" rx="4" class="svg-part-box svg-part-need" />
        <text x="45" y="67" class="svg-part-num">${midVal}</text>
        <text x="118" y="66" class="svg-part-num" style="font-size:10px;fill:#8a919e;">先算第一步</text>
      </svg>
    `;
  }

  /**
   * 渲染「一图四式 / 加减一家亲」打印卡片 HTML（记 1 组数字，写出 2 道加 + 2 道减）
   */
  function renderFactFamilyCardHTML(family, mode = 'blank') {
    const { a, b, sum, index } = family;
    const isFull = mode === 'full';
    const box = (val) => `<span class="ff-blank">${isFull ? val : ''}</span>`;
    return `
      <div class="print-item print-item--family">
        <div class="ff-head">
          <span class="print-idx">${index}.</span>
          <div class="ff-triangle" aria-label="数字一家亲：${sum}、${a}、${b}">
            <span class="ff-node ff-node--sum">${sum}</span>
            <div class="ff-node-row">
              <span class="ff-node">${a}</span>
              <span class="ff-node">${b}</span>
            </div>
          </div>
        </div>
        <div class="ff-eqs">
          <div class="ff-eq">${box(a)} + ${box(b)} = ${box(sum)}</div>
          <div class="ff-eq">${box(b)} + ${box(a)} = ${box(sum)}</div>
          <div class="ff-eq">${box(sum)} − ${box(a)} = ${box(b)}</div>
          <div class="ff-eq">${box(sum)} − ${box(b)} = ${box(a)}</div>
        </div>
      </div>
    `;
  }

  /**
   * 统一入口：根据题型和提示模式渲染打印卡片内容
   */
  function renderPrintableItemHTML(problem, hintMode, options = {}) {
    const { analysis, kind } = problem;
    const borrowMethod = options.borrowMethod || 'break10';

    // 1. 比大小题（> < =）
    if (kind === 'compare') {
      const showHelper = hintMode === 'branch-full' || hintMode === 'branch-blank' || hintMode === 'tenframe';
      const rightIsExpr = /[+−-]/.test(problem.rightExpr);
      const lHint = hintMode === 'branch-full' ? String(problem.leftVal) : '';
      const rHint = hintMode === 'branch-full' ? String(problem.rightVal) : '';
      return `
        <div class="print-item print-item--compare ${showHelper ? 'has-helper' : ''}">
          <span class="print-idx">${problem.index}.</span>
          <div class="cmp-body">
            <div class="cmp-expr-row">
              <span class="cmp-side">${problem.leftExpr}</span>
              <span class="cmp-circle" aria-label="比较符号圆圈"></span>
              <span class="cmp-side">${problem.rightExpr}</span>
            </div>
            ${showHelper ? `
              <div class="cmp-helper-row">
                <span class="cmp-helper-box">${lHint}</span>
                <span class="cmp-helper-gap"></span>
                <span class="cmp-helper-box ${rightIsExpr ? '' : 'is-empty-placeholder'}">${rightIsExpr ? rHint : ''}</span>
              </div>
            ` : ''}
          </div>
        </div>
      `;
    }

    // 2. 连加连减 / 加减混合
    if (kind === 'chain') {
      if (hintMode === 'branch-full' || hintMode === 'branch-blank' || hintMode === 'tenframe') {
        const mode = hintMode === 'branch-full' ? 'full' : 'blank';
        return `
          <div class="print-item print-item--branch">
            <span class="print-idx">${problem.index}.</span>
            ${renderChainStepSVG(problem, mode)}
          </div>
        `;
      }
      const s1 = problem.op1 === '-' ? '−' : '+';
      const s2 = problem.op2 === '-' ? '−' : '+';
      return `
        <div class="print-item print-item--plain">
          <span class="print-idx">${problem.index}.</span>
          <span class="expr-row expr-row--chain">
            <span class="expr-num">${problem.a}</span><span class="expr-op">${s1}</span><span class="expr-num">${problem.b}</span><span class="expr-op">${s2}</span><span class="expr-num">${problem.c}</span><span class="expr-op">=</span><span class="expr-line"></span>
          </span>
        </div>
      `;
    }

    // 3. 20以内括号填空（求未知数）
    if (kind && kind.startsWith('unknown-')) {
      let exprHTML = '';
      if (kind === 'unknown-add-right') {
        exprHTML = `<span class="expr-num">${problem.a}</span><span class="expr-op">+</span><span class="expr-blank"></span><span class="expr-op">=</span><span class="expr-num">${problem.b}</span>`;
      } else if (kind === 'unknown-add-left') {
        exprHTML = `<span class="expr-blank"></span><span class="expr-op">+</span><span class="expr-num">${problem.a}</span><span class="expr-op">=</span><span class="expr-num">${problem.b}</span>`;
      } else if (kind === 'unknown-sub-right') {
        exprHTML = `<span class="expr-num">${problem.a}</span><span class="expr-op">−</span><span class="expr-blank"></span><span class="expr-op">=</span><span class="expr-num">${problem.b}</span>`;
      } else {
        exprHTML = `<span class="expr-blank"></span><span class="expr-op">−</span><span class="expr-num">${problem.a}</span><span class="expr-op">=</span><span class="expr-num">${problem.b}</span>`;
      }
      return `
        <div class="print-item print-item--plain">
          <span class="print-idx">${problem.index}.</span>
          <span class="expr-row">${exprHTML}</span>
        </div>
      `;
    }

    // 4. 枝形 / 竖式提示模式
    if (hintMode === 'branch-full' || hintMode === 'branch-blank') {
      const mode = hintMode === 'branch-full' ? 'full' : 'blank';
      if (analysis.method === 'make10') {
        return `
          <div class="print-item print-item--branch">
            <span class="print-idx">${problem.index}.</span>
            ${renderMake10BranchSVG(problem, mode)}
          </div>
        `;
      }
      if (analysis.method === 'break10') {
        const svg = borrowMethod === 'flat10'
          ? renderFlat10BranchSVG(problem, mode)
          : renderBreak10BranchSVG(problem, mode);
        return `
          <div class="print-item print-item--branch">
            <span class="print-idx">${problem.index}.</span>
            ${svg}
          </div>
        `;
      }
      if (
        analysis.method === 'carry100' ||
        analysis.method === 'borrow100' ||
        analysis.method === 'carry100_1d' ||
        analysis.method === 'borrow100_1d' ||
        analysis.method === 'within100-basic'
      ) {
        return `
          <div class="print-item print-item--branch">
            <span class="print-idx">${problem.index}.</span>
            ${renderVerticalColumnSVG(problem, mode)}
          </div>
        `;
      }
      return renderTenFrameItemHTML(problem);
    }

    if (hintMode === 'tenframe') {
      if (
        analysis.method === 'carry100' ||
        analysis.method === 'borrow100' ||
        analysis.method === 'carry100_1d' ||
        analysis.method === 'borrow100_1d' ||
        analysis.method === 'within100-basic'
      ) {
        return `
          <div class="print-item print-item--branch">
            <span class="print-idx">${problem.index}.</span>
            ${renderVerticalColumnSVG(problem, 'blank')}
          </div>
        `;
      }
      return renderTenFrameItemHTML(problem);
    }

    // 5. 纯口算标准题
    const exprHTML = kind === 'make10-blank'
      ? `<span class="expr-num">${problem.a}</span><span class="expr-op">+</span><span class="expr-blank"></span><span class="expr-op">=</span><span class="expr-num">10</span>`
      : `<span class="expr-num">${problem.a}</span><span class="expr-op">${problem.op === '-' ? '−' : '+'}</span><span class="expr-num">${problem.b}</span><span class="expr-op">=</span><span class="expr-line"></span>`;

    return `
      <div class="print-item print-item--plain">
        <span class="print-idx">${problem.index}.</span>
        <span class="expr-row">${exprHTML}</span>
      </div>
    `;
  }

  function renderTenFrameItemHTML(problem) {
    const exprHTML = problem.kind === 'make10-blank'
      ? `<span class="expr-num">${problem.a}</span><span class="expr-op">+</span><span class="expr-blank"></span><span class="expr-op">=</span><span class="expr-num">10</span>`
      : `<span class="expr-num">${problem.a}</span><span class="expr-op">${problem.op === '-' ? '−' : '+'}</span><span class="expr-num">${problem.b}</span><span class="expr-op">=</span><span class="expr-line"></span>`;

    return `
      <div class="print-item print-item--tenframe">
        <div class="print-tf-top">
          <span class="print-idx">${problem.index}.</span>
          <span class="expr-row">${exprHTML}</span>
        </div>
        <div class="print-tf-visual">
          ${renderTenFrameSVG(problem, true)}
        </div>
      </div>
    `;
  }

  global.SvgHelpers = {
    renderMake10BranchSVG,
    renderBreak10BranchSVG,
    renderFlat10BranchSVG,
    renderVerticalColumnSVG,
    renderChainStepSVG,
    renderFactFamilyCardHTML,
    renderTenFrameSVG,
    renderPrintableItemHTML,
  };
})(window);
