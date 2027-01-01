import json
import sqlite3
from datetime import datetime
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent / "history.db"


def get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS quiz_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                subject TEXT NOT NULL,
                topic TEXT NOT NULL,
                score REAL NOT NULL,
                total REAL NOT NULL,
                percentage REAL NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS chat_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                subject TEXT NOT NULL,
                question TEXT NOT NULL,
                answer TEXT NOT NULL,
                sources TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )


def save_quiz(subject: str, topic: str, score: float, total: float):
    pct = round((score / total) * 100, 1) if total > 0 else 0.0
    now = datetime.now().strftime("%d %b %Y, %I:%M %p")
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO quiz_history (subject, topic, score, total, percentage, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (subject, topic, score, total, pct, now),
        )


def get_quiz_history(limit: int = 20):
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM quiz_history ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
        return [dict(r) for r in rows]


def save_chat(subject: str, question: str, answer: str, sources: list):
    now = datetime.now().strftime("%d %b %Y, %I:%M %p")
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO chat_history (subject, question, answer, sources, created_at) VALUES (?, ?, ?, ?, ?)",
            (subject, question, answer, json.dumps(sources), now),
        )


def get_chat_history(limit: int = 20):
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM chat_history ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
        result = []
        for r in rows:
            item = dict(r)
            item["sources"] = json.loads(item["sources"])
            result.append(item)
        return result

import hashlib
import os


def hash_password(password: str, salt: bytes = None) -> str:
    if salt is None:
        salt = os.urandom(16)
    pw_hash = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 100000)
    return f"{salt.hex()}:{pw_hash.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt_hex, hash_hex = stored.split(":")
        salt = bytes.fromhex(salt_hex)
        check = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 100000)
        return check.hex() == hash_hex
    except Exception:
        return False


def init_users_table():
    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'student',
                full_name TEXT NOT NULL DEFAULT '',
                stream TEXT NOT NULL DEFAULT '',
                year TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            )
            """
        )


init_users_table()


def username_exists(username: str) -> bool:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT id FROM users WHERE LOWER(username) = LOWER(?)",
            (username.strip(),),
        ).fetchone()
        return row is not None


def suggest_usernames(base: str) -> list:
    clean = "".join(ch for ch in base.lower() if ch.isalnum() or ch == "_")[:16] or "student"
    suggestions = []
    for candidate in [f"{clean}1", f"{clean}_cse", f"{clean}2027", f"{clean}_aktu"]:
        if not username_exists(candidate):
            suggestions.append(candidate)
    return suggestions[:3]


def register_user(username: str, password: str, role: str = "student"):
    clean_user = username.strip()
    if username_exists(clean_user):
        return {
            "error": "taken",
            "suggestions": suggest_usernames(clean_user),
        }
    now = datetime.now().strftime("%d %b %Y, %I:%M %p")
    pw_hash = hash_password(password)
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO users (username, password_hash, role, full_name, stream, year, created_at) VALUES (?, ?, ?, '', '', '', ?)",
            (clean_user, pw_hash, role, now),
        )
        user_id = cur.lastrowid
    return {
        "id": user_id,
        "username": clean_user,
        "role": role,
        "name": "",
        "stream": "",
        "year": "",
    }


def login_user(username: str, password: str):
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE LOWER(username) = LOWER(?)",
            (username.strip(),),
        ).fetchone()
    if not row:
        return None
    if not verify_password(password, row["password_hash"]):
        return None
    return {
        "id": row["id"],
        "username": row["username"],
        "role": row["role"],
        "name": row["full_name"],
        "stream": row["stream"],
        "year": row["year"],
    }


def update_user_profile(username: str, full_name: str, stream: str, year: str):
    with get_conn() as conn:
        conn.execute(
            "UPDATE users SET full_name = ?, stream = ?, year = ? WHERE LOWER(username) = LOWER(?)",
            (full_name.strip(), stream.strip(), year.strip(), username.strip()),
        )
        row = conn.execute(
            "SELECT * FROM users WHERE LOWER(username) = LOWER(?)",
            (username.strip(),),
        ).fetchone()
    if not row:
        return None
    return {
        "id": row["id"],
        "username": row["username"],
        "role": row["role"],
        "name": row["full_name"],
        "stream": row["stream"],
        "year": row["year"],
    }

def upgrade_history_tables():
    with get_conn() as conn:
        for table in ["quiz_history", "chat_history"]:
            try:
                conn.execute(f"ALTER TABLE {table} ADD COLUMN username TEXT DEFAULT ''")
            except Exception:
                pass


upgrade_history_tables()


def save_quiz_for_user(username: str, subject: str, topic: str, score: float, total: float):
    pct = round((score / total) * 100, 1) if total > 0 else 0.0
    now = datetime.now().strftime("%d %b %Y, %I:%M %p")
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO quiz_history (username, subject, topic, score, total, percentage, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (username.strip(), subject, topic, score, total, pct, now),
        )


def save_chat_for_user(username: str, subject: str, question: str, answer: str, sources: list):
    now = datetime.now().strftime("%d %b %Y, %I:%M %p")
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO chat_history (username, subject, question, answer, sources, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (username.strip(), subject, question, answer, json.dumps(sources), now),
        )


def get_user_history(username: str, limit: int = 30):
    with get_conn() as conn:
        quizzes = conn.execute(
            "SELECT * FROM quiz_history WHERE LOWER(username) = LOWER(?) ORDER BY id DESC LIMIT ?",
            (username.strip(), limit),
        ).fetchall()
        chats = conn.execute(
            "SELECT * FROM chat_history WHERE LOWER(username) = LOWER(?) ORDER BY id DESC LIMIT ?",
            (username.strip(), limit),
        ).fetchall()
    chat_list = []
    for r in chats:
        item = dict(r)
        item["sources"] = json.loads(item["sources"])
        chat_list.append(item)
    return {"quizzes": [dict(q) for q in quizzes], "chats": chat_list}


def get_admin_overview():
    with get_conn() as conn:
        students = conn.execute(
            "SELECT username, full_name, stream, year, created_at FROM users WHERE role = 'student' ORDER BY id DESC"
        ).fetchall()
        quizzes = conn.execute(
            "SELECT * FROM quiz_history ORDER BY id DESC LIMIT 100"
        ).fetchall()
        chats = conn.execute(
            "SELECT * FROM chat_history ORDER BY id DESC LIMIT 50"
        ).fetchall()

    student_summaries = []
    for s in students:
        uname = s["username"]
        sq = [q for q in quizzes if (q["username"] or "").lower() == uname.lower()]
        avg = round(sum(q["percentage"] for q in sq) / len(sq), 1) if sq else 0.0
        student_summaries.append(
            {
                "username": uname,
                "name": s["full_name"] or uname,
                "stream": s["stream"] or "-",
                "year": s["year"] or "-",
                "quizzes_taken": len(sq),
                "avg_score": avg,
                "joined_at": s["created_at"],
            }
        )

    chat_list = []
    for r in chats:
        item = dict(r)
        item["sources"] = json.loads(item["sources"])
        chat_list.append(item)

    return {
        "total_students": len(student_summaries),
        "total_quizzes": len(quizzes),
        "students": student_summaries,
        "quizzes": [dict(q) for q in quizzes],
        "chats": chat_list,
    }