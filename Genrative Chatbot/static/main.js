// ==========================================================================
// STATE MANAGEMENT & LOCAL STORAGE PURGE
// ==========================================================================
// Programmatic purge of old multi-chat configurations to start fresh
localStorage.removeItem("gemini_conversations");
localStorage.removeItem("gemini_active_chat_id");
localStorage.removeItem("gemini_settings");

// Simple single-chat messages state
let messages = JSON.parse(localStorage.getItem("gemini_simple_messages")) || [];

// Server configuration state
let serverConfigured = false;

// DOM Elements
const connectionStatus = document.getElementById("connectionStatus");
const toggleThemeBtn = document.getElementById("toggleThemeBtn");
const clearChatBtn = document.getElementById("clearChatBtn");

const messagesContainer = document.getElementById("messagesContainer");
const welcomeScreen = document.getElementById("welcomeScreen");
const chatInputForm = document.getElementById("chatInputForm");
const userInput = document.getElementById("userInput");
const sendBtn = document.getElementById("sendBtn");
const toastContainer = document.getElementById("toastContainer");

// ==========================================================================
// INITIALIZATION
// ==========================================================================
document.addEventListener("DOMContentLoaded", () => {
    // Initial theme check
    const isLightTheme = localStorage.getItem("light_theme") === "true";
    if (isLightTheme) {
        document.body.classList.add("light-theme");
        updateThemeIcon(true);
    }

    // Refresh icons
    lucide.createIcons();

    // Check Server Connection
    checkServerConfig();

    // Render Conversation Messages
    renderMessages();

    // Event Listeners Setup
    setupEventListeners();
});

// ==========================================================================
// SERVER CONNECTIVITY HANDSHAKE
// ==========================================================================
async function checkServerConfig() {
    try {
        const response = await fetch("/api/config");
        if (!response.ok) throw new Error("Could not contact backend config endpoint.");
        const data = await response.json();
        
        const indicator = connectionStatus.querySelector(".status-indicator");
        const statusText = connectionStatus.querySelector(".status-text");

        if (data.hasApiKey) {
            serverConfigured = true;
            indicator.className = "status-indicator success";
            statusText.textContent = "Ready";
        } else {
            serverConfigured = false;
            indicator.className = "status-indicator warning";
            statusText.textContent = "No API Key";
            showToast("Server has no API key configured. Provide one in the .env file.", "warning");
        }
    } catch (error) {
        console.error("Config check error:", error);
        const indicator = connectionStatus.querySelector(".status-indicator");
        const statusText = connectionStatus.querySelector(".status-text");
        indicator.className = "status-indicator danger";
        statusText.textContent = "Offline";
        showToast("Cannot connect to local Flask server.", "error");
    }
}

