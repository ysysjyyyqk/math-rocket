/* ==========================================================================
   reminder.js — 学习提醒、Web Audio 柔和音效、语音朗读、.ics 日历提醒导出
   ========================================================================== */

(function (global) {
  'use strict';

  let audioCtx = null;

  function ensureAudioCtx() {
    if (!audioCtx) {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (AudioContextCtor) {
        audioCtx = new AudioContextCtor();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  /**
   * 播放柔和的合成音效（无需任何外部音频文件）
   * @param {'tap'|'tap-back'|'correct'|'combo'|'wrong'|'match'|'celebrate'|'bell'} type
   * @param {boolean} enabled
   * @param {number} comboStreak 连击数（用于音高渐升正反馈）
   */
  function playSound(type, enabled = true, comboStreak = 1) {
    if (!enabled) return;
    const ctx = ensureAudioCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const playTone = (freq, start, duration, vol = 0.14, wave = 'sine') => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(vol, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    if (type === 'tap') {
      // 极轻触控确认音（类似柔和木琴水滴）
      playTone(540, now, 0.048, 0.055, 'sine');
    } else if (type === 'tap-back') {
      playTone(370, now, 0.052, 0.048, 'sine');
    } else if (type === 'correct') {
      // 随连击温柔升调（最多升 5 个半音，始终清脆悦耳）
      const semi = Math.min(Math.max(0, (comboStreak || 1) - 1), 5);
      const mult = Math.pow(2, semi / 12);
      playTone(587.33 * mult, now, 0.13, 0.12, 'triangle');
      playTone(880.0 * mult, now + 0.075, 0.21, 0.14, 'triangle');
    } else if (type === 'combo') {
      playTone(659.25, now, 0.11, 0.11, 'triangle');
      playTone(783.99, now + 0.065, 0.11, 0.12, 'triangle');
      playTone(1046.5, now + 0.13, 0.24, 0.14, 'triangle');
    } else if (type === 'match') {
      playTone(523.25, now, 0.12, 0.12, 'sine'); // C5
      playTone(659.25, now + 0.07, 0.12, 0.12, 'sine'); // E5
      playTone(783.99, now + 0.14, 0.22, 0.14, 'sine'); // G5
    } else if (type === 'wrong') {
      playTone(280, now, 0.14, 0.09, 'sine');
      playTone(240, now + 0.1, 0.18, 0.09, 'sine');
    } else if (type === 'celebrate') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => playTone(n, now + idx * 0.09, 0.28, 0.14, 'triangle'));
    } else if (type === 'launch') {
      // 火箭点火蓄力 + 冲天升空音效（清脆上升琶音 + 柔和火箭推进频扫）
      const notes = [392.0, 523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => playTone(n, now + idx * 0.075, 0.22, 0.13, 'triangle'));
      const sweep = ctx.createOscillator();
      const sGain = ctx.createGain();
      sweep.type = 'sine';
      sweep.frequency.setValueAtTime(160, now);
      sweep.frequency.exponentialRampToValueAtTime(760, now + 0.52);
      sGain.gain.setValueAtTime(0.001, now);
      sGain.gain.exponentialRampToValueAtTime(0.09, now + 0.12);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
      sweep.connect(sGain);
      sGain.connect(ctx.destination);
      sweep.start(now);
      sweep.stop(now + 0.58);
    } else if (type === 'bell') {
      playTone(880, now, 0.35, 0.14, 'sine');
      playTone(1174.66, now + 0.22, 0.45, 0.14, 'sine');
      playTone(880, now + 0.5, 0.5, 0.12, 'sine');
    }
  }

  // 构造真正合法的 50ms 静音 PCM WAV（400 帧 @ 8000Hz mono 16-bit），
  // 彻底解决 0 字节 WAV 在 iOS Safari 解码失败导致 <audio> 无法解锁的坑！
  let silentWavBlobUrl = '';
  function getSilentWavUrl() {
    if (silentWavBlobUrl) return silentWavBlobUrl;
    const sampleRate = 8000;
    const numSamples = 400; // 50ms
    const dataBytes = numSamples * 2;
    const buf = new ArrayBuffer(44 + dataBytes);
    const dv = new DataView(buf);
    const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i)); };
    writeStr(0, 'RIFF');
    dv.setUint32(4, 36 + dataBytes, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true); // PCM
    dv.setUint16(22, 1, true); // mono
    dv.setUint32(24, sampleRate, true);
    dv.setUint32(28, sampleRate * 2, true);
    dv.setUint16(32, 2, true);
    dv.setUint16(34, 16, true);
    writeStr(36, 'data');
    dv.setUint32(40, dataBytes, true);
    silentWavBlobUrl = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
    return silentWavBlobUrl;
  }

  let sharedTtsAudio = null;
  let sharedTtsUnlocked = false;
  let activeTtsBlobUrl = '';
  let activeTtsSource = null;
  let activeTtsAbort = null;
  let activeSpeakTriggerBtn = null;
  let activeSpeakOrigHtml = '';
  let activeSpeakSessionId = 0;

  function getToastHost() {
    // 模态 <dialog> 打开时其外部元素会被浏览器设为 inert（点不动），所以把语音胶囊搬进最上层的弹窗里，「停」才能点
    const open = Array.from(document.querySelectorAll('dialog[open]')).filter((d) => d.id !== 'ai-wait-overlay');
    return open.length ? open[open.length - 1] : document.body;
  }

  function showTtsToast(mode, text) {
    const toast = document.getElementById('tts-status-toast');
    const lbl = document.getElementById('tts-toast-label');
    if (!toast || !lbl) return;
    const isOpen = () => {
      try { return toast.matches(':popover-open'); } catch { return false; }
    };
    if (!mode) {
      toast.classList.remove('is-loading', 'is-playing');
      try {
        if (typeof toast.hidePopover === 'function' && isOpen()) toast.hidePopover();
      } catch { /* ignore */ }
      toast.hidden = true;
      return;
    }
    lbl.textContent = text || (mode === 'loading' ? '老师准备中…' : '老师朗读中…');
    toast.classList.toggle('is-loading', mode === 'loading');
    toast.classList.toggle('is-playing', mode === 'playing');
    const host = getToastHost();
    if (toast.parentElement !== host) {
      try {
        if (typeof toast.hidePopover === 'function' && isOpen()) toast.hidePopover();
      } catch { /* ignore */ }
      host.appendChild(toast);
    }
    toast.hidden = false;
    try {
      if (typeof toast.showPopover === 'function' && !isOpen()) toast.showPopover();
    } catch { /* ignore */ }
  }

  // 承载语音胶囊的弹窗关闭时，把胶囊搬回页面并继续显示（语音未停）
  document.addEventListener('close', (e) => {
    const toast = document.getElementById('tts-status-toast');
    if (!toast || !(e.target instanceof HTMLDialogElement) || !e.target.contains(toast)) return;
    const mode = toast.classList.contains('is-playing') ? 'playing' : (toast.classList.contains('is-loading') ? 'loading' : '');
    const label = document.getElementById('tts-toast-label')?.textContent || '';
    try {
      if (typeof toast.hidePopover === 'function' && toast.matches(':popover-open')) toast.hidePopover();
    } catch { /* ignore */ }
    document.body.appendChild(toast);
    if (mode) setTimeout(() => showTtsToast(mode, label), 0);
  }, true);

  const TTS_SPLIT_RE = /[^。！？!?；;\n]+[。！？!?；;\n]*/g;

  /** 按句切分（与后端 server/gemini_ai.py split_tts_chunks 保持一致）：首句短、先开口，后面的句子边播边生成 */
  function splitTtsChunks(text, minLen = 10, maxLen = 46) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 280);
    if (!clean) return [];
    const pieces = [];
    (clean.match(TTS_SPLIT_RE) || [clean]).forEach((raw) => {
      let seg = raw.trim();
      if (!seg) return;
      while (seg.length > maxLen) {
        let cut = Math.max(seg.lastIndexOf('，', maxLen - 1), seg.lastIndexOf(',', maxLen - 1));
        cut = cut >= minLen ? cut + 1 : maxLen;
        pieces.push(seg.slice(0, cut).trim());
        seg = seg.slice(cut).trim();
      }
      if (seg) pieces.push(seg);
    });
    const merged = [];
    pieces.forEach((p) => {
      const last = merged[merged.length - 1];
      if (last !== undefined && last.length < minLen && last.length + p.length <= maxLen) {
        merged[merged.length - 1] = last + p;
      } else {
        merged.push(p);
      }
    });
    if (merged.length >= 2 && merged[merged.length - 1].length < 4) {
      merged[merged.length - 2] += merged.pop();
    }
    return merged.length ? merged : [clean];
  }

  /** 静默预热一段话的全部句子语音（服务端并发去重 + 磁盘缓存，点「读题」时秒出声） */
  function prefetchSpeech(text, style = 'read', chunks = null) {
    const api = global.ApiClient;
    if (!api || typeof api.prefetchAiTts !== 'function' || !api.isAiAvailable()) return;
    const list = Array.isArray(chunks) && chunks.length ? chunks : splitTtsChunks(text);
    list.slice(0, 6).forEach((c) => api.prefetchAiTts(c, style));
  }

  function getSharedAudioEl() {
    if (!sharedTtsAudio) {
      let el = document.getElementById('math-rocket-tts-audio');
      if (!el) {
        el = document.createElement('audio');
        el.id = 'math-rocket-tts-audio';
        el.setAttribute('playsinline', '');
        el.setAttribute('webkit-playsinline', '');
        el.preload = 'auto';
        el.style.display = 'none';
        document.body.appendChild(el);
      }
      sharedTtsAudio = el;
    }
    return sharedTtsAudio;
  }

  function clearSpeakBtnState() {
    if (activeSpeakTriggerBtn) {
      activeSpeakTriggerBtn.classList.remove('is-speaking', 'is-loading-tts');
      if (activeSpeakOrigHtml) {
        activeSpeakTriggerBtn.innerHTML = activeSpeakOrigHtml;
      }
      activeSpeakTriggerBtn = null;
      activeSpeakOrigHtml = '';
    }
    showTtsToast(null);
  }

  function unlockAudioForMobile(forceAudioEl = true) {
    const ctx = ensureAudioCtx();
    try {
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      if (ctx) {
        const silentBuf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = silentBuf;
        src.connect(ctx.destination);
        src.start(0);
      }
    } catch {
      // ignore
    }

    // 仅在尚未解锁时，于真实用户点击手势内播放 50ms 合法静音 WAV 解锁持久 <audio>
    // （iPhone 侧边静音键打开时 Web Audio 会被静音，但已解锁的 <audio> 仍可大声播出！）
    if (forceAudioEl && !sharedTtsUnlocked) {
      try {
        const a = getSharedAudioEl();
        a.muted = false;
        a.volume = 1;
        a.src = getSilentWavUrl();
        const p = a.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            sharedTtsUnlocked = true;
          }).catch(() => {});
        } else {
          sharedTtsUnlocked = true;
        }
      } catch {
        // ignore
      }
    }
    return ctx;
  }

  // 首次触摸/点击页面时静默解锁移动端音频通道
  ['touchstart', 'pointerdown', 'click'].forEach((evt) => {
    window.addEventListener(evt, () => {
      if (!sharedTtsUnlocked) {
        unlockAudioForMobile(true);
      }
    }, { passive: true, once: true });
  });

  function stopSpeaking() {
    activeSpeakSessionId += 1;
    if (activeTtsAbort) {
      try { activeTtsAbort.abort(); } catch { /* ignore */ }
      activeTtsAbort = null;
    }
    if (activeTtsSource) {
      try { activeTtsSource.stop(0); } catch { /* ignore */ }
      activeTtsSource = null;
    }
    if (sharedTtsAudio) {
      try {
        sharedTtsAudio.onplaying = null;
        sharedTtsAudio.onended = null;
        sharedTtsAudio.onerror = null;
        sharedTtsAudio.pause();
      } catch { /* ignore */ }
    }
    if (activeTtsBlobUrl) {
      try { URL.revokeObjectURL(activeTtsBlobUrl); } catch { /* ignore */ }
      activeTtsBlobUrl = '';
    }
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
    }
    clearSpeakBtnState();
  }

  function speakLocalZh(text, sid) {
    if (!('speechSynthesis' in window)) {
      clearSpeakBtnState();
      return false;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'zh-CN';
      utter.rate = 0.92;
      utter.pitch = 1.05;
      const voices = window.speechSynthesis.getVoices();
      const zhVoice = voices.find((v) => v.lang && v.lang.toLowerCase().includes('zh'));
      if (zhVoice) utter.voice = zhVoice;
      utter.onstart = () => {
        if (sid !== activeSpeakSessionId) return;
        showTtsToast('playing', '老师正在朗读…');
      };
      utter.onend = () => {
        if (sid === activeSpeakSessionId) clearSpeakBtnState();
      };
      utter.onerror = () => {
        if (sid === activeSpeakSessionId) clearSpeakBtnState();
      };
      window.speechSynthesis.speak(utter);
      return true;
    } catch {
      clearSpeakBtnState();
      return false;
    }
  }

  function playArrayBufferViaWebAudio(ctx, arrBuf, onEnded) {
    return new Promise((resolve, reject) => {
      const done = (decoded) => {
        try {
          if (ctx.state === 'suspended') ctx.resume().catch(() => {});
          const src = ctx.createBufferSource();
          src.buffer = decoded;
          src.connect(ctx.destination);
          src.onended = () => {
            if (activeTtsSource === src) activeTtsSource = null;
            if (onEnded) onEnded();
          };
          activeTtsSource = src;
          src.start(0);
          resolve(true);
        } catch (err) {
          reject(err);
        }
      };
      const maybePromise = ctx.decodeAudioData(arrBuf.slice(0), done, reject);
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(reject);
      }
    });
  }

  /**
   * 中文语音朗读（iPhone/安卓终极防静音版）：
   * 1. 在点击手势同步栈内直接给持久化 <audio> 赋 GET /api/ai/tts?... 并立刻 .play()（0ms 同步拉流，iOS 100% 放行且不受静音键屏蔽！）
   * 2. 顶部同步浮现灵动声波动画胶囊（准备中 → 朗读中 → 结束自动收起）
   * 3. 任何异常自动降级到 Web Audio / 浏览器本地语音
   */
  function speakZh(text, opts = {}) {
    const clean = String(text || '').trim().slice(0, 280);
    if (!clean) return false;
    stopSpeaking();
    const sid = activeSpeakSessionId;

    const triggerBtn = opts.triggerEl || (document.activeElement && document.activeElement.tagName === 'BUTTON' ? document.activeElement : null);
    if (triggerBtn && !opts.silentBtn) {
      activeSpeakTriggerBtn = triggerBtn;
      activeSpeakOrigHtml = triggerBtn.innerHTML;
      triggerBtn.classList.add('is-loading-tts');
      triggerBtn.textContent = '⏳ 准备语音…';
    }

    const style = opts.style || 'read';
    const api = global.ApiClient;
    const aiReady = Boolean(api && typeof api.isAiAvailable === 'function' && api.isAiAvailable() && opts.forceLocal !== true);

    if (aiReady) {
      showTtsToast('loading', '老师准备中…');
      unlockAudioForMobile(false);

      // 按句分段：第 1 句一生成就开播，其余句子同时在服务器并行生成，大幅缩短“开口前”的等待
      const chunks = Array.isArray(opts.chunks) && opts.chunks.length ? opts.chunks.slice(0, 8) : splitTtsChunks(clean);
      const urlFor = (t) => `/api/ai/tts?text=${encodeURIComponent(t)}&style=${encodeURIComponent(style)}`;
      if (typeof api.prefetchAiTts === 'function') {
        chunks.slice(1).forEach((c) => api.prefetchAiTts(c, style));
      }

      const a = getSharedAudioEl();
      a.muted = false;
      a.volume = 1;
      let curIdx = 0;

      const onStarted = () => {
        if (sid !== activeSpeakSessionId) return;
        sharedTtsUnlocked = true;
        if (activeSpeakTriggerBtn === triggerBtn && triggerBtn) {
          triggerBtn.classList.remove('is-loading-tts');
          triggerBtn.classList.add('is-speaking');
          triggerBtn.textContent = '🔊 朗读中…';
        }
        showTtsToast('playing', chunks.length > 1 ? `老师朗读中 ${curIdx + 1}/${chunks.length}` : '老师朗读中…');
      };

      const fallbackFrom = (i) => {
        if (sid !== activeSpeakSessionId || i !== curIdx) return;
        speakLocalZh(chunks.slice(i).join(''), sid);
      };

      const playIdx = (i) => {
        if (sid !== activeSpeakSessionId) return;
        if (i >= chunks.length) {
          clearSpeakBtnState();
          return;
        }
        curIdx = i;
        if (i > 0) showTtsToast('loading', `准备下一句 ${i + 1}/${chunks.length}`);
        try {
          // 关键：首句在用户点击同步调用栈内立刻赋值 src 并 play()；后续句复用同一个已解锁的 <audio>
          a.src = urlFor(chunks[i]);
          const p = a.play();
          if (p && typeof p.catch === 'function') {
            p.catch((err) => {
              if (err && err.name === 'AbortError') return;
              fallbackFrom(i);
            });
          }
        } catch {
          fallbackFrom(i);
        }
      };

      a.onplaying = onStarted;
      a.onended = () => playIdx(curIdx + 1);
      a.onerror = () => fallbackFrom(curIdx);
      playIdx(0);
      return true;
    }

    if (activeSpeakTriggerBtn === triggerBtn && triggerBtn) {
      triggerBtn.classList.remove('is-loading-tts');
      triggerBtn.classList.add('is-speaking');
      triggerBtn.textContent = '🔊 朗读中…';
    }
    showTtsToast('playing', '正在朗读题目…');
    return speakLocalZh(clean, sid);
  }

  /**
   * 请求并检查浏览器桌面通知权限
   */
  function getNotificationStatus() {
    if (!('Notification' in window)) return 'unsupported';
    return Notification.permission; // 'default' | 'granted' | 'denied'
  }

  async function requestNotificationPermission() {
    if (!('Notification' in window)) return 'unsupported';
    try {
      return await Notification.requestPermission();
    } catch {
      return 'denied';
    }
  }

  function showBrowserNotification(title, body) {
    if (!('Notification' in window) || Notification.permission !== 'granted') {
      return false;
    }
    try {
      const n = new Notification(title, {
        body,
        tag: 'math-rocket-daily-reminder',
      });
      n.onclick = () => {
        window.focus();
        n.close();
      };
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 导出标准 .ics 重复日历提醒文件
   * 双击可导入 macOS 日历 / iPhone 日历，即使关闭网页也能准时提醒
   */
  function downloadICSReminder(reminderConfig) {
    const [hh, mm] = (reminderConfig.time || '19:00').split(':').map((x) => Number(x) || 0);
    const days = Array.isArray(reminderConfig.days) && reminderConfig.days.length > 0
      ? reminderConfig.days
      : [0, 1, 2, 3, 4, 5, 6];
    const message = (reminderConfig.message || '宝贝，今天的5分钟口算小飞船起飞啦！').replace(/\r?\n/g, ' ');

    const dayMap = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
    const byDay = days.map((d) => dayMap[d]).filter(Boolean).join(',');

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const dtStart = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}T${pad(hh)}${pad(mm)}00`;
    const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm + 10);
    const dtEnd = `${endDate.getFullYear()}${pad(endDate.getMonth() + 1)}${pad(endDate.getDate())}T${pad(endDate.getHours())}${pad(endDate.getMinutes())}00`;
    const dtStamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;

    const icsLines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//MathRocket//Elementary Math Trainer//ZH',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:math-rocket-daily-${Date.now()}@local`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${byDay}`,
      'SUMMARY:小学数学每日5分钟打卡（数学小飞船）',
      `DESCRIPTION:${message}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${message}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
    ];

    const blob = new Blob([icsLines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '小学口算每日提醒.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /**
   * 后台定时检查器（每 20 秒检查一次是否到达今日设定提醒时间）
   */
  function startReminderWatcher(getState, saveState, onTriggerBanner) {
    const check = () => {
      const state = getState();
      const cfg = state.reminder;
      if (!cfg || !cfg.enabled) return;

      const now = new Date();
      const dayOfWeek = now.getDay();
      if (!cfg.days.includes(dayOfWeek)) return;

      const todayKey = global.MathEngine.getTodayStr(now);
      if (cfg.lastNotifiedDate === todayKey) return;

      const [targetH, targetM] = (cfg.time || '19:00').split(':').map(Number);
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const targetMins = targetH * 60 + targetM;

      // 到达目标时间（或错过在 60 分钟以内且今日尚未打卡）即触发提醒
      if (nowMins >= targetMins && nowMins <= targetMins + 60) {
        const todayLog = state.checkins && state.checkins[todayKey];
        if (todayLog && (todayLog.onlineCount >= 5 || todayLog.printedCount >= 1)) {
          return;
        }
        cfg.lastNotifiedDate = todayKey;
        saveState(state);
        playSound('bell', state.soundEnabled);
        showBrowserNotification('🚀 口算小飞船时间到啦！', cfg.message);
        if (typeof onTriggerBanner === 'function') {
          onTriggerBanner(cfg.message);
        }
      }
    };

    check();
    return setInterval(check, 20000);
  }

  global.ReminderKit = {
    playSound,
    speakZh,
    prefetchSpeech,
    splitTtsChunks,
    stopSpeaking,
    unlockAudio: unlockAudioForMobile,
    getNotificationStatus,
    requestNotificationPermission,
    showBrowserNotification,
    downloadICSReminder,
    startReminderWatcher,
  };
})(window);
