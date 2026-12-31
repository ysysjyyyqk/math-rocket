"""
gemini_ai.py — 数学小飞船 · Google Gemini 多模态 AI 助教服务（零第三方 SDK 依赖）

提供 5 项围绕一年级儿童与家长体验优化的 AI 能力：
1. 温柔一年级女老师原生语音朗读（Gemini Native TTS + 服务端磁盘缓存）
2. 魔法小老师双层伴学（换恐龙/乐高/太空/小猫故事讲题 + 一步步苏格拉底引导）
3. 儿童语音直问老师（Gemini 原生音频理解，一年级不会打字也能开口问）
4. 家长拍照识试卷/错题（Gemini Vision 自动归类四大模块并映射本站同款题型）
5. 家长本周学情辅导建议（结合算术热力图与四大综合模块生成 3 条落地实操建议）

安全原则：API Key 仅从环境变量或本机 .env 读取，绝不返回、打印或写入日志。
"""

from __future__ import annotations

import ast
import base64
import hashlib
import json
import os
import random
import re
import struct
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
TTS_CACHE_DIR = Path(os.environ.get("MATH_ROCKET_TTS_CACHE", str(ROOT_DIR / "data" / "tts_cache")))
MAX_TTS_CACHE_FILES = 2500

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"

# 全线 Gemini 4 推理与视觉分路策略（基于实测速度与零误报精度）
# 1. 儿童实时伴学（讲故事 / 一步步引导 / 语音问老师）：gemini-4-helium (LOW) ~2~3s 极速响应，备选 gemini-4-carbon (LOW)
KID_TUTOR_MODEL = os.environ.get("GEMINI_KID_MODEL", "gemini-4-helium")
KID_TUTOR_THINKING = os.environ.get("GEMINI_KID_THINKING", "LOW")
KID_TUTOR_FALLBACK_MODEL = "gemini-4-carbon"
KID_TUTOR_FALLBACK_THINKING = "LOW"

# 2. 家长拍试卷精阅：gemini-4-neon (MEDIUM) 极致细节零误判；家长对话/周建议走 LOW 快速出稿
VISION_PRO_MODEL = os.environ.get("GEMINI_VISION_MODEL", "gemini-4-neon")
VISION_PRO_THINKING = os.environ.get("GEMINI_VISION_THINKING", "MEDIUM")
VISION_FALLBACK_MODEL = "gemini-4-carbon"
VISION_FALLBACK_THINKING = "LOW"

# 3. 温柔一年级女老师原生语音 TTS（Gemini 4 暂无独立 TTS 模型）：
#    固定读题/口诀用高保真 Pro TTS + 磁盘永久缓存（二次 2ms 秒播）；
#    AI 现场新编故事用轻量快速 Flash TTS（约 3~4s 出声）
TTS_HIGH_MODEL = os.environ.get("GEMINI_TTS_MODEL", "gemini-2.5-pro-preview-tts")
TTS_FAST_MODEL = os.environ.get("GEMINI_TTS_FAST_MODEL", "gemini-2.5-flash-preview-tts")
TTS_FALLBACK_MODEL = "gemini-2.5-flash-preview-tts"
TTS_VOICE_NAME = os.environ.get("GEMINI_TTS_VOICE", "Aoede")

# 本站 18 种互动题型注册表，用于拍照识错题后一键直达对应同款练习
KNOWN_PRACTICE_KINDS = {
    "clockRead": ("num", "认识钟表（整时/半时/快几时/过1小时）"),
    "abacusOrSticks": ("num", "看图写数（计数器占位0/小棒/果盘）"),
    "compareRows": ("num", "比多少（一一对应）"),
    "maxFillBlank": ("num", "括号逆向填空与最大能填几"),
    "cubeCount": ("space", "3D 积木分层数数（含隐藏底层方块）"),
    "cubeMissing": ("space", "拼成较大正方体至少还缺几个"),
    "grid3x3Tap": ("space", "九宫格上下左右位置方位（含反向表述）"),
    "solidFeature": ("space", "折纸围立体/积木稳放/立体印平面"),
    "flatCountPic": ("space", "数平面图形拼图"),
    "solidSeq": ("logic", "立体图形周期排列规律"),
    "equalReverse": ("logic", "同样多反推剩余或消耗"),
    "scaleWeight": ("logic", "跷跷板天平轻重推理"),
    "dotPattern": ("logic", "点阵图形与数列递增规律"),
    "bracePict": ("apply", "大括号问号看图列式"),
    "onePicThreeEq": ("apply", "一图三式（1道加法+2道减法）"),
    "queueStory": ("apply", "排队问题（前后+1/重叠-1/之间-1）"),
    "cubeWordSub": ("apply", "3D 积木计数结合减法应用题"),
    "storyReverseOrMove": ("apply", "逆向求原来有多少/移多补少"),
}

_rate_lock = threading.Lock()
_rate_buckets: dict[str, list[float]] = {}
_tutor_cache_lock = threading.Lock()
_tutor_cache: dict[str, dict[str, Any]] = {}
MAX_TUTOR_CACHE = 180
_tts_inflight_lock = threading.Lock()
_tts_inflight_events: dict[str, threading.Event] = {}
_cached_key: str | None = None


def _load_api_key() -> str:
    global _cached_key
    env_key = (os.environ.get("GEMINI_API_KEY") or "").strip()
    if env_key:
        return env_key
    if _cached_key is not None:
        return _cached_key
    env_file = ROOT_DIR / ".env"
    if env_file.exists():
        try:
            for raw in env_file.read_text(encoding="utf-8").splitlines():
                line = raw.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                if k.strip() == "GEMINI_API_KEY":
                    val = v.strip().strip('"').strip("'")
                    if val:
                        _cached_key = val
                        return val
        except OSError:
            pass
    _cached_key = ""
    return ""


def is_ai_enabled() -> bool:
    return bool(_load_api_key())


def get_ai_status() -> dict[str, Any]:
    enabled = is_ai_enabled()
    return {
        "enabled": enabled,
        "provider": "Google Gemini 4" if enabled else "",
        "models": {
            "tutor": f"{KID_TUTOR_MODEL} ({KID_TUTOR_THINKING})",
            "vision": f"{VISION_PRO_MODEL} ({VISION_PRO_THINKING})",
            "tts_cached": TTS_HIGH_MODEL,
            "tts_live": TTS_FAST_MODEL,
        } if enabled else {},
        "features": ["tts", "tutor", "voice_qa", "photo_scan", "weekly_advice", "parent_copilot"] if enabled else [],
    }


