/* ==========================================================================
   api-client.js — 云端家庭同步、细粒度作答上报、纸质卷档案与弱网离线补传队列
   （自动兼容离线/本地模式：断网记录暂存待传队列，恢复网络自动补发绝不丢题）
   ========================================================================== */

(function (global) {
  'use strict';

  const ACTIVE_STUDENT_KEY = 'math_rocket_active_student_v1';
  const FAMILY_CODE_CACHE_KEY = 'math_rocket_family_code_v1';
  const PENDING_QUEUE_KEY = 'math_rocket_pending_queue_v1';

  let backendAvailable = false;
  let aiEnabled = false;
  let currentFamily = null;
  let activeStudentId = null;
  let flushing = false;

  function getCachedFamilyCode() {
    try {
      return localStorage.getItem(FAMILY_CODE_CACHE_KEY) || '';
    } catch {
      return '';
    }
  }

  function setCachedFamilyCode(code) {
    try {
      if (code) localStorage.setItem(FAMILY_CODE_CACHE_KEY, code);
      else localStorage.removeItem(FAMILY_CODE_CACHE_KEY);
    } catch {
      // ignore
    }
  }

  function getCachedStudentId() {
    try {
      const v = localStorage.getItem(ACTIVE_STUDENT_KEY);
      return v ? Number(v) : null;
    } catch {
      return null;
    }
  }

  function setCachedStudentId(id) {
    activeStudentId = id;
    try {
      if (id) localStorage.setItem(ACTIVE_STUDENT_KEY, String(id));
      else localStorage.removeItem(ACTIVE_STUDENT_KEY);
    } catch {
      // ignore
    }
  }

  function loadPendingQueue() {
    try {
      const raw = localStorage.getItem(PENDING_QUEUE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function savePendingQueue(queue) {
    try {
      localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify((queue || []).slice(-300)));
    } catch {
      // ignore
    }
  }

  function enqueuePending(path, method, bodyObj) {
    const q = loadPendingQueue();
    // 对同类 prefs 更新做合并去重，避免队列膨胀
    if (method === 'PATCH' && path.startsWith('/api/students/') && bodyObj && bodyObj.prefs) {
      const existing = q.find((item) => item.method === 'PATCH' && item.path === path && item.body && item.body.prefs);
      if (existing) {
        existing.body = { ...existing.body, ...bodyObj, prefs: { ...existing.body.prefs, ...bodyObj.prefs } };
        savePendingQueue(q);
        return;
      }
    }
    q.push({ path, method, body: bodyObj, ts: Date.now() });
    savePendingQueue(q);
  }

  async function request(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    const cachedCode = getCachedFamilyCode();
    if (cachedCode && !headers['X-Family-Code']) {
      headers['X-Family-Code'] = cachedCode;
    }

    const res = await fetch(path, {
      credentials: 'same-origin',
      ...options,
      headers,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.detail || `请求失败 (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  /**
   * 尝试发送并在网络中断时自动落入离线补传队列
   */
  async function requestWithQueue(path, method, bodyObj) {
    try {
      const res = await request(path, {
        method,
        body: JSON.stringify(bodyObj),
      });
      backendAvailable = true;
      // 顺手触发历史待传队列补发
      if (loadPendingQueue().length > 0) {
        flushPendingQueue().catch(() => {});
      }
      return res;
    } catch (err) {
      // 仅在网络故障或 5xx 时入队；4xx 客户端错误不无限重试
      if (!err || !err.status || err.status >= 500) {
        enqueuePending(path, method, bodyObj);
      }
      throw err;
    }
  }

  async function flushPendingQueue() {
    if (flushing) return { flushed: 0, remaining: loadPendingQueue().length };
    const queue = loadPendingQueue();
    if (queue.length === 0 || !getCachedFamilyCode()) {
      return { flushed: 0, remaining: queue.length };
    }
    flushing = true;
    let flushed = 0;
    const remaining = [];
    try {
      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];
        try {
          await request(item.path, {
            method: item.method || 'POST',
            body: JSON.stringify(item.body || {}),
          });
          flushed += 1;
        } catch (err) {
          if (err && err.status && err.status >= 400 && err.status < 500) {
            // 跳过不可恢复的 4xx 条目
            continue;
          }
          remaining.push(...queue.slice(i));
          break;
        }
      }
      savePendingQueue(remaining);
    } finally {
      flushing = false;
    }
    return { flushed, remaining: remaining.length };
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      flushPendingQueue().catch(() => {});
    });
  }

  async function initCloud() {
    try {
      const h = await request('/api/health', { method: 'GET' });
      backendAvailable = Boolean(h && h.status === 'ok');
      aiEnabled = Boolean(h && h.ai_enabled);
    } catch {
      backendAvailable = false;
      aiEnabled = false;
      return { backendAvailable: false, aiEnabled: false, family: null, activeStudent: null };
    }

    try {
      const res = await request('/api/family/me', { method: 'GET' });
      const fam = res && res.authenticated ? (res.family || res) : null;
      if (!fam || !fam.family_code) {
        currentFamily = null;
        return { backendAvailable: true, family: null, activeStudent: null };
      }
      currentFamily = fam;
      setCachedFamilyCode(fam.family_code);
      const savedId = getCachedStudentId();
      const matched = fam.students.find((s) => s.id === savedId) || fam.students[0] || null;
      setCachedStudentId(matched ? matched.id : null);
      await flushPendingQueue().catch(() => {});
      return { backendAvailable: true, family: fam, activeStudent: matched };
    } catch {
      currentFamily = null;
      return { backendAvailable: true, family: null, activeStudent: null };
    }
  }

  function getActiveStudent() {
    if (!currentFamily || !currentFamily.students.length) return null;
    return currentFamily.students.find((s) => s.id === activeStudentId) || currentFamily.students[0];
  }

  async function createFamily(payload) {
    const fam = await request('/api/family/create', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    currentFamily = fam;
    setCachedFamilyCode(fam.family_code);
    const first = fam.students[0] || null;
    setCachedStudentId(first ? first.id : null);
    return { family: fam, activeStudent: first };
  }

  async function joinFamily(familyCode) {
    const fam = await request('/api/family/join', {
      method: 'POST',
      body: JSON.stringify({ family_code: familyCode }),
    });
    currentFamily = fam;
    setCachedFamilyCode(fam.family_code);
    const first = fam.students[0] || null;
    setCachedStudentId(first ? first.id : null);
    return { family: fam, activeStudent: first };
  }

  async function logoutFamily() {
    try {
      await request('/api/family/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    currentFamily = null;
    setCachedFamilyCode('');
    setCachedStudentId(null);
  }

  async function addStudent(payload) {
    const st = await request('/api/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (currentFamily) {
      currentFamily.students.push(st);
    }
    setCachedStudentId(st.id);
    return st;
  }

  async function updateStudent(studentId, payload) {
    const st = await requestWithQueue(`/api/students/${studentId}`, 'PATCH', payload);
    if (currentFamily && st && st.id) {
      currentFamily.students = currentFamily.students.map((item) => (item.id === st.id ? st : item));
    }
    return st;
  }

  async function syncStudentPrefs(studentId, prefs) {
    return updateStudent(studentId, { prefs });
  }

  async function setParentPin(oldPin, newPin) {
    const res = await request('/api/family/set-pin', {
      method: 'POST',
      body: JSON.stringify({ old_pin: oldPin, new_pin: newPin }),
    });
    if (currentFamily) {
      currentFamily.has_parent_pin = Boolean(res.has_parent_pin);
    }
    return res;
  }

  async function verifyParentPin(pin) {
    const res = await request('/api/family/verify-pin', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    });
    return Boolean(res.valid);
  }

  async function fetchStudentState(studentId) {
    return request(`/api/students/${studentId}/state`, { method: 'GET' });
  }

  async function syncLocalToCloud(studentId, localState) {
    return request(`/api/students/${studentId}/sync-local`, {
      method: 'POST',
      body: JSON.stringify({
        stats: localState.stats || {},
        checkins: localState.checkins || {},
        prefs: {
          learnedSecrets: localState.learnedSecrets || [],
          bestRoundSec: localState.bestRoundSec || {},
          totalGoldStars: localState.totalGoldStars || 0,
          lastStage: localState.lastStage || 'carry20',
          activeShip: localState.activeShip || '🚀',
          lastWarmupDate: localState.lastWarmupDate || '',
          shieldUsedDates: localState.shieldUsedDates || [],
          showQuizTimer: Boolean(localState.showQuizTimer),
          verticalMode: Boolean(localState.verticalMode),
          compStats: localState.compStats || {},
          treasureBox: localState.treasureBox || {},
          secretPractice: localState.secretPractice || {},
        },
        paper_sheets: (localState.paperSheets || []).slice(0, 20),
        daily_missions: (localState.dailyMissions || []).slice(0, 40),
      }),
    });
  }

  async function logAttempt(studentId, attemptPayload) {
    return requestWithQueue(`/api/students/${studentId}/attempts`, 'POST', attemptPayload);
  }

  async function logCompAttempt(studentId, compPayload) {
    return requestWithQueue(`/api/students/${studentId}/comp-attempts`, 'POST', compPayload);
  }

  async function markFact(studentId, markPayload) {
    return requestWithQueue(`/api/students/${studentId}/facts/mark`, 'POST', markPayload);
  }

  async function logPaperCheckin(studentId, durationSec, dateStr) {
    return requestWithQueue(`/api/students/${studentId}/checkins/paper`, 'POST', {
      duration_sec: durationSec,
      date_str: dateStr,
    });
  }

  async function savePaperSheets(studentId, sheets) {
    return requestWithQueue(`/api/students/${studentId}/paper-sheets`, 'POST', { sheets });
  }

  async function fetchPaperSheets(studentId) {
    return request(`/api/students/${studentId}/paper-sheets`, { method: 'GET' });
  }

  async function saveDailyMission(studentId, missionPayload) {
    return requestWithQueue(`/api/students/${studentId}/daily-missions`, 'POST', missionPayload);
  }

  async function fetchDailyMissions(studentId) {
    return request(`/api/students/${studentId}/daily-missions`, { method: 'GET' });
  }

  async function reviewPaperSheet(studentId, seedCode, payload) {
    return requestWithQueue(
      `/api/students/${studentId}/paper-sheets/${encodeURIComponent(seedCode)}/review`,
      'POST',
      payload
    );
  }

  async function resetStats(studentId, pin = '') {
    return request(`/api/students/${studentId}/stats/reset`, {
      method: 'POST',
      body: JSON.stringify({ pin }),
    });
  }

  async function fetchDiagnosis(studentId) {
    return request(`/api/students/${studentId}/diagnosis`, { method: 'GET' });
  }

  async function fetchAdaptiveSet(studentId, count = 18, includeBorrow = true) {
    const q = new URLSearchParams({
      count: String(count),
      include_borrow: includeBorrow ? 'true' : 'false',
    });
    return request(`/api/students/${studentId}/adaptive-set?${q.toString()}`, { method: 'GET' });
  }

  /* ==================== Google Gemini AI 助教接口 ==================== */

  const ttsBufferCache = new Map();
  const MAX_TTS_CLIENT_CACHE = 48;

  async function fetchAiTtsArrayBuffer(text, style = 'read', signal = undefined) {
    const clean = String(text || '').trim().slice(0, 280);
    if (!clean || !aiEnabled) return null;
    const key = `${style}|${clean}`;
    if (ttsBufferCache.has(key)) {
      return ttsBufferCache.get(key).slice(0);
    }

    const res = await fetch('/api/ai/tts', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: clean, style }),
      signal,
    });
    if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
    const arrBuf = await res.arrayBuffer();
    if (!arrBuf || arrBuf.byteLength < 64) throw new Error('TTS 音频为空');

    ttsBufferCache.set(key, arrBuf.slice(0));
    if (ttsBufferCache.size > MAX_TTS_CLIENT_CACHE) {
      const oldestKey = ttsBufferCache.keys().next().value;
      ttsBufferCache.delete(oldestKey);
    }
    return arrBuf;
  }

  const prefetchedTtsUrls = new Set();

  function prefetchAiTts(text, style = 'read') {
    const clean = String(text || '').trim().slice(0, 280);
    if (!clean || !aiEnabled) return;
    const url = `/api/ai/tts?text=${encodeURIComponent(clean)}&style=${encodeURIComponent(style)}`;
    if (prefetchedTtsUrls.has(url)) return;
    prefetchedTtsUrls.add(url);
    if (prefetchedTtsUrls.size > 60) prefetchedTtsUrls.clear();
    // 预热与 <audio src> 完全一致的 GET 路径，同时命中服务端磁盘缓存 + 浏览器 HTTP 缓存
    fetch(url, { credentials: 'same-origin' }).catch(() => {});
  }

  async function askAiTutor(payload) {
    return request('/api/ai/tutor', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async function askAiVoiceQA(payload) {
    return request('/api/ai/voice-qa', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async function scanExamPhoto(payload) {
    return request('/api/ai/scan-mistake', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async function fetchAiWeeklyAdvice(payload) {
    return request('/api/ai/weekly-advice', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async function askParentCopilot(payload) {
    return request('/api/ai/parent-copilot', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  global.ApiClient = {
    isBackendAvailable: () => backendAvailable,
    isAiAvailable: () => backendAvailable && aiEnabled,
    getFamily: () => currentFamily,
    getActiveStudent,
    setActiveStudentId: setCachedStudentId,
    getPendingCount: () => loadPendingQueue().length,
    flushPendingQueue,
    initCloud,
    createFamily,
    joinFamily,
    logoutFamily,
    addStudent,
    updateStudent,
    syncStudentPrefs,
    setParentPin,
    verifyParentPin,
    fetchStudentState,
    syncLocalToCloud,
    logAttempt,
    logCompAttempt,
    markFact,
    logPaperCheckin,
    savePaperSheets,
    fetchPaperSheets,
    saveDailyMission,
    fetchDailyMissions,
    reviewPaperSheet,
    resetStats,
    fetchDiagnosis,
    fetchAdaptiveSet,
    fetchAiTtsArrayBuffer,
    prefetchAiTts,
    askAiTutor,
    askAiVoiceQA,
    scanExamPhoto,
    fetchAiWeeklyAdvice,
    askParentCopilot,
  };
})(window);
