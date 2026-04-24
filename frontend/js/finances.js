// finances.js

let operations = [];
let editingId = null;
let soldeInitial = 0;

const CATEGORIE_LABELS = {
    salaire: "Salaire",
    freelance: "Freelance",
    investissement: "Investissement",
    autre_revenu: "Autre revenu",
    logement: "Logement",
    alimentation: "Alimentation",
    transport: "Transport",
    loisirs: "Loisirs",
    sante: "Santé",
    abonnements: "Abonnements",
    autre_depense: "Autre dépense",
};

// SVG icons par catégorie (inline, 16×16)
const CATEGORIE_ICONS = {
    salaire:       `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2"/><line x1="12" y1="12" x2="12" y2="16"/><line x1="10" y1="14" x2="14" y2="14"/></svg>`,
    freelance:     `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="3" width="20" height="14" rx="2"/><polyline points="8 21 12 17 16 21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`,
    investissement:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>`,
    autre_revenu:  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>`,
    logement:      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`,
    alimentation:  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="9" y1="2" x2="9" y2="8"/><line x1="12" y1="2" x2="12" y2="8"/><line x1="15" y1="2" x2="15" y2="8"/><path d="M9 8 Q9 11 12 11 Q15 11 15 8"/><line x1="12" y1="11" x2="12" y2="22"/></svg>`,
    transport:     `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="1" y="3" width="15" height="13" rx="2"/><path d="M16 8h4l3 3v5h-7V8z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>`,
    loisirs:       `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/></svg>`,
    sante:         `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>`,
    abonnements:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>`,
    autre_depense: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>`,
};

const ICON_REVENU  = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>`;
const ICON_DEPENSE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/></svg>`;

const ICON_EDIT   = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="13" height="13"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`;
const ICON_DELETE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="13" height="13"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>`;

// ── INIT ──
document.addEventListener("DOMContentLoaded", async () => {
    await checkAuth();
    await loadSoldeInitial();
    await loadOperations();
    const today = new Date().toISOString().split("T")[0];
    document.getElementById("op-date").value = today;
});

async function loadSoldeInitial() {
    try {
        const data = await API.get("/api/finances/solde-initial");
        soldeInitial = data.solde_initial || 0;
        document.getElementById("solde-initial-input").value = soldeInitial;
    } catch (e) {
        soldeInitial = 0;
    }
}

async function saveSoldeInitial() {
    const val = parseFloat(document.getElementById("solde-initial-input").value) || 0;
    soldeInitial = val;
    await API.post("/api/finances/solde-initial", { solde_initial: val });
    renderAll();
    document.getElementById("solde-initial-input").blur();
}

async function loadOperations() {
    try {
        const data = await API.get("/api/finances");
        operations = data;
        renderAll();
    } catch (e) {
        console.error("Erreur chargement finances:", e);
    }
}

// ── RENDER ──
function renderAll() {
    updateBalances();
    renderOperations();
}

function updateBalances() {
    let revenus = 0;
    let depenses = 0;

    operations.forEach(op => {
        const m = parseFloat(op.montant) || 0;
        if (op.type === "revenu") revenus += m;
        else depenses += m;
    });

    const solde = soldeInitial + revenus - depenses;

    document.getElementById("total-revenus").textContent = formatMontant(revenus);
    document.getElementById("total-depenses").textContent = formatMontant(depenses);

    const soldeEl = document.getElementById("solde-total");
    soldeEl.textContent = (solde < 0 ? "-" : "") + formatMontant(Math.abs(solde));
    soldeEl.style.color = solde >= 0 ? "var(--green)" : "var(--red)";
}

function renderOperations() {
    const container = document.getElementById("operations-container");
    const emptyState = document.getElementById("empty-state");

    Array.from(container.children).forEach(child => {
        if (child.id !== "empty-state") child.remove();
    });

    if (operations.length === 0) {
        emptyState.style.display = "flex";
        return;
    }

    emptyState.style.display = "none";

    const groups = {};
    operations.forEach(op => {
        const d = op.date;
        if (!groups[d]) groups[d] = [];
        groups[d].push(op);
    });

    const sortedDates = Object.keys(groups).sort((a, b) => b.localeCompare(a));

    sortedDates.forEach(dateKey => {
        const ops = groups[dateKey];
        const groupEl = createDateGroup(dateKey, ops);
        container.appendChild(groupEl);
    });
}

function createDateGroup(dateKey, ops) {
    const div = document.createElement("div");
    div.className = "date-group";

    let dayNet = 0;
    ops.forEach(op => {
        const m = parseFloat(op.montant) || 0;
        dayNet += op.type === "revenu" ? m : -m;
    });

    const sumClass = dayNet > 0 ? "positive" : dayNet < 0 ? "negative" : "neutral";
    const sumSign = dayNet > 0 ? "+" : "";

    div.innerHTML = `
        <div class="date-group-header">
            <span class="date-group-label">${formatDate(dateKey)}</span>
            <div class="date-group-line"></div>
            <span class="date-group-sum ${sumClass}">${sumSign}${formatMontant(dayNet)}</span>
        </div>
    `;

    const sorted = [...ops].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    sorted.forEach(op => div.appendChild(createOpRow(op)));

    return div;
}