def check_rate_limit(client_key: str, max_per_min: int = 45) -> bool:
    now = time.time()
    cutoff = now - 60.0
    with _rate_lock:
        arr = [ts for ts in _rate_buckets.get(client_key, []) if ts >= cutoff]
        if len(arr) >= max_per_min:
            _rate_buckets[client_key] = arr
            return False
        arr.append(now)
        _rate_buckets[client_key] = arr
        return True


def _gemini_post(model: str, payload: dict[str, Any], timeout: int = 28) -> dict[str, Any]:
    api_key = _load_api_key()
    if not api_key:
        raise RuntimeError("AI 服务尚未配置密钥")
    url = f"{GEMINI_API_BASE}/{model}:generateContent"
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        err_code = exc.code
        try:
            detail = exc.read().decode("utf-8", "replace")[:240]
        except Exception:
            detail = ""
        # 绝不暴露任何密钥，仅返回友好错误码
        raise RuntimeError(f"Gemini 接口返回 HTTP {err_code}: {detail}") from None
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Gemini 网络请求失败: {exc.reason}") from None


def _gemini_post_with_fallback(
    primary: tuple[str, str],
    fallback: tuple[str, str],
    payload: dict[str, Any],
    timeout: int = 35,
) -> dict[str, Any]:
    last_err: Exception | None = None
    for model, thinking_level in (primary, fallback):
        p = json.loads(json.dumps(payload, ensure_ascii=False))
        gen_cfg = p.setdefault("generationConfig", {})
        if thinking_level:
            gen_cfg["thinkingConfig"] = {"thinkingLevel": thinking_level}
        try:
            return _gemini_post(model, p, timeout=timeout)
        except Exception as exc:
            last_err = exc
            continue
    raise RuntimeError(f"Gemini 4 模型调用失败: {last_err}")


def _extract_text(resp: dict[str, Any]) -> str:
    cands = resp.get("candidates") or []
    if not cands:
        return ""
    parts = (cands[0].get("content") or {}).get("parts") or []
    # 严格跳过 Gemini 4 内部 thought 思考段落，只取最终答复文本
    texts = [str(p.get("text") or "") for p in parts if "text" in p and not p.get("thought")]
    return "\n".join(texts).strip()


def _parse_json_safe(raw: str) -> dict[str, Any]:
    txt = (raw or "").strip()
    if txt.startswith("```"):
        txt = re.sub(r"^```(?:json)?\s*", "", txt)
        txt = re.sub(r"\s*```$", "", txt)
    try:
        val = json.loads(txt)
        return val if isinstance(val, dict) else {}
    except Exception:
        m = re.search(r"\{[\s\S]*\}", txt)
        if m:
            try:
                val = json.loads(m.group(0))
                return val if isinstance(val, dict) else {}
            except Exception:
                pass
    return {}


