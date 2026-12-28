/* ==========================================================================
   svg-helpers.js — 可打印 & 互动 SVG 教学图示（凑十/破十枝形图、十格阵）
   ========================================================================== */

(function (global) {
  'use strict';

  /**
   * 渲染「凑十法」枝形拆解图 SVG（小学一年级教材标准样式）
   * @param {Object} problem  题目对象（含 a, b, op, ans, analysis）
   * @param {'full'|'blank'} mode 'full'=完整提示（填好拆分数字），'blank'=引导填空（留空方框让孩子自己拆）
   */
  function renderMake10BranchSVG(problem, mode = 'full') {
    const { a, b, analysis } = problem;
    const { splitSide, need, rest } = analysis;
    const isBlank = mode === 'blank';

    // 坐标系：viewBox="0 0 184 96"
    // 顶部算式对齐位置：a 在 x=26, '+' 在 x=54, b 在 x=82, '=' 在 x=112, 答案框在 x=126..176
    const aX = 28;
    const opX = 56;
    const bX = 84;
    const eqX = 112;

    if (splitSide === 'right') {
      // 拆右边的数 b -> 分成 leftChild=need (靠近a凑10) 和 rightChild=rest
      const c1X = 64;
      const c2X = 104;
      const boxY = 44;
      const leftVal = isBlank ? '' : String(need);
      const rightVal = isBlank ? '' : String(rest);

      return `
        <svg class="hint-svg branch-svg" viewBox="0 0 186 96" width="186" height="96" aria-hidden="true">
          <!-- 顶部算式 -->
          <text x="${aX}" y="22" class="svg-num">${a}</text>
          <text x="${opX}" y="22" class="svg-op">+</text>
          <text x="${bX}" y="22" class="svg-num svg-split-target">${b}</text>
          <text x="${eqX}" y="22" class="svg-op">=</text>
          <rect x="128" y="4" width="46" height="24" rx="5" class="svg-ans-box" />

          <!-- 从 b 向下分叉的两条斜线 -->
          <line x1="${bX}" y1="27" x2="${c1X}" y2="${boxY}" class="svg-branch-line" />
          <line x1="${bX}" y1="27" x2="${c2X}" y2="${boxY}" class="svg-branch-line" />

          <!-- 拆分后的两个小方框 -->
          <rect x="${c1X - 13}" y="${boxY}" width="26" height="21" rx="4" class="svg-part-box svg-part-need" />
          <text x="${c1X}" y="${boxY + 15}" class="svg-part-num">${leftVal}</text>

          <rect x="${c2X - 13}" y="${boxY}" width="26" height="21" rx="4" class="svg-part-box" />
          <text x="${c2X}" y="${boxY + 15}" class="svg-part-num">${rightVal}</text>

          <!-- 凑十折线：把 a 和 need 连到 10 -->
          <path d="M ${aX} 28 L ${aX} 79 L ${c1X} 79 L ${c1X} ${boxY + 21}" class="svg-ten-arc" fill="none" />
          <rect x="${(aX + c1X) / 2 - 14}" y="70" width="28" height="19" rx="9" class="svg-ten-badge" />
          <text x="${(aX + c1X) / 2}" y="83" class="svg-ten-text">10</text>
        </svg>
      `;
    } else {
      // 拆左边的数 a -> 分成 leftChild=rest 和 rightChild=need (靠近b凑10)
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

          <!-- 从 a 分叉 -->
          <line x1="${aX}" y1="27" x2="${c1X + 4}" y2="${boxY}" class="svg-branch-line" />
          <line x1="${aX}" y1="27" x2="${c2X}" y2="${boxY}" class="svg-branch-line" />

          <rect x="${c1X - 9}" y="${boxY}" width="26" height="21" rx="4" class="svg-part-box" />
          <text x="${c1X + 4}" y="${boxY + 15}" class="svg-part-num">${leftVal}</text>

          <rect x="${c2X - 13}" y="${boxY}" width="26" height="21" rx="4" class="svg-part-box svg-part-need" />
          <text x="${c2X}" y="${boxY + 15}" class="svg-part-num">${rightVal}</text>

          <!-- 凑十折线：把 need 和 b 连到 10 -->
          <path d="M ${c2X} ${boxY + 21} L ${c2X} 79 L ${bX} 79 L ${bX} 28" class="svg-ten-arc" fill="none" />
          <rect x="${(c2X + bX) / 2 - 14}" y="70" width="28" height="19" rx="9" class="svg-ten-badge" />
          <text x="${(c2X + bX) / 2}" y="83" class="svg-ten-text">10</text>
        </svg>
      `;
    }
  }

  /**
   * 渲染「破十法」枝形拆解图 SVG（用于 20 以内退位减法，如 13 - 8）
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

        <!-- 从被减数 a 分叉成 ones 和 10 -->
        <line x1="${aX}" y1="27" x2="${c1X}" y2="${boxY}" class="svg-branch-line" />
        <line x1="${aX}" y1="27" x2="${c2X}" y2="${boxY}" class="svg-branch-line" />

        <rect x="${c1X - 13}" y="${boxY}" width="26" height="21" rx="4" class="svg-part-box" />
        <text x="${c1X}" y="${boxY + 15}" class="svg-part-num">${onesVal}</text>

        <rect x="${c2X - 14}" y="${boxY}" width="28" height="21" rx="4" class="svg-part-box svg-part-need" />
        <text x="${c2X}" y="${boxY + 15}" class="svg-part-num">${tenVal}</text>

        <!-- 10 减 b 的连线与差值 -->
        <path d="M ${c2X} ${boxY + 21} L ${c2X} 79 L ${bX} 79 L ${bX} 28" class="svg-ten-arc" fill="none" />
        <rect x="${(c2X + bX) / 2 - 14}" y="70" width="28" height="19" rx="9" class="svg-ten-badge" />
        <text x="${(c2X + bX) / 2}" y="83" class="svg-ten-text">${subResVal}</text>
      </svg>
    `;
  }

  /**
   * 渲染「十格阵 (Ten-Frame)」SVG
   * 用于打印纸直观提示，以及互动课堂可视化
   */
  function renderTenFrameSVG(problem, compact = true) {
    const { a, b, op, kind } = problem;
    const cell = compact ? 13 : 22;
    const gap = compact ? 2 : 3;
    const pad = compact ? 3 : 5;
    const frameW = pad * 2 + cell * 5 + gap * 4;
    const frameH = pad * 2 + cell * 2 + gap;

    // 凑十好朋友 / 10以内加法 / 10以内减法 -> 单十格阵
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

    // 20以内进位加 / 退位减 -> 双十格阵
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
      // 左框放第一个加数 a（空位虚线提醒凑满10差几个），右框放第二个加数 b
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
      // 退位减法：左框满10划掉 b 个（直观破十法），右框放个位 a-10 个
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
   * 渲染小学标准「竖式计算格」SVG（用于 100 以内两位数加减法，如 15 + 19、34 - 19）
   * @param {Object} problem
   * @param {'full'|'blank'} mode
   */
  function renderVerticalColumnSVG(problem, mode = 'blank') {
    const { a, b, op, analysis } = problem;
    const isBlank = mode === 'blank';
    const a10 = Math.floor(a / 10);
    const a1 = a % 10;
    const b10 = Math.floor(b / 10);
    const b1 = b % 10;
    const isCarry = analysis.method === 'carry100';
    const isBorrow = analysis.method === 'borrow100';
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
        <!-- 顶部小字提示横式 -->
        <text x="6" y="16" class="svg-part-num" style="text-anchor:start;font-size:11px;fill:#6e7582;">${a} ${opSym} ${b} =</text>
        <!-- 数位标签 -->
        <text x="80" y="12" class="svg-part-num" style="font-size:9px;fill:#8a919e;">十</text>
        <text x="112" y="12" class="svg-part-num" style="font-size:9px;fill:#8a919e;">个</text>

        <!-- 第一行被加数/被减数 -->
        <text x="80" y="34" class="svg-num">${a10 > 0 ? a10 : ''}</text>
        <text x="112" y="34" class="svg-num">${a1}</text>

        <!-- 第二行符号与加数/减数 -->
        <text x="52" y="58" class="svg-op">${opSym}</text>
        <text x="80" y="58" class="svg-num">${b10 > 0 ? b10 : ''}</text>
        <text x="112" y="58" class="svg-num">${b1}</text>

        <!-- 进位小1 或 退位点 -->
        ${markHTML}

        <!-- 竖式横线 -->
        <line x1="42" y1="67" x2="132" y2="67" class="svg-branch-line" style="stroke:#22262e;stroke-width:1.8;" />

        <!-- 答案格（十位 + 个位） -->
        <rect x="66" y="73" width="28" height="23" rx="4" class="svg-part-box" />
        <text x="80" y="89" class="svg-part-num">${ansTenText}</text>

        <rect x="98" y="73" width="28" height="23" rx="4" class="svg-part-box svg-part-need" />
        <text x="112" y="89" class="svg-part-num">${ansOneText}</text>
      </svg>
    `;
  }

  /**
   * 统一入口：根据题型和提示模式渲染打印卡片内容
   */
  function renderPrintableItemHTML(problem, hintMode) {
    const { analysis, kind } = problem;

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
        return `
          <div class="print-item print-item--branch">
            <span class="print-idx">${problem.index}.</span>
            ${renderBreak10BranchSVG(problem, mode)}
          </div>
        `;
      }
      if (analysis.method === 'carry100' || analysis.method === 'borrow100' || analysis.method === 'within100-basic') {
        return `
          <div class="print-item print-item--branch">
            <span class="print-idx">${problem.index}.</span>
            ${renderVerticalColumnSVG(problem, mode)}
          </div>
        `;
      }
      // 10以内或好朋友题，在枝形模式下自动降级为十格阵点数辅助
      return renderTenFrameItemHTML(problem);
    }

    if (hintMode === 'tenframe') {
      if (analysis.method === 'carry100' || analysis.method === 'borrow100' || analysis.method === 'within100-basic') {
        return `
          <div class="print-item print-item--branch">
            <span class="print-idx">${problem.index}.</span>
            ${renderVerticalColumnSVG(problem, 'blank')}
          </div>
        `;
      }
      return renderTenFrameItemHTML(problem);
    }

    // 纯口算标准题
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
    renderVerticalColumnSVG,
    renderTenFrameSVG,
    renderPrintableItemHTML,
  };
})(window);
