function switchTab(tab, el) {
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".form-panel").forEach(p => p.classList.remove("active"));
    document.getElementById(`${tab}-panel`).classList.add("active");
    el.classList.add("active");
}

function showForgot() {
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".form-panel").forEach(p => p.classList.remove("active"));
    document.getElementById("forgot-panel").classList.add("active");
}

function showLogin() {
    document.querySelectorAll(".form-panel").forEach(p => p.classList.remove("active"));
    document.querySelectorAll(".tab")[0].classList.add("active");
    document.getElementById("login-panel").classList.add("active");
}

async function resetPassword() {
    const email     = document.getElementById("forgot-email").value.trim();
    const pw1       = document.getElementById("forgot-password").value.trim();
    const pw2       = document.getElementById("forgot-password2").value.trim();
    const errorEl   = document.getElementById("forgot-error");
    const successEl = document.getElementById("forgot-success");
    errorEl.style.display   = "none";
    successEl.style.display = "none";

    if (!email || !pw1 || !pw2) {
        errorEl.textContent  = "Tous les champs sont obligatoires.";
        errorEl.style.display = "block"; return;
    }
    if (pw1 !== pw2) {
        errorEl.textContent  = "Les mots de passe ne correspondent pas.";
        errorEl.style.display = "block"; return;
    }
    if (pw1.length < 6) {
        errorEl.textContent  = "Le mot de passe doit contenir au moins 6 caractères.";
        errorEl.style.display = "block"; return;
    }

    const { status, data } = await API.post("/api/reset-password", { email, new_password: pw1 });

    if (status === 200) {
        successEl.textContent  = "Mot de passe réinitialisé avec succès. Redirection...";
        successEl.style.display = "block";
        setTimeout(showLogin, 2000);
    } else {
        errorEl.textContent  = data.error || "Erreur lors de la réinitialisation.";
        errorEl.style.display = "block";
    }
}

async function login() {
    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value.trim();
    const errorEl = document.getElementById("login-error");
    errorEl.style.display = "none";

    if (!email || !password) {
        errorEl.textContent = "Tous les champs sont obligatoires.";
        errorEl.style.display = "block";
        return;
    }

    const { status, data } = await API.post("/api/login", { email, password });

    if (status === 200) {
        window.location.href = "/dashboard.html";
    } else {
        errorEl.textContent = data.error;
        errorEl.style.display = "block";
    }
}

async function register() {
    const username = document.getElementById("register-username").value.trim();
    const email = document.getElementById("register-email").value.trim();
    const password = document.getElementById("register-password").value.trim();
    const errorEl = document.getElementById("register-error");
    errorEl.style.display = "none";

    if (!username || !email || !password) {
        errorEl.textContent = "Tous les champs sont obligatoires.";
        errorEl.style.display = "block";
        return;
    }

    if (password.length < 6) {
        errorEl.textContent = "Le mot de passe doit contenir au moins 6 caractères.";
        errorEl.style.display = "block";
        return;
    }

    const { status, data } = await API.post("/api/register", { username, email, password });

    if (status === 201) {
        window.location.href = "/dashboard.html";
    } else {
        errorEl.textContent = data.error;
        errorEl.style.display = "block";
    }
}

async function logout() {
    await API.post("/api/logout", {});
    window.location.href = "/landing.html";
}

// Enter key
document.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
        const activePanel = document.querySelector(".form-panel.active").id;
        if (activePanel === "login-panel") login();
        else register();
    }
});

// Rediriger si déjà connecté
(async () => {
    const res = await fetch("/api/me", { credentials: "include" });
    if (res.ok) window.location.href = "/dashboard.html";
})();

// Vérifier si on arrive depuis #register
if (window.location.hash === "#register") {
    const registerTab = document.querySelectorAll(".tab")[1];
    switchTab("register", registerTab);
}