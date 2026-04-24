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
        if (avEl && n) avEl.textContent = n.slice(0, 2).toUpperCase();
    }
})();

function toggleSidebar() {
    var sidebar = document.getElementById('sidebar');
    var open = sidebar.classList.toggle('is-open');
    document.body.classList.toggle('sidebar-open', open);
    localStorage.setItem('sidebar-open', open);
}

/* ── Init ────────────────────────────── */
async function init() {
    const user = await checkAuth();
    const prenom = user.prenom || user.username || 'Utilisateur';

    document.getElementById('username-display').textContent = prenom;

    // Mettre à jour le nom dans la sidebar aussi
    const nameEl = document.getElementById('sidebar-username');
    const avEl   = document.getElementById('sidebar-avatar');
    if (nameEl) nameEl.textContent = prenom;
    if (avEl) {
        if (user.avatar) {
            avEl.innerHTML = `<img src="${user.avatar}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" />`;
        } else {
            avEl.textContent = prenom.slice(0, 2).toUpperCase();
        }
    }

    const now     = new Date();
    const opts    = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
    const dateStr = now.toLocaleDateString('fr-CA', opts);
    document.getElementById('date-display').textContent =
        dateStr.charAt(0).toUpperCase() + dateStr.slice(1);

    loadStats();
    loadRecentTasks();
    loadCalendarAndEvents();
    loadTransactions();
    loadRecentNotes();
    checkAlfredStatus();
}

