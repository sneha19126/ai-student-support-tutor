"use client";

import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

const SUBJECTS = [
  "General",
  "DBMS (BCS501)",
  "Web Technology (BCS502)",
  "DAA (BCS503)",
  "OOSD with C++ (BCS054)",
  "Machine Learning (BCS055)",
  "Constitution of India (BNC501)",
];

const QUICK_PROMPTS = [
  "Summarize the units in my syllabus",
  "Explain normalization in DBMS simply",
  "Give 5 important exam questions from my notes",
  "Explain CSS Flexbox vs Grid with an example",
];

type Tab = "chat" | "quiz" | "review" | "history";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  sources?: string[];
};

type QuizQuestion = {
  question: string;
  options: string[];
  answer_index: number;
  explanation: string;
};

type ResultRow = {
  topic: string;
  score: string;
  total: string;
};

type BreakdownItem = {
  topic: string;
  score: number;
  total: number;
  percentage: number;
  status: string;
};

type SavedQuiz = {
  id: number;
  subject: string;
  topic: string;
  score: number;
  total: number;
  percentage: number;
  created_at: string;
};

type SavedChat = {
  id: number;
  subject: string;
  question: string;
  answer: string;
  sources: string[];
  created_at: string;
};

export default function Home() {
  const [legalModal, setLegalModal] = useState<"privacy" | "terms" | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("chat");
  const [subject, setSubject] = useState("General");
  const [backendOnline, setBackendOnline] = useState(false);

  // Notes state
  const [noteFiles, setNoteFiles] = useState<string[]>([]);
  const [chunkCount, setChunkCount] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState("");
  const [uploadWarning, setUploadWarning] = useState(false);

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        "Hi! I'm your **AI Study & Support Tutor**. Ask anything from your AKTU syllabus, uploaded notes, or PYQs—I'll answer step by step with source citations.",
    },
  ]);
  const [question, setQuestion] = useState("");
  const [chatLoading, setChatLoading] = useState(false);

  // Quiz state
  const [quizTopic, setQuizTopic] = useState("Unit 1");
  const [numQuestions, setNumQuestions] = useState(5);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizError, setQuizError] = useState("");

  // Result Review state
  const [rows, setRows] = useState<ResultRow[]>([
    { topic: "Unit 1", score: "8", total: "10" },
    { topic: "Unit 2", score: "5", total: "10" },
    { topic: "Unit 3", score: "3", total: "10" },
  ]);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [breakdown, setBreakdown] = useState<BreakdownItem[]>([]);
  const [advice, setAdvice] = useState("");
  const [reviewError, setReviewError] = useState("");

  // History state
  const [savedQuizzes, setSavedQuizzes] = useState<SavedQuiz[]>([]);
  const [savedChats, setSavedChats] = useState<SavedChat[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  async function fetchNotes() {
    try {
      const res = await fetch(`${API_URL}/notes`);
      if (res.ok) {
        const data = await res.json();
        setNoteFiles(data.files || []);
        setChunkCount(data.total_chunks ?? 0);
        setBackendOnline(true);
      } else {
        setBackendOnline(false);
      }
    } catch {
      setBackendOnline(false);
    }
  }

  async function fetchHistory() {
    setHistoryLoading(true);
    try {
      const res = await fetch(`${API_URL}/history`);
      if (res.ok) {
        const data = await res.json();
        setSavedQuizzes(data.quizzes || []);
        setSavedChats(data.chats || []);
      }
    } catch {
      // ignore if backend offline
    } finally {
      setHistoryLoading(false);
    }
  }

  useEffect(() => {
    fetchNotes();
    fetchHistory();
  }, []);

  async function handleUploadPdf(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setUploadWarning(false);
    setUploadMsg("Uploading and indexing...");
    const prevChunks = chunkCount;

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch(`${API_URL}/upload-note`, {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Upload failed");
      }

      const newFiles: string[] = data.files || [];
      const newCount: number = data.total_chunks ?? 0;
      setNoteFiles(newFiles);
      setChunkCount(newCount);

      if (newCount === prevChunks && !newFiles.includes(file.name)) {
        setUploadWarning(true);
        setUploadMsg(
          `Saved ${file.name}, but pypdf found 0 readable text (likely scanned/image PDF).`
        );
      } else {
        setUploadWarning(false);
        setUploadMsg(`Added ${file.name} (${newCount - prevChunks >= 0 ? `+${newCount - prevChunks}` : ""} chunks)!`);
      }
    } catch (err: unknown) {
      setUploadWarning(true);
      setUploadMsg(`Error: ${err instanceof Error ? err.message : "Upload failed"}`);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function sendMessage(text?: string) {
    const q = (text ?? question).trim();
    if (!q || chatLoading) return;

    setMessages((prev) => [...prev, { role: "user", content: q }]);
    if (!text) setQuestion("");
    setChatLoading(true);

    try {
      const res = await fetch(`${API_URL}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, subject }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Backend error");

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.answer || "No answer returned.",
          sources: data.sources || [],
        },
      ]);
      fetchHistory();
    } catch (err: unknown) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Sorry, something went wrong: ${err instanceof Error ? err.message : "Could not reach backend"}`,
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  async function generateQuiz() {
    setQuizLoading(true);
    setQuizError("");
    setQuizQuestions([]);
    setSelectedAnswers({});
    setQuizSubmitted(false);

    try {
      const res = await fetch(`${API_URL}/generate-quiz`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject,
          topic: quizTopic.trim() || "Unit 1",
          num_questions: numQuestions,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Failed to generate quiz");
      setQuizQuestions(data.questions || []);
    } catch (err: unknown) {
      setQuizError(err instanceof Error ? err.message : "Quiz generation failed");
    } finally {
      setQuizLoading(false);
    }
  }

  const quizScore = quizQuestions.reduce(
    (acc, q, i) => (selectedAnswers[i] === q.answer_index ? acc + 1 : acc),
    0
  );

  async function submitQuiz() {
    setQuizSubmitted(true);
    try {
      await fetch(`${API_URL}/history/quiz`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject,
          topic: quizTopic.trim() || "Unit 1",
          score: quizScore,
          total: quizQuestions.length,
        }),
      });
      fetchHistory();
    } catch {
      // ignore save error silently
    }
  }

  function sendQuizToReview() {
    setRows((prev) => [
      ...prev,
      {
        topic: `${subject === "General" ? "" : subject.split(" ")[0] + " - "}${quizTopic || "Quiz"}`,
        score: String(quizScore),
        total: String(quizQuestions.length),
      },
    ]);
    setActiveTab("review");
  }

  function updateRow(idx: number, field: keyof ResultRow, value: string) {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  }

  function addRow() {
    setRows((prev) => [...prev, { topic: `Unit ${prev.length + 1}`, score: "0", total: "10" }]);
  }

  function removeRow(idx: number) {
    setRows((prev) => prev.filter((_, i) => i !== idx));
  }

  async function analyzeResults() {
    setReviewLoading(true);
    setReviewError("");
    setBreakdown([]);
    setAdvice("");

    try {
      const payload = {
        subject,
        results: rows
          .filter((r) => r.topic.trim())
          .map((r) => ({
            topic: r.topic.trim(),
            score: Number(r.score) || 0,
            total: Number(r.total) || 10,
          })),
      };

      const res = await fetch(`${API_URL}/review-result`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Review failed");

      setBreakdown(data.breakdown || []);
      setAdvice(data.advice || "");
      fetchHistory();
    } catch (err: unknown) {
      setReviewError(err instanceof Error ? err.message : "Could not analyze results");
    } finally {
      setReviewLoading(false);
    }
  }

  const avgScore =
    savedQuizzes.length > 0
      ? Math.round(
          (savedQuizzes.reduce((sum, q) => sum + q.percentage, 0) / savedQuizzes.length) * 10
        ) / 10
      : 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-sm">
              AI
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                AI Student Support Tutor
              </h1>
              <p className="text-[11px] text-slate-500">
                AKTU Learning, Quiz & Support Platform
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 sm:inline-flex">
              {noteFiles.length} Notes · {chunkCount} Chunks
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                backendOnline
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-rose-50 text-rose-700"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  backendOnline ? "bg-emerald-500" : "bg-rose-500"
                }`}
              />
              {backendOnline ? "Online" : "Offline"}
            </span>
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-12 sm:px-6">
        {/* Sidebar */}
        <aside className="space-y-4 lg:col-span-3">
          {/* Subject selector */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Active Subject
            </label>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            >
              {SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Navigation */}
          <nav className="rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
            {(
              [
                { id: "chat", label: "AI Tutor Chat", icon: "💬" },
                { id: "quiz", label: "Practice Quiz", icon: "📝" },
                { id: "review", label: "Result Review", icon: "📊" },
                { id: "history", label: "Progress & History", icon: "🕒" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id === "history") fetchHistory();
                }}
                className={`mb-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition last:mb-0 ${
                  activeTab === tab.id
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            ))}
          </nav>

          {/* Loaded Notes & Upload */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-800">
                Loaded Notes ({chunkCount} chunks)
              </h2>
            </div>

            <div className="mb-3">
              <label className="flex w-full cursor-pointer items-center justify-center rounded-xl border border-dashed border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100">
                {uploading ? "Indexing PDF..." : "+ Upload PDF Note"}
                <input
                  type="file"
                  accept=".pdf"
                  onChange={handleUploadPdf}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
              {uploadMsg && (
                <p
                  className={`mt-1.5 text-[11px] leading-snug ${
                    uploadWarning ? "text-amber-700" : "text-emerald-700"
                  }`}
                >
                  {uploadMsg}
                </p>
              )}
            </div>

            {noteFiles.length === 0 ? (
              <p className="text-xs text-slate-400">
                No files loaded yet. Upload a text-based PDF above.
              </p>
            ) : (
              <ul className="max-h-44 space-y-1.5 overflow-y-auto pr-1 text-[11px] text-slate-600">
                {noteFiles.map((f) => (
                  <li
                    key={f}
                    className="truncate rounded-lg bg-slate-50 px-2.5 py-1.5 font-medium"
                    title={f}
                  >
                    📄 {f}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Quick prompts (only on chat tab) */}
          {activeTab === "chat" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Quick Prompts
              </p>
              <div className="space-y-1.5">
                {QUICK_PROMPTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => sendMessage(p)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-left text-[11px] text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Main Content Area */}
        <main className="lg:col-span-9">
          {/* CHAT TAB */}
          {activeTab === "chat" && (
            <div className="flex h-[78vh] flex-col rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">AI Tutor Chat</h2>
                  <p className="text-[11px] text-slate-500">
                    Subject: <span className="font-semibold text-indigo-600">{subject}</span>
                  </p>
                </div>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-5">
                {messages.map((m, i) => (
                  <div
                    key={i}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-2xl rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                        m.role === "user"
                          ? "bg-indigo-600 text-white"
                          : "border border-slate-200 bg-slate-50 text-slate-800"
                      }`}
                    >
                      <div className="prose prose-sm max-w-none break-words">
                        <ReactMarkdown>{m.content}</ReactMarkdown>
                      </div>
                      {m.sources && m.sources.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-slate-200 pt-2">
                          {m.sources.map((src) => (
                            <span
                              key={src}
                              className="rounded-md bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-slate-200"
                            >
                              Source: {src}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {chatLoading && (
                  <div className="flex justify-start">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                      Thinking from your notes...
                    </div>
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage();
                }}
                className="flex gap-2 border-t border-slate-100 p-3.5"
              >
                <input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask anything from your syllabus, notes, or PYQs..."
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
                <button
                  type="submit"
                  disabled={chatLoading || !question.trim()}
                  className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
                >
                  Send
                </button>
              </form>
            </div>
          )}

          {/* QUIZ TAB */}
          {activeTab === "quiz" && (
            <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div>
                <h2 className="text-base font-bold text-slate-900">AI Practice Quiz</h2>
                <p className="text-xs text-slate-500">
                  Generate exam-style MCQs grounded in your loaded notes. Completed quizzes auto-save to Progress & History.
                </p>
              </div>

              <div className="flex flex-wrap items-end gap-3 rounded-xl bg-slate-50 p-4">
                <div className="min-w-[200px] flex-1">
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Topic / Unit
                  </label>
                  <input
                    value={quizTopic}
                    onChange={(e) => setQuizTopic(e.target.value)}
                    placeholder="e.g. Unit 3 CSS, Normalization"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Questions
                  </label>
                  <select
                    value={numQuestions}
                    onChange={(e) => setNumQuestions(Number(e.target.value))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value={3}>3 MCQs</option>
                    <option value={5}>5 MCQs</option>
                    <option value={8}>8 MCQs</option>
                  </select>
                </div>
                <button
                  onClick={generateQuiz}
                  disabled={quizLoading}
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
                >
                  {quizLoading ? "Generating..." : "Generate Quiz"}
                </button>
              </div>

              {quizError && (
                <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{quizError}</div>
              )}

              {quizQuestions.length > 0 && (
                <div className="space-y-4">
                  {quizQuestions.map((q, qi) => (
                    <div
                      key={qi}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                    >
                      <p className="mb-3 text-sm font-semibold text-slate-800">
                        {qi + 1}. {q.question}
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {q.options.map((opt, oi) => {
                          const picked = selectedAnswers[qi] === oi;
                          const isCorrect = q.answer_index === oi;
                          let style = "border-slate-200 bg-white hover:bg-indigo-50";
                          if (quizSubmitted) {
                            if (isCorrect) style = "border-emerald-400 bg-emerald-50 text-emerald-900";
                            else if (picked) style = "border-rose-400 bg-rose-50 text-rose-900";
                          } else if (picked) {
                            style = "border-indigo-500 bg-indigo-50 text-indigo-900";
                          }

                          return (
                            <button
                              key={oi}
                              disabled={quizSubmitted}
                              onClick={() =>
                                setSelectedAnswers((prev) => ({ ...prev, [qi]: oi }))
                              }
                              className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${style}`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {quizSubmitted && (
                        <p className="mt-2.5 text-xs text-slate-600">
                          <span className="font-semibold">Explanation:</span> {q.explanation}
                        </p>
                      )}
                    </div>
                  ))}

                  {!quizSubmitted ? (
                    <button
                      onClick={submitQuiz}
                      className="rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
                    >
                      Submit & Save Score
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4">
                      <div>
                        <p className="text-sm font-bold text-indigo-900">
                          You scored {quizScore} / {quizQuestions.length} (
                          {Math.round((quizScore / quizQuestions.length) * 100)}%)
                        </p>
                        <p className="text-xs text-indigo-700">
                          Saved automatically to your Progress & History!
                        </p>
                      </div>
                      <button
                        onClick={sendQuizToReview}
                        className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        Send Score to Result Review →
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* RESULT REVIEW TAB */}
          {activeTab === "review" && (
            <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Result Review & Focus Areas
                </h2>
                <p className="text-xs text-slate-500">
                  Enter your topic/unit scores to get color-coded focus areas and personalized AI study advice.
                </p>
              </div>

              <div className="space-y-2.5">
                {rows.map((r, idx) => (
                  <div key={idx} className="flex flex-wrap items-center gap-2">
                    <input
                      value={r.topic}
                      onChange={(e) => updateRow(idx, "topic", e.target.value)}
                      placeholder="Topic / Unit"
                      className="min-w-[180px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                    <input
                      type="number"
                      value={r.score}
                      onChange={(e) => updateRow(idx, "score", e.target.value)}
                      placeholder="Score"
                      className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                    <span className="text-xs text-slate-400">/</span>
                    <input
                      type="number"
                      value={r.total}
                      onChange={(e) => updateRow(idx, "total", e.target.value)}
                      placeholder="Total"
                      className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                    {rows.length > 1 && (
                      <button
                        onClick={() => removeRow(idx)}
                        className="rounded-lg px-2.5 py-2 text-xs text-rose-500 hover:bg-rose-50"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={addRow}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  + Add Topic
                </button>
                <button
                  onClick={analyzeResults}
                  disabled={reviewLoading}
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {reviewLoading ? "Analyzing..." : "Analyze My Results"}
                </button>
              </div>

              {reviewError && (
                <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{reviewError}</div>
              )}

              {breakdown.length > 0 && (
                <div className="space-y-4 border-t border-slate-100 pt-5">
                  <div className="space-y-3">
                    {breakdown.map((item, idx) => {
                      const barColor =
                        item.status === "Strong"
                          ? "bg-emerald-500"
                          : item.status === "Needs Practice"
                          ? "bg-amber-500"
                          : "bg-rose-500";
                      const badgeColor =
                        item.status === "Strong"
                          ? "bg-emerald-50 text-emerald-700"
                          : item.status === "Needs Practice"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-rose-50 text-rose-700";

                      return (
                        <div key={`${item.topic}-${idx}`}>
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-800">
                              {item.topic} — {item.score}/{item.total} ({item.percentage}%)
                            </span>
                            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${badgeColor}`}>
                              {item.status}
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full transition-all ${barColor}`}
                              style={{ width: `${Math.min(100, Math.max(0, item.percentage))}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {advice && (
                    <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-4 text-sm text-slate-800">
                      <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-indigo-700">
                        AI Mentor Recommendations
                      </h3>
                      <div className="prose prose-sm max-w-none">
                        <ReactMarkdown>{advice}</ReactMarkdown>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* HISTORY TAB */}
          {activeTab === "history" && (
            <div className="space-y-5">
              {/* KPI Stat Cards */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Quizzes & Reviews Logged
                  </p>
                  <p className="mt-1 text-3xl font-bold text-slate-900">{savedQuizzes.length}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Average Score
                  </p>
                  <p className="mt-1 text-3xl font-bold text-indigo-600">{avgScore}%</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Saved Tutor Q&As
                  </p>
                  <p className="mt-1 text-3xl font-bold text-emerald-600">{savedChats.length}</p>
                </div>
              </div>

              {/* Saved Quiz Scores */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">Recent Quiz & Test History</h2>
                  <button
                    onClick={fetchHistory}
                    className="rounded-lg bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    {historyLoading ? "Refreshing..." : "Refresh"}
                  </button>
                </div>
                {savedQuizzes.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No saved scores yet. Complete a Practice Quiz or click &ldquo;Analyze My Results&rdquo; to see your history here!
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 text-[11px] text-slate-500">
                          <th className="pb-2 font-semibold">Subject</th>
                          <th className="pb-2 font-semibold">Topic</th>
                          <th className="pb-2 font-semibold">Score</th>
                          <th className="pb-2 font-semibold">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {savedQuizzes.map((q) => (
                          <tr key={q.id}>
                            <td className="py-2.5 font-medium text-slate-700">{q.subject}</td>
                            <td className="py-2.5 text-slate-800">{q.topic}</td>
                            <td className="py-2.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  q.percentage >= 75
                                    ? "bg-emerald-50 text-emerald-700"
                                    : q.percentage >= 50
                                    ? "bg-amber-50 text-amber-700"
                                    : "bg-rose-50 text-rose-700"
                                }`}
                              >
                                {q.score}/{q.total} ({q.percentage}%)
                              </span>
                            </td>
                            <td className="py-2.5 text-slate-400">{q.created_at}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Saved AI Tutor Chats */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="mb-3 text-sm font-bold text-slate-900">Recent AI Tutor Questions</h2>
                {savedChats.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No saved questions yet. Ask something in AI Tutor Chat to start building your study log!
                  </p>
                ) : (
                  <div className="space-y-3">
                    {savedChats.map((c) => (
                      <div key={c.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-800">{c.question}</span>
                          <span className="shrink-0 text-[10px] text-slate-400">{c.created_at}</span>
                        </div>
                        <p className="line-clamp-3 text-xs text-slate-600">{c.answer}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
      <footer className="mt-8 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button
              onClick={() => setLegalModal("privacy")}
              className="underline-offset-2 transition hover:text-indigo-600 hover:underline"
            >
              Privacy Statement
            </button>
            <span>•</span>
            <button
              onClick={() => setLegalModal("terms")}
              className="underline-offset-2 transition hover:text-indigo-600 hover:underline"
            >
              Terms of Use
            </button>
            <span>•</span>
            <span>Version 1.0</span>
          </div>
          <p className="text-center sm:text-right">
            Copyright © 2026 All rights reserved by{" "}
            <span className="font-semibold text-slate-700">Sneha Rathore</span>
          </p>
        </div>
      </footer>

      {legalModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => setLegalModal(null)}
        >
          <div
            className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {legalModal === "privacy" ? "Privacy Statement" : "Terms of Use"}
              </h3>
              <button
                onClick={() => setLegalModal(null)}
                className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                ✕
              </button>
            </div>

            {legalModal === "privacy" ? (
              <div className="space-y-3 text-xs leading-relaxed text-slate-600">
                <p>
                  <strong>AI Student Support Tutor</strong> respects your privacy.
                  This educational web application does not require account
                  registration and does not sell or share personal information with
                  third parties.
                </p>
                <p>
                  <strong>Data Processed:</strong> Questions you ask, quiz scores,
                  and study PDFs you upload are used solely to generate AI-assisted
                  answers, practice quizzes, and performance feedback.
                </p>
                <p>
                  <strong>AI Processing:</strong> Prompts and relevant excerpts from
                  uploaded notes are processed by the Google Gemini API to generate
                  responses. Please avoid uploading sensitive or confidential
                  personal documents (such as ID proofs, passwords, or financial
                  records).
                </p>
                <p>
                  <strong>Storage:</strong> Quiz history and recent Q&As are stored
                  in the app&apos;s SQLite database solely for displaying your
                  Progress &amp; History dashboard. On free-tier cloud hosting,
                  temporary uploaded files or logs may reset when the server
                  restarts.
                </p>
                <p className="text-[11px] text-slate-400">
                  Last updated: December 2026 • Version 1.0
                </p>
              </div>
            ) : (
              <div className="space-y-3 text-xs leading-relaxed text-slate-600">
                <p>
                  By using <strong>AI Student Support Tutor</strong>, you agree to
                  use this platform strictly for educational and personal learning
                  purposes.
                </p>
                <p>
                  <strong>AI Accuracy Notice:</strong> Responses, quizzes, and study
                  recommendations are generated by artificial intelligence and may
                  occasionally contain inaccuracies. Always verify important topics,
                  formulas, and exam details against official AKTU syllabus
                  documents and standard textbooks.
                </p>
                <p>
                  <strong>User Content:</strong> You are responsible for any PDFs or
                  study notes you upload. Do not upload copyrighted material without
                  permission or harmful, illegal, or abusive content.
                </p>
                <p>
                  <strong>Availability:</strong> This project is provided &ldquo;as
                  is&rdquo; as part of an IBM SkillsBuild &amp; NASSCOM Generative
                  AI Internship project without warranty of uninterrupted uptime.
                </p>
                <p className="text-[11px] text-slate-400">
                  Copyright © 2026 Sneha Rathore • Version 1.0
                </p>
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setLegalModal(null)}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}