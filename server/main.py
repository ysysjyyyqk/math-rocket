"""
main.py — 算术小飞船 FastAPI 后端：家庭同步、孩子档案、细粒度作答采集、薄弱诊断与举一反三组卷
"""

from __future__ import annotations

import datetime
import json
import re
import time
from typing import Any

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from server.adaptive import (
    COMP_KIND_CATALOG,
    build_diagnosis_report,
    classify_mastery_status,
    compute_comp_mastery_update,
    compute_mastery_update,
    extract_skill_tags,
    extract_sub_skill,
    generate_adaptive_set,
)
from server.db import (
    db_session,
    generate_family_code,
    hash_pin,
    init_db,
    verify_pin,
)
from server.gemini_ai import (
    answer_kid_voice_qa,
    audio_mime_for,
    check_rate_limit,
    generate_kid_tutor,
    generate_weekly_parent_advice,
    get_ai_status,
    is_ai_enabled,
    run_parent_copilot,
    scan_exam_photo,
    synthesize_teacher_tts,
)

app = FastAPI(title="Math Rocket API", version="1.0.0")

COOKIE_NAME = "math_rocket_family"
ALLOWED_AVATARS = {"🚀", "🐱", "🐶", "🐼", "🦊", "🐰", "🦁", "🐸", "🦄", "🌟"}
ALLOWED_THEMES = {"sky", "meadow", "space"}


@app.on_event("startup")
def on_startup() -> None:
    init_db()


# ==================== 请求模型 ====================

class CreateFamilyReq(BaseModel):
    child_name: str = Field(default="小飞船", max_length=20)
    avatar: str = Field(default="🚀", max_length=8)
    grade: str = Field(default="一年级", max_length=16)
    parent_pin: str = Field(default="", max_length=8)
    custom_code: str = Field(default="", max_length=16)


class JoinFamilyReq(BaseModel):
    family_code: str = Field(..., min_length=4, max_length=16)


class SetPinReq(BaseModel):
    old_pin: str = Field(default="", max_length=8)
    new_pin: str = Field(default="", max_length=8)


class VerifyPinReq(BaseModel):
    pin: str = Field(default="", max_length=8)


class StudentCreateReq(BaseModel):
    name: str = Field(..., min_length=1, max_length=20)
    avatar: str = Field(default="🚀", max_length=8)
    grade: str = Field(default="一年级", max_length=16)


class StudentUpdateReq(BaseModel):
    name: str | None = Field(default=None, max_length=20)
    avatar: str | None = Field(default=None, max_length=8)
    grade: str | None = Field(default=None, max_length=16)
    kid_theme: str | None = Field(default=None, max_length=16)
    sound_enabled: bool | None = None
    prefs: dict[str, Any] | None = None


class PaperSheetItem(BaseModel):
    seed_code: str = Field(..., min_length=1, max_length=24)
    title: str = Field(..., min_length=1, max_length=120)
    stage: str = Field(default="carry20", max_length=24)
    date_str: str = Field(default="", max_length=24)
    problems: list[dict[str, Any]] = Field(default_factory=list)


class PaperSheetsBatchReq(BaseModel):
    sheets: list[PaperSheetItem] = Field(default_factory=list)


class PaperReviewReq(BaseModel):
    wrong_ids: list[str] = Field(default_factory=list)
    slow_ids: list[str] = Field(default_factory=list)
    duration_sec: int | None = Field(default=None, ge=0, le=7200)
    date_str: str = Field(default="", max_length=16)


class AttemptReq(BaseModel):
    fact_id: str = Field(..., min_length=2, max_length=48)
    a: int
    b: int
    op: str = Field(..., pattern=r"^([+-]{1,2}|cmp)$")
    ans: int
    kind: str = Field(default="normal", max_length=24)
    stage: str = Field(default="carry20", max_length=24)
    is_correct: bool
    first_key_ms: int = Field(default=0, ge=0, le=180000)
    total_ms: int = Field(default=0, ge=0, le=300000)
    coach_dwell_ms: int = Field(default=0, ge=0, le=300000)
    backspace_count: int = Field(default=0, ge=0, le=50)
    hint_level: int = Field(default=0, ge=0, le=3)
    nudge_triggered: bool = False
    op_flipped: bool = False
    input_mode: str = Field(default="horiz", max_length=16)
    vert_mark_used: bool = False
    revealed_answer: bool = False
    session_id: str = Field(default="", max_length=32)
    q_index: int = Field(default=0, ge=0, le=200)
    wrong_inputs: list[int | str] = Field(default_factory=list)
    source: str = Field(default="online", max_length=20)
    date_str: str = Field(default="", max_length=16)


class CompAttemptReq(BaseModel):
    module: str = Field(..., pattern=r"^(num|space|logic|apply)$")
    kind_key: str = Field(..., min_length=2, max_length=40)
    sub_mode: str = Field(default="", max_length=32)
    difficulty: str = Field(default="standard", max_length=16)
    is_correct: bool
    wrong_count: int = Field(default=0, ge=0, le=20)
    wrong_labels: list[str] = Field(default_factory=list)
    first_action_ms: int = Field(default=0, ge=0, le=300000)
    total_ms: int = Field(default=0, ge=0, le=600000)
    coach_dwell_ms: int = Field(default=0, ge=0, le=600000)
    help_tier: int = Field(default=0, ge=0, le=3)
    proactive_help: bool = False
    revealed_answer: bool = False
    speak_count: int = Field(default=0, ge=0, le=30)
    auto_speak: bool = False
    exploded_cube: bool = False
    is_followup: bool = False
    source: str = Field(default="practice", max_length=24)
    session_id: str = Field(default="", max_length=32)
    q_index: int = Field(default=0, ge=0, le=100)
    date_str: str = Field(default="", max_length=16)


class ManualMarkReq(BaseModel):
    fact_id: str = Field(..., min_length=2, max_length=48)
    a: int
    b: int
    op: str = Field(..., pattern=r"^([+-]{1,2}|cmp)$")
    ans: int
    kind: str = Field(default="normal", max_length=24)
    manual_mark: str = Field(default="", pattern=r"^(|weak|mastered)$")


class PaperCheckinReq(BaseModel):
    duration_sec: int | None = Field(default=None, ge=0, le=7200)
    date_str: str = Field(default="", max_length=16)


class ResetStatsReq(BaseModel):
    pin: str = Field(default="", max_length=8)


class SyncLocalReq(BaseModel):
    stats: dict[str, Any] = Field(default_factory=dict)
    checkins: dict[str, Any] = Field(default_factory=dict)
    prefs: dict[str, Any] = Field(default_factory=dict)
    paper_sheets: list[dict[str, Any]] = Field(default_factory=list)
    daily_missions: list[dict[str, Any]] = Field(default_factory=list)


class DailyMissionReq(BaseModel):
    id: str = Field(..., min_length=2, max_length=48)
    dateStr: str = Field(default="", max_length=16)
    status: str = Field(default="completed", max_length=20)
    stage: str = Field(default="carry20", max_length=24)
    stageName: str = Field(default="", max_length=48)
    themeName: str = Field(default="", max_length=48)
    treasureName: str = Field(default="", max_length=48)
    startedAt: int = Field(default=0, ge=0)
    completedAt: int = Field(default=0, ge=0)
    completedCount: int = Field(default=0, ge=0, le=200)
    totalCount: int = Field(default=0, ge=0, le=200)
    correctCount: int = Field(default=0, ge=0, le=200)
    wrongCount: int = Field(default=0, ge=0, le=200)
    errorRatePct: int = Field(default=0, ge=0, le=100)
    accuracyPct: int = Field(default=0, ge=0, le=100)
    hintCount: int = Field(default=0, ge=0, le=200)
    revealCount: int = Field(default=0, ge=0, le=200)
    avgSecPerQ: float = Field(default=0.0, ge=0.0, le=600.0)
    totalDurationSec: int = Field(default=0, ge=0, le=7200)
    leg1: dict[str, Any] | None = None
    leg2: dict[str, Any] | None = None


class AiTtsReq(BaseModel):
    text: str = Field(..., min_length=1, max_length=280)
    style: str = Field(default="read", max_length=16)


class AiTutorReq(BaseModel):
    mode: str = Field(default="story", max_length=16)
    theme: str = Field(default="lego", max_length=16)
    module: str = Field(default="space", max_length=16)
    kind_key: str = Field(default="cubeCount", max_length=32)
    prompt: str = Field(..., min_length=2, max_length=400)
    correct_answer: str = Field(default="", max_length=160)
    coach_text: str = Field(default="", max_length=400)
    wrong_answer: str = Field(default="", max_length=120)


class AiVoiceQaReq(BaseModel):
    audio_b64: str = Field(..., min_length=16, max_length=4_000_000)
    mime_type: str = Field(default="audio/webm", max_length=32)
    prompt: str = Field(..., min_length=2, max_length=400)
    correct_answer: str = Field(default="", max_length=160)
    coach_text: str = Field(default="", max_length=400)


class AiScanMistakeReq(BaseModel):
    image_b64: str = Field(..., min_length=32, max_length=5_500_000)
    mime_type: str = Field(default="image/jpeg", max_length=32)
    mode: str = Field(default="mistakes", max_length=20)


