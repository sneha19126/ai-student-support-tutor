"use client";

import { useEffect, useRef, useState } from "react";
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

const UNITS = ["Unit 1", "Unit 2", "Unit 3", "Unit 4", "Unit 5"];

const QUICK_PROMPTS = [
  "Summarize the units in my syllabus",
  "Explain normalization in DBMS simply",
  "Give 5 important exam questions from my notes",
  "Explain CSS Flexbox vs Grid with an example",
];

type Tab = "chat" | "quiz" | "review" | "history" | "admin";
type UserState = {
  id: number | string;
  username: string;
  role: "student" | "admin";
  name: string;
  stream: string;
  year: string;
};
type ChatMessage = { role: "user" | "assistant"; content: string; sources?: string[] };
type QuizQuestion = { question: string; options: string[]; answer_index: number; explanation: string };
type ResultRow = { topic: string; score: string; total: string };
type BreakdownItem = { topic: string; score: number; total: number; percentage: number; status: string };
type SavedQuiz = { id: number; subject: string; topic: string; score: number; total: number; percentage: number; created_at: string };
type SavedChat = { id: number; subject: string; question: string; answer: string; sources: string[]; created_at: string };

export default function Home() {
  // Auth state
  const [user, setUser] = useState<UserState | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loginMode, setLoginMode] = useState<"login" | "signup">("login");
  const [loginRole, setLoginRole] = useState<"student" | "admin">("student");
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [usernameSuggestions, setUsernameSuggestions] = useState<string[]>([]);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileStream, setProfileStream] = useState("");
  const [profileYear, setProfileYear] = useState("3rd Year");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState("");

  // App UI state
  const [activeTab, setActiveTab] = useState<Tab>("chat");
  const [subject, setSubject] = useState("General");
  const [backendOnline, setBackendOnline] = useState(false);
  const [legalModal, setLegalModal] = useState<"privacy" | "terms" | null>(null);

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
        "Hi! I'm your **AI Student Support Tutor**. Ask anything from your AKTU syllabus, uploaded notes, or PYQs—I'll answer step by step with source citations.",
    },
  ]);
  const [question, setQuestion] = useState("");
  const [chatLoading, setChatLoading] = useState(false);

  // Timed Multi-Unit Quiz state
  const [quizSubject, setQuizSubject] = useState("Web Technology (BCS502)");
  const [selectedUnits, setSelectedUnits] = useState<string[]>(["Unit 1"]);
  const [numQuestions, setNumQuestions] = useState(5);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizError, setQuizError] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);

  // Result Review state
  const [rows, setRows] = useState<ResultRow[]>([
    { topic: "Unit 1", score: "8", total: "10" },
    { topic: "Unit 2", score: "5", total: "10" },
  ]);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [breakdown, setBreakdown] = useState<BreakdownItem[]>([]);
  const [advice, setAdvice] = useState("");
  const [reviewError, setReviewError] = useState("");

  // History & Admin state
  const [savedQuizzes, setSavedQuizzes] = useState<SavedQuiz[]>([]);
  const [savedChats, setSavedChats] = useState<SavedChat[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [adminOverview, setAdminOverview] = useState<{
    total_students: number;
    students: {
      username: string;
      name: string;
      stream: string;
      year: string;
      quizzes_taken: number;
      avg_score: number;
    }[];
  } | null>(null);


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
      const query =
        user && user.role !== "admin"
          ? `?username=${encodeURIComponent(user.username)}`
          : "";
      const res = await fetch(`${API_URL}/history${query}`);
      if (res.ok) {
        const data = await res.json();
        setSavedQuizzes(data.quizzes || []);
        setSavedChats(data.chats || []);
        if (user?.role === "admin") {
          const adminRes = await fetch(`${API_URL}/admin/overview`);
          if (adminRes.ok) {
            setAdminOverview(await adminRes.json());
          }
        }
      }
    } catch {
      // ignore offline
    } finally {
      setHistoryLoading(false);
    }
  }

  useEffect(() => {
    const saved = localStorage.getItem("ai_tutor_user");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setUser(parsed);
        if (parsed.role === "admin") setActiveTab("admin");
      } catch {
        localStorage.removeItem("ai_tutor_user");
      }
    }
    setAuthChecked(true);
    fetchNotes();
    fetchHistory();
  }, []);
  useEffect(() => {
    if (user?.role === "admin" && activeTab === "admin") {
      fetch(`${API_URL}/admin/overview`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data) setAdminOverview(data);
        })
        .catch(() => {});
    }
  }, [user, activeTab]);
  const chatContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeTab === "chat" && chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages, chatLoading, activeTab]);

  const quizScore = quizQuestions.reduce(
    (acc, q, i) => (selectedAnswers[i] === q.answer_index ? acc + 1 : acc),
    0
  );

  async function submitQuiz() {
    if (quizSubmitted || quizQuestions.length === 0) return;
    setQuizSubmitted(true);
    setTimerRunning(false);
    try {
      const label = `${selectedUnits.join(", ")}`;
      await fetch(`${API_URL}/history/quiz`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: user?.username || "",
          subject: quizSubject,
          topic: `${label}${user ? ` (${user.name || user.username})` : ""}`,
          score: quizScore,
          total: quizQuestions.length,
        }),
      });
      fetchHistory();
    } catch {
      // ignore save error
    }
  }

  // Countdown timer with auto-submit
  useEffect(() => {
    if (!timerRunning || quizSubmitted) return;
    if (timeLeft <= 0) {
      submitQuiz();
      return;
    }
    const t = setTimeout(() => setTimeLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerRunning, timeLeft, quizSubmitted]);

  function formatTime(sec: number) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!loginUsername.trim() || !loginPassword) return;
    setAuthLoading(true);
    setAuthError("");
    setUsernameSuggestions([]);
    try {
      const endpoint = loginMode === "signup" ? "/auth/signup" : "/auth/login";
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: loginUsername.trim(),
          password: loginPassword,
          role: loginRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 && data.detail?.suggestions) {
          setAuthError(data.detail.message || "Username already taken.");
          setUsernameSuggestions(data.detail.suggestions);
        } else {
          setAuthError(typeof data.detail === "string" ? data.detail : "Authentication failed.");
        }
        return;
      }
      const loggedUser: UserState = data.user;
      setUser(loggedUser);
      setProfileName(loggedUser.name || "");
      setProfileStream(loggedUser.stream || "B.Tech CSE");
      setProfileYear(loggedUser.year || "3rd Year");
      localStorage.setItem("ai_tutor_user", JSON.stringify(loggedUser));
      setActiveTab(loggedUser.role === "admin" ? "admin" : "chat");
      setShowProfileMenu(false);
      setLoginPassword("");
    } catch {
      setAuthError("Could not reach backend. Please wait a moment and try again.");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setProfileSaving(true);
    setProfileMsg("");
    try {
      const res = await fetch(`${API_URL}/auth/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: user.username,
          name: profileName.trim(),
          stream: profileStream.trim(),
          year: profileYear,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not save profile");
      const updated: UserState = data.user;
      setUser(updated);
      localStorage.setItem("ai_tutor_user", JSON.stringify(updated));
      setProfileMsg("Saved!");
    } catch (err: unknown) {
      setProfileMsg(err instanceof Error ? err.message : "Save failed");
    } finally {
      setProfileSaving(false);
    }
  }

  function handleLogout() {
    setUser(null);
    localStorage.removeItem("ai_tutor_user");
    setShowProfileMenu(false);
    setTimerRunning(false);
    setLoginUsername("");
    setLoginPassword("");
    setAuthError("");
    setUsernameSuggestions([]);
  }

  function toggleUnit(unit: string) {
    setSelectedUnits((prev) =>
      prev.includes(unit)
        ? prev.length > 1
          ? prev.filter((u) => u !== unit)
          : prev
        : [...prev, unit]
    );
  }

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
      const res = await fetch(`${API_URL}/upload-note`, { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Upload failed");
      const newFiles: string[] = data.files || [];
      const newCount: number = data.total_chunks ?? 0;
      setNoteFiles(newFiles);
      setChunkCount(newCount);
      if (newCount === prevChunks && !newFiles.includes(file.name)) {
        setUploadWarning(true);
        setUploadMsg(`Saved ${file.name}, but pypdf found 0 readable text.`);
      } else {
        setUploadMsg(`Added ${file.name}!`);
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
        { role: "assistant", content: data.answer || "No answer.", sources: data.sources || [] },
      ]);
      fetchHistory();
    } catch (err: unknown) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `Error: ${err instanceof Error ? err.message : "Backend offline"}` },
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  async function generateQuiz() {
    const count = Math.min(50, Math.max(1, Number(numQuestions) || 5));
    setNumQuestions(count);
    setQuizLoading(true);
    setQuizError("");
    setQuizQuestions([]);
    setSelectedAnswers({});
    setQuizSubmitted(false);
    setTimerRunning(false);
    try {
      const res = await fetch(`${API_URL}/generate-quiz`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: quizSubject,
          topic: selectedUnits.join(", "),
          num_questions: count,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Failed to generate test");
      const qs: QuizQuestion[] = data.questions || [];
      setQuizQuestions(qs);
      // 2 minutes per question (5 questions = 10 min)
      setTimeLeft(qs.length * 120);
      setTimerRunning(qs.length > 0);
    } catch (err: unknown) {
      setQuizError(err instanceof Error ? err.message : "Test generation failed");
    } finally {
      setQuizLoading(false);
    }
  }

  function sendQuizToReview() {
    setRows((prev) => [
      ...prev,
      { topic: `${quizSubject.split(" ")[0]} - ${selectedUnits.join(", ")}`, score: String(quizScore), total: String(quizQuestions.length) },
    ]);
    setActiveTab("review");
  }

  async function analyzeResults() {
    setReviewLoading(true);
    setReviewError("");
    setBreakdown([]);
    setAdvice("");
    try {
      const res = await fetch(`${API_URL}/review-result`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject,
          results: rows.filter((r) => r.topic.trim()).map((r) => ({ topic: r.topic.trim(), score: Number(r.score) || 0, total: Number(r.total) || 10 })),
        }),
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
      ? Math.round((savedQuizzes.reduce((s, q) => s + q.percentage, 0) / savedQuizzes.length) * 10) / 10
      : 0;

  // LOGIN SCREEN
  if (!authChecked){
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading...
      </div>
      );
  }
  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-base font-bold text-white">
            AI
          </div>
          <h1 className="text-center text-xl font-bold text-slate-900">
            AI Student Support Tutor
          </h1>
          <p className="mt-1 text-center text-xs text-slate-500">
            {loginMode === "login"
              ? "Sign in with your account"
              : "Create a new student account"}
          </p>

          <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setLoginMode("login");
                setAuthError("");
                setUsernameSuggestions([]);
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                loginMode === "login"
                  ? "bg-white text-indigo-600 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginMode("signup");
                setLoginRole("student");
                setAuthError("");
                setUsernameSuggestions([]);
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                loginMode === "signup"
                  ? "bg-white text-indigo-600 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              Sign Up
            </button>
          </div>

          <form onSubmit={handleLogin} className="mt-4 space-y-3 text-slate-900">
            <div>
              <label className="text-xs font-medium text-slate-700">
                Username
              </label>
              <input
                type="text"
                required
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                placeholder="Enter username"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700">
                Password
              </label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter password"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
              />
            </div>

            {authError && (
              <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">
                <p className="font-medium">{authError}</p>
                {usernameSuggestions.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {usernameSuggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          setLoginUsername(s);
                          setAuthError("");
                          setUsernameSuggestions([]);
                        }}
                        className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="mt-2 w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {authLoading
                ? "Please wait..."
                : loginMode === "signup"
                ? "Create Student Account"
                : "Login"}
            </button>
          </form>
        </div>
      </div>
    );
  }
  const navItems: { id: Tab; label: string; icon: string }[] = [
    { id: "chat", label: "AI Tutor Chat", icon: "💬" },
    { id: "quiz", label: "Timed Practice Test", icon: "📝" },
    { id: "review", label: "Result Review", icon: "📊" },
    { id: "history", label: "Progress & History", icon: "🕒" },
    ...(user?.role === "admin" ? [{ id: "admin" as Tab, label: "Admin Portal", icon: "🛡️" }] : []),
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white">AI</div>
            <div>
              <h1 className="max-w-[160px] truncate text-sm font-bold sm:max-w-none sm:text-base">AI Student Support Tutor</h1>
              <p className="text-[11px] text-slate-500">AKTU Learning, Quiz &amp; Support Platform</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 sm:inline-flex">
              {noteFiles.length} Notes Loaded
            </span>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${backendOnline ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
              <span className={`h-2 w-2 rounded-full ${backendOnline ? "bg-emerald-500" : "bg-rose-500"}`} />
              {backendOnline ? "Online" : "Offline"}
            </span>

            {/* Profile Icon Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileName(user?.name || "");
                  setProfileStream(user?.stream || "");
                  setProfileYear(user?.year || "3rd Year");
                  setProfileMsg("");
                  setShowProfileMenu((p) => !p);
                }}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white hover:bg-indigo-700"
                title={user?.name || user?.username}
              >
                {(user?.name || user?.username || "U").charAt(0).toUpperCase()}
              </button>

              {showProfileMenu && (
                <div className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
                  <div className="border-b border-slate-100 pb-2.5">
                    <p className="text-sm font-bold text-slate-900">
                      {user?.name || "Add your name below"}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {user?.role === "admin" ? "Admin Portal" : "Student Account"}
                    </p>
                  </div>

                  <form onSubmit={handleSaveProfile} className="mt-3 space-y-2 text-xs text-slate-900">
                    <div>
                      <label className="font-semibold text-slate-600">Full Name</label>
                      <input
                        type="text"
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        placeholder="Enter your full name"
                        className="mt-0.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-600">Stream</label>
                      <input
                        type="text"
                        value={profileStream}
                        onChange={(e) => setProfileStream(e.target.value)}
                        placeholder="e.g., B.Tech CSE"
                        className="mt-0.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-600">Year</label>
                      <select
                        value={profileYear}
                        onChange={(e) => setProfileYear(e.target.value)}
                        className="mt-0.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500"
                      >
                        <option>1st Year</option>
                        <option>2nd Year</option>
                        <option>3rd Year</option>
                        <option>4th Year</option>
                      </select>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="submit"
                        disabled={profileSaving}
                        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        {profileSaving ? "Saving..." : "Save Profile"}
                      </button>
                      {profileMsg && (
                        <span className="text-[11px] font-medium text-emerald-600">{profileMsg}</span>
                      )}
                    </div>
                  </form>

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-3 w-full rounded-lg bg-rose-50 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                  >
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-12 sm:px-6">
        <aside className="order-2 space-y-4 lg:order-1 lg:col-span-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">Active Subject</label>
            <select value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium outline-none focus:border-indigo-500">
              {SUBJECTS.map((s) => (<option key={s} value={s}>{s}</option>))}
            </select>
          </div>

          <nav className="flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-sm lg:block">
            {navItems.map((tab) => (
              <button
                key={tab.id}
                onClick={() => { setActiveTab(tab.id); if (tab.id === "history" || tab.id === "admin") fetchHistory(); }}
                className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-left text-xs font-semibold transition lg:mb-1 lg:w-full lg:rounded-xl lg:last:mb-0 ${
                      activeTab === tab.id? "bg-slate-200 text-slate-900":"text-slate-600 hover:bg-slate-100"
                  }`}
              >
                <span>{tab.icon}</span><span>{tab.label}</span>
              </button>
            ))}
          </nav>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-2 text-xs font-bold text-slate-800">Loaded Notes ({noteFiles.length})</h2>
            <label className="mb-2 flex w-full cursor-pointer items-center justify-center rounded-xl border border-dashed border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100">
              {uploading ? "Indexing PDF..." : "+ Upload PDF Note"}
              <input type="file" accept=".pdf" onChange={handleUploadPdf} disabled={uploading} className="hidden" />
            </label>
            {uploadMsg && <p className={`mb-2 text-[11px] ${uploadWarning ? "text-amber-700" : "text-emerald-700"}`}>{uploadMsg}</p>}
            {noteFiles.length === 0 ? (
              <p className="text-xs text-slate-400">No files loaded yet.</p>
            ) : (
              <ul className="max-h-40 space-y-1 overflow-y-auto text-[11px] text-slate-600">
                {noteFiles.map((f) => (<li key={f} className="truncate rounded-lg bg-slate-50 px-2 py-1" title={f}>📄 {f}</li>))}
              </ul>
            )}
          </div>

          {activeTab === "chat" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Quick Prompts</p>
              <div className="space-y-1.5">
                {QUICK_PROMPTS.map((p) => (
                  <button key={p} onClick={() => sendMessage(p)} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-left text-[11px] hover:bg-indigo-50">{p}</button>
                ))}
              </div>
            </div>
          )}
        </aside>

        <main className="order-1 lg:order-2 lg:col-span-9">
          {/* CHAT */}
          {activeTab === "chat" && (
            <div className="flex h-[calc(100vh-150px)] overflow-hidden flex-col rounded-2xl lg:h-[75vh] border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-5 py-3">
                <h2 className="text-sm font-bold">AI Tutor Chat</h2>
                <p className="text-[11px] text-slate-500">Subject: <span className="font-semibold text-indigo-600">{subject}</span></p>
              </div>
              <div ref={chatContainerRef} className="flex-1 space-y-4 overflow-y-auto p-5">
                {messages.map((m, i) => (
                  <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-2xl rounded-2xl px-4 py-3 text-sm ${m.role === "user" ? "bg-indigo-600 text-white" : "border border-slate-200 bg-slate-50 text-slate-800"}`}>
                      <div className="prose prose-sm max-w-none break-words"><ReactMarkdown>{m.content}</ReactMarkdown></div>
                      {m.sources && m.sources.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1 border-t border-slate-200 pt-2">
                          {m.sources.map((src) => (<span key={src} className="rounded bg-white px-2 py-0.5 text-[10px] text-slate-600 ring-1 ring-slate-200">Source: {src}</span>))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {chatLoading && <div className="text-xs text-slate-500">Thinking...</div>}
              </div>
              <form onSubmit={(e) => { e.preventDefault(); sendMessage(); }} 
              className="flex gap-2 border-t border-slate-100 p-2.5 sm:p-3">
                <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask anything from your syllabus, notes, or PYQs..." className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm outline-none focus:border-indigo-500" />
                <button type="submit" disabled={chatLoading || !question.trim()} className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">Send</button>
              </form>
            </div>
          )}

          {/* TIMED MULTI-UNIT TEST */}
          {activeTab === "quiz" && (
            <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold">Timed Practice Test (AI Invigilator)</h2>
                  <p className="text-xs text-slate-500">Select a subject, one or more units (up to all 5), and 1–50 questions. Time limit: 2 min per question with auto-submit.</p>
                </div>
                {timerRunning && !quizSubmitted && (
                  <div className={`rounded-xl px-4 py-2 text-sm font-bold ${timeLeft <= 60 ? "bg-rose-100 text-rose-700" : "bg-indigo-50 text-indigo-700"}`}>
                    ⏱ {formatTime(timeLeft)}
                  </div>
                )}
              </div>

              <div className="space-y-4 rounded-xl bg-slate-50 p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">Subject</label>
                    <select value={quizSubject} onChange={(e) => setQuizSubject(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none">
                      {SUBJECTS.map((s) => (<option key={s} value={s}>{s}</option>))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">Number of Questions (1–50)</label>
                    <input type="number" min={1} max={50} value={numQuestions} onChange={(e) => setNumQuestions(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none" />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-[11px] font-semibold text-slate-600">Select Units (multi-select)</label>
                    <button type="button" onClick={() => setSelectedUnits(selectedUnits.length === 5 ? ["Unit 1"] : [...UNITS])} className="text-[11px] font-semibold text-indigo-600 hover:underline">
                      {selectedUnits.length === 5 ? "Reset to Unit 1" : "Select All 5 Units"}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {UNITS.map((u) => {
                      const active = selectedUnits.includes(u);
                      return (
                        <button key={u} type="button" onClick={() => toggleUnit(u)} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${active ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-indigo-50"}`}>
                          {active ? "✓ " : ""}{u}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button onClick={generateQuiz} disabled={quizLoading} className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
                  {quizLoading ? "AI Invigilator Preparing Test..." : "Start Timed Test"}
                </button>
              </div>

              {quizError && <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{quizError}</div>}

              {quizQuestions.length > 0 && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
                    🛡️ AI Invigilator active • Test auto-submits when the timer reaches 00:00.
                  </div>
                  {quizQuestions.map((q, qi) => (
                    <div key={qi} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                      <p className="mb-3 text-sm font-semibold">{qi + 1}. {q.question}</p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {q.options.map((opt, oi) => {
                          const picked = selectedAnswers[qi] === oi;
                          const correct = q.answer_index === oi;
                          let cls = "border-slate-200 bg-white hover:bg-indigo-50";
                          if (quizSubmitted) cls = correct ? "border-emerald-400 bg-emerald-50 text-emerald-900" : picked ? "border-rose-400 bg-rose-50 text-rose-900" : "border-slate-200 bg-white";
                          else if (picked) cls = "border-indigo-500 bg-indigo-50 text-indigo-900";
                          return (
                            <button key={oi} disabled={quizSubmitted} onClick={() => setSelectedAnswers((p) => ({ ...p, [qi]: oi }))} className={`rounded-lg border px-3 py-2 text-left text-xs font-medium ${cls}`}>
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {quizSubmitted && <p className="mt-2 text-xs text-slate-600"><span className="font-semibold">Explanation:</span> {q.explanation}</p>}
                    </div>
                  ))}
                  {!quizSubmitted ? (
                    <button onClick={submitQuiz} className="rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">Submit Test</button>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4">
                      <div>
                        <p className="text-sm font-bold text-indigo-900">Result: {quizScore} / {quizQuestions.length} ({Math.round((quizScore / quizQuestions.length) * 100)}%)</p>
                        <p className="text-xs text-indigo-700">Saved to Progress &amp; History (read-only for students).</p>
                      </div>
                      <button onClick={sendQuizToReview} className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">Send to Result Review →</button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* RESULT REVIEW */}
          {activeTab === "review" && (
            <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold">Result Review &amp; Focus Areas</h2>
              <div className="space-y-2">
                {rows.map((r, idx) => (
                  <div key={idx} className="flex flex-wrap items-center gap-2">
                    <input value={r.topic} onChange={(e) => setRows((p) => p.map((row, i) => (i === idx ? { ...row, topic: e.target.value } : row)))} className="min-w-[180px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm" />
                    <input type="number" value={r.score} onChange={(e) => setRows((p) => p.map((row, i) => (i === idx ? { ...row, score: e.target.value } : row)))} className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm" />
                    <span className="text-xs text-slate-400">/</span>
                    <input type="number" value={r.total} onChange={(e) => setRows((p) => p.map((row, i) => (i === idx ? { ...row, total: e.target.value } : row)))} className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm" />
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <button onClick={() => setRows((p) => [...p, { topic: `Unit ${p.length + 1}`, score: "0", total: "10" }])} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold">+ Add Topic</button>
                <button onClick={analyzeResults} disabled={reviewLoading} className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white">{reviewLoading ? "Analyzing..." : "Analyze My Results"}</button>
              </div>
              {reviewError && <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{reviewError}</div>}
              {breakdown.length > 0 && (
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  {breakdown.map((item, idx) => (
                    <div key={`${item.topic}-${idx}`}>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="font-semibold">{item.topic} — {item.score}/{item.total} ({item.percentage}%)</span>
                        <span className="font-bold">{item.status}</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className={`h-full ${item.status === "Strong" ? "bg-emerald-500" : item.status === "Needs Practice" ? "bg-amber-500" : "bg-rose-500"}`} style={{ width: `${Math.min(100, item.percentage)}%` }} />
                      </div>
                    </div>
                  ))}
                  {advice && <div className="rounded-xl bg-indigo-50 p-4 text-sm"><ReactMarkdown>{advice}</ReactMarkdown></div>}
                </div>
              )}
            </div>
          )}

          {/* HISTORY & ADMIN PORTAL */}
          {(activeTab === "history" || activeTab === "admin") && (
            <div className="space-y-5">
              {activeTab === "admin" && (
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-xs text-indigo-900">
                  <strong>Admin Portal Access:</strong> Logged in as <strong>{user?.name}</strong> ({user?.username}). Viewing all student attempts, marks, and AI Tutor logs (read-only view for students).
                </div>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-[11px] font-semibold uppercase text-slate-500">Tests Logged</p><p className="mt-1 text-3xl font-bold">{savedQuizzes.length}</p></div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-[11px] font-semibold uppercase text-slate-500">Average Score</p><p className="mt-1 text-3xl font-bold text-indigo-600">{avgScore}%</p></div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-[11px] font-semibold uppercase text-slate-500">Saved Tutor Q&amp;As</p><p className="mt-1 text-3xl font-bold text-emerald-600">{savedChats.length}</p></div>
              </div>
              {activeTab === "admin" && adminOverview && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-bold">
                    Registered Students ({adminOverview.total_students})
                  </h2>
                  <button
                    onClick={fetchHistory}
                    className="rounded-lg bg-slate-100 px-3 py-1 text-[11px] font-semibold"
                  >
                    {historyLoading ? "Refreshing..." : "Refresh"}
                  </button>
                </div>
                {adminOverview.students.length === 0 ? (
                  <p className="text-xs text-slate-500">No students registered yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b text-[11px] text-slate-500">
                          <th className="pb-2">Name</th>
                          <th className="pb-2">Username</th>
                          <th className="pb-2">Stream / Year</th>
                          <th className="pb-2">Quizzes</th>
                          <th className="pb-2">Avg Score</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {adminOverview.students.map((st) => (
                          <tr key={st.username}>
                            <td className="py-2 font-medium">{st.name || "—"}</td>
                            <td className="py-2 text-slate-500">{st.username}</td>
                            <td className="py-2 text-slate-500">
                              {[st.stream, st.year].filter(Boolean).join(" • ") || "—"}
                            </td>
                            <td className="py-2 font-semibold">{st.quizzes_taken}</td>
                            <td className="py-2 font-bold text-indigo-600">{st.avg_score}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-bold">{activeTab === "admin" ? "All Student Test Sheets & Marks" : "Recent Test History"}</h2>
                  <button onClick={fetchHistory} className="rounded-lg bg-slate-100 px-3 py-1 text-[11px] font-semibold">{historyLoading ? "Refreshing..." : "Refresh"}</button>
                </div>
                {savedQuizzes.length === 0 ? <p className="text-xs text-slate-500">No tests recorded yet.</p> : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead><tr className="border-b text-[11px] text-slate-500"><th className="pb-2">Subject</th><th className="pb-2">Units / Student</th><th className="pb-2">Score</th><th className="pb-2">Date</th></tr></thead>
                      <tbody className="divide-y divide-slate-100">
                        {savedQuizzes.map((q) => (
                          <tr key={q.id}>
                            <td className="py-2 font-medium">{q.subject}</td>
                            <td className="py-2">{q.topic}</td>
                            <td className="py-2 font-bold">{q.score}/{q.total} ({q.percentage}%)</td>
                            <td className="py-2 text-slate-400">{q.created_at}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="mb-3 text-sm font-bold">Recent AI Tutor Questions</h2>
                {savedChats.length === 0 ? <p className="text-xs text-slate-500">No saved questions yet.</p> : (
                  <div className="space-y-2">{savedChats.map((c) => (<div key={c.id} className="rounded-xl bg-slate-50 p-3 text-xs"><p className="font-bold">{c.question}</p><p className="mt-1 line-clamp-2 text-slate-600">{c.answer}</p></div>))}</div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Footer */}
      <footer className="mt-8 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <div className="flex flex-wrap items-center gap-4">
            <button onClick={() => setLegalModal("privacy")} className="hover:text-indigo-600 hover:underline">Privacy Statement</button>
            <span>•</span>
            <button onClick={() => setLegalModal("terms")} className="hover:text-indigo-600 hover:underline">Terms of Use</button>
            <span>•</span>
            <span>Version 1.0</span>
          </div>
          <p>Copyright © 2026 All rights reserved by <span className="font-semibold text-slate-700">Sneha Rathore</span></p>
        </div>
      </footer>

      {legalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={() => setLegalModal(null)}>
          <div className="max-w-lg rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-3 text-base font-bold">{legalModal === "privacy" ? "Privacy Statement" : "Terms of Use"}</h3>
            <p className="text-xs leading-relaxed text-slate-600">
              {legalModal === "privacy"
                ? "AI Student Support Tutor uses your questions, uploaded notes, and quiz scores strictly to generate study answers, practice tests, and progress insights via Google Gemini API. Avoid uploading confidential personal documents."
                : "This platform is provided strictly for educational purposes as an IBM SkillsBuild & NASSCOM Generative AI Internship project. Always verify exam-critical answers against official AKTU syllabus materials."}
            </p>
            <div className="mt-4 flex justify-end">
              <button onClick={() => setLegalModal(null)} className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}