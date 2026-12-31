/* ==========================================================================
   exam-svg.js — 小学一年级数学综合试卷矢量图示库
   覆盖：3D等轴测立体图形、折纸展开、3D积木堆叠（含隐藏底层块）、计数实物、
         计数器、小棒、数轴与跳格弧线、砖块分合塔、九宫格、点阵规律、
         连加/连减/一图三式/大括号看图列式、对话气泡人物
   ========================================================================== */

(function (global) {
  'use strict';

  /* ==================== 1. 基础 3D 立体图形 SVG ==================== */

  /**
   * 渲染单个立体图形（支持长方体竖/横、正方体、圆柱竖/横、球、三棱柱）
   * @param {'cuboid-v'|'cuboid-h'|'cube'|'cylinder-v'|'cylinder-h'|'sphere'|'prism'} type
   * @param {number} size  目标渲染高度(px)
   */
  function renderSolidSVG(type, size = 44) {
    const s = Number(size) || 44;
    switch (type) {
      case 'cube': {
        const w = Math.round(s * 0.96);
        return `<svg class="ex-svg ex-solid" viewBox="0 0 48 48" width="${w}" height="${s}" aria-hidden="true">
          <polygon points="8,16 24,8 40,16 24,24" class="ex-3d-top"/>
          <polygon points="8,16 24,24 24,42 8,34" class="ex-3d-left"/>
          <polygon points="24,24 40,16 40,34 24,42" class="ex-3d-right"/>
        </svg>`;
      }
      case 'cuboid-v': {
        const w = Math.round(s * 0.72);
        return `<svg class="ex-svg ex-solid" viewBox="0 0 38 52" width="${w}" height="${s}" aria-hidden="true">
          <polygon points="7,12 19,6 31,12 19,18" class="ex-3d-top"/>
          <polygon points="7,12 19,18 19,46 7,40" class="ex-3d-left"/>
          <polygon points="19,18 31,12 31,40 19,46" class="ex-3d-right"/>
        </svg>`;
      }
      case 'cuboid-h': {
        const w = Math.round(s * 1.48);
        return `<svg class="ex-svg ex-solid" viewBox="0 0 72 44" width="${w}" height="${s}" aria-hidden="true">
          <polygon points="6,18 22,10 66,10 50,18" class="ex-3d-top"/>
          <polygon points="6,18 50,18 50,36 6,36" class="ex-3d-left"/>
          <polygon points="50,18 66,10 66,28 50,36" class="ex-3d-right"/>
        </svg>`;
      }
      case 'cylinder-v': {
        const w = Math.round(s * 0.78);
        return `<svg class="ex-svg ex-solid" viewBox="0 0 40 50" width="${w}" height="${s}" aria-hidden="true">
          <path d="M 8 12 L 8 39 A 12 5 0 0 0 32 39 L 32 12 Z" class="ex-3d-left"/>
          <ellipse cx="20" cy="12" rx="12" ry="5" class="ex-3d-top"/>
          <path d="M 8 39 A 12 5 0 0 0 32 39" fill="none" class="ex-3d-stroke"/>
        </svg>`;
      }
      case 'cylinder-h': {
        const w = Math.round(s * 1.38);
        return `<svg class="ex-svg ex-solid" viewBox="0 0 68 42" width="${w}" height="${s}" aria-hidden="true">
          <path d="M 14 11 L 54 11 A 7 12 0 0 1 54 35 L 14 35 Z" class="ex-3d-left"/>
          <ellipse cx="14" cy="23" rx="7" ry="12" class="ex-3d-top"/>
          <path d="M 54 11 A 7 12 0 0 1 54 35" fill="none" class="ex-3d-stroke"/>
        </svg>`;
      }
      case 'sphere': {
        const w = Math.round(s * 0.96);
        return `<svg class="ex-svg ex-solid" viewBox="0 0 48 48" width="${w}" height="${s}" aria-hidden="true">
          <circle cx="24" cy="24" r="17" class="ex-3d-sphere"/>
          <ellipse cx="24" cy="24" rx="17" ry="6" fill="none" class="ex-3d-dashed"/>
          <circle cx="18" cy="17" r="3.4" class="ex-3d-highlight"/>
        </svg>`;
      }
      case 'prism': {
        const w = Math.round(s * 0.86);
        return `<svg class="ex-svg ex-solid" viewBox="0 0 44 50" width="${w}" height="${s}" aria-hidden="true">
          <polygon points="8,14 23,6 36,15" class="ex-3d-top"/>
          <polygon points="8,14 23,19 23,44 8,38" class="ex-3d-left"/>
          <polygon points="23,19 36,15 36,40 23,44" class="ex-3d-right"/>
        </svg>`;
      }
      default:
        return renderSolidSVG('cube', s);
    }
  }

  /**
   * 折纸围立体示意 SVG（原卷第 1 题）
   * @param {'fold4'|'fold3'|'roll0'} kind
   */
  function renderPaperFoldDiagram(kind) {
    if (kind === 'fold4') {
      return `<svg class="ex-svg" viewBox="0 0 116 44" width="112" height="42" aria-hidden="true">
        <rect x="4" y="6" width="52" height="32" rx="1" class="ex-paper-rect"/>
        <line x1="17" y1="6" x2="17" y2="38" class="ex-fold-line"/>
        <line x1="30" y1="6" x2="30" y2="38" class="ex-fold-line"/>
        <line x1="43" y1="6" x2="43" y2="38" class="ex-fold-line"/>
        <path d="M 62 22 L 77 22 M 73 18 L 78 22 L 73 26" fill="none" class="ex-arrow"/>
        <rect x="85" y="10" width="24" height="24" rx="4" class="ex-q-box"/>
        <text x="97" y="27" class="ex-svg-qmark">?</text>
      </svg>`;
    }
    if (kind === 'fold3') {
      return `<svg class="ex-svg" viewBox="0 0 116 44" width="112" height="42" aria-hidden="true">
        <rect x="6" y="6" width="48" height="32" rx="1" class="ex-paper-rect"/>
        <line x1="22" y1="6" x2="22" y2="38" class="ex-fold-line"/>
        <line x1="38" y1="6" x2="38" y2="38" class="ex-fold-line"/>
        <path d="M 60 22 L 76 22 M 72 18 L 77 22 L 72 26" fill="none" class="ex-arrow"/>
        <rect x="85" y="10" width="24" height="24" rx="4" class="ex-q-box"/>
        <text x="97" y="27" class="ex-svg-qmark">?</text>
      </svg>`;
    }
    // roll0：无折痕平滑卷起 → 圆柱
    return `<svg class="ex-svg" viewBox="0 0 116 44" width="112" height="42" aria-hidden="true">
      <rect x="6" y="6" width="48" height="32" rx="1" class="ex-paper-rect"/>
      <path d="M 14 22 C 22 14, 38 14, 46 22" fill="none" class="ex-fold-line"/>
      <path d="M 43 18 L 47 22 L 42 24" fill="none" class="ex-fold-line"/>
      <path d="M 60 22 L 76 22 M 72 18 L 77 22 L 72 26" fill="none" class="ex-arrow"/>
      <rect x="85" y="10" width="24" height="24" rx="4" class="ex-q-box"/>
      <text x="97" y="27" class="ex-svg-qmark">?</text>
    </svg>`;
  }

  /**
   * 立体叠放稳定性选项图（用于选择题变体：哪种搭法最稳 / 最容易滚）
   * @param {'stable'|'sphere-bottom'|'cyl-roll'} variant
   */
  function renderStackStabilitySVG(variant) {
    if (variant === 'stable') {
      return `<svg class="ex-svg" viewBox="0 0 64 56" width="58" height="50" aria-hidden="true">
        <polygon points="8,36 18,30 56,30 46,36" class="ex-3d-top"/>
        <polygon points="8,36 46,36 46,48 8,48" class="ex-3d-left"/>
        <polygon points="46,36 56,30 56,42 46,48" class="ex-3d-right"/>
        <polygon points="21,16 32,10 43,16 32,22" class="ex-3d-top"/>
        <polygon points="21,16 32,22 32,34 21,28" class="ex-3d-left"/>
        <polygon points="32,22 43,16 43,28 32,34" class="ex-3d-right"/>
      </svg>`;
    }
    if (variant === 'sphere-bottom') {
      return `<svg class="ex-svg" viewBox="0 0 64 56" width="58" height="50" aria-hidden="true">
        <circle cx="32" cy="40" r="11" class="ex-3d-sphere"/>
        <polygon points="20,16 32,10 44,16 32,22" class="ex-3d-top"/>
        <polygon points="20,16 32,22 32,31 20,25" class="ex-3d-left"/>
        <polygon points="32,22 44,16 44,25 32,31" class="ex-3d-right"/>
      </svg>`;
    }
    // cyl-roll：横放圆柱上放正方体
    return `<svg class="ex-svg" viewBox="0 0 64 56" width="58" height="50" aria-hidden="true">
      <path d="M 16 33 L 48 33 A 5 9 0 0 1 48 51 L 16 51 Z" class="ex-3d-left"/>
      <ellipse cx="16" cy="42" rx="5" ry="9" class="ex-3d-top"/>
      <polygon points="22,16 32,11 42,16 32,21" class="ex-3d-top"/>
      <polygon points="22,16 32,21 32,32 22,27" class="ex-3d-left"/>
      <polygon points="32,21 42,16 42,27 32,32" class="ex-3d-right"/>
    </svg>`;
  }

  /**
   * 立体图形印画平面图形（球/正方体/圆柱/长方体）
   */
  function renderFlatShapeSVG(shape, size = 24) {
    const s = Number(size) || 24;
    if (shape === 'circle') {
      return `<svg class="ex-svg ex-inline-svg" viewBox="0 0 28 28" width="${s}" height="${s}" aria-hidden="true"><circle cx="14" cy="14" r="10" class="ex-flat-shape"/></svg>`;
    }
    if (shape === 'square') {
      return `<svg class="ex-svg ex-inline-svg" viewBox="0 0 28 28" width="${s}" height="${s}" aria-hidden="true"><rect x="4" y="4" width="20" height="20" class="ex-flat-shape"/></svg>`;
    }
    if (shape === 'rect') {
      return `<svg class="ex-svg ex-inline-svg" viewBox="0 0 36 28" width="${Math.round(s * 1.28)}" height="${s}" aria-hidden="true"><rect x="3" y="6" width="30" height="16" class="ex-flat-shape"/></svg>`;
    }
    if (shape === 'triangle') {
      return `<svg class="ex-svg ex-inline-svg" viewBox="0 0 28 28" width="${s}" height="${s}" aria-hidden="true"><polygon points="14,3 25,23 3,23" class="ex-flat-shape"/></svg>`;
    }
    return '';
  }

  /* ==================== 2. 等轴测 3D 积木堆叠 SVG（含隐藏块精确遮挡） ==================== */

  /**
   * 根据三维体素坐标列表 [(x, y, z), ...] 绘制精准等轴测 3D 小正方体堆叠图
   * 坐标系：x 向右前，y 向左前，z 向上；按画家算法 (x + y, z) 从后到前、从下到上绘制
   */
  function renderCubePileSVG(voxels, unit = 14) {
    const dx = unit * 0.92;
    const dy = unit * 0.48;
    const dz = unit * 0.98;

    const sorted = [...voxels].sort((a, b) => {
      const da = a[0] + a[1];
      const db = b[0] + b[1];
      if (da !== db) return da - db;
      if (a[2] !== b[2]) return a[2] - b[2];
      return a[0] - b[0];
    });

    // 先算出每个方块的投影范围，自动居中并紧贴 viewBox
    const proj = (x, y, z) => ({
      px: (x - y) * dx,
      py: (x + y) * dy - z * dz,
    });

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const cubePolys = sorted.map(([x, y, z]) => {
      const c = proj(x, y, z); // 顶面中心
      const top = [
        [c.px, c.py - dy],
        [c.px + dx, c.py],
        [c.px, c.py + dy],
        [c.px - dx, c.py],
      ];
      const left = [
        [c.px - dx, c.py],
        [c.px, c.py + dy],
        [c.px, c.py + dy + dz],
        [c.px - dx, c.py + dz],
      ];
      const right = [
        [c.px, c.py + dy],
        [c.px + dx, c.py],
        [c.px + dx, c.py + dz],
        [c.px, c.py + dy + dz],
      ];
      for (const pts of [top, left, right]) {
        for (const [px, py] of pts) {
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
      }
      return { top, left, right };
    });

    const pad = 4;
    const w = Math.ceil(maxX - minX + pad * 2);
    const h = Math.ceil(maxY - minY + pad * 2);
    const ox = -minX + pad;
    const oy = -minY + pad;
    const fmt = (pts) => pts.map(([px, py]) => `${(px + ox).toFixed(1)},${(py + oy).toFixed(1)}`).join(' ');

    const body = cubePolys
      .map(
        (cp) => `
        <polygon points="${fmt(cp.top)}" class="ex-3d-top"/>
        <polygon points="${fmt(cp.left)}" class="ex-3d-left"/>
        <polygon points="${fmt(cp.right)}" class="ex-3d-right"/>`
      )
      .join('');

    return `<svg class="ex-svg ex-cube-pile" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${body}</svg>`;
  }

  /* ==================== 3. 对话气泡小人物 SVG（原卷第 5 题） ==================== */

  function renderKidSpeechSVG(styleIdx, speechText) {
    const hairPaths = [
      // 0: 短发男孩
      `<path d="M 10 21 C 10 11, 28 11, 28 21 C 25 17, 13 17, 10 21 Z" class="ex-kid-hair"/>`,
      // 1: 双马尾女孩
      `<circle cx="9" cy="19" r="4" class="ex-kid-hair"/><circle cx="29" cy="19" r="4" class="ex-kid-hair"/><path d="M 11 20 C 12 11, 26 11, 27 20 C 23 16, 15 16, 11 20 Z" class="ex-kid-hair"/>`,
      // 2: 刺猬头男孩
      `<polygon points="10,20 13,11 17,15 20,10 23,15 27,12 28,20" class="ex-kid-hair"/>`,
    ];
    const hair = hairPaths[styleIdx % hairPaths.length];

    // 自动折行（每行最多 5~6 个汉字）
    let line1 = speechText;
    let line2 = '';
    if (speechText.length > 5) {
      const splitAt = Math.ceil(speechText.length / 2);
      line1 = speechText.slice(0, splitAt);
      line2 = speechText.slice(splitAt);
    }

    const textEl = line2
      ? `<text x="72" y="18" class="ex-speech-txt">${line1}</text><text x="72" y="31" class="ex-speech-txt">${line2}</text>`
      : `<text x="72" y="25" class="ex-speech-txt">${line1}</text>`;

    return `<svg class="ex-svg" viewBox="0 0 114 44" width="110" height="42" aria-hidden="true">
      <circle cx="19" cy="23" r="10" class="ex-kid-face"/>
      ${hair}
      <circle cx="16" cy="23" r="1.2" class="ex-ink-fill"/>
      <circle cx="22" cy="23" r="1.2" class="ex-ink-fill"/>
      <path d="M 16 27 Q 19 30 22 27" fill="none" class="ex-ink-stroke-sm"/>
      <path d="M 11 41 C 12 34, 26 34, 27 41 Z" class="ex-kid-shirt"/>
      <path d="M 38 6 H 106 Q 110 6 110 10 V 33 Q 110 37 106 37 H 44 L 34 32 L 38 26 V 10 Q 38 6 42 6 Z" class="ex-speech-bubble"/>
      ${textEl}
    </svg>`;
  }

  /* ==================== 4. 看图写数 SVG（水果盘 / 计数器 / 小棒 / 整齐点阵） ==================== */

  function renderFruitPlateSVG(count, fruitType = 'apple') {
    const n = Math.max(1, Math.min(12, count));
    const items = [];
    // 分上下两排摆在果盘上，最多 6+6，清晰不重叠
    const bottomRow = Math.min(n, Math.ceil(n / 2));
    const topRow = n - bottomRow;
    const drawFruit = (cx, cy) => {
      if (fruitType === 'tomato') {
        return `<circle cx="${cx}" cy="${cy}" r="6.8" class="ex-fruit-fill"/>
                <path d="M ${cx - 3} ${cy - 6} L ${cx} ${cy - 9} L ${cx + 3} ${cy - 6}" fill="none" class="ex-ink-stroke-sm"/>`;
      }
      return `<circle cx="${cx}" cy="${cy}" r="6.5" class="ex-fruit-fill"/>
              <path d="M ${cx} ${cy - 6.5} Q ${cx + 3} ${cy - 10} ${cx + 5} ${cy - 7.5}" fill="none" class="ex-ink-stroke-sm"/>`;
    };
    const startB = 56 - ((bottomRow - 1) * 14.5) / 2;
    for (let i = 0; i < bottomRow; i++) {
      items.push(drawFruit(startB + i * 14.5, 34));
    }
    if (topRow > 0) {
      const startT = 56 - ((topRow - 1) * 14.5) / 2;
      for (let i = 0; i < topRow; i++) {
        items.push(drawFruit(startT + i * 14.5, 21));
      }
    }
    return `<svg class="ex-svg" viewBox="0 0 112 54" width="108" height="52" aria-hidden="true">
      <path d="M 10 38 Q 56 54 102 38 Z" class="ex-plate"/>
      ${items.join('')}
      <path d="M 10 38 Q 56 46 102 38" fill="none" class="ex-ink-stroke"/>
    </svg>`;
  }

  function renderAbacusSVG(num) {
    const tens = Math.floor(num / 10);
    const ones = num % 10;
    const drawBeads = (x, cnt) => {
      const arr = [];
      for (let i = 0; i < Math.min(9, cnt); i++) {
        const y = 38 - i * 4.0;
        arr.push(`<ellipse cx="${x}" cy="${y}" rx="6.5" ry="2.1" class="ex-bead"/>`);
      }
      return arr.join('');
    };
    return `<svg class="ex-svg" viewBox="0 0 100 56" width="96" height="54" aria-hidden="true">
      <line x1="30" y1="6" x2="30" y2="42" class="ex-ink-stroke"/>
      <line x1="70" y1="6" x2="70" y2="42" class="ex-ink-stroke"/>
      <rect x="8" y="42" width="84" height="12" rx="2" class="ex-abacus-base"/>
      ${drawBeads(30, tens)}
      ${drawBeads(70, ones)}
      <text x="30" y="51" class="ex-abacus-lbl">十位</text>
      <text x="70" y="51" class="ex-abacus-lbl">个位</text>
    </svg>`;
  }

  function renderSticksSVG(num) {
    const tens = Math.floor(num / 10);
    const ones = num % 10;
    const parts = [];
    let curX = 12;
    for (let t = 0; t < tens; t++) {
      // 一捆 10 根小棒
      for (let k = 0; k < 5; k++) {
        parts.push(`<rect x="${curX + k * 4}" y="8" width="2.8" height="38" rx="1" class="ex-stick"/>`);
      }
      parts.push(`<rect x="${curX - 2}" y="23" width="23" height="6" rx="2" class="ex-stick-band"/>`);
      curX += 29;
    }
    if (ones > 0) {
      curX += 4;
      for (let o = 0; o < ones; o++) {
        const gap = o >= 5 ? 4 : 0;
        parts.push(`<rect x="${curX + o * 5.2 + gap}" y="12" width="3" height="34" rx="1" class="ex-stick-single"/>`);
      }
    }
    return `<svg class="ex-svg" viewBox="0 0 116 54" width="112" height="52" aria-hidden="true">${parts.join('')}</svg>`;
  }

  function renderGroupedIconsSVG(num, iconType = 'star') {
    // 清晰分组（每行最多 10 个或 5+5 分组，绝不糊成一团）
    const topN = Math.min(10, num);
    const botN = Math.max(0, num - 10);
    const drawIcon = (cx, cy) => {
      if (iconType === 'pear') {
        return `<path d="M ${cx} ${cy - 5} C ${cx + 3} ${cy - 2}, ${cx + 5} ${cy + 1}, ${cx + 4} ${cy + 4} C ${cx + 3} ${cy + 6}, ${cx - 3} ${cy + 6}, ${cx - 4} ${cy + 4} C ${cx - 5} ${cy + 1}, ${cx - 3} ${cy - 2}, ${cx} ${cy - 5} Z" class="ex-fruit-fill"/>
                <line x1="${cx}" y1="${cy - 5}" x2="${cx + 1}" y2="${cy - 8}" class="ex-ink-stroke-sm"/>`;
      }
      if (iconType === 'cherry') {
        return `<circle cx="${cx}" cy="${cy + 1}" r="4.3" class="ex-dot-dark"/>
                <path d="M ${cx} ${cy - 3.3} Q ${cx + 2} ${cy - 7} ${cx + 4} ${cy - 6}" fill="none" class="ex-ink-stroke-sm"/>`;
      }
      // star
      return `<polygon points="${cx},${cy - 5.5} ${cx + 1.6},${cy - 1.8} ${cx + 5.6},${cy - 1.4} ${cx + 2.5},${cy + 1.2} ${cx + 3.4},${cy + 5.2} ${cx},${cy + 3.1} ${cx - 3.4},${cy + 5.2} ${cx - 2.5},${cy + 1.2} ${cx - 5.6},${cy - 1.4} ${cx - 1.6},${cy - 1.8}" class="ex-star-fill"/>`;
    };
    const els = [];
    const renderRow = (cnt, y) => {
      const cols = Math.min(cnt, 5);
      const hasSecondHalf = cnt > 5;
      const totalSpan = hasSecondHalf ? 98 : (cols - 1) * 14;
      const startX = hasSecondHalf ? 10 : 58 - totalSpan / 2;
      for (let i = 0; i < cnt; i++) {
        const extra = i >= 5 ? 6 : 0;
        const step = hasSecondHalf ? 10.2 : 14;
        els.push(drawIcon(startX + i * step + extra, y));
      }
    };
    if (botN === 0) {
      renderRow(topN, 28);
    } else {
      renderRow(topN, 17);
      renderRow(botN, 38);
    }
    return `<svg class="ex-svg" viewBox="0 0 116 54" width="112" height="52" aria-hidden="true">${els.join('')}</svg>`;
  }

  /* ==================== 5. 数轴 SVG（填空数轴 & 跳格数轴） ==================== */

  function renderFillNumberLineSVG(start, count, blankNums) {
    const blankSet = new Set(blankNums);
    const padX = 18;
    const step = 30;
    const totalW = padX * 2 + (count - 1) * step + 18;
    const lineY = 16;
    const parts = [
      `<line x1="${padX - 8}" y1="${lineY}" x2="${totalW - 8}" y2="${lineY}" class="ex-ink-stroke"/>`,
      `<path d="M ${totalW - 14} ${lineY - 4} L ${totalW - 6} ${lineY} L ${totalW - 14} ${lineY + 4}" fill="none" class="ex-ink-stroke"/>`,
    ];
    for (let i = 0; i < count; i++) {
      const val = start + i;
      const x = padX + i * step;
      parts.push(`<line x1="${x}" y1="${lineY - 4}" x2="${x}" y2="${lineY + 4}" class="ex-ink-stroke"/>`);
      if (blankSet.has(val)) {
        parts.push(`<rect x="${x - 10}" y="${lineY + 8}" width="20" height="20" rx="2" class="ex-nl-box"/>`);
      } else {
        parts.push(`<text x="${x}" y="${lineY + 23}" class="ex-nl-num">${val}</text>`);
      }
    }
    return `<svg class="ex-svg ex-nl-svg" viewBox="0 0 ${totalW} 44" width="${totalW}" height="44" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 数轴跳格图 SVG（学生版留出上方空间手画弧线；答案版自动画出弧线）
   */
  function renderJumpNumberLineSVG(start, count, jumpSpec = null) {
    const padX = 14;
    const step = 21;
    const totalW = padX * 2 + (count - 1) * step + 14;
    const lineY = 26;
    const parts = [
      `<line x1="${padX - 6}" y1="${lineY}" x2="${totalW - 6}" y2="${lineY}" class="ex-ink-stroke"/>`,
      `<path d="M ${totalW - 11} ${lineY - 3} L ${totalW - 5} ${lineY} L ${totalW - 11} ${lineY + 3}" fill="none" class="ex-ink-stroke"/>`,
    ];
    for (let i = 0; i < count; i++) {
      const val = start + i;
      const x = padX + i * step;
      parts.push(`<line x1="${x}" y1="${lineY - 3.5}" x2="${x}" y2="${lineY + 3.5}" class="ex-ink-stroke"/>`);
      parts.push(`<text x="${x}" y="${lineY + 16}" class="ex-nl-num-sm">${val}</text>`);
    }
    if (jumpSpec) {
      // 答案页绘制跳格弧线
      const { from, steps, dir } = jumpSpec;
      for (let k = 0; k < steps; k++) {
        const a = from + dir * k;
        const b = a + dir;
        const x1 = padX + (a - start) * step;
        const x2 = padX + (b - start) * step;
        const mx = (x1 + x2) / 2;
        parts.push(`<path d="M ${x1} ${lineY - 4} Q ${mx} ${lineY - 19} ${x2} ${lineY - 4}" fill="none" class="ex-jump-arc"/>`);
      }
      const endX = padX + (from + dir * steps - start) * step;
      parts.push(`<circle cx="${endX}" cy="${lineY}" r="3" class="ex-jump-dot"/>`);
    }
    return `<svg class="ex-svg ex-nl-jump-svg" viewBox="0 0 ${totalW} 46" width="${totalW}" height="46" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /* ==================== 6. 数字分合砖块塔 SVG（原卷 8(3)） ==================== */

  function renderNumberBricksSVG(bricks, showAnswers = false) {
    // bricks: [{ top, left, right, blank: 'none'|'top'|'left'|'right' }]
    const blockW = 54;
    const gap = 14;
    const totalW = bricks.length * blockW + (bricks.length - 1) * gap + 4;
    const parts = [];
    bricks.forEach((bk, idx) => {
      const x = 2 + idx * (blockW + gap);
      const tVal = bk.blank === 'top' && !showAnswers ? '' : String(bk.top);
      const lVal = bk.blank === 'left' && !showAnswers ? '' : String(bk.left);
      const rVal = bk.blank === 'right' && !showAnswers ? '' : String(bk.right);
      const tCls = bk.blank === 'top' && showAnswers ? 'ex-brick-ans' : 'ex-brick-txt';
      const lCls = bk.blank === 'left' && showAnswers ? 'ex-brick-ans' : 'ex-brick-txt';
      const rCls = bk.blank === 'right' && showAnswers ? 'ex-brick-ans' : 'ex-brick-txt';
      parts.push(`
        <rect x="${x + 12}" y="2" width="30" height="20" class="ex-brick-cell"/>
        <text x="${x + 27}" y="16.5" class="${tCls}">${tVal}</text>
        <rect x="${x}" y="22" width="27" height="20" class="ex-brick-cell"/>
        <text x="${x + 13.5}" y="36.5" class="${lCls}">${lVal}</text>
        <rect x="${x + 27}" y="22" width="27" height="20" class="ex-brick-cell"/>
        <text x="${x + 40.5}" y="36.5" class="${rCls}">${rVal}</text>
      `);
    });
    return `<svg class="ex-svg" viewBox="0 0 ${totalW} 45" width="${totalW}" height="45" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /* ==================== 7. 九宫格位置画图 SVG（原卷 Q14） ==================== */

  function renderGrid3x3SVG(placedMap = {}, size = 96) {
    // placedMap: { "r,c": "☆" | "△" | "○" | "□" | "◇" }
    const cell = 30;
    const pad = 3;
    const dim = cell * 3 + pad * 2;
    const parts = [
      `<rect x="${pad}" y="${pad}" width="${cell * 3}" height="${cell * 3}" class="ex-grid-outer"/>`,
      `<line x1="${pad + cell}" y1="${pad}" x2="${pad + cell}" y2="${pad + cell * 3}" class="ex-grid-line"/>`,
      `<line x1="${pad + cell * 2}" y1="${pad}" x2="${pad + cell * 2}" y2="${pad + cell * 3}" class="ex-grid-line"/>`,
      `<line x1="${pad}" y1="${pad + cell}" x2="${pad + cell * 3}" y2="${pad + cell}" class="ex-grid-line"/>`,
      `<line x1="${pad}" y1="${pad + cell * 2}" x2="${pad + cell * 3}" y2="${pad + cell * 2}" class="ex-grid-line"/>`,
    ];
    for (const [key, sym] of Object.entries(placedMap)) {
      const [r, c] = key.split(',').map(Number);
      const cx = pad + c * cell + cell / 2;
      const cy = pad + r * cell + cell / 2;
      parts.push(`<text x="${cx}" y="${cy + 6}" class="ex-grid-sym ${sym === '☆' ? 'is-anchor' : ''}">${sym}</text>`);
    }
    return `<svg class="ex-svg" viewBox="0 0 ${dim} ${dim}" width="${size}" height="${size}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /* ==================== 8. 点阵规律画一画 SVG（原卷 Q15） ==================== */

  function renderDotPatternSVG(patternType, showAnswer = false) {
    // 支持：'triangle' (1,3,6,10) | 'square' (1,4,9,16) | 'lshape' (1,3,5,7) | 'stairs2' (2,4,6,8)
    const drawDots = (coords, boxX, boxY, boxSize) => {
      if (!coords.length) return '';
      let maxC = 0, maxR = 0;
      for (const [c, r] of coords) {
        if (c > maxC) maxC = c;
        if (r > maxR) maxR = r;
      }
      const step = Math.min(11, (boxSize - 12) / Math.max(1, maxC, maxR));
      const spanW = maxC * step;
      const spanH = maxR * step;
      const ox = boxX + (boxSize - spanW) / 2;
      const oy = boxY + (boxSize - spanH) / 2;
      return coords
        .map(([c, r]) => `<circle cx="${(ox + c * step).toFixed(1)}" cy="${(oy + r * step).toFixed(1)}" r="3.1" class="ex-dot-dark"/>`)
        .join('');
    };

    const getCoords = (idx) => {
      const pts = [];
      if (patternType === 'triangle') {
        const rows = idx + 1;
        for (let r = 0; r < rows; r++) {
          const cols = r + 1;
          const offset = (rows - cols) * 0.5;
          for (let c = 0; c < cols; c++) pts.push([offset + c, r]);
        }
      } else if (patternType === 'square') {
        const n = idx + 1;
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) pts.push([c, r]);
      } else if (patternType === 'lshape') {
        // 1, 3, 5, 7 (L 形：底边 idx+1, 右/左边 idx+1)
        const n = idx + 1;
        for (let c = 0; c < n; c++) pts.push([c, n - 1]);
        for (let r = 0; r < n - 1; r++) pts.push([0, r]);
      } else {
        // stairs2: 2列 × (idx+1)行 -> 2, 4, 6, 8
        const rows = idx + 1;
        for (let r = 0; r < rows; r++) {
          pts.push([0, r]);
          pts.push([1, r]);
        }
      }
      return pts;
    };

    const counts = [0, 1, 2, 3].map((i) => getCoords(i).length);
    const boxSize = 52;
    const gap = 22;
    const totalW = 4 * boxSize + 3 * gap + 12;
    const parts = [];
    for (let i = 0; i < 4; i++) {
      const bx = 6 + i * (boxSize + gap);
      const isLast = i === 3;
      if (isLast) {
        parts.push(`<rect x="${bx}" y="4" width="${boxSize}" height="${boxSize}" rx="3" class="ex-draw-box"/>`);
        if (showAnswer) {
          parts.push(drawDots(getCoords(i), bx, 4, boxSize));
        }
      } else {
        parts.push(drawDots(getCoords(i), bx, 4, boxSize));
      }
      const numLabel = isLast && !showAnswer ? '（　　）' : `（ ${counts[i]} ）`;
      parts.push(`<text x="${bx + boxSize / 2}" y="72" class="ex-pat-lbl">${numLabel}</text>`);
    }
    return `<svg class="ex-svg" viewBox="0 0 ${totalW} 78" width="${totalW}" height="78" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /* ==================== 9. 看图列式 SVG（连加 / 连减 / 一图三式 / 大括号） ==================== */

  function drawSmallPict(type, cx, cy) {
    if (type === 'star') {
      return `<polygon points="${cx},${cy - 6} ${cx + 1.8},${cy - 2} ${cx + 6.2},${cy - 1.5} ${cx + 2.8},${cy + 1.4} ${cx + 3.8},${cy + 5.8} ${cx},${cy + 3.5} ${cx - 3.8},${cy + 5.8} ${cx - 2.8},${cy + 1.4} ${cx - 6.2},${cy - 1.5} ${cx - 1.8},${cy - 2}" class="ex-star-fill"/>`;
    }
    if (type === 'balloon') {
      return `<ellipse cx="${cx}" cy="${cy - 1}" rx="4.9" ry="5.8" class="ex-balloon-fill"/>
              <path d="M ${cx} ${cy + 4.8} Q ${cx - 1.8} ${cy + 7.4} ${cx + 0.8} ${cy + 9.2}" fill="none" class="ex-ink-stroke-sm"/>`;
    }
    if (type === 'flower') {
      return `<circle cx="${cx}" cy="${cy - 4}" r="2.6" class="ex-petal"/>
              <circle cx="${cx + 4}" cy="${cy}" r="2.6" class="ex-petal"/>
              <circle cx="${cx}" cy="${cy + 4}" r="2.6" class="ex-petal"/>
              <circle cx="${cx - 4}" cy="${cy}" r="2.6" class="ex-petal"/>
              <circle cx="${cx}" cy="${cy}" r="2.5" class="ex-fruit-fill"/>`;
    }
    if (type === 'apple') {
      return `<circle cx="${cx}" cy="${cy + 1}" r="5.5" class="ex-fruit-fill"/>
              <path d="M ${cx} ${cy - 4.5} Q ${cx + 2.5} ${cy - 7.5} ${cx + 4} ${cy - 5.5}" fill="none" class="ex-ink-stroke-sm"/>`;
    }
    // flag
    return `<line x1="${cx - 4}" y1="${cy - 6}" x2="${cx - 4}" y2="${cy + 7}" class="ex-ink-stroke-sm"/>
            <polygon points="${cx - 4},${cy - 6} ${cx + 6},${cy - 2.5} ${cx - 4},${cy + 1}" class="ex-star-fill"/>`;
  }

  /**
   * 渲染多群图标（用于连加看图列式、一图三式）
   * @param {number[]} groups e.g. [4, 3, 2] or [2, 8]
   * @param {string} pictType
   */
  function renderGroupPictSVG(groups, pictType = 'star') {
    const cellW = 16;
    const cellH = 18;
    const groupGap = 16;
    let curX = 10;
    const parts = [];
    let maxRows = 1;

    groups.forEach((cnt, gi) => {
      const cols = cnt <= 3 ? cnt : Math.ceil(cnt / 2);
      const rows = cnt <= 3 ? 1 : 2;
      if (rows > maxRows) maxRows = rows;
      for (let i = 0; i < cnt; i++) {
        const r = Math.floor(i / cols);
        const c = i % cols;
        const cx = curX + c * cellW + 6;
        const cy = (rows === 1 ? 24 : 15 + r * cellH);
        parts.push(drawSmallPict(pictType, cx, cy));
      }
      curX += cols * cellW + (gi < groups.length - 1 ? groupGap : 6);
    });
    const w = Math.max(110, curX + 4);
    const h = maxRows === 1 ? 42 : 48;
    return `<svg class="ex-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 连减看图列式 SVG（总数 total，划掉 cut1 个，虚线框划走 cut2 个）
   */
  function renderChainSubPictSVG(total, cut1, cut2, pictType = 'balloon') {
    const cols = Math.ceil(total / 2);
    const cellW = 18;
    const cellH = 22;
    const parts = [];
    const remain = total - cut1 - cut2;

    for (let i = 0; i < total; i++) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const cx = 14 + c * cellW;
      const cy = 14 + r * cellH;
      parts.push(drawSmallPict(pictType, cx, cy));
      // 从后往前划掉 cut1（单斜线），再往前虚线框出 cut2（双斜线/圈出）
      if (i >= remain + cut2) {
        parts.push(`<line x1="${cx - 7}" y1="${cy + 7}" x2="${cx + 7}" y2="${cy - 7}" class="ex-slash"/>`);
      } else if (i >= remain) {
        parts.push(`<rect x="${cx - 7.5}" y="${cy - 8}" width="15" height="17" rx="3" class="ex-dash-cut"/>`);
        parts.push(`<line x1="${cx - 6}" y1="${cy - 6}" x2="${cx + 6}" y2="${cy + 6}" class="ex-slash-dash"/>`);
      }
    }
    const w = cols * cellW + 16;
    const h = 50;
    return `<svg class="ex-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 大括号“？”看图列式 SVG（一年级高频核心题型：求部分或求总数）
   * @param {{ mode: 'find-part'|'find-total', left: number, right: number, total: number, unit: string, pictType: string }} spec
   */
  function renderBracePictSVG(spec) {
    const { mode, left, right, total, unit, pictType = 'apple' } = spec;
    const parts = [];
    let leftRightEdge = 56;
    // 左侧：如果求部分，画一个带 "?" 的礼品盒/篮子；如果求总数，画 left 个图标
    if (mode === 'find-part') {
      parts.push(`
        <rect x="10" y="10" width="46" height="30" rx="5" class="ex-mystery-box"/>
        <text x="33" y="30" class="ex-svg-qmark">? ${unit}</text>
      `);
      leftRightEdge = 56;
    } else {
      const cols = Math.ceil(left / 2);
      for (let i = 0; i < left; i++) {
        const cx = 14 + (i % cols) * 14;
        const cy = 16 + Math.floor(i / cols) * 15;
        parts.push(drawSmallPict(pictType, cx, cy));
      }
      leftRightEdge = 14 + Math.max(0, cols - 1) * 14 + 8;
    }

    // 右侧：画 right 个图标（与左侧保持清晰 24px 间隔，避免左右粘连）
    const rStartX = leftRightEdge + 24;
    const rCols = Math.ceil(right / 2);
    for (let i = 0; i < right; i++) {
      const cx = rStartX + (i % rCols) * 14;
      const cy = 16 + Math.floor(i / rCols) * 15;
      parts.push(drawSmallPict(pictType, cx, cy));
    }

    const totalW = Math.max(140, rStartX + Math.max(0, rCols - 1) * 14 + 16);
    const midX = totalW / 2;
    // 底部大括号
    parts.push(`<path d="M 10 42 Q 10 48 20 48 H ${midX - 6} Q ${midX} 48 ${midX} 53 Q ${midX} 48 ${midX + 6} 48 H ${totalW - 18} Q ${totalW - 8} 48 ${totalW - 8} 42" fill="none" class="ex-ink-stroke"/>`);
    const bottomTxt = mode === 'find-part' ? `${total} ${unit}` : `? ${unit}`;
    parts.push(`<text x="${midX}" y="65" class="ex-brace-lbl">${bottomTxt}</text>`);

    return `<svg class="ex-svg" viewBox="0 0 ${totalW} 69" width="${totalW}" height="65" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 补画图形凑数 SVG（原卷 Q13(1)(2)）
   */
  function renderDrawMoreSVG(shape, count) {
    const step = 13;
    const shapes = [];
    for (let i = 0; i < count; i++) {
      const cx = 8 + i * step;
      if (shape === 'circle') {
        shapes.push(`<circle cx="${cx}" cy="11" r="4.6" class="ex-flat-shape"/>`);
      } else if (shape === 'square') {
        shapes.push(`<rect x="${cx - 4.4}" y="6.6" width="8.8" height="8.8" class="ex-flat-shape"/>`);
      } else {
        shapes.push(`<polygon points="${cx},6 ${cx + 4.8},15.5 ${cx - 4.8},15.5" class="ex-flat-shape"/>`);
      }
    }
    const lineStart = 8 + count * step + 4;
    const lineEnd = Math.max(lineStart + 66, 178);
    return `<svg class="ex-svg" viewBox="0 0 ${lineEnd + 6} 22" width="${lineEnd + 6}" height="22" aria-hidden="true">
      ${shapes.join('')}
      <line x1="${lineStart}" y1="16.5" x2="${lineEnd}" y2="16.5" class="ex-ink-stroke"/>
    </svg>`;
  }

  /* ==================== 10. 一年级上册扩展图示：认识钟表 / 天平轻重 / 比多少 / 平面拼图 ==================== */

  /**
   * 渲染教学钟表 SVG（支持整时、半时、快几时、几时刚过 + 教学指针高亮提示）
   * @param {number} hour   1~12
   * @param {number} minute 0 | 30 | 55 | 5 等
   * @param {{ size?: number, highlightGuide?: boolean }} opts
   */
  function renderClockSVG(hour, minute = 0, opts = {}) {
    const size = Number(opts.size) || 74;
    const guide = Boolean(opts.highlightGuide);
    const cx = 50;
    const cy = 50;
    const r = 42;

    const ticks = [];
    for (let i = 1; i <= 12; i++) {
      const ang = ((i * 30 - 90) * Math.PI) / 180;
      const x1 = cx + Math.cos(ang) * (r - 4.5);
      const y1 = cy + Math.sin(ang) * (r - 4.5);
      const x2 = cx + Math.cos(ang) * r;
      const y2 = cy + Math.sin(ang) * r;
      const nx = cx + Math.cos(ang) * (r - 12);
      const ny = cy + Math.sin(ang) * (r - 12) + 3.8;
      ticks.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" class="${i % 3 === 0 ? 'ex-clock-tick-major' : 'ex-clock-tick'}"/>`);
      ticks.push(`<text x="${nx.toFixed(1)}" y="${ny.toFixed(1)}" class="ex-clock-num">${i}</text>`);
    }

    const h12 = ((hour % 12) + 12) % 12;
    const minAng = ((minute * 6 - 90) * Math.PI) / 180;
    const hourAng = (((h12 + minute / 60) * 30 - 90) * Math.PI) / 180;
    const hx = cx + Math.cos(hourAng) * 19;
    const hy = cy + Math.sin(hourAng) * 19;
    const mx = cx + Math.cos(minAng) * 26.5;
    const my = cy + Math.sin(minAng) * 26.5;

    const guideLayer = guide
      ? `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(hourAng) * 35).toFixed(1)}" y2="${(cy + Math.sin(hourAng) * 35).toFixed(1)}" class="ex-clock-guide-h"/>
         <line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(minAng) * 39).toFixed(1)}" y2="${(cy + Math.sin(minAng) * 39).toFixed(1)}" class="ex-clock-guide-m"/>`
      : '';

    return `<svg class="ex-svg ex-clock-svg" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">
      <circle cx="${cx}" cy="${cy}" r="${r + 3}" class="ex-clock-rim"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" class="ex-clock-face"/>
      ${ticks.join('')}
      ${guideLayer}
      <line x1="${cx}" y1="${cy}" x2="${mx.toFixed(1)}" y2="${my.toFixed(1)}" class="ex-clock-min"/>
      <line x1="${cx}" y1="${cy}" x2="${hx.toFixed(1)}" y2="${hy.toFixed(1)}" class="ex-clock-hour"/>
      <circle cx="${cx}" cy="${cy}" r="3.4" class="ex-clock-center"/>
    </svg>`;
  }

  /**
   * 渲染简易跷跷板/天平轻重对比 SVG（支持单台或两台联比）
   * @param {{ leftLabel: string, rightLabel: string, tilt: 'left'|'right'|'equal', leftCount?: number, rightCount?: number, width?: number }} spec
   */
  function renderScaleBalanceSVG(spec) {
    const { leftLabel, rightLabel, tilt = 'left', leftCount = 1, rightCount = 1, width = 148 } = spec;
    const angle = tilt === 'left' ? -11 : (tilt === 'right' ? 11 : 0);
    const dyL = tilt === 'left' ? 9.5 : (tilt === 'right' ? -9.5 : 0);
    const dyR = -dyL;
    const lTxt = leftCount > 1 ? `${leftLabel}×${leftCount}` : leftLabel;
    const rTxt = rightCount > 1 ? `${rightLabel}×${rightCount}` : rightLabel;

    return `<svg class="ex-svg ex-scale-svg" viewBox="0 0 160 66" width="${width}" height="${Math.round(width * 66 / 160)}" aria-hidden="true">
      <polygon points="80,36 68,60 92,60" class="ex-scale-base"/>
      <g transform="rotate(${angle} 80 36)">
        <line x1="24" y1="36" x2="136" y2="36" class="ex-scale-beam"/>
      </g>
      <circle cx="80" cy="36" r="3.2" class="ex-ink-fill"/>
      <rect x="8" y="${12 + dyL}" width="44" height="20" rx="6" class="ex-scale-pan"/>
      <text x="30" y="${26 + dyL}" class="ex-scale-lbl">${lTxt}</text>
      <rect x="108" y="${12 + dyR}" width="44" height="20" rx="6" class="ex-scale-pan"/>
      <text x="130" y="${26 + dyR}" class="ex-scale-lbl">${rTxt}</text>
    </svg>`;
  }

  /**
   * 渲染「比多少（一一对应）」图示 SVG
   * @param {{ topCount: number, botCount: number, topIcon?: string, botIcon?: string, topName?: string, botName?: string, showMatchLines?: boolean }} spec
   */
  function renderCompareRowsSVG(spec) {
    const {
      topCount,
      botCount,
      topIcon = 'star',
      botIcon = 'apple',
      topName = '',
      botName = '',
      showMatchLines = false,
    } = spec;
    const maxN = Math.max(topCount, botCount);
    const leftPad = (topName || botName) ? 44 : 14;
    const step = 19;
    const totalW = leftPad + maxN * step + 14;
    const parts = [];

    if (topName) parts.push(`<text x="6" y="20" class="ex-cmp-row-lbl">${topName}</text>`);
    if (botName) parts.push(`<text x="6" y="47" class="ex-cmp-row-lbl">${botName}</text>`);

    const minN = Math.min(topCount, botCount);
    if (showMatchLines) {
      for (let i = 0; i < minN; i++) {
        const cx = leftPad + i * step + 6;
        parts.push(`<line x1="${cx}" y1="22" x2="${cx}" y2="36" class="ex-match-line"/>`);
      }
      if (maxN > minN) {
        const bx = leftPad + minN * step - 4;
        const bw = (maxN - minN) * step + 4;
        const by = topCount > botCount ? 5 : 32;
        parts.push(`<rect x="${bx}" y="${by}" width="${bw}" height="22" rx="5" class="ex-extra-box"/>`);
      }
    }

    for (let i = 0; i < topCount; i++) {
      parts.push(drawSmallPict(topIcon, leftPad + i * step + 6, 16));
    }
    for (let i = 0; i < botCount; i++) {
      parts.push(drawSmallPict(botIcon, leftPad + i * step + 6, 43));
    }

    return `<svg class="ex-svg" viewBox="0 0 ${totalW} 60" width="${totalW}" height="60" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 渲染「数平面图形」组合趣味图 SVG（小房子 / 小火箭 / 小汽车）
   * 返回 { svg, counts: { circle, square, rect, triangle } }
   */
  function renderCompositeFlatSVG(theme = 'house', size = 128) {
    if (theme === 'rocket') {
      // 三角形: 3 (顶部1+左翼1+右翼1), 长方形: 1 (机身), 圆形: 2 (舷窗2), 正方形: 1 (底座)
      const svg = `<svg class="ex-svg" viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true">
        <polygon points="60,8 40,36 80,36" class="ex-comp-tri"/>
        <rect x="40" y="36" width="40" height="50" class="ex-comp-rect"/>
        <circle cx="60" cy="51" r="8" class="ex-comp-cir"/>
        <circle cx="60" cy="71" r="8" class="ex-comp-cir"/>
        <polygon points="40,62 20,86 40,86" class="ex-comp-tri"/>
        <polygon points="80,62 100,86 80,86" class="ex-comp-tri"/>
        <rect x="48" y="86" width="24" height="24" class="ex-comp-sq"/>
      </svg>`;
      return { svg, name: '小火箭', counts: { triangle: 3, rect: 1, circle: 2, square: 1 } };
    }
    if (theme === 'train') {
      // 长方形: 2 (车身+烟囱), 正方形: 1 (车头), 三角形: 1 (前挡), 圆形: 3 (3个轮子)
      const svg = `<svg class="ex-svg" viewBox="0 0 150 96" width="${Math.round(size * 1.25)}" height="${Math.round(size * 0.8)}" aria-hidden="true">
        <rect x="26" y="16" width="14" height="22" class="ex-comp-rect"/>
        <rect x="18" y="38" width="66" height="30" class="ex-comp-rect"/>
        <rect x="84" y="28" width="40" height="40" class="ex-comp-sq"/>
        <polygon points="18,68 4,68 18,52" class="ex-comp-tri"/>
        <circle cx="34" cy="78" r="10" class="ex-comp-cir"/>
        <circle cx="66" cy="78" r="10" class="ex-comp-cir"/>
        <circle cx="104" cy="78" r="10" class="ex-comp-cir"/>
      </svg>`;
      return { svg, name: '小火车', counts: { triangle: 1, rect: 2, circle: 3, square: 1 } };
    }
    // house: 三角形 2 (屋顶+松树顶), 正方形 2 (墙体+窗), 长方形 2 (门+树干), 圆形 1 (太阳)
    const svg = `<svg class="ex-svg" viewBox="0 0 150 112" width="${Math.round(size * 1.25)}" height="${Math.round(size * 0.92)}" aria-hidden="true">
      <circle cx="126" cy="24" r="12" class="ex-comp-cir"/>
      <polygon points="56,14 14,50 98,50" class="ex-comp-tri"/>
      <rect x="26" y="50" width="60" height="52" class="ex-comp-sq"/>
      <rect x="34" y="60" width="16" height="16" class="ex-comp-sq"/>
      <rect x="58" y="66" width="18" height="36" class="ex-comp-rect"/>
      <polygon points="122,46 104,78 140,78" class="ex-comp-tri"/>
      <rect x="116" y="78" width="12" height="24" class="ex-comp-rect"/>
    </svg>`;
    return { svg, name: '小房子', counts: { triangle: 2, rect: 2, circle: 1, square: 2 } };
  }

  /* ==================== 11. 互动动画图解 SVG（专为 6~7 岁孩子“点解答秒懂”设计） ==================== */

  /**
   * 3D 积木「分层拆解 / 透视隐藏方块」互动 SVG！
   * 当孩子点“分层拆开看”时，上层方块整体向上浮起变半透明，底层被压住的隐藏方块立刻亮红闪出！
   */
  function renderCubePileInteractiveSVG(voxels, unit = 18, options = {}) {
    const { explode = false, showLayerCount = false } = options;
    const dx = unit * 0.92;
    const dy = unit * 0.48;
    const dz = unit * 0.98;
    const explodeGap = explode ? unit * 1.45 : 0;

    // 自动检测哪些底层方块被上方或前方遮挡（属于“容易漏数的隐藏方块”）
    const keySet = new Set(voxels.map((v) => v.join(',')));
    const isHiddenSupport = ([x, y, z]) => {
      const hasAbove = keySet.has(`${x},${y},${z + 1}`);
      const hasFrontR = keySet.has(`${x + 1},${y},${z}`);
      const hasFrontL = keySet.has(`${x},${y + 1},${z}`);
      return hasAbove && (hasFrontR || hasFrontL);
    };

    const sorted = [...voxels].sort((a, b) => {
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
    const cubePolys = sorted.map((v) => {
      const [x, y, z] = v;
      const c = proj(x, y, z);
      const top = [
        [c.px, c.py - dy],
        [c.px + dx, c.py],
        [c.px, c.py + dy],
        [c.px - dx, c.py],
      ];
      const left = [
        [c.px - dx, c.py],
        [c.px, c.py + dy],
        [c.px, c.py + dy + dz],
        [c.px - dx, c.py + dz],
      ];
      const right = [
        [c.px, c.py + dy],
        [c.px + dx, c.py],
        [c.px + dx, c.py + dz],
        [c.px, c.py + dy + dz],
      ];
      for (const pts of [top, left, right]) {
        for (const [px, py] of pts) {
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
      }
      return {
        z,
        hidden: isHiddenSupport(v),
        center: c,
        top,
        left,
        right,
      };
    });

    const pad = 10;
    const extraRight = showLayerCount ? 78 : 0;
    const w = Math.ceil(maxX - minX + pad * 2 + extraRight);
    const h = Math.ceil(maxY - minY + pad * 2);
    const ox = -minX + pad;
    const oy = -minY + pad;
    const fmt = (pts) => pts.map(([px, py]) => `${(px + ox).toFixed(1)},${(py + oy).toFixed(1)}`).join(' ');

    const body = cubePolys
      .map((cp) => {
        const isUpperGhost = explode && cp.z > 0;
        const isHighlightHidden = explode && cp.hidden;
        const clsTop = isHighlightHidden ? 'ex-3d-hidden-top' : (isUpperGhost ? 'ex-3d-ghost-top' : 'ex-3d-top');
        const clsLeft = isHighlightHidden ? 'ex-3d-hidden-left' : (isUpperGhost ? 'ex-3d-ghost-left' : 'ex-3d-left');
        const clsRight = isHighlightHidden ? 'ex-3d-hidden-right' : (isUpperGhost ? 'ex-3d-ghost-right' : 'ex-3d-right');
        const badge = isHighlightHidden
          ? `<text x="${(cp.center.px + ox).toFixed(1)}" y="${(cp.center.py + oy + 3).toFixed(1)}" class="ex-hidden-tag">藏!</text>`
          : '';
        return `<g class="ex-cube-unit ${isUpperGhost ? 'is-ghost' : ''}">
          <polygon points="${fmt(cp.top)}" class="${clsTop}"/>
          <polygon points="${fmt(cp.left)}" class="${clsLeft}"/>
          <polygon points="${fmt(cp.right)}" class="${clsRight}"/>
          ${badge}
        </g>`;
      })
      .join('');

    let layerLabels = '';
    if (showLayerCount) {
      const countsByZ = {};
      const avgYByZ = {};
      for (const cp of cubePolys) {
        countsByZ[cp.z] = (countsByZ[cp.z] || 0) + 1;
        avgYByZ[cp.z] = (avgYByZ[cp.z] || 0) + cp.center.py + oy + dz * 0.4;
      }
      const labelX = Math.ceil(maxX - minX + pad * 2) + 4;
      layerLabels = Object.keys(countsByZ)
        .map(Number)
        .sort((a, b) => b - a)
        .map((z) => {
          const cnt = countsByZ[z];
          const yPos = avgYByZ[z] / cnt;
          const name = z === 0 ? '底层' : `第${z + 1}层`;
          return `<text x="${labelX}" y="${yPos.toFixed(1)}" class="ex-layer-lbl">${name}: ${cnt}块</text>`;
        })
        .join('');
    }

    return `<svg class="ex-svg ex-cube-interactive" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${body}${layerLabels}</svg>`;
  }

  /**
   * 排队问题 / 看书页数「画小人图解法」SVG（让一年级孩子一眼看懂为什么 +1 或 -1！）
   * @param {{ mode: 'front-back'|'overlap'|'between', a: number, b: number, kidName?: string }} spec
   */
  function renderQueueVisualSVG(spec) {
    const { mode, a, b, kidName = '乐乐' } = spec;
    const parts = [];
    const r = 7;
    const step = 19;
    let totalDots = 0;

    if (mode === 'front-back') {
      // 前面 a 人 + 自己(★) + 后面 b 人
      totalDots = a + 1 + b;
      const w = Math.max(220, totalDots * step + 26);
      for (let i = 0; i < totalDots; i++) {
        const cx = 18 + i * step;
        if (i === a) {
          parts.push(`<circle cx="${cx}" cy="24" r="9" class="ex-qdot-star"/>`);
          parts.push(`<text x="${cx}" y="28" class="ex-qdot-star-txt">★</text>`);
          parts.push(`<text x="${cx}" y="48" class="ex-qdot-lbl is-me">${kidName}(+1)</text>`);
        } else {
          parts.push(`<circle cx="${cx}" cy="24" r="${r}" class="${i < a ? 'ex-qdot-a' : 'ex-qdot-b'}"/>`);
        }
      }
      const xAEnd = 18 + (a - 1) * step;
      const xBStart = 18 + (a + 1) * step;
      const xBEnd = 18 + (totalDots - 1) * step;
      parts.push(`<text x="${(18 + xAEnd) / 2}" y="11" class="ex-qdot-lbl">前面 ${a} 人</text>`);
      parts.push(`<text x="${(xBStart + xBEnd) / 2}" y="11" class="ex-qdot-lbl">后面 ${b} 人</text>`);
      return `<svg class="ex-svg" viewBox="0 0 ${w} 56" width="${w}" height="56" aria-hidden="true">${parts.join('')}</svg>`;
    }

    if (mode === 'overlap') {
      // 从前数第 a，从后数第 b，共 a+b-1 人，位置 a-1 重叠
      totalDots = a + b - 1;
      const w = Math.max(220, totalDots * step + 26);
      const starIdx = a - 1;
      for (let i = 0; i < totalDots; i++) {
        const cx = 18 + i * step;
        if (i === starIdx) {
          parts.push(`<circle cx="${cx}" cy="26" r="9.5" class="ex-qdot-star"/>`);
          parts.push(`<text x="${cx}" y="30" class="ex-qdot-star-txt">★</text>`);
        } else {
          parts.push(`<circle cx="${cx}" cy="26" r="${r}" class="${i < starIdx ? 'ex-qdot-a' : 'ex-qdot-b'}"/>`);
        }
      }
      const starX = 18 + starIdx * step;
      const endX = 18 + (totalDots - 1) * step;
      parts.push(`<path d="M 12 13 H ${starX + 6}" class="ex-q-brace-a"/>`);
      parts.push(`<text x="${(12 + starX) / 2}" y="10" class="ex-qdot-lbl">前数第${a}</text>`);
      parts.push(`<path d="M ${starX - 6} 41 H ${endX + 6}" class="ex-q-brace-b"/>`);
      parts.push(`<text x="${(starX + endX) / 2}" y="53" class="ex-qdot-lbl">后数第${b}（★数了2次，要−1）</text>`);
      return `<svg class="ex-svg" viewBox="0 0 ${w} 58" width="${w}" height="58" aria-hidden="true">${parts.join('')}</svg>`;
    }

    // between: 第 a 到第 b 之间有几人 (b - a - 1)
    const span = b - a + 1;
    const w = Math.max(210, span * 26 + 24);
    for (let i = 0; i < span; i++) {
      const val = a + i;
      const cx = 20 + i * 26;
      const isEnd = i === 0 || i === span - 1;
      parts.push(`<circle cx="${cx}" cy="24" r="${isEnd ? 9 : 7.5}" class="${isEnd ? 'ex-qdot-end' : 'ex-qdot-mid'}"/>`);
      parts.push(`<text x="${cx}" y="27.5" class="ex-qdot-num">${val}</text>`);
    }
    parts.push(`<text x="${w / 2}" y="48" class="ex-qdot-lbl">不算第${a}和第${b}，中间有 ${b - a - 1} 个</text>`);
    return `<svg class="ex-svg" viewBox="0 0 ${w} 54" width="${w}" height="54" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 同样多反推「等长饼干条对比图」SVG（吃得越少，剩得越长！）
   * @param {{ items: Array<{ name: string, used: number, isRemainMode?: boolean }> }} spec
   */
  function renderEqualBarCoachingSVG(spec) {
    const { items = [], isRemainMode = false } = spec;
    const maxBar = 140;
    const maxVal = Math.max(10, ...items.map((x) => x.used + 2));
    const rows = items.map((it, idx) => {
      const y = 8 + idx * 24;
      const usedW = Math.round((it.used / maxVal) * maxBar);
      const remW = maxBar - usedW;
      const leftLabel = isRemainMode ? `剩${it.used}` : `吃${it.used}`;
      const rightLabel = isRemainMode ? '吃掉的' : '剩下的';
      return `
        <text x="6" y="${y + 13}" class="ex-bar-name">${it.name}</text>
        <rect x="44" y="${y}" width="${usedW}" height="17" rx="3" class="${isRemainMode ? 'ex-bar-rem' : 'ex-bar-used'}"/>
        <text x="${44 + usedW / 2}" y="${y + 12}" class="ex-bar-txt">${leftLabel}</text>
        <rect x="${44 + usedW}" y="${y}" width="${remW}" height="17" rx="3" class="${isRemainMode ? 'ex-bar-used' : 'ex-bar-rem'}"/>
        <text x="${44 + usedW + remW / 2}" y="${y + 12}" class="ex-bar-txt">${remW > 36 ? rightLabel : ''}</text>
      `;
    });
    const h = 12 + items.length * 24;
    return `<svg class="ex-svg" viewBox="0 0 198 ${h}" width="220" height="${Math.round(h * 1.1)}" aria-hidden="true">${rows.join('')}</svg>`;
  }

  /* ==================== P0 新增母题通用 SVG 组件 ==================== */

  /**
   * 绘制统一风格几何符号（用于图形代换、定量天平、符号位值）
   * @param {'circle'|'square'|'tri'|'star'|'diamond'} sym
   */
  function drawSymGlyph(sym, cx, cy, r = 8.5) {
    if (sym === 'circle') {
      return `<circle cx="${cx}" cy="${cy}" r="${r}" class="ex-sym ex-sym--circle"/>`;
    }
    if (sym === 'square') {
      const d = r * 1.72;
      return `<rect x="${(cx - d / 2).toFixed(1)}" y="${(cy - d / 2).toFixed(1)}" width="${d.toFixed(1)}" height="${d.toFixed(1)}" rx="2.4" class="ex-sym ex-sym--square"/>`;
    }
    if (sym === 'tri') {
      const pts = `${cx},${(cy - r * 1.08).toFixed(1)} ${(cx - r * 1.08).toFixed(1)},${(cy + r * 0.88).toFixed(1)} ${(cx + r * 1.08).toFixed(1)},${(cy + r * 0.88).toFixed(1)}`;
      return `<polygon points="${pts}" class="ex-sym ex-sym--tri"/>`;
    }
    if (sym === 'diamond') {
      const pts = `${cx},${(cy - r * 1.1).toFixed(1)} ${(cx + r * 1.02).toFixed(1)},${cy} ${cx},${(cy + r * 1.1).toFixed(1)} ${(cx - r * 1.02).toFixed(1)},${cy}`;
      return `<polygon points="${pts}" class="ex-sym ex-sym--diamond"/>`;
    }
    // star
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r * 1.12 : r * 0.48;
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push(`${(cx + Math.cos(ang) * rad).toFixed(1)},${(cy + Math.sin(ang) * rad).toFixed(1)}`);
    }
    return `<polygon points="${pts.join(' ')}" class="ex-sym ex-sym--star"/>`;
  }

  /**
   * 渲染「图形代换算式卡片」SVG
   * @param {{ rows: Array<Array<{type:'sym'|'text', val:string}>>, askSym?: string, width?: number, compact?: boolean }} spec
   */
  function renderSymbolEqSVG(spec) {
    const { rows = [], askSym = '', width = 260, compact = false } = spec;
    const rowH = compact ? 26 : 32;
    const padY = 10;
    const totalRows = rows.length + (askSym ? 1 : 0);
    const vbW = 240;
    const vbH = padY * 2 + totalRows * rowH + (askSym ? 4 : 0);
    const parts = [];

    rows.forEach((tokens, rIdx) => {
      const cy = padY + rIdx * rowH + rowH / 2;
      const step = tokens.length > 5 ? 25 : 30;
      const rowW = (tokens.length - 1) * step;
      const startX = (vbW - rowW) / 2;
      parts.push(`<rect x="10" y="${(cy - rowH / 2 + 2).toFixed(1)}" width="${vbW - 20}" height="${rowH - 4}" rx="7" class="ex-symeq-rowbg"/>`);
      tokens.forEach((tk, idx) => {
        const cx = startX + idx * step;
        if (tk.type === 'sym') {
          parts.push(drawSymGlyph(tk.val, cx, cy, compact ? 7.4 : 8.6));
        } else {
          parts.push(`<text x="${cx}" y="${(cy + 5.2).toFixed(1)}" class="ex-symeq-txt">${tk.val}</text>`);
        }
      });
    });

    if (askSym) {
      const cy = padY + rows.length * rowH + rowH / 2 + 2;
      parts.push(`<rect x="46" y="${(cy - rowH / 2 + 2).toFixed(1)}" width="${vbW - 92}" height="${rowH - 4}" rx="8" class="ex-symeq-askbg"/>`);
      parts.push(drawSymGlyph(askSym, 92, cy, compact ? 7.6 : 8.8));
      parts.push(`<text x="120" y="${(cy + 5.2).toFixed(1)}" class="ex-symeq-txt">=</text>`);
      parts.push(`<text x="148" y="${(cy + 5.5).toFixed(1)}" class="ex-symeq-q">?</text>`);
    }

    const h = Math.round((width * vbH) / vbW);
    return `<svg class="ex-svg ex-symeq-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 渲染「定量等量代换天平组」SVG（2~3 台平衡天平，托盘内直接画几何图形）
   * @param {{ scales: Array<{ left: string[], right: string[], askRightSym?: string }>, width?: number }} spec
   */
  function renderQuantScaleSVG(spec) {
    const { scales = [], width = 320 } = spec;
    const count = Math.max(1, scales.length);
    const cellW = 128;
    const gap = 8;
    const vbW = count * cellW + (count - 1) * gap;
    const vbH = 74;
    const parts = [];

    const drawPanItems = (syms, cx, panY) => {
      const n = syms.length;
      const r = n >= 4 ? 5.2 : 6.4;
      const step = n >= 4 ? 11.4 : 14;
      const startX = cx - ((n - 1) * step) / 2;
      return syms.map((s, i) => drawSymGlyph(s, startX + i * step, panY - r - 2.2, r)).join('');
    };

    scales.forEach((sc, idx) => {
      const ox = idx * (cellW + gap);
      const midX = ox + cellW / 2;
      const isAsk = Boolean(sc.askRightSym);
      parts.push(`<rect x="${ox + 1}" y="2" width="${cellW - 2}" height="${vbH - 4}" rx="8" class="${isAsk ? 'ex-qscale-card ex-qscale-card--ask' : 'ex-qscale-card'}"/>`);
      // 底座与支柱
      parts.push(`<polygon points="${midX},42 ${midX - 11},66 ${midX + 11},66" class="ex-scale-base"/>`);
      // 水平衡梁
      parts.push(`<line x1="${ox + 18}" y1="42" x2="${ox + cellW - 18}" y2="42" class="ex-scale-beam"/>`);
      parts.push(`<circle cx="${midX}" cy="42" r="2.8" class="ex-ink-fill"/>`);
      // 左托盘
      const lx = ox + 30;
      const rx = ox + cellW - 30;
      parts.push(`<line x1="${lx}" y1="42" x2="${lx}" y2="35" class="ex-ink-stroke"/>`);
      parts.push(`<line x1="${rx}" y1="42" x2="${rx}" y2="35" class="ex-ink-stroke"/>`);
      parts.push(`<path d="M ${lx - 21} 35 Q ${lx} 40 ${lx + 21} 35" fill="none" class="ex-scale-beam"/>`);
      parts.push(`<path d="M ${rx - 21} 35 Q ${rx} 40 ${rx + 21} 35" fill="none" class="ex-scale-beam"/>`);
      // 左盘物体
      parts.push(drawPanItems(sc.left || [], lx, 34));
      // 右盘物体或问号
      if (isAsk) {
        parts.push(`<text x="${rx - 10}" y="29" class="ex-symeq-q" font-size="14">?</text>`);
        parts.push(`<text x="${rx + 1}" y="28" class="ex-qscale-mul">个</text>`);
        parts.push(drawSymGlyph(sc.askRightSym, rx + 13, 24, 6.2));
      } else {
        parts.push(drawPanItems(sc.right || [], rx, 34));
      }
      // 序号角标
      parts.push(`<text x="${ox + 8}" y="13" class="ex-qscale-idx">${isAsk ? '?' : `①②③`[idx] || (idx + 1)}</text>`);
    });

    const h = Math.round((width * vbH) / vbW);
    return `<svg class="ex-svg ex-qscale-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 渲染「算理表征小卡片」SVG（用于“哪种方法不能算出 / 哪幅图表示算式”）
   * @param {{ kind:'dots-cross'|'numline-jump'|'text-step'|'group-add', width?:number }} spec
   */
  function renderMathMethodCardSVG(spec) {
    const { kind, width = 126 } = spec;
    const vbW = 148;
    const vbH = 62;
    const h = Math.round((width * vbH) / vbW);

    if (kind === 'dots-cross') {
      const { total = 10, cross = 2 } = spec;
      const cols = total > 6 ? 5 : total;
      const rows = Math.ceil(total / cols);
      const stepX = 22;
      const stepY = 22;
      const startX = (vbW - (cols - 1) * stepX) / 2;
      const startY = rows === 1 ? 31 : 20;
      const parts = [];
      for (let i = 0; i < total; i++) {
        const r = Math.floor(i / cols);
        const c = i % cols;
        const cx = startX + c * stepX;
        const cy = startY + r * stepY;
        const isCut = i >= total - cross;
        parts.push(`<circle cx="${cx}" cy="${cy}" r="7.2" class="${isCut ? 'ex-mcard-dot-cut' : 'ex-mcard-dot'}"/>`);
        if (isCut) {
          parts.push(`<line x1="${cx - 6.5}" y1="${cy - 6.5}" x2="${cx + 6.5}" y2="${cy + 6.5}" class="ex-cut-line"/>`);
        }
      }
      return `<svg class="ex-svg ex-mcard-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">
        <rect x="2" y="2" width="${vbW - 4}" height="${vbH - 4}" rx="8" class="ex-mcard-box"/>
        ${parts.join('')}
      </svg>`;
    }

    if (kind === 'group-add') {
      const { left = 3, right = 2 } = spec;
      const parts = [];
      const drawGrp = (cnt, gx) => {
        const r = 6.2;
        const step = 15;
        const w = cnt * step + 8;
        parts.push(`<rect x="${gx}" y="17" width="${w}" height="28" rx="7" class="ex-mcard-grp"/>`);
        for (let i = 0; i < cnt; i++) {
          parts.push(`<circle cx="${gx + 11.5 + i * step}" cy="31" r="${r}" class="ex-mcard-dot"/>`);
        }
        return w;
      };
      const w1 = left * 15 + 8;
      const w2 = right * 15 + 8;
      const gap = 14;
      const sx = (vbW - (w1 + gap + w2)) / 2;
      drawGrp(left, sx);
      drawGrp(right, sx + w1 + gap);
      parts.push(`<text x="${sx + w1 + gap / 2}" y="35" class="ex-symeq-txt" font-size="13">+</text>`);
      return `<svg class="ex-svg ex-mcard-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">
        <rect x="2" y="2" width="${vbW - 4}" height="${vbH - 4}" rx="8" class="ex-mcard-box"/>
        ${parts.join('')}
      </svg>`;
    }

    if (kind === 'numline-jump') {
      const { maxVal = 10, from = 10, steps = 2, dir = -1 } = spec;
      const minX = 12;
      const maxX = vbW - 12;
      const stepX = (maxX - minX) / maxVal;
      const baseY = 44;
      const parts = [
        `<rect x="2" y="2" width="${vbW - 4}" height="${vbH - 4}" rx="8" class="ex-mcard-box"/>`,
        `<line x1="${minX - 4}" y1="${baseY}" x2="${maxX + 6}" y2="${baseY}" class="ex-ink-stroke"/>`,
        `<polygon points="${maxX + 7},${baseY} ${maxX + 2},${baseY - 2.6} ${maxX + 2},${baseY + 2.6}" class="ex-ink-fill"/>`,
      ];
      for (let v = 0; v <= maxVal; v++) {
        const x = minX + v * stepX;
        parts.push(`<line x1="${x.toFixed(1)}" y1="${baseY - 4}" x2="${x.toFixed(1)}" y2="${baseY + 1}" class="ex-ink-stroke"/>`);
        if (maxVal <= 10 || v % 2 === 0) {
          parts.push(`<text x="${x.toFixed(1)}" y="${baseY + 11}" class="ex-mcard-nlnum">${v}</text>`);
        }
      }
      let cur = from;
      for (let s = 0; s < steps; s++) {
        const nxt = cur + dir;
        if (nxt < 0 || nxt > maxVal) break;
        const x1 = minX + cur * stepX;
        const x2 = minX + nxt * stepX;
        const mx = (x1 + x2) / 2;
        const peakY = baseY - 20;
        parts.push(`<path d="M ${x1.toFixed(1)} ${baseY - 5} Q ${mx.toFixed(1)} ${peakY} ${x2.toFixed(1)} ${baseY - 5}" fill="none" class="ex-jump-arc"/>`);
        const tipX = x2;
        const backX = dir > 0 ? x2 - 4 : x2 + 4;
        parts.push(`<polyline points="${backX.toFixed(1)},${baseY - 10} ${tipX.toFixed(1)},${baseY - 5} ${backX.toFixed(1)},${baseY - 2}" fill="none" class="ex-jump-arc"/>`);
        cur = nxt;
      }
      parts.push(`<circle cx="${(minX + from * stepX).toFixed(1)}" cy="${baseY}" r="2.6" class="ex-ink-fill"/>`);
      return `<svg class="ex-svg ex-mcard-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
    }

    // text-step：算理文字卡（2 行）
    const { line1 = '', line2 = '' } = spec;
    return `<svg class="ex-svg ex-mcard-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">
      <rect x="2" y="2" width="${vbW - 4}" height="${vbH - 4}" rx="8" class="ex-mcard-box"/>
      <text x="${vbW / 2}" y="25" class="ex-mcard-txt">${line1}</text>
      <text x="${vbW / 2}" y="45" class="ex-mcard-txt ex-mcard-txt--bold">${line2}</text>
    </svg>`;
  }

  /**
   * 渲染「策略选优卡片组」SVG（车辆座位数 / 汉字笔画 / 扑克牌组）
   * @param {{ skin:'vehicles'|'chars'|'poker', items: Array<any>, width?:number }} spec
   */
  function renderStrategyCardsSVG(spec) {
    const { skin = 'vehicles', items = [], width = 310 } = spec;

    if (skin === 'vehicles') {
      const cardW = 94;
      const gap = 10;
      const vbW = items.length * cardW + (items.length - 1) * gap;
      const vbH = 66;
      const parts = items.map((it, idx) => {
        const ox = idx * (cardW + gap);
        const bodyColor = idx === 0 ? 'ex-veh-body--a' : (idx === 1 ? 'ex-veh-body--b' : 'ex-veh-body--c');
        const tag = it.tag || `${String.fromCharCode(65 + idx)}车`;
        // 按车大小画不同造型
        const carArt = idx === 0
          ? `<path d="M ${ox + 22} 36 L ${ox + 30} 23 L ${ox + 60} 23 L ${ox + 70} 36 Z" class="ex-veh-body ${bodyColor}"/>
             <rect x="${ox + 15}" y="34" width="64" height="14" rx="5" class="ex-veh-body ${bodyColor}"/>
             <rect x="${ox + 32}" y="26" width="12" height="8" rx="1.5" class="ex-veh-win"/>
             <rect x="${ox + 48}" y="26" width="12" height="8" rx="1.5" class="ex-veh-win"/>`
          : idx === 1
            ? `<rect x="${ox + 15}" y="22" width="64" height="26" rx="6" class="ex-veh-body ${bodyColor}"/>
               <rect x="${ox + 21}" y="26" width="15" height="9" rx="1.5" class="ex-veh-win"/>
               <rect x="${ox + 40}" y="26" width="15" height="9" rx="1.5" class="ex-veh-win"/>
               <rect x="${ox + 59}" y="26" width="14" height="9" rx="1.5" class="ex-veh-win"/>`
            : `<rect x="${ox + 11}" y="19" width="72" height="29" rx="6" class="ex-veh-body ${bodyColor}"/>
               <rect x="${ox + 16}" y="23" width="13" height="10" rx="1.5" class="ex-veh-win"/>
               <rect x="${ox + 32}" y="23" width="13" height="10" rx="1.5" class="ex-veh-win"/>
               <rect x="${ox + 48}" y="23" width="13" height="10" rx="1.5" class="ex-veh-win"/>
               <rect x="${ox + 64}" y="23" width="14" height="10" rx="1.5" class="ex-veh-win"/>`;
        return `<g>
          <rect x="${ox + 1}" y="2" width="${cardW - 2}" height="${vbH - 4}" rx="8" class="ex-mcard-box"/>
          <text x="${ox + 10}" y="15" class="ex-qscale-idx">${tag}</text>
          ${carArt}
          <circle cx="${ox + 30}" cy="49" r="5.2" class="ex-ink-fill"/>
          <circle cx="${ox + 30}" cy="49" r="2.2" fill="#fff"/>
          <circle cx="${ox + 64}" cy="49" r="5.2" class="ex-ink-fill"/>
          <circle cx="${ox + 64}" cy="49" r="2.2" fill="#fff"/>
          <text x="${ox + cardW / 2}" y="61.5" class="ex-veh-lbl">${it.seats} 座</text>
        </g>`;
      });
      const h = Math.round((width * vbH) / vbW);
      return `<svg class="ex-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
    }

    if (skin === 'chars') {
      const cardW = 66;
      const gap = 10;
      const vbW = items.length * cardW + (items.length - 1) * gap;
      const vbH = 66;
      const parts = items.map((it, idx) => {
        const ox = idx * (cardW + gap);
        const bx = ox + 11;
        return `<g>
          <rect x="${bx}" y="5" width="44" height="44" rx="4" class="ex-tzg-box"/>
          <line x1="${bx + 22}" y1="5" x2="${bx + 22}" y2="49" class="ex-tzg-dash"/>
          <line x1="${bx}" y1="27" x2="${bx + 44}" y2="27" class="ex-tzg-dash"/>
          <text x="${bx + 22}" y="38" class="ex-tzg-char">${it.ch}</text>
          <text x="${bx + 22}" y="62" class="ex-veh-lbl">${it.strokes} 笔</text>
        </g>`;
      });
      const h = Math.round((width * vbH) / vbW);
      return `<svg class="ex-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
    }

    // poker：一组 4 张扑克牌（供单个选项或组合展示）
    const cardW = 30;
    const gap = 5;
    const vbW = items.length * cardW + (items.length - 1) * gap + 12;
    const vbH = 48;
    const suits = ['♠', '♥', '♣', '♦'];
    const parts = items.map((val, idx) => {
      const ox = 6 + idx * (cardW + gap);
      const disp = val === 1 ? 'A' : String(val);
      const suit = suits[idx % 4];
      const isRed = suit === '♥' || suit === '♦';
      return `<g>
        <rect x="${ox}" y="4" width="${cardW}" height="40" rx="4.5" class="ex-poker-card"/>
        <text x="${ox + 7}" y="15" class="ex-poker-rank ${isRed ? 'is-red' : ''}">${disp}</text>
        <text x="${ox + cardW / 2}" y="33" class="ex-poker-suit ${isRed ? 'is-red' : ''}">${suit}</text>
      </g>`;
    });
    const h = Math.round((width * vbH) / vbW);
    return `<svg class="ex-svg ex-poker-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 渲染「符号位值卡片」（如 ★ 表示 10，● 表示 1，求 ★●●● 表示几）
   */
  function renderSymbolPlaceValSVG(spec) {
    const { tens = 1, ones = 4, tenSym = 'star', oneSym = 'circle', width = 230 } = spec;
    const vbW = 220;
    const vbH = 66;
    const parts = [
      `<rect x="2" y="2" width="${vbW - 4}" height="24" rx="6" class="ex-symeq-rowbg"/>`,
      drawSymGlyph(tenSym, 42, 14, 6.2),
      `<text x="72" y="18.5" class="ex-mcard-txt">表示 10</text>`,
      drawSymGlyph(oneSym, 134, 14, 6.2),
      `<text x="164" y="18.5" class="ex-mcard-txt">表示 1</text>`,
      `<rect x="14" y="32" width="${vbW - 28}" height="30" rx="8" class="ex-symeq-askbg"/>`,
    ];
    const totalSyms = tens + ones;
    const step = Math.min(22, (vbW - 52) / Math.max(1, totalSyms));
    const startX = vbW / 2 - ((totalSyms - 1) * step) / 2;
    for (let i = 0; i < tens; i++) {
      parts.push(drawSymGlyph(tenSym, startX + i * step, 47, 7.2));
    }
    for (let j = 0; j < ones; j++) {
      parts.push(drawSymGlyph(oneSym, startX + (tens + j) * step, 47, 6.6));
    }
    const h = Math.round((width * vbH) / vbW);
    return `<svg class="ex-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /* ==================== P1 新增母题通用 SVG 组件 ==================== */

  /**
   * 1. 晾手帕夹子（共享元素间隔生长规律 y = n + 1）
   * 展示 1 块手帕（2 夹）与 2 块/3 块手帕（共享夹子）的对比示意图
   */
  function renderClotheslineSVG(spec = {}) {
    const { counts = [1, 2, 3], width = 330 } = spec;
    const vbW = 340;
    const vbH = 74;
    const parts = [];
    const segW = vbW / counts.length;

    counts.forEach((cnt, idx) => {
      const ox = idx * segW;
      const clothW = cnt >= 3 ? 25 : 28;
      const totalW = cnt * clothW;
      const startX = ox + (segW - totalW) / 2;
      const ropeY = 16;
      parts.push(`<rect x="${(ox + 3).toFixed(1)}" y="3" width="${(segW - 6).toFixed(1)}" height="${vbH - 6}" rx="8" class="ex-mcard-box"/>`);
      // 晾衣绳
      parts.push(`<line x1="${(startX - 10).toFixed(1)}" y1="${ropeY}" x2="${(startX + totalW + 10).toFixed(1)}" y2="${ropeY}" class="ex-ink-stroke"/>`);
      // 手帕
      for (let i = 0; i < cnt; i++) {
        const cx = startX + i * clothW;
        parts.push(`<rect x="${(cx + 1.5).toFixed(1)}" y="${ropeY + 2}" width="${(clothW - 3).toFixed(1)}" height="32" rx="3" class="ex-cloth-rect"/>`);
        parts.push(`<line x1="${(cx + 5).toFixed(1)}" y1="${ropeY + 12}" x2="${(cx + clothW - 5).toFixed(1)}" y2="${ropeY + 12}" class="ex-cloth-dec"/>`);
        parts.push(`<line x1="${(cx + 5).toFixed(1)}" y1="${ropeY + 22}" x2="${(cx + clothW - 5).toFixed(1)}" y2="${ropeY + 22}" class="ex-cloth-dec"/>`);
      }
      // 夹子（cnt + 1 个，中间的正好夹住相邻两块！）
      for (let p = 0; p <= cnt; p++) {
        const px = startX + p * clothW;
        parts.push(`<rect x="${(px - 2.6).toFixed(1)}" y="${ropeY - 7}" width="5.2" height="14" rx="2" class="ex-clip-pin"/>`);
      }
      parts.push(`<text x="${(ox + segW / 2).toFixed(1)}" y="64" class="ex-veh-lbl">${cnt}块手帕·${cnt + 1}个夹</text>`);
    });

    const h = Math.round((width * vbH) / vbW);
    return `<svg class="ex-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 2. 火柴棒共享边连拼图（三角形 y=2n+1 / 正方形 y=3n+1）
   * @param {{ shape:'tri'|'sq', counts:number[], showLabels?:boolean, width?:number }} spec
   */
  function renderMatchstickGrowthSVG(spec = {}) {
    const { shape = 'sq', counts = [1, 2, 3], showLabels = true, width = 330 } = spec;
    const vbW = 340;
    const vbH = 72;
    const parts = [];
    const nCards = counts.length;
    const cardW = vbW / nCards;

    const drawStick = (x1, y1, x2, y2) =>
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" class="ex-match-stick"/>` +
      `<circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="2.1" class="ex-match-head"/>`;

    counts.forEach((cnt, idx) => {
      const ox = idx * cardW;
      parts.push(`<rect x="${(ox + 3).toFixed(1)}" y="3" width="${(cardW - 6).toFixed(1)}" height="${vbH - 6}" rx="8" class="ex-mcard-box"/>`);

      if (shape === 'sq') {
        const s = Math.min(24, (cardW - 22) / Math.max(1, cnt));
        const totalW = cnt * s;
        const sx = ox + (cardW - totalW) / 2;
        const sy = 16;
        // 竖边 (cnt + 1 条)
        for (let i = 0; i <= cnt; i++) {
          parts.push(drawStick(sx + i * s, sy, sx + i * s, sy + s));
        }
        // 上下横边 (各 cnt 条)
        for (let i = 0; i < cnt; i++) {
          parts.push(drawStick(sx + i * s, sy, sx + (i + 1) * s, sy));
          parts.push(drawStick(sx + i * s, sy + s, sx + (i + 1) * s, sy + s));
        }
        if (showLabels) {
          parts.push(`<text x="${(ox + cardW / 2).toFixed(1)}" y="60" class="ex-veh-lbl">${cnt}个（${3 * cnt + 1}根）</text>`);
        }
      } else {
        // 交错共享边三角形链：第 0 个正三角，第 1 个倒三角，第 2 个正三角... 每加 1 个三角多 2 根！
        const edge = Math.min(24, (cardW - 18) / (0.5 * cnt + 0.6));
        const triH = edge * 0.86;
        const totalW = (cnt + 1) * (edge / 2);
        const sx = ox + (cardW - totalW) / 2;
        const topY = 15;
        const botY = topY + triH;
        // 顶点序列 v[0..cnt+1] 交替在底/顶
        const pts = [];
        for (let k = 0; k <= cnt + 1; k++) {
          pts.push({ x: sx + k * (edge / 2), y: k % 2 === 0 ? botY : topY });
        }
        // 斜边 v[k] -> v[k+1]
        for (let k = 0; k <= cnt; k++) {
          parts.push(drawStick(pts[k].x, pts[k].y, pts[k + 1].x, pts[k + 1].y));
        }
        // 底/顶水平边 v[k] -> v[k+2]
        for (let k = 0; k < cnt; k++) {
          parts.push(drawStick(pts[k].x, pts[k].y, pts[k + 2].x, pts[k + 2].y));
        }
        if (showLabels) {
          parts.push(`<text x="${(ox + cardW / 2).toFixed(1)}" y="60" class="ex-veh-lbl">${cnt}个（${2 * cnt + 1}根）</text>`);
        }
      }
    });

    const h = Math.round((width * vbH) / vbW);
    return `<svg class="ex-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 3. 珠子周期规律 + 方盒遮挡图
   * @param {{ leftBeads: ('B'|'W')[], rightBeads: ('B'|'W')[], width?: number }} spec
   */
  function renderBeadBoxSVG(spec = {}) {
    const { leftBeads = ['B', 'W', 'W', 'B', 'W', 'W', 'B'], rightBeads = ['B', 'W', 'W'], width = 330 } = spec;
    const vbW = 340;
    const vbH = 66;
    const boxW = 62;
    const r = 7.4;
    const step = 17.5;
    const leftW = leftBeads.length * step;
    const rightW = rightBeads.length * step;
    const totalW = leftW + boxW + rightW + 16;
    const sx = Math.max(12, (vbW - totalW) / 2);
    const cy = 36;
    const parts = [
      // 贯穿绳子
      `<line x1="${(sx - 6).toFixed(1)}" y1="${cy}" x2="${(sx + totalW + 6).toFixed(1)}" y2="${cy}" class="ex-ink-stroke"/>`,
    ];

    leftBeads.forEach((b, i) => {
      const cx = sx + i * step + r;
      parts.push(`<circle cx="${cx.toFixed(1)}" cy="${cy}" r="${r}" class="${b === 'B' ? 'ex-bead-dark' : 'ex-bead-light'}"/>`);
    });

    // 中间立体遮挡方盒
    const bx = sx + leftW + 6;
    const by = 14;
    const bh = 42;
    parts.push(`
      <polygon points="${bx},${by} ${bx + 10},${by - 7} ${bx + boxW + 10},${by - 7} ${bx + boxW},${by}" class="ex-box-top"/>
      <polygon points="${bx + boxW},${by} ${bx + boxW + 10},${by - 7} ${bx + boxW + 10},${by + bh - 7} ${bx + boxW},${by + bh}" class="ex-box-side"/>
      <rect x="${bx}" y="${by}" width="${boxW}" height="${bh}" rx="3" class="ex-box-front"/>
      <text x="${bx + boxW / 2}" y="${by + bh / 2 + 6}" class="ex-symeq-q" font-size="18">?</text>
    `);

    const rx0 = bx + boxW + 14;
    rightBeads.forEach((b, i) => {
      const cx = rx0 + i * step + r;
      parts.push(`<circle cx="${cx.toFixed(1)}" cy="${cy}" r="${r}" class="${b === 'B' ? 'ex-bead-dark' : 'ex-bead-light'}"/>`);
    });

    const h = Math.round((width * vbH) / vbW);
    return `<svg class="ex-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 4. 无刻度 / 半刻度数轴估点图
   * @param {{ min:number, max:number, target:number, ticks?:number[], showMinorTicks?:boolean, marker?:'dot'|'tri', width?:number }} spec
   */
  function renderEstNumberLineSVG(spec = {}) {
    const { min = 0, max = 10, target = 7, ticks = [0, 10], showMinorTicks = false, marker = 'dot', width = 310 } = spec;
    const vbW = 320;
    const vbH = 58;
    const x0 = 24;
    const x1 = vbW - 26;
    const y = 34;
    const span = Math.max(1, max - min);
    const mapX = (v) => x0 + ((v - min) / span) * (x1 - x0);
    const parts = [
      `<line x1="${x0 - 8}" y1="${y}" x2="${x1 + 12}" y2="${y}" class="ex-ink-stroke" stroke-width="1.8"/>`,
      `<polygon points="${x1 + 14},${y} ${x1 + 7},${y - 3.6} ${x1 + 7},${y + 3.6}" class="ex-ink-fill"/>`,
    ];

    if (showMinorTicks) {
      for (let v = min; v <= max; v++) {
        const tx = mapX(v);
        const isMajor = ticks.includes(v);
        parts.push(`<line x1="${tx.toFixed(1)}" y1="${y - (isMajor ? 8 : 5)}" x2="${tx.toFixed(1)}" y2="${y + 1}" class="ex-ink-stroke"/>`);
      }
    } else {
      for (const v of ticks) {
        const tx = mapX(v);
        parts.push(`<line x1="${tx.toFixed(1)}" y1="${y - 8}" x2="${tx.toFixed(1)}" y2="${y + 2}" class="ex-ink-stroke"/>`);
      }
    }

    for (const v of ticks) {
      const tx = mapX(v);
      parts.push(`<text x="${tx.toFixed(1)}" y="${y + 16}" class="ex-nl-num">${v}</text>`);
    }

    // 目标点精确比例位置
    const mx = mapX(target);
    if (marker === 'tri') {
      parts.push(`<polygon points="${mx.toFixed(1)},${y + 3} ${(mx - 6).toFixed(1)},${y + 14} ${(mx + 6).toFixed(1)},${y + 14}" class="ex-est-marker"/>`);
      parts.push(`<text x="${mx.toFixed(1)}" y="${y - 11}" class="ex-est-q">?</text>`);
    } else {
      parts.push(`<circle cx="${mx.toFixed(1)}" cy="${y}" r="5.2" class="ex-est-marker"/>`);
      parts.push(`<text x="${mx.toFixed(1)}" y="${y - 12}" class="ex-est-q">?</text>`);
    }

    const h = Math.round((width * vbH) / vbW);
    return `<svg class="ex-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 5. 多段跳格 / 青蛙连跳 / 猫鼠追及数轴图
   * @param {{ min:number, max:number, arcs: Array<{from:number, to:number, color?:'primary'|'alt', label?:string}>, markers?: Array<{val:number, icon:string, label?:string}>, width?:number }} spec
   */
  function renderMultiJumpNumberLineSVG(spec = {}) {
    const { min = 0, max = 10, arcs = [], markers = [], width = 330 } = spec;
    const vbW = 340;
    const vbH = markers.length ? 96 : 68;
    const x0 = 18;
    const x1 = vbW - 22;
    const y = markers.length ? 74 : 46;
    const span = Math.max(1, max - min);
    const mapX = (v) => x0 + ((v - min) / span) * (x1 - x0);

    const parts = [
      `<line x1="${x0 - 6}" y1="${y}" x2="${x1 + 10}" y2="${y}" class="ex-ink-stroke" stroke-width="1.6"/>`,
      `<polygon points="${x1 + 12},${y} ${x1 + 6},${y - 3.2} ${x1 + 6},${y + 3.2}" class="ex-ink-fill"/>`,
    ];

    for (let v = min; v <= max; v++) {
      const tx = mapX(v);
      parts.push(`<line x1="${tx.toFixed(1)}" y1="${y - 5}" x2="${tx.toFixed(1)}" y2="${y + 1}" class="ex-ink-stroke"/>`);
      if (span <= 14 || v % 2 === 0 || v === max) {
        parts.push(`<text x="${tx.toFixed(1)}" y="${y + 15}" class="ex-mcard-nlnum" font-size="${span > 12 ? 8.5 : 10}">${v}</text>`);
      }
    }

    arcs.forEach((arc, idx) => {
      const ax1 = mapX(arc.from);
      const ax2 = mapX(arc.to);
      const midX = (ax1 + ax2) / 2;
      const dist = Math.abs(arc.to - arc.from);
      const lift = Math.min(28, 15 + dist * 3.0 + (arc.color === 'alt' ? 4 : 0));
      const peakY = y - lift;
      const cls = arc.color === 'alt' ? 'ex-jump-arc ex-jump-arc--alt' : 'ex-jump-arc';
      parts.push(`<path d="M ${ax1.toFixed(1)} ${y - 5} Q ${midX.toFixed(1)} ${peakY.toFixed(1)} ${ax2.toFixed(1)} ${y - 5}" fill="none" class="${cls}"/>`);
      const dir = arc.to >= arc.from ? 1 : -1;
      const backX = ax2 - dir * 5;
      parts.push(`<polyline points="${backX.toFixed(1)},${y - 10} ${ax2.toFixed(1)},${y - 5} ${backX.toFixed(1)},${y - 2}" fill="none" class="${cls}"/>`);
      if (arc.label) {
        parts.push(`<text x="${midX.toFixed(1)}" y="${(peakY + 1).toFixed(1)}" class="ex-jump-lbl">${arc.label}</text>`);
      }
      if (idx === 0) {
        parts.push(`<circle cx="${ax1.toFixed(1)}" cy="${y}" r="3" class="ex-ink-fill"/>`);
      }
    });

    markers.forEach((mk) => {
      const mx = mapX(mk.val);
      parts.push(`<circle cx="${mx.toFixed(1)}" cy="${y}" r="3.5" class="ex-est-marker"/>`);
      parts.push(`<text x="${mx.toFixed(1)}" y="18" text-anchor="middle" font-size="16">${mk.icon}</text>`);
      if (mk.label) {
        parts.push(`<text x="${mx.toFixed(1)}" y="31" class="ex-jump-lbl">${mk.label}</text>`);
      }
    });

    const h = Math.round((width * vbH) / vbW);
    return `<svg class="ex-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 6. 对称中点挡板图（左右各一块遮挡板，正中露出 1 个圆球）
   */
  function renderHiddenCenterRowSVG(spec = {}) {
    const { width = 260 } = spec;
    const vbW = 260;
    const vbH = 54;
    const h = Math.round((width * vbH) / vbW);
    return `<svg class="ex-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">
      <rect x="14" y="14" width="96" height="28" rx="6" class="ex-shield-bar"/>
      <text x="62" y="32" class="ex-mcard-txt">左边被挡住</text>
      <circle cx="130" cy="28" r="12" class="ex-sym ex-sym--circle"/>
      <rect x="150" y="14" width="96" height="28" rx="6" class="ex-shield-bar"/>
      <text x="198" y="32" class="ex-mcard-txt">右边被挡住</text>
    </svg>`;
  }

  /**
   * 7. 多立体图形叠放组合图（支持三层竖叠 & 四件 T 型组合）
   * @param {{ layout:'stack3'|'stackT', bottom:string, mid:string, top?:string, topLeft?:string, topRight?:string, width?:number }} spec
   */
  function renderSolidStackSVG(spec = {}) {
    const { layout = 'stack3', bottom = 'cuboid-h', mid = 'cube', top = 'cylinder-v', topLeft = 'sphere', topRight = 'cylinder-v', width = 88 } = spec;
    const vbW = 96;
    const vbH = 96;

    const drawPiece = (type, cx, bottomY) => {
      if (type === 'cuboid-h') {
        const w = 52, h = 16, dx = 8, dy = -6;
        const x = cx - w / 2 - dx / 2, y = bottomY - h;
        return {
          topY: y + dy,
          svg: `<g>
            <polygon points="${x},${y} ${x + dx},${y + dy} ${x + w + dx},${y + dy} ${x + w},${y}" class="ex-3d-top"/>
            <polygon points="${x + w},${y} ${x + w + dx},${y + dy} ${x + w + dx},${y + h + dy} ${x + w},${y + h}" class="ex-3d-right"/>
            <rect x="${x}" y="${y}" width="${w}" height="${h}" class="ex-3d-left"/>
          </g>`,
        };
      }
      if (type === 'cube') {
        const s = 22, dx = 7, dy = -6;
        const x = cx - s / 2 - dx / 2, y = bottomY - s;
        return {
          topY: y + dy,
          svg: `<g>
            <polygon points="${x},${y} ${x + dx},${y + dy} ${x + s + dx},${y + dy} ${x + s},${y}" class="ex-3d-top"/>
            <polygon points="${x + s},${y} ${x + s + dx},${y + dy} ${x + s + dx},${y + s + dy} ${x + s},${y + s}" class="ex-3d-right"/>
            <rect x="${x}" y="${y}" width="${s}" height="${s}" class="ex-3d-left"/>
          </g>`,
        };
      }
      if (type === 'cylinder-v') {
        const rx = 10, ry = 4, h = 23;
        const topCy = bottomY - h;
        return {
          topY: topCy - ry,
          svg: `<g>
            <path d="M ${cx - rx} ${topCy} L ${cx - rx} ${bottomY - ry} A ${rx} ${ry} 0 0 0 ${cx + rx} ${bottomY - ry} L ${cx + rx} ${topCy} Z" class="ex-3d-left"/>
            <ellipse cx="${cx}" cy="${topCy}" rx="${rx}" ry="${ry}" class="ex-3d-top"/>
            <path d="M ${cx - rx} ${bottomY - ry} A ${rx} ${ry} 0 0 0 ${cx + rx} ${bottomY - ry}" fill="none" class="ex-3d-stroke"/>
          </g>`,
        };
      }
      // sphere
      const r = 10.5;
      return {
        topY: bottomY - r * 2,
        svg: `<g>
          <circle cx="${cx}" cy="${bottomY - r}" r="${r}" class="ex-3d-top"/>
          <path d="M ${cx - r + 2} ${bottomY - r} A ${r - 2} 4 0 0 0 ${cx + r - 2} ${bottomY - r}" fill="none" class="ex-3d-stroke" stroke-dasharray="2.5 2"/>
        </g>`,
      };
    };

    const parts = [];
    const baseY = 88;
    const p1 = drawPiece(bottom, 48, baseY);
    parts.push(p1.svg);
    const p2 = drawPiece(mid, 48, p1.topY + 4);
    parts.push(p2.svg);

    if (layout === 'stack3') {
      const p3 = drawPiece(top, 48, p2.topY + 4);
      parts.push(p3.svg);
    } else {
      const pL = drawPiece(topLeft, 34, p2.topY + 4);
      const pR = drawPiece(topRight, 62, p2.topY + 4);
      parts.push(pL.svg, pR.svg);
    }

    const h = Math.round((width * vbH) / vbW);
    return `<svg class="ex-svg ex-stack-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /* ==================== P2 新增母题通用 SVG 组件 ==================== */

  /**
   * 1. 方格草地面积图（支持整格 + 半格斜切，用于比面积大小）
   * @param {{ cols?:number, rows?:number, fullCells: Array<[number,number]>, halfCells?: Array<[number,number,'tl'|'tr'|'bl'|'br']>, width?:number }} spec
   */
  function renderGridAreaSVG(spec = {}) {
    const { cols = 4, rows = 3, fullCells = [], halfCells = [], width = 94 } = spec;
    const cell = 20;
    const pad = 6;
    const vbW = cols * cell + pad * 2;
    const vbH = rows * cell + pad * 2;
    const parts = [];

    // 先画绿色草地填充（整格 + 半格三角形）
    fullCells.forEach(([c, r]) => {
      parts.push(`<rect x="${pad + c * cell}" y="${pad + r * cell}" width="${cell}" height="${cell}" class="ex-grass-fill"/>`);
    });
    halfCells.forEach(([c, r, corner]) => {
      const x = pad + c * cell;
      const y = pad + r * cell;
      let pts = `${x},${y} ${x + cell},${y} ${x},${y + cell}`;
      if (corner === 'tr') pts = `${x},${y} ${x + cell},${y} ${x + cell},${y + cell}`;
      else if (corner === 'bl') pts = `${x},${y} ${x},${y + cell} ${x + cell},${y + cell}`;
      else if (corner === 'br') pts = `${x + cell},${y} ${x},${y + cell} ${x + cell},${y + cell}`;
      parts.push(`<polygon points="${pts}" class="ex-grass-fill ex-grass-fill--half"/>`);
    });

    // 再叠加清晰方格网线，方便逐格数数
    for (let c = 0; c <= cols; c++) {
      const x = pad + c * cell;
      parts.push(`<line x1="${x}" y1="${pad}" x2="${x}" y2="${pad + rows * cell}" class="ex-grid-line"/>`);
    }
    for (let r = 0; r <= rows; r++) {
      const y = pad + r * cell;
      parts.push(`<line x1="${pad}" y1="${y}" x2="${pad + cols * cell}" y2="${y}" class="ex-grid-line"/>`);
    }
    parts.push(`<rect x="${pad}" y="${pad}" width="${cols * cell}" height="${rows * cell}" fill="none" class="ex-ink-stroke" stroke-width="1.4"/>`);

    const h = Math.round((width * vbH) / vbW);
    return `<svg class="ex-svg ex-grid-area-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 2. 垫箱子比高矮（头顶齐平，脚下木箱高度不同，还原真实身高）
   * @param {{ kids: Array<{ name:string, boxLevels:number }>, width?:number }} spec
   */
  function renderHeightBoxCompareSVG(spec = {}) {
    const { kids = [], width = 310 } = spec;
    const vbW = 300;
    const vbH = 104;
    const groundY = 86;
    const headTopY = 20;
    const boxUnitH = 11;
    const segW = vbW / Math.max(1, kids.length);
    const colors = ['#60a5fa', '#f472b6', '#34d399'];

    const parts = [
      // 头顶齐平参考虚线
      `<line x1="18" y1="${headTopY}" x2="${vbW - 18}" y2="${headTopY}" class="ex-ref-dash"/>`,
      `<text x="${vbW - 16}" y="${headTopY - 4}" text-anchor="end" class="ex-qscale-idx">头顶一样齐</text>`,
      // 地面线
      `<line x1="14" y1="${groundY}" x2="${vbW - 14}" y2="${groundY}" class="ex-ink-stroke" stroke-width="1.8"/>`,
    ];

    kids.forEach((k, idx) => {
      const cx = segW * idx + segW / 2;
      const boxH = k.boxLevels * boxUnitH;
      const feetY = groundY - boxH;
      const bodyTop = headTopY + 18;
      const bodyH = Math.max(14, feetY - bodyTop - 12);

      // 木箱（每格清晰分层）
      for (let b = 0; b < k.boxLevels; b++) {
        const by = groundY - (b + 1) * boxUnitH;
        parts.push(`<rect x="${cx - 18}" y="${by}" width="36" height="${boxUnitH}" rx="2" class="ex-wood-box"/>`);
      }

      // 卡通小朋友（头顶严格对齐 headTopY，脚严格站在 feetY）
      parts.push(`<circle cx="${cx}" cy="${headTopY + 9}" r="8.5" class="ex-kid-head"/>`);
      parts.push(`<circle cx="${cx - 2.6}" cy="${headTopY + 8}" r="1.2" class="ex-ink-fill"/>`);
      parts.push(`<circle cx="${cx + 2.6}" cy="${headTopY + 8}" r="1.2" class="ex-ink-fill"/>`);
      parts.push(`<path d="M ${cx - 3} ${headTopY + 12} Q ${cx} ${headTopY + 14.5} ${cx + 3} ${headTopY + 12}" fill="none" class="ex-ink-stroke"/>`);
      parts.push(`<rect x="${cx - 9}" y="${bodyTop}" width="18" height="${bodyH}" rx="5" fill="${colors[idx % colors.length]}" stroke="#1e293b" stroke-width="1.3" class="ex-kid-body"/>`);
      // 双腿
      parts.push(`<line x1="${cx - 4}" y1="${bodyTop + bodyH}" x2="${cx - 4}" y2="${feetY}" class="ex-ink-stroke" stroke-width="2.2"/>`);
      parts.push(`<line x1="${cx + 4}" y1="${bodyTop + bodyH}" x2="${cx + 4}" y2="${feetY}" class="ex-ink-stroke" stroke-width="2.2"/>`);
      // 姓名
      parts.push(`<text x="${cx}" y="99" class="ex-veh-lbl">${k.name}</text>`);
    });

    const h = Math.round((width * vbH) / vbW);
    return `<svg class="ex-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 3. 视觉倍比估算盒（小盒装满 n 球，大盒长 k 倍）
   * @param {{ smallCount:number, mult:number, width?:number }} spec
   */
  function renderVisualEstBoxSVG(spec = {}) {
    const { smallCount = 5, mult = 2, width = 310 } = spec;
    const vbW = 300;
    const vbH = 82;
    const ballR = 8.5;
    const smallW = smallCount * (ballR * 2 + 2) + 10;
    const bigW = Math.min(276, smallW * mult);
    const sx = 12;
    const parts = [
      // 小盒
      `<rect x="${sx}" y="12" width="${smallW}" height="24" rx="4" class="ex-est-box"/>`,
      `<text x="${sx + smallW + 8}" y="28" class="ex-qscale-idx">小盒（装满 ${smallCount} 个球）</text>`,
    ];
    for (let i = 0; i < smallCount; i++) {
      const cx = sx + 5 + ballR + i * (ballR * 2 + 2);
      parts.push(`<circle cx="${cx.toFixed(1)}" cy="24" r="${ballR - 1}" class="ex-sym ex-sym--circle"/>`);
    }
    // 大盒（与小盒严格左对齐，长度恰好 mult 倍）
    parts.push(`<rect x="${sx}" y="46" width="${bigW}" height="24" rx="4" class="ex-est-box ex-est-box--big"/>`);
    parts.push(`<text x="${(sx + bigW / 2).toFixed(1)}" y="62" class="ex-symeq-q" font-size="13">大盒大约能装 ? 个球</text>`);

    const h = Math.round((width * vbH) / vbW);
    return `<svg class="ex-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 4. 微型交叉数阵图（5 圆 2 线共用中心圆，每条线之和等于 targetSum）
   * @param {{ targetSum:number, nodes: { tl:number|null, tr:number|null, c:number|null, bl:number|null, br:number|null }, width?:number }} spec
   */
  function renderNumberWebSVG(spec = {}) {
    const { targetSum = 10, nodes = {}, width = 200 } = spec;
    const vbW = 190;
    const vbH = 124;
    const pos = {
      tl: [38, 28],
      tr: [152, 28],
      c: [95, 66],
      bl: [38, 104],
      br: [152, 104],
    };
    const parts = [
      // 两条交叉斜线
      `<line x1="${pos.tl[0]}" y1="${pos.tl[1]}" x2="${pos.br[0]}" y2="${pos.br[1]}" class="ex-web-line"/>`,
      `<line x1="${pos.tr[0]}" y1="${pos.tr[1]}" x2="${pos.bl[0]}" y2="${pos.bl[1]}" class="ex-web-line"/>`,
      `<text x="95" y="16" class="ex-qscale-idx" text-anchor="middle">每条线 3 数和 = ${targetSum}</text>`,
    ];
    Object.keys(pos).forEach((k) => {
      const [cx, cy] = pos[k];
      const v = nodes[k];
      const isBlank = v === null || v === undefined;
      parts.push(`<circle cx="${cx}" cy="${cy}" r="16" class="${isBlank ? 'ex-web-node ex-web-node--ask' : 'ex-web-node'}"/>`);
      parts.push(`<text x="${cx}" y="${cy + 5.5}" class="${isBlank ? 'ex-symeq-q' : 'ex-symeq-txt'}">${isBlank ? '?' : v}</text>`);
    });
    const h = Math.round((width * vbH) / vbW);
    return `<svg class="ex-svg ex-web-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 5. 3×3 儿童趣味扫雷盘（数字代表周围 8 格雷数）
   * @param {{ clues: Record<string, number>, marks?: Record<string, string>, showMines?: string[], width?:number }} spec
   */
  function renderMiniMineSVG(spec = {}) {
    const { clues = {}, marks = {}, showMines = [], width = 136 } = spec;
    const cell = 38;
    const pad = 6;
    const vbW = cell * 3 + pad * 2;
    const vbH = cell * 3 + pad * 2;
    const mineSet = new Set(showMines);
    const parts = [];

    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const key = `${r},${c}`;
        const x = pad + c * cell;
        const y = pad + r * cell;
        const isClue = clues[key] !== undefined;
        const isMark = Boolean(marks[key]);
        const isMine = mineSet.has(key);
        const cls = isClue
          ? 'ex-mine-cell ex-mine-cell--clue'
          : isMine
            ? 'ex-mine-cell ex-mine-cell--mine'
            : isMark
              ? 'ex-mine-cell ex-mine-cell--mark'
              : 'ex-mine-cell';
        parts.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="4" class="${cls}"/>`);
        if (isClue) {
          parts.push(`<text x="${x + cell / 2}" y="${y + cell / 2 + 6}" class="ex-mine-num">${clues[key]}</text>`);
        } else if (isMine) {
          parts.push(`<text x="${x + cell / 2}" y="${y + cell / 2 + 6}" text-anchor="middle" font-size="18">💣</text>`);
        } else if (isMark) {
          parts.push(`<text x="${x + cell / 2}" y="${y + cell / 2 + 6}" class="ex-mine-mark">${marks[key]}</text>`);
        }
      }
    }

    const h = Math.round((width * vbH) / vbW);
    return `<svg class="ex-svg ex-mine-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  /**
   * 6. 四层小楼逻辑推理示意图
   * @param {{ clues: string[], askFloor?: number, width?: number }} spec
   */
  function renderLogicTowerSVG(spec = {}) {
    const { clues = [], askFloor = 0, width = 316 } = spec;
    const vbW = 320;
    const vbH = 104;
    const parts = [
      // 左侧 4 层小楼
      `<rect x="10" y="14" width="66" height="82" rx="5" class="ex-tower-body"/>`,
      `<polygon points="6,14 43,3 80,14" class="ex-tower-roof"/>`,
    ];
    for (let fl = 4; fl >= 1; fl--) {
      const fy = 18 + (4 - fl) * 19;
      const isAsk = fl === askFloor;
      parts.push(`<rect x="18" y="${fy}" width="50" height="15" rx="3" class="${isAsk ? 'ex-symeq-askbg' : 'ex-mcard-box'}"/>`);
      parts.push(`<text x="43" y="${fy + 11.5}" class="${isAsk ? 'ex-est-q' : 'ex-mcard-txt'}" font-size="10.5">${fl}楼${isAsk ? ' ?' : ''}</text>`);
    }
    // 右侧线索气泡卡
    clues.slice(0, 4).forEach((txt, idx) => {
      const cy = 10 + idx * 23;
      parts.push(`<rect x="86" y="${cy}" width="226" height="19" rx="6" class="ex-symeq-rowbg"/>`);
      parts.push(`<text x="94" y="${cy + 13}" class="ex-clue-txt">${txt}</text>`);
    });
    const h = Math.round((width * vbH) / vbW);
    return `<svg class="ex-svg" viewBox="0 0 ${vbW} ${vbH}" width="${width}" height="${h}" aria-hidden="true">${parts.join('')}</svg>`;
  }

  global.ExamSvg = {
    renderSolidSVG,
    renderPaperFoldDiagram,
    renderStackStabilitySVG,
    renderFlatShapeSVG,
    renderCubePileSVG,
    renderCubePileInteractiveSVG,
    renderKidSpeechSVG,
    renderFruitPlateSVG,
    renderAbacusSVG,
    renderSticksSVG,
    renderGroupedIconsSVG,
    renderFillNumberLineSVG,
    renderJumpNumberLineSVG,
    renderNumberBricksSVG,
    renderGrid3x3SVG,
    renderDotPatternSVG,
    renderGroupPictSVG,
    renderChainSubPictSVG,
    renderBracePictSVG,
    renderDrawMoreSVG,
    renderClockSVG,
    renderScaleBalanceSVG,
    renderCompareRowsSVG,
    renderCompositeFlatSVG,
    renderQueueVisualSVG,
    renderEqualBarCoachingSVG,
    drawSymGlyph,
    renderSymbolEqSVG,
    renderQuantScaleSVG,
    renderMathMethodCardSVG,
    renderStrategyCardsSVG,
    renderSymbolPlaceValSVG,
    renderClotheslineSVG,
    renderMatchstickGrowthSVG,
    renderBeadBoxSVG,
    renderEstNumberLineSVG,
    renderMultiJumpNumberLineSVG,
    renderHiddenCenterRowSVG,
    renderSolidStackSVG,
    renderGridAreaSVG,
    renderHeightBoxCompareSVG,
    renderVisualEstBoxSVG,
    renderNumberWebSVG,
    renderMiniMineSVG,
    renderLogicTowerSVG,
  };
})(window);
