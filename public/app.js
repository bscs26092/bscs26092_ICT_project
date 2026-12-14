(() => {
  "use strict";

  const chatContainer = document.getElementById("chat-container");
  const chatMessages = document.getElementById("chat");
  const emptyState = document.getElementById("empty-state");
  const chatForm = document.getElementById("chat-form");
  const input = document.getElementById("input");
  const sendBtn = document.getElementById("send");
  const newChatBtn = document.getElementById("new-chat-btn");
  const themeToggleBtn = document.getElementById("theme-toggle");
  const statusPill = document.getElementById("status-pill");
  const statusText = document.getElementById("status-text");
  const sessionIndicator = document.getElementById("session-indicator");
  const promptChips = document.querySelectorAll(".prompt-chip");

  let sessionId = createSessionId();
  let isSending = false;

  function createSessionId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return "session-" + Date.now() + "-" + Math.random().toString(16).slice(2);
  }

  function updateSessionIndicator() {
    sessionIndicator.textContent = "Session " + sessionId.slice(0, 8);
  }

  function initTheme() {
    const savedTheme = localStorage.getItem("pdf-chatbot-theme");
    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = savedTheme || (prefersDark ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", theme);
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme") || "light";
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("pdf-chatbot-theme", next);
  }

  function setThinkingState(thinking) {
    isSending = thinking;
    sendBtn.disabled = thinking;
    statusPill.classList.toggle("is-thinking", thinking);
    statusText.textContent = thinking ? "Thinking..." : "Ready";
  }

  function formatTime(date = new Date()) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function scrollToBottom() {
    chatContainer.scrollTop = chatContainer.scrollHeight;
  }

  function autoResizeInput() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 140) + "px";
  }

  function createBotAvatarSvg() {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");

    const paths = [
      "M12 8V4H8",
      "M4 8h16v12H4z",
      "M2 14h2",
      "M20 14h2",
      "M15 13v2",
      "M9 13v2"
    ];
    for (const d of paths) {
      const path = document.createElementNS(svgNS, "path");
      path.setAttribute("d", d);
      svg.appendChild(path);
    }
    return svg;
  }

  function appendInlineFormatted(parent, text) {
    const tokenPattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
    let lastIndex = 0;
    let match;

    while ((match = tokenPattern.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }

      const token = match[0];
      if (token.startsWith("**") && token.endsWith("**")) {
        const strong = document.createElement("strong");
        strong.textContent = token.slice(2, -2);
        parent.appendChild(strong);
      } else if (token.startsWith("`") && token.endsWith("`")) {
        const code = document.createElement("code");
        code.textContent = token.slice(1, -1);
        parent.appendChild(code);
      }

      lastIndex = tokenPattern.lastIndex;
    }

    if (lastIndex < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
  }

  function renderFormattedText(container, text) {
    container.textContent = "";
    const lines = text.replace(/\r\n/g, "\n").split("\n");
    let listEl = null;
    let listType = null;
    let paragraphLines = [];

    function flushParagraph() {
      if (paragraphLines.length === 0) return;
      const p = document.createElement("p");
      paragraphLines.forEach((line, idx) => {
        if (idx > 0) p.appendChild(document.createElement("br"));
        appendInlineFormatted(p, line);
      });
      container.appendChild(p);
      paragraphLines = [];
    }

    function flushList() {
      if (!listEl) return;
      container.appendChild(listEl);
      listEl = null;
      listType = null;
    }

    for (const rawLine of lines) {
      const line = rawLine.trim();
      const bulletMatch = line.match(/^[-*]\s+(.+)$/);
      const numberedMatch = line.match(/^\d+\.\s+(.+)$/);

      if (!line) {
        flushParagraph();
        flushList();
        continue;
      }

      if (bulletMatch) {
        flushParagraph();
        if (listType !== "ul") {
          flushList();
          listEl = document.createElement("ul");
          listType = "ul";
        }
        const li = document.createElement("li");
        appendInlineFormatted(li, bulletMatch[1]);
        listEl.appendChild(li);
      } else if (numberedMatch) {
        flushParagraph();
        if (listType !== "ol") {
          flushList();
          listEl = document.createElement("ol");
          listType = "ol";
        }
        const li = document.createElement("li");
        appendInlineFormatted(li, numberedMatch[1]);
        listEl.appendChild(li);
      } else {
        flushList();
        paragraphLines.push(rawLine);
      }
    }

    flushParagraph();
    flushList();

    if (!container.hasChildNodes()) {
      container.textContent = text;
    }
  }

  function createCopyButton(getText) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "copy-btn";
    btn.textContent = "Copy";

    btn.addEventListener("click", async () => {
      const textToCopy = getText();
      if (!textToCopy) return;
      try {
        await navigator.clipboard.writeText(textToCopy);
        btn.textContent = "Copied!";
        setTimeout(() => {
          btn.textContent = "Copy";
        }, 1500);
      } catch {
        btn.textContent = "Failed";
        setTimeout(() => {
          btn.textContent = "Copy";
        }, 1500);
      }
    });

    return btn;
  }

  function addMessage(text, who, options = {}) {
    emptyState.classList.add("hidden");

    const row = document.createElement("div");
    row.className = "message-row " + who;

    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.setAttribute("aria-hidden", "true");
    if (who === "user") {
      avatar.textContent = "You";
    } else {
      avatar.appendChild(createBotAvatarSvg());
    }

    const wrap = document.createElement("div");
    wrap.className = "message-wrap";

    const bubble = document.createElement("div");
    bubble.className = "bubble";

    let rawText = text;

    if (options.isLoading) {
      const dots = document.createElement("div");
      dots.className = "typing-dots";
      dots.setAttribute("aria-label", "Assistant is thinking");
      for (let i = 0; i < 3; i++) {
        dots.appendChild(document.createElement("span"));
      }
      bubble.appendChild(dots);
    } else if (who === "bot") {
      renderFormattedText(bubble, text);
    } else {
      bubble.textContent = text;
    }

    const meta = document.createElement("div");
    meta.className = "message-meta";

    const timeSpan = document.createElement("span");
    timeSpan.textContent = formatTime();
    meta.appendChild(timeSpan);

    let copyBtn = null;
    if (who === "bot") {
      copyBtn = createCopyButton(() => rawText);
      if (options.isLoading) copyBtn.hidden = true;
      meta.appendChild(copyBtn);
    }

    wrap.appendChild(bubble);
    wrap.appendChild(meta);

    row.appendChild(avatar);
    row.appendChild(wrap);
    chatMessages.appendChild(row);
    scrollToBottom();

    return {
      setReply(newText, isError = false) {
        rawText = newText;
        row.classList.toggle("is-error", isError);
        renderFormattedText(bubble, newText);
        if (copyBtn) copyBtn.hidden = isError;
        scrollToBottom();
      }
    };
  }

  async function sendMessage(textOverride) {
    if (isSending) return;

    const message = (typeof textOverride === "string" ? textOverride : input.value).trim();
    if (!message) return;

    addMessage(message, "user");
    if (typeof textOverride !== "string") {
      input.value = "";
      autoResizeInput();
    }

    setThinkingState(true);
    const botMessage = addMessage("", "bot", { isLoading: true });

    try {
      const response = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: message, session_id: sessionId })
      });

      if (!response.ok) {
        throw new Error("Server error " + response.status);
      }

      const data = await response.json();
      botMessage.setReply(data.answer || "No answer received.");
    } catch (error) {
      botMessage.setReply("Error: " + error.message, true);
    } finally {
      setThinkingState(false);
      input.focus();
    }
  }

  function resetChat() {
    if (isSending) return;
    sessionId = createSessionId();
    updateSessionIndicator();
    chatMessages.textContent = "";
    emptyState.classList.remove("hidden");
    input.value = "";
    autoResizeInput();
    input.focus();
  }

  chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    sendMessage();
  });

  input.addEventListener("input", autoResizeInput);

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  promptChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const prompt = chip.getAttribute("data-prompt");
      if (prompt) sendMessage(prompt);
    });
  });

  newChatBtn.addEventListener("click", resetChat);
  themeToggleBtn.addEventListener("click", toggleTheme);

  initTheme();
  updateSessionIndicator();
  input.focus();
})();
