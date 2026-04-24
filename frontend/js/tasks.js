let tasks = [];
let draggedId = null;

async function init() {
    await checkAuth();
    loadTasks();
}

async function loadTasks() {
    tasks = await API.get("/api/tasks");
    renderKanban();
}

function scoreTache(task) {
    let score = 0;
    if (task.priorite === "haute")   score += 1000;
    if (task.priorite === "normale") score += 500;
    if (task.priorite === "basse")   score += 100;
    if (task.date_echeance) {
        const jours = diffJours(task.date_echeance);
        if (jours < 0)        score += 800;
        else if (jours === 0) score += 750;
        else if (jours <= 1)  score += 700;
        else if (jours <= 3)  score += 500;
        else if (jours <= 7)  score += 300;
        else if (jours <= 14) score += 100;
    }
    return score;
}

function diffJours(date_echeance) {
    const [y, m, d] = (date_echeance.split("T")[0]).split("-").map(Number);
    const dateLocale = new Date(y, m - 1, d);
    const aujourdhui = new Date();
    aujourdhui.setHours(0, 0, 0, 0);
    return Math.floor((dateLocale - aujourdhui) / (1000 * 60 * 60 * 24));
}

function renderKanban() {
    const cols = { a_faire: [], en_cours: [], termine: [] };
    tasks.forEach(task => { if (cols[task.statut]) cols[task.statut].push(task); });
    Object.keys(cols).forEach(statut => cols[statut].sort((a, b) => scoreTache(b) - scoreTache(a)));

    Object.keys(cols).forEach(statut => {
        const col   = document.getElementById(`col-${statut}`);
        const count = document.getElementById(`count-${statut}`);
        col.innerHTML = "";
        count.textContent = cols[statut].length;

        cols[statut].forEach(task => col.appendChild(createTaskCard(task)));

        col.addEventListener("dragover", (e) => { e.preventDefault(); col.classList.add("drag-over"); });
        col.addEventListener("dragleave", () => { col.classList.remove("drag-over"); });
        col.addEventListener("drop", async (e) => {
            e.preventDefault();
            col.classList.remove("drag-over");
            if (draggedId) { await moveTask(draggedId, statut); draggedId = null; }
        });
    });
}

function createTaskCard(task) {
    const div = document.createElement("div");
    div.className = "task-card";
    div.draggable = true;
    div.dataset.id = task._id;

    // Date label
    let dateLabel = "";
    let dateClass = "";
    if (task.date_echeance) {
        const [y, m, d] = (task.date_echeance.split("T")[0]).split("-").map(Number);
        const dateLocale = new Date(y, m - 1, d);
        const dateStr = dateLocale.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
        const jours = diffJours(task.date_echeance);

        if (jours < 0)        { dateLabel = "En retard";      dateClass = "tc-date-urgent"; }
        else if (jours === 0) { dateLabel = "Aujourd'hui";     dateClass = "tc-date-urgent"; }
        else if (jours === 1) { dateLabel = "Demain";          dateClass = "tc-date-soon"; }
        else if (jours <= 3)  { dateLabel = `${dateStr} — ${jours}j`; dateClass = "tc-date-soon"; }
        else                  { dateLabel = dateStr; }
    }

    const priorityLabels = { haute: "Haute", normale: "Normale", basse: "Basse" };
    const stripeClass    = `stripe-${task.priorite || 'normale'}`;

    div.innerHTML = `
        <div class="task-card-stripe ${stripeClass}"></div>
        <div class="task-card-body">
            <div class="tc-row-1">
                <span class="tc-title">${escHtml(task.nom)}</span>
                <span class="tc-badge priority-badge-${task.priorite}">${priorityLabels[task.priorite] || task.priorite}</span>
            </div>
            ${task.description
                ? `<p class="tc-desc">${escHtml(task.description)}</p>`
                : ''}
            <div class="tc-sep"></div>
            <div class="tc-footer">
                ${dateLabel
                    ? `<span class="tc-date ${dateClass}">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                        ${dateLabel}
                      </span>`
                    : '<span></span>'}
                <div class="tc-actions">
                    <button class="tc-btn tc-btn-edit" onclick="openEditTask('${task._id}')" title="Modifier">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                    </button>
                    <button class="tc-btn tc-btn-del" onclick="deleteTask('${task._id}')" title="Supprimer">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg>
                    </button>
                    ${task.statut !== 'a_faire'  ? `<button class="tc-btn" onclick="moveTask('${task._id}','a_faire')" title="À faire"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="3"/></svg></button>` : ''}
                    ${task.statut !== 'en_cours' ? `<button class="tc-btn" onclick="moveTask('${task._id}','en_cours')" title="En cours"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/></svg></button>` : ''}
                    ${task.statut !== 'termine'  ? `<button class="tc-btn" onclick="moveTask('${task._id}','termine')" title="Terminé"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="20 6 9 17 4 12"/></svg></button>` : ''}
                </div>
            </div>
        </div>
    `;

    div.addEventListener("dragstart", (e) => {
        draggedId = task._id;
        div.classList.add("dragging");
        e.dataTransfer.effectAllowed = "move";
    });
    div.addEventListener("dragend", () => {
        div.classList.remove("dragging");
        document.querySelectorAll(".kanban-cards").forEach(c => c.classList.remove("drag-over"));
    });

    return div;
}

