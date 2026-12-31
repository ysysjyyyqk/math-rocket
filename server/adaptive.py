"""
adaptive.py — 薄弱项诊断引擎 + 艾宾浩斯熟练度更新 + 「举一反三」4-3-2-1 智能出题算法
"""

from __future__ import annotations

import datetime
import json
import random
import sqlite3
import time
from typing import Any

# ==================== 知识点技能目录 ====================

SKILL_CATALOG: dict[str, dict[str, str]] = {
    "make10_friends": {
        "name": "凑十好朋友（10的分与合）",
        "short": "凑十好朋友",
        "advice": "每天玩 1 分钟「凑十好朋友」闪电配对，练到看到 8 秒答 2、看到 7 秒答 3。",
    },
    "within10_add": {
        "name": "10以内加法地基",
        "short": "10以内加法",
        "advice": "10以内加法是进位拆数的基础，建议练到每题 2.5 秒以内不掰手指。",
    },
    "within10_sub": {
        "name": "10以内减法与分解",
        "short": "10以内减法",
        "advice": "重点巩固 5~9 的数的分解（如 5 分成 2 和 3），否则凑十法拆小数会卡壳。",
    },
    "carry_9": {
        "name": "9加几（借1凑十）",
        "short": "9加几",
        "advice": "9 的好朋友是 1，记住规律「9加几，得数就是十几减1」（如 9+6=15）。",
    },
    "carry_8": {
        "name": "8加几（借2凑十）",
        "short": "8加几",
        "advice": "8 的好朋友是 2，把小数拆出 2 给 8 凑成 10（如 8+5：5拆成2和3，得13）。",
    },
    "carry_7": {
        "name": "7加几（借3凑十）",
        "short": "7加几",
        "advice": "7 的好朋友是 3，高频卡壳区！优先配合「枝形填空引导卷」强化拆小数。",
    },
    "carry_6": {
        "name": "6加几（借4凑十）",
        "short": "6加几",
        "advice": "6+7、6+8 最容易慢，可以结合「双胞胎法」（6+6=12，所以 6+7=13）秒记！",
    },
    "doubles_near": {
        "name": "双胞胎与邻居数（6+7、7+8等）",
        "short": "双胞胎邻居",
        "advice": "先背熟 6+6=12、7+7=14、8+8=16，相邻数直接「双胞胎+1」出答案。",
    },
    "borrow_20": {
        "name": "20以内退位减法（十几减几）",
        "short": "20以内退位减",
        "advice": "破十法（先用10减再加个位）、平十法（连减到10）与「想加算减」双向打通。",
    },
    "unknown_20": {
        "name": "20以内括号填空（求未知数）",
        "short": "括号填空",
        "advice": "先看清括号在加号旁还是减号最前面：求未知加数用总数减已知数，求被减数把两数合起来。",
    },
    "chain_20": {
        "name": "20以内连加连减 / 加减混合",
        "short": "连加连减",
        "advice": "训练分步记忆：先把前两个数算稳记住，再看清第二个运算符号接着算。",
    },
    "compare_20": {
        "name": "20以内算式比大小（> < =）",
        "short": "算式比大小",
        "advice": "引导先观察两边有没有相同数字或交换律，再动笔算得数比较，培养数感。",
    },
    "within100_1d": {
        "name": "两位数 ± 一位数进退位（28+5、43−8）",
        "short": "两位±一位进退",
        "advice": "20以内到100以内的关键桥接：加法个位满十进一，减法从十位拆出一个十再减。",
    },
    "within100_basic": {
        "name": "100以内不进退位（数位对齐）",
        "short": "100以内基础",
        "advice": "牢记相同数位对齐：个位算个位，十位算十位，不要把个位和十位加混。",
    },
    "carry_100": {
        "name": "100以内两位数进位加（满十进一）",
        "short": "两位数进位加",
        "advice": "从个位加起，满 10 向十位进 1，记得给十位加上进位的 1（如 15+19：5+9=14，十位 1+1+1=3）。",
    },
    "borrow_100": {
        "name": "100以内两位数退位减（退一当十）",
        "short": "两位数退位减",
        "advice": "个位不够减向十位借 1 当 10，算十位时千万别忘先减掉借走的 1（如 34−19：14−9=5，2−1=1）。",
    },
}

# 细分口算子题型目录（拆细括号填空方向与连加/连减/混合，用于快慢题型精准诊断）
SUB_SKILL_CATALOG: dict[str, dict[str, str]] = {
    **SKILL_CATALOG,
    "unknown_add": {
        "name": "括号填空 · 求未知加数（a+?=b）",
        "short": "填空求加数",
        "stage": "unknown20",
        "advice": "求未知加数用总数减已知数，或配合「加减一家亲」想加算减。",
    },
    "unknown_sub_right": {
        "name": "括号填空 · 求减数（a−?=b）",
        "short": "填空求减数",
        "stage": "unknown20",
        "advice": "原来有 a 剩 b，拿走的部分直接用 a−b 来算。",
    },
    "unknown_sub_left": {
        "name": "括号填空 · 求被减数（?−a=b）",
        "short": "填空求被减数",
        "stage": "unknown20",
        "advice": "括号在减号最前面代表最大总数，要把拿走和剩下的合起来用加法！",
    },
    "chain_add": {
        "name": "20以内连加（三数相加）",
        "short": "20以内连加",
        "stage": "chain20",
        "advice": "先扫一眼有没有凑十好朋友，或把前两数算稳记牢再加第三个数。",
    },
    "chain_sub": {
        "name": "20以内连减（连续相减）",
        "short": "20以内连减",
        "stage": "chain20",
        "advice": "先看尾巴有没有相同个位可先归 10，再减剩下的数。",
    },
    "chain_mix": {
        "name": "20以内加减混合",
        "short": "加减混合连算",
        "stage": "chain20",
        "advice": "从左往右分步算，重点盯紧第二个运算符号防止顺手算反！",
    },
}

SKILL_STAGE_MAP: dict[str, str] = {
    "make10_friends": "make10",
    "within10_add": "within10",
    "within10_sub": "within10",
    "carry_9": "carry20",
    "carry_8": "carry20",
    "carry_7": "carry20",
    "carry_6": "carry20",
    "doubles_near": "carry20",
    "borrow_20": "borrow20",
    "unknown_20": "unknown20",
    "unknown_add": "unknown20",
    "unknown_sub_right": "unknown20",
    "unknown_sub_left": "unknown20",
    "chain_20": "chain20",
    "chain_add": "chain20",
    "chain_sub": "chain20",
    "chain_mix": "chain20",
    "compare_20": "compare20",
    "within100_1d": "within100_1d",
    "within100_basic": "within100_basic",
    "carry_100": "carry100",
    "borrow_100": "borrow100",
}

COMP_MODULE_META: dict[str, dict[str, str]] = {
    "num": {"name": "数感与钟表", "icon": "🕒"},
    "space": {"name": "图形与空间", "icon": "🧱"},
    "logic": {"name": "规律与推理", "icon": "🔎"},
    "apply": {"name": "图式与应用", "icon": "📖"},
}