def _pcm16_to_wav(pcm_bytes: bytes, sample_rate: int = 24000, channels: int = 1, bits: int = 16) -> bytes:
    byte_rate = sample_rate * channels * (bits // 8)
    block_align = channels * (bits // 8)
    data_size = len(pcm_bytes)
    header = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF",
        36 + data_size,
        b"WAVE",
        b"fmt ",
        16,
        1,
        channels,
        sample_rate,
        byte_rate,
        block_align,
        bits,
        b"data",
        data_size,
    )
    return header + pcm_bytes


def _prune_tts_cache() -> None:
    try:
        files = sorted(
            [*TTS_CACHE_DIR.glob("*.mp3"), *TTS_CACHE_DIR.glob("*.wav")],
            key=lambda p: p.stat().st_mtime,
        )
        if len(files) > MAX_TTS_CACHE_FILES:
            for p in files[: len(files) - MAX_TTS_CACHE_FILES]:
                p.unlink(missing_ok=True)
    except OSError:
        pass


try:
    import lameenc  # type: ignore
except Exception:  # pragma: no cover - 未安装时自动回退 WAV
    lameenc = None

TTS_MP3_BITRATE = int(os.environ.get("MATH_ROCKET_TTS_KBPS", "40"))


def _pcm16_to_mp3(pcm_bytes: bytes, sample_rate: int = 24000) -> bytes | None:
    """把 Gemini 返回的 16bit PCM 压成 40kbps MP3（体积只有 WAV 的 1/10，手机弱网也能秒开）。"""
    if lameenc is None:
        return None
    try:
        enc = lameenc.Encoder()
        enc.set_bit_rate(TTS_MP3_BITRATE)
        enc.set_in_sample_rate(sample_rate)
        enc.set_channels(1)
        enc.set_quality(5)
        return bytes(enc.encode(pcm_bytes) + enc.flush())
    except Exception:
        return None


def audio_mime_for(data: bytes) -> str:
    if data[:4] == b"RIFF":
        return "audio/wav"
    return "audio/mpeg"


_TTS_SPLIT_RE = re.compile(r"[^。！？!?；;\n]+[。！？!?；;\n]*")


def split_tts_chunks(text: str, min_len: int = 10, max_len: int = 46) -> list[str]:
    """按句切分朗读文本（首句尽量短，让老师更快开口；后续句在播放前一句时并行生成）。

    注意：前端 reminder.js 的 splitTtsChunks 与此算法保持一致。
    """
    clean = re.sub(r"\s+", " ", (text or "").strip())[:280]
    if not clean:
        return []
    pieces: list[str] = []
    for seg in _TTS_SPLIT_RE.findall(clean):
        seg = seg.strip()
        if not seg:
            continue
        while len(seg) > max_len:
            cut = max(seg.rfind("，", 0, max_len), seg.rfind(",", 0, max_len))
            cut = cut + 1 if cut >= min_len else max_len
            pieces.append(seg[:cut].strip())
            seg = seg[cut:].strip()
        if seg:
            pieces.append(seg)
    merged: list[str] = []
    for p in pieces:
        if merged and len(merged[-1]) < min_len and len(merged[-1]) + len(p) <= max_len:
            merged[-1] = merged[-1] + p
        else:
            merged.append(p)
    if len(merged) >= 2 and len(merged[-1]) < 4:
        merged[-2] = merged[-2] + merged[-1]
        merged.pop()
    return merged or [clean]


def prewarm_tts_chunks(chunks: list[str], style: str = "coach") -> None:
    """后台并行预生成整段讲解的每一句语音（与前端请求共用并发去重锁与磁盘缓存）。"""
    for ch in chunks[:6]:
        threading.Thread(
            target=lambda c=ch: _safe_tts(c, style),
            daemon=True,
        ).start()


def _safe_tts(text: str, style: str) -> None:
    try:
        synthesize_teacher_tts(text, style=style)
    except Exception:
        pass


def synthesize_teacher_tts(text: str, style: str = "read") -> bytes:
    clean = re.sub(r"\s+", " ", (text or "").strip())[:280]
    if not clean:
        raise ValueError("朗读文本不能为空")

    # 口语化预处理数学符号，让老师读得最自然
    spoken = (
        clean.replace("−", "减")
        .replace("+", "加")
        .replace("=", "等于")
        .replace("<", "小于")
        .replace(">", "大于")
        .replace("☆", "五角星")
        .replace("△", "三角形")
        .replace("○", "圆形")
        .replace("□", "正方形")
        .replace("◇", "菱形")
        .replace("（　）", "括号")
        .replace("（　　）", "括号")
    )

    style_key = style if style in ("read", "coach", "praise") else "read"
    fmt = "mp3" if lameenc is not None else "wav"
    cache_hash = hashlib.sha256(f"{TTS_VOICE_NAME}|{style_key}|{fmt}{TTS_MP3_BITRATE}|{spoken}".encode("utf-8")).hexdigest()[:28]
    TTS_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_path = TTS_CACHE_DIR / f"{cache_hash}.{fmt}"
    if cache_path.exists():
        try:
            cache_path.touch(exist_ok=True)
            return cache_path.read_bytes()
        except OSError:
            pass

    # 同文本并发去重：若预热请求正在生成同一段音频，直接等待其落盘后秒回，避免重复调 Gemini 与双倍耗时
    wait_event: threading.Event | None = None
    with _tts_inflight_lock:
        if cache_hash in _tts_inflight_events:
            wait_event = _tts_inflight_events[cache_hash]
        else:
            _tts_inflight_events[cache_hash] = threading.Event()
    if wait_event is not None:
        wait_event.wait(timeout=18.0)
        if cache_path.exists():
            try:
                return cache_path.read_bytes()
            except OSError:
                pass
        with _tts_inflight_lock:
            _tts_inflight_events[cache_hash] = threading.Event()

    style_prompts = {
        "read": "请用温柔、耐心、发音标准清晰、语速略慢的小学一年级女老师语气，直接朗读下面这段内容，不要增加任何多余的字：",
        "coach": "请用亲切温柔、带着鼓励笑意的小学一年级女老师语气，像给 6 岁小朋友讲小秘密一样清晰朗读下面这段讲解，不要增减文字：",
        "praise": "请用开心、温暖、充满表扬感的小学一年级女老师语气朗读下面这句话，不要增减文字：",
    }

    payload = {
        "contents": [{"parts": [{"text": f"{style_prompts[style_key]}\n{spoken}"}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {
                "voiceConfig": {
                    "prebuiltVoiceConfig": {
                        "voiceName": TTS_VOICE_NAME,
                    }
                }
            },
        },
    }

    # 全场景优先走极速 Flash TTS（实测 2~4s 出声，远快于 Pro 的 13s+，并永久落盘缓存实现二次 <50ms 秒播）
    tts_chain = (TTS_FAST_MODEL, TTS_HIGH_MODEL)
    last_err: Exception | None = None
    try:
        for model in tts_chain:
            try:
                resp = _gemini_post(model, payload, timeout=14)
                cands = resp.get("candidates") or []
                parts = (cands[0].get("content") or {}).get("parts") or [] if cands else []
                for p in parts:
                    inline = p.get("inlineData")
                    if inline and inline.get("data"):
                        raw_audio = base64.b64decode(inline["data"])
                        mime = str(inline.get("mimeType") or "").lower()
                        rate_m = re.search(r"rate=(\d+)", mime)
                        sr = int(rate_m.group(1)) if rate_m else 24000
                        pcm = raw_audio[44:] if ("wav" in mime and raw_audio[:4] == b"RIFF") else raw_audio
                        out_bytes = _pcm16_to_mp3(pcm, sample_rate=sr) if fmt == "mp3" else None
                        if not out_bytes:
                            out_bytes = raw_audio if "wav" in mime else _pcm16_to_wav(raw_audio, sample_rate=sr)
                        try:
                            cache_path.write_bytes(out_bytes)
                            _prune_tts_cache()
                        except OSError:
                            pass
                        return out_bytes
            except Exception as exc:
                last_err = exc
                continue
        raise RuntimeError(f"语音生成暂时不可用: {last_err}")
    finally:
        with _tts_inflight_lock:
            ev = _tts_inflight_events.pop(cache_hash, None)
            if ev:
                ev.set()


def generate_kid_tutor(
    *,
    mode: str,
    theme: str,
    module: str,
    kind_key: str,
    prompt: str,
    correct_answer: str,
    coach_text: str,
    wrong_answer: str = "",
) -> dict[str, Any]:
    theme_meta = {
        "dino": ("小恐龙乐园", "🦕"),
        "lego": ("乐高积木城堡", "🧱"),
        "space": ("太空小飞船", "🚀"),
        "cat": ("软萌小猫咪", "🐱"),
    }
    theme_label, theme_emoji = theme_meta.get(theme, ("乐高积木城堡", "🧱"))

    if mode == "socratic":
        task_instruction = (
            "你是一位超会用动画分镜讲数学的小学一年级女老师。小朋友卡住了，千万不要长篇大论，"
            f"请把解题过程拆成【恰好 3 步】极简动画分镜，融入「{theme_label}」比喻：\n"
            "- 第 1 步：点破看图/审题第一步（不剧透答案）；\n"
            "- 第 2 步：提出 1 个 6 岁孩子一眼能答出的小问题引导思考（不剧透最终答案）；\n"
            "- 第 3 步：给出鼓励和检查诀窍（仍保留让孩子自己点选项的成就感）。\n"
            "硬要求：每步 caption 必须 ≤ 16 个中文字（超大屏幕一眼扫完），speak 必须 ≤ 26 个中文字（口语温柔）。"
        )
    else:
        task_instruction = (
            "你是一位超会用动画连环画讲数学的小学一年级女老师。请严格以【标准答案】和【正确思路】为准"
            "（绝不能算错或改变数字！），用「" + theme_label + "」小场景把解法拆成【恰好 3 步】极简分镜：\n"
            "- 第 1 步：把题目画面变成可爱场景；\n"
            "- 第 2 步：演示最关键的一步动作（如拆开、对齐、加一/减一、合起来）；\n"
            "- 第 3 步：亮出清晰结论。\n"
            "硬要求：绝不堆砌长段落！每步 caption 严格 ≤ 16 个中文字，speak 严格 ≤ 28 个中文字。"
            "若是加减数量小故事（数字 ≤ 16），可在对应步骤填写 items_a、items_b 和 op（\"+\"|\"-\"|\"move\"|\"compare\"|\"none\"），"
            "其余空间/钟表/规律题把 op 设为 \"none\" 即可。"
        )

    user_msg = (
        f"【题目】{prompt}\n"
        f"【所属模块】{module} / {kind_key}\n"
        f"【标准答案（绝对准确，不可改动）】{correct_answer}\n"
        f"【核心思路】{coach_text}\n"
        + (f"【孩子刚才误选了】{wrong_answer}\n" if wrong_answer else "")
        + "\n请只返回严格 JSON："
        "{\"title\":\"8~14字标题\",\"theme_emoji\":\"" + theme_emoji + "\","
        "\"steps\":["
        "{\"badge\":\"第1步\",\"caption\":\"≤16字屏幕短字幕\",\"speak\":\"≤26字口语朗读\",\"formula\":\"可选简短算式或空串\",\"items_a\":0,\"items_b\":0,\"op\":\"none\"},"
        "{\"badge\":\"第2步\",\"caption\":\"...\",\"speak\":\"...\",\"formula\":\"\",\"items_a\":0,\"items_b\":0,\"op\":\"none\"},"
        "{\"badge\":\"第3步\",\"caption\":\"...\",\"speak\":\"...\",\"formula\":\"\",\"items_a\":0,\"items_b\":0,\"op\":\"none\"}"
        "],\"tip\":\"≤14字顺口溜\"}"
    )

    cache_key = hashlib.sha256(
        f"v2sb|{mode}|{theme}|{kind_key}|{prompt[:80]}|{correct_answer}|{wrong_answer}".encode("utf-8")
    ).hexdigest()[:24]
    with _tutor_cache_lock:
        hit = _tutor_cache.get(cache_key)
        if hit:
            return dict(hit)
    payload = {
        "systemInstruction": {"parts": [{"text": task_instruction}]},
        "contents": [{"parts": [{"text": user_msg}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.6,
            "maxOutputTokens": 1024,
        },
    }
    resp = _gemini_post_with_fallback(
        (KID_TUTOR_MODEL, KID_TUTOR_THINKING),
        (KID_TUTOR_FALLBACK_MODEL, KID_TUTOR_FALLBACK_THINKING),
        payload,
        timeout=20,
    )
    data = _parse_json_safe(_extract_text(resp))
    title = str(data.get("title") or "").strip() or ("🪜 一步步想一想" if mode == "socratic" else "🦄 魔法老师小剧场")
    tip = str(data.get("tip") or "").strip() or "慢慢想，你一定可以的！"
    raw_steps = data.get("steps") if isinstance(data.get("steps"), list) else []

    steps: list[dict[str, Any]] = []
    for idx, st in enumerate(raw_steps[:4]):
        if not isinstance(st, dict):
            continue
        cap = re.sub(r"\s+", " ", str(st.get("caption") or "").strip())[:24]
        spk = re.sub(r"\s+", " ", str(st.get("speak") or cap).strip())[:48]
        if not cap and not spk:
            continue
        op_val = str(st.get("op") or "none").strip()
        if op_val not in ("+", "-", "move", "compare", "none"):
            op_val = "none"
        try:
            ia = max(0, min(20, int(st.get("items_a") or 0)))
        except Exception:
            ia = 0
        try:
            ib = max(0, min(20, int(st.get("items_b") or 0)))
        except Exception:
            ib = 0
        steps.append(
            {
                "badge": str(st.get("badge") or f"第 {idx + 1} 步")[:10],
                "caption": cap or spk[:18],
                "speak": spk or cap,
                "formula": str(st.get("formula") or "").strip()[:24],
                "items_a": ia,
                "items_b": ib,
                "op": op_val,
                "emoji": theme_emoji,
            }
        )

    if not steps:
        fallback_chunks = split_tts_chunks(str(data.get("reply") or coach_text or tip))[:3]
        for idx, ch in enumerate(fallback_chunks):
            steps.append(
                {
                    "badge": f"第 {idx + 1} 步",
                    "caption": ch[:20],
                    "speak": ch,
                    "formula": "",
                    "items_a": 0,
                    "items_b": 0,
                    "op": "none",
                    "emoji": theme_emoji,
                }
            )

    reply = " ".join(s["speak"] for s in steps).strip() or coach_text
    # 每步台词只有 15~26 字，按步并行预热后，点开第 1 步几乎秒出声！
    tts_chunks = [s["speak"] for s in steps if s.get("speak")]
    result = {
        "title": title,
        "theme_emoji": theme_emoji,
        "steps": steps,
        "reply": reply,
        "tip": tip,
        "mode": mode,
        "theme": theme,
        "tts_chunks": tts_chunks,
    }
    prewarm_tts_chunks(tts_chunks, "coach")
    with _tutor_cache_lock:
        if len(_tutor_cache) >= MAX_TUTOR_CACHE:
            _tutor_cache.pop(next(iter(_tutor_cache)))
        _tutor_cache[cache_key] = dict(result)
    return result


def answer_kid_voice_qa(
    *,
    audio_b64: str,
    mime_type: str,
    prompt: str,
    correct_answer: str,
    coach_text: str,
) -> dict[str, Any]:
    clean_b64 = audio_b64.split(",", 1)[-1].strip()
    if not clean_b64 or len(clean_b64) > 3_500_000:
        raise ValueError("录音数据无效或超过大小限制")
    safe_mime = mime_type if mime_type in ("audio/webm", "audio/mp4", "audio/ogg", "audio/wav", "audio/mpeg", "audio/aac") else "audio/webm"

    sys_txt = (
        "你是一位温柔、耐心的小学一年级数学女老师。小朋友正在对着平板麦克风向你提问。"
        "请先听懂这段童声录音在问什么，再严格依据下方给出的【题目】、【标准答案】和【正确思路】"
        "（绝不篡改答案或算错数），用 6~7 岁孩子听得懂的 2~3 句亲切大白话回答小朋友的疑惑（总字数 45~95 字）。"
        "如果录音听不清或没说话，就温柔鼓励孩子再大声问一次，并简单点拨本题思路。"
    )
    ctx_txt = (
        f"【当前题目】{prompt}\n"
        f"【标准答案】{correct_answer}\n"
        f"【正确思路】{coach_text}\n"
        "请只返回 JSON：{\"transcript\":\"听到的孩子提问（听不清写空字符串）\",\"reply\":\"温柔清晰的口语回答\"}"
    )

    payload = {
        "systemInstruction": {"parts": [{"text": sys_txt}]},
        "contents": [{
            "parts": [
                {"inlineData": {"mimeType": safe_mime, "data": clean_b64}},
                {"text": ctx_txt},
            ]
        }],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.45,
            "maxOutputTokens": 2048,
        },
    }
    resp = _gemini_post_with_fallback(
        (KID_TUTOR_MODEL, KID_TUTOR_THINKING),
        (KID_TUTOR_FALLBACK_MODEL, KID_TUTOR_FALLBACK_THINKING),
        payload,
        timeout=30,
    )
    data = _parse_json_safe(_extract_text(resp))
    reply_txt = str(data.get("reply") or "").strip() or f"老师听到了！这道题这样想：{coach_text}"
    chunks = split_tts_chunks(reply_txt)
    prewarm_tts_chunks(chunks, "coach")
    return {
        "transcript": str(data.get("transcript") or "").strip(),
        "reply": reply_txt,
        "tts_chunks": chunks,
    }


def scan_exam_photo(*, image_b64: str, mime_type: str = "image/jpeg", mode: str = "mistakes") -> dict[str, Any]:
    clean_b64 = image_b64.split(",", 1)[-1].strip()
    if not clean_b64 or len(clean_b64) > 5_000_000:
        raise ValueError("图片数据无效或过大，请重新选择图片")
    safe_mime = mime_type if mime_type in ("image/jpeg", "image/png", "image/webp") else "image/jpeg"

    kind_catalog = "\n".join(f"- {k} (模块 {mod}): {desc}" for k, (mod, desc) in KNOWN_PRACTICE_KINDS.items())
    focus_note = (
        "重点找出图里孩子做错、红笔扣分/打叉/圈改的题目；如果图里是空白题或单道练习题没有批改痕迹，就直接识别图里的主要题目。"
        if mode == "mistakes"
        else "逐题分析图中小学一年级数学题目并归类考点。"
    )

    prompt_txt = (
        f"你是一位经验丰富的小学一年级数学教研老师。请仔细查看这张数学试卷或练习照片。{focus_note}\n"
        "请将识别出的每道重点题（最多列出最关键的 5 题）归类到以下四大模块之一：num(数感与钟表)、space(图形与空间)、logic(规律与推理)、apply(图式与应用)，"
        "并从下面本站已有的互动题型里挑选最接近的一个 kind_key：\n"
        f"{kind_catalog}\n\n"
        "请严格返回 JSON：\n"
        "{\n"
        "  \"summary\": \"30~65字家长可读的整体诊断总结（肯定亮点+指出最需要加强的1~2个核心点）\",\n"
        "  \"recommended_module\": \"num|space|logic|apply\",\n"
        "  \"recommended_difficulty\": \"basic|standard|advanced|challenge\",\n"
        "  \"items\": [\n"
        "    {\n"
        "      \"q\": \"题号或位置（如 一、2 或 积木题）\",\n"
        "      \"module\": \"num|space|logic|apply\",\n"
        "      \"kind_key\": \"上述kind_key之一\",\n"
        "      \"topic\": \"6~16字知识点名称\",\n"
        "      \"why_wrong\": \"一句话指出容易出错或扣分的原因\",\n"
        "      \"parent_tip\": \"一句话给家长的实操辅导方法\"\n"
        "    }\n"
        "  ]\n"
        "}"
    )

    payload = {
        "contents": [{
            "parts": [
                {"inlineData": {"mimeType": safe_mime, "data": clean_b64}},
                {"text": prompt_txt},
            ]
        }],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.2,
            "maxOutputTokens": 6144,
        },
    }
    resp = _gemini_post_with_fallback(
        (VISION_PRO_MODEL, VISION_PRO_THINKING),
        (VISION_FALLBACK_MODEL, VISION_FALLBACK_THINKING),
        payload,
        timeout=55,
    )
    data = _parse_json_safe(_extract_text(resp))

    valid_mods = {"num", "space", "logic", "apply"}
    valid_diffs = {"basic", "standard", "advanced", "challenge"}
    clean_items = []
    for raw_it in (data.get("items") or [])[:6]:
        if not isinstance(raw_it, dict):
            continue
        kk = str(raw_it.get("kind_key") or "").strip()
        if kk not in KNOWN_PRACTICE_KINDS:
            kk = "cubeCount"
        mod = str(raw_it.get("module") or "").strip()
        if mod not in valid_mods:
            mod = KNOWN_PRACTICE_KINDS[kk][0]
        clean_items.append({
            "q": str(raw_it.get("q") or "重点题")[:24],
            "module": mod,
            "kind_key": kk,
            "topic": str(raw_it.get("topic") or KNOWN_PRACTICE_KINDS[kk][1])[:32],
            "why_wrong": str(raw_it.get("why_wrong") or "审题或空间/推理步骤易疏忽")[:120],
            "parent_tip": str(raw_it.get("parent_tip") or "用实物演示一遍，再在本站练 3 道同款题巩固。")[:140],
        })

    rec_mod = str(data.get("recommended_module") or "").strip()
    if rec_mod not in valid_mods:
        rec_mod = clean_items[0]["module"] if clean_items else "space"
    rec_diff = str(data.get("recommended_difficulty") or "standard").strip()
    if rec_diff not in valid_diffs:
        rec_diff = "standard"

    return {
        "summary": str(data.get("summary") or "已识别出试卷里的重点考点，可直接点下方按钮在平板练同款题或打印专项卷。"),
        "recommended_module": rec_mod,
        "recommended_difficulty": rec_diff,
        "items": clean_items,
    }


def generate_weekly_parent_advice(stats_payload: dict[str, Any]) -> dict[str, Any]:
    prompt_txt = (
        "你是一位专业、温和的小学一年级数学教研老师。请根据下面这位一年级小朋友近期的全链路在线练习数据"
        "（包含口算与综合 28 题型的中位纯用时、最慢/最快题型、速度×准确度四象限、读题依赖度、看答案补题次数），"
        "给家长写一份简明、实用、有温度的本周家庭辅导建议（绝不焦虑说教，先肯定做得快又准的亮点，再针对最慢或易错具体题型给 5 分钟可执行方案）。\n"
        f"【学习数据摘要】{json.dumps(stats_payload, ensure_ascii=False)}\n\n"
        "请严格返回 JSON：{\"headline\":\"一句温暖总结（25字内）\",\"tips\":[\"建议1（45字内）\",\"建议2（45字内）\",\"建议3（45字内）\"],\"focus_module\":\"num|space|logic|apply\"}"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt_txt}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.5,
            "maxOutputTokens": 3072,
        },
    }
    resp = _gemini_post_with_fallback(
        (KID_TUTOR_MODEL, "LOW"),
        (VISION_FALLBACK_MODEL, VISION_FALLBACK_THINKING),
        payload,
        timeout=30,
    )
    data = _parse_json_safe(_extract_text(resp))
    tips = [str(t).strip() for t in (data.get("tips") or []) if str(t).strip()][:4]
    focus = str(data.get("focus_module") or "space").strip()
    if focus not in ("num", "space", "logic", "apply"):
        focus = "space"
    return {
        "headline": str(data.get("headline") or "每天坚持 5 分钟，算术和思维都在稳稳进步！"),
        "tips": tips or ["每天先做 1 组 10 题算术热身保持手感。", "针对薄弱综合模块每天练 5 题，看完互动图解再试一道同款题。", "周末打印 1 页对应模块专项卷限时完成并当场复盘。"],
        "focus_module": focus,
    }


def _safe_eval_add_sub(expr: str) -> int | None:
    """安全校验小学加减法算式（仅允许整数与 +/- 运算，杜绝错误答案进入试卷）。"""
    clean = (
        str(expr or "")
        .replace("−", "-")
        .replace("－", "-")
        .replace("＋", "+")
        .replace("（", "(")
        .replace("）", ")")
        .strip()
    )
    if not clean or len(clean) > 48 or not re.fullmatch(r"[0-9+\-\s()]+", clean):
        return None
    try:
        tree = ast.parse(clean, mode="eval")
    except SyntaxError:
        return None

    def _eval(node: ast.AST) -> int:
        if isinstance(node, ast.Expression):
            return _eval(node.body)
        if isinstance(node, ast.Constant) and isinstance(node.value, int) and not isinstance(node.value, bool):
            return int(node.value)
        if isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Add, ast.Sub)):
            left = _eval(node.left)
            right = _eval(node.right)
            return left + right if isinstance(node.op, ast.Add) else left - right
        raise ValueError("unsupported")

    try:
        val = _eval(tree)
        return val if 0 <= val <= 100 else None
    except Exception:
        return None