function escHtml(str) {
    return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

async function addTask() {
    const nom         = document.getElementById("task-nom").value.trim();
    const date        = document.getElementById("task-date").value;
    const priorite    = document.getElementById("task-priorite").value;
    const description = document.getElementById("task-desc").value.trim();
    if (!nom) return;
    const { status, data } = await API.post("/api/tasks", {
        nom, description: description || null, date_echeance: date || null, priorite
    });
    if (status === 201) {
        tasks.push(data);
        renderKanban();
        closeAddTask();
        document.getElementById("task-nom").value = "";
        document.getElementById("task-date").value = "";
        document.getElementById("task-desc").value = "";
    }
}

function openEditTask(id) {
    const task = tasks.find(t => t._id === id);
    if (!task) return;
    document.getElementById("edit-task-id").value       = task._id;
    document.getElementById("edit-task-nom").value      = task.nom;
    document.getElementById("edit-task-desc").value     = task.description || "";
    document.getElementById("edit-task-date").value     = task.date_echeance ? task.date_echeance.split("T")[0] : "";
    document.getElementById("edit-task-priorite").value = task.priorite || "normale";
    document.getElementById("modal-edit").classList.add("active");
}

async function saveEditTask() {
    const id          = document.getElementById("edit-task-id").value;
    const nom         = document.getElementById("edit-task-nom").value.trim();
    const date        = document.getElementById("edit-task-date").value;
    const priorite    = document.getElementById("edit-task-priorite").value;
    const description = document.getElementById("edit-task-desc").value.trim();
    if (!nom) return;
    const { status } = await API.put(`/api/tasks/${id}`, {
        nom, description: description || null, date_echeance: date || null, priorite
    });
    if (status === 200) {
        const task = tasks.find(t => t._id === id);
        if (task) { task.nom = nom; task.description = description || null; task.date_echeance = date || null; task.priorite = priorite; }
        renderKanban();
        closeEditTask();
    }
}

function closeEditTask() { document.getElementById("modal-edit").classList.remove("active"); }
function closeEditModal(e) { /* Ne pas fermer en cliquant à côté */ }

async function moveTask(id, newStatut) {
    await API.put(`/api/tasks/${id}`, { statut: newStatut });
    const task = tasks.find(t => t._id === id);
    if (task) task.statut = newStatut;
    renderKanban();
}

async function deleteTask(id) {
    const confirmed = await showConfirmModal(
        "Supprimer la tâche",
        "Êtes-vous sûr de vouloir supprimer cette tâche ? Cette action est irréversible."
    );
    if (!confirmed) return;
    
    await API.delete(`/api/tasks/${id}`);
    tasks = tasks.filter(t => t._id !== id);
    renderKanban();
}

function openAddTask()  { document.getElementById("modal-add").classList.add("active"); }
function closeAddTask() { document.getElementById("modal-add").classList.remove("active"); }
function closeModal(e)  { /* Ne pas fermer en cliquant à côté */ }

async function logout() {
    await API.post("/api/logout", {});
    window.location.href = "/landing.html";
}

init();