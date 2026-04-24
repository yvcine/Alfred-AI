// frontend/js/chat.js
// Pipeline vocal : MediaRecorder → Whisper (backend) → texte → Gemini → TTS

/* ── Sidebar ─────────────────────────── */
(function() {
    var sidebar = document.getElementById('sidebar');
    if (localStorage.getItem('sidebar-open') === 'true') {
        sidebar.classList.add('is-open');
        document.body.classList.add('sidebar-open');
    }
    var user = null;
    try { user = JSON.parse(localStorage.getItem('alfred_user')); } catch(e) {}
    if (user) {
        var n = user.prenom || user.username || '';
        var nameEl = document.getElementById('sidebar-username');
        var avEl   = document.getElementById('sidebar-avatar');
        if (nameEl) nameEl.textContent = n || 'Mon compte';
        if (avEl) {
            if (user.avatar) {
                avEl.innerHTML = `<img src="${user.avatar}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" />`;
            } else if (n) {
                avEl.textContent = n.slice(0, 2).toUpperCase();
            }
        }
    }
})();

function toggleSidebar() {
    var sidebar = document.getElementById('sidebar');
    var open = sidebar.classList.toggle('is-open');
    document.body.classList.toggle('sidebar-open', open);
    localStorage.setItem('sidebar-open', open);
}

let isListening   = false;
let mediaRecorder = null;
let audioChunks   = [];
let ttsEnabled    = true;
let voicesLoaded  = [];
let currentLang   = { tts: "fr-FR", backend: "francais" };

// Map langue backend → codes BCP-47
const LANG_MAP = {
    "francais": { tts: "fr-FR", backend: "francais" },
    "anglais":  { tts: "en-US", backend: "anglais"  },
    "arabe":    { tts: "ar-SA", backend: "arabe"    },
};

// ═══════════════════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════════════════

async function init() {
    const user = await checkAuth();
    await loadUserLang();
    loadHistory();
    setupTTS();
    setupTTSToggle();

    // Mettre à jour la sidebar avec les vraies données
    const n = user.prenom || user.username || '';
    const nameEl = document.getElementById('sidebar-username');
    const avEl   = document.getElementById('sidebar-avatar');
    if (nameEl) nameEl.textContent = n || 'Mon compte';
    if (avEl) {
        if (user.avatar) {
            avEl.innerHTML = `<img src="${user.avatar}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" />`;
        } else if (n) {
            avEl.textContent = n.slice(0, 2).toUpperCase();
        }
    }

    const input = document.getElementById("chat-input");

    // Shift+Enter = nouvelle ligne, Enter seul = envoyer
    input.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });

    // Auto-resize
    input.addEventListener("input", () => {
        input.style.height = "auto";
        input.style.height = input.scrollHeight + "px";
    });
}

// ═══════════════════════════════════════════════════════════
// LANGUE DYNAMIQUE
// ═══════════════════════════════════════════════════════════

async function loadUserLang() {
    try {
        const user   = await API.get("/api/profile");
        const langue = (user.langue || "francais").toLowerCase().trim();

        const mapping = {
            "français": "francais", "french": "francais", "fr": "francais",
            "anglais":  "anglais",  "english": "anglais", "en": "anglais",
            "arabe":    "arabe",    "arabic":  "arabe",   "ar": "arabe",
        };
        const normalized = mapping[langue] || langue;
        currentLang = LANG_MAP[normalized] || LANG_MAP["francais"];
        console.log("🌐 Langue chargée :", currentLang);
    } catch (e) {
        console.warn("Impossible de charger la langue du profil, fr-FR par défaut.", e);
        currentLang = LANG_MAP["francais"];
    }
}

// ═══════════════════════════════════════════════════════════
// HISTORIQUE
// ═══════════════════════════════════════════════════════════

async function loadHistory() {
    const history = await API.get("/api/chat/history");
    if (!Array.isArray(history) || history.length === 0) return;
    history.forEach(doc => {
        addMessage(doc.message,  "user",   false);
        addMessage(doc.response, "alfred", false);
    });
}

// ═══════════════════════════════════════════════════════════
// ENVOYER MESSAGE
// ═══════════════════════════════════════════════════════════

async function sendMessage() {
    const input   = document.getElementById("chat-input");
    const message = input.value.trim();
    if (!message) return;

    input.value = "";
    input.style.height = "auto";
    addMessage(message, "user");
    showTyping();

    const { status, data } = await API.post("/api/chat", { message });
    removeTyping();

    if (status === 200) {
        addMessage(data.response, "alfred", true);
    } else {
        addMessage("❌ Une erreur est survenue.", "alfred", false);
    }
}

