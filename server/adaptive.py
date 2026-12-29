"""
adaptive.py — 薄弱项诊断引擎 + 艾宾浩斯熟练度更新 + 「举一反三」4-3-2-1 智能出题算法
"""

from __future__ import annotations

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
) -> dict[str, Any]:
    """
    结合反应速度、退格犹豫、提示依赖度与艾宾浩斯遗忘曲线，计算单题新熟练度。
    """
    prev_score = float(prev["mastery_score"]) if prev else 50.0
    prev_interval = int(prev["interval_days"]) if prev else 1
    prev_mark = prev["manual_mark"] if prev else ""

    eff_ms = first_key_ms if first_key_ms > 0 else total_ms
    eff_ms = max(350, min(eff_ms, 25000))
    total_clamped = max(350, min(total_ms, 25000))

    if not is_correct:
        new_score = max(5.0, prev_score - 24.0)
        new_interval = 0  # 立即可再次复习
        next_review = now_ts + 4 * 3600  # 4小时后（或下次练习立即优先）
        new_mark = "" if prev_mark == "mastered" else prev_mark
    else:
        # 根据速度、提示和退格评估本次答题质量（0~3）
        if hint_level >= 2:
            delta = -4.0
            new_interval = 1
        elif hint_level == 1 or backspace_count >= 2:
            delta = 4.0
            new_interval = 1
        elif eff_ms <= 2800 and total_clamped <= 3600 and backspace_count == 0:
            # 真正秒答条件反射！
            delta = 18.0
            new_interval = min(14, max(2, prev_interval * 2))
        elif eff_ms <= 4000 and total_clamped <= 4800:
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


