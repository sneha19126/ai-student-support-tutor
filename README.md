# AI Student Support Tutor

An **AI-powered student learning and support platform** built for the **IBM SkillsBuild & NASSCOM Generative AI Internship**. Students can upload curriculum PDFs, ask doubt-clearing questions grounded in their own notes (RAG), generate practice MCQ quizzes, review topic-wise test results, and track progress over time.

- **Live Website:** https://ai-student-support-tutor-frontend.vercel.app
- **Live Backend API:** https://ai-student-support-backend.onrender.com
- **Repository:** https://github.com/sneha19126/ai-student-support-tutor

---

## Features

- **AI Tutor Chat (RAG):** Ask subject-specific questions grounded in your uploaded syllabus/notes PDFs with Markdown formatting, quick prompts, and `Source:` citations.
- **Practice Quiz Generator:** Generate 3, 5, or 8 exam-style MCQs for any topic or unit, get instant grading with explanations, and send scores directly to Result Review.
- **Result Review & Focus Areas:** Enter topic/unit scores to view color-coded progress bars (`Strong`, `Needs Practice`, `High Priority`) and personalized AI study recommendations.
- **Progress & History Dashboard:** Persistent **SQLite** storage logs quiz scores, result reviews, and recent tutor Q&As with KPI cards (`Quizzes & Reviews Logged`, `Average Score`, `Saved Tutor Q&As`).
- **Live In-App PDF Upload:** Upload text-based PDFs straight from the sidebar to save and index them immediately without restarting the server.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Next.js (App Router), TypeScript, Tailwind CSS, `react-markdown` |
| **Backend** | Python, FastAPI, Uvicorn, `python-multipart` |
| **AI & RAG** | Google Gemini (`gemini-3.5-flash-lite`), `google-genai`, `pypdf` |
| **Database** | SQLite (`sqlite3`) |
| **Deployment** | Vercel (Frontend), Render (Backend via `render.yaml`) |

---

## Project Structure

```text
ai-student-support-tutor/
├── backend/
│   ├── main.py            # FastAPI server & API routes
│   ├── rag.py             # PDF loader, chunker & keyword retriever
│   ├── db.py              # SQLite persistence (quiz & chat history)
│   └── requirements.txt   # Python dependencies
├── data/                  # Study material PDFs (syllabus & notes)
├── frontend/
│   ├── app/page.tsx       # Main UI (Chat, Quiz, Review, History)
│   └── package.json       # Node dependencies
├── render.yaml            # Render deployment blueprint
└── .gitignore
```

---

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Health check and loaded chunk count |
| `GET` | `/notes` | Lists indexed PDF files and `total_chunks` |
| `POST` | `/ask` | Answers a student question using RAG + Gemini and saves to history |
| `POST` | `/generate-quiz` | Generates MCQ quiz JSON grounded in notes |
| `POST` | `/review-result` | Calculates focus-area badges, generates AI advice, and saves scores |
| `POST` | `/upload-note` | Uploads and indexes a new text-based PDF live |
| `GET` | `/history` | Returns saved quiz scores and recent tutor Q&As |
| `POST` | `/history/quiz` | Saves a completed practice quiz score |

---

## Run Locally (Windows PowerShell)

### 1. Clone the repository
```powershell
git clone [https://github.com/sneha19126/ai-student-support-tutor.git](https://github.com/sneha19126/ai-student-support-tutor.git)
cd ai-student-support-tutor
```

### 2. Start the Backend (Terminal 1)
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```
Create a `.env` file inside `backend/` with your Gemini API key:
```text
GEMINI_API_KEY=your_gemini_api_key_here
```
Then run the server:
```powershell
uvicorn main:app --reload
```
The backend runs at `http://127.0.0.1:8000` (interactive API docs at `http://127.0.0.1:8000/docs`).

### 3. Start the Frontend (Terminal 2)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000` in your browser.

---

## Deployment Notes

- **Backend (Render):** Configured with `render.yaml` (`rootDir: backend`). Set `GEMINI_API_KEY` as an environment variable in Render. *Note: On Render's free tier, the backend sleeps after inactivity—the first request may take ~30–50 seconds to wake up.*
- **Frontend (Vercel):** Set **Root Directory** to `frontend` and add the environment variable:
  ```text
  NEXT_PUBLIC_API_URL=[https://ai-student-support-backend.onrender.com](https://ai-student-support-backend.onrender.com)
  ```
- **PDF Note:** Text-based PDFs work best with `pypdf`. Scanned/image-only PDFs contain no selectable text layer and will extract `0` chunks.

---

## Author

**Sneha Rathore**  
B.Tech CSE (3rd Year), BBDITM, Lucknow (AKTU)  
IBM SkillsBuild & NASSCOM Generative AI Internship