def _build_clean_options(ans: int, unit: str, raw_opts: Any) -> list[dict[str, Any]]:
    """保证 4 个互不重复且必含准确答案的选择项，方便一键派发到孩子平板练习。"""
    u = str(unit or "").strip()[:4]
    nums: list[int] = [ans]
    if isinstance(raw_opts, list):
        for item in raw_opts:
            m = re.search(r"-?\d+", str(item))
            if not m:
                continue
            v = int(m.group(0))
            if 0 <= v <= 100 and v not in nums:
                nums.append(v)
            if len(nums) >= 4:
                break
    for delta in (-1, 1, -2, 2, 3, -3, 4, 5):
        if len(nums) >= 4:
            break
        cand = ans + delta
        if 0 <= cand <= 100 and cand not in nums:
            nums.append(cand)
    nums = sorted(nums[:4])
    return [
        {"label": f"{v} {u}".strip() if u else str(v), "correct": v == ans}
        for v in nums
    ]


def _verify_ai_problems(raw_list: Any, max_count: int = 8) -> tuple[list[dict[str, Any]], int]:
    """对 AI 生成的数学应用题/思维题做算式与答案硬校验，自动剔除算错的题目。"""
    if not isinstance(raw_list, list):
        return [], 0
    verified: list[dict[str, Any]] = []
    dropped = 0
    for item in raw_list[: max_count + 4]:
        if len(verified) >= max_count:
            break
        if not isinstance(item, dict):
            dropped += 1
            continue
        prompt = str(item.get("prompt") or "").strip()
        if len(prompt) < 6 or len(prompt) > 220:
            dropped += 1
            continue
        eq = str(item.get("equation") or "").strip()
        unit = str(item.get("unit") or "").strip()[:4]
        ans_raw = item.get("answer_num")
        ans_int: int | None = None
        if isinstance(ans_raw, (int, float)) and not isinstance(ans_raw, bool) and int(ans_raw) == ans_raw:
            ans_int = int(ans_raw)
        elif isinstance(ans_raw, str) and re.fullmatch(r"\s*\d+\s*", ans_raw):
            ans_int = int(ans_raw.strip())

        if eq and "=" in eq:
            parts = eq.split("=")
            if len(parts) != 2:
                dropped += 1
                continue
            lhs = _safe_eval_add_sub(parts[0])
            rhs = _safe_eval_add_sub(parts[1])
            if lhs is None or rhs is None or lhs != rhs:
                dropped += 1
                continue
            if ans_int is not None and ans_int != lhs:
                dropped += 1
                continue
            ans_int = lhs
            eq_clean = f"{parts[0].strip().replace('-', '−')} = {lhs}"
        else:
            eq_clean = eq[:40]

        ans_text = str(item.get("answer_text") or "").strip()
        if ans_int is not None:
            if not (0 <= ans_int <= 100):
                dropped += 1
                continue
            if not ans_text:
                ans_text = f"{ans_int} {unit}".strip() if unit else str(ans_int)
            options = _build_clean_options(ans_int, unit, item.get("options"))
        else:
            # 纯口头推理题允许无数值算式，但必须有清晰文字答案
            if not ans_text:
                dropped += 1
                continue
            options = []

        verified.append({
            "category": str(item.get("category") or "趣味思维题")[:18],
            "prompt": prompt,
            "equation": eq_clean,
            "answer_num": ans_int,
            "answer_text": ans_text[:40],
            "unit": unit,
            "explain": str(item.get("explain") or "一步步圈出关键数字再列式哦。")[:160],
            "parent_tip": str(item.get("parent_tip") or "先让孩子用自己的话复述题目，再画草图理解。")[:140],
            "options": options,
        })
    return verified, dropped


