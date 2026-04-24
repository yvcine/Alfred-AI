// documents.js

let documents = [];
let filteredDocuments = [];
let isSearching = false;

const FILE_ICONS = {
    pdf: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="15" y2="17"/><polyline points="9 9 10 9"/></svg>`,
    docx:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="15" y2="17"/></svg>`,
    txt: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="13" y2="17"/></svg>`,
    zip: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/></svg>`,
};

const ICON_CLASSES = { pdf: 'icon-pdf', docx: 'icon-docx', txt: 'icon-txt', zip: 'icon-zip' };
const BADGE_CLASSES = { pdf: 'badge-pdf', docx: 'badge-docx', txt: 'badge-txt', zip: 'badge-zip' };

const DELETE_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>`;

async function init() {
    await checkAuth();
    await loadDocuments();
    renderDocuments();
}

// ─── CHARGEMENT ────────────────────────────────────────────────────────────────

async function loadDocuments() {
    documents = await API.get("/api/documents");
    documents.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    filteredDocuments = [...documents];
}

// ─── RENDU ─────────────────────────────────────────────────────────────────────

function renderDocuments() {
    const grid  = document.getElementById("docs-grid");
    const empty = document.getElementById("docs-empty");

    grid.innerHTML = "";

    // S'il n'y a aucun résultat de recherche
    if (isSearching && filteredDocuments.length === 0) {
        grid.innerHTML = `
            <div style="grid-column: 1 / -1; padding: 80px 20px; text-align: center;">
                <p style="font-size: 15px; color: var(--text-muted);">Aucun résultat à votre recherche</p>
            </div>
        `;
        empty.style.display = "none";
        return;
    }

    // S'il n'y a aucun document du tout
    if (filteredDocuments.length === 0) {
        empty.style.display = "flex";
        return;
    }

    empty.style.display = "none";
    filteredDocuments.forEach(doc => grid.appendChild(createDocCard(doc)));
}

function createDocCard(doc) {
    const div = document.createElement("div");
    div.className = "doc-card";

    const ext        = doc.type_fichier || "txt";
    const icon       = FILE_ICONS[ext]    || FILE_ICONS.txt;
    const iconClass  = ICON_CLASSES[ext]  || "icon-txt";
    const badgeClass = BADGE_CLASSES[ext] || "badge-txt";
    const date       = new Date(doc.created_at)
        .toLocaleDateString("fr-CA", { year: "numeric", month: "short", day: "numeric" });

    div.innerHTML = `
        <button class="doc-card-delete" onclick="deleteDocument('${doc._id}')">${DELETE_ICON}</button>
        <div class="doc-card-icon ${iconClass}">${icon}</div>
        <div class="doc-card-name">${escapeHtml(doc.nom)}</div>
        <div class="doc-card-meta">
            <span class="doc-card-badge ${badgeClass}">${ext}</span>
            <span class="doc-card-info">${doc.taille_chunks} chunks indexés</span>
            <span class="doc-card-info">Ajouté le ${date}</span>
        </div>
    `;

    return div;
}

// ─── UPLOAD ────────────────────────────────────────────────────────────────────

async function uploadDocument(input) {
    const fichier = input.files[0];
    if (!fichier) return;

    input.value = "";
    showProgress();

    try {
        const formData = new FormData();
        formData.append("fichier", fichier);

        const res = await fetch("/api/documents", {
            method: "POST",
            credentials: "include",
            body: formData
        });

        const data = await res.json();

        if (res.status === 201) {
            documents.unshift(data);
            filteredDocuments.unshift(data);
            renderDocuments();
            setStatus(`"${fichier.name}" importé et indexé avec succès`);
            setTimeout(hideProgress, 2500);
        } else {
            setStatus(`Erreur : ${data.error}`);
            setTimeout(hideProgress, 3000);
        }

    } catch (err) {
        setStatus("Erreur réseau.");
        setTimeout(hideProgress, 3000);
    }
}

function showProgress() {
    document.getElementById("upload-progress").style.display = "block";
    document.getElementById("progress-fill").style.width = "70%";
    setStatus("Analyse en cours...");
}

function hideProgress() {
    document.getElementById("upload-progress").style.display = "none";
    document.getElementById("progress-fill").style.width = "0%";
}

function setStatus(msg) {
    document.getElementById("upload-status").textContent = msg;
}

// ─── SUPPRESSION ───────────────────────────────────────────────────────────────

async function deleteDocument(id) {
    const confirmed = await showConfirmModal(
        "Supprimer le document",
        "Êtes-vous sûr de vouloir supprimer ce document ? Cette action est irréversible."
    );
    if (!confirmed) return;
    
    const { status } = await API.delete(`/api/documents/${id}`);
    if (status === 200) {
        documents = documents.filter(d => d._id !== id);
        filteredDocuments = filteredDocuments.filter(d => d._id !== id);
        renderDocuments();
    }
}

// ─── FILTRAGE PAR NOM ─────────────────────────────────────────────────────────────

function filterDocuments() {
    const query = document.getElementById("search-input").value.trim().toLowerCase();

    if (!query) {
        filteredDocuments = [...documents];
        isSearching = false;
    } else {
        isSearching = true;
        filteredDocuments = documents.filter(d =>
            d.nom.toLowerCase().includes(query)
        );
    }

    renderDocuments();
}

// ─── UTILITAIRES ───────────────────────────────────────────────────────────────

function escapeHtml(str) {
    if (!str) return "";
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

async function logout() {
    await API.post("/api/logout", {});
    window.location.href = "/landing.html";
}

init();