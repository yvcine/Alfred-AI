// Fonctions utilitaires pour les appels API

const API = {
    async get(endpoint) {
        const res = await fetch(endpoint, {
            credentials: "include"
        });
        return res.json();
    },

    async post(endpoint, data) {
        const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify(data)
        });
        return { status: res.status, data: await res.json() };
    },

    async put(endpoint, data) {
        const res = await fetch(endpoint, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify(data)
        });
        return { status: res.status, data: await res.json() };
    },

    async delete(endpoint) {
        const res = await fetch(endpoint, {
            method: "DELETE",
            credentials: "include"
        });
        return { status: res.status, data: await res.json() };
    }
};

// Vérifier si l'utilisateur est connecté
async function checkAuth() {
    const res = await fetch("/api/me", { credentials: "include" });
    if (!res.ok) {
        window.location.href = "/landing.html";
        return;
    }
    const user = await res.json();
    // Stocker le user pour que la sidebar puisse l'afficher sur toutes les pages
    try { localStorage.setItem('alfred_user', JSON.stringify(user)); } catch(e) {}
    updateSidebarUser(user);
    return user;
}

// Mettre à jour le nom/avatar dans la sidebar
function updateSidebarUser(user) {
    if (!user) {
        try { user = JSON.parse(localStorage.getItem('alfred_user')); } catch(e) {}
    }
    if (!user) return;
    const n = user.display_name || user.prenom || user.username || '';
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
}

// Appel immédiat au chargement pour pré-remplir depuis le cache localStorage
// (évite le flash "Mon compte" pendant que checkAuth() charge)
(function() {
    try {
        const sidebar = document.getElementById('sidebar');
        if (sidebar && localStorage.getItem('sidebar-open') === 'true') {
            sidebar.classList.add('is-open');
            document.body.classList.add('sidebar-open');
        }
    } catch(e) {}
    updateSidebarUser(null);
})();

// ─── MODAL DE CONFIRMATION GÉNÉRIQUE ────────────────────────────────────────────

/**
 * Affiche une modale de confirmation et retourne true/false selon l'action de l'utilisateur
 * @param {string} title - Titre de la modal
 * @param {string} message - Message de confirmation
 * @returns {Promise<boolean>} true si confirmé, false sinon
 */
async function showConfirmModal(title = "Confirmer", message = "Êtes-vous sûr ?") {
    return new Promise((resolve) => {
        // Créer la modale si elle n'existe pas
        let modal = document.getElementById("modal-confirm-generic");
        if (!modal) {
            const overlay = document.createElement("div");
            overlay.id = "modal-confirm-generic";
            overlay.className = "modal-overlay";
            overlay.innerHTML = `
                <div class="modal modal--danger">
                    <div class="modal-header">
                        <h3 id="confirm-title">Confirmer</h3>
                        <button class="modal-close" onclick="document.getElementById('modal-confirm-generic').classList.remove('active')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        </button>
                    </div>
                    <p id="confirm-message" class="modal-warning"></p>
                    <div class="modal-actions">
                        <button class="btn-secondary" onclick="confirmModalReject()">Annuler</button>
                        <button class="btn-danger" onclick="confirmModalAccept()">Confirmer</button>
                    </div>
                </div>
            `;
            document.body.appendChild(overlay);
            modal = overlay;
        }

        // Mettre à jour le contenu
        document.getElementById("confirm-title").textContent = title;
        document.getElementById("confirm-message").textContent = message;

        // Stocker la fonction de résolution
        window._confirmResolve = (result) => {
            modal.classList.remove("active");
            resolve(result);
        };

        // Afficher la modale
        modal.classList.add("active");
    });
}

function confirmModalAccept() {
    if (window._confirmResolve) window._confirmResolve(true);
}

function confirmModalReject() {
    if (window._confirmResolve) window._confirmResolve(false);
}