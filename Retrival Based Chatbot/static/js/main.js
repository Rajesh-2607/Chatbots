document.addEventListener('DOMContentLoaded', () => {

    // ── DOM refs ─────────────────────────────────────────────────────────────
    const dropZone       = document.getElementById('drop-zone');
    const fileInput      = document.getElementById('file-input');
    const documentInfo   = document.getElementById('document-info');
    const metaFilename   = document.getElementById('meta-filename');
    const metaPages      = document.getElementById('meta-pages');
    const metaChunks     = document.getElementById('meta-chunks');
    const topKSlider     = document.getElementById('top-k-slider');
    const topKVal        = document.getElementById('top-k-val');
    const chatHeaderTitle  = document.getElementById('chat-header-title');
    const chatHeaderStatus = document.getElementById('chat-header-status');
    const chatHistory    = document.getElementById('chat-history');
    const chatForm       = document.getElementById('chat-form');
    const queryInput     = document.getElementById('query-input');
    const sendBtn        = document.getElementById('send-btn');
    const clearChatBtn   = document.getElementById('clear-chat');
    const loaderOverlay  = document.getElementById('loader-overlay');
    const loaderText     = document.getElementById('loader-text');

    // ── App state ─────────────────────────────────────────────────────────────
    let isDocumentLoaded = false;

    // ── Toast container (created once) ────────────────────────────────────────
    const toastContainer = document.createElement('div');
    toastContainer.className = 'toast-container';
    document.body.appendChild(toastContainer);

    // ── Init ──────────────────────────────────────────────────────────────────
    checkBackendStatus();

    // ── Slider ────────────────────────────────────────────────────────────────
    topKSlider.addEventListener('input', () => {
        topKVal.textContent = topKSlider.value;
    });

    // ── Clear chat (inline confirm via toast prompt) ───────────────────────────
    clearChatBtn.addEventListener('click', () => {
        showConfirmToast('Clear the conversation?', () => {
            const welcome = chatHistory.querySelector('.welcome-message');
            chatHistory.innerHTML = '';
            if (welcome) chatHistory.appendChild(welcome);
        });
    });

    // ── Drag & Drop ───────────────────────────────────────────────────────────
    dropZone.addEventListener('dragenter', e => { e.preventDefault(); dropZone.classList.add('dragover'); });
    dropZone.addEventListener('dragover',  e => { e.preventDefault(); dropZone.classList.add('dragover'); });
    dropZone.addEventListener('dragleave', e => { e.preventDefault(); dropZone.classList.remove('dragover'); });
    dropZone.addEventListener('drop', e => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        const file = e.dataTransfer.files[0];
        if (file) handleFileUpload(file);
    });

    dropZone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
        if (fileInput.files[0]) handleFileUpload(fileInput.files[0]);
    });

    // ── Chat submit ───────────────────────────────────────────────────────────
    chatForm.addEventListener('submit', e => {
        e.preventDefault();
        const query = queryInput.value.trim();
        if (!query || !isDocumentLoaded) return;

        appendMessage('user', escapeHtml(query));
        queryInput.value = '';
        toggleChatInput(false);

        const typingEl = appendTypingIndicator();

        fetch('/api/query', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query, top_k: parseInt(topKSlider.value, 10) })
        })
        .then(res => {
            if (!res.ok) return res.json().then(e => { throw new Error(e.error || 'Server error'); });
            return res.json();
        })
        .then(data => {
            typingEl.remove();
            appendBotResponse(data);
        })
        .catch(err => {
            typingEl.remove();
            const errDiv = document.createElement('div');
            errDiv.className = 'error-msg';
            errDiv.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> ${escapeHtml(err.message)}`;
            appendMessageNode('bot', errDiv);
        })
        .finally(() => {
            toggleChatInput(true);
            queryInput.focus();
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    //  Core functions
    // ─────────────────────────────────────────────────────────────────────────

    function checkBackendStatus() {
        fetch('/api/status')
            .then(r => r.json())
            .then(d => { if (d.indexed) updateDocumentUI(d.filename, d.pages, d.chunks); })
            .catch(() => {/* silent on load */});
    }

    function handleFileUpload(file) {
        if (!file.name.toLowerCase().endsWith('.pdf')) {
            showToast('Only PDF files are supported.', 'error');
            return;
        }

        showLoader('Uploading and indexing your PDF…');

        const fd = new FormData();
        fd.append('file', file);

        fetch('/api/upload', { method: 'POST', body: fd })
        .then(res => {
            if (!res.ok) return res.json().then(e => { throw new Error(e.error || 'Upload failed'); });
            return res.json();
        })
        .then(data => {
            updateDocumentUI(data.filename, data.pages, data.chunks);
            const ok = document.createElement('span');
            ok.innerHTML = `<i class="fa-solid fa-circle-check" style="color:var(--success-color)"></i> Indexed <strong>${escapeHtml(data.filename)}</strong> — ${data.pages} pages, ${data.chunks} chunks.`;
            appendMessageNode('bot', ok);
        })
        .catch(err => showToast(err.message, 'error'))
        .finally(hideLoader);
    }

    function updateDocumentUI(filename, pages, chunks) {
        isDocumentLoaded = true;
        metaFilename.textContent = filename;
        metaPages.textContent    = pages;
        metaChunks.textContent   = chunks;
        documentInfo.classList.remove('hidden');
        chatHeaderTitle.textContent  = filename;
        chatHeaderStatus.innerHTML   =
            `<span class="status-badge success"><i class="fa-solid fa-circle-check"></i> Connected</span> &bull; ${pages} pages`;
        toggleChatInput(true);
        queryInput.placeholder = 'Ask something about this document…';
    }

    function toggleChatInput(enable) {
        queryInput.disabled = !enable;
        sendBtn.disabled    = !enable;
    }

    function showLoader(text = 'Please wait…') {
        loaderText.textContent = text;
        loaderOverlay.classList.remove('hidden');
    }
    function hideLoader() {
        loaderOverlay.classList.add('hidden');
    }

    // ── Toast system ──────────────────────────────────────────────────────────
    function showToast(message, type = 'info', duration = 4000) {
        const t = document.createElement('div');
        t.className = `toast ${type}`;
        t.textContent = message;
        toastContainer.appendChild(t);
        setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity 0.4s'; }, duration);
        setTimeout(() => t.remove(), duration + 400);
    }

    function showConfirmToast(message, onConfirm) {
        const t = document.createElement('div');
        t.className = 'toast info';
        t.style.display = 'flex';
        t.style.flexDirection = 'column';
        t.style.gap = '10px';
        t.innerHTML = `
            <span>${escapeHtml(message)}</span>
            <div style="display:flex;gap:8px;justify-content:flex-end">
                <button id="toast-cancel" style="background:transparent;border:1px solid rgba(255,255,255,0.15);color:#fff;padding:4px 12px;border-radius:6px;cursor:pointer;font-size:0.8rem;">Cancel</button>
                <button id="toast-ok" style="background:var(--primary-color);border:none;color:#fff;padding:4px 12px;border-radius:6px;cursor:pointer;font-size:0.8rem;">Confirm</button>
            </div>`;
        toastContainer.appendChild(t);
        t.querySelector('#toast-ok').addEventListener('click', () => { onConfirm(); t.remove(); });
        t.querySelector('#toast-cancel').addEventListener('click', () => t.remove());
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /** Safely escape HTML special characters. */
    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    /**
     * Highlight query keywords inside an already-escaped HTML string.
     * Matches whole words, ignoring common stopwords, sorted longest-first
     * to avoid partial matches overriding longer ones.
     */
    const FRONTEND_STOPWORDS = new Set([
        'the','and','for','are','but','not','you','with','this','that',
        'from','was','has','had','have','been','will','would','could',
        'should','into','its','they','them','their','when','where','what',
        'which','how','who','all','any','some','can','may','than','then',
        'there','here','about','after','before','more','also','just',
        'over','such','these','those','other','only'
    ]);

    function highlightKeywords(escapedText, query) {
        if (!query) return escapedText;
        const words = query.toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter(w => w.length > 2 && !FRONTEND_STOPWORDS.has(w));

        if (!words.length) return escapedText;

        // Longest words first to avoid short matches shadowing longer ones
        words.sort((a, b) => b.length - a.length);

        const pattern = new RegExp(
            `\\b(${words.map(w => w.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&')).join('|')})\\b`,
            'gi'
        );
        return escapedText.replace(pattern, m => `<span class="highlight">${m}</span>`);
    }

    // ── Message rendering ─────────────────────────────────────────────────────

    /**
     * Append a message bubble with raw HTML string content.
     * Safe to use only when content has already been through escapeHtml().
     */
    function appendMessage(role, safeHtml) {
        const content = document.createElement('div');
        content.innerHTML = safeHtml;
        return appendMessageNode(role, content);
    }

    /**
     * Append a message bubble with a pre-built DOM node as content.
     * Preferred over appendMessage when building complex bot responses
     * to avoid innerHTML string concatenation.
     */
    function appendMessageNode(role, contentNode) {
        const wrap = document.createElement('div');
        wrap.classList.add('message', role);

        const avatar = document.createElement('div');
        avatar.className = role === 'user' ? 'user-avatar' : 'bot-avatar';
        avatar.innerHTML = role === 'user'
            ? '<i class="fa-solid fa-user"></i>'
            : '<i class="fa-solid fa-robot"></i>';

        const bubble = document.createElement('div');
        bubble.className = 'message-content';

        if (contentNode instanceof Element || contentNode instanceof DocumentFragment) {
            bubble.appendChild(contentNode);
        } else {
            bubble.innerHTML = contentNode;  // string fallback
        }

        wrap.appendChild(avatar);
        wrap.appendChild(bubble);
        chatHistory.appendChild(wrap);
        scrollToBottom();
        return wrap;
    }

    function appendTypingIndicator() {
        const indicator = document.createElement('span');
        indicator.style.cssText = 'font-size:0.8rem;color:var(--text-secondary)';
        indicator.innerHTML = '<i class="fa-solid fa-magnifying-glass fa-spin"></i> Searching index…';
        return appendMessageNode('bot', indicator);
    }

    /** Build bot response using DocumentFragment — no innerHTML string concat. */
    function appendBotResponse(data) {
        const { results = [], query = '' } = data;

        const frag = document.createDocumentFragment();

        if (!results.length) {
            const p = document.createElement('p');
            p.textContent = 'No matching passages found. Try rephrasing your question.';
            const hint = document.createElement('p');
            hint.style.cssText = 'color:var(--text-muted);font-size:0.85rem;margin-top:8px';
            hint.textContent = 'Tip: use keywords that appear literally in the document.';
            frag.appendChild(p);
            frag.appendChild(hint);
            appendMessageNode('bot', frag);
            return;
        }

        // Summary line
        const summary = document.createElement('p');
        summary.innerHTML = `Top matches for: <em>${escapeHtml(query)}</em>`;
        frag.appendChild(summary);

        // Section label
        const label = document.createElement('div');
        label.className = 'sources-title';
        label.innerHTML = `<i class="fa-solid fa-list-check"></i> Extracted Passages (${results.length})`;
        frag.appendChild(label);

        // Source cards
        const grid = document.createElement('div');
        grid.className = 'sources-container';

        results.forEach(res => {
            const card = document.createElement('div');
            card.className = 'source-card';

            // Header with badges
            const header = document.createElement('div');
            header.className = 'source-header';
            const badges = document.createElement('div');
            badges.className = 'source-badges';

            const pageBadge = document.createElement('span');
            pageBadge.className = 'page-badge';
            pageBadge.innerHTML = `<i class="fa-solid fa-file-lines"></i> Page ${res.page}`;

            const scoreBadge = document.createElement('span');
            scoreBadge.className = 'score-badge';
            scoreBadge.innerHTML = `<i class="fa-solid fa-bullseye"></i> ${Math.round(res.score * 100)}% match`;

            badges.appendChild(pageBadge);
            badges.appendChild(scoreBadge);
            header.appendChild(badges);

            // Text body (highlight keywords in escaped text)
            const body = document.createElement('div');
            body.className = 'source-text';
            body.innerHTML = highlightKeywords(escapeHtml(res.text), query);

            card.appendChild(header);
            card.appendChild(body);
            grid.appendChild(card);
        });

        frag.appendChild(grid);
        appendMessageNode('bot', frag);
    }

    function scrollToBottom() {
        chatHistory.scrollTop = chatHistory.scrollHeight;
    }
});