COPILOT_TEMPLATE_HINTS = {
    "story_apply": "家长点击了【🦕 趣味故事应用题（6道）】一键模板：请结合恐龙、乐高或太空冒险情境，现场原创 6 道一年级 20 以内加减法应用题（涵盖逆向求原来、排队问题、比多少、移多补少、连加连减），返回 action_type='ai_sheet'，同时配 12 道对应口算热身（arith_config）。",
    "weak_boost": "家长点击了【🎯 薄弱点定制补差卷】一键模板：请根据 child_context 里的薄弱算式（weak_facts）和综合四大模块数据，规划一份最对症的混合巩固卷（action_type='ai_sheet'），配置最需要加强的 arith_config（12题），并原创 5 道针对性生活化变式应用题。",
    "exam_traps": "家长点击了【🔥 考前 10 分钟易错排雷卷】一键模板：请围绕一年级期末最高频易错点（排队+1/-1、移多补少、逆向求原来、同样多反推、括号最大能填几），原创 6 道精炼排雷题（action_type='ai_sheet'），同时配置 mix20 或 unknown20 算术热身（10题）。",
    "one_to_many": "家长点击了【🔁 一题多变 · 举一反三】一键模板：挑一个一年级经典易错母题（优先结合孩子薄弱点，默认以排队或20以内进退位逆向题为例），围绕同一组核心数量关系变出 5 道不同问法的生活变式题（顺问、反问、比多少、补全条件、两步混合），返回 action_type='ai_sheet'。",
    "oral_chat": "家长点击了【🚗 3 分钟亲子口头思维题】一键模板：生成 6 道无需纸笔、在饭桌或车上就能随口问的趣味口头数学思维题（有趣、有画面感、20以内能心算，每题附 1 句家长引导话术），返回 action_type='oral_cards'。",
}

