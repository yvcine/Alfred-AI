// settings.js
// Note : updateSidebarUser() et toggleSidebar() sont définies dans api.js

const PROFILE_FIELDS = [
    "prenom", "nom", "age", "ville", "langue",
    "situation", "domaine", "poste", "objectifs_pro",
    "diplome", "en_etudes", "programme", "objectifs_scolaires",
    "style_travail", "ton_prefere", "competences",
    "loisirs", "sport", "musique", "famille",
    "notes_perso", "liens"
];

let pendingAvatarData = null;
let removeAvatarFlag  = false;
let originalAccount   = { username: '', email: '' };

async function init() {
    await checkAuth();
    await loadAccount();
    await loadProfile();
}

// ─── CHARGEMENT ───────────────────────────────────────────────────────────────

async function loadAccount() {
    try {
        const res  = await fetch("/api/account", { credentials: "include" });
        const data = await res.json();
        if (!res.ok) return;
        if (data.username) document.getElementById("username").value = data.username;
        if (data.email)    document.getElementById("email").value    = data.email;
        originalAccount.username = data.username || '';
        originalAccount.email    = data.email    || '';
    } catch (e) {
        console.error("Erreur chargement compte:", e);
    }
}

async function loadProfile() {
    try {
        const res  = await fetch("/api/profile", { credentials: "include" });
        const data = await res.json();
        if (!res.ok) return;

        PROFILE_FIELDS.forEach(f => {
            const el = document.getElementById(f);
            if (el && data[f] !== undefined && data[f] !== null) {
                el.value = data[f];
            }
        });

        if (data.avatar) {
            showAvatarImage(data.avatar);
        } else {
            const prenom = data.prenom || data.username || "?";
            document.getElementById("avatar-initials").textContent = prenom.slice(0, 2).toUpperCase();
        }

        updateCompletion(data.completion ?? 0);
    } catch (e) {
        console.error("Erreur chargement profil:", e);
    }
}

// ─── AVATAR ───────────────────────────────────────────────────────────────────

function previewAvatar(event) {
    const file = event.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
        showToast("Image trop lourde (max 2 Mo)", "error");
        return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
        pendingAvatarData = e.target.result;
        removeAvatarFlag  = false;
        showAvatarImage(e.target.result);
    };
    reader.readAsDataURL(file);
}

function showAvatarImage(src) {
    document.getElementById("avatar-initials").style.display = "none";
    const img = document.getElementById("avatar-img");
    img.src = src;
    img.style.display = "block";
    document.getElementById("btn-remove-avatar").style.display = "inline-flex";
}

function removeAvatar() {
    document.getElementById("avatar-img").src = "";
    document.getElementById("avatar-img").style.display = "none";
    const initials = document.getElementById("avatar-initials");
    initials.style.display = "";
    initials.textContent = (document.getElementById("prenom").value || "?").slice(0, 2).toUpperCase();
    pendingAvatarData = null;
    removeAvatarFlag  = true;
    document.getElementById("btn-remove-avatar").style.display = "none";
    document.getElementById("avatar-input").value = "";
}

async function saveAvatar() {
    const payload = pendingAvatarData ? { avatar: pendingAvatarData } : removeAvatarFlag ? { avatar: "" } : null;
    if (!payload) return true;

    try {
        const res = await fetch("/api/profile/avatar", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify(payload)
        });
        if (res.ok) {
            const user = JSON.parse(localStorage.getItem("alfred_user") || "{}");
            if (pendingAvatarData) {
                user.avatar = pendingAvatarData;
            } else {
                delete user.avatar;
            }
            localStorage.setItem("alfred_user", JSON.stringify(user));
            updateSidebarUser(user);
            pendingAvatarData = null;
            removeAvatarFlag  = false;
        }
        return res.ok;
    } catch(e) {
        console.error("Erreur avatar:", e);
        return false;
    }
}

// ─── SAUVEGARDE GLOBALE ───────────────────────────────────────────────────────

