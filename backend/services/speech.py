# backend/services/speech.py
#
# Service vocal d'Alfred — Speech-to-Text (Whisper) + Text-to-Speech (ElevenLabs)
#
# STT : OpenAI Whisper (fine-tuné ou base selon disponibilité)
# TTS : ElevenLabs API (voix IA naturelle, multilingue)
#
# Installation :
#   pip install openai-whisper elevenlabs torch
#   brew install ffmpeg  (Mac) / apt install ffmpeg (Linux)

import os
import re
import io
import base64
import tempfile

# ── Modèle Whisper ──────────────────────────────────────────────────────────
WHISPER_FINETUNED_PATH = os.path.join(
    os.path.dirname(__file__), "..", "..", "whisper_finetune", "alfred-whisper"
)

_whisper_finetuned = None   # Pipeline HuggingFace — FR/EN
_whisper_base = None        # openai-whisper — AR et fallback


def _charger_whisper_finetuned():
    """Charge le modèle fine-tuné (FR/EN) une seule fois."""
    global _whisper_finetuned
    if _whisper_finetuned is not None:
        return _whisper_finetuned

    if os.path.isdir(WHISPER_FINETUNED_PATH):
        try:
            from transformers import pipeline
            _whisper_finetuned = pipeline(
                "automatic-speech-recognition",
                model=WHISPER_FINETUNED_PATH,
                chunk_length_s=30,
                stride_length_s=5,
            )
            print("✅ Whisper fine-tuné chargé depuis", WHISPER_FINETUNED_PATH)
            return _whisper_finetuned
        except Exception as e:
            print(f"⚠️ Impossible de charger le modèle fine-tuné ({e}), fallback sur whisper-small.")

    return None


def _charger_whisper_base():
    """Charge whisper-small de base (AR + fallback) une seule fois."""
    global _whisper_base
    if _whisper_base is not None:
        return _whisper_base

    import whisper
    _whisper_base = whisper.load_model("small")
    print("✅ Whisper-small (base) chargé.")
    return _whisper_base


def _choisir_modele(langue: str):
    """
    Choisit le bon modèle selon la langue :
    - Arabe → whisper-small base (fine-tuné pas entraîné sur l'arabe)
    - FR/EN → fine-tuné si disponible, sinon base
    """
    if langue == "arabe":
        print("🔄 Arabe détecté → Whisper base utilisé.")
        return _charger_whisper_base(), "base"

    model = _charger_whisper_finetuned()
    if model is not None:
        return model, "finetuned"

    return _charger_whisper_base(), "base"


# ── Mapping langue → code ────────────────────────────────────────────────────
LANGUES = {
    "francais": {"whisper": "fr", "elevenlabs": "fr"},
    "anglais":  {"whisper": "en", "elevenlabs": "en"},
    "arabe":    {"whisper": "ar", "elevenlabs": "ar"},
}
LANGUE_DEFAUT = LANGUES["francais"]


# ════════════════════════════════════════════════════════════════════════════
# STT — Speech-to-Text (Whisper, inchangé)
# ════════════════════════════════════════════════════════════════════════════

def transcrire(audio_bytes: bytes, langue: str = "francais") -> dict:
    """
    Transcrit un fichier audio en texte avec Whisper.

    Paramètres :
        audio_bytes : contenu du fichier audio (webm, wav, mp3, ogg...)
        langue      : "francais" | "anglais" | "arabe"

    Retourne :
        {"texte": "...", "langue": "fr", "modele": "finetuned|base"}
    ou
        {"error": "..."}
    """
    lang_config = LANGUES.get(langue, LANGUE_DEFAUT)

    try:
        model, modele = _choisir_modele(langue)

        with tempfile.NamedTemporaryFile(suffix=".webm", delete=False) as tmp:
            tmp.write(audio_bytes)
            tmp_path = tmp.name

        try:
            # Pipeline HuggingFace (modèle fine-tuné) vs API Whisper classique
            if hasattr(model, "task"):
                # Pipeline transformers — modèle fine-tuné alfred-whisper
                result = model(tmp_path, generate_kwargs={"language": lang_config["whisper"]})
                texte = result["text"].strip()
            else:
                # openai-whisper classique (base)
                result = model.transcribe(
                    tmp_path,
                    language=lang_config["whisper"],
                    fp16=False,
                    temperature=0.0,
                    no_speech_threshold=0.5,
                )
                texte = result["text"].strip()
        finally:
            os.unlink(tmp_path)

        if not texte:
            return {"error": "Aucune parole détectée."}

        return {
            "texte": texte,
            "langue": lang_config["whisper"],
            "modele": modele,
        }

    except ImportError:
        return {"error": "Whisper non installé. Lance : pip install openai-whisper"}
    except Exception as e:
        return {"error": f"Erreur STT : {str(e)}"}


