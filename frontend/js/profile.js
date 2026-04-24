// profile.js — lecture seule

const SITUATION_LABELS = {
    employe: "Employé(e)", travailleur_autonome: "Travailleur(se) autonome / Freelance",
    entrepreneur: "Entrepreneur(e)", etudiant: "Étudiant(e)",
    chercheur_emploi: "En recherche d'emploi", retraite: "Retraité(e)", autre: "Autre"
};
const STYLE_LABELS = {
    matin: "Productif le matin", soir: "Productif le soir", nuit: "Travaille mieux la nuit",
    par_blocs: "Par blocs de concentration", en_continu: "En continu, longues sessions"
};
const TON_LABELS = {
    professionnel: "Professionnel et formel", amical: "Amical et décontracté",
    direct: "Direct et concis", pedagogique: "Pédagogique et détaillé",
    motivant: "Motivant et encourageant"
};
const FAMILLE_LABELS = {
    celibataire: "Célibataire", en_couple: "En couple",
    marie: "Marié(e)", parent: "Parent", autre: "Autre"
};
const EN_ETUDES_LABELS = { oui: "Oui", non: "Non" };

async function init() {
    await checkAuth();
    await loadProfile();
}

async function loadProfile() {
    const data = await API.get("/api/profile");
    if (!data) return;

    // Titre & avatar
    const prenom = data.prenom || "";
    const nom    = data.nom    || "";
    const name   = [prenom, nom].filter(Boolean).join(" ") || data.username || "Mon profil";

    document.getElementById("profile-title").textContent = name;
    document.getElementById("profile-name").textContent  = name;

    const avatar = document.getElementById("profile-avatar");
    if (data.avatar) {
        avatar.innerHTML = `<img src="${data.avatar}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" />`;
        avatar.style.padding = "0";
    } else {
        avatar.textContent = name.slice(0, 2).toUpperCase();
    }

    // Meta (poste + ville)
    const meta = [data.poste, data.ville].filter(Boolean).join(" · ") || "Aucune info renseignée";
    document.getElementById("profile-meta").textContent = meta;

    // Complétion
    const pct = data.completion ?? 0;
    document.getElementById("completion-pct").textContent = `${pct}%`;
    document.getElementById("completion-bar").style.width = `${pct}%`;

    // Sections
    renderSection("info-identite", [
        { label: "Âge",              value: data.age   },
        { label: "Ville",            value: data.ville },
        { label: "Langue préférée",  value: data.langue },
    ]);

    renderSection("info-pro", [
        { label: "Situation",          value: SITUATION_LABELS[data.situation] || data.situation },
        { label: "Domaine",            value: data.domaine },
        { label: "Poste",              value: data.poste },
        { label: "Objectifs pro",      value: data.objectifs_pro },
    ]);

    renderSection("info-etudes", [
        { label: "Diplôme",            value: data.diplome },
        { label: "En cours d'études",  value: EN_ETUDES_LABELS[data.en_etudes] || data.en_etudes },
        { label: "Programme",          value: data.programme },
        { label: "Objectifs scolaires",value: data.objectifs_scolaires },
    ]);

    renderSection("info-style", [
        { label: "Style de travail",   value: STYLE_LABELS[data.style_travail] || data.style_travail },
        { label: "Ton préféré",        value: TON_LABELS[data.ton_prefere]     || data.ton_prefere },
        { label: "Compétences",        value: data.competences },
    ]);

    renderSection("info-perso", [
        { label: "Loisirs",            value: data.loisirs },
        { label: "Sport",              value: data.sport },
        { label: "Musique",            value: data.musique },
        { label: "Situation familiale",value: FAMILLE_LABELS[data.famille] || data.famille },
    ]);

    renderSection("info-notes", [
        { label: "Notes pour Alfred",  value: data.notes_perso },
        { label: "Liens",              value: data.liens },
    ]);
}

function renderSection(containerId, items) {
    const container = document.getElementById(containerId);
    const filled = items.filter(i => i.value && String(i.value).trim() !== "");

    if (filled.length === 0) {
        container.innerHTML = `<p class="info-empty">Aucune information renseignée — <a href="/settings.html" style="color:var(--accent-bright)">compléter</a></p>`;
        return;
    }

    container.innerHTML = filled.map(i => `
        <div class="info-item">
            <span class="info-label">${i.label}</span>
            <span class="info-value">${escHtml(String(i.value))}</span>
        </div>
    `).join("");
}

function escHtml(str) {
    return str.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}

async function logout() {
    await API.post("/api/logout", {});
    window.location.href = "/landing.html";
}

init();