def build_diagnosis_report(conn: sqlite3.Connection, student_id: int) -> dict[str, Any]:
    """
    生成家长「学情诊断报告」：
    - 核心总览 KPI
    - 各知识点技能薄弱度排行与教学建议
    - 错答模式根因分析（如经常差1、进位漏加十位等）
    - 最近慢题/错题作答明细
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
        LIMIT 120
        """,
        (student_id,),
    ).fetchall()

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

    # 按技能标签聚合表现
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
        avg_first = (row["total_first_ms"] / attempts) if attempts > 0 else 0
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

    # 整理技能诊断列表（优先展示有数据且薄弱的技能）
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

    # 错答模式根因分析（覆盖小学口算 5 大经典错因）
    sign_confusion = 0
    off_by_one = 0
    forgot_ten = 0
    carry_borrow_ten_err = 0
    borrow_inverted = 0
    hint_dependent = 0
    hesitant_correct = 0
    pattern_examples: dict[str, list[str]] = {
        "sign_confusion": [],
        "off_by_one": [],
        "forgot_ten": [],
        "carry_borrow_ten_err": [],
        "borrow_inverted": [],
    }
    recent_notable: list[dict[str, Any]] = []

    def _add_ex(key: str, text: str) -> None:
        if text not in pattern_examples[key] and len(pattern_examples[key]) < 3:
            pattern_examples[key].append(text)

    for att in recent_attempts:
        wrongs = json.loads(att["wrong_inputs_json"] or "[]")
        ans = int(att["ans"])
        a_val = int(att["a"])
        b_val = int(att["b"])
        op_val = str(att["op"])
        kind_val = str(att["kind"] or "normal")
        fid = str(att["fact_id"])

        for w in wrongs:
            try:
                wv = int(w)
            except (TypeError, ValueError):
                continue

            # 1. 20 以内进位漏写十位 1（优先于符号看混，避免 8+5=13 填 3 同时命中 8-5=3 与 13-10=3）
            if kind_val == "normal" and op_val == "+" and a_val < 10 and b_val < 10 and ans >= 10 and wv == ans - 10:
                forgot_ten += 1
                _add_ex("forgot_ten", f"{fid} 错填 {wv}")
            # 2. 加减符号看混（如 13-5 填 18，或 9+6 填 3）
            elif kind_val == "normal" and (
                (op_val == "-" and wv == a_val + b_val)
                or (op_val == "+" and a_val != b_val and wv == abs(a_val - b_val))
            ):
                sign_confusion += 1
                _add_ex("sign_confusion", f"{fid} 错填 {wv}")
            # 3. 两位数退位“倒减”（如 34-19 算成 25）
            elif op_val == "-" and a_val >= 20 and (a_val % 10) < (b_val % 10) and wv == (a_val // 10 - b_val // 10) * 10 + ((b_val % 10) - (a_val % 10)):
                borrow_inverted += 1
                _add_ex("borrow_inverted", f"{fid} 错填 {wv}")
            # 4. 两位数进位忘加 1 / 退位忘减 1
            elif (
                (op_val == "+" and (a_val >= 10 or b_val >= 10) and (a_val % 10) + (b_val % 10) >= 10 and wv == ans - 10)
                or (op_val == "-" and a_val >= 20 and (a_val % 10) < (b_val % 10) and wv == ans + 10)
            ):
                carry_borrow_ten_err += 1
                _add_ex("carry_borrow_ten_err", f"{fid} 错填 {wv}")
            # 5. 结果差 1
            elif kind_val != "compare" and abs(wv - ans) == 1:
                off_by_one += 1
                _add_ex("off_by_one", f"{fid} 错填 {wv}")

        if int(att["hint_level"]) >= 1:
            hint_dependent += 1
        if int(att["is_correct"]) == 1 and (int(att["backspace_count"]) > 0 or int(att["total_ms"]) > 4200):
            hesitant_correct += 1

        if (int(att["is_correct"]) == 0 or int(att["total_ms"]) > 4000 or int(att["hint_level"]) > 0) and len(recent_notable) < 12:
            recent_notable.append(
                {
                    "fact_id": fid,
                    "ans": ans,
                    "kind": kind_val,
                    "is_correct": bool(att["is_correct"]),
                    "first_sec": round(int(att["first_key_ms"]) / 1000.0, 1),
                    "total_sec": round(int(att["total_ms"]) / 1000.0, 1),
                    "backspace_count": int(att["backspace_count"]),
                    "hint_level": int(att["hint_level"]),
                    "wrong_inputs": wrongs,
                    "created_at": int(att["created_at"]),
                }
            )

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
    if total_attempts == 0:
        insights.append("还没有云端在线作答记录哦！让小朋友用平板做完 1 组（10题），系统就会自动生成专属薄弱项分析与举一反三题单。")
    else:
        if skills_report and skills_report[0]["level"] in ("weak", "slow"):
            top = skills_report[0]
            ex = f"（例如 {'、'.join(top['weak_examples'])}）" if top["weak_examples"] else ""
            insights.append(f"当前头号薄弱区：【{top['name']}】{ex}，掌握度 {top['mastery_score']} 分。{top['advice']}")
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
            insights.append(f"错因发现：最近出现 {off_by_one} 次「结果差 1」（如把 13 算成 12 或 14），说明孩子还在心底暗数或拆小数时余数易错，建议打印「枝形填空引导卷」强化拆分准确度。")
        if forgot_ten >= 1:
            insights.append(f"错因发现：出现 {forgot_ten} 次「漏写十位 1」（如把 13 填成 3），提醒孩子凑满十后记得写上十位的 1。")
        if hesitant_correct >= 3:
            insights.append(f"速度提醒：最近有 {hesitant_correct} 道题虽然答对，但思考超过 4.2 秒或反复退格，属于「会算但还不熟」，系统已自动排入举一反三提速队列。")
        if hint_dependent >= 3:
            insights.append(f"独立性提醒：最近有 {hint_dependent} 题依赖了小提示，建议在打印卷使用「枝形填空引导」，让孩子亲手拆数逐步脱离提示。")
        if not insights:
            insights.append("太棒了！当前做题既准确又迅速，可以向括号填空、连加连减、比大小与两位数进退位稳步进阶！")

    weak_facts.sort(key=lambda x: (0 if x["status"] == "weak" else 1, x["mastery_score"]))

    return {
        "summary": {
            "total_attempts": total_attempts,
            "accuracy_pct": round((ok_cnt / total_attempts) * 100) if total_attempts else 0,
            "fast_independent_pct": round((fast_ok_cnt / total_attempts) * 100) if total_attempts else 0,
            "avg_first_sec": avg_first_sec,
            "avg_total_sec": avg_total_sec,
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
