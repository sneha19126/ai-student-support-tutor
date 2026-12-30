import os
import re
from pypdf import PdfReader

DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "data")


def load_chunks(chunk_size: int = 800, overlap: int = 120):
    chunks = []
    if not os.path.exists(DATA_DIR):
        return chunks

    for filename in os.listdir(DATA_DIR):
        path = os.path.join(DATA_DIR, filename)
        text = ""

        if filename.lower().endswith(".pdf"):
            reader = PdfReader(path)
            for page in reader.pages:
                text += (page.extract_text() or "") + "\n"
        elif filename.lower().endswith(".txt"):
            with open(path, "r", encoding="utf-8", errors="ignore") as f:
                text = f.read()
        else:
            continue

        start = 0
        while start < len(text):
            chunk_text = text[start : start + chunk_size].strip()
            if chunk_text:
                chunks.append({"source": filename, "text": chunk_text})
            start += chunk_size - overlap

    return chunks


def tokenize(text: str):
    return set(re.findall(r"[a-zA-Z0-9]+", text.lower()))


def search_notes(query: str, chunks, top_k: int = 4):
    if not chunks:
        return []

    query_words = tokenize(query)
    scored = []
    for chunk in chunks:
        chunk_words = tokenize(chunk["text"])
        overlap_score = len(query_words & chunk_words)
        if overlap_score > 0:
            scored.append((overlap_score, chunk))

    scored.sort(key=lambda x: x[0], reverse=True)
    return [c for _, c in scored[:top_k]]