function sendQuick(message) {
    document.getElementById("chat-input").value = message;
    sendMessage();
}

// ═══════════════════════════════════════════════════════════
// MARKDOWN + TEXTE PROPRE
// ═══════════════════════════════════════════════════════════

function parseMarkdown(text) {
    return text
        .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
        .replace(/\*(.*?)\*/g,     "<em>$1</em>")
        .replace(/\n/g, "<br>");
}

function plainTextForTTS(text) {
    return text
        .replace(/\*\*(.*?)\*\*/g, "$1")
        .replace(/\*(.*?)\*/g,     "$1")
        .replace(/<[^>]*>/g, "")
        .replace(/[\u{1F300}-\u{1FFFF}]/gu, "")
        .replace(/[✅❌📋📅📝📄🦇💬🏠👤📁🚪💡🔴🟠🟡⏳⚠️🔑⏱️😕]/g, "")
        .trim();
}

// ═══════════════════════════════════════════════════════════
// TTS — ElevenLabs (via backend) avec fallback Web Speech API
// ═══════════════════════════════════════════════════════════

let currentAudio = null; // Audio ElevenLabs en cours

function setupTTS() {
    // Précharger les voix Web Speech API pour le fallback
    if ("speechSynthesis" in window) {
        const load = () => { voicesLoaded = window.speechSynthesis.getVoices(); };
        load();
        window.speechSynthesis.addEventListener("voiceschanged", load);
    }
}

async function speak(text) {
    if (!ttsEnabled) return;

    const clean = plainTextForTTS(text);
    if (!clean) return;

    // Arrêter l'audio précédent
    if (currentAudio) {
        currentAudio.pause();
        currentAudio = null;
    }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();

    try {
        const res = await fetch("/api/speech/synthesize", {
            method:      "POST",
            headers:     { "Content-Type": "application/json" },
            credentials: "include",
            body:        JSON.stringify({
                texte:  clean,
                langue: currentLang.backend || "francais",
            }),
        });

        const data = await res.json();

        if (data.audio_base64) {
            // ✅ ElevenLabs — jouer l'audio MP3
            const audioBlob = base64ToBlob(data.audio_base64, "audio/mpeg");
            const audioUrl  = URL.createObjectURL(audioBlob);
            currentAudio    = new Audio(audioUrl);
            currentAudio.play();
            currentAudio.onended = () => { URL.revokeObjectURL(audioUrl); currentAudio = null; };
        } else if (data.fallback && data.texte) {
            // ⚠️ Fallback Web Speech API
            fallbackSpeak(data.texte, data.langue || "fr");
        }
    } catch (err) {
        console.warn("Erreur TTS backend, fallback Web Speech API :", err);
        fallbackSpeak(clean, currentLang.tts || "fr-FR");
    }
}

function fallbackSpeak(text, lang) {
    if (!("speechSynthesis" in window)) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang  = lang;
    utterance.rate  = 1.05;
    window.speechSynthesis.speak(utterance);
}

function base64ToBlob(base64, mimeType) {
    const bytes  = atob(base64);
    const buffer = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) buffer[i] = bytes.charCodeAt(i);
    return new Blob([buffer], { type: mimeType });
}

function toggleTTS() {
    ttsEnabled = !ttsEnabled;
    document.getElementById('tts-icon-on').style.display  = ttsEnabled ? '' : 'none';
    document.getElementById('tts-icon-off').style.display = ttsEnabled ? 'none' : '';
    const btn = document.getElementById('btn-tts-header');
    btn.classList.toggle('tts-active', ttsEnabled);
    if (!ttsEnabled) {
        if (currentAudio) { currentAudio.pause(); currentAudio = null; }
        if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    }
}

function setupTTSToggle() {
    // Handled via toggleTTS() called from HTML button
    const btn = document.getElementById('btn-tts-header');
    if (btn) btn.classList.add('tts-active');
}

// ═══════════════════════════════════════════════════════════
// STT — MediaRecorder → Whisper backend
// ═══════════════════════════════════════════════════════════

async function toggleVoice() {
    if (isListening) {
        stopRecording();
    } else {
        await startRecording();
    }
}

