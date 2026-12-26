(function () {
    "use strict";
    const launcher = document.getElementById("dsAiLauncher");
    const panel = document.getElementById("dsAiPanel");
    const closeButton = document.getElementById("dsAiClose");
    const clearButton = document.getElementById("dsAiClear");
    const form = document.getElementById("dsAiForm");
    const input = document.getElementById("dsAiInput");
    const sendButton = document.getElementById("dsAiSend");
    const messagesBox = document.getElementById("dsAiMessages");
    const suggestions = document.getElementById("dsAiSuggestions");
    if (!launcher || !panel || !form || !input || !sendButton || !messagesBox) return;

    const STORAGE_KEY = "dreamstay_ai_chat_v1";
    const chatUrl = "/ai-assistant/chat/";
    const WELCOME_TEXT = "Hello! Welcome to DreamStay Hotel & Resort. Ask me about rooms, prices, bookings, payments, airport van service, or food ordering!";
    let conversation = [];
    let isSending = false;

    function loadHistory() {
        try {
            const raw = sessionStorage.getItem(STORAGE_KEY);
            if (!raw) return;
            const saved = JSON.parse(raw);
            if (!Array.isArray(saved) || !saved.length) return;
            conversation = saved.slice(-20).filter(function (m) {
                return m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string";
            });
            if (conversation.length) {
                panel.classList.add("ds-ai-has-chat");
                conversation.forEach(function (m) {
                    addMessage(m.content, m.role === "user" ? "user" : "assistant");
                });
            }
        } catch (err) {
            conversation = [];
        }
    }

    function saveHistory() {
        try {
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify(conversation.slice(-20)));
        } catch (err) {
            // Ignore storage quota errors
        }
    }

    function autoResize() {
        input.style.height = "auto";
        const nextHeight = Math.min(Math.max(input.scrollHeight, 52), 128);
        input.style.height = nextHeight + "px";
    }

    function scrollToBottom() {
        messagesBox.scrollTop = messagesBox.scrollHeight;
    }

    function toggleChat(open) {
        panel.classList.toggle("ds-ai-open", open);
        panel.setAttribute("aria-hidden", String(!open));
        launcher.setAttribute("aria-expanded", String(open));
        const label = launcher.querySelector("span");
        if (label) label.textContent = open ? "Close Help" : "Need Help?";
        if (open) {
            scrollToBottom();
            setTimeout(function () { input.focus(); }, 60);
        }
    }

    function addMessage(text, who, extraClass) {
        const bubble = document.createElement("div");
        bubble.className = "ds-ai-message " + (who === "user" ? "ds-ai-user" : "ds-ai-bot") + (extraClass ? " " + extraClass : "");
        if (who !== "user") {
            const label = document.createElement("span");
            label.className = "ds-ai-message-label";
            label.textContent = "DREAMSTAY AI";
            bubble.appendChild(label);
        }
        const paragraph = document.createElement("p");
        paragraph.textContent = text;
        bubble.appendChild(paragraph);
        messagesBox.appendChild(bubble);
        scrollToBottom();
        return bubble;
    }

    function addTypingIndicator() {
        const bubble = document.createElement("div");
        bubble.className = "ds-ai-message ds-ai-bot ds-ai-typing";
        const dots = document.createElement("span");
        dots.className = "ds-ai-dots";
        dots.innerHTML = "<span></span><span></span><span></span>";
        const label = document.createElement("span");
        label.textContent = "DreamStay AI is thinking...";
        bubble.appendChild(dots);
        bubble.appendChild(label);
        messagesBox.appendChild(bubble);
        scrollToBottom();
        return bubble;
    }

    function resetChat() {
        conversation = [];
        try { sessionStorage.removeItem(STORAGE_KEY); } catch (err) {}
        messagesBox.innerHTML = "";
        panel.classList.remove("ds-ai-has-chat");
        addMessage(WELCOME_TEXT, "assistant");
        input.value = "";
        autoResize();
        input.focus();
    }

    function getCsrfToken() {
        const tokenInput = form.querySelector("[name=csrfmiddlewaretoken]");
        if (tokenInput && tokenInput.value) return tokenInput.value;
        const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
        return match ? decodeURIComponent(match[1]) : "";
    }

    async function sendMessage(message) {
        const clean = (message || "").trim();
        if (!clean || isSending) return;

        isSending = true;
        panel.classList.add("ds-ai-has-chat");
        addMessage(clean, "user");
        conversation.push({ role: "user", content: clean });
        saveHistory();

        input.value = "";
        autoResize();
        sendButton.disabled = true;
        const typing = addTypingIndicator();

        const controller = new AbortController();
        const timeoutId = setTimeout(function () { controller.abort(); }, 22000);

        try {
            const response = await fetch(chatUrl, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-CSRFToken": getCsrfToken()
                },
                body: JSON.stringify({ messages: conversation.slice(-10) }),
                signal: controller.signal
            });
            clearTimeout(timeoutId);

            let data = null;
            try {
                data = await response.json();
            } catch (jsonErr) {
                data = null;
            }
            typing.remove();

            if (!response.ok) {
                const errReply = (data && data.reply) ? data.reply : "Sorry, something went wrong while answering your question. Please try again.";
                addMessage(errReply, "assistant", "ds-ai-error");
                return;
            }

            const reply = (data && data.reply) ? data.reply : "Sorry, I could not answer that right now. Please try again.";
            addMessage(reply, "assistant");
            conversation.push({ role: "assistant", content: reply });
            saveHistory();
        } catch (error) {
            clearTimeout(timeoutId);
            typing.remove();
            const isTimeout = error && error.name === "AbortError";
            const msg = isTimeout
                ? "The response took too long. Please try asking again or check our Contact page."
                : "I am unable to connect right now. Please check your connection and try again.";
            addMessage(msg, "assistant", "ds-ai-error");
        } finally {
            isSending = false;
            sendButton.disabled = false;
            input.focus();
        }
    }

    launcher.addEventListener("click", function () {
        toggleChat(!panel.classList.contains("ds-ai-open"));
    });
    if (closeButton) {
        closeButton.addEventListener("click", function () { toggleChat(false); });
    }
    if (clearButton) {
        clearButton.addEventListener("click", resetChat);
    }

    input.addEventListener("input", autoResize);
    input.addEventListener("keydown", function (event) {
        if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            sendMessage(input.value);
        }
    });

    form.addEventListener("submit", function (event) {
        event.preventDefault();
        sendMessage(input.value);
    });

    if (suggestions) {
        suggestions.addEventListener("click", function (event) {
            const button = event.target.closest("button[data-question]");
            if (button) sendMessage(button.dataset.question);
        });
    }

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && panel.classList.contains("ds-ai-open")) toggleChat(false);
    });

    loadHistory();
})();
