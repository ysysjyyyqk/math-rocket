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
    } else if (type === 'bell') {
      playTone(880, now, 0.35, 0.14, 'sine');
      playTone(1174.66, now + 0.22, 0.45, 0.14, 'sine');
      playTone(880, now + 0.5, 0.5, 0.12, 'sine');
    }
  }

  let activeTtsAudio = null;
  let activeTtsSource = null;
  let activeTtsAbort = null;
  let activeSpeakTriggerBtn = null;

  function clearSpeakBtnState() {
    if (activeSpeakTriggerBtn) {
      activeSpeakTriggerBtn.classList.remove('is-speaking', 'is-loading-tts');
      activeSpeakTriggerBtn = null;
    }
  }

  function unlockAudioForMobile() {
    const ctx = ensureAudioCtx();
    if (!ctx) return null;
    try {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      // 在用户点击的同步调用栈内播放 1 帧静音缓冲，彻底解锁 iOS Safari / 移动端 Chrome 异步播放权限
      const silentBuf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silentBuf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }
    return ctx;
  }

  // 首次触摸/点击页面时静默解锁移动端 Web Audio，确保自动读题也能出声
  ['touchstart', 'pointerdown', 'click'].forEach((evt) => {
    window.addEventListener(evt, () => {
      if (!audioCtx || audioCtx.state === 'suspended') {
        unlockAudioForMobile();
      }
    }, { passive: true, once: true });
  });

  function stopSpeaking() {
    if (activeTtsAbort) {
      try { activeTtsAbort.abort(); } catch { /* ignore */ }
      activeTtsAbort = null;
    }
    if (activeTtsSource) {
      try { activeTtsSource.stop(0); } catch { /* ignore */ }
      activeTtsSource = null;
    }
    if (activeTtsAudio) {
      try {
        activeTtsAudio.pause();
        activeTtsAudio.currentTime = 0;
      } catch { /* ignore */ }
      activeTtsAudio = null;
    }
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
    }
    clearSpeakBtnState();
  }

  function speakLocalZh(text) {
    if (!('speechSynthesis' in window)) return false;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'zh-CN';
      utter.rate = 0.92;
      utter.pitch = 1.05;
      const voices = window.speechSynthesis.getVoices();
      const zhVoice = voices.find((v) => v.lang && v.lang.toLowerCase().includes('zh'));
      if (zhVoice) utter.voice = zhVoice;
      utter.onend = clearSpeakBtnState;
      utter.onerror = clearSpeakBtnState;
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
      // 兼容 Safari 回调式与现代 Promise 式 decodeAudioData
      const maybePromise = ctx.decodeAudioData(arrBuf.slice(0), done, reject);
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(reject);
      }
    });
  }

  /**
   * 中文语音朗读（手机端防静音：同步解锁 Web Audio → 优先极速 Gemini 女老师原生 TTS 并本地缓存 → 异常无缝回退浏览器语音）
   */
  function speakZh(text, opts = {}) {
    const clean = String(text || '').trim();
    if (!clean) return false;
    stopSpeaking();

    const triggerBtn = opts.triggerEl || (document.activeElement && document.activeElement.tagName === 'BUTTON' ? document.activeElement : null);
    if (triggerBtn) {
      activeSpeakTriggerBtn = triggerBtn;
      triggerBtn.classList.add('is-loading-tts');
    }

    // 必须在点击同步栈内立刻解锁 Web Audio，避免等待网络返回后被 iOS/Android 浏览器拦截静音！
    const ctx = unlockAudioForMobile();

    const style = opts.style || 'read';
    const api = global.ApiClient;
    if (api && typeof api.isAiAvailable === 'function' && api.isAiAvailable() && typeof api.fetchAiTtsArrayBuffer === 'function' && opts.forceLocal !== true) {
      const controller = new AbortController();
      activeTtsAbort = controller;
      const timeoutId = setTimeout(() => {
        if (!controller.signal.aborted) controller.abort();
      }, 9500);

      api.fetchAiTtsArrayBuffer(clean, style, controller.signal)
        .then(async (arrBuf) => {
          clearTimeout(timeoutId);
          if (controller.signal.aborted || !arrBuf) return;
          if (triggerBtn) {
            triggerBtn.classList.remove('is-loading-tts');
            triggerBtn.classList.add('is-speaking');
          }
          if (ctx) {
            try {
              await playArrayBufferViaWebAudio(ctx, arrBuf, clearSpeakBtnState);
              return;
            } catch {
              // WebAudio 解码失败则降级 HTMLAudio
            }
          }
          const blobUrl = URL.createObjectURL(new Blob([arrBuf], { type: 'audio/wav' }));
          const audio = new Audio(blobUrl);
          activeTtsAudio = audio;
          audio.onended = () => {
            URL.revokeObjectURL(blobUrl);
            clearSpeakBtnState();
          };
          audio.play().catch(() => {
            URL.revokeObjectURL(blobUrl);
            if (!controller.signal.aborted) speakLocalZh(clean);
          });
        })
        .catch(() => {
          clearTimeout(timeoutId);
          if (triggerBtn) triggerBtn.classList.remove('is-loading-tts');
          if (!controller.signal.aborted) speakLocalZh(clean);
        });
      return true;
    }

    if (triggerBtn) {
      triggerBtn.classList.remove('is-loading-tts');
      triggerBtn.classList.add('is-speaking');
    }
    return speakLocalZh(clean);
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
    getNotificationStatus,
    requestNotificationPermission,
    showBrowserNotification,
    downloadICSReminder,
    startReminderWatcher,
  };
})(window);
