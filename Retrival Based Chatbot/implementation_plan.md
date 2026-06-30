# Retrieval-Based PDF Chatbot (No-LLM)

A locally-run retrieval-based chatbot application that allows users to upload a PDF file and ask questions. The application will search the PDF's text content and retrieve the most relevant passages (chunks) using traditional Natural Language Processing (TF-IDF + Cosine Similarity) without calling any external LLM APIs.

## Design and Architecture

Since we are not using an LLM to generate or summarize answers, the chatbot will focus on high-fidelity document retrieval. It will:
1. **Extract** text from the uploaded PDF, keeping track of page numbers.
2. **Chunk** the text into overlapping segments (e.g., ~150-200 words per chunk) to preserve context.
3. **Index** the chunks using a TF-IDF Vectorizer.
4. **Search** using Cosine Similarity between the user's query and the document chunks.
5. **Present** the most relevant chunks in a clean chat interface, highlighting matching terms, showing the source page numbers, and showing similarity scores.

### User Interface Design
A premium dark-themed interface built with Vanilla CSS and JS:
- **Sidebar**: Drag-and-drop file upload zone, uploaded file metadata (filename, page count, size), and retrieval settings (e.g., top-K chunks to retrieve, minimum similarity threshold).
- **Chat Window**: Sleek conversation flow with animations, clear message bubbles for user and bot, and detailed "source cards" showing the retrieved paragraphs with page numbers and confidence scores.
- **Responsive Layout**: Works seamlessly across window sizes.

---

## Proposed Changes

We will create a Flask web application with a modern single-page frontend.

### Backend Component
The backend will manage file uploads, text extraction, indexing, and retrieval.

#### [NEW] [requirements.txt](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Retrival%20Based%20Chatbot/requirements.txt)
Specifies dependencies:
- `Flask` for the web server
- `pypdf` for extracting text from PDFs
- `scikit-learn` for TF-IDF text representation and cosine similarity

#### [NEW] [app.py](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Retrival%20Based%20Chatbot/app.py)
Handles:
- Flask server initialization
- Indexing engine class (`PDFIndexer`) that handles:
  - Text extraction page-by-page.
  - Creating overlapping text chunks (preserving page references).
  - Cleaning text and fitting a TF-IDF model.
  - Querying: calculating cosine similarity and returning the top $K$ matching chunks.
- API endpoints:
  - `POST /upload`: accepts a PDF, indexes it, and returns status & metadata.
  - `POST /query`: takes a user query string, searches the index, and returns matching passages.

---

### Frontend Component
The frontend will handle file drop events, chatbot message rendering, source snippet visual display, and keyword highlighting.

#### [NEW] [templates/index.html](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Retrival%20Based%20Chatbot/templates/index.html)
The core HTML5 structure containing:
- Sidebar panel for PDF upload, processing state indicators, and statistics.
- Chat area containing scrollable message history, scroll-to-bottom anchor, and question input.
- Layout using semantic tags (`<header>`, `<main>`, `<aside>`, `<section>`, etc.).

#### [NEW] [static/css/style.css](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Retrival%20Based%20Chatbot/static/css/style.css)
A highly polished, premium styling sheet including:
- Variables for a cohesive, rich dark color scheme (e.g., deep slates, glowing accents like cyan/indigo, clean borders).
- Glassmorphism effects (`backdrop-filter`) for cards and panels.
- Micro-animations (e.g., file upload hover pulse, fade-in for chat bubbles, loading skeletons).
- Clear, readable typography (importing Google Fonts like *Inter*).

#### [NEW] [static/js/main.js](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Retrival%20Based%20Chatbot/static/js/main.js)
Handles frontend interactivity:
- File upload handlers (drag & drop, progress styling, API submission).
- Fetch calls to backend endpoints `/upload` and `/query`.
- Dynamic construction of chat message bubbles.
- Keyword highlighting within source text chunks to show the user exactly why that chunk was retrieved.
- Auto-scroll and focus management.

---

## Verification Plan

### Manual Verification
1. **Environment Setup**: Run `py -m pip install -r requirements.txt` to install dependencies.
2. **Server Execution**: Run `py app.py` and navigate to `http://127.0.0.1:5000` in the browser.
3. **Upload Functional Check**: Drag and drop a sample PDF. Ensure the app reports the page count and successfully indexes the document.
4. **Retrieval Functional Check**: Submit query strings related to topics in the PDF:
   - Verify that retrieved chunks are contextually relevant to keywords.
   - Verify that the correct page numbers are shown for each source chunk.
   - Verify that matching query terms are highlighted in the UI.
   - Test queries that do not match to verify proper fallback/low-confidence handling (e.g., displaying a friendly "No relevant sections found" message).