class AiWeeklyAdviceReq(BaseModel):
    child_name: str = Field(default="小朋友", max_length=24)
    total_attempts: int = Field(default=0, ge=0)
    accuracy_pct: int | None = Field(default=None)
    weak_facts: list[str] = Field(default_factory=list)
    comp_stats: dict[str, Any] = Field(default_factory=dict)
    streak_days: int = Field(default=0, ge=0)
    slowest_types: list[dict[str, Any]] = Field(default_factory=list)
    fastest_types: list[dict[str, Any]] = Field(default_factory=list)
    quadrant_summary: dict[str, Any] = Field(default_factory=dict)
    behavior_insights: dict[str, Any] = Field(default_factory=dict)


class AiParentCopilotReq(BaseModel):
    message: str = Field(default="", max_length=500)
    template_id: str = Field(default="", max_length=32)
    history: list[dict[str, str]] = Field(default_factory=list)
    child_context: dict[str, Any] = Field(default_factory=dict)


def _parse_prefs(raw: str | None) -> dict[str, Any]:
    if not raw:
        return {}
    try:
        val = json.loads(raw)
        return val if isinstance(val, dict) else {}
    except Exception:
        return {}


def _merge_prefs(base: dict[str, Any], incoming: dict[str, Any]) -> dict[str, Any]:
    """安全合并学习成长偏好（不丢秘籍点亮、不丢最高金星、保留各关最快纪录）。"""
    out = dict(base or {})
    if not isinstance(incoming, dict):
        return out
    if isinstance(incoming.get("learnedSecrets"), list):
        prev_list = out.get("learnedSecrets") if isinstance(out.get("learnedSecrets"), list) else []
        merged = list(dict.fromkeys([str(x)[:32] for x in [*prev_list, *incoming["learnedSecrets"]]]))
        out["learnedSecrets"] = merged[:20]
    if isinstance(incoming.get("totalGoldStars"), (int, float)):
        out["totalGoldStars"] = max(int(out.get("totalGoldStars") or 0), int(incoming["totalGoldStars"]))
    if isinstance(incoming.get("bestRoundSec"), dict):
        prev_best = dict(out.get("bestRoundSec") or {}) if isinstance(out.get("bestRoundSec"), dict) else {}
        for stg, sec in incoming["bestRoundSec"].items():
            try:
                sec_i = int(sec)
                if sec_i > 0:
                    prev_best[str(stg)[:24]] = min(int(prev_best[str(stg)[:24]]), sec_i) if str(stg)[:24] in prev_best else sec_i
            except (TypeError, ValueError):
                continue
        out["bestRoundSec"] = prev_best
    for key in ("lastStage", "activeShip", "lastWarmupDate"):
        if isinstance(incoming.get(key), str) and incoming[key].strip():
            out[key] = incoming[key].strip()[:24]
    if isinstance(incoming.get("shieldUsedDates"), list):
        prev_sh = out.get("shieldUsedDates") if isinstance(out.get("shieldUsedDates"), list) else []
        merged_sh = list(dict.fromkeys([str(x)[:16] for x in [*prev_sh, *incoming["shieldUsedDates"]]]))
        out["shieldUsedDates"] = merged_sh[-30:]
    for key in ("showQuizTimer", "verticalMode"):
        if isinstance(incoming.get(key), bool):
            out[key] = incoming[key]
    if isinstance(incoming.get("treasureBox"), dict):
        out["treasureBox"] = incoming["treasureBox"]
    if isinstance(incoming.get("secretPractice"), dict):
        prev_sp = dict(out.get("secretPractice") or {}) if isinstance(out.get("secretPractice"), dict) else {}
        prev_sp.update(incoming["secretPractice"])
        out["secretPractice"] = prev_sp
    if isinstance(incoming.get("compStats"), dict):
        prev_cs = dict(out.get("compStats") or {}) if isinstance(out.get("compStats"), dict) else {}
        for mk, mv in incoming["compStats"].items():
            if mk in ("num", "space", "logic", "apply") and isinstance(mv, dict):
                old = prev_cs.get(mk) if isinstance(prev_cs.get(mk), dict) else {}
                prev_cs[mk] = {
                    "attempts": max(int(old.get("attempts") or 0), int(mv.get("attempts") or 0)),
                    "correct": max(int(old.get("correct") or 0), int(mv.get("correct") or 0)),
                    "hint1": max(int(old.get("hint1") or 0), int(mv.get("hint1") or 0)),
                    "stuck2": max(int(old.get("stuck2") or 0), int(mv.get("stuck2") or 0)),
                    "revealed3": max(int(old.get("revealed3") or 0), int(mv.get("revealed3") or 0)),
                }
        out["compStats"] = prev_cs
    return out


# ==================== 辅助方法 ====================

def _today_str() -> str:
    # 使用东八区日期（与本地家庭使用习惯一致）
    tz = datetime.timezone(datetime.timedelta(hours=8))
    return datetime.datetime.now(tz).strftime("%Y-%m-%d")


def _ts_to_date_str(ts_sec: int) -> str:
    tz = datetime.timezone(datetime.timedelta(hours=8))
    return datetime.datetime.fromtimestamp(int(ts_sec or 0), tz=tz).strftime("%Y-%m-%d")


def _upsert_daily_mission(conn, student_id: int, rec: dict[str, Any], now_sec: int) -> None:
    mission_id = str(rec.get("id") or "").strip()[:48]
    if not mission_id:
        return
    date_str = str(rec.get("dateStr") or "")[:16]
    if not re.match(r"^\d{4}-\d{2}-\d{2}$", date_str):
        date_str = _today_str()
    status = str(rec.get("status") or "completed")[:20]
    stage = str(rec.get("stage") or "carry20")[:24]
    stage_name = str(rec.get("stageName") or "")[:48]
    total_count = int(rec.get("totalCount") or 0)
    correct_count = int(rec.get("correctCount") or 0)
    wrong_count = int(rec.get("wrongCount") or 0)
    error_rate_pct = int(rec.get("errorRatePct") or 0)
    avg_sec = float(rec.get("avgSecPerQ") or 0.0)
    duration_sec = int(rec.get("totalDurationSec") or 0)
    completed_ms = int(rec.get("completedAt") or 0)
    completed_sec = int(completed_ms / 1000) if completed_ms > 10_000_000_000 else (completed_ms or now_sec)

    clean_payload = {
        "id": mission_id,
        "dateStr": date_str,
        "status": status,
        "stage": stage,
        "stageName": stage_name,
        "themeName": str(rec.get("themeName") or "")[:48],
        "treasureName": str(rec.get("treasureName") or "")[:48],
        "startedAt": int(rec.get("startedAt") or completed_sec * 1000),
        "completedAt": completed_sec * 1000,
        "completedCount": int(rec.get("completedCount") or total_count),
        "totalCount": total_count,
        "correctCount": correct_count,
        "wrongCount": wrong_count,
        "errorRatePct": error_rate_pct,
        "accuracyPct": int(rec.get("accuracyPct") if rec.get("accuracyPct") is not None else max(0, 100 - error_rate_pct)),
        "hintCount": int(rec.get("hintCount") or 0),
        "revealCount": int(rec.get("revealCount") or 0),
        "avgSecPerQ": round(avg_sec, 1),
        "totalDurationSec": duration_sec,
        "leg1": rec.get("leg1") if isinstance(rec.get("leg1"), dict) else None,
        "leg2": rec.get("leg2") if isinstance(rec.get("leg2"), dict) else None,
    }
    conn.execute(
        """
        INSERT INTO daily_missions (
            student_id, mission_id, date_str, status, stage, stage_name,
            total_count, correct_count, wrong_count, error_rate_pct,
            avg_sec, duration_sec, payload_json, completed_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(student_id, mission_id)
        DO UPDATE SET
            date_str = excluded.date_str,
            status = excluded.status,
            stage = excluded.stage,
            stage_name = excluded.stage_name,
            total_count = excluded.total_count,
            correct_count = excluded.correct_count,
            wrong_count = excluded.wrong_count,
            error_rate_pct = excluded.error_rate_pct,
            avg_sec = excluded.avg_sec,
            duration_sec = excluded.duration_sec,
            payload_json = excluded.payload_json,
            completed_at = MAX(daily_missions.completed_at, excluded.completed_at)
        """,
        (
            student_id,
            mission_id,
            date_str,
            status,
            stage,
            stage_name,
            total_count,
            correct_count,
            wrong_count,
            error_rate_pct,
            round(avg_sec, 1),
            duration_sec,
            json.dumps(clean_payload, ensure_ascii=False),
            completed_sec,
            now_sec,
        ),
    )