function createOpRow(op) {
    const row = document.createElement("div");
    row.className = "op-row";
    row.dataset.id = op._id;

    const cat = op.categorie || "";
    const icon = CATEGORIE_ICONS[cat] || (op.type === "revenu" ? ICON_REVENU : ICON_DEPENSE);
    const catLabel = CATEGORIE_LABELS[cat] || "";

    row.innerHTML = `
        <div class="op-icon ${op.type}">${icon}</div>
        <div class="op-info">
            <div class="op-description">${escapeHtml(op.description)}</div>
            <div class="op-meta">
                ${catLabel ? `<span class="op-categorie-badge">${catLabel}</span>` : ""}
                ${op.note ? `<span class="op-note">${escapeHtml(op.note)}</span>` : ""}
            </div>
        </div>
        <div class="op-montant ${op.type}">${op.type === "revenu" ? "+" : "-"}${formatMontant(parseFloat(op.montant))}</div>
        <div class="op-actions">
            <button class="op-btn" onclick="openEditModal('${op._id}')">${ICON_EDIT} Modifier</button>
            <button class="op-btn delete" onclick="deleteOperation('${op._id}')">${ICON_DELETE} Supprimer</button>
        </div>
    `;

    return row;
}

// ── MODAL ──
function openAddModal() {
    editingId = null;
    document.getElementById("modal-title").textContent = "Nouvelle opération";
    document.getElementById("edit-id").value = "";
    document.getElementById("op-type").value = "depense";
    document.getElementById("op-description").value = "";
    document.getElementById("op-montant").value = "";
    document.getElementById("op-categorie").value = "";
    document.getElementById("op-note").value = "";

    const today = new Date().toISOString().split("T")[0];
    document.getElementById("op-date").value = today;

    selectType("depense");
    hideError();
    document.getElementById("modal-form").classList.add("active");
}

function openEditModal(id) {
    const op = operations.find(o => o._id === id);
    if (!op) return;

    editingId = id;
    document.getElementById("modal-title").textContent = "Modifier l'opération";
    document.getElementById("edit-id").value = id;
    document.getElementById("op-type").value = op.type;
    document.getElementById("op-description").value = op.description;
    document.getElementById("op-montant").value = op.montant;
    document.getElementById("op-date").value = op.date;
    document.getElementById("op-categorie").value = op.categorie || "";
    document.getElementById("op-note").value = op.note || "";

    selectType(op.type);
    hideError();
    document.getElementById("modal-form").classList.add("active");
}

function closeAddModal() {
    document.getElementById("modal-form").classList.remove("active");
    editingId = null;
}

function closeModal(event) {
    // Ne pas fermer en cliquant à côté — utiliser X, Annuler ou Enregistrer
}

function selectType(type) {
    document.getElementById("op-type").value = type;
    document.getElementById("type-depense").classList.toggle("active", type === "depense");
    document.getElementById("type-revenu").classList.toggle("active", type === "revenu");
}

// ── CRUD ──
async function saveOperation() {
    const type = document.getElementById("op-type").value;
    const description = document.getElementById("op-description").value.trim();
    const montant = parseFloat(document.getElementById("op-montant").value);
    const date = document.getElementById("op-date").value;
    const categorie = document.getElementById("op-categorie").value;
    const note = document.getElementById("op-note").value.trim();

    if (!description) return showError("La description est obligatoire.");
    if (!montant || montant <= 0) return showError("Le montant doit être positif.");
    if (!date) return showError("La date est obligatoire.");

    const payload = { type, description, montant, date, categorie, note };

    try {
        if (editingId) {
            const res = await API.put(`/api/finances/${editingId}`, payload);
            if (res.status !== 200) return showError("Erreur lors de la modification.");
        } else {
            const res = await API.post("/api/finances", payload);
            if (res.status !== 201) return showError("Erreur lors de l'ajout.");
        }
        closeAddModal();
        await loadOperations();
    } catch (e) {
        showError("Erreur réseau.");
    }
}

async function deleteOperation(id) {
    const confirmed = await showConfirmModal(
        "Supprimer l'opération",
        "Êtes-vous sûr de vouloir supprimer cette opération ? Cette action est irréversible."
    );
    if (!confirmed) return;
    
    try {
        await API.delete(`/api/finances/${id}`);
        await loadOperations();
    } catch (e) {
        console.error("Erreur suppression:", e);
    }
}

// ── UTILS ──
function formatMontant(val) {
    return Math.abs(val).toLocaleString("fr-CA", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }) + " $";
}

function formatDate(dateStr) {
    const [year, month, day] = dateStr.split("-").map(Number);
    const d = new Date(year, month - 1, day);
    return d.toLocaleDateString("fr-CA", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
    });
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function showError(msg) {
    const el = document.getElementById("form-error");
    el.textContent = msg;
    el.classList.add("visible");
}

function hideError() {
    const el = document.getElementById("form-error");
    el.textContent = "";
    el.classList.remove("visible");
}

async function logout() {
    await API.post("/api/logout", {});
    window.location.href = "/landing.html";
}