// ==========================================================================
// CUSTOM MARKDOWN & FORMATTING PARSER
// ==========================================================================
function formatMarkdown(text) {
    if (!text) return "";
    
    // Escape standard tags for safety, keep code tags
    let html = text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    // Code Blocks: ```lang\ncode\n```
    const codeBlockRegex = /```(\w*)\n([\s\S]*?)```/g;
    let codeBlocks = [];
    html = html.replace(codeBlockRegex, (match, lang, code) => {
        const id = 'code-block-' + Math.random().toString(36).substr(2, 9);
        codeBlocks.push({ id, lang: lang || 'code', code: code.trim() });
        return `__CODE_BLOCK_PLACEHOLDER_${id}__`;
    });

    // Bold: **text**
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

    // Italics: *text* or _text_
    html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    html = html.replace(/_([^_]+)_/g, '<em>$1</em>');

    // Inline Code: `code`
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

    // Blockquotes: > text
    html = html.replace(/^\s*&gt;\s+(.+)$/gm, '<blockquote>$1</blockquote>');

    // Lists: - text or * text
    html = html.replace(/^\s*[-*]\s+(.+)$/gm, '<li>$1</li>');
    // Wrap lists in ul
    html = html.replace(/(<li>.*<\/li>)+/gs, '<ul>$&</ul>');

    // Ordered Lists: 1. text
    html = html.replace(/^\s*\d+\.\s+(.+)$/gm, '<li>$1</li>');
    // Wrap ordered lists in ol
    html = html.replace(/(<li>.*<\/li>)+/gs, '<ol>$&</ol>');

    // Paragraph breaks
    html = html.split('\n').map(line => {
        if (line.trim().startsWith('<ul') || line.trim().startsWith('</ul') ||
            line.trim().startsWith('<ol') || line.trim().startsWith('</ol') ||
            line.trim().startsWith('<li') || line.trim().startsWith('</li') ||
            line.trim().startsWith('<blockquote') || line.trim().startsWith('</blockquote')) {
            return line;
        }
        return line ? `${line}<br>` : '<div class="space-br"></div>';
    }).join('\n');

    // Clean syntax duplicate breaks
    html = html.replace(/(<br>)+<\/ul>/g, '</ul>');
    html = html.replace(/(<br>)+<\/ol>/g, '</ol>');

    // Restore Code Blocks
    codeBlocks.forEach(block => {
        const container = `
            <div class="code-container">
                <div class="code-header">
                    <span>${block.lang.toUpperCase()}</span>
                    <button class="copy-code-btn" onclick="copyCodeText('${block.id}')">
                        <i data-lucide="clipboard" style="width:12px;height:12px;"></i>
                        <span>Copy</span>
                    </button>
                </div>
                <pre><code id="${block.id}">${block.code}</code></pre>
            </div>
        `;
        html = html.replace(`__CODE_BLOCK_PLACEHOLDER_${block.id}__`, container);
    });

    return html;
}

// Global copy-code functionality
window.copyCodeText = (codeId) => {
    const codeElement = document.getElementById(codeId);
    if (!codeElement) return;
    
    const textToCopy = codeElement.textContent;
    navigator.clipboard.writeText(textToCopy).then(() => {
        showToast("Code copied to clipboard!", "success");
    }).catch(err => {
        showToast("Failed to copy code.", "error");
    });
};

// ==========================================================================
// CHAT RENDERING & STORAGE
// ==========================================================================
function saveToStorage() {
    localStorage.setItem("gemini_simple_messages", JSON.stringify(messages));
}

function renderMessages() {
    // Remove all message bubbles, keeping only the welcome screen element
    const messageBubbles = messagesContainer.querySelectorAll(".message");
    messageBubbles.forEach(msg => msg.remove());
    
    if (messages.length === 0) {
        welcomeScreen.style.display = "flex";
        return;
    }

    welcomeScreen.style.display = "none";

    messages.forEach(msg => {
        appendMessageElement(msg.role, msg.parts[0].text);
    });

    scrollToBottom();
}

function appendMessageElement(role, text, isPending = false) {
    const msgDiv = document.createElement("div");
    msgDiv.className = `message ${role}`;
    
    const avatarContent = role === "user" ? `<i data-lucide="user"></i>` : `<i data-lucide="sparkles"></i>`;

    let contentHTML = "";
    if (isPending) {
        contentHTML = `
            <div class="typing-indicator">
                <span class="typing-dot"></span>
                <span class="typing-dot"></span>
                <span class="typing-dot"></span>
            </div>
        `;
    } else {
        contentHTML = formatMarkdown(text);
    }

    msgDiv.innerHTML = `
        <div class="avatar">${avatarContent}</div>
        <div class="message-body">${contentHTML}</div>
    `;

    if (role === "error") {
        msgDiv.className = "message model error-message";
        msgDiv.querySelector(".avatar").innerHTML = `<i data-lucide="alert-circle"></i>`;
    }

    messagesContainer.appendChild(msgDiv);
    lucide.createIcons();
    scrollToBottom();
    return msgDiv;
}