VALID_ARITH_STAGES = {
    "within10", "make10", "carry20", "borrow20", "mix20", "unknown20",
    "chain20", "compare20", "within100_1d", "within100_basic", "carry100", "borrow100", "weak",
}


def run_parent_copilot(
    message: str,
    template_id: str = "",
    history: list[dict[str, str]] | None = None,
    child_context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """家长端 AI 教学助手：听懂家长一句话或一键模板，规划混合试卷 / 原创生活应用题 / 派发孩子平板练习。"""
    clean_msg = str(message or "").strip()[:500]
    tpl_hint = COPILOT_TEMPLATE_HINTS.get(str(template_id or "").strip(), "")
    if not clean_msg and not tpl_hint:
        raise ValueError("请输入想让 AI 帮忙做的事情")

    ctx = child_context or {}
    recent_hist = []
    for turn in (history or [])[-6:]:
        if isinstance(turn, dict):
            role = "家长" if turn.get("role") == "user" else "AI助手"
            txt = str(turn.get("text") or "").strip()[:200]
            if txt:
                recent_hist.append(f"{role}：{txt}")

    system_guide = (
        "你是「数学小飞船」家长端专属 AI 教学助手，面向小学一年级（6~8岁）家长。\n"
        "你的职责不是空泛聊天，而是把家长的需求直接转化为可打印的 A4 混合卷、孩子平板互动练习或亲子口头题。\n"
        "重要原则：\n"
        "1. 一年级只用 100 以内（重点 20 以内）整数加减法，严禁出现负数、小数、乘除法或超纲奥数。\n"
        "2. 凡是你在 ai_problems 中原创的应用题，equation 必须是严格成立的纯加减等式（如 \"8 + 7 = 15\" 或 \"14 - 6 + 3 = 11\"），且 answer_num 必须与等式右边完全一致！宁可少写 1 题也绝不能算错。\n"
        "3. 如果家长想出定制卷/应用题/主题故事卷/薄弱补差卷/排雷卷，请返回 action_type=\"ai_sheet\"，提供 4~6 道鲜活不重样的 ai_problems，并同时配置合适的 arith_config（10~12 道本站算法精准口算热身，stage 必须是 within10/make10/carry20/borrow20/mix20/unknown20/chain20/compare20/within100_1d/within100_basic/carry100/borrow100/weak 之一）。\n"
        "4. 如果家长明确只要标准综合模拟卷（含钟表/积木/九宫格等几何图），返回 action_type=\"print_exam\" 并填 exam_config（mode: full/num/space/logic/apply, difficulty: basic/standard/advanced/challenge）。\n"
        "5. 如果家长明确只要纯口算题单，返回 action_type=\"print_arith\" 并填 arith_config。\n"
        "6. 如果家长要车上/饭桌口头问答，返回 action_type=\"oral_cards\" 并给 5~6 道趣味口头题。\n"
        "7. 如果家长只是咨询辅导方法或学情问题，返回 action_type=\"chat_only\"，给出简洁温和、可落地的 2~3 条建议。\n"
        "8. 务必给出 3 个 10 字以内的快捷追问按钮（followups），如「换恐龙故事」「降一档难度」「再加4道排队题」。\n\n"
        "请严格返回合法 JSON：\n"
        "{\n"
        "  \"reply\": \"2~4句简洁温暖的中文说明（解释方案重点，不堆砌废话）\",\n"
        "  \"action_type\": \"ai_sheet|print_arith|print_exam|kid_practice|kid_comp|oral_cards|chat_only\",\n"
        "  \"action_title\": \"试卷或任务标题（18字内）\",\n"
        "  \"arith_config\": {\"stage\": \"carry20\", \"count\": 12, \"hint_mode\": \"branch-blank\"},\n"
        "  \"exam_config\": {\"mode\": \"full\", \"difficulty\": \"standard\"},\n"
        "  \"kid_task\": {\"target\": \"practice|comprehensive\", \"stage\": \"carry20\", \"comp_module\": \"all\", \"comp_diff\": \"standard\"},\n"
        "  \"ai_problems\": [\n"
        "    {\n"
        "      \"category\": \"故事应用题\",\n"
        "      \"prompt\": \"完整生动的题目（20~80字）\",\n"
        "      \"equation\": \"8 + 7 = 15\",\n"
        "      \"answer_num\": 15,\n"
        "      \"answer_text\": \"15 块\",\n"
        "      \"unit\": \"块\",\n"
        "      \"explain\": \"清晰易懂的1~2句解题步骤\",\n"
        "      \"parent_tip\": \"给家长的一句辅导提醒\",\n"
        "      \"options\": [\"13 块\", \"14 块\", \"15 块\", \"16 块\"]\n"
        "    }\n"
        "  ],\n"
        "  \"followups\": [\"换恐龙主题\", \"降一档难度\", \"加3道排队题\"]\n"
        "}"
    )

    user_prompt = (
        f"【孩子学情参考】{json.dumps(ctx, ensure_ascii=False)}\n"
        + (f"【最近对话】\n" + "\n".join(recent_hist) + "\n" if recent_hist else "")
        + (f"【触发模板说明】{tpl_hint}\n" if tpl_hint else "")
        + f"【家长本次指令】{clean_msg or '请按模板直接生成'}"
    )

    payload = {
        "systemInstruction": {"parts": [{"text": system_guide}]},
        "contents": [{"parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.55,
            "maxOutputTokens": 6144,
        },
    }

    resp = _gemini_post_with_fallback(
        (KID_TUTOR_MODEL, KID_TUTOR_THINKING),
        (KID_TUTOR_FALLBACK_MODEL, KID_TUTOR_FALLBACK_THINKING),
        payload,
        timeout=50,
    )
    data = _parse_json_safe(_extract_text(resp))

    valid_actions = {"ai_sheet", "print_arith", "print_exam", "kid_practice", "kid_comp", "oral_cards", "chat_only"}
    action_type = str(data.get("action_type") or "chat_only").strip()
    if action_type not in valid_actions:
        action_type = "ai_sheet" if data.get("ai_problems") else "chat_only"

    verified_probs, dropped = _verify_ai_problems(data.get("ai_problems"), max_count=8)
    # 若原计划出 AI 卷但所有 AI 题都被校验剔除，安全降级为算术卷，确保零错题
    if action_type in ("ai_sheet", "oral_cards") and not verified_probs:
        action_type = "print_arith"

    raw_ac = data.get("arith_config") if isinstance(data.get("arith_config"), dict) else {}
    ac_stage = str(raw_ac.get("stage") or ctx.get("last_stage") or "carry20").strip()
    if ac_stage not in VALID_ARITH_STAGES:
        ac_stage = "carry20"
    try:
        ac_count = max(6, min(30, int(raw_ac.get("count") or 12)))
    except (TypeError, ValueError):
        ac_count = 12
    ac_hint = str(raw_ac.get("hint_mode") or "branch-blank").strip()
    if ac_hint not in ("branch-full", "branch-blank", "tenframe", "none"):
        ac_hint = "branch-blank"

    raw_ec = data.get("exam_config") if isinstance(data.get("exam_config"), dict) else {}
    ec_mode = str(raw_ec.get("mode") or "full").strip()
    if ec_mode not in ("full", "num", "space", "logic", "apply"):
        ec_mode = "full"
    ec_diff = str(raw_ec.get("difficulty") or "standard").strip()
    if ec_diff not in ("basic", "standard", "advanced", "challenge"):
        ec_diff = "standard"

    raw_kt = data.get("kid_task") if isinstance(data.get("kid_task"), dict) else {}
    kt_stage = str(raw_kt.get("stage") or ac_stage).strip()
    if kt_stage not in VALID_ARITH_STAGES and kt_stage not in ("daily", "adaptive"):
        kt_stage = ac_stage
    kt_mod = str(raw_kt.get("comp_module") or (ec_mode if ec_mode != "full" else "all")).strip()
    if kt_mod not in ("all", "num", "space", "logic", "apply"):
        kt_mod = "all"
    kt_diff = str(raw_kt.get("comp_diff") or "standard").strip()
    if kt_diff not in ("basic", "standard", "advanced"):
        kt_diff = "standard"

    followups = [str(f).strip()[:20] for f in (data.get("followups") or []) if str(f).strip()][:3]
    if not followups:
        followups = ["换个恐龙故事", "降一档难度", "再加 3 道排队题"]

    return {
        "reply": str(data.get("reply") or "已经为你定制好这份专属练习方案啦，可以直接预览打印或一键派发给小朋友练！"),
        "action_type": action_type,
        "action_title": str(data.get("action_title") or "AI 定制一年级数学巩固卷")[:36],
        "arith_config": {"stage": ac_stage, "count": ac_count, "hint_mode": ac_hint},
        "exam_config": {"mode": ec_mode, "difficulty": ec_diff},
        "kid_task": {
            "target": "comprehensive" if raw_kt.get("target") == "comprehensive" else "practice",
            "stage": kt_stage,
            "comp_module": kt_mod,
            "comp_diff": kt_diff,
        },
        "ai_problems": verified_probs,
        "verified_count": len(verified_probs),
        "dropped_count": dropped,
        "followups": followups,
    }
