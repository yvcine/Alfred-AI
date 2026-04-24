let notes = [];
let filteredNotes = [];

const DELETE_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>`;

async function init() {
    await checkAuth();
    await loadNotes();
    renderNotes();
}

// ─── CHARGEMENT ────────────────────────────────────────────────────────────────

async function loadNotes() {
    notes = await API.get("/api/notes");
    // Tri : plus récentes en premier
    notes.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
    filteredNotes = [...notes];
}

// ─── RENDU ─────────────────────────────────────────────────────────────────────

function renderNotes() {
    const grid  = document.getElementById("notes-grid");
    const empty = document.getElementById("notes-empty");

    grid.innerHTML = "";

    if (filteredNotes.length === 0) {
        empty.style.display = "flex";
        return;
    }

    empty.style.display = "none";
    filteredNotes.forEach(note => grid.appendChild(createNoteCard(note)));
}

function createNoteCard(note) {
    const div = document.createElement("div");
    div.className = "note-card";
    div.onclick = () => openEditNote(note);

    const date = new Date(note.updated_at)
        .toLocaleDateString("fr-CA", { year: "numeric", month: "short", day: "numeric" });

    div.innerHTML = `
        <button class="note-card-delete" onclick="handleDelete(event, '${note._id}')">${DELETE_ICON}</button>
        <div class="note-card-title">${escapeHtml(note.titre)}</div>
        <div class="note-card-preview">${escapeHtml(note.contenu) || "<em>Aucun contenu</em>"}</div>
        <div class="note-card-date">Modifié le ${date}</div>
    `;

    return div;
}

// ─── RECHERCHE ─────────────────────────────────────────────────────────────────

function filterNotes() {
    const query = document.getElementById("search-input").value.trim().toLowerCase();

    if (!query) {
        filteredNotes = [...notes];
    } else {
        filteredNotes = notes.filter(n =>
            n.titre.toLowerCase().includes(query) ||
            n.contenu.toLowerCase().includes(query)
        );
    }

    renderNotes();
}

// ─── AJOUT / ÉDITION ───────────────────────────────────────────────────────────

async function saveNote() {
    const id      = document.getElementById("note-id").value;
    const titre   = document.getElementById("note-titre").value.trim();
    const contenu = document.getElementById("note-contenu").value.trim();

    if (!titre) return;

    if (id) {
        // Mise à jour
        const { status } = await API.put(`/api/notes/${id}`, { titre, contenu });
        if (status === 200) {
            const note = notes.find(n => n._id === id);
            if (note) {
                note.titre   = titre;
                note.contenu = contenu;
                note.updated_at = new Date().toISOString();
            }
        }
    } else {
        // Création
        const { status, data } = await API.post("/api/notes", { titre, contenu });
        if (status === 201) {
            notes.unshift(data);
        }
    }

    filteredNotes = [...notes];
    renderNotes();
    closeAddNote();
}

// ─── SUPPRESSION ───────────────────────────────────────────────────────────────

async function handleDelete(event, id) {
    event.stopPropagation(); // ne pas ouvrir le modal d'édition
    const confirmed = await showConfirmModal(
        "Supprimer la note",
        "Êtes-vous sûr de vouloir supprimer cette note ? Cette action est irréversible."
    );
    if (!confirmed) return;
    
    const { status } = await API.delete(`/api/notes/${id}`);
    if (status === 200) {
        notes = notes.filter(n => n._id !== id);
        filteredNotes = filteredNotes.filter(n => n._id !== id);
        renderNotes();
    }
}

// ─── MODAL ─────────────────────────────────────────────────────────────────────

function openAddNote() {
    document.getElementById("modal-title").textContent    = "Nouvelle note";
    document.getElementById("modal-save-btn").textContent = "Créer";
    const sub = document.getElementById("modal-sub");
    if (sub) sub.textContent = "Ajoutez une note à votre collection";
    document.getElementById("note-id").value      = "";
    document.getElementById("note-titre").value   = "";
    document.getElementById("note-contenu").value = "";
    document.getElementById("modal-note").classList.add("active");
}

function openEditNote(note) {
    document.getElementById("modal-title").textContent    = "Modifier la note";
    document.getElementById("modal-save-btn").textContent = "Enregistrer";
    const sub = document.getElementById("modal-sub");
    if (sub) sub.textContent = "Modifiez votre note";
    document.getElementById("note-id").value      = note._id;
    document.getElementById("note-titre").value   = note.titre;
    document.getElementById("note-contenu").value = note.contenu;
    document.getElementById("modal-note").classList.add("active");
}

function closeAddNote() {
    document.getElementById("modal-note").classList.remove("active");
}

function closeModal(e) {
    // Ne pas fermer en cliquant à côté — utiliser X, Annuler ou Enregistrer
}

// ─── UTILITAIRES ───────────────────────────────────────────────────────────────

function escapeHtml(str) {
    if (!str) return "";
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

// ─── AUTH ──────────────────────────────────────────────────────────────────────

async function logout() {
    await API.post("/api/logout", {});
    window.location.href = "/landing.html";
}

init();