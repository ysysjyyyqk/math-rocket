/* ==========================================================================
   api-client.js — 云端家庭同步、细粒度作答上报与举一反三诊断客户端
   （自动兼容离线/本地模式：当无后端或未登录家庭码时优雅降级不报错）
   ========================================================================== */

(function (global) {
  'use strict';

  const ACTIVE_STUDENT_KEY = 'math_rocket_active_student_v1';
  const FAMILY_CODE_CACHE_KEY = 'math_rocket_family_code_v1';

  let backendAvailable = false;
  let currentFamily = null;
  let activeStudentId = null;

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

  async function initCloud() {
    try {
      const h = await request('/api/health', { method: 'GET' });
      backendAvailable = Boolean(h && h.status === 'ok');
    } catch {
      backendAvailable = false;
      return { backendAvailable: false, family: null, activeStudent: null };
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
    const st = await request(`/api/students/${studentId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (currentFamily) {
      currentFamily.students = currentFamily.students.map((item) => (item.id === st.id ? st : item));
    }
    return st;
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
      }),
    });
  }

  async function logAttempt(studentId, attemptPayload) {
    return request(`/api/students/${studentId}/attempts`, {
      method: 'POST',
      body: JSON.stringify(attemptPayload),
    });
  }

  async function markFact(studentId, markPayload) {
    return request(`/api/students/${studentId}/facts/mark`, {
      method: 'POST',
      body: JSON.stringify(markPayload),
    });
  }

  async function logPaperCheckin(studentId, durationSec, dateStr) {
    return request(`/api/students/${studentId}/checkins/paper`, {
      method: 'POST',
      body: JSON.stringify({ duration_sec: durationSec, date_str: dateStr }),
    });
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

  global.ApiClient = {
    isBackendAvailable: () => backendAvailable,
    getFamily: () => currentFamily,
    getActiveStudent,
    setActiveStudentId: setCachedStudentId,
    initCloud,
    createFamily,
    joinFamily,
    logoutFamily,
    addStudent,
    updateStudent,
    setParentPin,
    verifyParentPin,
    fetchStudentState,
    syncLocalToCloud,
    logAttempt,
    markFact,
    logPaperCheckin,
    resetStats,
    fetchDiagnosis,
    fetchAdaptiveSet,
  };
})(window);
