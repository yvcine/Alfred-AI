# backend/routes/support.py
 
from flask import Blueprint, request, jsonify, session
from config import GEMINI_API_KEY, GEMINI_MODEL, FLASK_PORT, MONGO_DB_NAME, ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID, ELEVENLABS_MODEL_ID
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import os
 
support_bp = Blueprint("support", __name__)
 
PLACEHOLDER_KEYS = {
    "votre_clef_api_gemini_ici",
    "votre_clef_api_elevenlabs_ici",
    "collez_votre_clé_gemini_ici",
    "collez_votre_clé_elevenlabs_ici",
}
 
def is_real_key(key):
    """Retourne True seulement si la clé est définie et non un placeholder."""
    return bool(key) and key.strip().lower() not in PLACEHOLDER_KEYS
 
CONTACT_EMAIL = "2734800@collegelacite.ca"
 
 
def require_auth():
    if "user_id" not in session:
        return jsonify({"error": "Non connecté."}), 401
    return None
 
 
# ─── GET /api/support/status ─────────────────────────────────────────────────
 
@support_bp.route("/support/status", methods=["GET"])
def system_status():
    auth = require_auth()
    if auth:
        return auth
 
    status = {
        "flask":          True,
        "port":           FLASK_PORT,
        "gemini_model":   GEMINI_MODEL,
        "gemini_key_set": is_real_key(GEMINI_API_KEY),
        "gemini":         False,
        "mongo":          False,
        "mongo_db":       MONGO_DB_NAME,
        "elevenlabs_key_set": is_real_key(ELEVENLABS_API_KEY),
        "elevenlabs_voice_id": ELEVENLABS_VOICE_ID,
        "elevenlabs_model": ELEVENLABS_MODEL_ID,
        "elevenlabs":     False,
    }
 
    # Vérifier MongoDB
    try:
        from services.mongodb import get_collection
        from config import COLLECTION_USERS
        col = get_collection(COLLECTION_USERS)
        col.find_one({}, {"_id": 1})
        status["mongo"] = True
    except Exception:
        status["mongo"] = False
 
    # Vérifier Gemini (vérifier config sans appel API)
    try:
        from google import genai as google_genai
        if not is_real_key(GEMINI_API_KEY):
            raise ValueError("GEMINI_API_KEY est vide ou placeholder")
        google_genai.Client(api_key=GEMINI_API_KEY)
        status["gemini"] = True
    except Exception as e:
        print(f"[SUPPORT] Erreur Gemini: {str(e)}")
        status["gemini"] = False
 
    # Vérifier ElevenLabs (vérifier config sans appel API)
    try:
        if not is_real_key(ELEVENLABS_API_KEY):
            raise ValueError("ELEVENLABS_API_KEY est vide ou placeholder")
        if not ELEVENLABS_VOICE_ID:
            raise ValueError("ELEVENLABS_VOICE_ID est vide")
        status["elevenlabs"] = True
    except Exception as e:
        print(f"[SUPPORT] Erreur ElevenLabs: {str(e)}")
        status["elevenlabs"] = False
 
    return jsonify(status), 200
 
 
# ─── POST /api/support/contact ───────────────────────────────────────────────
 
@support_bp.route("/support/contact", methods=["POST"])
def send_contact():
    auth = require_auth()
    if auth:
        return auth
 
    try:
        data     = request.get_json()
        sujet    = data.get("sujet", "autre")
        priorite = data.get("priorite", "normale")
        message  = data.get("message", "").strip()
 
        if not message:
            return jsonify({"error": "Le message est vide."}), 400
 
        # Récupérer infos utilisateur
        from bson import ObjectId
        from services.mongodb import get_collection
        from config import COLLECTION_USERS
        col       = get_collection(COLLECTION_USERS)
        user      = col.find_one({"_id": ObjectId(session["user_id"])}, {"password": 0})
        prenom    = user.get("prenom", "") if user else ""
        nom       = user.get("nom", "") if user else ""
        username  = session.get("username", "Inconnu")
        full_name = f"{prenom} {nom}".strip() or username
 
        SUJET_LABELS = {
            "bug":        "Bug",
            "suggestion": "Suggestion",
            "question":   "Question",
            "autre":      "Autre",
        }
        PRIORITE_LABELS = {
            "basse":   "Basse",
            "normale": "Normale",
            "haute":   "Haute",
        }
 
        sujet_label    = SUJET_LABELS.get(sujet, sujet)
        priorite_label = PRIORITE_LABELS.get(priorite, priorite)
 
        email_subject = f"[Alfred AI] {sujet_label} — Priorité {priorite_label}"
        email_body = (
            "Alfred AI — Message de support\n"
            "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n"
            f"De       : {full_name} ({username})\n"
            f"Sujet    : {sujet_label}\n"
            f"Priorité : {priorite_label}\n\n"
            "Message :\n"
            f"{message}\n\n"
            "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n"
            "Envoyé depuis Alfred AI (Collège La Cité — Capstone 2026)"
        )
 
        _send_email(CONTACT_EMAIL, email_subject, email_body)
 
        return jsonify({"message": "Message envoyé avec succès."}), 200
 
    except Exception as e:
        return jsonify({"error": str(e)}), 500
 
 
def _send_email(to: str, subject: str, body: str):
    """Envoie un email via SMTP Outlook TLS (port 587)."""
 
    smtp_host = os.getenv("SMTP_HOST", "smtp.office365.com")
    smtp_port = int(os.getenv("SMTP_PORT", 587))
    smtp_user = os.getenv("SMTP_USER", "")
    smtp_pass = os.getenv("SMTP_PASS", "")
    from_addr = os.getenv("SMTP_FROM", smtp_user)
 
    if not smtp_user or not smtp_pass:
        raise ValueError(
            "Les variables SMTP_USER et SMTP_PASS sont manquantes dans le fichier .env."
        )
 
    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"]    = from_addr
    msg["To"]      = to
    msg.attach(MIMEText(body, "plain", "utf-8"))
 
    with smtplib.SMTP(smtp_host, smtp_port) as server:
        server.ehlo()
        server.starttls()
        server.ehlo()
        server.login(smtp_user, smtp_pass)
        server.sendmail(from_addr, [to], msg.as_string())
 