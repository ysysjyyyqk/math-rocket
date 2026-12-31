/* ==========================================================================
   treasure-vault.js — 数学小飞船 · 「🗺️ 星际藏宝大地图 & 我的藏宝舱」引擎
   5 大主题星云 × 6 个宝箱地点 = 30 件原创盲盒图鉴（含 5 件闪光隐藏款）：
   - 按选定星云原地抽箱安家，单区 6/6 必出该区皇冠隐藏款并点亮彩虹光环
   - 100% 无放回防重复 + 当天首开 1 新宝（二刷出幸运彩蛋不污染空点位）
   - 支持「半路锁存」（做完 10 道算术中途离开，回来直接续开第 2 把锁）
   - 支持摇一摇偷听主题盲盒线索与云端 prefs_json 同步
   ========================================================================== */

(function (global) {
  'use strict';

  const THEMES = [
    { id: 'all', icon: '✨', name: '全部' },
    { id: 'pet', icon: '🐾', name: '星际萌宠' },
    { id: 'dino', icon: '🦕', name: '奇幻恐龙' },
    { id: 'sweet', icon: '🍰', name: '宇宙甜品' },
    { id: 'sci', icon: '🤖', name: '科幻神器' },
    { id: 'fairy', icon: '🧚', name: '魔法童话' },
  ];

  // 9:16 竖屏专属 5 岛全景绘本大地图坐标（1:1 像素对齐 galaxy_map_portrait.webp 756×1344）
  const MAP_WORLD = { width: 756, height: 1344, safeCenterY: 672 };

  const MAP_ZONES = [
    {
      id: 'pet',
      icon: '🐾',
      name: '星际萌宠湾',
      shortName: '萌宠湾',
      cx: 378,
      cy: 696,
      badgeY: 822,
      rx: 148,
      ry: 102,
      color: '#f472b6',
      glow: 'rgba(244, 114, 182, 0.34)',
      chestTone: 'pink',
      clues: [
        '🐾 咕噜噜…好像有毛茸茸的小爪子在挠盒子！',
        '🐾 沙沙响！里面藏着软乎乎的小可爱吗？',
        '🐾 咦，听起来像一只爱撒娇的小萌宠！',
      ],
    },
    {
      id: 'dino',
      icon: '🦕',
      name: '奇幻恐龙谷',
      shortName: '恐龙谷',
      cx: 202,
      cy: 432,
      badgeY: 568,
      rx: 146,
      ry: 108,
      color: '#34d399',
      glow: 'rgba(52, 211, 153, 0.34)',
      chestTone: 'mint',
      clues: [
        '🦕 咚咚咚…里面好像有只爱吹泡泡的小恐龙！',
        '🦕 咔嚓咔嚓，谁在盒子里偷吃恐龙果子？',
        '🦕 呼啦啦！好像长着一对小翅膀在拍打！',
      ],
    },
    {
      id: 'sweet',
      icon: '🍰',
      name: '宇宙甜点岛',
      shortName: '甜点岛',
      cx: 574,
      cy: 486,
      badgeY: 622,
      rx: 146,
      ry: 104,
      color: '#fb923c',
      glow: 'rgba(251, 146, 60, 0.34)',
      chestTone: 'peach',
      clues: [
        '🍰 香喷喷的！盒子里飘出甜甜的奶油味！',
        '🍰 Duang Duang 晃，里面是软绵绵的小点心吗？',
        '🍰 叮铃铃，好像撒满了彩色小糖豆！',
      ],
    },
    {
      id: 'sci',
      icon: '🤖',
      name: '科幻神器港',
      shortName: '科幻港',
      cx: 184,
      cy: 904,
      badgeY: 1048,
      rx: 146,
      ry: 106,
      color: '#818cf8',
      glow: 'rgba(129, 140, 248, 0.36)',
      chestTone: 'violet',
      clues: [
        '🤖 嘀嘀哔哔！盒子里面传来神秘机器人信号！',
        '🤖 滋滋发光，好像是一台超酷的太空神器！',
        '🤖 叮咚！里面装满了亮晶晶的星际能量！',
      ],
    },
    {
      id: 'fairy',
      icon: '🧚',
      name: '魔法童话森',
      shortName: '精灵森',
      cx: 572,
      cy: 944,
      badgeY: 1088,
      rx: 146,
      ry: 106,
      color: '#facc15',
      glow: 'rgba(250, 204, 21, 0.34)',
      chestTone: 'gold',
      clues: [
        '🧚 叮叮当当…盒子缝里飘出闪闪的魔法星粉！',
        '🧚 扑棱棱，好像有只发光小精灵躲在里面！',
        '🧚 啵啵！一阵清风吹过，藏着童话小宝贝！',
      ],
    },
  ];

  // 每座岛屿空地上的 6 个紧凑错落宝箱坐标（放进岛内特写后个头大、间距舒展、绝不贴边）
  const ZONE_OFFSETS = [
    [-70, -32],
    [0, -44],
    [70, -32],
    [-68, 30],
    [0, 42],
    [68, 30],
  ];

  const MAP_SLOTS = [];
  MAP_ZONES.forEach((zone) => {
    ZONE_OFFSETS.forEach(([dx, dy], idx) => {
      MAP_SLOTS.push({
        slotId: `${zone.id}_${idx}`,
        theme: zone.id,
        index: idx,
        x: zone.cx + dx,
        y: zone.cy + dy,
        zoneName: zone.name,
        zoneShort: zone.shortName,
        zoneIcon: zone.icon,
        chestTone: zone.chestTone,
      });
    });
  });

  const ZONE_BY_ID = new Map(MAP_ZONES.map((z) => [z.id, z]));
  const SLOT_BY_ID = new Map(MAP_SLOTS.map((s) => [s.slotId, s]));

  const TREASURES = [
    // 1. 星际萌宠 (pet)
    { id: 'pet_shiba', theme: 'pet', name: '太空小柴犬', rare: false, anim: 'bob', img: 'assets/treasures/pet_shiba.webp', line: '汪！小船长算得又快又准，我陪你飞！' },
    { id: 'pet_cat', theme: 'pet', name: '奶牛猫船长', rare: false, anim: 'bob', img: 'assets/treasures/pet_cat.webp', line: '喵呜！船长帽戴好，明天继续出发！' },
    { id: 'pet_bunny', theme: 'pet', name: '棉花糖小兔', rare: false, anim: 'float', img: 'assets/treasures/pet_bunny.webp', line: '蹦蹦跳！送你一颗亮晶晶的小星星！' },
    { id: 'pet_penguin', theme: 'pet', name: '胖企鹅宇航员', rare: false, anim: 'bob', img: 'assets/treasures/pet_penguin.webp', line: '摇摇摆摆来打卡，小船长真棒！' },
    { id: 'pet_fox', theme: 'pet', name: '云朵小狐狸', rare: false, anim: 'float', img: 'assets/treasures/pet_fox.webp', line: '软乎乎的大尾巴，给你加满好运气！' },
    { id: 'pet_corgi_rare', theme: 'pet', name: '银河黄金小柯基', rare: true, anim: 'glow', img: 'assets/treasures/pet_corgi_rare.webp', line: '哇！传说级黄金柯基驾到，你是最闪亮的小船长！' },

    // 2. 奇幻恐龙与神兽 (dino)
    { id: 'dino_trex', theme: 'dino', name: '喷泡泡霸王龙', rare: false, anim: 'bob', img: 'assets/treasures/dino_trex.webp', line: '咕噜咕噜吹泡泡，难题全都被吹跑！' },
    { id: 'dino_tri', theme: 'dino', name: '天使翼三角龙', rare: false, anim: 'float', img: 'assets/treasures/dino_tri.webp', line: '呼啦啦飞起来，数学小天才就是你！' },
    { id: 'dino_dragon', theme: 'dino', name: '小奶龙宝宝', rare: false, anim: 'bob', img: 'assets/treasures/dino_dragon.webp', line: '抱紧小珍珠，今天也超厉害哦！' },
    { id: 'dino_stego', theme: 'dino', name: '微笑剑龙', rare: false, anim: 'bob', img: 'assets/treasures/dino_stego.webp', line: '一步一步稳稳走，数学越来越轻松！' },
    { id: 'dino_ptero', theme: 'dino', name: '彩虹小翼龙', rare: false, anim: 'float', img: 'assets/treasures/dino_ptero.webp', line: '戴上飞行镜，冲向彩虹星球啦！' },
    { id: 'dino_unicorn_rare', theme: 'dino', name: '星光独角兽', rare: true, anim: 'glow', img: 'assets/treasures/dino_unicorn_rare.webp', line: '哇！稀有星光独角兽降临，把彩虹魔法送给你！' },

    // 3. 宇宙甜品屋 (sweet)
    { id: 'sweet_macaron', theme: 'sweet', name: '星星马卡龙', rare: false, anim: 'float', img: 'assets/treasures/sweet_macaron.webp', line: '甜甜的小马卡龙，奖励认真的小船长！' },
    { id: 'sweet_donut', theme: 'sweet', name: '银河甜甜圈', rare: false, anim: 'bob', img: 'assets/treasures/sweet_donut.webp', line: '撒满彩色糖豆，今天的心情甜滋滋！' },
    { id: 'sweet_icecream', theme: 'sweet', name: '月球冰淇淋', rare: false, anim: 'float', img: 'assets/treasures/sweet_icecream.webp', line: '凉爽又可爱，做完题休息一下眼睛吧！' },
    { id: 'sweet_pudding', theme: 'sweet', name: '土星焦糖布丁', rare: false, anim: 'bob', img: 'assets/treasures/sweet_pudding.webp', line: 'Duang Duang 晃一晃，开心能量满格！' },
    { id: 'sweet_bearcake', theme: 'sweet', name: '小熊舒芙蕾', rare: false, anim: 'bob', img: 'assets/treasures/sweet_bearcake.webp', line: '松松软软的小熊松饼，给你比个心！' },
    { id: 'sweet_castle_rare', theme: 'sweet', name: '极光蛋糕城堡', rare: true, anim: 'glow', img: 'assets/treasures/sweet_castle_rare.webp', line: '哇！传说级极光城堡点亮啦，小船长无敌棒！' },

    // 4. 科幻机甲与神器 (sci)
    { id: 'sci_mecha', theme: 'sci', name: '橘子小机甲', rare: false, anim: 'bob', img: 'assets/treasures/sci_mecha.webp', line: '嘀嘀！橘子机甲出动，帮你守护满星！' },
    { id: 'sci_bottle', theme: 'sci', name: '许愿流星瓶', rare: false, anim: 'float', img: 'assets/treasures/sci_bottle.webp', line: '瓶子里装满小流星，你的心愿都会实现！' },
    { id: 'sci_scope', theme: 'sci', name: '彩虹望远镜', rare: false, anim: 'bob', img: 'assets/treasures/sci_scope.webp', line: '透过彩虹镜片，又发现一颗新星球啦！' },
    { id: 'sci_hourglass', theme: 'sci', name: '星际时光沙漏', rare: false, anim: 'float', img: 'assets/treasures/sci_hourglass.webp', line: '闪闪的星沙，记录你每天进步的瞬间！' },
    { id: 'sci_rover', theme: 'sci', name: '月球小漫游车', rare: false, anim: 'bob', img: 'assets/treasures/sci_rover.webp', line: '嘟嘟！月球探险车出发，去发现新宝藏！' },
    { id: 'sci_dragon_rare', theme: 'sci', name: '水晶龙机甲', rare: true, anim: 'glow', img: 'assets/treasures/sci_dragon_rare.webp', line: '哇！蓝宝石水晶龙机甲觉醒，酷炫爆表！' },

    // 5. 魔法精灵与童话 (fairy)
    { id: 'fairy_mushroom', theme: 'fairy', name: '发光魔法蘑菇', rare: false, anim: 'bob', img: 'assets/treasures/fairy_mushroom.webp', line: '啵啵！夜里会发光的小蘑菇来陪你啦！' },
    { id: 'fairy_butterfly', theme: 'fairy', name: '彩虹蝴蝶仙子', rare: false, anim: 'float', img: 'assets/treasures/fairy_butterfly.webp', line: '扇动彩虹翅膀，洒下聪明的魔法星粉！' },
    { id: 'fairy_leaf', theme: 'fairy', name: '森林橡果精灵', rare: false, anim: 'bob', img: 'assets/treasures/fairy_leaf.webp', line: '戴着小橡果帽，祝你每天开开心心！' },
    { id: 'fairy_frog', theme: 'fairy', name: '露珠小青蛙王子', rare: false, anim: 'bob', img: 'assets/treasures/fairy_frog.webp', line: '呱呱！小青蛙王子为你戴上今日皇冠！' },
    { id: 'fairy_plane', theme: 'fairy', name: '云端纸飞机', rare: false, anim: 'float', img: 'assets/treasures/fairy_plane.webp', line: '呼——载着你的小梦想飞向蓝天！' },
    { id: 'fairy_moon_rare', theme: 'fairy', name: '月光花冠仙子', rare: true, anim: 'glow', img: 'assets/treasures/fairy_moon_rare.webp', line: '哇！稀有月光花冠仙子来啦，星光永远照耀你！' },
  ];

  const BY_ID = new Map(TREASURES.map((t) => [t.id, t]));

  function getTodayStr() {
    if (global.MathEngine && typeof global.MathEngine.getTodayStr === 'function') {
      return global.MathEngine.getTodayStr();
    }
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function makeEmptyQuest() {
    return { slotId: '', theme: '', date: '', leg1Done: false, leg2Done: false, isBonusEgg: false };
  }

  function ensureBoxState(state) {
    const empty = {
      owned: {},
      lastOpenDate: '',
      lastTheme: '',
      companionId: '',
      slotMap: {},
      rocketSlotId: 'pet_0',
      activeQuest: makeEmptyQuest(),
    };
    if (!state) return empty;
    if (!state.treasureBox || typeof state.treasureBox !== 'object') {
      state.treasureBox = { ...empty, owned: {}, slotMap: {}, activeQuest: makeEmptyQuest() };
    }
    const tb = state.treasureBox;
    if (!tb.owned || typeof tb.owned !== 'object') tb.owned = {};
    if (!tb.slotMap || typeof tb.slotMap !== 'object') tb.slotMap = {};
    if (!tb.activeQuest || typeof tb.activeQuest !== 'object') tb.activeQuest = makeEmptyQuest();

    // 自动清理无效的 slotMap 映射，并将历史已拥有但未落位的宝物自动安家到同主题空位
    const placedIds = new Set();
    Object.keys(tb.slotMap).forEach((sid) => {
      const tid = tb.slotMap[sid];
      if (!SLOT_BY_ID.has(sid) || !BY_ID.has(tid) || !tb.owned[tid] || placedIds.has(tid)) {
        delete tb.slotMap[sid];
      } else {
        placedIds.add(tid);
      }
    });
    TREASURES.forEach((item) => {
      if (tb.owned[item.id] && !placedIds.has(item.id)) {
        const freeSlot = MAP_SLOTS.find((s) => s.theme === item.theme && !tb.slotMap[s.slotId])
          || MAP_SLOTS.find((s) => !tb.slotMap[s.slotId]);
        if (freeSlot) {
          tb.slotMap[freeSlot.slotId] = item.id;
          placedIds.add(item.id);
        }
      }
    });

    // 跨天自动清空旧的半路锁存任务
    const today = getTodayStr();
    if (tb.activeQuest.date && tb.activeQuest.date !== today) {
      tb.activeQuest = makeEmptyQuest();
    }
    if (tb.activeQuest.slotId && !SLOT_BY_ID.has(tb.activeQuest.slotId)) {
      tb.activeQuest = makeEmptyQuest();
    }

    if (!tb.rocketSlotId || !SLOT_BY_ID.has(tb.rocketSlotId)) {
      tb.rocketSlotId = 'pet_0';
    }
    return tb;
  }

  function getOwnedList(state) {
    const tb = ensureBoxState(state);
    return TREASURES.filter((t) => Boolean(tb.owned[t.id])).map((t) => ({
      ...t,
      meta: tb.owned[t.id],
    }));
  }

  function getCompanion(state) {
    const tb = ensureBoxState(state);
    if (tb.companionId && tb.owned[tb.companionId] && BY_ID.has(tb.companionId)) {
      return { ...BY_ID.get(tb.companionId), meta: tb.owned[tb.companionId] };
    }
    const owned = getOwnedList(state);
    return owned.length > 0 ? owned[owned.length - 1] : null;
  }

  function setCompanion(state, id) {
    const tb = ensureBoxState(state);
    if (tb.owned[id] && BY_ID.has(id)) {
      tb.companionId = id;
      return true;
    }
    return false;
  }

  function isTodayBoxClaimed(state) {
    const tb = ensureBoxState(state);
    return tb.lastOpenDate === getTodayStr();
  }

  function getZoneProgress(state, themeId) {
    const tb = ensureBoxState(state);
    const items = TREASURES.filter((t) => t.theme === themeId);
    const ownedCount = items.filter((t) => Boolean(tb.owned[t.id])).length;
    return { owned: ownedCount, total: items.length, complete: items.length > 0 && ownedCount >= items.length };
  }

  function getSlotOwner(state, slotId) {
    const tb = ensureBoxState(state);
    const tid = tb.slotMap[slotId];
    if (!tid || !BY_ID.has(tid)) return null;
    return { ...BY_ID.get(tid), meta: tb.owned[tid] || {} };
  }

  function getActiveQuest(state) {
    const tb = ensureBoxState(state);
    const q = tb.activeQuest;
    if (!q || !q.slotId || q.date !== getTodayStr()) return null;
    if (q.leg1Done && q.leg2Done) return null;
    return q;
  }

  function getRecommendedSlot(state) {
    const tb = ensureBoxState(state);
    // 1. 优先恢复今天做到一半（已解第 1 锁）的宝箱！
    const active = getActiveQuest(state);
    if (active && active.leg1Done && !active.leg2Done && SLOT_BY_ID.has(active.slotId)) {
      return SLOT_BY_ID.get(active.slotId);
    }
    // 2. 优先挑选跟昨天不同主题的空白宝箱（新鲜感满满）
    const unownedSlots = MAP_SLOTS.filter((s) => !tb.slotMap[s.slotId]);
    if (unownedSlots.length > 0) {
      const diffTheme = unownedSlots.filter((s) => s.theme !== tb.lastTheme);
      const pool = diffTheme.length > 0 ? diffTheme : unownedSlots;
      return pool[0];
    }
    // 3. 30 个全部点亮后返回当前火箭停靠点或起点
    return SLOT_BY_ID.get(tb.rocketSlotId) || MAP_SLOTS[0];
  }

  function getShakeClue(themeId, slotId = '') {
    const z = ZONE_BY_ID.get(themeId) || MAP_ZONES[0];
    const hash = Array.from(String(slotId || themeId)).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    return z.clues[hash % z.clues.length];
  }

  function startOrResumeQuest(state, slotId) {
    const tb = ensureBoxState(state);
    const slot = SLOT_BY_ID.get(slotId) || getRecommendedSlot(state);
    const today = getTodayStr();
    const prev = tb.activeQuest;
    const isSameHalfDone = prev && prev.date === today && prev.slotId === slot.slotId && prev.leg1Done && !prev.leg2Done;
    tb.rocketSlotId = slot.slotId;
    if (isSameHalfDone) {
      return { ...prev };
    }
    tb.activeQuest = {
      slotId: slot.slotId,
      theme: slot.theme,
      date: today,
      leg1Done: false,
      leg2Done: false,
      isBonusEgg: isTodayBoxClaimed(state) || Boolean(tb.slotMap[slot.slotId]),
    };
    return { ...tb.activeQuest };
  }

  function markQuestLegDone(state, leg) {
    const tb = ensureBoxState(state);
    const today = getTodayStr();
    if (!tb.activeQuest || !tb.activeQuest.slotId || tb.activeQuest.date !== today) {
      const rec = getRecommendedSlot(state);
      tb.activeQuest = {
        slotId: rec.slotId,
        theme: rec.theme,
        date: today,
        leg1Done: false,
        leg2Done: false,
        isBonusEgg: isTodayBoxClaimed(state) || Boolean(tb.slotMap[rec.slotId]),
      };
    }
    if (leg === 'leg1') tb.activeQuest.leg1Done = true;
    if (leg === 'leg2') tb.activeQuest.leg2Done = true;
    return { ...tb.activeQuest };
  }

  function clearActiveQuest(state) {
    const tb = ensureBoxState(state);
    tb.activeQuest = makeEmptyQuest();
  }

  function pickOne(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  /**
   * 按选定大地图点位开宝箱：
   * - 当天首开：从选定主题星云（如恐龙谷）抽 1 件未拥有宝物，原地安家到 slotMap[slotId]！
   *   若该区只剩最后 1 件（或满星/连胜/幸运触发），直接出该区 👑 皇冠隐藏款！
   * - 当天已领过新宝物：二刷仍可畅快开箱得幸运彩蛋 + 星星，但绝不污染空白地点（留给明天点亮）。
   */
  function openSlotChest(state, opts = {}) {
    const tb = ensureBoxState(state);
    const today = getTodayStr();
    const fullGold = Boolean(opts.fullGold);
    const streak = Number(opts.streak) || 0;
    const reqSlotId = opts.slotId || (tb.activeQuest && tb.activeQuest.slotId) || getRecommendedSlot(state).slotId;
    const slot = SLOT_BY_ID.get(reqSlotId) || getRecommendedSlot(state);
    const targetTheme = opts.theme || slot.theme;

    tb.rocketSlotId = slot.slotId;

    // 当天已领过新宝物 -> 幸运彩蛋模式（不占空位，不塞重复图鉴）
    if (tb.lastOpenDate === today) {
      const todayOwned = TREASURES.find((t) => tb.owned[t.id] && tb.owned[t.id].date === today);
      const item = todayOwned || getCompanion(state) || TREASURES[0];
      tb.activeQuest = makeEmptyQuest();
      return {
        item,
        meta: tb.owned[item.id] || { date: today, fullGold, shiny: item.rare, count: 1 },
        slotId: slot.slotId,
        theme: targetTheme,
        isNew: false,
        isShinyUpgrade: false,
        isTodayRepeat: true,
        zoneJustCompleted: false,
      };
    }

    const unownedAll = TREASURES.filter((t) => !tb.owned[t.id]);
    if (unownedAll.length > 0) {
      // 优先从孩子飞去的那片星云里抽未拥有的宝物
      const themeUnowned = unownedAll.filter((t) => t.theme === targetTheme);
      const candidateSet = themeUnowned.length > 0 ? themeUnowned : unownedAll;

      const unownedRares = candidateSet.filter((t) => t.rare);
      const unownedNormals = candidateSet.filter((t) => !t.rare);
      const isMilestone = [7, 14, 21, 30].includes(streak);
      const wantRare = unownedRares.length > 0 && (
        unownedNormals.length === 0 // 该区第 6 箱必出皇冠隐藏款！
        || fullGold
        || isMilestone
        || Math.random() < 0.18
      );

      let pool = wantRare ? unownedRares : unownedNormals;
      // 若走兜底全局抽取（非指定空主题），跨主题防连撞
      if (themeUnowned.length === 0) {
        const diffTheme = pool.filter((t) => t.theme !== tb.lastTheme);
        if (diffTheme.length > 0) pool = diffTheme;
      }

      const picked = pickOne(pool);
      const meta = { date: today, fullGold, shiny: Boolean(picked.rare), count: 1 };
      tb.owned[picked.id] = meta;
      tb.lastOpenDate = today;
      tb.lastTheme = picked.theme;
      if (!tb.companionId) tb.companionId = picked.id;

      // 原地安家：若目标点位还是空的，直接把新萌物安在孩子亲手点的坐标上！
      let placedSlotId = slot.slotId;
      if (tb.slotMap[placedSlotId]) {
        const fallbackFree = MAP_SLOTS.find((s) => s.theme === picked.theme && !tb.slotMap[s.slotId])
          || MAP_SLOTS.find((s) => !tb.slotMap[s.slotId]);
        if (fallbackFree) placedSlotId = fallbackFree.slotId;
      }
      tb.slotMap[placedSlotId] = picked.id;
      tb.rocketSlotId = placedSlotId;
      tb.activeQuest = makeEmptyQuest();

      const zp = getZoneProgress(state, picked.theme);
      return {
        item: picked,
        meta,
        slotId: placedSlotId,
        theme: picked.theme,
        isNew: true,
        isShinyUpgrade: false,
        isTodayRepeat: false,
        zoneJustCompleted: zp.complete,
      };
    }

    // 30 件全图鉴收集完毕后：触发随机闪耀进化！
    const nonShiny = TREASURES.filter((t) => tb.owned[t.id] && !tb.owned[t.id].shiny);
    const picked = nonShiny.length > 0 ? pickOne(nonShiny) : pickOne(TREASURES);
    const meta = tb.owned[picked.id] || { date: today, fullGold, shiny: true, count: 1 };
    meta.shiny = true;
    meta.count = (meta.count || 1) + 1;
    meta.date = today;
    tb.owned[picked.id] = meta;
    tb.lastOpenDate = today;
    tb.lastTheme = picked.theme;
    tb.activeQuest = makeEmptyQuest();

    return {
      item: picked,
      meta,
      slotId: slot.slotId,
      theme: picked.theme,
      isNew: false,
      isShinyUpgrade: true,
      isTodayRepeat: false,
      zoneJustCompleted: false,
    };
  }

  function openDailyChest(state, opts = {}) {
    return openSlotChest(state, opts);
  }

  function getThemeMeta(themeId) {
    return THEMES.find((t) => t.id === themeId) || THEMES[0];
  }

  global.TreasureVault = {
    THEMES,
    TREASURES,
    BY_ID,
    MAP_WORLD,
    MAP_ZONES,
    MAP_SLOTS,
    ZONE_BY_ID,
    SLOT_BY_ID,
    ensureBoxState,
    getOwnedList,
    getCompanion,
    setCompanion,
    isTodayBoxClaimed,
    getZoneProgress,
    getSlotOwner,
    getActiveQuest,
    getRecommendedSlot,
    getShakeClue,
    startOrResumeQuest,
    markQuestLegDone,
    clearActiveQuest,
    openSlotChest,
    openDailyChest,
    getThemeMeta,
  };
})(window);