async function saveAll() {
    clearError("account-error");

    const btn = document.querySelector('.btn-action');
    if (btn) { btn.disabled = true; btn.textContent = "Sauvegarde..."; }

    let ok = true;

    // 1. Avatar
    if (!await saveAvatar()) ok = false;

    // 2. Compte
    const username        = document.getElementById("username").value.trim();
    const email           = document.getElementById("email").value.trim();
    const currentPassword = document.getElementById("current-password").value;
    const newPassword     = document.getElementById("new-password").value;

    const accountPayload = {};
    if (username && username !== originalAccount.username) accountPayload.username = username;
    if (email    && email    !== originalAccount.email)    accountPayload.email    = email;
    if (newPassword) {
        accountPayload.current_password = currentPassword;
        accountPayload.new_password     = newPassword;
    }

    if (Object.keys(accountPayload).length > 0) {
        try {
            const res  = await fetch("/api/account", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify(accountPayload)
            });
            const data = await res.json();
            if (res.ok) {
                document.getElementById("current-password").value = "";
                document.getElementById("new-password").value     = "";
                const user = JSON.parse(localStorage.getItem("alfred_user") || "{}");
                if (username) { user.username = username; originalAccount.username = username; }
                if (email)    { originalAccount.email = email; }
                localStorage.setItem("alfred_user", JSON.stringify(user));
                updateSidebarUser(user);
            } else if (res.status === 400 && data.error === "Aucun changement détecté.") {
                // Pas un vrai échec — rien n'a changé
            } else {
                showError("account-error", data.error || "Erreur lors de la mise à jour du compte.");
                ok = false;
            }
        } catch(e) {
            console.error("Erreur compte:", e);
            ok = false;
        }
    }

    // 3. Profil
    const numericFields = new Set(["age"]);
    const profilePayload = {};
    PROFILE_FIELDS.forEach(f => {
        const el = document.getElementById(f);
        if (!el) return;
        const val = el.value.trim();
        if (numericFields.has(f) && val === "") return; // skip empty numeric
        if (val !== "") profilePayload[f] = val; // ne pas envoyer les champs vides
    });

    if (Object.keys(profilePayload).length === 0) {
        // Rien à sauvegarder dans le profil
    } else
    try {
        const res  = await fetch("/api/profile", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify(profilePayload)
        });
        const data = await res.json();
        if (res.ok) {
            updateCompletion(data.completion ?? 0);
            const user = JSON.parse(localStorage.getItem("alfred_user") || "{}");
            if (profilePayload.prenom) user.prenom = profilePayload.prenom;
            localStorage.setItem("alfred_user", JSON.stringify(user));
            updateSidebarUser(user);
        } else {
            console.error("Profile save failed:", res.status, data);
            // 400 = aucun champ valide, pas une vraie erreur
            if (res.status !== 400) ok = false;
        }
    } catch(e) {
        console.error("Erreur profil:", e);
        ok = false;
    }

    showToast(ok ? "Paramètres sauvegardés" : "Certaines modifications ont échoué", ok ? "success" : "error");

    if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" width="15" height="15"><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg> Sauvegarder';
    }
}

// ─── COMPLÉTION ───────────────────────────────────────────────────────────────

function updateCompletion(pct) {
    document.getElementById("completion-pct").textContent = `${pct}%`;
    document.getElementById("completion-bar").style.width = `${pct}%`;
}

// ─── EXPORT JSON ──────────────────────────────────────────────────────────────

async function exportData() {
    const btn = document.getElementById("export-btn");
    btn.disabled = true;
    btn.textContent = "Export en cours...";

    try {
        const [notes, tasks, events, finances, documents] = await Promise.all([
            API.get("/api/notes"),
            API.get("/api/tasks"),
            API.get("/api/events"),
            API.get("/api/finances"),
            API.get("/api/documents"),
        ]);

        const blob = new Blob([JSON.stringify({
            exported_at: new Date().toISOString(),
            notes, tasks, events, finances, documents
        }, null, 2)], { type: "application/json" });

        const url = URL.createObjectURL(blob);
        const a   = document.createElement("a");
        a.href = url;
        a.download = `alfred-export-${new Date().toISOString().split("T")[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast("Export téléchargé", "success");
    } catch (e) {
        showToast("Erreur lors de l'export", "error");
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Exporter en JSON';
    }
}

// ─── SUPPRESSION COMPTE ───────────────────────────────────────────────────────

function openDeleteModal() {
    document.getElementById("delete-password").value = "";
    clearError("delete-error");
    document.getElementById("modal-delete").classList.add("active");
}

function closeDeleteModal(event) {
    if (event && event.target !== document.getElementById("modal-delete")) return;
    document.getElementById("modal-delete").classList.remove("active");
}

async function deleteAccount() {
    clearError("delete-error");
    const password = document.getElementById("delete-password").value.trim();
    if (!password) { showError("delete-error", "Le mot de passe est requis."); return; }

    try {
        const res  = await fetch("/api/account", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ password })
        });
        const data = await res.json();
        if (res.ok) {
            window.location.href = "/landing.html";
        } else {
            showError("delete-error", data.error || "Erreur lors de la suppression.");
        }
    } catch(e) {
        showError("delete-error", "Erreur réseau : " + e.message);
    }
}

// ─── SUPPRESSION MÉMOIRES ─────────────────────────────────────────────────────

function openClearMemoriesModal() {
    document.getElementById("clear-memories-password").value = "";
    clearError("clear-memories-error");
    document.getElementById("modal-clear-memories").classList.add("active");
}

function closeClearMemoriesModal(event) {
    if (event && event.target !== document.getElementById("modal-clear-memories")) return;
    document.getElementById("modal-clear-memories").classList.remove("active");
}

async function clearAllMemories() {
    clearError("clear-memories-error");
    const password = document.getElementById("clear-memories-password").value.trim();
    if (!password) { showError("clear-memories-error", "Le mot de passe est requis."); return; }

    try {
        const res  = await fetch("/api/profile/memories", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ password })
        });
        const data = await res.json();
        if (res.ok) {
            document.getElementById("modal-clear-memories").classList.remove("active");
            showToast("Mémoires supprimées avec succès.", "success");
        } else {
            showError("clear-memories-error", data.error || "Erreur lors de la suppression des mémoires.");
        }
    } catch (e) {
        showError("clear-memories-error", "Erreur réseau : " + e.message);
    }
}

// ─── UTILITAIRES ──────────────────────────────────────────────────────────────

function showError(id, msg) { const el = document.getElementById(id); if (el) el.textContent = msg; }
function clearError(id)     { const el = document.getElementById(id); if (el) el.textContent = ""; }

function showToast(msg, type = "success") {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.className = `toast active toast-${type}`;
    setTimeout(() => { t.className = "toast"; }, 3000);
}

async function logout() {
    await API.post("/api/logout", {});
    window.location.href = "/landing.html";
}

init();