let events = [];
let currentYear  = new Date().getFullYear();
let currentMonth = new Date().getMonth();
let editingEventId = null;

// Jour sélectionné dans le calendrier journalier
let selectedDay = new Date();
selectedDay.setHours(0, 0, 0, 0);

// Parse date string en heure locale
function parseLocalDate(dateStr) {
    if (!dateStr) return new Date(NaN);
    return dateStr.includes('T') ? new Date(dateStr) : new Date(dateStr + 'T00:00:00');
}

// Formate une date en YYYY-MM-DD
function toDateStr(d) {
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mm}-${dd}`;
}

async function init() {
    await checkAuth();
    await loadEvents();
    renderMiniCalendar();
    renderEventsList();
    renderDayCalendar();
}

// ─── CHARGEMENT ────────────────────────────────────────────────────────────────

async function loadEvents() {
    events = await API.get('/api/events');
    if (!Array.isArray(events)) events = [];
}

// ─── MINI CALENDRIER ───────────────────────────────────────────────────────────

function renderMiniCalendar() {
    const title = document.getElementById('calendar-title');
    const daysContainer = document.getElementById('calendar-days');

    const moisFr = ['Janvier','Février','Mars','Avril','Mai','Juin',
                    'Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
    title.textContent = `${moisFr[currentMonth]} ${currentYear}`;

    daysContainer.innerHTML = '';

    const today = new Date();
    const firstDay = new Date(currentYear, currentMonth, 1);
    const lastDay  = new Date(currentYear, currentMonth + 1, 0);
    const startOffset = firstDay.getDay();

    const eventDays = new Set(
        events
            .filter(e => {
                const d = parseLocalDate(e.date);
                return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
            })
            .map(e => parseInt(e.date.split('-')[2]))
    );

    for (let i = 0; i < startOffset; i++) {
        const empty = document.createElement('div');
        empty.className = 'mini-cal-cell empty';
        daysContainer.appendChild(empty);
    }

    for (let d = 1; d <= lastDay.getDate(); d++) {
        const cell = document.createElement('div');
        cell.className = 'mini-cal-cell';
        cell.textContent = d;

        const isToday = d === today.getDate()
            && currentMonth === today.getMonth()
            && currentYear  === today.getFullYear();

        const cellDate = new Date(currentYear, currentMonth, d);
        const isSelected = cellDate.getTime() === selectedDay.getTime();

        if (isToday) cell.classList.add('today');
        if (isSelected) cell.classList.add('selected-day');
        if (eventDays.has(d)) cell.classList.add('has-event');

        cell.addEventListener('click', () => {
            selectedDay = new Date(currentYear, currentMonth, d);
            renderMiniCalendar();
            renderDayCalendar();

            // Pré-remplir la date dans le modal add
            const mm = String(currentMonth + 1).padStart(2, '0');
            const dd = String(d).padStart(2, '0');
            document.getElementById('event-date').value = `${currentYear}-${mm}-${dd}`;
        });

        daysContainer.appendChild(cell);
    }
}

function prevMonth() {
    currentMonth--;
    if (currentMonth < 0) { currentMonth = 11; currentYear--; }
    renderMiniCalendar();
}

function nextMonth() {
    currentMonth++;
    if (currentMonth > 11) { currentMonth = 0; currentYear++; }
    renderMiniCalendar();
}

// ─── CALENDRIER JOURNALIER ─────────────────────────────────────────────────────

function renderDayCalendar() {
    const grid = document.getElementById('day-cal-grid');
    const title = document.getElementById('day-cal-title');

    const joursFr = ['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];
    const moisFr  = ['jan','fév','mar','avr','mai','jun','jul','aoû','sep','oct','nov','déc'];
    title.textContent = `${joursFr[selectedDay.getDay()]} ${selectedDay.getDate()} ${moisFr[selectedDay.getMonth()]}`;

    grid.innerHTML = '';

    const selectedStr = toDateStr(selectedDay);
    const dayEvents = events.filter(e => (e.date || '').split('T')[0] === selectedStr);

    // Heure courante pour la ligne "now"
    const now = new Date();
    const isToday = toDateStr(now) === selectedStr;

    // Construire les 24 heures
    for (let h = 0; h < 24; h++) {
        const row = document.createElement('div');
        row.className = 'day-hour-row';

        const label = document.createElement('div');
        label.className = 'day-hour-label';
        label.textContent = `${String(h).padStart(2, '0')}:00`;

        const slot = document.createElement('div');
        slot.className = 'day-hour-slot';
        slot.addEventListener('click', () => {
            const hStr = String(h).padStart(2, '0');
            const hEnd = String(Math.min(h + 1, 23)).padStart(2, '0');
            document.getElementById('event-date').value = selectedStr;
            setTimeVal('event-heure-debut', `${hStr}:00`);
            setTimeVal('event-heure-fin',   `${hEnd}:00`);
            openAddEvent();
        });

        // Placer les événements qui commencent à cette heure
        dayEvents.forEach(evt => {
            const debutH = evt.heure_debut ? parseInt(evt.heure_debut.split(':')[0]) : null;
            const finH   = evt.heure_fin   ? parseInt(evt.heure_fin.split(':')[0])   : null;

            if (debutH === null) {
                // Événement sans heure : afficher dans la première heure (00:00) comme bloc all-day
                if (h === 0) {
                    const block = createDayEventBlock(evt, true);
                    slot.appendChild(block);
                }
                return;
            }

            if (debutH !== h) return;

            const block = createDayEventBlock(evt, false);

            // Hauteur proportionnelle à la durée
            if (finH !== null && finH > debutH) {
                const dureeH = finH - debutH;
                const debutMin = evt.heure_debut ? parseInt(evt.heure_debut.split(':')[1]) : 0;
                const finMin   = evt.heure_fin   ? parseInt(evt.heure_fin.split(':')[1])   : 0;
                const dureeMin = (finH * 60 + finMin) - (debutH * 60 + debutMin);
                const pxParMin = 52 / 60;
                block.style.height = `${Math.max(24, dureeMin * pxParMin)}px`;
            }

            slot.appendChild(block);
        });

        row.appendChild(label);
        row.appendChild(slot);
        grid.appendChild(row);
    }

    // Ligne "maintenant"
    if (isToday) {
        const nowMinutes = now.getHours() * 60 + now.getMinutes();
        const pxParMin = 52 / 60;
        const topPx = nowMinutes * pxParMin;

        const line = document.createElement('div');
        line.className = 'day-now-line';
        line.style.top = `${topPx}px`;
        grid.style.position = 'relative';
        grid.appendChild(line);

        // Scroll vers l'heure actuelle
        setTimeout(() => {
            const scroll = document.querySelector('.day-cal-scroll');
            if (scroll) scroll.scrollTop = Math.max(0, topPx - 100);
        }, 100);
    }
}

function createDayEventBlock(evt, isAllDay) {
    const block = document.createElement('div');
    block.className = 'day-event-block' + (isAllDay ? ' day-event-allday' : '');

    const name = document.createElement('div');
    name.className = 'deb-name';
    name.textContent = evt.nom;

    block.appendChild(name);

    if (evt.heure_debut) {
        const time = document.createElement('div');
        time.className = 'deb-time';
        time.textContent = evt.heure_debut + (evt.heure_fin ? ` – ${evt.heure_fin}` : '');
        block.appendChild(time);
    }

    block.addEventListener('click', (e) => {
        e.stopPropagation();
        openEditEvent(evt._id);
    });

    return block;
}

function prevDay() {
    selectedDay.setDate(selectedDay.getDate() - 1);
    // Sync le mini calendrier si on change de mois
    currentYear  = selectedDay.getFullYear();
    currentMonth = selectedDay.getMonth();
    renderMiniCalendar();
    renderDayCalendar();
}

function nextDay() {
    selectedDay.setDate(selectedDay.getDate() + 1);
    currentYear  = selectedDay.getFullYear();
    currentMonth = selectedDay.getMonth();
    renderMiniCalendar();
    renderDayCalendar();
}

function goToday() {
    selectedDay = new Date();
    selectedDay.setHours(0, 0, 0, 0);
    currentYear  = selectedDay.getFullYear();
    currentMonth = selectedDay.getMonth();
    renderMiniCalendar();
    renderDayCalendar();
}

// ─── LISTE ─────────────────────────────────────────────────────────────────────

function renderEventsList() {
    const container = document.getElementById('events-list');
    container.innerHTML = '';

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const upcoming = events
        .filter(e => parseLocalDate(e.date) >= today)
        .sort((a, b) => parseLocalDate(a.date) - parseLocalDate(b.date));

    const past = events
        .filter(e => parseLocalDate(e.date) < today)
        .sort((a, b) => parseLocalDate(b.date) - parseLocalDate(a.date));

    if (upcoming.length === 0 && past.length === 0) {
        container.innerHTML = '<p class="evt-empty">Aucun événement.<br>Clique sur une date pour en ajouter.</p>';
        return;
    }

    if (upcoming.length > 0) {
        const title = document.createElement('div');
        title.className = 'evt-section-title';
        title.textContent = 'À venir';
        container.appendChild(title);
        upcoming.forEach(e => container.appendChild(createEvtItem(e, false)));
    }

    if (past.length > 0) {
        const title = document.createElement('div');
        title.className = 'evt-section-title';
        title.textContent = 'Passés';
        container.appendChild(title);
        past.forEach(e => container.appendChild(createEvtItem(e, true)));
    }
}

function createEvtItem(event, isPast) {
    const div = document.createElement('div');
    div.className = 'evt-item' + (isPast ? ' is-past' : '');

    const d = parseLocalDate(event.date);
    const day   = d.getDate();
    const month = d.toLocaleDateString('fr-CA', { month: 'short' });

    const timeStr = event.heure_debut
        ? `${event.heure_debut}${event.heure_fin ? ' – ' + event.heure_fin : ''}`
        : '';

    div.innerHTML = `
        <div class="evt-date-badge">
            <span class="evt-day">${day}</span>
            <span class="evt-month">${month}</span>
        </div>
        <div class="evt-info">
            <span class="evt-name">${escHtml(event.nom)}</span>
            ${timeStr ? `<span class="evt-time">${escHtml(timeStr)}</span>` : ''}
            ${event.description ? `<span class="evt-desc">${escHtml(event.description)}</span>` : ''}
        </div>
        <div class="evt-actions">
            <button class="evt-edit" onclick="openEditEvent('${event._id}')" title="Modifier">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
                    <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
                    <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
                </svg>
            </button>
            <button class="evt-delete" onclick="deleteEvent('${event._id}')" title="Supprimer">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
                    <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/>
                </svg>
            </button>
        </div>
    `;
    return div;
}

// ─── AJOUT ─────────────────────────────────────────────────────────────────────

function getTimeVal(prefix) {
    const h = document.getElementById(prefix + '-h').value;
    const m = document.getElementById(prefix + '-m').value;
    return h + ':' + m;
}

function setTimeVal(prefix, val) {
    const parts = (val || '00:00').split(':');
    document.getElementById(prefix + '-h').value = parts[0] || '00';
    document.getElementById(prefix + '-m').value = parts[1] || '00';
}

async function addEvent() {
    const nom         = document.getElementById('event-nom').value.trim();
    const date        = document.getElementById('event-date').value;
    const heure_debut = getTimeVal('event-heure-debut');
    const heure_fin   = getTimeVal('event-heure-fin');
    const description = document.getElementById('event-description').value.trim();

    if (!nom || !date) return;

    const { status, data } = await API.post('/api/events', { nom, date, heure_debut, heure_fin, description });

    if (status === 201) {
        events.push(data);
        renderMiniCalendar();
        renderEventsList();
        renderDayCalendar();
        closeAddEvent();
        resetAddForm();
    } else {
        alert('Erreur lors de la création : ' + (data?.error || status));
    }
}

// ─── MODIFICATION ──────────────────────────────────────────────────────────────

function openEditEvent(id) {
    const event = events.find(e => e._id === id);
    if (!event) return;

    editingEventId = id;
    document.getElementById('edit-nom').value         = event.nom || '';
    document.getElementById('edit-date').value        = (event.date || '').split('T')[0];
    setTimeVal('edit-heure-debut', event.heure_debut || '00:00');
    setTimeVal('edit-heure-fin',   event.heure_fin   || '00:00');
    document.getElementById('edit-description').value = event.description || '';

    document.getElementById('modal-edit').classList.add('active');
}

function closeEditEvent() {
    document.getElementById('modal-edit').classList.remove('active');
    editingEventId = null;
}

async function saveEditEvent() {
    if (!editingEventId) return;

    const nom         = document.getElementById('edit-nom').value.trim();
    const date        = document.getElementById('edit-date').value;
    const heure_debut = getTimeVal('edit-heure-debut');
    const heure_fin   = getTimeVal('edit-heure-fin');
    const description = document.getElementById('edit-description').value.trim();

    if (!nom || !date) return;

    const { status, data } = await API.put(`/api/events/${editingEventId}`, { nom, date, heure_debut, heure_fin, description });

    if (status === 200) {
        const idx = events.findIndex(e => e._id === editingEventId);
        if (idx !== -1) events[idx] = data;
        renderMiniCalendar();
        renderEventsList();
        renderDayCalendar();
        closeEditEvent();
    }
}

// ─── SUPPRESSION ───────────────────────────────────────────────────────────────

async function deleteEvent(id) {
    const confirmed = await showConfirmModal(
        "Supprimer l'événement",
        "Êtes-vous sûr de vouloir supprimer cet événement ? Cette action est irréversible."
    );
    if (!confirmed) return;
    const { status } = await API.delete(`/api/events/${id}`);
    if (status === 200) {
        events = events.filter(e => e._id !== id);
        renderMiniCalendar();
        renderEventsList();
        renderDayCalendar();
    }
}

// ─── MODAL ADD ─────────────────────────────────────────────────────────────────

function openAddEvent() {
    document.getElementById('modal-add').classList.add('active');
}

function closeAddEvent() {
    document.getElementById('modal-add').classList.remove('active');
    resetAddForm();
}

function resetAddForm() {
    document.getElementById('event-nom').value         = '';
    document.getElementById('event-date').value        = '';
    setTimeVal('event-heure-debut', '00:00');
    setTimeVal('event-heure-fin',   '00:00');
    document.getElementById('event-description').value = '';
}

function closeModal(e) { /* Ne pas fermer en cliquant à côté */ }

// ─── UTILS ─────────────────────────────────────────────────────────────────────

function escHtml(str) {
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

init();