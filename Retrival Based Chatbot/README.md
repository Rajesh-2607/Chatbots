# Local PDF Retrieval Chatbot (No LLM)

This is a local, privacy-first retrieval chatbot application. It enables users to upload a PDF file and run queries against its text. Instead of employing costly, slow, or resource-heavy Large Language Models (LLMs) or cloud-hosted database APIs, this chatbot uses a **pure-Python Information Retrieval (IR) engine** implementing a custom **TF-IDF Vectorizer** and **Cosine Similarity**.

---

## Technical Highlights

- **100% Privacy & Zero Cost**: Runs entirely in-memory on your CPU. No data is transmitted to external servers, and no API keys are required.
- **Custom Search Engine (`engine.py`)**: Written in standard library Python without relying on scikit-learn, NLTK, or numpy.
- **L2-Normalized Sparse Vector Representation**: Pre-computes term weights so that cosine similarity calculations are reduced to a simple, fast sparse dot product.
- **Overlapping Page Chunking**: Extracts PDF pages and partitions them into overlapping text blocks (preserving surrounding context) while maintaining precise page number references.
- **Text Preprocessing Pipeline**:
  - Accent-stripping and Unicode normalization.
  - Case-folding and alphanumeric tokenization.
  - Stopword filtering using an optimized `frozenset`.
  - Word stemming via a lightweight, built-in **Porter Stemmer (Step 1)**.
  - Support for **bigrams** to capture multi-word query associations.

---

## File Structure

- **[engine.py](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Retrival%20Based%20Chatbot/engine.py)**: The mathematical core of the retrieval system. Contains:
  - `_stem()`: Lightweight Porter step-1 stemmer.
  - `SimpleTFIDF`: Vocabulary fitter, IDF smoothing, vectorizer, and cosine similarity query evaluator.
  - `PDFIndexer`: Handles page-by-page text parsing via `pypdf`, chunk construction with sliding boundaries, indexing coordination, and query routing.
- **[app.py](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Retrival%20Based%20Chatbot/app.py)**: The Flask web application containing routing endpoints for file upload, search queries, and status monitoring.
- **[templates/index.html](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Retrival%20Based%20Chatbot/templates/index.html)**: The structured semantic layout for the web dashboard.
- **[static/css/style.css](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Retrival%20Based%20Chatbot/static/css/style.css)**: Sleek, premium, and custom dark mode styling with glassmorphic cards and dynamic UI transitions.
- **[static/js/main.js](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Retrival%20Based%20Chatbot/static/js/main.js)**: Asynchronous scripting for drag-and-drop file processing, fetch requests, keyword match highlighting, and rendering source card blocks.

---

## Retrieval Engine Pipeline

```mermaid
graph TD
    A[Upload PDF] --> B[Extract text page-by-page via pypdf]
    B --> C[Partition text into overlapping page chunks]
    C --> D[Tokenize text & Strip Accents/Special Characters]
    D --> E[Remove English Stopwords]
    E --> F[Apply Porter Step-1 Stemming & Generate Bigrams]
    F --> G[Fit SimpleTFIDF: compute IDF & L2-normalize vectors]
    G --> H[In-Memory Search Index Ready]
    
    I[User Query] --> J[Tokenize, Stem, and Vectorize Query]
    J --> K[Compute Sparse Dot Product vs. Index Documents]
    H --> K
    K --> L[Filter and Rank by Cosine Similarity Score]
    L --> M[Return Top-K matching segments with page numbers]
```

---

## Setup & Running

### Prerequisites
- Python 3.8 or higher.

### Steps to Run

1. Navigate to the project directory:
   ```bash
   cd "Retrival Based Chatbot"
   ```

2. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```

3. Run the application:
   ```bash
   python app.py
   ```

4. Open `http://127.0.0.1:5000` in your web browser.
5. Drag and drop any text-based PDF to index it. Once indexing completes, start querying specific topics.

---

## API Reference

### 1. POST `/api/upload`
Uploads and indexes a PDF file.
- **Form Data**: `file` (PDF file)
- **Response (Success)**:
  ```json
  {
    "message": "Indexed successfully",
    "filename": "sample.pdf",
    "pages": 12,
    "chunks": 48
  }
  ```

### 2. POST `/api/query`
Searches the indexed PDF document.
- **Request Body**:
  ```json
  {
    "query": "information retrieval",
    "top_k": 3
  }
  ```
- **Response**:
  ```json
  {
    "filename": "sample.pdf",
    "query": "information retrieval",
    "results": [
      {
        "text": "Information retrieval systems are used to index and search large collections...",
        "page": 3,
        "score": 0.4568
      }
    ]
  }
  ```

### 3. GET `/api/status`
Returns the status of the current indexer instance.
- **Response**:
  ```json
  {
    "indexed": true,
    "filename": "sample.pdf",
    "pages": 12,
    "chunks": 48
  }
  ```
