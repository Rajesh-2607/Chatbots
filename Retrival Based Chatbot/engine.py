"""
engine.py
─────────────────────────────────────────────────────────────────────────────
Core retrieval engine for the Local PDF chatbot.

Completely independent of any web framework — can be imported in scripts,
notebooks, or tests without a running Flask server.

Public API
──────────
    indexer = PDFIndexer()
    indexer.load_from_bytes(pdf_bytes, filename)   -> bool
    indexer.query(query_text, top_k=3)             -> list[dict]

Each result dict has keys:
    text  (str)   — the retrieved passage
    page  (int)   — 1-based page number where the passage starts
    score (float) — cosine similarity in [0, 1]
"""

from __future__ import annotations

import io
import re
import math
import unicodedata
from collections import Counter
from pypdf import PdfReader


# ─────────────────────────────────────────────────────────────────────────────
# Stopwords
# ─────────────────────────────────────────────────────────────────────────────

ENGLISH_STOPWORDS: frozenset[str] = frozenset({
    'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an',
    'and', 'any', 'are', 'arent', 'as', 'at', 'be', 'because', 'been',
    'before', 'being', 'below', 'between', 'both', 'but', 'by', 'cant',
    'cannot', 'could', 'couldnt', 'did', 'didnt', 'do', 'does', 'doesnt',
    'doing', 'dont', 'down', 'during', 'each', 'few', 'for', 'from',
    'further', 'had', 'hadnt', 'has', 'hasnt', 'have', 'havent', 'having',
    'he', 'hed', 'hell', 'hes', 'her', 'here', 'heres', 'hers', 'herself',
    'him', 'himself', 'his', 'how', 'hows', 'i', 'id', 'ill', 'im', 'ive',
    'if', 'in', 'into', 'is', 'isnt', 'it', 'its', 'itself', 'lets', 'me',
    'more', 'most', 'mustnt', 'my', 'myself', 'no', 'nor', 'not', 'of',
    'off', 'on', 'once', 'only', 'or', 'other', 'ought', 'our', 'ours',
    'ourselves', 'out', 'over', 'own', 'same', 'shant', 'she', 'shed',
    'shell', 'shes', 'should', 'shouldnt', 'so', 'some', 'such', 'than',
    'that', 'thats', 'the', 'their', 'theirs', 'them', 'themselves', 'then',
    'there', 'theres', 'these', 'they', 'theyd', 'theyll', 'theyre',
    'theyve', 'this', 'those', 'through', 'to', 'too', 'under', 'until',
    'up', 'very', 'was', 'wasnt', 'we', 'wed', 'well', 'were', 'weve',
    'werent', 'what', 'whats', 'when', 'whens', 'where', 'wheres', 'which',
    'while', 'who', 'whos', 'whom', 'why', 'whys', 'with', 'wont', 'would',
    'wouldnt', 'you', 'youd', 'youll', 'youre', 'youve', 'your', 'yours',
    'yourself', 'yourselves',
})


# ─────────────────────────────────────────────────────────────────────────────
# Lightweight Porter Step-1 Stemmer  (stdlib only, no NLTK)
# ─────────────────────────────────────────────────────────────────────────────

def _stem(word: str) -> str:
    """Apply a minimal subset of Porter stemming rules (Step 1 only)."""
    if len(word) <= 3:
        return word

    # Step 1a — plural endings
    for suffix, replacement in [('sses', 'ss'), ('ies', 'i'), ('ss', 'ss'), ('s', '')]:
        if word.endswith(suffix):
            word = word[: len(word) - len(suffix)] + replacement
            break

    # Step 1b — verb endings
    if word.endswith('eed') and len(word) > 4:
        word = word[:-1]
    elif word.endswith('ed') and len(word) > 4:
        word = word[:-2]
    elif word.endswith('ing') and len(word) > 5:
        word = word[:-3]

    return word if len(word) >= 3 else word