# 综合练习 28 种具体题型目录
COMP_KIND_CATALOG: dict[str, dict[str, str]] = {
    "clockRead": {"module": "num", "name": "认识钟表（整时/半时/推算）", "short": "认识钟表", "advice": "牢记短针是时针、长针是分针；半时看短针刚刚走过几。"},
    "abacusOrSticks": {"module": "num", "name": "计数器与小棒认数", "short": "计数器写数", "advice": "一捆小棒是 10 根；计数器个位没有珠子一定要写 0 占位。"},
    "calcReason": {"module": "num", "name": "算理理解（凑十/破十图解）", "short": "算理图解", "advice": "把拆数步骤和点子图对应起来，不死记算式。"},
    "numberLineMaster": {"module": "num", "name": "数轴与数的顺序位置", "short": "数轴位置", "advice": "先找准起点和每一小格代表 1，往右数变大、往左数变小。"},
    "compareClassify": {"module": "num", "name": "分类统计与比大小", "short": "分类比大小", "advice": "按颜色/形状/用途先统一标准分类，数一个划掉一个。"},
    "compareRows": {"module": "num", "name": "一一对应比多少", "short": "一一对应比多少", "advice": "上下对齐连线配对，多出来的部分一眼就能数清。"},
    "maxFillBlank": {"module": "num", "name": "括号最大能填几", "short": "最大能填几", "advice": "两步秒杀：先把小于号变等号算出边界数，再减 1！"},
    "coinCount": {"module": "num", "name": "元角凑钱与购物找零", "short": "元角与找零", "advice": "先算大面额纸币再加硬币，牢记 2 枚 5 角 = 1 元。"},
    "cubeCount": {"module": "space", "name": "3D 积木分层数数", "short": "3D积木数数", "advice": "从上往下分层数，上层积木下面一定压着隐藏的支撑块！"},
    "cubeMissing": {"module": "space", "name": "拼大正方体至少缺几块", "short": "拼大正方体", "advice": "记住 2×2×2 大正方体底层 4 块 + 上层 4 块 = 共 8 块。"},
    "solidCombine": {"module": "space", "name": "立体图形拼组与特征", "short": "立体图形拼组", "advice": "用家里的积木亲手拼一拼，观察拼完后的面和棱变化。"},
    "grid3x3Tap": {"module": "space", "name": "九宫格方位（含反向表述）", "short": "九宫格方位", "advice": "遇到「A 在 B 的上面」，先翻译成「B 在 A 的下面」再找格子！"},
    "solidFeature": {"module": "space", "name": "折纸围立体 / 稳固 / 印平面", "short": "立体特征想象", "advice": "平平的面贴着放才稳，只有圆柱平底能印出圆，球印不出来。"},
    "flatCountPic": {"module": "space", "name": "拼图数平面图形", "short": "数平面图形", "advice": "按从上到下、从左到右顺序指着数，防止漏数或重复数。"},
    "solidSeq": {"module": "logic", "name": "立体图形周期排列规律", "short": "图形周期规律", "advice": "先用铅笔把不断重复的一组框起来，再按组往后接！"},
    "symbolReplace": {"module": "logic", "name": "图形等量代换推理", "short": "图形代换", "advice": "先从只有一个未知图形的简单等式突破，算出它再代入另一式。"},
    "intervalGrowth": {"module": "logic", "name": "间隔与递增数列规律", "short": "数列递增规律", "advice": "把相邻两个数之间“多了几/少了几”标在箭头上找规律。"},
    "mindLogic": {"module": "logic", "name": "生活逻辑与排除推理", "short": "生活逻辑推理", "advice": "先把确定的条件圈出来，用排除法划掉不可能的选项。"},
    "equalReverse": {"module": "logic", "name": "同样多反推剩余与消耗", "short": "同样多反推", "advice": "原本一样多时，吃得越少剩下的就越多，画等长条最直观！"},
    "scaleWeight": {"module": "logic", "name": "跷跷板天平轻重推理", "short": "天平轻重推理", "advice": "沉下去的重、翘起来的轻，把三个水果从重到轻排成一队。"},
    "dotPattern": {"module": "logic", "name": "点阵图形递增规律", "short": "点阵找规律", "advice": "数出前 3 幅图的点数并标出每次增加几个，就能推第 4 幅。"},
    "bracePict": {"module": "apply", "name": "大括号问号看图列式", "short": "大括号列式", "advice": "问号在大括号下面求一共用加法，问号在上面求部分用减法！"},
    "onePicThreeEq": {"module": "apply", "name": "一图三式（1加2减）", "short": "一图三式", "advice": "牢记一图三式只写 1 道加法 + 2 道减法，不重复写第二道加法。"},
    "strategyPick": {"module": "apply", "name": "图文信息提取选算式", "short": "图文选算式", "advice": "先圈出题目里的有效数字和关键词，剔除多余干扰信息。"},
    "linearPosStory": {"module": "apply", "name": "直线位置与移动应用", "short": "位置移位应用", "advice": "画一条简单线段标出起点和方向，再做加减。"},
    "queueStory": {"module": "apply", "name": "排队问题（前后/重叠/之间）", "short": "排队问题", "advice": "画小圆圈标出主角：前后有几人要 +1，从前/后数第几要 −1，之间不算两头要 −1。"},
    "cubeWordSub": {"module": "apply", "name": "积木计数结合减法应用", "short": "积木减法应用", "advice": "分两步：先分层数清用掉的积木块数，再用总数减去用掉的。"},
    "storyReverseOrMove": {"module": "apply", "name": "逆向求原来 / 移多补少", "short": "求原来/移多补少", "advice": "求「原来」要把送走和剩下的合起来加；移多补少先算差再分一半！"},
}

ARITH_SPEED_BENCH_SEC = 3.8
COMP_SPEED_BENCH_SEC = 12.0
ARITH_DISTRACT_MS = 30000
COMP_DISTRACT_MS = 90000


def _row_get(row: sqlite3.Row | dict[str, Any], key: str, default: Any = None) -> Any:
    try:
        val = row[key]
        return default if val is None else val
    except (KeyError, IndexError):
        return default


def _median(vals: list[float]) -> float | None:
    if not vals:
        return None
    s = sorted(vals)
    n = len(s)
    mid = n // 2
    if n % 2 == 1:
        return float(s[mid])
    return float((s[mid - 1] + s[mid]) / 2.0)


def _percentile(vals: list[float], pct: float) -> float | None:
    if not vals:
        return None
    s = sorted(vals)
    idx = min(len(s) - 1, max(0, int(round((pct / 100.0) * (len(s) - 1)))))
    return float(s[idx])


def extract_sub_skill(a: int, b: int, op: str, kind: str = "normal", fact_id: str = "") -> str:
    """提取更细粒度的口算子题型标签，用于区分快慢卡点。"""
    if kind in ("unknown-add-right", "unknown-add-left"):
        return "unknown_add"
    if kind == "unknown-sub-right":
        return "unknown_sub_right"
    if kind == "unknown-sub-left":
        return "unknown_sub_left"
    if kind == "chain":
        op_clean = str(op or "")
        if op_clean == "++":
            return "chain_add"
        if op_clean == "--":
            return "chain_sub"
        if op_clean in ("+-", "-+"):
            return "chain_mix"
        fid = str(fact_id or "")
        has_p = "+" in fid
        has_m = "-" in fid or "−" in fid
        if has_p and has_m:
            return "chain_mix"
        if has_m:
            return "chain_sub"
        return "chain_add"
    tags = extract_skill_tags(a, b, op, kind)
    return tags[0] if tags else "within10_add"


def compute_comp_mastery_update(
    prev: sqlite3.Row | None,
    is_correct: bool,
    help_tier: int,
    revealed_answer: bool,
    first_action_ms: int,
    total_ms: int,
    coach_dwell_ms: int,
) -> dict[str, Any]:
    prev_score = float(prev["mastery_score"]) if prev else 55.0
    raw_net = total_ms - coach_dwell_ms if (coach_dwell_ms > 0 and total_ms > coach_dwell_ms) else total_ms
    net_ms = max(600, min(raw_net, COMP_DISTRACT_MS))
    first_clamped = max(500, min(first_action_ms if first_action_ms > 0 else net_ms, COMP_DISTRACT_MS))

    if revealed_answer:
        delta = -24.0
    elif not is_correct:
        delta = -16.0 if help_tier >= 2 else -12.0
    elif help_tier >= 2:
        delta = -2.0
    elif help_tier == 1:
        delta = 4.0
    elif net_ms <= 9000:
        delta = 14.0
    elif net_ms <= 16000:
        delta = 9.0
    else:
        delta = 4.0

    new_score = round(min(100.0, max(10.0, prev_score + delta)), 1)
    return {
        "mastery_score": new_score,
        "clamped_first_ms": first_clamped,
        "clamped_net_ms": net_ms,
    }

# 36道核心进位加法（单数+单数 > 10）
CORE_CARRY_FACTS: list[dict[str, Any]] = [
    {"id": f"{a}+{b}", "a": a, "b": b, "op": "+", "ans": a + b, "kind": "normal"}
    for a in range(2, 10)
    for b in range(2, 10)
    if a + b > 10
]

# 36道核心退位减法（十几 - 单数 < 10）
CORE_BORROW_FACTS: list[dict[str, Any]] = [
    {"id": f"{ans + b}-{b}", "a": ans + b, "b": b, "op": "-", "ans": ans, "kind": "normal"}
    for ans in range(2, 10)
    for b in range(2, 10)
    if 10 < ans + b <= 18
]


def extract_skill_tags(a: int, b: int, op: str, kind: str = "normal") -> list[str]:
    """为任意算式自动打上知识点技能标签，用于多维薄弱项归因。"""
    tags: list[str] = []
    if kind.startswith("unknown-"):
        return ["unknown_20"]
    if kind == "chain":
        return ["chain_20"]
    if kind == "compare" or op == "cmp":
        return ["compare_20"]
    if kind == "make10-blank" or (op == "-" and a == 10):
        tags.append("make10_friends")
        return tags

    if op == "+" and a + b <= 10:
        tags.append("within10_add")
        if a + b == 10:
            tags.append("make10_friends")
        return tags

    if op == "-" and a <= 10:
        tags.append("within10_sub")
        return tags

    if op == "+" and a < 10 and b < 10 and a + b > 10:
        big = max(a, b)
        if big == 9:
            tags.append("carry_9")
        elif big == 8:
            tags.append("carry_8")
        elif big == 7:
            tags.append("carry_7")
        elif big == 6:
            tags.append("carry_6")
        if abs(a - b) <= 1:
            tags.append("doubles_near")
        return tags or ["carry_8"]

    if op == "-" and a > 10 and b < 10 and a - b < 10:
        tags.append("borrow_20")
        return tags

    if op == "+" and a >= 10 and b < 10 and (a % 10) + b >= 10:
        return ["within100_1d"]

    if op == "-" and a >= 20 and b < 10 and (a % 10) < b:
        return ["within100_1d"]

    if op == "+" and (a >= 10 or b >= 10):
        if (a % 10) + (b % 10) >= 10:
            tags.append("carry_100")
        else:
            tags.append("within100_basic")
        return tags

    if op == "-" and a >= 20:
        if (a % 10) < (b % 10):
            tags.append("borrow_100")
        else:
            tags.append("within100_basic")
        return tags

    return ["within10_add" if op == "+" else "within10_sub"]


