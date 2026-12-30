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