/* ── Stats ───────────────────────────── */
async function loadStats() {
    try {
        const [tasks, events, notes, finances] = await Promise.all([
            API.get('/api/tasks'),
            API.get('/api/events'),
            API.get('/api/notes'),
            API.get('/api/finances'),
        ]);

        const todoCount = Array.isArray(tasks) ? tasks.filter(t => t.statut === 'a_faire').length : 0;
        const doneCount = Array.isArray(tasks) ? tasks.filter(t => t.statut === 'termine').length : 0;
        document.getElementById('tasks-count').textContent = todoCount;
        document.getElementById('tasks-sub').textContent   = doneCount + ' terminée' + (doneCount > 1 ? 's' : '');

        document.getElementById('events-count').textContent = Array.isArray(events) ? events.length : 0;
        document.getElementById('notes-count').textContent  = Array.isArray(notes)  ? notes.length  : 0;

        if (Array.isArray(finances) && finances.length > 0) {
            const revenus  = finances.filter(o => o.type === 'revenu').reduce((s,o) => s + o.montant, 0);
            const depenses = finances.filter(o => o.type === 'depense').reduce((s,o) => s + o.montant, 0);
            const solde    = revenus - depenses;
            const fmt = n => n.toLocaleString('fr-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 });
            const el = document.getElementById('solde-count');
            el.textContent = fmt(solde);
            el.style.color = solde >= 0 ? 'var(--green)' : 'var(--red)';
            document.getElementById('solde-sub').textContent = fmt(revenus) + ' revenus';
        } else {
            document.getElementById('solde-count').textContent = '0 $';
        }
    } catch(e) { console.error('Stats:', e); }
}

/* ── Tâches ──────────────────────────── */
async function loadRecentTasks() {
    const container = document.getElementById('recent-tasks');
    try {
        const tasks = await API.get('/api/tasks');
        if (!Array.isArray(tasks) || tasks.length === 0) {
            container.innerHTML = '<div class="list-empty">Aucune tâche.</div>'; return;
        }
        const priorityOrder = { 'haute': 0, 'high': 0, 'normale': 1, 'normal': 1, 'medium': 1, 'basse': 2, 'low': 2 };
        const statutOrder   = { 'en_cours': 0, 'a_faire': 1, 'termine': 2 };
        const sorted = [...tasks].sort((a, b) => {
            const pa = priorityOrder[a.priorite] ?? 1, pb = priorityOrder[b.priorite] ?? 1;
            if (pa !== pb) return pa - pb;
            return (statutOrder[a.statut] ?? 1) - (statutOrder[b.statut] ?? 1);
        });
        container.innerHTML = sorted.slice(0, 4).map(task => {
            const statut = task.statut || 'a_faire';
            let fillClass, badgeClass, pct;
            if (statut === 'termine')       { fillClass = 'fill-done';  badgeClass = 'badge-green'; pct = 100; }
            else if (statut === 'en_cours') { fillClass = 'fill-doing'; badgeClass = 'badge-blue';  pct = 50;  }
            else                            { fillClass = 'fill-todo';  badgeClass = 'badge-gray';  pct = 10;  }
            const isHaute = (task.priorite === 'haute' || task.priorite === 'high');
            let badgeLabel;
            if (statut === 'termine') { badgeLabel = 'Terminé'; }
            else if (task.date_echeance || task.due_date || task.date) {
                const raw = task.date_echeance || task.due_date || task.date;
                const d = raw && raw.includes('T') ? new Date(raw) : new Date((raw || '') + 'T00:00:00');
                badgeLabel = d.toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' });
            } else if (statut === 'en_cours') { badgeLabel = 'En cours'; }
            else { badgeLabel = '—'; }
            return `<div class="task-bar-item">
                <div class="task-bar-top">
                    <span class="task-bar-name">${escHtml(task.nom || 'Sans titre')}${isHaute ? ' <span class="priority-dot"></span>' : ''}</span>
                    <span class="badge ${badgeClass}">${badgeLabel}</span>
                </div>
                <div class="task-bar-track"><div class="task-bar-fill ${fillClass}" style="width:${pct}%"></div></div>
            </div>`;
        }).join('');
    } catch(e) { container.innerHTML = '<div class="list-empty">Données indisponibles.</div>'; }
}

/* ── Calendrier ──────────────────────── */
async function loadCalendarAndEvents() {
    const evtContainer = document.getElementById('upcoming-events');
    try {
        const events = await API.get('/api/events');
        buildMiniCalendar(Array.isArray(events) ? events : []);
        if (!Array.isArray(events) || events.length === 0) {
            evtContainer.innerHTML = '<div class="list-empty">Aucun événement.</div>'; return;
        }
        const now = new Date();
        const todayStr = now.toISOString().split('T')[0];
        const upcoming = events.map(e => ({ ...e, _d: new Date((e.date || '').split('T')[0] + 'T00:00:00') }))
            .filter(e => (e.date || '').split('T')[0] >= todayStr).sort((a,b) => a._d - b._d).slice(0, 4);
        if (upcoming.length === 0) { evtContainer.innerHTML = '<div class="list-empty">Aucun événement à venir.</div>'; return; }
        evtContainer.innerHTML = upcoming.map(evt => {
            const d = evt._d, day = d.getDate(), month = d.toLocaleDateString('fr-CA', { month: 'short' }); // local date
            const isToday = d.toDateString() === now.toDateString();
            return `<div class="event-item ${isToday ? 'event-today' : ''}">
                <div class="event-date-badge"><span class="event-day">${day}</span><span class="event-month">${month}</span></div>
                <div class="event-info">
                    <span class="event-name">${escHtml(evt.nom || 'Sans titre')}</span>
                    ${evt.heure_debut ? `<span class="event-desc">${escHtml(evt.heure_debut)}${evt.heure_fin ? ' – ' + escHtml(evt.heure_fin) : ''}</span>` : ''}
                    ${evt.description ? `<span class="event-desc">${escHtml(evt.description)}</span>` : ''}
                </div>
                ${isToday ? '<span class="event-badge-today">Aujourd\'hui</span>' : ''}
            </div>`;
        }).join('');
    } catch(e) { evtContainer.innerHTML = '<div class="list-empty">Données indisponibles.</div>'; }
}

function buildMiniCalendar(events) {
    const container = document.getElementById('calendar-mini');
    const now = new Date(), year = now.getFullYear(), month = now.getMonth();
    const eventDays = new Set(events.map(e => e.date && e.date.includes('T') ? new Date(e.date) : new Date(e.date + 'T00:00:00')).filter(d => d.getFullYear() === year && d.getMonth() === month).map(d => d.getDate()));
    const firstDay = new Date(year, month, 1).getDay(), daysCount = new Date(year, month + 1, 0).getDate();
    const monthName = now.toLocaleDateString('fr-CA', { month: 'long', year: 'numeric' });
    const dayLabels = ['Di','Lu','Ma','Me','Je','Ve','Sa'];
    let html = `<div class="cal-nav"><span class="cal-month-label">${monthName.charAt(0).toUpperCase() + monthName.slice(1)}</span></div>
        <div class="cal-grid">
        ${dayLabels.map(d => `<span class="cal-day-label">${d}</span>`).join('')}
        ${Array(firstDay).fill('<span class="cal-cell empty"></span>').join('')}`;
    for (let d = 1; d <= daysCount; d++) {
        html += `<span class="cal-cell ${d === now.getDate() ? 'cal-today' : ''} ${eventDays.has(d) ? 'cal-has-event' : ''}">${d}</span>`;
    }
    html += '</div>';
    container.innerHTML = html;
}

/* ── Transactions ────────────────────── */
async function loadTransactions() {
    const tbody = document.getElementById('transactions-list');
    try {
        const ops = await API.get('/api/finances');
        if (!Array.isArray(ops) || ops.length === 0) { tbody.innerHTML = '<tr><td colspan="4" class="list-empty">Aucune transaction.</td></tr>'; return; }
        const fmt = n => n.toLocaleString('fr-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 });
        tbody.innerHTML = ops.slice(0, 6).map(op => {
            const isRevenu = op.type === 'revenu', cls = isRevenu ? 'income' : 'expense';
            const sign = isRevenu ? '+' : '−', label = isRevenu ? 'Revenu' : 'Dépense';
            const date = op.date ? new Date(op.date).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
            return `<tr>
                <td><div class="tx-desc"><span class="tx-dot ${cls}"></span>${escHtml(op.description || 'Sans titre')}</div></td>
                <td><span class="tx-amount ${cls}">${sign}${fmt(op.montant)}</span></td>
                <td><span class="tx-date">${date}</span></td>
                <td><span class="tx-badge ${cls}"><span class="tx-badge-dot"></span>${label}</span></td>
            </tr>`;
        }).join('');
    } catch(e) { tbody.innerHTML = '<tr><td colspan="4" class="list-empty">Données indisponibles.</td></tr>'; }
}

/* ── Notes ───────────────────────────── */
async function loadRecentNotes() {
    const container = document.getElementById('recent-notes');
    try {
        const notes = await API.get('/api/notes');
        if (!Array.isArray(notes) || notes.length === 0) { container.innerHTML = '<div class="list-empty">Aucune note.</div>'; return; }
        const sorted = [...notes].sort((a,b) => new Date(b.date||b.created_at||0) - new Date(a.date||a.created_at||0));
        container.innerHTML = sorted.slice(0, 4).map(note => {
            const dateStr = (note.date || note.created_at) ? new Date(note.date || note.created_at).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' }) : '';
            return `<div class="note-item"><span class="note-dot"></span>
                <div class="note-content">
                    <span class="note-title">${escHtml(note.titre || note.nom || 'Sans titre')}</span>
                    ${dateStr ? `<span class="note-date">${dateStr}</span>` : ''}
                </div></div>`;
        }).join('');
    } catch(e) { container.innerHTML = '<div class="list-empty">Données indisponibles.</div>'; }
}

/* ── Déconnexion ─────────────────────── */
async function logout() {
    await API.post('/api/logout', {});
    window.location.href = '/landing.html';
}

function escHtml(str) {
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

/* ── Statut Alfred ───────────────────── */
async function checkAlfredStatus() {
    const pill = document.getElementById('alfred-status-pill');
    const dot  = document.getElementById('alfred-status-dot');
    const text = document.getElementById('alfred-status-text');
    try {
        const status = await API.get('/api/support/status');
        const ok = status.flask && status.mongo && status.gemini;
        if (ok) {
            pill.style.background = '';
            dot.style.background  = '';
            text.textContent = 'Alfred en ligne';
        } else {
            pill.style.background = 'rgba(220,50,50,0.15)';
            dot.style.background  = '#e05555';
            dot.style.animation   = 'none';
            text.textContent = 'Problème détecté';
        }
    } catch (e) {
        pill.style.background = 'rgba(220,50,50,0.15)';
        dot.style.background  = '#e05555';
        dot.style.animation   = 'none';
        text.textContent = 'Hors ligne';
    }
}

init();