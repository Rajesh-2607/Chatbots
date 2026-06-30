# Chatbot Suite

Welcome to the **Chatbot Suite**, a repository showcasing two distinct chatbot architectures and methodologies:

1. **[Generative Chatbot](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Genrative%20Chatbot)**: A dynamic, Gemini-powered generative chatbot that understands context, supports custom system personas, and keeps track of conversation history.
2. **[Retrieval-Based Chatbot](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Retrival%20Based%20Chatbot)**: A privacy-first, zero-LLM local document search chatbot that indexes and queries uploaded PDF documents in-memory using traditional Information Retrieval (TF-IDF + Cosine Similarity) without calling external APIs.

---

## Folder Structure

```
Chatbot Suite/
├── Genrative Chatbot/          # Generative AI Chatbot powered by Google Gemini
│   ├── static/                 # CSS and client JavaScript for the Web UI
│   ├── templates/              # HTML templates (Flask rendering)
│   ├── .env.example            # Template for environment variables (API keys)
│   ├── app.py                  # Flask application server
│   └── requirements.txt        # Backend dependencies
│
└── Retrival Based Chatbot/     # Local PDF retrieval engine (No LLM, completely offline)
    ├── static/                 # Static assets (CSS/JS) structured by type
    ├── templates/              # HTML layout for file drop and document chat
    ├── app.py                  # Flask web server wrapper
    ├── engine.py               # Pure-Python indexing and search math logic
    └── requirements.txt        # Minimal backend dependencies
```

---

## Comparison of Architectures

| Feature / Aspect | Generative Chatbot | Retrieval-Based Chatbot |
| :--- | :--- | :--- |
| **Primary Technology** | Google Gemini API (`gemini-2.5-flash-lite`) | Custom Local TF-IDF Vectorizer + Cosine Similarity |
| **LLM Dependency** | Yes (Cloud-hosted API) | No (Runs completely offline / on CPU) |
| **Best For** | Open-ended conversations, Q&A, and tasks | Searching and pinpointing exact source text from PDFs |
| **Privacy / Costs** | Requires internet & API key (governed by Google quotas) | 100% private, free, local, runs on memory only |
| **Context Management**| Sliding conversation history array | Overlapping text passage chunks mapped to page numbers |
| **User Customization**| Model temperature slider & custom System Instructions | Custom Retrieval size slider (Top-K matching passages) |
| **Response Type** | Synthesized natural-language explanations | Exact matching passage excerpts with keyword highlights |

---

## Quick Start Guide

Both projects are independent Flask applications. You can run either or both depending on your requirements.

> [!WARNING]
> Both backend servers default to run on port `5000` (`http://127.0.0.1:5000`). If you want to run both simultaneously, make sure to change the port configuration in one of the application servers.

### 1. Generative Chatbot Setup
1. Open the [Generative Chatbot directory](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Genrative%20Chatbot).
2. Create a `.env` file from the `.env.example` template:
   ```bash
   copy .env.example .env
   ```
3. Open the `.env` file and insert your Gemini API Key:
   ```env
   GEMINI_API_KEY=your_actual_api_key_here
   ```
4. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
5. Run the server:
   ```bash
   python app.py
   ```
6. Visit `http://127.0.0.1:5000` in your web browser. Refer to the [Generative Chatbot README](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Genrative%20Chatbot/README.md) for more details.

---

### 2. Retrieval-Based Chatbot Setup
1. Open the [Retrieval-Based Chatbot directory](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Retrival%20Based%20Chatbot).
2. Install dependencies (no API keys required!):
   ```bash
   pip install -r requirements.txt
   ```
3. Run the server:
   ```bash
   python app.py
   ```
4. Visit `http://127.0.0.1:5000` in your web browser. Upload a PDF, customize the settings, and query the document. Refer to the [Retrieval-Based Chatbot README](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Retrival%20Based%20Chatbot/README.md) for details on the math and index pipeline.
