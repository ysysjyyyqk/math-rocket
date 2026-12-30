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
  let activeTtsAbort = null;

  function stopSpeaking() {
    if (activeTtsAbort) {
      try { activeTtsAbort.abort(); } catch { /* ignore */ }
      activeTtsAbort = null;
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
      window.speechSynthesis.speak(utter);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 中文语音朗读（优先使用后端 Gemini 温柔女老师原生 TTS 并自动缓存；离线或异常无缝回退浏览器本地朗读）
   */
  function speakZh(text, opts = {}) {
    const clean = String(text || '').trim();
    if (!clean) return false;
    stopSpeaking();

    const style = opts.style || 'read';
    const api = global.ApiClient;
    if (api && typeof api.isAiAvailable === 'function' && api.isAiAvailable() && opts.forceLocal !== true) {
      const controller = new AbortController();
      activeTtsAbort = controller;
      api.fetchAiTtsBlobUrl(clean, style, controller.signal)
        .then((blobUrl) => {
          if (controller.signal.aborted || !blobUrl) return;
          const audio = new Audio(blobUrl);
          activeTtsAudio = audio;
          audio.play().catch(() => {
            if (!controller.signal.aborted) speakLocalZh(clean);
          });
        })
        .catch(() => {
          if (!controller.signal.aborted) speakLocalZh(clean);
        });
      return true;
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
