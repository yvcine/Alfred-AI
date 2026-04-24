# backend/services/memory.py
from google import genai
from google.genai import types
from config import GEMINI_API_KEY, GEMINI_MODEL
from services.mongodb import get_collection
from models.memory import create_memory
from config import COLLECTION_MEMORIES

client = genai.Client(api_key=GEMINI_API_KEY)

EXTRACTION_PROMPT = """
Tu es un extracteur de mémoire personnelle pour Alfred, un assistant intelligent. Analyse le message de l'utilisateur et extrait TOUS les faits utiles pour mieux l'aider à l'avenir.

IMPORTANT : Le message peut être en français, anglais, arabe, darija algérien, ou tout autre langue ou dialecte. Tu dois comprendre le message quelle que soit la langue, et toujours écrire les faits extraits EN FRANÇAIS.

Faits à extraire (si présents) :
- Identité : prénom, nom, surnom, âge
- Situation professionnelle : poste, entreprise, secteur, collègues
- Études : programme, session, université/collège, spécialisation
- Cours : cours suivis, cours difficiles, cours aimés
- Projets : noms de projets, sujets de travaux, deadlines
- Objectifs : académiques, professionnels, personnels
- Préférences : façon de travailler, outils utilisés, compétences
- Habitudes : moment de travail préféré, méthode d'étude ou de travail
- Vie personnelle : famille, loisirs, voyages prévus, animaux
- Contexte utile : événements importants à venir, contraintes, équipe

Règles :
- Réponds UNIQUEMENT avec une liste de faits, un par ligne, format : "Fait: <fait>"
- Écris TOUJOURS les faits en français, peu importe la langue du message
- Si aucun fait mémorisable n'est détectable, réponds exactement : "RIEN"
- Maximum 5 faits par message
- Faits concis (moins de 15 mots chacun)
- Ne PAS inclure : humeur passagère, météo, anecdotes sans valeur future

Exemples de bons faits :
Fait: S'appelle Marie
Fait: Travaille comme infirmière au CHUM
Fait: Prépare un voyage au Japon en août
Fait: A un chien qui s'appelle Bruno
Fait: Préfère les réponses courtes et directes
Fait: A une réunion importante lundi matin
Fait: Travaille mieux le soir
Fait: Aime le football et écoute Soolking
Fait: Gère une agence qui s'appelle CoreMind
Fait: Étudie l'intelligence artificielle au collège
"""


def extraire_et_sauvegarder(user_id, message_user):
    try:
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=message_user,
            config=types.GenerateContentConfig(
                system_instruction=EXTRACTION_PROMPT,
                max_output_tokens=200
            )
        )

        texte = response.text.strip()
        print(f"[MEMORY] user={user_id} | gemini={texte[:100]}")  # log temporaire

        if texte == "RIEN" or not texte:
            return

        col = get_collection(COLLECTION_MEMORIES)
        faits_existants = set(
            m["fait"] for m in col.find({"user_id": user_id}, {"fait": 1})
        )

        for ligne in texte.split("\n"):
            ligne = ligne.strip()
            if not ligne.startswith("Fait:"):
                continue

            fait = ligne.replace("Fait:", "").strip()

            if not fait or fait in faits_existants:
                continue

            debut = fait[:15].lower()
            doublon = any(m.lower().startswith(debut) for m in faits_existants)
            if doublon:
                continue

            col.insert_one(create_memory(user_id, fait))
            faits_existants.add(fait)
            print(f"[MEMORY] ✅ Sauvegardé: {fait}")

    except Exception as e:
        print(f"[MEMORY] ❌ Erreur: {e}")  # plus silencieux


def get_memories_context(user_id):
    try:
        col = get_collection(COLLECTION_MEMORIES)
        memories = list(col.find(
            {"user_id": user_id},
            {"fait": 1}
        ).sort("created_at", -1).limit(150))

        if not memories:
            return ""

        faits = "\n".join([f"- {m['fait']}" for m in memories])
        return f"\nMémoire persistante (ce que tu sais déjà sur l'utilisateur — utilise ces infos naturellement) :\n{faits}\n"

    except Exception:
        return ""