function scrollToBottom() {
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// ==========================================================================
// CHAT FORM SUBMISSION
// ==========================================================================
async function handleSendMessage(text) {
    if (!text.trim()) return;

    welcomeScreen.style.display = "none";

    // 1. Add user message
    const userMsg = { role: "user", parts: [{ text: text }] };
    messages.push(userMsg);
    saveToStorage();
    appendMessageElement("user", text);

    // Reset and disable input
    userInput.value = "";
    userInput.style.height = "auto";
    userInput.disabled = true;
    sendBtn.disabled = true;

    // 2. Add loading animation bubble
    const loadingBubble = appendMessageElement("model", "", true);

    try {
        // Construct API request (restricting backend context)
        const requestData = {
            message: text,
            history: messages.slice(0, -1), // Send previous messages for dialogue tracking
            settings: {
                model: "gemini-2.5-flash-lite",
                temperature: 0.7
            }
        };

        const response = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(requestData)
        });

        loadingBubble.remove();

        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.error || `Server responded with code ${response.status}`);
        }

        const data = await response.json();
        
        // 3. Add model reply
        const modelReply = { role: "model", parts: [{ text: data.response }] };
        messages.push(modelReply);
        saveToStorage();
        
        appendMessageElement("model", data.response);

    } catch (error) {
        console.error("API error:", error);
        loadingBubble.remove();
        appendMessageElement("error", `Error: ${error.message}`);
    } finally {
        userInput.disabled = false;
        sendBtn.disabled = false;
        userInput.focus();
    }
}

function clearActiveConversation() {
    if (messages.length === 0) return;
    
    if (confirm("Are you sure you want to clear this conversation?")) {
        messages = [];
        saveToStorage();
        renderMessages();
        showToast("Conversation cleared", "success");
    }
}

// ==========================================================================
// TOAST NOTIFICATIONS
// ==========================================================================
function showToast(message, type = "success") {
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    
    let icon = "check-circle";
    if (type === "warning") icon = "alert-triangle";
    if (type === "error") icon = "alert-circle";

    toast.innerHTML = `
        <i data-lucide="${icon}"></i>
        <span>${message}</span>
    `;

    toastContainer.appendChild(toast);
    lucide.createIcons();

    setTimeout(() => {
        toast.style.opacity = "0";
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

// ==========================================================================
// EVENT BINDINGS
// ==========================================================================
function setupEventListeners() {
    // Clear Chat trigger
    clearChatBtn.addEventListener("click", clearActiveConversation);

    // Dynamic sizing textarea
    userInput.addEventListener("input", () => {
        userInput.style.height = "auto";
        userInput.style.height = userInput.scrollHeight + "px";
    });

    // Form submit triggers
    chatInputForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const text = userInput.value;
        handleSendMessage(text);
    });

    userInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            chatInputForm.dispatchEvent(new Event("submit"));
        }
    });

    // Theme Switch trigger
    toggleThemeBtn.addEventListener("click", () => {
        const isLight = document.body.classList.toggle("light-theme");
        localStorage.setItem("light_theme", isLight);
        updateThemeIcon(isLight);
        showToast(`${isLight ? 'Light' : 'Dark'} theme applied`, "success");
    });

    // Suggestion Cards trigger
    const suggestionCards = document.querySelectorAll(".suggestion-card");
    suggestionCards.forEach(card => {
        card.addEventListener("click", () => {
            const prompt = card.dataset.prompt;
            userInput.value = prompt;
            userInput.style.height = "auto";
            userInput.style.height = userInput.scrollHeight + "px";
            userInput.focus();
        });
    });
}

function updateThemeIcon(isLight) {
    const iconName = isLight ? "moon" : "sun";
    toggleThemeBtn.innerHTML = `<i data-lucide="${iconName}"></i>`;
    toggleThemeBtn.setAttribute("title", isLight ? "Toggle Dark Theme" : "Toggle Light Theme");
    lucide.createIcons();
}
