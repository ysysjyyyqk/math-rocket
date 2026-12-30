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
    build_diagnosis_report,
    classify_mastery_status,
    compute_mastery_update,
    extract_skill_tags,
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
    first_key_ms: int = Field(default=0, ge=0, le=120000)
    total_ms: int = Field(default=0, ge=0, le=120000)
    backspace_count: int = Field(default=0, ge=0, le=50)
    hint_level: int = Field(default=0, ge=0, le=3)
    wrong_inputs: list[int | str] = Field(default_factory=list)
    source: str = Field(default="online", max_length=20)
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
    return out


# ==================== 辅助方法 ====================

def _today_str() -> str:
    # 使用东八区日期（与本地家庭使用习惯一致）
    tz = datetime.timezone(datetime.timedelta(hours=8))
    return datetime.datetime.now(tz).strftime("%Y-%m-%d")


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
            "checkins": checkins_map,
            "paperSheets": paper_sheets,
            "totalPrintedSheets": total_printed,
            "streakDays": _compute_streak(checkins_map),
        }


@app.post("/api/students/{student_id}/attempts")
def log_attempt(student_id: int, req: AttemptReq, request: Request) -> dict[str, Any]:
    now = int(time.time())
    date_str = req.date_str if re.match(r"^\d{4}-\d{2}-\d{2}$", req.date_str or "") else _today_str()
    tags = extract_skill_tags(req.a, req.b, req.op, req.kind)
    wrongs = [x if isinstance(x, int) else str(x)[:8] for x in (req.wrong_inputs or [])[:8]]

    with db_session() as conn:
        fam = _get_current_family(request, conn)
        _get_owned_student(conn, fam["id"], student_id)

        conn.execute(
            """
            INSERT INTO attempt_logs (
                student_id, fact_id, a, b, op, ans, kind, stage,
                skill_tags_json, is_correct, first_key_ms, total_ms,
                backspace_count, hint_level, wrong_inputs_json, source, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
                1 if req.is_correct else 0,
                req.first_key_ms,
                req.total_ms,
                req.backspace_count,
                req.hint_level,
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
            is_correct=req.is_correct,
            first_key_ms=req.first_key_ms,
            total_ms=req.total_ms,
            backspace_count=req.backspace_count,
            hint_level=req.hint_level,
            now_ts=now,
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
                    backspace_total = backspace_total + ?,
                    hint_used_total = hint_used_total + ?,
                    mastery_score = ?,
                    interval_days = ?,
                    next_review_at = ?,
                    manual_mark = ?,
                    last_seen_at = ?
                WHERE student_id = ? AND fact_id = ?
                """,
                (
                    1 if req.is_correct else 0,
                    0 if req.is_correct else 1,
                    upd["clamped_first_ms"],
                    upd["clamped_total_ms"],
                    req.backspace_count,
                    1 if req.hint_level > 0 else 0,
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
                    attempts, correct, wrong, total_first_ms, total_ms,
                    backspace_total, hint_used_total, mastery_score,
                    interval_days, next_review_at, manual_mark, last_seen_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    student_id,
                    req.fact_id,
                    req.a,
                    req.b,
                    req.op,
                    req.ans,
                    req.kind,
                    1 if req.is_correct else 0,
                    0 if req.is_correct else 1,
                    upd["clamped_first_ms"],
                    upd["clamped_total_ms"],
                    req.backspace_count,
                    1 if req.hint_level > 0 else 0,
                    upd["mastery_score"],
                    upd["interval_days"],
                    upd["next_review_at"],
                    upd["manual_mark"],
                    now,
                ),
            )

        # 更新今日打卡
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
            "mastery_score": new_row["mastery_score"],
            "status": classify_mastery_status(new_row),
            "skill_tags": tags,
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

    return {"ok": True, "merged_facts": merged_facts, "merged_days": merged_days}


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