def _list_daily_missions(conn, student_id: int, limit: int = 60) -> list[dict[str, Any]]:
    rows = conn.execute(
        """
        SELECT mission_id, date_str, status, stage, stage_name,
               total_count, correct_count, wrong_count, error_rate_pct,
               avg_sec, duration_sec, payload_json, completed_at
        FROM daily_missions
        WHERE student_id = ?
        ORDER BY completed_at DESC, id DESC
        LIMIT ?
        """,
        (student_id, limit),
    ).fetchall()

    missions: list[dict[str, Any]] = []
    covered_dates: set[str] = set()
    for r in rows:
        try:
            payload = json.loads(r["payload_json"] or "{}")
            if not isinstance(payload, dict):
                payload = {}
        except Exception:
            payload = {}
        item = {
            "id": r["mission_id"],
            "dateStr": r["date_str"],
            "status": r["status"],
            "stage": r["stage"],
            "stageName": r["stage_name"],
            "totalCount": int(r["total_count"]),
            "correctCount": int(r["correct_count"]),
            "wrongCount": int(r["wrong_count"]),
            "errorRatePct": int(r["error_rate_pct"]),
            "accuracyPct": max(0, 100 - int(r["error_rate_pct"])),
            "avgSecPerQ": float(r["avg_sec"]),
            "totalDurationSec": int(r["duration_sec"]),
            "completedAt": int(r["completed_at"] or 0) * 1000,
            **payload,
        }
        missions.append(item)
        if item.get("dateStr"):
            covered_dates.add(str(item["dateStr"]))

    # 兼容历史数据：为升级前已做的今日任务（stage='daily' / source='voyage_leg2'）按日汇总补全历史记录
    a_rows = conn.execute(
        """
        SELECT fact_id, a, b, op, is_correct, total_ms, coach_dwell_ms,
               hint_level, revealed_answer, wrong_inputs_json, created_at
        FROM attempt_logs
        WHERE student_id = ? AND stage = 'daily'
        ORDER BY created_at DESC
        LIMIT 300
        """,
        (student_id,),
    ).fetchall()
    c_rows = conn.execute(
        """
        SELECT module, kind_key, is_correct, wrong_count, total_ms,
               coach_dwell_ms, help_tier, revealed_answer, created_at
        FROM comp_attempt_logs
        WHERE student_id = ? AND source = 'voyage_leg2'
        ORDER BY created_at DESC
        LIMIT 200
        """,
        (student_id,),
    ).fetchall()

    legacy_by_date: dict[str, dict[str, list[Any]]] = {}
    for ar in a_rows:
        d = _ts_to_date_str(ar["created_at"])
        if d in covered_dates:
            continue
        legacy_by_date.setdefault(d, {"leg1": [], "leg2": []})["leg1"].append(ar)
    for cr in c_rows:
        d = _ts_to_date_str(cr["created_at"])
        if d in covered_dates:
            continue
        legacy_by_date.setdefault(d, {"leg1": [], "leg2": []})["leg2"].append(cr)

    for d_str, buckets in legacy_by_date.items():
        l1_raw = list(reversed(buckets["leg1"]))
        l2_raw = list(reversed(buckets["leg2"]))
        if not l1_raw and not l2_raw:
            continue

        def _build_leg1(items_rows: list[Any]) -> dict[str, Any] | None:
            if not items_rows:
                return None
            items_out = []
            net_sum = 0
            dur_sum = 0
            correct = 0
            hints = 0
            reveals = 0
            completed_cnt = 0
            for x in items_rows:
                tot = max(400, min(int(x["total_ms"] or 0), 60000))
                dwell = max(0, int(x["coach_dwell_ms"] or 0))
                net = max(400, min(tot - dwell if tot > dwell else tot, 30000))
                ok = bool(x["is_correct"]) and not bool(x["revealed_answer"])
                if ok:
                    correct += 1
                if int(x["hint_level"] or 0) > 0:
                    hints += 1
                if bool(x["revealed_answer"]):
                    reveals += 1
                else:
                    completed_cnt += 1
                net_sum += net
                dur_sum += tot
                try:
                    wrongs = json.loads(x["wrong_inputs_json"] or "[]")
                except Exception:
                    wrongs = []
                items_out.append({
                    "label": str(x["fact_id"]),
                    "ok": ok,
                    "sec": round(net / 1000.0, 1),
                    "hint": int(x["hint_level"] or 0),
                    "revealed": bool(x["revealed_answer"]),
                    "wrongInputs": wrongs[:4] if isinstance(wrongs, list) else [],
                })
            cnt = len(items_rows)
            wrong = max(0, cnt - correct)
            return {
                "done": True,
                "completedCount": completed_cnt,
                "count": cnt,
                "correct": correct,
                "wrong": wrong,
                "errorRatePct": round((wrong / cnt) * 100) if cnt else 0,
                "hintCount": hints,
                "revealCount": reveals,
                "avgSec": round((net_sum / cnt) / 1000.0, 1) if cnt else 0.0,
                "durationSec": max(1, round(dur_sum / 1000.0)),
                "stars": correct,
                "items": items_out[:20],
            }

        def _build_leg2(items_rows: list[Any]) -> dict[str, Any] | None:
            if not items_rows:
                return None
            items_out = []
            net_sum = 0
            dur_sum = 0
            correct = 0
            hints = 0
            reveals = 0
            completed_cnt = 0
            for x in items_rows:
                tot = max(500, min(int(x["total_ms"] or 0), 120000))
                dwell = max(0, int(x["coach_dwell_ms"] or 0))
                net = max(500, min(tot - dwell if tot > dwell else tot, 90000))
                ok = bool(x["is_correct"]) and not bool(x["revealed_answer"])
                if ok:
                    correct += 1
                if int(x["help_tier"] or 0) > 0:
                    hints += 1
                if bool(x["revealed_answer"]):
                    reveals += 1
                else:
                    completed_cnt += 1
                net_sum += net
                dur_sum += tot
                meta = COMP_KIND_CATALOG.get(str(x["kind_key"]), {})
                items_out.append({
                    "label": meta.get("short") or str(x["kind_key"]),
                    "kindKey": str(x["kind_key"]),
                    "module": str(x["module"]),
                    "ok": ok,
                    "sec": round(net / 1000.0, 1),
                    "hint": int(x["help_tier"] or 0),
                    "revealed": bool(x["revealed_answer"]),
                    "wrongCount": int(x["wrong_count"] or 0),
                })
            cnt = len(items_rows)
            wrong = max(0, cnt - correct)
            return {
                "done": True,
                "completedCount": completed_cnt,
                "count": cnt,
                "correct": correct,
                "wrong": wrong,
                "errorRatePct": round((wrong / cnt) * 100) if cnt else 0,
                "hintCount": hints,
                "revealCount": reveals,
                "avgSec": round((net_sum / cnt) / 1000.0, 1) if cnt else 0.0,
                "durationSec": max(1, round(dur_sum / 1000.0)),
                "stars": correct,
                "items": items_out[:12],
            }

        leg1_obj = _build_leg1(l1_raw)
        leg2_obj = _build_leg2(l2_raw)
        tot_cnt = (leg1_obj["count"] if leg1_obj else 0) + (leg2_obj["count"] if leg2_obj else 0)
        comp_cnt = (leg1_obj["completedCount"] if leg1_obj else 0) + (leg2_obj["completedCount"] if leg2_obj else 0)
        corr_cnt = (leg1_obj["correct"] if leg1_obj else 0) + (leg2_obj["correct"] if leg2_obj else 0)
        wrg_cnt = max(0, tot_cnt - corr_cnt)
        err_pct = round((wrg_cnt / tot_cnt) * 100) if tot_cnt else 0
        hint_cnt = (leg1_obj["hintCount"] if leg1_obj else 0) + (leg2_obj["hintCount"] if leg2_obj else 0)
        rev_cnt = (leg1_obj["revealCount"] if leg1_obj else 0) + (leg2_obj["revealCount"] if leg2_obj else 0)
        dur_sec = (leg1_obj["durationSec"] if leg1_obj else 0) + (leg2_obj["durationSec"] if leg2_obj else 0)
        weighted_sec = (
            ((leg1_obj["avgSec"] * leg1_obj["count"]) if leg1_obj else 0.0)
            + ((leg2_obj["avgSec"] * leg2_obj["count"]) if leg2_obj else 0.0)
        )
        avg_sec = round(weighted_sec / tot_cnt, 1) if tot_cnt else 0.0
        latest_ts = max(
            [int(x["created_at"]) for x in l1_raw] + [int(x["created_at"]) for x in l2_raw]
        )
        missions.append({
            "id": f"legacy_{d_str}",
            "dateStr": d_str,
            "status": "completed" if (leg1_obj and leg2_obj) else ("leg1_only" if leg1_obj and not leg2_obj else "completed"),
            "stage": "daily",
            "stageName": "今日星际航程",
            "themeName": "",
            "treasureName": "",
            "startedAt": latest_ts * 1000,
            "completedAt": latest_ts * 1000,
            "completedCount": comp_cnt,
            "totalCount": tot_cnt,
            "correctCount": corr_cnt,
            "wrongCount": wrg_cnt,
            "errorRatePct": err_pct,
            "accuracyPct": max(0, 100 - err_pct),
            "hintCount": hint_cnt,
            "revealCount": rev_cnt,
            "avgSecPerQ": avg_sec,
            "totalDurationSec": dur_sec,
            "leg1": leg1_obj,
            "leg2": leg2_obj,
            "isLegacy": True,
        })

    missions.sort(key=lambda m: (int(m.get("completedAt") or 0), str(m.get("dateStr") or "")), reverse=True)
    return missions[:limit]


