import os
import logging
from flask import Flask, render_template, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
import google.generativeai as genai

# Configure logging
logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

# Load environment variables
load_dotenv()

app = Flask(
    __name__,
    template_folder="templates",
    static_folder="static",
    static_url_path="/static"
)
CORS(app)

# Initialize Gemini SDK if API key is present
api_key = os.getenv("GEMINI_API_KEY")
if api_key:
    genai.configure(api_key=api_key)
    logger.info("Gemini API key loaded successfully.")
else:
    logger.warning("GEMINI_API_KEY not found in environment variables. Backend will require configuration.")

@app.route("/")
def index():
    """Serves the main application page."""
    return render_template("index.html")

@app.route("/api/config", methods=["GET"])
def get_config():
    """Returns whether the API Key is configured on the backend."""
    return jsonify({
        "status": "ready" if os.getenv("GEMINI_API_KEY") else "missing_api_key",
        "hasApiKey": bool(os.getenv("GEMINI_API_KEY")),
        "defaultModel": "gemini-2.5-flash-lite"
    })

@app.route("/api/chat", methods=["POST"])
def chat():
    """Proxies chat requests to the Gemini API securely."""
    # Ensure API Key is configured
    current_api_key = os.getenv("GEMINI_API_KEY")
    if not current_api_key:
        return jsonify({
            "error": "Gemini API key is missing on the server. Please add GEMINI_API_KEY to your .env file."
        }), 500

    # Ensure SDK is configured (in case it wasn't set at startup or changed)
    genai.configure(api_key=current_api_key)

    data = request.json or {}
    message = data.get("message")
    history = data.get("history", [])
    settings = data.get("settings", {})

    if not message:
        return jsonify({"error": "Message is required."}), 400

    # Restrict to Gemini 2.5 Flash Lite
    model_name = "gemini-2.5-flash-lite"
    temperature = float(settings.get("temperature", 0.7))
    system_instruction = settings.get("systemInstruction", "")

    logger.info(f"Processing request for model: {model_name}, temp: {temperature}")

    try:
        # Build configuration
        generation_config = {
            "temperature": temperature,
            "top_p": 0.95,
            "top_k": 40,
            "max_output_tokens": 8192,
        }

        # Setup model
        model = genai.GenerativeModel(
            model_name=model_name,
            generation_config=generation_config,
            system_instruction=system_instruction if system_instruction else None
        )

        # Format history in the format expected by the Google GenAI SDK:
        # [{'role': 'user'|'model', 'parts': [{'text': '...'}]}]
        contents = []
        for msg in history:
            role = msg.get("role")
            if role not in ["user", "model"]:
                role = "user"
            
            parts_raw = msg.get("parts", [])
            parts_list = []
            if isinstance(parts_raw, str):
                parts_list.append({"text": parts_raw})
            elif isinstance(parts_raw, list):
                for p in parts_raw:
                    if isinstance(p, dict) and "text" in p:
                        parts_list.append({"text": p["text"]})
                    elif isinstance(p, str):
                        parts_list.append({"text": p})
            else:
                parts_list.append({"text": str(parts_raw)})
                
            contents.append({
                "role": role,
                "parts": parts_list
            })

        # Append the new message
        contents.append({
            "role": "user",
            "parts": [{"text": message}]
        })

        # Generate response
        response = model.generate_content(contents)
        
        # Verify if request succeeded and returned text
        if not response or not response.text:
            # Check for safety settings or block warnings
            prompt_feedback = getattr(response, "prompt_feedback", None)
            if prompt_feedback and getattr(prompt_feedback, "block_reason", None):
                reason = prompt_feedback.block_reason
                return jsonify({
                    "error": f"The response was blocked by safety filters. Reason: {reason}."
                }), 400
            
            return jsonify({
                "error": "Received empty response from Gemini API. It might be blocked or flagged by safety settings."
            }), 500

        return jsonify({
            "response": response.text,
            "model": model_name
        })

    except Exception as e:
        logger.error(f"Error communicating with Gemini: {str(e)}")
        # Provide human readable error message
        error_msg = str(e)
        if "API_KEY_INVALID" in error_msg or "API key not valid" in error_msg:
            error_msg = "The provided Gemini API Key is invalid. Please check your credentials in the server .env file."
        elif "quota" in error_msg.lower() or "limit" in error_msg.lower():
            error_msg = "Gemini API quota exceeded or rate limit hit. Please try again later."
        
        return jsonify({"error": error_msg}), 500

if __name__ == "__main__":
    port = int(os.getenv("PORT", 5000))
    # Run the server
    app.run(host="0.0.0.0", port=port, debug=True)
