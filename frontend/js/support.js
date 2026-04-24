// frontend/js/support.js

/* ── Sidebar ── */
(function () {
    var sidebar = document.getElementById('sidebar');
    if (localStorage.getItem('sidebar-open') === 'true') {
        sidebar.classList.add('is-open');
        document.body.classList.add('sidebar-open');
    }
    var user = null;
    try { user = JSON.parse(localStorage.getItem('alfred_user')); } catch (e) {}
    if (user) {
        var n = user.prenom || user.username || '';
        var nameEl = document.getElementById('sidebar-username');
        var avEl = document.getElementById('sidebar-avatar');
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

/* ── Init ── */
async function init() {
    const user = await checkAuth();
    const n = user.prenom || user.username || '';
    const nameEl = document.getElementById('sidebar-username');
    const avEl = document.getElementById('sidebar-avatar');
    if (nameEl) nameEl.textContent = n || 'Mon compte';
    if (avEl) {
        if (user.avatar) {
            avEl.innerHTML = `<img src="${user.avatar}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" />`;
        } else if (n) {
            avEl.textContent = n.slice(0, 2).toUpperCase();
        }
    }
    await loadSystemStatus();
}

/* ── État du système ── */
async function loadSystemStatus() {
    let data = null;
    try {
        const res = await fetch('/api/support/status', { credentials: 'include' });
        data = await res.json();
    } catch (e) {
        data = null;
    }

    const grid = document.getElementById('status-grid');
    const badge = document.getElementById('status-dot');
    const label = document.getElementById('status-label');

    if (!data) {
        grid.innerHTML = '<p style="color:var(--text-muted);font-size:14px;">Impossible de contacter le serveur.</p>';
        badge.className = 'status-dot err';
        label.textContent = 'Hors ligne';
        return;
    }

    const services = [
        {
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="18" height="18"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>',
            iconClass: 'purple',
            name: 'Alfred AI (Flask)',
            val: `Port ${data.port || 8080}`,
            ok: data.flask === true
        },
        {
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="18" height="18"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>',
            iconClass: 'green',
            name: 'MongoDB',
            val: data.mongo_db || 'alfred_ai_v1',
            ok: data.mongo === true
        },
        {
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="18" height="18"><circle cx="12" cy="12" r="10"/><path d="M12 8v4l3 3"/></svg>',
            iconClass: 'cyan',
            name: 'Gemini Flash',
            val: data.gemini_model || 'gemini-2.0-flash',
            ok: data.gemini === true
        },
        {
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="18" height="18"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>',
            iconClass: 'orange',
            name: 'Clé API Gemini',
            val: data.gemini_key_set ? 'Configurée' : 'Manquante',
            ok: data.gemini_key_set === true
        },
        {
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="18" height="18"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>',
            iconClass: 'purple',
            name: 'ElevenLabs TTS',
            val: data.elevenlabs_model || 'eleven_multilingual_v2',
            ok: data.elevenlabs === true
        },
        {
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="18" height="18"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>',
            iconClass: 'orange',
            name: 'Clé API ElevenLabs',
            val: data.elevenlabs_key_set ? 'Configurée' : 'Manquante',
            ok: data.elevenlabs_key_set === true
        },
    ];

    grid.innerHTML = services.map(s => `
        <div class="status-card">
            <div class="status-card-icon ${s.iconClass}">${s.icon}</div>
            <div class="status-card-info">
                <div class="status-card-name">${s.name}</div>
                <div class="status-card-val">${s.val}</div>
            </div>
            <span class="status-pill ${s.ok ? 'ok' : 'err'}">${s.ok ? 'En ligne' : 'Erreur'}</span>
        </div>
    `).join('');

    const allOk = services.every(s => s.ok);
    const anyErr = services.some(s => !s.ok);
    badge.className = 'status-dot ' + (allOk ? 'ok' : anyErr ? 'err' : 'warn');
    label.textContent = allOk ? 'Tous les services opérationnels' : 'Problème détecté';
}

/* ── FAQ accordion ── */
function toggleFaq(btn) {
    const item = btn.closest('.faq-item');
    const isOpen = item.classList.contains('open');
    document.querySelectorAll('.faq-item.open').forEach(el => el.classList.remove('open'));
    if (!isOpen) item.classList.add('open');
}

/* ── Page load ── */
document.addEventListener('DOMContentLoaded', init);