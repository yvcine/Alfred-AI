<div align="center">

# 🤖 Alfred AI

**Assistant personnel intelligent — Collège La Cité · Hiver 2026**

*Gérez vos tâches, notes, finances, événements et documents avec un assistant IA conversationnel.*

---

![Python](https://img.shields.io/badge/Python-3.11-blue?style=flat-square&logo=python)
![Flask](https://img.shields.io/badge/Flask-Backend-lightgrey?style=flat-square&logo=flask)
![MongoDB](https://img.shields.io/badge/MongoDB-Base_de_données-green?style=flat-square&logo=mongodb)
![Gemini](https://img.shields.io/badge/Gemini_Flash-IA-orange?style=flat-square&logo=google)
![ElevenLabs](https://img.shields.io/badge/ElevenLabs-Voix-purple?style=flat-square)

</div>

---

## 📥 Télécharger et lancer Alfred

> **Aucune expérience technique requise.** Suivez les étapes dans l'ordre.

---

## Étape 0 — Télécharger le projet et le modèle vocal

### Le code (GitHub)

1. Allez sur 👉 [github.com/yvcine/Alfred-AI](https://github.com/yvcine/Alfred-AI)
2. Cliquez sur le bouton vert **`Code`** → **`Download ZIP`**
3. Décompressez le fichier ZIP téléchargé
4. Vous avez maintenant un dossier **`Alfred-AI`** sur votre ordinateur

---

### Le modèle vocal (HuggingFace)

1. Allez sur 👉 [huggingface.co/yvcine/Alfred-AI](https://huggingface.co/yvcine/Alfred-AI)
2. Cliquez sur l'onglet **"Files and versions"**
3. Téléchargez **tous les fichiers** un par un (cliquez sur chaque fichier → icône téléchargement ↓)
4. Placez tous ces fichiers dans le dossier : `Alfred-AI/whisper_finetune/alfred-whisper/`

> 💡 Si le dossier `alfred-whisper` n'existe pas, créez-le manuellement.

---

## Étape 1 — Installer les prérequis

### macOS

Ouvrez le **Terminal** (Cmd + Espace → tapez "Terminal" → Entrée).

#### Option A — Avec Homebrew (recommandé)

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
brew install python
brew tap mongodb/brew
brew install mongodb-community
```

#### Option B — Manuel

- **Python :** [python.org/downloads](https://www.python.org/downloads/)
- **MongoDB :** [mongodb.com/try/download/community](https://www.mongodb.com/try/download/community) → choisir "macOS"

---

### Windows

Ouvrez **PowerShell en administrateur** (touche Windows → "PowerShell" → clic droit → "Exécuter en tant qu'administrateur").

#### Option A — Avec Winget (recommandé)

```powershell
winget install Python.Python.3.11
winget install MongoDB.Server
```
> Fermez et rouvrez PowerShell après l'installation.

#### Option B — Manuel

- **Python :** [python.org/downloads](https://www.python.org/downloads/) — cochez **"Add Python to PATH"**
- **MongoDB :** [mongodb.com/try/download/community](https://www.mongodb.com/try/download/community) → choisir "Windows"

---

## Étape 2 — Obtenir vos clés API

### Clé Gemini (Google)

1. Allez sur [aistudio.google.com](https://aistudio.google.com/)
2. Connectez-vous avec un compte Google
3. Cliquez sur **"Get API Key"** → **"Create API key"**
4. Copiez la clé : `AIzaSyXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX`

### Clé ElevenLabs (voix d'Alfred)

1. Créez un compte sur [elevenlabs.io](https://elevenlabs.io/) (gratuit)
2. Cliquez sur votre profil → **"API Keys"** → **"Create API Key"**
3. Copiez la clé : `sk_XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX`

---

## Étape 3 — Ouvrir un terminal dans le dossier Alfred-AI

**macOS**
```bash
cd ~/Downloads/Alfred-AI
```

**Windows**
```powershell
cd C:\Users\VotreNom\Downloads\Alfred-AI
```

---

## Étape 4 — Créer et activer un environnement virtuel

**macOS**
```bash
python3 -m venv venv
source venv/bin/activate
```

**Windows**
```powershell
python -m venv venv
venv\Scripts\activate
```

> ⚠️ **Windows** — si vous obtenez une erreur de politique d'exécution :
> ```powershell
> Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
> ```
> Puis relancez `venv\Scripts\activate`.

✅ Vous verrez `(venv)` apparaître au début de votre ligne de commande.

---

## Étape 5 — Installer les dépendances

```bash
pip install -r requirements.txt
```

> ⚠️ `openai-whisper` et `torch` peuvent prendre plusieurs minutes à installer — c'est normal.

---

## Étape 6 — Configurer le fichier `.env`

**macOS**
```bash
cp .env.example .env
open -e .env
```

**Windows**
```powershell
copy .env.example .env
notepad .env
```

Remplissez vos clés :

```
GEMINI_API_KEY=collez_votre_clé_gemini_ici
ELEVENLABS_API_KEY=collez_votre_clé_elevenlabs_ici
MONGO_URI=mongodb://localhost:27017/
MONGO_DB_NAME=alfred_ai_v1
FLASK_PORT=8080
```

> `MONGO_URI`, `MONGO_DB_NAME` et `FLASK_PORT` — ne changez rien.

---

## Étape 7 — Démarrer MongoDB

**macOS (Homebrew)**
```bash
brew services start mongodb-community
```

**macOS (sans Homebrew)**
```bash
mkdir -p ~/data/db
mongod --dbpath ~/data/db
```

**Windows**
```powershell
net start MongoDB
```

---

## Étape 8 — Lancer Alfred

**macOS**
```bash
python3 backend/app.py
```

**Windows**
```powershell
python backend/app.py
```

---

## Étape 9 — Ouvrir Alfred dans le navigateur

Ouvrez **Chrome** et allez sur :

## → [http://127.0.0.1:8080](http://127.0.0.1:8080)

Créez un compte et commencez à utiliser Alfred.

---

## Arrêter Alfred

Dans le terminal : **Ctrl + C**

```bash
deactivate
```

---

## Relancer Alfred (les fois suivantes)

**macOS**
```bash
cd ~/Downloads/Alfred-AI
source venv/bin/activate
brew services start mongodb-community
python3 backend/app.py
```

**Windows**
```powershell
cd C:\Users\VotreNom\Downloads\Alfred-AI
venv\Scripts\activate
net start MongoDB
python backend/app.py
```

---

## ❓ Problèmes fréquents

| Problème | Solution |
|---|---|
| `python: command not found` | Utilisez `python3` (macOS) |
| `pip: command not found` | Utilisez `pip3` (macOS) |
| Erreur MongoDB | Vérifiez que MongoDB est démarré (étape 7) |
| Page blanche / erreur 500 | Vérifiez vos clés dans `.env` |
| Port 8080 déjà utilisé | Changez `FLASK_PORT=8081` dans `.env` |
| Erreur politique d'exécution (Windows) | Voir note étape 4 |
| Installation lente | Normal — `torch` et `whisper` sont volumineux |

---

## 📁 Structure du projet

```
Alfred-AI/
├── backend/            ← Serveur Flask (Python)
├── frontend/           ← Interface HTML/CSS/JS
├── whisper_finetune/   ← Modèle vocal fine-tuné
├── requirements.txt    ← Dépendances Python
├── .env.example        ← Modèle de configuration
└── .env                ← Votre configuration (ne pas partager)
```

---

## 👥 Équipe

| Nom | Rôle |
|---|---|
| **Mohamed Yacine Tarfi** | Chef de projet · Full-stack · Architecture · IA |
| **Abderaouf Benhama** | Backend · API Flask · Base de données |
| **Cheikhouna Mbodji** | Intégration Gemini · Prompt engineering · Comportement IA |
| **Thiery Fongang Chendjou** | Pipeline vocal · Whisper · ElevenLabs · Mémoire conversationnelle |

**Superviseure :** Stéphanie Ntumba Kahindo
**Programme :** Intelligence artificielle en informatique — Collège La Cité · Hiver 2026