# ─────────────────────────────────────────────────────────────────────────────
# TF-IDF Engine  (unigrams + bigrams, L2-normalised, sparse cosine similarity)
# ─────────────────────────────────────────────────────────────────────────────

class SimpleTFIDF:
    """
    Pure-Python TF-IDF with the following design choices:

    • frozenset stop-word lookup    → O(1) per token
    • collections.Counter           → fast token counting
    • Unigrams + bigrams            → better phrase recall
    • Sublinear TF: 1 + ln(count)  → dampens high-frequency terms
    • Smoothed IDF: ln((1+n)/(1+df)) + 1
    • L2-normalised doc vectors     → dot product == cosine similarity
    • Sparse dot product on query   → O(Q × D_sparse), not O(Q × D)
    """

    def __init__(
        self,
        stopwords: frozenset[str] | None = None,
        use_bigrams: bool = True,
    ) -> None:
        self.stopwords   = stopwords or frozenset()
        self.use_bigrams = use_bigrams
        self.idf:         dict[str, float]         = {}
        self.doc_vectors: list[dict[str, float]]   = []

    # ── Tokenisation ──────────────────────────────────────────────────────────

    def _tokenize(self, text: str) -> list[str]:
        """
        Lowercase → strip accents → extract word tokens (≥3 chars) →
        remove stopwords → stem → optionally append bigrams.
        """
        # Normalise accented characters (café → cafe)
        text = unicodedata.normalize('NFKD', text).encode('ascii', 'ignore').decode('ascii')
        words  = re.findall(r'\b[a-z][a-z0-9]{2,}\b', text.lower())
        tokens = [_stem(w) for w in words if w not in self.stopwords]

        if self.use_bigrams and len(tokens) > 1:
            bigrams = [f"{tokens[i]}_{tokens[i + 1]}" for i in range(len(tokens) - 1)]
            tokens  = tokens + bigrams

        return tokens

    # ── Fitting ───────────────────────────────────────────────────────────────

    def fit(self, documents: list[str]) -> None:
        """Build IDF table and pre-compute normalised TF-IDF vectors."""
        n = len(documents)
        if n == 0:
            return

        tokenized: list[list[str]] = []
        df:        dict[str, int]  = {}

        for doc in documents:
            toks = self._tokenize(doc)
            tokenized.append(toks)
            for tok in set(toks):          # unique tokens → document frequency
                df[tok] = df.get(tok, 0) + 1

        # Smoothed IDF: ln((1+n)/(1+df)) + 1
        self.idf = {
            tok: math.log((1 + n) / (1 + cnt)) + 1.0
            for tok, cnt in df.items()
        }

        self.doc_vectors = [self._vectorize(toks) for toks in tokenized]

    # ── Vectorisation ─────────────────────────────────────────────────────────

    def _vectorize(self, tokens: list[str]) -> dict[str, float]:
        """Return an L2-normalised TF-IDF vector from a token list."""
        if not tokens:
            return {}

        counts = Counter(tokens)
        vector: dict[str, float] = {}
        for tok, cnt in counts.items():
            if tok in self.idf:
                tf = 1.0 + math.log(cnt)      # sublinear TF
                vector[tok] = tf * self.idf[tok]

        norm = math.sqrt(sum(v * v for v in vector.values()))
        if norm > 0:
            vector = {k: v / norm for k, v in vector.items()}
        return vector

    def transform_query(self, query: str) -> dict[str, float]:
        """Vectorise a raw query string (same pipeline as documents)."""
        return self._vectorize(self._tokenize(query))

    # ── Similarity ────────────────────────────────────────────────────────────

    def get_similarities(self, query_vector: dict[str, float]) -> list[float]:
        """
        Sparse dot product similarity.
        Only iterates over terms present in the query, not over all doc tokens.
        """
        if not query_vector:
            return [0.0] * len(self.doc_vectors)

        scores = [0.0] * len(self.doc_vectors)
        for tok, q_val in query_vector.items():
            for i, doc_vec in enumerate(self.doc_vectors):
                d_val = doc_vec.get(tok)
                if d_val:
                    scores[i] += q_val * d_val
        return scores


