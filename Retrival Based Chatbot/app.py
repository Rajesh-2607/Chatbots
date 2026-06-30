"""
app.py
─────────────────────────────────────────────────────────────────────────────
Flask web server for the Local PDF Retrieval Chatbot.

This file is intentionally kept thin:  all retrieval intelligence lives in
engine.py.  To switch to a different framework (FastAPI, etc.) you only need
to rewrite this file — engine.py stays unchanged.

Run:
    py app.py
Then open  http://127.0.0.1:5000
"""

from flask import Flask, request, jsonify, render_template
from engine import PDFIndexer          # ← all logic lives here

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 32 * 1024 * 1024   # 32 MB upload limit

# One shared indexer instance (in-memory, per-process)
indexer = PDFIndexer()


# ─────────────────────────────────────────────────────────────────────────────
# Routes
# ─────────────────────────────────────────────────────────────────────────────

@app.route('/')
def index():
    return render_template('index.html')


@app.route('/api/upload', methods=['POST'])
def upload_file():
    """Accept a PDF upload, index it, and return document metadata."""
    if 'file' not in request.files:
        return jsonify({'error': 'No file in the request'}), 400

    file = request.files['file']

    if not file.filename:
        return jsonify({'error': 'No file selected'}), 400

    if not file.filename.lower().endswith('.pdf'):
        return jsonify({'error': 'Only PDF files are accepted'}), 400

    try:
        pdf_bytes = file.read()                        # read into memory
        success   = indexer.load_from_bytes(pdf_bytes, file.filename)
    except Exception as exc:
        return jsonify({'error': f'Unexpected error: {exc}'}), 500

    if not success:
        return jsonify({
            'error': (
                'Could not extract text from this PDF. '
                'It may be image-only/scanned.'
            )
        }), 400

    return jsonify({
        'message' : 'Indexed successfully',
        'filename': indexer.filename,
        'pages'   : indexer.total_pages,
        'chunks'  : len(indexer.chunks),
    })


@app.route('/api/query', methods=['POST'])
def query_pdf():
    """Run a retrieval query against the currently indexed document."""
    data = request.get_json(silent=True)

    if not data or not data.get('query', '').strip():
        return jsonify({'error': 'Missing or empty query'}), 400

    if not indexer.is_ready:
        return jsonify({'error': 'No document indexed yet. Please upload a PDF first.'}), 400

    # Clamp top_k to a sensible range
    top_k   = max(1, min(int(data.get('top_k', 3)), 20))
    results = indexer.query(data['query'].strip(), top_k=top_k)

    return jsonify({
        'filename': indexer.filename,
        'query'   : data['query'].strip(),
        'results' : results,
    })


@app.route('/api/status', methods=['GET'])
def get_status():
    """Return current indexer state (useful on page reload)."""
    if indexer.is_ready:
        return jsonify({
            'indexed' : True,
            'filename': indexer.filename,
            'pages'   : indexer.total_pages,
            'chunks'  : len(indexer.chunks),
        })
    return jsonify({'indexed': False})


# ─────────────────────────────────────────────────────────────────────────────
# Entry point
# ─────────────────────────────────────────────────────────────────────────────

if __name__ == '__main__':
    app.run(debug=True, port=5000)
