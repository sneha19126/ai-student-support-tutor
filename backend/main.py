import os
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from google import genai
from rag import load_chunks, search_notes

load_dotenv()

api_key = os.getenv("GEMINI_API_KEY")
if not api_key:
    raise ValueError("GEMINI_API_KEY not found in .env file")

client = genai.Client(api_key=api_key)

from groq import Groq
def ask_groq(prompt: str) -> str:
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if not groq_key:
        raise RuntimeError("GROQ_API_KEY is missing")
    groq_client = Groq(api_key=groq_key)
    res = groq_client.chat.completions.create(
        model="openai/gpt-oss-120b",
        messages=[{"role": "user", "content": prompt}],
    )
    return res.choices[0].message.content or ""

def generate_with_fallback(prompt: str) -> str:
    try:
        res = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=prompt,
        )
        return res.text or ""
    except Exception as gemini_err:
        print("Gemini failed, switching to Groq:", gemini_err)
        return ask_groq(prompt)

app = FastAPI(title="Student Support AI Backend")

# Allow the Next.js frontend (port 3000) to call this backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Load all PDF/TXT notes from the data folder when the server starts
CHUNKS = load_chunks()


class AskRequest(BaseModel):
    question: str
    subject: str = "General"


@app.get("/")
def home():
    return {
        "status": "ok",
        "message": "Student Support AI Backend is running!",
        "chunks_loaded": len(CHUNKS),
    }


@app.get("/notes")
def list_notes():
    sources = sorted(set(c["source"] for c in CHUNKS))
    return {"files": sources, "total_chunks": len(CHUNKS)}


@app.post("/ask")
def ask_ai(req: AskRequest):
    try:
        matches = search_notes(req.question, CHUNKS, top_k=4)
        sources = sorted(set(m["source"] for m in matches))

        if matches:
            context = "\n\n---\n\n".join(
                f"[Source: {m['source']}]\n{m['text']}" for m in matches
            )
            prompt = (
                f"You are a helpful B.Tech CSE (AKTU) student support tutor. "
                f"Subject: {req.subject}.\n"
                f"Use the study material below to answer the student's question clearly "
                f"and step by step. If the material doesn't cover something, say so briefly "
                f"and still give a clear textbook explanation.\n\n"
                f"Study Material:\n{context}\n\n"
                f"Student Question: {req.question}"
            )
        else:
            prompt = (
                f"You are a helpful B.Tech CSE (AKTU) student support tutor. "
                f"Subject: {req.subject}. "
                f"Answer clearly, simply, and step by step for a student.\n\n"
                f"Student Question: {req.question}"
            )

        answer = generate_with_fallback(prompt)
        save_chat(req.subject, req.question, answer, sources)
        return {"answer": answer, "sources": sources}

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

class ScoreItem(BaseModel):
    topic: str
    score: float
    total: float


class ReviewRequest(BaseModel):
    subject: str = "General"
    results: list[ScoreItem]


@app.post("/review-result")
def review_result(req: ReviewRequest):
    try:
        breakdown = []
        for item in req.results:
            pct = round((item.score / item.total) * 100, 1) if item.total > 0 else 0.0
            if pct >= 75:
                status = "Strong"
            elif pct >= 50:
                status = "Needs Practice"
            else:
                status = "High Priority"
            breakdown.append(
                {
                    "topic": item.topic,
                    "score": item.score,
                    "total": item.total,
                    "percentage": pct,
                    "status": status,
                }
            )

        summary_lines = "\n".join(
            f"- {b['topic']}: {b['score']}/{b['total']} ({b['percentage']}%) — {b['status']}"
            for b in breakdown
        )

        prompt = (
            f"You are an academic mentor for a B.Tech CSE (AKTU) student. "
            f"Subject: {req.subject}.\n"
            f"Here are the student's latest quiz/test results:\n{summary_lines}\n\n"
            f"Give a short, encouraging review (under 150 words) highlighting:\n"
            f"1. Which areas to focus on first\n"
            f"2. What to keep doing well\n"
            f"3. A simple 3-step revision plan for the weak topics."
        )

        advice = generate_with_fallback(prompt)
        for b in breakdown:
            save_quiz(req.subject, b["topic"], b["score"], b["total"])
        return {"breakdown": breakdown, "advice": advice}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

import json
import re


class QuizRequest(BaseModel):
    subject: str = "General"
    topic: str = "Unit 1"
    num_questions: int = 5