# ─────────────────────────────────────────────────────────────────────────────
# PDF Indexer
# ─────────────────────────────────────────────────────────────────────────────

class PDFIndexer:
    """
    Loads a PDF (from bytes), extracts text, builds overlapping sentence-
    aware chunks across the entire document, and indexes them with SimpleTFIDF.

    Key improvements over a naive page-by-page splitter:
    • Reads entirely from memory (no temp files on disk).
    • Chunks span page boundaries so sentences are never artificially cut.
    • Chunk boundaries are snapped to the nearest sentence end ('. ') or
      word boundary.
    • Results are filtered by a minimum similarity threshold.
    """

    # ── Tuneable constants ────────────────────────────────────────────────────
    CHUNK_SIZE     : int   = 900    # characters per chunk
    CHUNK_OVERLAP  : int   = 200    # overlap between consecutive chunks
    MIN_SIMILARITY : float = 0.01   # ignore results below this score

    # ── State ─────────────────────────────────────────────────────────────────
    def __init__(self) -> None:
        self.filename    : str | None        = None
        self.total_pages : int               = 0
        self.chunks      : list[dict]        = []   # [{'text':str, 'page':int}]
        self.tfidf       : SimpleTFIDF | None = None

    @property
    def is_ready(self) -> bool:
        return self.filename is not None and bool(self.chunks)

    # ── Public interface ──────────────────────────────────────────────────────

    def load_from_bytes(self, file_bytes: bytes, filename: str) -> bool:
        """
        Parse *file_bytes* as a PDF, build chunks, and fit the TF-IDF index.

        Returns True on success, False if no text could be extracted.
        """
        self.filename    = filename
        self.chunks      = []
        self.tfidf       = None

        try:
            reader           = PdfReader(io.BytesIO(file_bytes))
            self.total_pages = len(reader.pages)

            # 1. Extract text per page
            page_segments: list[tuple[int, str]] = []
            for page_num, page in enumerate(reader.pages, start=1):
                raw     = page.extract_text(extraction_mode='layout') or ''
                cleaned = self._clean_text(raw)
                if cleaned:
                    page_segments.append((page_num, cleaned))

            if not page_segments:
                return False

            # 2. Merge all pages into one string, record page-start offsets
            full_text, page_offsets = self._merge_pages(page_segments)

            # 3. Slide a chunking window over the full text
            self.chunks = self._slide_window(full_text, page_offsets)
            if not self.chunks:
                return False

            # 4. Fit TF-IDF
            self.tfidf = SimpleTFIDF(stopwords=ENGLISH_STOPWORDS, use_bigrams=True)
            self.tfidf.fit([c['text'] for c in self.chunks])
            return True

        except Exception as exc:
            print(f'[PDFIndexer] load_from_bytes error: {exc}')
            return False

    def query(self, query_text: str, top_k: int = 3) -> list[dict]:
        """
        Search the index and return the *top_k* most similar passages.

        Returns a list of dicts:
            [{'text': str, 'page': int, 'score': float}, ...]

        Results below MIN_SIMILARITY are excluded.
        """
        if not self.is_ready or self.tfidf is None:
            return []

        q_vec  = self.tfidf.transform_query(query_text)
        scores = self.tfidf.get_similarities(q_vec)

        ranked = sorted(
            ((i, s) for i, s in enumerate(scores) if s >= self.MIN_SIMILARITY),
            key=lambda x: x[1],
            reverse=True,
        )[:top_k]

        return [
            {
                'text' : self.chunks[i]['text'],
                'page' : self.chunks[i]['page'],
                'score': round(s, 4),
            }
            for i, s in ranked
        ]

    # ── Internal helpers ──────────────────────────────────────────────────────

    @staticmethod
    def _clean_text(text: str) -> str:
        """Remove control characters and normalise whitespace."""
        text = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]', ' ', text)
        text = re.sub(r'[ \t]+', ' ', text)
        text = re.sub(r'\n{3,}', '\n\n', text)
        return text.strip()

    @staticmethod
    def _merge_pages(
        page_segments: list[tuple[int, str]],
    ) -> tuple[str, list[tuple[int, int]]]:
        """
        Concatenate all page texts with newline separators.

        Returns:
            full_text    — single string of all page content
            page_offsets — [(char_start, page_number), ...] for binary search
        """
        parts: list[str]            = []
        page_offsets: list[tuple]   = []
        pos = 0
        for page_num, text in page_segments:
            page_offsets.append((pos, page_num))
            parts.append(text)
            pos += len(text) + 1      # +1 for '\n' separator
        return '\n'.join(parts), page_offsets

    @staticmethod
    def _char_to_page(
        char_idx: int,
        page_offsets: list[tuple[int, int]],
    ) -> int:
        """Binary search: return the page number for a given character offset."""
        lo, hi = 0, len(page_offsets) - 1
        while lo < hi:
            mid = (lo + hi + 1) // 2
            if page_offsets[mid][0] <= char_idx:
                lo = mid
            else:
                hi = mid - 1
        return page_offsets[lo][1]

    @staticmethod
    def _snap_to_sentence(text: str, pos: int, window: int = 80) -> int:
        """
        Try to snap *pos* to the nearest sentence boundary ('. ') within
        ±*window* characters.  Falls back to the nearest space (word boundary).
        """
        start   = max(0, pos - window)
        end     = min(len(text), pos + window)
        segment = text[start:end]

        best, best_dist = pos, window + 1
        for m in re.finditer(r'\.\s', segment):
            candidate = start + m.end()
            dist      = abs(candidate - pos)
            if dist < best_dist:
                best, best_dist = candidate, dist

        if best == pos:                     # no sentence boundary found
            space = text.rfind(' ', max(0, pos - 40), pos)
            if space != -1:
                best = space + 1

        return best

    def _slide_window(
        self,
        text: str,
        page_offsets: list[tuple[int, int]],
    ) -> list[dict]:
        """Produce overlapping chunks with sentence-snapped boundaries."""
        chunks: list[dict] = []
        length = len(text)
        start  = 0

        while start < length:
            raw_end = min(start + self.CHUNK_SIZE, length)
            end     = self._snap_to_sentence(text, raw_end) if raw_end < length else length

            if end <= start:              # safety guard
                end = min(start + self.CHUNK_SIZE, length)

            fragment = text[start:end].strip()
            if len(fragment) > 60:
                page = self._char_to_page(start, page_offsets)
                chunks.append({'text': fragment, 'page': page})

            next_start = end - self.CHUNK_OVERLAP
            start      = next_start if next_start > start else end   # always advance

        return chunks


# ─────────────────────────────────────────────────────────────────────────────
# Standalone usage example
# ─────────────────────────────────────────────────────────────────────────────

if __name__ == '__main__':
    import sys

    if len(sys.argv) < 3:
        print('Usage: py engine.py <path/to/file.pdf> "<your query>"')
        sys.exit(1)

    pdf_path  = sys.argv[1]
    query_str = sys.argv[2]

    with open(pdf_path, 'rb') as fh:
        pdf_bytes = fh.read()

    idx = PDFIndexer()
    if not idx.load_from_bytes(pdf_bytes, pdf_path):
        print('ERROR: Could not extract text from PDF.')
        sys.exit(1)

    print(f'\nDocument : {idx.filename}')
    print(f'Pages    : {idx.total_pages}')
    print(f'Chunks   : {len(idx.chunks)}\n')
    print(f'Query    : "{query_str}"\n{"─" * 60}')

    for i, r in enumerate(idx.query(query_str, top_k=3), start=1):
        print(f'\n[Result {i}]  Page {r["page"]}  |  Score: {r["score"]:.4f}')
        print(r['text'][:400] + ('…' if len(r['text']) > 400 else ''))