# ════════════════════════════════════════════════════════════════════════════
# TTS — Text-to-Speech (ElevenLabs)
# ════════════════════════════════════════════════════════════════════════════

def _nettoyer_texte(texte: str) -> str:
    """Nettoie le texte avant synthèse : retire markdown, emojis, balises ACTION."""
    texte = re.sub(r'ACTION:\s*\w+[^\n]*', '', texte)
    texte = re.sub(r'\*{1,2}(.*?)\*{1,2}', r'\1', texte)
    texte = re.sub(r'_{1,2}(.*?)_{1,2}', r'\1', texte)
    texte = re.sub(r'[^\x00-\x7F\u00C0-\u024F\u0600-\u06FF\s\.\,\!\?\:\;\-\(\)\'\""]', '', texte)
    texte = re.sub(r'\s+', ' ', texte).strip()
    return texte


def synthetiser(texte: str, langue: str = "francais") -> dict:
    """
    Convertit du texte en audio MP3 via ElevenLabs.

    Retourne :
        {"audio_base64": "...", "format": "mp3"}
    ou
        {"error": "...", "fallback": True, "texte": "...", "langue": "fr"}
        → le frontend utilisera Web Speech API en fallback
    """
    from config import ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID, ELEVENLABS_MODEL_ID

    texte_propre = _nettoyer_texte(texte)

    if not texte_propre:
        return {"error": "Texte vide.", "fallback": True}

    if not ELEVENLABS_API_KEY:
        print("⚠️ ELEVENLABS_API_KEY manquante, fallback Web Speech API.")
        return {
            "fallback": True,
            "texte": texte_propre,
            "langue": LANGUES.get(langue, LANGUE_DEFAUT)["elevenlabs"],
        }

    # Limiter à 5000 caractères (limite ElevenLabs)
    if len(texte_propre) > 5000:
        texte_propre = texte_propre[:4997] + "..."

    try:
        import requests

        url = f"https://api.elevenlabs.io/v1/text-to-speech/{ELEVENLABS_VOICE_ID}"

        headers = {
            "xi-api-key": ELEVENLABS_API_KEY,
            "Content-Type": "application/json",
            "Accept": "audio/mpeg",
        }

        payload = {
            "text": texte_propre,
            "model_id": ELEVENLABS_MODEL_ID,
            "voice_settings": {
                "stability": 0.5,
                "similarity_boost": 0.75,
                "style": 0.0,
                "use_speaker_boost": True,
            },
        }

        response = requests.post(url, headers=headers, json=payload, timeout=15)

        if response.status_code != 200:
            print(f"⚠️ ElevenLabs erreur {response.status_code}: {response.text}")
            return {
                "fallback": True,
                "texte": texte_propre,
                "langue": LANGUES.get(langue, LANGUE_DEFAUT)["elevenlabs"],
            }

        audio_b64 = base64.b64encode(response.content).decode("utf-8")

        return {
            "audio_base64": audio_b64,
            "format": "mp3",
        }

    except Exception as e:
        print(f"⚠️ Erreur ElevenLabs : {e}")
        return {
            "error": str(e),
            "fallback": True,
            "texte": texte_propre,
            "langue": LANGUES.get(langue, LANGUE_DEFAUT)["elevenlabs"],
        }