async function startRecording() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        addMessage("❌ Ton navigateur ne supporte pas l'accès au micro.", "alfred", false);
        return;
    }

    let stream;
    try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
        if (err.name === "NotAllowedError") {
            addMessage("❌ Permission micro refusée. Autorise le micro dans les réglages du navigateur.", "alfred", false);
        } else {
            addMessage("❌ Impossible d'accéder au micro : " + err.message, "alfred", false);
        }
        return;
    }

    // Choisir le meilleur format supporté par le navigateur
    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
            ? "audio/webm"
            : "audio/ogg;codecs=opus";

    audioChunks   = [];
    mediaRecorder = new MediaRecorder(stream, { mimeType });

    mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunks.push(e.data);
    };

    mediaRecorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop()); // libérer le micro
        const btn    = document.getElementById("btn-mic");
        btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="16" height="16"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>`;
        btn.disabled    = true;

        await transcribeAndSend();

        btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="16" height="16"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>`;
        btn.disabled    = false;
    };

    mediaRecorder.start();
    isListening = true;

    const btn = document.getElementById("btn-mic");
    btn.classList.add("listening");
    btn.textContent = "⏹";

    console.log("🎤 Enregistrement démarré (" + mimeType + ")");
}

function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
        mediaRecorder.stop();
    }
    isListening = false;
    document.getElementById("btn-mic").classList.remove("listening");
}

async function transcribeAndSend() {
    if (audioChunks.length === 0) {
        addMessage("🔇 Aucun audio enregistré. Réessaie.", "alfred", false);
        return;
    }

    const blob     = new Blob(audioChunks, { type: mediaRecorder.mimeType });
    const formData = new FormData();
    formData.append("audio",  blob, "audio.webm");
    formData.append("langue", currentLang.backend || "francais");

    let result;
    try {
        const res = await fetch("/api/speech/transcribe", {
            method:      "POST",
            body:        formData,
            credentials: "include",
        });
        result = await res.json();
    } catch (err) {
        addMessage("❌ Erreur de connexion au serveur vocal : " + err.message, "alfred", false);
        return;
    }

    if (result.error) {
        addMessage("❌ Transcription échouée : " + result.error, "alfred", false);
        return;
    }

    const texte = result.texte?.trim();
    if (!texte) {
        addMessage("🔇 Aucune parole détectée. Réessaie.", "alfred", false);
        return;
    }

    console.log("🎤 Transcrit (" + result.modele + ") :", texte);

    // Injecter dans l'input et envoyer automatiquement
    document.getElementById("chat-input").value = texte;
    await sendMessage();
}

// ═══════════════════════════════════════════════════════════
// MESSAGES
// ═══════════════════════════════════════════════════════════

function getAlfredAvatarHTML() {
    return `<img src="/alfred-logo.png" alt="Alfred" />`;
}

function getUserAvatarHTML() {
    try {
        const user = JSON.parse(localStorage.getItem("alfred_user") || "{}");
        if (user.avatar) {
            return `<img src="${user.avatar}" alt="Moi" />`;
        }
        const prenom = user.prenom || user.username || "?";
        return prenom.slice(0, 2).toUpperCase();
    } catch(e) {
        return "?";
    }
}

function addMessage(text, sender, doSpeak = false) {
    const container = document.getElementById("chat-messages");
    const div       = document.createElement("div");
    div.className   = `message ${sender}`;

    const formattedText = sender === "alfred" ? parseMarkdown(text) : escHtml(text);

    const avatarHTML = sender === "alfred" ? getAlfredAvatarHTML() : getUserAvatarHTML();

    const now     = new Date();
    const timeStr = now.toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' });

    div.innerHTML = `
        <div class="message-avatar">${avatarHTML}</div>
        <div class="message-body">
            <div class="message-bubble">${formattedText}</div>
        </div>
    `;

    container.appendChild(div);
    container.scrollTop = container.scrollHeight;

    if (sender === "alfred" && doSpeak) speak(text);
}

function escHtml(str) {
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function showTyping() {
    const container = document.getElementById("chat-messages");
    const div       = document.createElement("div");
    div.className   = "message alfred typing";
    div.id          = "typing-indicator";
    div.innerHTML   = `
        <div class="message-avatar"><img src="/alfred-logo.png" alt="Alfred" /></div>
        <div class="message-bubble">
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
        </div>
    `;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
}

function removeTyping() {
    const typing = document.getElementById("typing-indicator");
    if (typing) typing.remove();
}

// ═══════════════════════════════════════════════════════════
// HISTORIQUE + LOGOUT
// ═══════════════════════════════════════════════════════════

async function clearHistory() {
    const confirmed = await showConfirmModal(
        "Effacer l'historique",
        "Êtes-vous sûr de vouloir effacer tout l'historique des conversations ? Cette action est irréversible."
    );
    if (!confirmed) return;
    
    if (currentAudio) { currentAudio.pause(); currentAudio = null; }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    await API.delete("/api/chat/clear");
    document.getElementById("chat-messages").innerHTML = "";
}

async function logout() {
    if (currentAudio) { currentAudio.pause(); currentAudio = null; }
    window.speechSynthesis.cancel();
    await API.post("/api/logout", {});
    window.location.href = "/landing.html";
}

init();