@app.post("/generate-quiz")
def generate_quiz(req: QuizRequest):
    try:
        matches = search_notes(f"{req.subject} {req.topic}", CHUNKS, top_k=4)
        context = "\n\n".join(m["text"] for m in matches) if matches else ""

        prompt = (
            f"Create {req.num_questions} multiple-choice questions (MCQs) for a B.Tech CSE (AKTU) student.\n"
            f"Subject: {req.subject}\nTopic: {req.topic}\n"
        )
        if context:
            prompt += f"\nUse this study material:\n{context}\n"

        prompt += (
            "\nReturn ONLY a valid JSON array (no markdown fences, no extra text). "
            "Each item must have exactly these keys:\n"
            '  "question": string,\n'
            '  "options": array of 4 short strings,\n'
            '  "answer_index": integer (0, 1, 2, or 3),\n'
            '  "explanation": short 1-sentence string\n'
        )

        raw = generate_with_fallback(prompt).strip()
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
        questions = json.loads(raw)
        return {"questions": questions}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

from fastapi import File, UploadFile
from pathlib import Path
import shutil

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

@app.post("/upload-note")
async def upload_note(file: UploadFile = File(...)):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are allowed.")
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    safe_name = Path(file.filename).name
    dest = DATA_DIR / safe_name
    with dest.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    from pypdf import PdfReader
    reader = PdfReader(str(dest))
    full_text = "\n".join((page.extract_text() or "") for page in reader.pages)
    new_chunks = []
    for i in range(0, len(full_text), 680):
        piece = full_text[i:i + 800].strip()
        if piece:
            new_chunks.append({"source": safe_name, "text": piece})

    global CHUNKS
    CHUNKS = [c for c in CHUNKS if c.get("source") != safe_name] + new_chunks
    sources = sorted(set(c["source"] for c in CHUNKS))
    return {
        "filename": safe_name,
        "files": sources,
        "total_chunks": len(CHUNKS),
    }

from db import (
    init_db,
    register_user,
    login_user,
    update_user_profile,
    save_quiz,
    get_quiz_history,
    save_chat,
    get_chat_history,
    save_quiz_for_user,
    save_chat_for_user,
    get_user_history,
    get_admin_overview,
)
init_db()


class SaveQuizRequest(BaseModel):
    subject: str = "General"
    topic: str
    score: float
    total: float
    username: str = ""

@app.post("/history/quiz")
def add_quiz_history(req: SaveQuizRequest):
    if req.username:
        save_quiz_for_user(req.username, req.subject, req.topic, req.score, req.total)
    else:
        save_quiz(req.subject, req.topic, req.score, req.total)
    return {"status": "saved"}

@app.get("/history")
def read_history(username: str = ""):
    if username:
        return get_user_history(username)
    return {
        "quizzes": get_quiz_history(20),
        "chats": get_chat_history(20),
    }

@app.get("/admin/overview")
def admin_overview():
    return get_admin_overview()




class AuthRequest(BaseModel):
    username: str
    password: str
    role: str = "student"


class ProfileUpdateRequest(BaseModel):
    username: str
    name: str
    stream: str
    year: str


@app.post("/auth/signup")
def signup(req: AuthRequest):
    if len(req.username.strip()) < 3:
        raise HTTPException(status_code=400, detail="Username must be at least 3 characters.")
    if len(req.password) < 4:
        raise HTTPException(status_code=400, detail="Password must be at least 4 characters.")
    result = register_user(req.username, req.password, "student")
    if "error" in result:
        raise HTTPException(
            status_code=409,
            detail={
                "message": "That username is already taken. Try one of these:",
                "suggestions": result["suggestions"],
            },
        )
    return {"user": result}


import os


@app.post("/auth/login")
def login(req: AuthRequest):
    from dotenv import load_dotenv
    load_dotenv()
    admin_user = os.getenv("ADMIN_USERNAME", "").strip()
    admin_pass = os.getenv("ADMIN_PASSWORD", "").strip()
    if (
        admin_user
        and admin_pass
        and req.username.strip() == admin_user
        and req.password == admin_pass
    ):
        return {
            "user": {
                "id": 0,
                "username": admin_user,
                "role": "admin",
                "name": "Admin",
                "stream": "Faculty / Admin",
                "year": "Admin",
            }
        }
    user = login_user(req.username, req.password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid username or password.")
    return {"user": user}