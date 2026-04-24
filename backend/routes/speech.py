# backend/routes/speech.py
#
# Routes vocales d'Alfred :
#   POST /api/speech/transcribe  → STT (audio → texte via Whisper)
#   POST /api/speech/synthesize  → TTS (texte → audio via gTTS)

from flask import Blueprint, request, jsonify, session
from services.speech import transcrire, synthetiser

speech_bp = Blueprint("speech", __name__)


def require_auth():
    if "user_id" not in session:
        return jsonify({"error": "Non connecté."}), 401
    return None


@speech_bp.route("/speech/transcribe", methods=["POST"])
def transcribe():
    """
    Reçoit un fichier audio et retourne la transcription Whisper.

    Body : multipart/form-data
        - audio : fichier audio (webm, wav, mp3, ogg)
        - langue : "francais" | "anglais" | "arabe" (optionnel, défaut: francais)
    """
    auth = require_auth()
    if auth: return auth

    if "audio" not in request.files:
        return jsonify({"error": "Fichier audio manquant."}), 400

    fichier = request.files["audio"]
    langue  = request.form.get("langue", "francais")

    audio_bytes = fichier.read()
    if not audio_bytes:
        return jsonify({"error": "Fichier audio vide."}), 400

    resultat = transcrire(audio_bytes, langue)

    if "error" in resultat and "texte" not in resultat:
        return jsonify(resultat), 500

    return jsonify(resultat), 200


@speech_bp.route("/speech/synthesize", methods=["POST"])
def synthesize():
    """
    Reçoit du texte et retourne de l'audio MP3 en base64.

    Body : JSON
        - texte  : texte à lire
        - langue : "francais" | "anglais" | "arabe" (optionnel)
    """
    auth = require_auth()
    if auth: return auth

    data   = request.get_json()
    texte  = data.get("texte", "").strip()
    langue = data.get("langue", "francais")

    if not texte:
        return jsonify({"error": "Texte manquant."}), 400

    resultat = synthetiser(texte, langue)
    return jsonify(resultat), 200