def compute_mastery_update(
    prev: sqlite3.Row | None,
    is_correct: bool,
    first_key_ms: int,
    total_ms: int,
    backspace_count: int,
    hint_level: int,
    now_ts: int,
    coach_dwell_ms: int = 0,
    revealed_answer: bool = False,
) -> dict[str, Any]:
    """
    结合纯思考反应速度（剥离看提示停留）、退格犹豫、提示依赖度与艾宾浩斯遗忘曲线，计算单题新熟练度。
    """
    prev_score = float(prev["mastery_score"]) if prev else 50.0
    prev_interval = int(prev["interval_days"]) if prev else 1
    prev_mark = prev["manual_mark"] if prev else ""

    raw_net = total_ms - coach_dwell_ms if (coach_dwell_ms > 0 and total_ms > coach_dwell_ms) else total_ms
    eff_ms = first_key_ms if first_key_ms > 0 else raw_net
    eff_ms = max(350, min(eff_ms, 25000))
    total_clamped = max(350, min(total_ms, 25000))
    net_clamped = max(350, min(raw_net, 25000))

    if revealed_answer or not is_correct:
        penalty = 26.0 if revealed_answer else 24.0
        new_score = max(5.0, prev_score - penalty)
        new_interval = 0  # 立即可再次复习
        next_review = now_ts + (1800 if revealed_answer else 4 * 3600)
        new_mark = "" if prev_mark == "mastered" else prev_mark
    else:
        # 根据纯答题速度、提示和退格评估本次答题质量（0~3）
        if hint_level >= 2:
            delta = -4.0
            new_interval = 1
        elif hint_level == 1 or backspace_count >= 2:
            delta = 4.0
            new_interval = 1
        elif eff_ms <= 2800 and net_clamped <= 3600 and backspace_count == 0:
            # 真正秒答条件反射！
            delta = 18.0
            new_interval = min(14, max(2, prev_interval * 2))
        elif eff_ms <= 4000 and net_clamped <= 4800:
            delta = 10.0
            new_interval = min(7, max(1, prev_interval + 1))
        else:
            # 答对但思考偏慢
            delta = 2.0
            new_interval = 1

        new_score = min(100.0, max(10.0, prev_score + delta))
        next_review = now_ts + new_interval * 86400
        # 如果独立秒答成功，自动解除旧的手动标红
        new_mark = "" if (prev_mark == "weak" and eff_ms <= 3000 and hint_level == 0) else prev_mark

    return {
        "mastery_score": round(new_score, 1),
        "interval_days": new_interval,
        "next_review_at": next_review,
        "manual_mark": new_mark,
        "clamped_first_ms": eff_ms,
        "clamped_total_ms": total_clamped,
        "clamped_net_ms": net_clamped,
    }


def classify_mastery_status(row: sqlite3.Row | dict[str, Any] | None) -> str:
    if not row:
        return "new"
    mark = row["manual_mark"] or ""
    if mark == "weak":
        return "weak"
    if mark == "mastered":
        return "mastered"
    attempts = int(row["attempts"] or 0)
    if attempts == 0:
        return "new"
    score = float(row["mastery_score"])
    avg_ms = float(row["total_ms"]) / max(1, attempts)
    wrong = int(row["wrong"] or 0)
    acc = int(row["correct"] or 0) / attempts
    if score < 48 or (wrong > 0 and acc < 0.78):
        return "weak"
    if score < 70 or avg_ms > 3800:
        return "slow"
    return "mastered"


def _classify_quadrant(median_sec: float | None, acc_pct: int | None, bench_sec: float) -> str:
    fast = (median_sec is not None) and (median_sec <= bench_sec)
    accurate = (acc_pct is not None) and (acc_pct >= 80)
    if fast and accurate:
        return "fast_accurate"
    if (not fast) and accurate:
        return "slow_accurate"
    if fast and (not accurate):
        return "fast_wrong"
    return "slow_wrong"


