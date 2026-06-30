# Generative AI Chatbot (Gemini SDK)

This is a modern generative AI chatbot application built on Python using the **Flask** framework, powered by the **Google Gemini API** (`gemini-2.5-flash-lite`). It features a highly polished web-based client interface where users can chat with the model, adjust generative settings, and configure custom system instructions.

---

## Key Features

- **Google Gemini API Integration**: Uses the official `google-generativeai` SDK configured on the backend.
- **Secure Token Proxying**: The server acts as a proxy for all interactions, keeping your Gemini API credentials safe on the backend.
- **Conversational Memory**: Maintains a conversational history array to preserve dialogue context.
- **Custom System Instructions**: Allows defining the chatbot's role, rules, and persona dynamically from the UI.
- **Temperature Control**: Slider to adjust response creativity and randomness.
- **Modern Glassmorphism UI**: A dark-themed web interface featuring smooth animations, responsive flexboxes, micro-interactions, and message loading indicators.
- **Robust Error Handling**: Handles missing API keys, rate limits, quota limits, and content blocks gracefully.

---

## File Structure

- **[app.py](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Genrative%20Chatbot/app.py)**: The main entry point containing the Flask web server, JSON API proxy endpoints (`/api/config`, `/api/chat`), and Gemini SDK logic.
- **[templates/index.html](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Genrative%20Chatbot/templates/index.html)**: Single-page application template containing the user interface skeleton.
- **[static/style.css](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Genrative%20Chatbot/static/style.css)**: Custom styles implementing a dark glassmorphism theme, styling for the sidebar controls, custom scrollbars, and chat-bubble bubble animations.
- **[static/main.js](file:///c:/Users/Rajesh/Desktop/Daarius%20Chatbot/Genrative%20Chatbot/static/main.js)**: Client-side logic for markdown formatting, UI state management, history collection, and API communications.

---

## Installation & Setup

### Prerequisites
- Python 3.8 or higher
- A Google Gemini API Key. You can get one from [Google AI Studio](https://aistudio.google.com/).

### Installation Steps

1. Navigate to the project folder:
   ```bash
   cd "Genrative Chatbot"
   ```

2. Create a virtual environment and activate it:
   ```bash
   python -m venv venv
   # On Windows:
   venv\Scripts\activate
   # On macOS/Linux:
   source venv/bin/activate
   ```

3. Install required packages:
   ```bash
   pip install -r requirements.txt
   ```

4. Create your local environment configuration file:
   ```bash
   copy .env.example .env
   ```

5. Open `.env` and set your API key:
   ```env
   GEMINI_API_KEY=AIzaSy...your_real_key...
   ```

---

## Running the Application

Start the Flask server by running:
```bash
python app.py
```

The application will start on `http://127.0.0.1:5000` (unless configured otherwise in your environment variables). Open this address in your web browser to start chatting!

---

## API Documentation

### 1. GET `/api/config`
Retrieves whether the server is configured with a valid API key.
- **Response**:
  ```json
  {
    "status": "ready",
    "hasApiKey": true,
    "defaultModel": "gemini-2.5-flash-lite"
  }
  ```

### 2. POST `/api/chat`
Proxies chat history and parameters to the Gemini API and returns the generated response text.
- **Request Body**:
  ```json
  {
    "message": "Hello!",
    "history": [
      { "role": "user", "parts": ["Hi there"] },
      { "role": "model", "parts": ["Hello! How can I help you today?"] }
    ],
    "settings": {
      "temperature": 0.7,
      "systemInstruction": "You are a helpful assistant."
    }
  }
  ```
- **Response**:
  ```json
  {
    "response": "Hello! How can I help you today?",
    "model": "gemini-2.5-flash-lite"
  }
  ```