def _clean_code(raw: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", (raw or "").upper())


def _set_family_cookie(request: Request, response: Response, code: str) -> None:
    is_https = (
        request.url.scheme == "https"
        or request.headers.get("x-forwarded-proto", "").lower() == "https"
    )
    response.set_cookie(
        key=COOKIE_NAME,
        value=code,
        max_age=365 * 86400,
        httponly=True,
        samesite="lax",
        secure=is_https,
        path="/",
    )


def _get_current_family(request: Request, conn) -> dict[str, Any]:
    code = _clean_code(request.cookies.get(COOKIE_NAME) or request.headers.get("x-family-code") or "")
    if not code:
        raise HTTPException(status_code=401, detail="尚未绑定家庭同步码")
    row = conn.execute("SELECT * FROM families WHERE family_code = ?", (code,)).fetchone()
    if not row:
        raise HTTPException(status_code=401, detail="家庭同步码无效，请重新输入")
    return dict(row)


def _get_owned_student(conn, family_id: int, student_id: int) -> dict[str, Any]:
    row = conn.execute(
        "SELECT * FROM students WHERE id = ? AND family_id = ?",
        (student_id, family_id),
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="未找到该孩子档案")
    return dict(row)


def _serialize_family(conn, family: dict[str, Any]) -> dict[str, Any]:
    students = conn.execute(
        "SELECT id, name, avatar, grade, kid_theme, sound_enabled, created_at FROM students WHERE family_id = ? ORDER BY id ASC",
        (family["id"],),
    ).fetchall()
    return {
        "family_code": family["family_code"],
        "has_parent_pin": bool(family["parent_pin_hash"]),
        "students": [
            {
                "id": s["id"],
                "name": s["name"],
                "avatar": s["avatar"],
                "grade": s["grade"],
                "kid_theme": s["kid_theme"],
                "sound_enabled": bool(s["sound_enabled"]),
            }
            for s in students
        ],
    }


def _compute_streak(checkins: dict[str, dict[str, Any]]) -> int:
    tz = datetime.timezone(datetime.timedelta(hours=8))
    d = datetime.datetime.now(tz).date()
    key = d.strftime("%Y-%m-%d")
    today_log = checkins.get(key)
    if not today_log or (today_log["onlineCount"] == 0 and today_log["printedCount"] == 0):
        d -= datetime.timedelta(days=1)
        key = d.strftime("%Y-%m-%d")
    streak = 0
    while True:
        log = checkins.get(key)
        if not log or (log["onlineCount"] == 0 and log["printedCount"] == 0):
            break
        streak += 1
        d -= datetime.timedelta(days=1)
        key = d.strftime("%Y-%m-%d")
    return streak


# ==================== API 路由 ====================

@app.get("/api/health")
def health() -> dict[str, Any]:
    with db_session() as conn:
        fam_cnt = conn.execute("SELECT COUNT(*) FROM families").fetchone()[0]
    return {
        "status": "ok",
        "families": fam_cnt,
        "ai_enabled": is_ai_enabled(),
        "ts": int(time.time()),
    }


@app.get("/api/ai/status")
def ai_status() -> dict[str, Any]:
    return get_ai_status()


def _guard_ai(request: Request, max_per_min: int = 45, bucket: str = "ai") -> None:
    if not is_ai_enabled():
        raise HTTPException(status_code=503, detail="当前未启用 AI 助教服务")
    client_ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else "local")
    if not check_rate_limit(f"{client_ip}|{bucket}", max_per_min=max_per_min):
        raise HTTPException(status_code=429, detail="请求太频繁啦，休息几秒再试吧")


def _build_wav_response(wav_bytes: bytes, request: Request) -> Response:
    """支持 iOS Safari <audio> 所需的 HTTP Range (206 Partial Content) 字节范围响应。"""
    total = len(wav_bytes)
    base_headers = {
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=86400",
    }
    range_hdr = request.headers.get("range", "").strip()
    if range_hdr.startswith("bytes="):
        try:
            spec = range_hdr[6:].split(",")[0].strip()
            start_s, end_s = spec.split("-", 1)
            start = int(start_s) if start_s else 0
            end = int(end_s) if end_s else total - 1
            start = max(0, min(start, total - 1))
            end = max(start, min(end, total - 1))
            chunk = wav_bytes[start : end + 1]
            return Response(
                content=chunk,
                status_code=206,
                media_type=audio_mime_for(wav_bytes),
                headers={
                    **base_headers,
                    "Content-Range": f"bytes {start}-{end}/{total}",
                    "Content-Length": str(len(chunk)),
                },
            )
        except Exception:
            pass
    return Response(
        content=wav_bytes,
        media_type=audio_mime_for(wav_bytes),
        headers={
            **base_headers,
            "Content-Length": str(total),
        },
    )


@app.post("/api/ai/tts")
def ai_tts(req: AiTtsReq, request: Request) -> Response:
    _guard_ai(request, max_per_min=240, bucket="tts")
    try:
        wav_bytes = synthesize_teacher_tts(req.text, style=req.style)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from None
    return _build_wav_response(wav_bytes, request)


@app.get("/api/ai/tts")
def ai_tts_get(text: str, request: Request, style: str = "read") -> Response:
    """支持 <audio src="/api/ai/tts?..."> 在移动端点击事件内 0ms 同步发起播放，避免异步 fetch 丢失手势授权。"""
    _guard_ai(request, max_per_min=240, bucket="tts")
    try:
        wav_bytes = synthesize_teacher_tts(text[:280], style=style[:16])
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from None
    return _build_wav_response(wav_bytes, request)