def build_diagnosis_report(conn: sqlite3.Connection, student_id: int) -> dict[str, Any]:
    """
    生成家长「全链路学情诊断报告」：
    - 核心总览 KPI（口算 + 综合，中位纯答题耗时 + 看答案补题数）
    - 「速度 × 准确度」四象限分型 + 最慢/最快/最易错题型排行
    - 综合 4 大模块 + 28 细分题型成绩单
    - 近 14 天纵向提速与正确率趋势
    - 过程行为画像（三段耗时拆解、读题依赖度、迁移真学会率、变号代价、竖式标记、疲劳曲线、最佳时段）
    - 5 大经典错因归因 + 最近口算/综合卡壳明细
    """
    mastery_rows = conn.execute(
        "SELECT * FROM fact_mastery WHERE student_id = ?",
        (student_id,),
    ).fetchall()

    recent_attempts = conn.execute(
        """
        SELECT * FROM attempt_logs
        WHERE student_id = ?
        ORDER BY created_at DESC
        LIMIT 500
        """,
        (student_id,),
    ).fetchall()

    try:
        recent_comp_attempts = conn.execute(
            """
            SELECT * FROM comp_attempt_logs
            WHERE student_id = ?
            ORDER BY created_at DESC
            LIMIT 500
            """,
            (student_id,),
        ).fetchall()
    except sqlite3.OperationalError:
        recent_comp_attempts = []

    total_attempts_row = conn.execute(
        """
        SELECT COUNT(*) AS cnt,
               SUM(is_correct) AS ok_cnt,
               AVG(CASE WHEN first_key_ms > 0 THEN first_key_ms ELSE total_ms END) AS avg_first_ms,
               AVG(total_ms) AS avg_total_ms,
               SUM(CASE WHEN is_correct = 1 AND hint_level = 0 AND backspace_count = 0 AND total_ms <= 3600 THEN 1 ELSE 0 END) AS fast_ok_cnt
        FROM attempt_logs
        WHERE student_id = ?
        """,
        (student_id,),
    ).fetchone()

    total_attempts = int(total_attempts_row["cnt"] or 0)
    ok_cnt = int(total_attempts_row["ok_cnt"] or 0)
    fast_ok_cnt = int(total_attempts_row["fast_ok_cnt"] or 0)
    avg_first_sec = round(float(total_attempts_row["avg_first_ms"] or 0) / 1000.0, 2) if total_attempts else 0.0
    avg_total_sec = round(float(total_attempts_row["avg_total_ms"] or 0) / 1000.0, 2) if total_attempts else 0.0

    # 按技能标签聚合表现（保留原有 16 技能视图）
    skill_buckets: dict[str, dict[str, Any]] = {
        k: {
            "skill_id": k,
            "name": meta["name"],
            "short": meta["short"],
            "advice": meta["advice"],
            "attempts": 0,
            "correct": 0,
            "wrong": 0,
            "sum_first_ms": 0,
            "sum_score": 0.0,
            "fact_count": 0,
            "weak_examples": [],
        }
        for k, meta in SKILL_CATALOG.items()
    }

    weak_facts: list[dict[str, Any]] = []
    mastered_carry = 0
    mastered_borrow = 0
    for row in mastery_rows:
        status = classify_mastery_status(row)
        if row["op"] == "+" and row["a"] < 10 and row["b"] < 10 and row["ans"] > 10 and status == "mastered":
            mastered_carry += 1
        elif row["op"] == "-" and 10 < row["a"] <= 18 and row["b"] < 10 and row["ans"] < 10 and status == "mastered":
            mastered_borrow += 1

        tags = extract_skill_tags(row["a"], row["b"], row["op"], row["kind"])
        attempts = int(row["attempts"])
        avg_total = (row["total_ms"] / attempts) if attempts > 0 else 0

        if status in ("weak", "slow"):
            weak_facts.append(
                {
                    "fact_id": row["fact_id"],
                    "a": row["a"],
                    "b": row["b"],
                    "op": row["op"],
                    "ans": row["ans"],
                    "status": status,
                    "mastery_score": row["mastery_score"],
                    "avg_sec": round(avg_total / 1000.0, 1) if attempts else None,
                    "wrong": row["wrong"],
                    "manual_mark": row["manual_mark"],
                }
            )

        for tag in tags:
            b = skill_buckets.get(tag)
            if not b:
                continue
            b["attempts"] += attempts
            b["correct"] += int(row["correct"])
            b["wrong"] += int(row["wrong"])
            b["sum_first_ms"] += int(row["total_first_ms"])
            b["sum_score"] += float(row["mastery_score"])
            b["fact_count"] += 1
            if status in ("weak", "slow") and len(b["weak_examples"]) < 4:
                b["weak_examples"].append(row["fact_id"])

    skills_report: list[dict[str, Any]] = []
    for b in skill_buckets.values():
        if b["fact_count"] == 0:
            continue
        avg_score = round(b["sum_score"] / b["fact_count"], 1)
        avg_sec = round((b["sum_first_ms"] / max(1, b["attempts"])) / 1000.0, 1) if b["attempts"] else None
        acc = round((b["correct"] / b["attempts"]) * 100) if b["attempts"] else None
        level = "weak" if avg_score < 55 else ("slow" if avg_score < 75 else "strong")
        skills_report.append(
            {
                "skill_id": b["skill_id"],
                "name": b["name"],
                "short": b["short"],
                "advice": b["advice"],
                "mastery_score": avg_score,
                "avg_first_sec": avg_sec,
                "accuracy_pct": acc,
                "attempts": b["attempts"],
                "level": level,
                "weak_examples": b["weak_examples"],
            }
        )
    skills_report.sort(key=lambda x: (x["mastery_score"], -(x["attempts"] or 0)))

    # ==================== 口算明细深度分析（近 500 条） ====================
    sign_confusion = 0
    off_by_one = 0
    forgot_ten = 0
    carry_borrow_ten_err = 0
    borrow_inverted = 0
    hint_dependent = 0
    hesitant_correct = 0
    arith_revealed_count = 0
    distraction_count = 0
    pattern_examples: dict[str, list[str]] = {
        "sign_confusion": [],
        "off_by_one": [],
        "forgot_ten": [],
        "carry_borrow_ten_err": [],
        "borrow_inverted": [],
    }
    recent_notable: list[dict[str, Any]] = []

    arith_net_secs: list[float] = []
    arith_think_secs: list[float] = []
    arith_edit_secs: list[float] = []
    arith_coach_secs: list[float] = []

    sub_buckets: dict[str, dict[str, Any]] = {}
    op_flip_stats = {"flipped": {"cnt": 0, "ok": 0, "secs": []}, "same": {"cnt": 0, "ok": 0, "secs": []}}
    vert_stats = {"marked": {"cnt": 0, "ok": 0}, "unmarked": {"cnt": 0, "ok": 0}}
    revenge_stats = {"cnt": 0, "ok": 0}
    fatigue_buckets = {"early": {"cnt": 0, "ok": 0, "secs": []}, "mid": {"cnt": 0, "ok": 0, "secs": []}, "late": {"cnt": 0, "ok": 0, "secs": []}}
    tod_buckets = {"morning": {"cnt": 0, "ok": 0, "secs": []}, "afternoon": {"cnt": 0, "ok": 0, "secs": []}, "evening": {"cnt": 0, "ok": 0, "secs": []}}

    tz = datetime.timezone(datetime.timedelta(hours=8))
    today_date = datetime.datetime.now(tz).date()
    trend_days: dict[str, dict[str, Any]] = {}
    for off in range(13, -1, -1):
        d = today_date - datetime.timedelta(days=off)
        key = d.strftime("%Y-%m-%d")
        trend_days[key] = {
            "date_str": key,
            "label": f"{d.month}/{d.day}",
            "arith_cnt": 0,
            "arith_ok": 0,
            "arith_secs": [],
            "comp_cnt": 0,
            "comp_ok": 0,
            "comp_secs": [],
        }

    def _add_ex(key: str, text: str) -> None:
        if text not in pattern_examples[key] and len(pattern_examples[key]) < 3:
            pattern_examples[key].append(text)

    for idx_att, att in enumerate(recent_attempts):
        wrongs = json.loads(att["wrong_inputs_json"] or "[]")
        ans = int(att["ans"])
        a_val = int(att["a"])
        b_val = int(att["b"])
        op_val = str(att["op"])
        kind_val = str(att["kind"] or "normal")
        fid = str(att["fact_id"])
        is_ok = int(att["is_correct"]) == 1
        src = str(att["source"] or "online")
        first_ms = int(att["first_key_ms"] or 0)
        tot_ms = int(att["total_ms"] or 0)
        coach_ms = int(_row_get(att, "coach_dwell_ms", 0) or 0)
        hint_lv = int(att["hint_level"] or 0)
        bs_cnt = int(att["backspace_count"] or 0)
        revealed = int(_row_get(att, "revealed_answer", 0) or 0) == 1 or hint_lv >= 3
        nudge = int(_row_get(att, "nudge_triggered", 0) or 0) == 1
        op_fl = int(_row_get(att, "op_flipped", 0) or 0) == 1
        in_mode = str(_row_get(att, "input_mode", "horiz") or "horiz")
        v_mark = int(_row_get(att, "vert_mark_used", 0) or 0) == 1
        q_idx = int(_row_get(att, "q_index", 0) or 0)
        created_ts = int(att["created_at"] or 0)

        raw_net_ms = tot_ms - coach_ms if (coach_ms > 0 and tot_ms > coach_ms) else tot_ms
        is_distract = src != "paper" and raw_net_ms > ARITH_DISTRACT_MS
        if is_distract:
            distraction_count += 1
        net_sec = round(max(0.35, raw_net_ms / 1000.0), 2)
        first_sec_v = round(max(0.35, (first_ms if first_ms > 0 else raw_net_ms) / 1000.0), 2)
        coach_sec_v = round(max(0.0, coach_ms / 1000.0), 1)

        if revealed:
            arith_revealed_count += 1

        if src != "paper" and not is_distract and tot_ms > 0:
            arith_net_secs.append(net_sec)
            arith_think_secs.append(min(first_sec_v, net_sec))
            arith_edit_secs.append(max(0.0, net_sec - min(first_sec_v, net_sec)))
            if coach_ms > 0:
                arith_coach_secs.append(min(60.0, coach_ms / 1000.0))

        # 细分口算子技能聚桶
        sub_key = str(_row_get(att, "sub_skill", "") or "") or extract_sub_skill(a_val, b_val, op_val, kind_val, fid)
        sb = sub_buckets.get(sub_key)
        if not sb:
            meta = SUB_SKILL_CATALOG.get(sub_key) or SKILL_CATALOG.get(sub_key) or {"name": sub_key, "short": sub_key, "advice": ""}
            sb = {
                "id": sub_key,
                "domain": "arith",
                "module": "arith",
                "name": meta["name"],
                "short": meta["short"],
                "advice": meta.get("advice", ""),
                "stage_or_kind": meta.get("stage") or SKILL_STAGE_MAP.get(sub_key, "carry20"),
                "attempts": 0,
                "correct": 0,
                "wrong": 0,
                "revealed": 0,
                "hint_cnt": 0,
                "net_secs": [],
                "first_secs": [],
            }
            sub_buckets[sub_key] = sb
        sb["attempts"] += 1
        if is_ok and not revealed:
            sb["correct"] += 1
        else:
            sb["wrong"] += 1
        if revealed:
            sb["revealed"] += 1
        if hint_lv > 0:
            sb["hint_cnt"] += 1
        if src != "paper" and not is_distract and tot_ms > 0:
            sb["net_secs"].append(net_sec)
            sb["first_secs"].append(first_sec_v)

        # 变号代价（仅在线加减普通题且非纸质）
        if src != "paper" and op_val in ("+", "-") and kind_val == "normal" and not is_distract:
            bucket = op_flip_stats["flipped" if op_fl else "same"]
            bucket["cnt"] += 1
            if is_ok and not revealed:
                bucket["ok"] += 1
            if tot_ms > 0:
                bucket["secs"].append(net_sec)

        # 竖式标记习惯（两位数进退位）
        if in_mode == "vert" and (a_val >= 10 or b_val >= 10):
            vb = vert_stats["marked" if v_mark else "unmarked"]
            vb["cnt"] += 1
            if is_ok and not revealed:
                vb["ok"] += 1

        # 复仇战迁移率
        if src == "revenge":
            revenge_stats["cnt"] += 1
            if is_ok and not revealed:
                revenge_stats["ok"] += 1

        # 组内疲劳度（1~3 前段, 4~7 中段, 8+ 后段）
        if src == "online" and q_idx > 0 and not is_distract:
            fk = "early" if q_idx <= 3 else ("mid" if q_idx <= 7 else "late")
            fatigue_buckets[fk]["cnt"] += 1
            if is_ok and not revealed:
                fatigue_buckets[fk]["ok"] += 1
            if tot_ms > 0:
                fatigue_buckets[fk]["secs"].append(net_sec)

        # 14 天趋势 & 最佳学习时段
        if created_ts > 0 and src != "paper":
            dt = datetime.datetime.fromtimestamp(created_ts, tz)
            dkey = dt.strftime("%Y-%m-%d")
            if dkey in trend_days:
                td = trend_days[dkey]
                td["arith_cnt"] += 1
                if is_ok and not revealed:
                    td["arith_ok"] += 1
                if not is_distract and tot_ms > 0:
                    td["arith_secs"].append(net_sec)
            hr = dt.hour
            tk = "morning" if hr < 12 else ("afternoon" if hr < 18 else "evening")
            tod_buckets[tk]["cnt"] += 1
            if is_ok and not revealed:
                tod_buckets[tk]["ok"] += 1
            if not is_distract and tot_ms > 0:
                tod_buckets[tk]["secs"].append(net_sec)

        # 5 大经典错因统计（仅看最近 120 条保持敏感度）
        if idx_att < 120:
            for w in wrongs:
                try:
                    wv = int(w)
                except (TypeError, ValueError):
                    continue
                if kind_val == "normal" and op_val == "+" and a_val < 10 and b_val < 10 and ans >= 10 and wv == ans - 10:
                    forgot_ten += 1
                    _add_ex("forgot_ten", f"{fid} 错填 {wv}")
                elif kind_val == "normal" and (
                    (op_val == "-" and wv == a_val + b_val)
                    or (op_val == "+" and a_val != b_val and wv == abs(a_val - b_val))
                ):
                    sign_confusion += 1
                    _add_ex("sign_confusion", f"{fid} 错填 {wv}")
                elif op_val == "-" and a_val >= 20 and (a_val % 10) < (b_val % 10) and wv == (a_val // 10 - b_val // 10) * 10 + ((b_val % 10) - (a_val % 10)):
                    borrow_inverted += 1
                    _add_ex("borrow_inverted", f"{fid} 错填 {wv}")
                elif (
                    (op_val == "+" and (a_val >= 10 or b_val >= 10) and (a_val % 10) + (b_val % 10) >= 10 and wv == ans - 10)
                    or (op_val == "-" and a_val >= 20 and (a_val % 10) < (b_val % 10) and wv == ans + 10)
                ):
                    carry_borrow_ten_err += 1
                    _add_ex("carry_borrow_ten_err", f"{fid} 错填 {wv}")
                elif kind_val != "compare" and abs(wv - ans) == 1:
                    off_by_one += 1
                    _add_ex("off_by_one", f"{fid} 错填 {wv}")

            if hint_lv >= 1:
                hint_dependent += 1
            if is_ok and not revealed and (bs_cnt > 0 or raw_net_ms > 4200):
                hesitant_correct += 1

        if (not is_ok or revealed or raw_net_ms > 4000 or hint_lv > 0) and len(recent_notable) < 16:
            recent_notable.append(
                {
                    "fact_id": fid,
                    "ans": ans,
                    "kind": kind_val,
                    "sub_skill": sub_key,
                    "is_correct": is_ok and not revealed,
                    "revealed_answer": revealed,
                    "first_sec": round(first_ms / 1000.0, 1),
                    "total_sec": round(tot_ms / 1000.0, 1),
                    "net_sec": round(net_sec, 1),
                    "coach_sec": coach_sec_v,
                    "backspace_count": bs_cnt,
                    "hint_level": hint_lv,
                    "nudge_triggered": nudge,
                    "op_flipped": op_fl,
                    "input_mode": in_mode,
                    "wrong_inputs": wrongs,
                    "created_at": created_ts,
                }
            )

    # ==================== 综合 28 题型明细深度分析 ====================
    comp_mod_buckets: dict[str, dict[str, Any]] = {
        mk: {
            "module": mk,
            "name": meta["name"],
            "icon": meta["icon"],
            "attempts": 0,
            "correct": 0,
            "hint1": 0,
            "stuck2": 0,
            "revealed3": 0,
            "speak_cnt": 0,
            "net_secs": [],
        }
        for mk, meta in COMP_MODULE_META.items()
    }
    comp_kind_buckets: dict[str, dict[str, Any]] = {}
    comp_recent_notable: list[dict[str, Any]] = []
    comp_net_secs: list[float] = []
    comp_think_secs: list[float] = []
    comp_coach_secs: list[float] = []
    comp_total = 0
    comp_ok = 0
    comp_revealed_count = 0
    read_dep = {"with_speak": {"cnt": 0, "ok": 0}, "without_speak": {"cnt": 0, "ok": 0}}
    followup_stats = {"cnt": 0, "ok": 0}

    for catt in recent_comp_attempts:
        mod = str(catt["module"] or "space")
        kk = str(catt["kind_key"] or "cubeCount")
        sub_m = str(_row_get(catt, "sub_mode", "") or "")
        diff = str(catt["difficulty"] or "standard")
        is_ok = int(catt["is_correct"] or 0) == 1
        w_cnt = int(catt["wrong_count"] or 0)
        w_labels = json.loads(catt["wrong_labels_json"] or "[]")
        first_ms = int(catt["first_action_ms"] or 0)
        tot_ms = int(catt["total_ms"] or 0)
        coach_ms = int(catt["coach_dwell_ms"] or 0)
        h_tier = int(catt["help_tier"] or 0)
        proactive = int(catt["proactive_help"] or 0) == 1
        revealed = int(catt["revealed_answer"] or 0) == 1 or h_tier >= 3
        spk_cnt = int(catt["speak_count"] or 0)
        auto_spk = int(catt["auto_speak"] or 0) == 1
        used_speak = spk_cnt > 0 or auto_spk
        is_fol = int(catt["is_followup"] or 0) == 1
        created_ts = int(catt["created_at"] or 0)

        raw_net_ms = tot_ms - coach_ms if (coach_ms > 0 and tot_ms > coach_ms) else tot_ms
        is_distract = raw_net_ms > COMP_DISTRACT_MS
        if is_distract:
            distraction_count += 1
        net_sec = round(max(0.5, raw_net_ms / 1000.0), 2)
        first_sec_v = round(max(0.5, (first_ms if first_ms > 0 else raw_net_ms) / 1000.0), 2)

        comp_total += 1
        clean_ok = is_ok and not revealed
        if clean_ok:
            comp_ok += 1
        if revealed:
            comp_revealed_count += 1

        if not is_distract and tot_ms > 0:
            comp_net_secs.append(net_sec)
            comp_think_secs.append(min(first_sec_v, net_sec))
            if coach_ms > 0:
                comp_coach_secs.append(min(120.0, coach_ms / 1000.0))

        mb = comp_mod_buckets.get(mod)
        if mb:
            mb["attempts"] += 1
            if clean_ok:
                mb["correct"] += 1
            elif revealed or h_tier >= 3:
                mb["revealed3"] += 1
            elif h_tier == 2:
                mb["stuck2"] += 1
            elif h_tier == 1:
                mb["hint1"] += 1
            if used_speak:
                mb["speak_cnt"] += 1
            if not is_distract and tot_ms > 0:
                mb["net_secs"].append(net_sec)

        kb = comp_kind_buckets.get(kk)
        if not kb:
            kmeta = COMP_KIND_CATALOG.get(kk) or {"module": mod, "name": kk, "short": kk, "advice": ""}
            kb = {
                "id": kk,
                "domain": "comp",
                "module": kmeta["module"],
                "name": kmeta["name"],
                "short": kmeta["short"],
                "advice": kmeta.get("advice", ""),
                "stage_or_kind": kk,
                "attempts": 0,
                "correct": 0,
                "wrong": 0,
                "revealed": 0,
                "hint_cnt": 0,
                "speak_cnt": 0,
                "proactive_cnt": 0,
                "net_secs": [],
                "first_secs": [],
            }
            comp_kind_buckets[kk] = kb
        kb["attempts"] += 1
        if clean_ok:
            kb["correct"] += 1
        else:
            kb["wrong"] += 1
        if revealed:
            kb["revealed"] += 1
        if h_tier > 0:
            kb["hint_cnt"] += 1
        if used_speak:
            kb["speak_cnt"] += 1
        if proactive:
            kb["proactive_cnt"] += 1
        if not is_distract and tot_ms > 0:
            kb["net_secs"].append(net_sec)
            kb["first_secs"].append(first_sec_v)

        rk = "with_speak" if used_speak else "without_speak"
        read_dep[rk]["cnt"] += 1
        if clean_ok:
            read_dep[rk]["ok"] += 1

        if is_fol:
            followup_stats["cnt"] += 1
            if clean_ok:
                followup_stats["ok"] += 1

        if created_ts > 0:
            dt = datetime.datetime.fromtimestamp(created_ts, tz)
            dkey = dt.strftime("%Y-%m-%d")
            if dkey in trend_days:
                td = trend_days[dkey]
                td["comp_cnt"] += 1
                if clean_ok:
                    td["comp_ok"] += 1
                if not is_distract and tot_ms > 0:
                    td["comp_secs"].append(net_sec)
            hr = dt.hour
            tk = "morning" if hr < 12 else ("afternoon" if hr < 18 else "evening")
            tod_buckets[tk]["cnt"] += 1
            if clean_ok:
                tod_buckets[tk]["ok"] += 1

        if (not clean_ok or revealed or raw_net_ms > 14000 or h_tier > 0) and len(comp_recent_notable) < 16:
            kmeta = COMP_KIND_CATALOG.get(kk) or {"short": kk, "module": mod}
            comp_recent_notable.append(
                {
                    "kind_key": kk,
                    "kind_name": kmeta["short"],
                    "module": mod,
                    "sub_mode": sub_m,
                    "difficulty": diff,
                    "is_correct": clean_ok,
                    "revealed_answer": revealed,
                    "help_tier": h_tier,
                    "proactive_help": proactive,
                    "first_sec": round(first_ms / 1000.0, 1),
                    "net_sec": round(net_sec, 1),
                    "coach_sec": round(coach_ms / 1000.0, 1),
                    "speak_count": spk_cnt,
                    "wrong_count": w_cnt,
                    "wrong_labels": w_labels,
                    "is_followup": is_fol,
                    "created_at": created_ts,
                }
            )

    # ==================== 汇总「快慢与四象限」统一分析 ====================
    type_items: list[dict[str, Any]] = []
    for bucket in [*sub_buckets.values(), *comp_kind_buckets.values()]:
        att_n = bucket["attempts"]
        if att_n <= 0:
            continue
        bench = ARITH_SPEED_BENCH_SEC if bucket["domain"] == "arith" else COMP_SPEED_BENCH_SEC
        med_s = _median(bucket["net_secs"])
        p90_s = _percentile(bucket["net_secs"], 90)
        avg_f = round(sum(bucket["first_secs"]) / len(bucket["first_secs"]), 1) if bucket["first_secs"] else None
        acc_p = round((bucket["correct"] / att_n) * 100)
        quad = _classify_quadrant(med_s, acc_p, bench)
        type_items.append(
            {
                "id": bucket["id"],
                "domain": bucket["domain"],
                "module": bucket["module"],
                "name": bucket["name"],
                "short": bucket["short"],
                "advice": bucket["advice"],
                "stage_or_kind": bucket["stage_or_kind"],
                "attempts": att_n,
                "correct": bucket["correct"],
                "wrong": bucket["wrong"],
                "accuracy_pct": acc_p,
                "median_sec": round(med_s, 1) if med_s is not None else None,
                "p90_sec": round(p90_s, 1) if p90_s is not None else None,
                "avg_first_sec": avg_f,
                "bench_sec": bench,
                "speed_ratio": round((med_s / bench), 2) if med_s is not None else 1.0,
                "revealed_count": bucket["revealed"],
                "hint_rate_pct": round((bucket["hint_cnt"] / att_n) * 100),
                "speak_rate_pct": round((bucket.get("speak_cnt", 0) / att_n) * 100) if bucket["domain"] == "comp" else None,
                "quadrant": quad,
            }
        )

    timed_items = [it for it in type_items if it["median_sec"] is not None]
    slowest_top5 = sorted(timed_items, key=lambda x: (-x["speed_ratio"], x["accuracy_pct"]))[:5]
    fastest_top5 = sorted(
        [it for it in timed_items if it["accuracy_pct"] >= 70],
        key=lambda x: (x["speed_ratio"], -x["accuracy_pct"]),
    )[:5]
    most_wrong_top5 = sorted(
        [it for it in type_items if it["wrong"] > 0],
        key=lambda x: (x["accuracy_pct"], -x["wrong"]),
    )[:5]

    quadrants: dict[str, list[dict[str, Any]]] = {
        "fast_accurate": [],
        "slow_accurate": [],
        "fast_wrong": [],
        "slow_wrong": [],
    }
    for it in type_items:
        quadrants[it["quadrant"]].append(it)
    for qk in quadrants:
        quadrants[qk].sort(key=lambda x: (-x["attempts"], -(x["speed_ratio"] or 0)))

    comp_overview: dict[str, Any] = {}
    for mk, mb in comp_mod_buckets.items():
        med = _median(mb["net_secs"])
        comp_overview[mk] = {
            "module": mk,
            "name": mb["name"],
            "icon": mb["icon"],
            "attempts": mb["attempts"],
            "correct": mb["correct"],
            "accuracy_pct": round((mb["correct"] / mb["attempts"]) * 100) if mb["attempts"] else None,
            "median_sec": round(med, 1) if med is not None else None,
            "hint1": mb["hint1"],
            "stuck2": mb["stuck2"],
            "revealed3": mb["revealed3"],
            "speak_rate_pct": round((mb["speak_cnt"] / mb["attempts"]) * 100) if mb["attempts"] else 0,
        }

    comp_kinds_list = [it for it in type_items if it["domain"] == "comp"]
    comp_kinds_list.sort(key=lambda x: (x["accuracy_pct"], -(x["median_sec"] or 0)))

    trends_14d: list[dict[str, Any]] = []
    for td in trend_days.values():
        a_med = _median(td["arith_secs"])
        c_med = _median(td["comp_secs"])
        trends_14d.append(
            {
                "date_str": td["date_str"],
                "label": td["label"],
                "arith_count": td["arith_cnt"],
                "arith_acc_pct": round((td["arith_ok"] / td["arith_cnt"]) * 100) if td["arith_cnt"] else None,
                "arith_median_sec": round(a_med, 1) if a_med is not None else None,
                "comp_count": td["comp_cnt"],
                "comp_acc_pct": round((td["comp_ok"] / td["comp_cnt"]) * 100) if td["comp_cnt"] else None,
                "comp_median_sec": round(c_med, 1) if c_med is not None else None,
            }
        )

    def _pack_stat(b: dict[str, Any]) -> dict[str, Any]:
        c = b["cnt"]
        med = _median(b.get("secs", []))
        return {
            "count": c,
            "acc_pct": round((b["ok"] / c) * 100) if c else None,
            "median_sec": round(med, 1) if med is not None else None,
        }

    best_slot = ""
    best_slot_score = -1.0
    tod_packed: dict[str, Any] = {}
    for slot_k, slot_b in tod_buckets.items():
        p = _pack_stat(slot_b)
        tod_packed[slot_k] = p
        if p["count"] >= 3 and p["acc_pct"] is not None:
            sc = p["acc_pct"] - (p["median_sec"] or 0) * 2
            if sc > best_slot_score:
                best_slot_score = sc
                best_slot = slot_k

    with_spk_c = read_dep["with_speak"]["cnt"]
    without_spk_c = read_dep["without_speak"]["cnt"]
    speak_rate = round((with_spk_c / comp_total) * 100) if comp_total else 0
    with_spk_acc = round((read_dep["with_speak"]["ok"] / with_spk_c) * 100) if with_spk_c else None
    without_spk_acc = round((read_dep["without_speak"]["ok"] / without_spk_c) * 100) if without_spk_c else None
    read_note = ""
    if comp_total >= 4:
        if with_spk_acc is not None and without_spk_acc is not None and (with_spk_acc - without_spk_acc) >= 15:
            read_note = f"开语音读题时正确率高出 {with_spk_acc - without_spk_acc}%，说明孩子数学理解不错，主要受限于一年级识字量，建议综合题保持开启自动读题。"
        elif speak_rate >= 60:
            read_note = f"综合题有 {speak_rate}% 使用了语音读题，符合一年级识字过渡期特点，可多鼓励先指读关键数字。"
        else:
            read_note = "孩子已能较独立地自主读题审题，很棒！"

    behavior_insights: dict[str, Any] = {
        "time_breakdown": {
            "arith_think_sec": round(_median(arith_think_secs), 1) if arith_think_secs else None,
            "arith_edit_sec": round(_median(arith_edit_secs), 1) if arith_edit_secs else None,
            "arith_coach_sec": round(_median(arith_coach_secs), 1) if arith_coach_secs else None,
            "comp_think_sec": round(_median(comp_think_secs), 1) if comp_think_secs else None,
            "comp_coach_sec": round(_median(comp_coach_secs), 1) if comp_coach_secs else None,
        },
        "reading_dependency": {
            "comp_total": comp_total,
            "speak_used_count": with_spk_c,
            "speak_rate_pct": speak_rate,
            "with_speak_acc_pct": with_spk_acc,
            "without_speak_acc_pct": without_spk_acc,
            "note": read_note,
        },
        "transfer_mastery": {
            "followup_total": followup_stats["cnt"],
            "followup_correct": followup_stats["ok"],
            "followup_acc_pct": round((followup_stats["ok"] / followup_stats["cnt"]) * 100) if followup_stats["cnt"] else None,
            "revenge_total": revenge_stats["cnt"],
            "revenge_correct": revenge_stats["ok"],
            "revenge_acc_pct": round((revenge_stats["ok"] / revenge_stats["cnt"]) * 100) if revenge_stats["cnt"] else None,
        },
        "op_switch_cost": {
            "flipped": _pack_stat(op_flip_stats["flipped"]),
            "same": _pack_stat(op_flip_stats["same"]),
        },
        "vertical_habits": {
            "marked_count": vert_stats["marked"]["cnt"],
            "marked_acc_pct": round((vert_stats["marked"]["ok"] / vert_stats["marked"]["cnt"]) * 100) if vert_stats["marked"]["cnt"] else None,
            "unmarked_count": vert_stats["unmarked"]["cnt"],
            "unmarked_acc_pct": round((vert_stats["unmarked"]["ok"] / vert_stats["unmarked"]["cnt"]) * 100) if vert_stats["unmarked"]["cnt"] else None,
        },
        "fatigue_curve": {
            "early": _pack_stat(fatigue_buckets["early"]),
            "mid": _pack_stat(fatigue_buckets["mid"]),
            "late": _pack_stat(fatigue_buckets["late"]),
        },
        "best_time_of_day": {
            **tod_packed,
            "best_slot": best_slot,
        },
        "distraction_count": distraction_count,
    }

    error_patterns: list[dict[str, Any]] = []
    pattern_defs = [
        ("sign_confusion", "👀 加减符号看混", sign_confusion, "混合运算中容易按惯性算，提醒做题前先盯住加减号再动笔。"),
        ("borrow_inverted", "🔄 两位数退位倒减", borrow_inverted, "个位不够减时误用大个位减小个位（如 34−19 算成 25），需强化竖式借位点。"),
        ("carry_borrow_ten_err", "⚡ 进退位忘加/忘减十位", carry_borrow_ten_err, "个位进 1 或借 1 后算十位漏掉处理，建议先用竖式格把进位小 1 和退位点写出来。"),
        ("off_by_one", "🤏 结果经常差 1", off_by_one, "暗数或拆小数余数偏差，建议用枝形填空卷把拆数一步步稳下来。"),
        ("forgot_ten", "🔟 满十漏写十位 1", forgot_ten, "凑满 10 后只写了剩下的个位，提醒进位后先写十位的 1。"),
    ]
    for code, label, cnt, advice in pattern_defs:
        if cnt > 0:
            error_patterns.append({
                "code": code,
                "label": label,
                "count": cnt,
                "advice": advice,
                "examples": pattern_examples[code],
            })
    error_patterns.sort(key=lambda x: -x["count"])

    insights: list[str] = []
    if total_attempts == 0 and comp_total == 0:
        insights.append("还没有云端在线作答记录哦！让小朋友用平板做完 1 组（10 题口算或 5 题综合），系统就会自动生成快慢题型排行、四象限诊断与举一反三题单。")
    else:
        if slowest_top5:
            sl0 = slowest_top5[0]
            insights.append(f"最耗时题型：【{sl0['short']}】中位纯用时 {sl0['median_sec']}s（一次对率 {sl0['accuracy_pct']}%），建议优先针对该题型提速或回看图解。")
        if quadrants["fast_wrong"]:
            fw = quadrants["fast_wrong"][0]
            insights.append(f"冲动抢答提醒：【{fw['short']}】答题很快（{fw['median_sec']}s）但正确率仅 {fw['accuracy_pct']}%，属于「快而不稳」，提醒先看清符号与关键词再下手！")
        if skills_report and skills_report[0]["level"] in ("weak", "slow"):
            top = skills_report[0]
            ex = f"（例如 {'、'.join(top['weak_examples'])}）" if top["weak_examples"] else ""
            insights.append(f"口算头号薄弱区：【{top['name']}】{ex}，掌握度 {top['mastery_score']} 分。{top['advice']}")
        if arith_revealed_count + comp_revealed_count > 0:
            insights.append(f"看答案补题记录：累计直接查看答案 {arith_revealed_count + comp_revealed_count} 次（口算 {arith_revealed_count} 次 · 综合 {comp_revealed_count} 次），已自动排除在完成题数之外并优先安排巩固。")
        if sign_confusion >= 1:
            ex_str = f"（{'、'.join(pattern_examples['sign_confusion'])}）" if pattern_examples["sign_confusion"] else ""
            insights.append(f"粗心错因：出现 {sign_confusion} 次「加减符号看混」{ex_str}，说明在混合题中容易顺手按惯性算，闯关页已开启变号视觉提醒帮助纠正。")
        if borrow_inverted >= 1:
            ex_str = f"（{'、'.join(pattern_examples['borrow_inverted'])}）" if pattern_examples["borrow_inverted"] else ""
            insights.append(f"高频误区：出现 {borrow_inverted} 次「退位倒减」{ex_str}，把个位反过来用大数减小数了！建议打印第 12 关竖式填空卷专项巩固借位。")
        if carry_borrow_ten_err >= 1:
            ex_str = f"（{'、'.join(pattern_examples['carry_borrow_ten_err'])}）" if pattern_examples["carry_borrow_ten_err"] else ""
            insights.append(f"高频误区：出现 {carry_borrow_ten_err} 次「进位忘加 1 / 退位忘减 1」{ex_str}，提醒在竖式里把进位小 1 和退位点标清楚再算十位。")
        if off_by_one >= 2:
            insights.append(f"错因发现：最近出现 {off_by_one} 次「结果差 1」，说明孩子还在心底暗数或拆小数时余数易错，建议打印「枝形填空引导卷」强化拆分准确度。")
        if forgot_ten >= 1:
            insights.append(f"错因发现：出现 {forgot_ten} 次「漏写十位 1」，提醒孩子凑满十后记得写上十位的 1。")
        if read_note and with_spk_acc is not None and without_spk_acc is not None and (with_spk_acc - without_spk_acc) >= 15:
            insights.append(f"审题发现：{read_note}")
        if hesitant_correct >= 3:
            insights.append(f"速度提醒：最近有 {hesitant_correct} 道口算虽答对，但思考超过 4.2 秒或反复退格，属于「会算但还不熟」，系统已排入提速队列。")
        if hint_dependent >= 3:
            insights.append(f"独立性提醒：最近有 {hint_dependent} 题依赖了小提示，建议结合纸质「枝形填空引导」逐步脱离提示。")
        if not insights:
            insights.append("太棒了！当前口算与综合做题都既准确又迅速，可以稳步向更高难度进阶！")

    weak_facts.sort(key=lambda x: (0 if x["status"] == "weak" else 1, x["mastery_score"]))
    arith_med_net = _median(arith_net_secs)
    comp_med_net = _median(comp_net_secs)

    return {
        "summary": {
            "total_attempts": total_attempts,
            "accuracy_pct": round((ok_cnt / total_attempts) * 100) if total_attempts else 0,
            "fast_independent_pct": round((fast_ok_cnt / total_attempts) * 100) if total_attempts else 0,
            "avg_first_sec": avg_first_sec,
            "avg_total_sec": avg_total_sec,
            "median_net_sec": round(arith_med_net, 1) if arith_med_net is not None else 0.0,
            "revealed_count": arith_revealed_count,
            "comp_total_attempts": comp_total,
            "comp_accuracy_pct": round((comp_ok / comp_total) * 100) if comp_total else 0,
            "comp_median_net_sec": round(comp_med_net, 1) if comp_med_net is not None else 0.0,
            "comp_revealed_count": comp_revealed_count,
            "mastered_carry_count": mastered_carry,
            "total_carry_count": len(CORE_CARRY_FACTS),
            "mastered_borrow_count": mastered_borrow,
            "total_borrow_count": len(CORE_BORROW_FACTS),
            "weak_fact_count": len(weak_facts),
        },
        "insights": insights,
        "error_patterns": error_patterns,
        "skills": skills_report,
        "weak_facts": weak_facts[:16],
        "recent_notable": recent_notable,
        "type_speed_analysis": {
            "items": type_items,
            "quadrants": quadrants,
            "slowest_top5": slowest_top5,
            "fastest_top5": fastest_top5,
            "most_wrong_top5": most_wrong_top5,
            "benchmarks": {"arith_sec": ARITH_SPEED_BENCH_SEC, "comp_sec": COMP_SPEED_BENCH_SEC},
        },
        "comp_overview": comp_overview,
        "comp_kinds": comp_kinds_list,
        "comp_recent_notable": comp_recent_notable,
        "trends_14d": trends_14d,
        "behavior_insights": behavior_insights,
    }


def _make_problem_obj(
    a: int,
    b: int,
    op: str,
    kind: str,
    reason_tag: str,
    reason_label: str,
    fact_id: str = "",
    ans_override: int | None = None,
) -> dict[str, Any]:
    if kind == "make10-blank":
        ans = 10 - a
        return {
            "id": f"m10:{a}+?",
            "a": a,
            "b": ans,
            "op": "+",
            "ans": ans,
            "kind": "make10-blank",
            "reason_tag": reason_tag,
            "reason_label": reason_label,
        }
    if kind.startswith("unknown-") and ans_override is not None:
        return {
            "id": fact_id or f"unk:{a}{op}?={b}",
            "a": a,
            "b": b,
            "op": op,
            "ans": ans_override,
            "kind": kind,
            "reason_tag": reason_tag,
            "reason_label": reason_label,
        }
    ans = a + b if op == "+" else a - b
    return {
        "id": f"{a}{op}{b}",
        "a": a,
        "b": b,
        "op": op,
        "ans": ans,
        "kind": "normal",
        "reason_tag": reason_tag,
        "reason_label": reason_label,
    }


def _build_variations_for_fact(fact: dict[str, Any], include_borrow: bool = True) -> list[dict[str, Any]]:
    """
    为某一道薄弱题生成「举一反三」变式题：
    1. 交换律变式（8+5 -> 5+8）
    2. 加减互逆变式（8+5=13 -> 13-8 / 13-5）
    3. 同招迁移题（8+5 弱 -> 8+6 / 8+7 / 8+4）
    4. 地基回补题（8+5 弱 -> 8+( )=10、5-2）
    """
    a, b, op, ans = int(fact["a"]), int(fact["b"]), fact["op"], int(fact["ans"])
    kind = str(fact.get("kind") or "normal")
    src = fact["fact_id"]
    out: list[dict[str, Any]] = []

    if kind != "normal":
        return out

    if op == "+" and a < 10 and b < 10 and ans > 10:
        big = max(a, b)
        small = min(a, b)
        need = 10 - big

        # 1. 交换律变式
        if a != b:
            out.append(_make_problem_obj(b, a, "+", "normal", "commute", f"交换律变式（源自 {src}）"))

        # 2. 同招迁移：同一个大数凑十的兄弟题
        siblings = [s for s in range(need + 1, 10) if s != small]
        random.shuffle(siblings)
        for sib in siblings[:2]:
            out.append(_make_problem_obj(big, sib, "+", "normal", "sibling", f"同招举一反三（{big}凑十）"))

        # 3. 加减互逆变式
        if include_borrow:
            out.append(_make_problem_obj(ans, big, "-", "normal", "inverse", f"加减互逆（源自 {src}）"))
            if big != small:
                out.append(_make_problem_obj(ans, small, "-", "normal", "inverse", f"加减互逆（源自 {src}）"))

        # 4. 地基回补：大数的凑十好朋友 + 小数拆出 need
        out.append(_make_problem_obj(big, need, "+", "make10-blank", "foundation", f"凑十地基（{big}的好朋友）"))
        if small > need:
            out.append(_make_problem_obj(small, need, "-", "normal", "foundation", f"拆数地基（为 {src} 铺路）"))

    elif op == "-" and a > 10 and b < 10 and ans < 10:
        # 退位减法的举一反三：想加算减 + 交换减数 + 同被减数
        out.append(_make_problem_obj(b, ans, "+", "normal", "inverse", f"想加算减（源自 {src}）"))
        if b != ans:
            out.append(_make_problem_obj(a, ans, "-", "normal", "commute", f"互换减数（源自 {src}）"))
        out.append(_make_problem_obj(10, b, "-", "normal", "foundation", f"破十地基（10−{b}）"))

    elif op == "+" and (a >= 10 or b >= 10) and (a % 10) + (b % 10) >= 10:
        # 100以内两位数进位加的举一反三（如 15+19 -> 个位进位地基 5+9、交换律 19+15、互逆 34-19、同个位迁移 25+19）
        a1, b1 = a % 10, b % 10
        if a != b:
            out.append(_make_problem_obj(b, a, "+", "normal", "commute", f"交换律变式（源自 {src}）"))
        out.append(_make_problem_obj(a1, b1, "+", "normal", "foundation", f"个位进位地基（为 {src} 铺路）"))
        if include_borrow and ans <= 99:
            out.append(_make_problem_obj(ans, b, "-", "normal", "inverse", f"加减互逆（源自 {src}）"))
        if a + 10 + b <= 99:
            out.append(_make_problem_obj(a + 10, b, "+", "normal", "sibling", f"同个位进位迁移（源自 {src}）"))

    elif op == "-" and a >= 20 and (a % 10) < (b % 10):
        # 100以内两位数退位减的举一反三（如 34-19 -> 20以内退位地基 14-9、想加算减 19+15）
        a1, b1 = a % 10, b % 10
        out.append(_make_problem_obj(10 + a1, b1, "-", "normal", "foundation", f"个位退位地基（为 {src} 铺路）"))
        out.append(_make_problem_obj(b, ans, "+", "normal", "inverse", f"想加算减（源自 {src}）"))
        if a + 10 <= 99:
            out.append(_make_problem_obj(a + 10, b, "-", "normal", "sibling", f"同退位迁移（源自 {src}）"))

    return out


def generate_adaptive_set(
    conn: sqlite3.Connection,
    student_id: int,
    count: int = 18,
    include_borrow: bool = True,
) -> dict[str, Any]:
    """
    4-3-2-1 举一反三智能组卷：
    - 40% 薄弱原题 / 到期复习题
    - 30% 举一反三变式题（交换律 / 同招迁移 / 加减互逆 / 凑十地基）
    - 20% 未掌握的新拓展题
    - 10% 已熟练的信心保底题（放开头和结尾）
    """
    count = max(6, min(count, 60))
    now_ts = int(time.time())
    rows = conn.execute(
        "SELECT * FROM fact_mastery WHERE student_id = ?",
        (student_id,),
    ).fetchall()
    by_id = {r["fact_id"]: r for r in rows}

    weak_due: list[dict[str, Any]] = []
    mastered_pool: list[dict[str, Any]] = []

    for r in rows:
        if r["kind"] not in ("normal", "make10-blank") and not str(r["kind"]).startswith("unknown-"):
            continue
        status = classify_mastery_status(r)
        if status in ("weak", "slow") or (int(r["next_review_at"]) > 0 and int(r["next_review_at"]) <= now_ts and status != "mastered"):
            weak_due.append(
                {
                    "fact_id": r["fact_id"],
                    "a": int(r["a"]),
                    "b": int(r["b"]),
                    "op": r["op"],
                    "ans": int(r["ans"]),
                    "kind": r["kind"],
                    "score": float(r["mastery_score"]),
                    "status": status,
                }
            )
        elif status == "mastered":
            mastered_pool.append(dict(r))

    weak_due.sort(key=lambda x: (0 if x["status"] == "weak" else 1, x["score"]))

    # 如果孩子还没有足够薄弱数据，用最典型高频易错的 8+5、6+7、7+8 等作为冷启动种子
    cold_seeds = [
        (8, 5, "+"), (6, 7, "+"), (7, 8, "+"), (6, 8, "+"),
        (7, 5, "+"), (9, 6, "+"), (8, 7, "+"), (7, 4, "+"),
    ]
    if len(weak_due) < 3:
        existing_ids = {w["fact_id"] for w in weak_due}
        for a, b, op in cold_seeds:
            fid = f"{a}{op}{b}"
            if fid not in existing_ids:
                weak_due.append(
                    {"fact_id": fid, "a": a, "b": b, "op": op, "ans": a + b, "kind": "normal", "score": 45.0, "status": "seed"}
                )

    n_weak = max(2, round(count * 0.40))
    n_var = max(2, round(count * 0.30))
    n_conf = max(1, round(count * 0.10)) if mastered_pool else 0

    chosen: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    # 1. 40% 薄弱原题
    picked_weak_seeds: list[dict[str, Any]] = []
    for w in weak_due:
        if len(picked_weak_seeds) >= n_weak:
            break
        if w["fact_id"] in seen_ids:
            continue
        seen_ids.add(w["fact_id"])
        label = "薄弱原题" if w["status"] == "weak" else ("提速复习题" if w["status"] == "slow" else "高频核心题")
        tag = "weak" if w["status"] in ("weak", "slow") else "core"
        obj = _make_problem_obj(
            w["a"], w["b"], w["op"], w["kind"], tag, label,
            fact_id=w["fact_id"], ans_override=w["ans"],
        )
        chosen.append(obj)
        picked_weak_seeds.append(w)

    # 2. 30% 举一反三变式题
    var_candidates: list[dict[str, Any]] = []
    for w in picked_weak_seeds[:5]:
        var_candidates.extend(_build_variations_for_fact(w, include_borrow=include_borrow))
    random.shuffle(var_candidates)

    var_added = 0
    for vc in var_candidates:
        if var_added >= n_var or len(chosen) >= count - n_conf:
            break
        if vc["id"] in seen_ids:
            continue
        seen_ids.add(vc["id"])
        chosen.append(vc)
        var_added += 1

    # 3. 10% 信心保底题（先选出，最后放第1题和末尾）
    conf_items: list[dict[str, Any]] = []
    random.shuffle(mastered_pool)
    for mp in mastered_pool:
        if len(conf_items) >= n_conf:
            break
        if mp["fact_id"] in seen_ids:
            continue
        seen_ids.add(mp["fact_id"])
        conf_items.append(
            _make_problem_obj(
                int(mp["a"]), int(mp["b"]), mp["op"], mp["kind"], "confidence", "信心保底题",
                fact_id=str(mp["fact_id"]), ans_override=int(mp["ans"]),
            )
        )

    # 4. 20%（以及其余空位）用未测/待拓展核心进位题补齐
    frontier_pool = [f for f in CORE_CARRY_FACTS if f["id"] not in by_id]
    if include_borrow:
        frontier_pool += [f for f in CORE_BORROW_FACTS if f["id"] not in by_id][:12]
    random.shuffle(frontier_pool)

    for fp in frontier_pool:
        if len(chosen) + len(conf_items) >= count:
            break
        if fp["id"] in seen_ids:
            continue
        seen_ids.add(fp["id"])
        chosen.append(
            _make_problem_obj(fp["a"], fp["b"], fp["op"], fp["kind"], "frontier", "新拓展题")
        )

    # 如果数量仍不足（例如题数=40/60），从核心池循环补足
    all_fallback = list(CORE_CARRY_FACTS) + (list(CORE_BORROW_FACTS) if include_borrow else [])
    while len(chosen) + len(conf_items) < count:
        random.shuffle(all_fallback)
        for fb in all_fallback:
            if len(chosen) + len(conf_items) >= count:
                break
            if chosen and chosen[-1]["id"] == fb["id"]:
                continue
            chosen.append(
                _make_problem_obj(fb["a"], fb["b"], fb["op"], fb["kind"], "practice", "综合巩固")
            )

    # 编排顺序：把信心保底题放第 1 题和最后 1 题，其余适度打散避免枯燥
    random.shuffle(chosen)
    final_list: list[dict[str, Any]] = []
    if conf_items:
        final_list.append(conf_items[0])
    final_list.extend(chosen)
    if len(conf_items) > 1:
        final_list.extend(conf_items[1:])

    # 统计配比摘要
    breakdown: dict[str, int] = {}
    for item in final_list:
        t = item["reason_tag"]
        breakdown[t] = breakdown.get(t, 0) + 1

    return {
        "count": len(final_list),
        "breakdown": breakdown,
        "problems": final_list,
    }
