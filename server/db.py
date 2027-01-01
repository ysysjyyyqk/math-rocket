"""
db.py — SQLite (WAL 模式) 数据层：家庭档案、孩子档案、细粒度作答日志、熟练度与打卡表
"""

from __future__ import annotations

import hashlib
import os
import secrets
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

DEFAULT_DB_PATH = Path(
    os.environ.get(
        "MATH_ROCKET_DB_PATH",
        str(Path(__file__).resolve().parent.parent / "data" / "math_rocket.db"),
    )
)


def ensure_db_dir(db_path: Path = DEFAULT_DB_PATH) -> None:
    db_path.parent.mkdir(parents=True, exist_ok=True)


def get_connection(db_path: Path = DEFAULT_DB_PATH) -> sqlite3.Connection:
    ensure_db_dir(db_path)
    conn = sqlite3.connect(str(db_path), timeout=15.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    conn.execute("PRAGMA busy_timeout=5000;")
    return conn


@contextmanager
def db_session(db_path: Path = DEFAULT_DB_PATH) -> Iterator[sqlite3.Connection]:
    conn = get_connection(db_path)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path: Path = DEFAULT_DB_PATH) -> None:
    with db_session(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS families (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                family_code TEXT NOT NULL UNIQUE,
                parent_pin_hash TEXT NOT NULL DEFAULT '',
                created_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS students (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                family_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                avatar TEXT NOT NULL DEFAULT '🚀',
                grade TEXT NOT NULL DEFAULT '一年级',
                kid_theme TEXT NOT NULL DEFAULT 'sky',
                sound_enabled INTEGER NOT NULL DEFAULT 1,
                prefs_json TEXT NOT NULL DEFAULT '{}',
                created_at INTEGER NOT NULL,
                FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS paper_sheets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                seed_code TEXT NOT NULL,
                title TEXT NOT NULL,
                stage TEXT NOT NULL DEFAULT 'carry20',
                date_str TEXT NOT NULL DEFAULT '',
                problems_json TEXT NOT NULL DEFAULT '[]',
                wrong_ids_json TEXT NOT NULL DEFAULT '[]',
                slow_ids_json TEXT NOT NULL DEFAULT '[]',
                reviewed_at INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL,
                UNIQUE(student_id, seed_code),
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_paper_sheets_student_time
                ON paper_sheets(student_id, created_at DESC);

            CREATE TABLE IF NOT EXISTS attempt_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                fact_id TEXT NOT NULL,
                a INTEGER NOT NULL,
                b INTEGER NOT NULL,
                op TEXT NOT NULL,
                ans INTEGER NOT NULL,
                kind TEXT NOT NULL DEFAULT 'normal',
                stage TEXT NOT NULL DEFAULT 'carry20',
                skill_tags_json TEXT NOT NULL DEFAULT '[]',
                is_correct INTEGER NOT NULL,
                first_key_ms INTEGER NOT NULL DEFAULT 0,
                total_ms INTEGER NOT NULL DEFAULT 0,
                backspace_count INTEGER NOT NULL DEFAULT 0,
                hint_level INTEGER NOT NULL DEFAULT 0,
                wrong_inputs_json TEXT NOT NULL DEFAULT '[]',
                source TEXT NOT NULL DEFAULT 'online',
                created_at INTEGER NOT NULL,
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_attempts_student_time
                ON attempt_logs(student_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_attempts_student_fact
                ON attempt_logs(student_id, fact_id);

            CREATE TABLE IF NOT EXISTS fact_mastery (
                student_id INTEGER NOT NULL,
                fact_id TEXT NOT NULL,
                a INTEGER NOT NULL,
                b INTEGER NOT NULL,
                op TEXT NOT NULL,
                ans INTEGER NOT NULL,
                kind TEXT NOT NULL DEFAULT 'normal',
                attempts INTEGER NOT NULL DEFAULT 0,
                correct INTEGER NOT NULL DEFAULT 0,
                wrong INTEGER NOT NULL DEFAULT 0,
                total_first_ms INTEGER NOT NULL DEFAULT 0,
                total_ms INTEGER NOT NULL DEFAULT 0,
                backspace_total INTEGER NOT NULL DEFAULT 0,
                hint_used_total INTEGER NOT NULL DEFAULT 0,
                mastery_score REAL NOT NULL DEFAULT 50.0,
                interval_days INTEGER NOT NULL DEFAULT 1,
                next_review_at INTEGER NOT NULL DEFAULT 0,
                manual_mark TEXT NOT NULL DEFAULT '',
                last_seen_at INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY (student_id, fact_id),
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS daily_checkins (
                student_id INTEGER NOT NULL,
                date_str TEXT NOT NULL,
                online_count INTEGER NOT NULL DEFAULT 0,
                printed_count INTEGER NOT NULL DEFAULT 0,
                best_time_sec INTEGER,
                PRIMARY KEY (student_id, date_str),
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS comp_attempt_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                module TEXT NOT NULL,
                kind_key TEXT NOT NULL,
                sub_mode TEXT NOT NULL DEFAULT '',
                difficulty TEXT NOT NULL DEFAULT 'standard',
                is_correct INTEGER NOT NULL,
                wrong_count INTEGER NOT NULL DEFAULT 0,
                wrong_labels_json TEXT NOT NULL DEFAULT '[]',
                first_action_ms INTEGER NOT NULL DEFAULT 0,
                total_ms INTEGER NOT NULL DEFAULT 0,
                coach_dwell_ms INTEGER NOT NULL DEFAULT 0,
                help_tier INTEGER NOT NULL DEFAULT 0,
                proactive_help INTEGER NOT NULL DEFAULT 0,
                revealed_answer INTEGER NOT NULL DEFAULT 0,
                speak_count INTEGER NOT NULL DEFAULT 0,
                auto_speak INTEGER NOT NULL DEFAULT 0,
                exploded_cube INTEGER NOT NULL DEFAULT 0,
                is_followup INTEGER NOT NULL DEFAULT 0,
                source TEXT NOT NULL DEFAULT 'practice',
                session_id TEXT NOT NULL DEFAULT '',
                q_index INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL,
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_comp_attempts_student_time
                ON comp_attempt_logs(student_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_comp_attempts_student_kind
                ON comp_attempt_logs(student_id, kind_key);
            CREATE INDEX IF NOT EXISTS idx_comp_attempts_student_mod
                ON comp_attempt_logs(student_id, module);

            CREATE TABLE IF NOT EXISTS comp_kind_mastery (
                student_id INTEGER NOT NULL,
                kind_key TEXT NOT NULL,
                module TEXT NOT NULL,
                attempts INTEGER NOT NULL DEFAULT 0,
                correct INTEGER NOT NULL DEFAULT 0,
                wrong INTEGER NOT NULL DEFAULT 0,
                revealed_total INTEGER NOT NULL DEFAULT 0,
                hint_total INTEGER NOT NULL DEFAULT 0,
                speak_total INTEGER NOT NULL DEFAULT 0,
                total_first_ms INTEGER NOT NULL DEFAULT 0,
                total_net_ms INTEGER NOT NULL DEFAULT 0,
                mastery_score REAL NOT NULL DEFAULT 50.0,
                last_seen_at INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY (student_id, kind_key),
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS daily_missions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                mission_id TEXT NOT NULL,
                date_str TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'completed',
                stage TEXT NOT NULL DEFAULT 'carry20',
                stage_name TEXT NOT NULL DEFAULT '',
                total_count INTEGER NOT NULL DEFAULT 0,
                correct_count INTEGER NOT NULL DEFAULT 0,
                wrong_count INTEGER NOT NULL DEFAULT 0,
                error_rate_pct INTEGER NOT NULL DEFAULT 0,
                avg_sec REAL NOT NULL DEFAULT 0.0,
                duration_sec INTEGER NOT NULL DEFAULT 0,
                payload_json TEXT NOT NULL DEFAULT '{}',
                completed_at INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL,
                UNIQUE(student_id, mission_id),
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_daily_missions_student_time
                ON daily_missions(student_id, completed_at DESC);
            """
        )
        # 幂等迁移：为已有生产库补充新增列
        cols = {row["name"] for row in conn.execute("PRAGMA table_info(students)").fetchall()}
        if "prefs_json" not in cols:
            conn.execute("ALTER TABLE students ADD COLUMN prefs_json TEXT NOT NULL DEFAULT '{}'")

        att_cols = {row["name"] for row in conn.execute("PRAGMA table_info(attempt_logs)").fetchall()}
        att_migrations = [
            ("sub_skill", "TEXT NOT NULL DEFAULT ''"),
            ("coach_dwell_ms", "INTEGER NOT NULL DEFAULT 0"),
            ("nudge_triggered", "INTEGER NOT NULL DEFAULT 0"),
            ("op_flipped", "INTEGER NOT NULL DEFAULT 0"),
            ("input_mode", "TEXT NOT NULL DEFAULT 'horiz'"),
            ("vert_mark_used", "INTEGER NOT NULL DEFAULT 0"),
            ("revealed_answer", "INTEGER NOT NULL DEFAULT 0"),
            ("session_id", "TEXT NOT NULL DEFAULT ''"),
            ("q_index", "INTEGER NOT NULL DEFAULT 0"),
        ]
        for col_name, col_def in att_migrations:
            if col_name not in att_cols:
                conn.execute(f"ALTER TABLE attempt_logs ADD COLUMN {col_name} {col_def}")

        fm_cols = {row["name"] for row in conn.execute("PRAGMA table_info(fact_mastery)").fetchall()}
        fm_migrations = [
            ("revealed_total", "INTEGER NOT NULL DEFAULT 0"),
            ("total_net_ms", "INTEGER NOT NULL DEFAULT 0"),
        ]
        for col_name, col_def in fm_migrations:
            if col_name not in fm_cols:
                conn.execute(f"ALTER TABLE fact_mastery ADD COLUMN {col_name} {col_def}")


def hash_pin(pin: str) -> str:
    clean = (pin or "").strip()
    if not clean:
        return ""
    salt = secrets.token_hex(8)
    digest = hashlib.pbkdf2_hmac("sha256", clean.encode("utf-8"), salt.encode("utf-8"), 60000).hex()
    return f"{salt}${digest}"


def verify_pin(pin: str, stored_hash: str) -> bool:
    if not stored_hash:
        return True
    try:
        salt, expected = stored_hash.split("$", 1)
    except ValueError:
        return False
    digest = hashlib.pbkdf2_hmac("sha256", (pin or "").strip().encode("utf-8"), salt.encode("utf-8"), 60000).hex()
    return secrets.compare_digest(digest, expected)


def generate_family_code(conn: sqlite3.Connection) -> str:
    # 生成易记的 6 位家庭同步码（去掉易混淆的 O/0/I/1）
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    for _ in range(30):
        code = "".join(secrets.choice(alphabet) for _ in range(6))
        exists = conn.execute("SELECT 1 FROM families WHERE family_code = ?", (code,)).fetchone()
        if not exists:
            return code
    return f"MR{int(time.time()) % 10000}"