@app.post("/api/ai/tutor")
def ai_tutor(req: AiTutorReq, request: Request) -> dict[str, Any]:
    _guard_ai(request, max_per_min=40)
    try:
        return generate_kid_tutor(
            mode=req.mode,
            theme=req.theme,
            module=req.module,
            kind_key=req.kind_key,
            prompt=req.prompt,
            correct_answer=req.correct_answer,
            coach_text=req.coach_text,
            wrong_answer=req.wrong_answer,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from None


@app.post("/api/ai/voice-qa")
def ai_voice_qa(req: AiVoiceQaReq, request: Request) -> dict[str, Any]:
    _guard_ai(request, max_per_min=25)
    try:
        return answer_kid_voice_qa(
            audio_b64=req.audio_b64,
            mime_type=req.mime_type,
            prompt=req.prompt,
            correct_answer=req.correct_answer,
            coach_text=req.coach_text,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from None


@app.post("/api/ai/scan-mistake")
def ai_scan_mistake(req: AiScanMistakeReq, request: Request) -> dict[str, Any]:
    _guard_ai(request, max_per_min=15)
    try:
        return scan_exam_photo(image_b64=req.image_b64, mime_type=req.mime_type, mode=req.mode)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from None


@app.post("/api/ai/weekly-advice")
def ai_weekly_advice(req: AiWeeklyAdviceReq, request: Request) -> dict[str, Any]:
    _guard_ai(request, max_per_min=15)
    try:
        return generate_weekly_parent_advice(req.model_dump())
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from None


@app.post("/api/ai/parent-copilot")
def ai_parent_copilot(req: AiParentCopilotReq, request: Request) -> dict[str, Any]:
    _guard_ai(request, max_per_min=20)
    try:
        return run_parent_copilot(
            message=req.message,
            template_id=req.template_id,
            history=req.history,
            child_context=req.child_context,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from None


@app.post("/api/family/create")
def create_family(req: CreateFamilyReq, request: Request, response: Response) -> dict[str, Any]:
    now = int(time.time())
    avatar = req.avatar if req.avatar in ALLOWED_AVATARS else "🚀"
    child_name = (req.child_name or "小飞船").strip()[:20] or "小飞船"
    pin_clean = re.sub(r"\D", "", req.parent_pin or "")[:6]

    with db_session() as conn:
        custom = _clean_code(req.custom_code)
        if custom:
            if len(custom) < 4:
                raise HTTPException(status_code=400, detail="自定义家庭码至少需要 4 位字母或数字")
            exists = conn.execute("SELECT 1 FROM families WHERE family_code = ?", (custom,)).fetchone()
            if exists:
                raise HTTPException(status_code=409, detail="该家庭码已被使用，请换一个或留空自动生成")
            code = custom
        else:
            code = generate_family_code(conn)

        cur = conn.execute(
            "INSERT INTO families (family_code, parent_pin_hash, created_at) VALUES (?, ?, ?)",
            (code, hash_pin(pin_clean) if pin_clean else "", now),
        )
        fam_id = cur.lastrowid
        conn.execute(
            "INSERT INTO students (family_id, name, avatar, grade, kid_theme, sound_enabled, created_at) VALUES (?, ?, ?, ?, 'sky', 1, ?)",
            (fam_id, child_name, avatar, (req.grade or "一年级").strip()[:16], now),
        )
        fam = dict(conn.execute("SELECT * FROM families WHERE id = ?", (fam_id,)).fetchone())
        payload = _serialize_family(conn, fam)

    _set_family_cookie(request, response, code)
    return payload


@app.post("/api/family/join")
def join_family(req: JoinFamilyReq, request: Request, response: Response) -> dict[str, Any]:
    code = _clean_code(req.family_code)
    if len(code) < 4:
        raise HTTPException(status_code=400, detail="请输入至少 4 位家庭同步码")
    with db_session() as conn:
        row = conn.execute("SELECT * FROM families WHERE family_code = ?", (code,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="未找到该家庭同步码，请核对后再试")
        payload = _serialize_family(conn, dict(row))

    _set_family_cookie(request, response, code)
    return payload


@app.post("/api/family/logout")
def logout_family(response: Response) -> dict[str, bool]:
    response.delete_cookie(COOKIE_NAME, path="/")
    return {"ok": True}


@app.get("/api/family/me")
def get_family_me(request: Request) -> dict[str, Any]:
    with db_session() as conn:
        code = _clean_code(request.cookies.get(COOKIE_NAME) or request.headers.get("x-family-code") or "")
        if not code:
            return {"authenticated": False, "family": None}
        row = conn.execute("SELECT * FROM families WHERE family_code = ?", (code,)).fetchone()
        if not row:
            return {"authenticated": False, "family": None}
        data = _serialize_family(conn, dict(row))
        return {"authenticated": True, "family": data, **data}


@app.post("/api/family/verify-pin")
def api_verify_pin(req: VerifyPinReq, request: Request) -> dict[str, bool]:
    with db_session() as conn:
        fam = _get_current_family(request, conn)
        return {"valid": verify_pin(req.pin, fam["parent_pin_hash"])}


@app.post("/api/family/set-pin")
def api_set_pin(req: SetPinReq, request: Request) -> dict[str, Any]:
    with db_session() as conn:
        fam = _get_current_family(request, conn)
        if fam["parent_pin_hash"] and not verify_pin(req.old_pin, fam["parent_pin_hash"]):
            raise HTTPException(status_code=403, detail="原家长锁密码不正确")
        new_pin = re.sub(r"\D", "", req.new_pin or "")[:6]
        if new_pin and len(new_pin) < 4:
            raise HTTPException(status_code=400, detail="家长锁密码需为 4~6 位数字（留空可关闭）")
        conn.execute(
            "UPDATE families SET parent_pin_hash = ? WHERE id = ?",
            (hash_pin(new_pin) if new_pin else "", fam["id"]),
        )
        return {"ok": True, "has_parent_pin": bool(new_pin)}


@app.post("/api/students")
def create_student(req: StudentCreateReq, request: Request) -> dict[str, Any]:
    avatar = req.avatar if req.avatar in ALLOWED_AVATARS else "🚀"
    now = int(time.time())
    with db_session() as conn:
        fam = _get_current_family(request, conn)
        cnt = conn.execute("SELECT COUNT(*) FROM students WHERE family_id = ?", (fam["id"],)).fetchone()[0]
        if cnt >= 8:
            raise HTTPException(status_code=400, detail="每个家庭最多支持 8 个孩子档案")
        cur = conn.execute(
            "INSERT INTO students (family_id, name, avatar, grade, kid_theme, sound_enabled, created_at) VALUES (?, ?, ?, ?, 'sky', 1, ?)",
            (fam["id"], req.name.strip()[:20], avatar, (req.grade or "一年级").strip()[:16], now),
        )
        sid = cur.lastrowid
        return {
            "id": sid,
            "name": req.name.strip()[:20],
            "avatar": avatar,
            "grade": (req.grade or "一年级").strip()[:16],
            "kid_theme": "sky",
            "sound_enabled": True,
        }


@app.patch("/api/students/{student_id}")
def update_student(student_id: int, req: StudentUpdateReq, request: Request) -> dict[str, Any]:
    with db_session() as conn:
        fam = _get_current_family(request, conn)
        st = _get_owned_student(conn, fam["id"], student_id)
        name = req.name.strip()[:20] if (req.name is not None and req.name.strip()) else st["name"]
        avatar = req.avatar if (req.avatar in ALLOWED_AVATARS) else st["avatar"]
        grade = req.grade.strip()[:16] if (req.grade is not None and req.grade.strip()) else st["grade"]
        theme = req.kid_theme if (req.kid_theme in ALLOWED_THEMES) else st["kid_theme"]
        sound = int(req.sound_enabled) if (req.sound_enabled is not None) else st["sound_enabled"]
        merged_prefs = _merge_prefs(_parse_prefs(st.get("prefs_json")), req.prefs) if req.prefs is not None else _parse_prefs(st.get("prefs_json"))
        conn.execute(
            "UPDATE students SET name = ?, avatar = ?, grade = ?, kid_theme = ?, sound_enabled = ?, prefs_json = ? WHERE id = ?",
            (name, avatar, grade, theme, sound, json.dumps(merged_prefs, ensure_ascii=False), student_id),
        )
        return {
            "id": student_id,
            "name": name,
            "avatar": avatar,
            "grade": grade,
            "kid_theme": theme,
            "sound_enabled": bool(sound),
            "prefs": merged_prefs,
        }


@app.get("/api/students/{student_id}/state")
def get_student_state(student_id: int, request: Request) -> dict[str, Any]:
    with db_session() as conn:
        fam = _get_current_family(request, conn)
        st = _get_owned_student(conn, fam["id"], student_id)

        mastery_rows = conn.execute(
            "SELECT * FROM fact_mastery WHERE student_id = ?",
            (student_id,),
        ).fetchall()
        stats_map: dict[str, Any] = {}
        for r in mastery_rows:
            stats_map[r["fact_id"]] = {
                "attempts": r["attempts"],
                "correct": r["correct"],
                "wrong": r["wrong"],
                "totalFirstMs": r["total_first_ms"],
                "totalMs": r["total_ms"],
                "masteryScore": r["mastery_score"],
                "nextReviewAt": r["next_review_at"],
                "lastSeen": r["last_seen_at"] * 1000,
                "manualMark": r["manual_mark"],
                "status": classify_mastery_status(r),
            }

        checkin_rows = conn.execute(
            "SELECT * FROM daily_checkins WHERE student_id = ?",
            (student_id,),
        ).fetchall()
        checkins_map: dict[str, Any] = {}
        total_printed = 0
        for c in checkin_rows:
            total_printed += int(c["printed_count"])
            checkins_map[c["date_str"]] = {
                "onlineCount": int(c["online_count"]),
                "printedCount": int(c["printed_count"]),
                "bestTimeSec": c["best_time_sec"],
            }

        sheet_rows = conn.execute(
            """
            SELECT seed_code, title, stage, date_str, problems_json, wrong_ids_json, slow_ids_json, reviewed_at, created_at
            FROM paper_sheets
            WHERE student_id = ?
            ORDER BY created_at DESC
            LIMIT 20
            """,
            (student_id,),
        ).fetchall()
        paper_sheets = [
            {
                "seedCode": r["seed_code"],
                "title": r["title"],
                "stage": r["stage"],
                "dateStr": r["date_str"],
                "problems": json.loads(r["problems_json"] or "[]"),
                "wrongIds": json.loads(r["wrong_ids_json"] or "[]"),
                "slowIds": json.loads(r["slow_ids_json"] or "[]"),
                "reviewedAt": int(r["reviewed_at"] or 0) * 1000,
                "createdAt": int(r["created_at"] or 0) * 1000,
            }
            for r in sheet_rows
        ]

        comp_kind_rows = conn.execute(
            "SELECT * FROM comp_kind_mastery WHERE student_id = ?",
            (student_id,),
        ).fetchall()
        comp_kind_map: dict[str, Any] = {}
        comp_mod_map: dict[str, Any] = {}
        for cr in comp_kind_rows:
            comp_kind_map[cr["kind_key"]] = {
                "module": cr["module"],
                "attempts": int(cr["attempts"]),
                "correct": int(cr["correct"]),
                "wrong": int(cr["wrong"]),
                "revealedTotal": int(cr["revealed_total"]),
                "hintTotal": int(cr["hint_total"]),
                "speakTotal": int(cr["speak_total"]),
                "totalFirstMs": int(cr["total_first_ms"]),
                "totalNetMs": int(cr["total_net_ms"]),
                "masteryScore": float(cr["mastery_score"]),
                "lastSeen": int(cr["last_seen_at"]) * 1000,
            }
            mk = cr["module"]
            if mk not in comp_mod_map:
                comp_mod_map[mk] = {"attempts": 0, "correct": 0, "hint1": 0, "stuck2": 0, "revealed3": 0}
            comp_mod_map[mk]["attempts"] += int(cr["attempts"])
            comp_mod_map[mk]["correct"] += int(cr["correct"])
            comp_mod_map[mk]["revealed3"] += int(cr["revealed_total"])

        return {
            "student": {
                "id": st["id"],
                "name": st["name"],
                "avatar": st["avatar"],
                "grade": st["grade"],
                "kid_theme": st["kid_theme"],
                "sound_enabled": bool(st["sound_enabled"]),
                "prefs": _parse_prefs(st.get("prefs_json")),
            },
            "stats": stats_map,
            "compStats": comp_mod_map,
            "compKindStats": comp_kind_map,
            "checkins": checkins_map,
            "paperSheets": paper_sheets,
            "dailyMissions": _list_daily_missions(conn, student_id),
            "totalPrintedSheets": total_printed,
            "streakDays": _compute_streak(checkins_map),
        }


@app.post("/api/students/{student_id}/attempts")
def log_attempt(student_id: int, req: AttemptReq, request: Request) -> dict[str, Any]:
    now = int(time.time())
    date_str = req.date_str if re.match(r"^\d{4}-\d{2}-\d{2}$", req.date_str or "") else _today_str()
    tags = extract_skill_tags(req.a, req.b, req.op, req.kind)
    sub_skill = extract_sub_skill(req.a, req.b, req.op, req.kind, req.fact_id)
    wrongs = [x if isinstance(x, int) else str(x)[:8] for x in (req.wrong_inputs or [])[:8]]
    revealed = bool(req.revealed_answer or req.hint_level >= 3)
    eff_correct = bool(req.is_correct and not revealed)

    with db_session() as conn:
        fam = _get_current_family(request, conn)
        _get_owned_student(conn, fam["id"], student_id)

        conn.execute(
            """
            INSERT INTO attempt_logs (
                student_id, fact_id, a, b, op, ans, kind, stage,
                skill_tags_json, sub_skill, is_correct, first_key_ms, total_ms,
                coach_dwell_ms, backspace_count, hint_level, nudge_triggered,
                op_flipped, input_mode, vert_mark_used, revealed_answer,
                session_id, q_index, wrong_inputs_json, source, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                student_id,
                req.fact_id,
                req.a,
                req.b,
                req.op,
                req.ans,
                req.kind,
                req.stage,
                json.dumps(tags, ensure_ascii=False),
                sub_skill,
                1 if eff_correct else 0,
                req.first_key_ms,
                req.total_ms,
                req.coach_dwell_ms,
                req.backspace_count,
                req.hint_level,
                1 if req.nudge_triggered else 0,
                1 if req.op_flipped else 0,
                (req.input_mode or "horiz")[:16],
                1 if req.vert_mark_used else 0,
                1 if revealed else 0,
                (req.session_id or "")[:32],
                int(req.q_index or 0),
                json.dumps(wrongs),
                req.source,
                now,
            ),
        )

        prev = conn.execute(
            "SELECT * FROM fact_mastery WHERE student_id = ? AND fact_id = ?",
            (student_id, req.fact_id),
        ).fetchone()

        upd = compute_mastery_update(
            prev=prev,
            is_correct=eff_correct,
            first_key_ms=req.first_key_ms,
            total_ms=req.total_ms,
            backspace_count=req.backspace_count,
            hint_level=req.hint_level,
            now_ts=now,
            coach_dwell_ms=req.coach_dwell_ms,
            revealed_answer=revealed,
        )

        if prev:
            conn.execute(
                """
                UPDATE fact_mastery
                SET attempts = attempts + 1,
                    correct = correct + ?,
                    wrong = wrong + ?,
                    total_first_ms = total_first_ms + ?,
                    total_ms = total_ms + ?,
                    total_net_ms = total_net_ms + ?,
                    backspace_total = backspace_total + ?,
                    hint_used_total = hint_used_total + ?,
                    revealed_total = revealed_total + ?,
                    mastery_score = ?,
                    interval_days = ?,
                    next_review_at = ?,
                    manual_mark = ?,
                    last_seen_at = ?
                WHERE student_id = ? AND fact_id = ?
                """,
                (
                    1 if eff_correct else 0,
                    0 if eff_correct else 1,
                    upd["clamped_first_ms"],
                    upd["clamped_total_ms"],
                    upd["clamped_net_ms"],
                    req.backspace_count,
                    1 if req.hint_level > 0 else 0,
                    1 if revealed else 0,
                    upd["mastery_score"],
                    upd["interval_days"],
                    upd["next_review_at"],
                    upd["manual_mark"],
                    now,
                    student_id,
                    req.fact_id,
                ),
            )
        else:
            conn.execute(
                """
                INSERT INTO fact_mastery (
                    student_id, fact_id, a, b, op, ans, kind,
                    attempts, correct, wrong, total_first_ms, total_ms, total_net_ms,
                    backspace_total, hint_used_total, revealed_total, mastery_score,
                    interval_days, next_review_at, manual_mark, last_seen_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    student_id,
                    req.fact_id,
                    req.a,
                    req.b,
                    req.op,
                    req.ans,
                    req.kind,
                    1 if eff_correct else 0,
                    0 if eff_correct else 1,
                    upd["clamped_first_ms"],
                    upd["clamped_total_ms"],
                    upd["clamped_net_ms"],
                    req.backspace_count,
                    1 if req.hint_level > 0 else 0,
                    1 if revealed else 0,
                    upd["mastery_score"],
                    upd["interval_days"],
                    upd["next_review_at"],
                    upd["manual_mark"],
                    now,
                ),
            )

        # 直接看答案的题不计入今日完成题数（相当于没做）
        if not revealed:
            conn.execute(
                """
                INSERT INTO daily_checkins (student_id, date_str, online_count, printed_count)
                VALUES (?, ?, 1, 0)
                ON CONFLICT(student_id, date_str)
                DO UPDATE SET online_count = online_count + 1
                """,
                (student_id, date_str),
            )

        new_row = conn.execute(
            "SELECT * FROM fact_mastery WHERE student_id = ? AND fact_id = ?",
            (student_id, req.fact_id),
        ).fetchone()
        return {
            "ok": True,
            "fact_id": req.fact_id,
            "sub_skill": sub_skill,
            "revealed_answer": revealed,
            "mastery_score": new_row["mastery_score"],
            "status": classify_mastery_status(new_row),
            "skill_tags": tags,
        }


@app.post("/api/students/{student_id}/comp-attempts")
def log_comp_attempt(student_id: int, req: CompAttemptReq, request: Request) -> dict[str, Any]:
    """记录综合练习 28 种题型的细粒度作答日志（用时、看提示停留、读题、看答案、错选项、迁移标记）。"""
    now = int(time.time())
    date_str = req.date_str if re.match(r"^\d{4}-\d{2}-\d{2}$", req.date_str or "") else _today_str()
    revealed = bool(req.revealed_answer or req.help_tier >= 3)
    eff_correct = bool(req.is_correct and not revealed)
    w_labels = [str(x)[:40] for x in (req.wrong_labels or [])[:6]]

    with db_session() as conn:
        fam = _get_current_family(request, conn)
        _get_owned_student(conn, fam["id"], student_id)

        conn.execute(
            """
            INSERT INTO comp_attempt_logs (
                student_id, module, kind_key, sub_mode, difficulty,
                is_correct, wrong_count, wrong_labels_json,
                first_action_ms, total_ms, coach_dwell_ms,
                help_tier, proactive_help, revealed_answer,
                speak_count, auto_speak, exploded_cube, is_followup,
                source, session_id, q_index, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                student_id,
                req.module,
                req.kind_key[:40],
                (req.sub_mode or "")[:32],
                (req.difficulty or "standard")[:16],
                1 if eff_correct else 0,
                int(req.wrong_count or 0),
                json.dumps(w_labels, ensure_ascii=False),
                int(req.first_action_ms or 0),
                int(req.total_ms or 0),
                int(req.coach_dwell_ms or 0),
                int(req.help_tier or 0),
                1 if req.proactive_help else 0,
                1 if revealed else 0,
                int(req.speak_count or 0),
                1 if req.auto_speak else 0,
                1 if req.exploded_cube else 0,
                1 if req.is_followup else 0,
                (req.source or "practice")[:24],
                (req.session_id or "")[:32],
                int(req.q_index or 0),
                now,
            ),
        )

        prev = conn.execute(
            "SELECT * FROM comp_kind_mastery WHERE student_id = ? AND kind_key = ?",
            (student_id, req.kind_key[:40]),
        ).fetchone()
        upd = compute_comp_mastery_update(
            prev=prev,
            is_correct=eff_correct,
            help_tier=req.help_tier,
            revealed_answer=revealed,
            first_action_ms=req.first_action_ms,
            total_ms=req.total_ms,
            coach_dwell_ms=req.coach_dwell_ms,
        )
        used_speak = 1 if (req.speak_count > 0 or req.auto_speak) else 0
        if prev:
            conn.execute(
                """
                UPDATE comp_kind_mastery
                SET module = ?,
                    attempts = attempts + 1,
                    correct = correct + ?,
                    wrong = wrong + ?,
                    revealed_total = revealed_total + ?,
                    hint_total = hint_total + ?,
                    speak_total = speak_total + ?,
                    total_first_ms = total_first_ms + ?,
                    total_net_ms = total_net_ms + ?,
                    mastery_score = ?,
                    last_seen_at = ?
                WHERE student_id = ? AND kind_key = ?
                """,
                (
                    req.module,
                    1 if eff_correct else 0,
                    0 if eff_correct else 1,
                    1 if revealed else 0,
                    1 if req.help_tier > 0 else 0,
                    used_speak,
                    upd["clamped_first_ms"],
                    upd["clamped_net_ms"],
                    upd["mastery_score"],
                    now,
                    student_id,
                    req.kind_key[:40],
                ),
            )
        else:
            conn.execute(
                """
                INSERT INTO comp_kind_mastery (
                    student_id, kind_key, module, attempts, correct, wrong,
                    revealed_total, hint_total, speak_total,
                    total_first_ms, total_net_ms, mastery_score, last_seen_at
                ) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    student_id,
                    req.kind_key[:40],
                    req.module,
                    1 if eff_correct else 0,
                    0 if eff_correct else 1,
                    1 if revealed else 0,
                    1 if req.help_tier > 0 else 0,
                    used_speak,
                    upd["clamped_first_ms"],
                    upd["clamped_net_ms"],
                    upd["mastery_score"],
                    now,
                ),
            )

        if not revealed:
            conn.execute(
                """
                INSERT INTO daily_checkins (student_id, date_str, online_count, printed_count)
                VALUES (?, ?, 1, 0)
                ON CONFLICT(student_id, date_str)
                DO UPDATE SET online_count = online_count + 1
                """,
                (student_id, date_str),
            )

        return {
            "ok": True,
            "kind_key": req.kind_key[:40],
            "module": req.module,
            "revealed_answer": revealed,
            "mastery_score": upd["mastery_score"],
        }


@app.post("/api/students/{student_id}/facts/mark")
def mark_fact(student_id: int, req: ManualMarkReq, request: Request) -> dict[str, Any]:
    now = int(time.time())
    with db_session() as conn:
        fam = _get_current_family(request, conn)
        _get_owned_student(conn, fam["id"], student_id)

        prev = conn.execute(
            "SELECT * FROM fact_mastery WHERE student_id = ? AND fact_id = ?",
            (student_id, req.fact_id),
        ).fetchone()

        if prev:
            score = 25.0 if req.manual_mark == "weak" else (90.0 if req.manual_mark == "mastered" else prev["mastery_score"])
            conn.execute(
                "UPDATE fact_mastery SET manual_mark = ?, mastery_score = ?, last_seen_at = ? WHERE student_id = ? AND fact_id = ?",
                (req.manual_mark, score, now, student_id, req.fact_id),
            )
        else:
            score = 25.0 if req.manual_mark == "weak" else (90.0 if req.manual_mark == "mastered" else 50.0)
            conn.execute(
                """
                INSERT INTO fact_mastery (
                    student_id, fact_id, a, b, op, ans, kind,
                    attempts, correct, wrong, total_first_ms, total_ms,
                    mastery_score, interval_days, next_review_at, manual_mark, last_seen_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, ?, 1, 0, ?, ?)
                """,
                (student_id, req.fact_id, req.a, req.b, req.op, req.ans, req.kind, score, req.manual_mark, now),
            )

        updated = conn.execute(
            "SELECT * FROM fact_mastery WHERE student_id = ? AND fact_id = ?",
            (student_id, req.fact_id),
        ).fetchone()
        return {
            "ok": True,
            "fact_id": req.fact_id,
            "manual_mark": req.manual_mark,
            "status": classify_mastery_status(updated),
        }


@app.post("/api/students/{student_id}/checkins/paper")
def paper_checkin(student_id: int, req: PaperCheckinReq, request: Request) -> dict[str, Any]:
    date_str = req.date_str if re.match(r"^\d{4}-\d{2}-\d{2}$", req.date_str or "") else _today_str()
    with db_session() as conn:
        fam = _get_current_family(request, conn)
        _get_owned_student(conn, fam["id"], student_id)

        prev = conn.execute(
            "SELECT * FROM daily_checkins WHERE student_id = ? AND date_str = ?",
            (student_id, date_str),
        ).fetchone()

        if prev:
            best = prev["best_time_sec"]
            if req.duration_sec and req.duration_sec > 0:
                best = min(best, req.duration_sec) if best else req.duration_sec
            conn.execute(
                "UPDATE daily_checkins SET printed_count = printed_count + 1, best_time_sec = ? WHERE student_id = ? AND date_str = ?",
                (best, student_id, date_str),
            )
        else:
            conn.execute(
                "INSERT INTO daily_checkins (student_id, date_str, online_count, printed_count, best_time_sec) VALUES (?, ?, 0, 1, ?)",
                (student_id, date_str, req.duration_sec if (req.duration_sec and req.duration_sec > 0) else None),
            )
        return {"ok": True, "date_str": date_str}


@app.post("/api/students/{student_id}/stats/reset")
def reset_student_stats(student_id: int, req: ResetStatsReq, request: Request) -> dict[str, bool]:
    with db_session() as conn:
        fam = _get_current_family(request, conn)
        if fam["parent_pin_hash"] and not verify_pin(req.pin, fam["parent_pin_hash"]):
            raise HTTPException(status_code=403, detail="家长锁密码不正确")
        _get_owned_student(conn, fam["id"], student_id)
        conn.execute("DELETE FROM fact_mastery WHERE student_id = ?", (student_id,))
        conn.execute("DELETE FROM attempt_logs WHERE student_id = ?", (student_id,))
        conn.execute("DELETE FROM comp_attempt_logs WHERE student_id = ?", (student_id,))
        conn.execute("DELETE FROM comp_kind_mastery WHERE student_id = ?", (student_id,))
        conn.execute("DELETE FROM daily_missions WHERE student_id = ?", (student_id,))
        return {"ok": True}


@app.post("/api/students/{student_id}/sync-local")
def sync_local_to_cloud(student_id: int, req: SyncLocalReq, request: Request) -> dict[str, Any]:
    """将浏览器原有 localStorage 数据无损合并入云端数据库（只补不覆盖已有更丰富记录）。"""
    merged_facts = 0
    merged_days = 0
    now = int(time.time())

    with db_session() as conn:
        fam = _get_current_family(request, conn)
        _get_owned_student(conn, fam["id"], student_id)

        for fid, st in (req.stats or {}).items():
            m = re.match(r"^(\d+)([+-])(\d+)$", fid)
            if not m or not isinstance(st, dict):
                continue
            a, op, b = int(m.group(1)), m.group(2), int(m.group(3))
            ans = a + b if op == "+" else a - b
            exists = conn.execute(
                "SELECT 1 FROM fact_mastery WHERE student_id = ? AND fact_id = ?",
                (student_id, fid),
            ).fetchone()
            if exists:
                continue
            attempts = int(st.get("attempts") or 0)
            correct = int(st.get("correct") or 0)
            wrong = int(st.get("wrong") or 0)
            total_ms = int(st.get("totalMs") or 0)
            mark = st.get("manualMark") if st.get("manualMark") in ("", "weak", "mastered") else ""
            score = 25.0 if mark == "weak" else (88.0 if mark == "mastered" else (60.0 if attempts == 0 else min(95.0, max(20.0, (correct / max(1, attempts)) * 85.0))))
            conn.execute(
                """
                INSERT INTO fact_mastery (
                    student_id, fact_id, a, b, op, ans, kind,
                    attempts, correct, wrong, total_first_ms, total_ms,
                    mastery_score, interval_days, next_review_at, manual_mark, last_seen_at
                ) VALUES (?, ?, ?, ?, ?, ?, 'normal', ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)
                """,
                (student_id, fid, a, b, op, ans, attempts, correct, wrong, total_ms, total_ms, score, mark, now),
            )
            merged_facts += 1

        for d_str, log in (req.checkins or {}).items():
            if not re.match(r"^\d{4}-\d{2}-\d{2}$", d_str) or not isinstance(log, dict):
                continue
            online_c = int(log.get("onlineCount") or 0)
            printed_c = int(log.get("printedCount") or 0)
            if online_c == 0 and printed_c == 0:
                continue
            conn.execute(
                """
                INSERT INTO daily_checkins (student_id, date_str, online_count, printed_count, best_time_sec)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(student_id, date_str)
                DO UPDATE SET
                    online_count = MAX(daily_checkins.online_count, excluded.online_count),
                    printed_count = MAX(daily_checkins.printed_count, excluded.printed_count)
                """,
                (student_id, d_str, online_c, printed_c, log.get("bestTimeSec")),
            )
            merged_days += 1

        if req.prefs:
            st_row = conn.execute("SELECT prefs_json FROM students WHERE id = ?", (student_id,)).fetchone()
            merged_p = _merge_prefs(_parse_prefs(st_row["prefs_json"] if st_row else "{}"), req.prefs)
            conn.execute(
                "UPDATE students SET prefs_json = ? WHERE id = ?",
                (json.dumps(merged_p, ensure_ascii=False), student_id),
            )

        for sh in (req.paper_sheets or [])[:20]:
            if not isinstance(sh, dict) or not sh.get("seedCode"):
                continue
            conn.execute(
                """
                INSERT OR IGNORE INTO paper_sheets (
                    student_id, seed_code, title, stage, date_str, problems_json,
                    wrong_ids_json, slow_ids_json, reviewed_at, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    student_id,
                    str(sh.get("seedCode"))[:24],
                    str(sh.get("title") or "口算题单")[:120],
                    str(sh.get("stage") or "carry20")[:24],
                    str(sh.get("dateStr") or "")[:24],
                    json.dumps((sh.get("problems") or [])[:60], ensure_ascii=False),
                    json.dumps((sh.get("wrongIds") or [])[:60], ensure_ascii=False),
                    json.dumps((sh.get("slowIds") or [])[:60], ensure_ascii=False),
                    int((sh.get("reviewedAt") or 0) / 1000),
                    int((sh.get("createdAt") or now * 1000) / 1000),
                ),
            )

        for dm in (req.daily_missions or [])[:40]:
            if isinstance(dm, dict) and dm.get("id"):
                _upsert_daily_mission(conn, student_id, dm, now)

    return {"ok": True, "merged_facts": merged_facts, "merged_days": merged_days}


@app.post("/api/students/{student_id}/daily-missions")
def save_daily_mission(student_id: int, req: DailyMissionReq, request: Request) -> dict[str, Any]:
    """保存或更新一次「今日任务」完成分析记录，供家长端跨设备查看与历史选择。"""
    now = int(time.time())
    with db_session() as conn:
        fam = _get_current_family(request, conn)
        _get_owned_student(conn, fam["id"], student_id)
        _upsert_daily_mission(conn, student_id, req.model_dump(), now)
    return {"ok": True, "id": req.id}


@app.get("/api/students/{student_id}/daily-missions")
def list_daily_missions(student_id: int, request: Request) -> dict[str, Any]:
    with db_session() as conn:
        fam = _get_current_family(request, conn)
        _get_owned_student(conn, fam["id"], student_id)
        return {"missions": _list_daily_missions(conn, student_id)}


@app.post("/api/students/{student_id}/paper-sheets")
def save_paper_sheets(student_id: int, req: PaperSheetsBatchReq, request: Request) -> dict[str, Any]:
    """打印时保存卷号与题单内容，便于家长后续按卷号回录纸质卷错题。"""
    now = int(time.time())
    saved = 0
    with db_session() as conn:
        fam = _get_current_family(request, conn)
        _get_owned_student(conn, fam["id"], student_id)
        for item in (req.sheets or [])[:10]:
            conn.execute(
                """
                INSERT INTO paper_sheets (
                    student_id, seed_code, title, stage, date_str, problems_json,
                    wrong_ids_json, slow_ids_json, reviewed_at, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, '[]', '[]', 0, ?)
                ON CONFLICT(student_id, seed_code)
                DO UPDATE SET title = excluded.title, stage = excluded.stage,
                              date_str = excluded.date_str, problems_json = excluded.problems_json
                """,
                (
                    student_id,
                    item.seed_code[:24],
                    item.title[:120],
                    item.stage[:24],
                    item.date_str[:24],
                    json.dumps((item.problems or [])[:60], ensure_ascii=False),
                    now,
                ),
            )
            saved += 1
    return {"ok": True, "saved": saved}


@app.get("/api/students/{student_id}/paper-sheets")
def list_paper_sheets(student_id: int, request: Request) -> dict[str, Any]:
    with db_session() as conn:
        fam = _get_current_family(request, conn)
        _get_owned_student(conn, fam["id"], student_id)
        rows = conn.execute(
            """
            SELECT seed_code, title, stage, date_str, problems_json, wrong_ids_json, slow_ids_json, reviewed_at, created_at
            FROM paper_sheets
            WHERE student_id = ?
            ORDER BY created_at DESC
            LIMIT 20
            """,
            (student_id,),
        ).fetchall()
        return {
            "sheets": [
                {
                    "seedCode": r["seed_code"],
                    "title": r["title"],
                    "stage": r["stage"],
                    "dateStr": r["date_str"],
                    "problems": json.loads(r["problems_json"] or "[]"),
                    "wrongIds": json.loads(r["wrong_ids_json"] or "[]"),
                    "slowIds": json.loads(r["slow_ids_json"] or "[]"),
                    "reviewedAt": int(r["reviewed_at"] or 0) * 1000,
                    "createdAt": int(r["created_at"] or 0) * 1000,
                }
                for r in rows
            ]
        }


@app.post("/api/students/{student_id}/paper-sheets/{seed_code}/review")
def review_paper_sheet(student_id: int, seed_code: str, req: PaperReviewReq, request: Request) -> dict[str, Any]:
    """纸质卷批改错题/慢题回录：自动更新熟练度矩阵与举一反三薄弱队列。"""
    now = int(time.time())
    date_str = req.date_str if re.match(r"^\d{4}-\d{2}-\d{2}$", req.date_str or "") else _today_str()
    wrong_set = {str(x) for x in (req.wrong_ids or [])}
    slow_set = {str(x) for x in (req.slow_ids or [])} - wrong_set

    with db_session() as conn:
        fam = _get_current_family(request, conn)
        _get_owned_student(conn, fam["id"], student_id)
        sheet = conn.execute(
            "SELECT * FROM paper_sheets WHERE student_id = ? AND seed_code = ?",
            (student_id, seed_code[:24]),
        ).fetchone()
        if not sheet:
            raise HTTPException(status_code=404, detail="未找到该纸质卷号档案")

        problems = json.loads(sheet["problems_json"] or "[]")
        stage = sheet["stage"] or "carry20"
        updated_count = 0

        for p in problems:
            fid = str(p.get("id") or "")
            if not fid:
                continue
            is_wrong = fid in wrong_set
            is_slow = fid in slow_set
            if not is_wrong and not is_slow:
                continue

            a = int(p.get("a") or 0)
            b = int(p.get("b") or 0)
            op = str(p.get("op") or "+")
            ans = int(p.get("ans") or 0)
            kind = str(p.get("kind") or "normal")
            tags = extract_skill_tags(a, b, op, kind)
            sim_ms = 6500 if is_wrong else 5200

            conn.execute(
                """
                INSERT INTO attempt_logs (
                    student_id, fact_id, a, b, op, ans, kind, stage,
                    skill_tags_json, is_correct, first_key_ms, total_ms,
                    backspace_count, hint_level, wrong_inputs_json, source, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, '[]', 'paper', ?)
                """,
                (student_id, fid, a, b, op, ans, kind, stage, json.dumps(tags, ensure_ascii=False), 0 if is_wrong else 1, sim_ms, sim_ms, now),
            )

            prev = conn.execute(
                "SELECT * FROM fact_mastery WHERE student_id = ? AND fact_id = ?",
                (student_id, fid),
            ).fetchone()
            upd = compute_mastery_update(prev, not is_wrong, sim_ms, sim_ms, 0, 0, now)
            mark = "weak" if is_wrong else (prev["manual_mark"] if prev else "")
            score = min(upd["mastery_score"], 28.0) if is_wrong else min(upd["mastery_score"], 56.0)

            if prev:
                conn.execute(
                    """
                    UPDATE fact_mastery
                    SET attempts = attempts + 1,
                        correct = correct + ?,
                        wrong = wrong + ?,
                        total_first_ms = total_first_ms + ?,
                        total_ms = total_ms + ?,
                        mastery_score = ?,
                        interval_days = 0,
                        next_review_at = ?,
                        manual_mark = ?,
                        last_seen_at = ?
                    WHERE student_id = ? AND fact_id = ?
                    """,
                    (0 if is_wrong else 1, 1 if is_wrong else 0, sim_ms, sim_ms, score, now + 3600, mark, now, student_id, fid),
                )
            else:
                conn.execute(
                    """
                    INSERT INTO fact_mastery (
                        student_id, fact_id, a, b, op, ans, kind,
                        attempts, correct, wrong, total_first_ms, total_ms,
                        mastery_score, interval_days, next_review_at, manual_mark, last_seen_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 0, ?, ?, ?)
                    """,
                    (student_id, fid, a, b, op, ans, kind, 0 if is_wrong else 1, 1 if is_wrong else 0, sim_ms, sim_ms, score, now + 3600, mark, now),
                )
            updated_count += 1

        conn.execute(
            """
            UPDATE paper_sheets
            SET wrong_ids_json = ?, slow_ids_json = ?, reviewed_at = ?
            WHERE student_id = ? AND seed_code = ?
            """,
            (json.dumps(sorted(wrong_set)), json.dumps(sorted(slow_set)), now, student_id, seed_code[:24]),
        )

        # 顺手完成今日纸质卷打卡
        conn.execute(
            """
            INSERT INTO daily_checkins (student_id, date_str, online_count, printed_count, best_time_sec)
            VALUES (?, ?, 0, 1, ?)
            ON CONFLICT(student_id, date_str)
            DO UPDATE SET printed_count = MAX(daily_checkins.printed_count, 1)
            """,
            (student_id, date_str, req.duration_sec if (req.duration_sec and req.duration_sec > 0) else None),
        )

    return {
        "ok": True,
        "seed_code": seed_code,
        "updated_facts": updated_count,
        "wrong_count": len(wrong_set),
        "slow_count": len(slow_set),
    }


@app.get("/api/students/{student_id}/diagnosis")
def get_diagnosis(student_id: int, request: Request) -> dict[str, Any]:
    with db_session() as conn:
        fam = _get_current_family(request, conn)
        _get_owned_student(conn, fam["id"], student_id)
        return build_diagnosis_report(conn, student_id)


@app.get("/api/students/{student_id}/adaptive-set")
def get_adaptive_set(
    student_id: int,
    request: Request,
    count: int = 18,
    include_borrow: bool = True,
) -> dict[str, Any]:
    with db_session() as conn:
        fam = _get_current_family(request, conn)
        _get_owned_student(conn, fam["id"], student_id)
        return generate_adaptive_set(conn, student_id, count=count, include_borrow=include_borrow)


# 本地启动 uvicorn server.main:app 时自动托管前端静态文件（生产环境由 Nginx 拦截静态资源）
from pathlib import Path as _StaticPath  # noqa: E402

_FRONTEND_DIR = _StaticPath(__file__).resolve().parent.parent
if (_FRONTEND_DIR / "index.html").exists():
    app.mount("/", StaticFiles(directory=str(_FRONTEND_DIR), html=True), name="frontend")
