# backend/routes/chat.py
from flask import Blueprint, request, jsonify, session
from services.mongodb import get_collection
from services.gemini import ask_gemini
from services.rag import rechercher, formater_contexte_rag
from services.memory import extraire_et_sauvegarder, get_memories_context
from config import (
    COLLECTION_CONVERSATIONS, COLLECTION_TASKS, COLLECTION_EVENTS,
    COLLECTION_NOTES, COLLECTION_DOCUMENTS, COLLECTION_USERS
)
from models.task import create_task
from models.event import create_event
from models.note import create_note
from models.finance import create_operation
from config import COLLECTION_FINANCES
from bson import ObjectId
from datetime import datetime
import threading

chat_bp = Blueprint("chat", __name__)


def require_auth():
    if "user_id" not in session:
        return jsonify({"error": "Non connecté."}), 401
    return None


def extraire_valeur(partie, cle):
    """Extrait proprement la valeur d'une partie 'cle: valeur' en ignorant le texte extra."""
    try:
        valeur = partie.split(f"{cle}:")[1].strip()
        return valeur.split("\n")[0].strip()
    except:
        return ""


def get_user_langue(user_id):
    """Récupère la langue préférée de l'utilisateur (défaut: francais)."""
    try:
        user = get_collection(COLLECTION_USERS).find_one(
            {"_id": ObjectId(user_id)},
            {"langue": 1}
        )
        langue = user.get("langue", "francais") if user else "francais"
        # Normaliser : "français" → "francais", "Français" → "francais"
        langue = langue.lower().strip()
        mapping = {
            "français": "francais", "french": "francais", "fr": "francais",
            "anglais": "anglais", "english": "anglais", "en": "anglais",
            "arabe": "arabe", "arabic": "arabe", "ar": "arabe",
        }
        return mapping.get(langue, langue)
    except:
        return "francais"


def get_user_context(user_id):
    tasks     = list(get_collection(COLLECTION_TASKS).find({"user_id": user_id}))
    events    = list(get_collection(COLLECTION_EVENTS).find({"user_id": user_id}))
    notes     = list(get_collection(COLLECTION_NOTES).find({"user_id": user_id}))
    documents = list(get_collection(COLLECTION_DOCUMENTS).find({"user_id": user_id}, {"nom": 1}))

    user = get_collection(COLLECTION_USERS).find_one(
        {"_id": ObjectId(user_id)},
        {"password": 0}
    )

    profil = ""
    if user:
        champs = [
            ("Nom",                    user.get("nom")),
            ("Prénom",                 user.get("prenom")),
            ("Âge",                    user.get("age")),
            ("Username",               user.get("username")),
            ("Situation",              user.get("situation")),
            ("Domaine",                user.get("domaine")),
            ("Poste",                  user.get("poste")),
            ("Objectifs pro",          user.get("objectifs_pro")),
            ("Diplôme",                user.get("diplome")),
            ("En études",              user.get("en_etudes")),
            ("Programme",              user.get("programme")),
            ("Objectifs scolaires",    user.get("objectifs_scolaires")),
            ("Style de travail",       user.get("style_travail")),
            ("Ton préféré",            user.get("ton_prefere")),
            ("Compétences",            user.get("competences")),
            ("Loisirs",                user.get("loisirs")),
            ("Sport",                  user.get("sport")),
            ("Musique",                user.get("musique")),
            ("Situation familiale",    user.get("famille")),
            ("Langue préférée",        user.get("langue")),
            ("Notes sur moi",          user.get("notes_perso")),
        ]
        lignes = [f"- {label} : {val}" for label, val in champs if val]
        if lignes:
            profil = "Profil de l'utilisateur :\n" + "\n".join(lignes) + "\n"

    doc_names = [d.get("nom", "Sans nom") for d in documents]

    context = f"""{profil}
Données actuelles :
- Tâches ({len(tasks)}) : {[t["nom"] for t in tasks]}
- Événements ({len(events)}) : {[e["nom"] for e in events]}
- Notes ({len(notes)}) : {[n["titre"] for n in notes]}
- Documents ({len(documents)}) : {doc_names}
"""
    return context


def get_rag_context(user_id, query):
    try:
        col = get_collection(COLLECTION_DOCUMENTS)
        docs = list(col.find({"user_id": user_id}, {"chunks": 1}))
        if not docs:
            return ""
        resultats = rechercher(query, docs, top_k=3)
        return formater_contexte_rag(resultats, query)
    except Exception:
        return ""


def parse_and_execute_action(response, user_id):
    premiere_ligne = response.strip().split("\n")[0].strip()

    if "ACTION: CREATE_TASK" in premiere_ligne:
        try:
            parts = premiere_ligne.split("|")
            nom  = extraire_valeur(parts[1], "nom")
            date = extraire_valeur(parts[2], "date")
            date = None if date == "null" else date
            task = create_task(user_id, nom, date)
            get_collection(COLLECTION_TASKS).insert_one(task)
            return f"✅ Tâche ajoutée : {nom}"
        except:
            return "✅ Tâche ajoutée."

    elif "ACTION: UPDATE_TASK_STATUS" in premiere_ligne:
        try:
            parts  = premiere_ligne.split("|")
            nom    = extraire_valeur(parts[1], "nom")
            statut = extraire_valeur(parts[2], "statut")
            statuts_valides = {"a_faire": "À faire", "en_cours": "En cours", "termine": "Terminé"}
            if statut not in statuts_valides:
                return "❌ Statut invalide. Utilise : a_faire, en_cours ou termine."
            result = get_collection(COLLECTION_TASKS).update_one(
                {"user_id": user_id, "nom": {"$regex": nom, "$options": "i"}},
                {"$set": {"statut": statut}}
            )
            if result.modified_count > 0:
                return f"✅ Tâche '{nom}' déplacée vers **{statuts_valides[statut]}**."
            return f"❌ Aucune tâche trouvée avec le nom '{nom}'."
        except:
            return "❌ Erreur lors du changement de statut."

    elif "ACTION: DELETE_TASK" in premiere_ligne:
        try:
            parts = premiere_ligne.split("|")
            nom  = extraire_valeur(parts[1], "nom")
            result = get_collection(COLLECTION_TASKS).delete_one({
                "user_id": user_id,
                "nom": {"$regex": nom, "$options": "i"}
            })
            if result.deleted_count > 0:
                return f"✅ Tâche supprimée : {nom}"
            return f"❌ Aucune tâche trouvée avec le nom '{nom}'"
        except:
            return "❌ Erreur lors de la suppression de la tâche."

    elif "ACTION: LIST_TASKS" in premiere_ligne:
        tasks = list(get_collection(COLLECTION_TASKS).find({"user_id": user_id}))
        if not tasks:
            return "Tu n'as aucune tâche pour le moment."
        return "📋 Tes tâches :\n" + "\n".join([f"- {t['nom']}" for t in tasks])

    elif "ACTION: CREATE_EVENT" in premiere_ligne:
        try:
            parts = premiere_ligne.split("|")
            nom  = extraire_valeur(parts[1], "nom")
            date = extraire_valeur(parts[2], "date")
            event = create_event(user_id, nom, date)
            get_collection(COLLECTION_EVENTS).insert_one(event)
            return f"📅 Événement ajouté : {nom} le {date}"
        except:
            return "📅 Événement ajouté."

    elif "ACTION: DELETE_EVENT" in premiere_ligne:
        try:
            parts = premiere_ligne.split("|")
            nom  = extraire_valeur(parts[1], "nom")
            result = get_collection(COLLECTION_EVENTS).delete_one({
                "user_id": user_id,
                "nom": {"$regex": nom, "$options": "i"}
            })
            if result.deleted_count > 0:
                return f"✅ Événement supprimé : {nom}"
            return f"❌ Aucun événement trouvé avec le nom '{nom}'"
        except:
            return "❌ Erreur lors de la suppression de l'événement."

    elif "ACTION: CREATE_NOTE" in premiere_ligne:
        try:
            parts = premiere_ligne.split("|")
            titre   = extraire_valeur(parts[1], "titre")
            contenu = extraire_valeur(parts[2], "contenu")
            note = create_note(user_id, titre, contenu)
            get_collection(COLLECTION_NOTES).insert_one(note)
            return f"📝 Note créée : {titre}"
        except:
            return "📝 Note créée."

    elif "ACTION: DELETE_NOTE" in premiere_ligne:
        try:
            parts = premiere_ligne.split("|")
            titre  = extraire_valeur(parts[1], "titre")
            result = get_collection(COLLECTION_NOTES).delete_one({
                "user_id": user_id,
                "titre": {"$regex": titre, "$options": "i"}
            })
            if result.deleted_count > 0:
                return f"✅ Note supprimée : {titre}"
            return f"❌ Aucune note trouvée avec le titre '{titre}'"
        except:
            return "❌ Erreur lors de la suppression de la note."

    elif "ACTION: LIST_DOCUMENTS" in premiere_ligne:
        documents = list(get_collection(COLLECTION_DOCUMENTS).find({"user_id": user_id}))
        if not documents:
            return "Tu n'as aucun document importé pour le moment."
        doc_names = [d.get("nom", "Sans nom") for d in documents]
        return "📄 Tes documents :\n" + "\n".join([f"- {name}" for name in doc_names])
    
    elif "ACTION: SUMMARIZE_DOCUMENT" in premiere_ligne:
        try:
            parts = premiere_ligne.split("|")
            nom = extraire_valeur(parts[1], "nom")
            col = get_collection(COLLECTION_DOCUMENTS)
            doc = col.find_one({
                "user_id": user_id,
                "nom": {"$regex": nom, "$options": "i"}
            })
            if not doc or not doc.get("chunks"):
                return f"❌ Document '{nom}' introuvable ou vide."
            chunks = doc["chunks"][:6]
            extrait = "\n\n".join(chunks)
            langue = get_user_langue(user_id)
            prompt_resume = f"Résume ce document de façon claire et structurée en {langue} :\n\n{extrait}"
            return ask_gemini(prompt_resume, [], langue)
        except Exception as e:
            return f"❌ Erreur lors du résumé : {str(e)}"
    elif "ACTION: LIST_FINANCES" in premiere_ligne:
        try:
            from config import COLLECTION_FINANCES
            col = get_collection(COLLECTION_FINANCES)
            ops = list(col.find({"user_id": user_id}).sort("date", -1))
            if not ops:
                return "Tu n'as aucune opération financière enregistrée pour le moment."
            revenus  = sum(float(op["montant"]) for op in ops if op.get("type") == "revenu")
            depenses = sum(float(op["montant"]) for op in ops if op.get("type") == "depense")
            solde    = revenus - depenses

            # Vérifier si l'utilisateur veut le détail des opérations
            detail_keywords = ["liste", "list", "détail", "detail", "toutes", "all", "opérations", "operations", "transactions"]
            veut_detail = any(k in response.lower() for k in detail_keywords)

            if veut_detail:
                lignes = [
                    f"- {'💵' if op.get('type')=='revenu' else '💸'} {op.get('description','?')} : {float(op['montant']):.2f} $ ({op.get('date','')})"
                    for op in ops[:10]
                ]
                suffix = f"\n_...et {len(ops)-10} autres opérations_" if len(ops) > 10 else ""
                return (
                    f"💰 **Résumé** — Solde : **{solde:.2f} $** (Revenus : {revenus:.2f} $ | Dépenses : {depenses:.2f} $)\n\n"
                    + "\n".join(lignes) + suffix
                )
            else:
                # Réponse courte — juste le solde et les totaux
                return (
                    f"💰 Solde : **{solde:.2f} $**\n"
                    f"- Revenus : {revenus:.2f} $\n"
                    f"- Dépenses : {depenses:.2f} $\n"
                    f"- {len(ops)} opération(s) enregistrée(s)"
                )
        except Exception as e:
            return f"❌ Erreur finances : {str(e)}"

    elif "ACTION: CREATE_FINANCE" in premiere_ligne:
        try:
            from datetime import date as date_today
            parts       = premiere_ligne.split("|")
            type_       = extraire_valeur(parts[1], "type").strip()
            montant     = float(extraire_valeur(parts[2], "montant").replace("$","").replace(",",".").strip())
            description = extraire_valeur(parts[3], "description").strip()
            date_str    = extraire_valeur(parts[4], "date").strip() if len(parts) > 4 else str(date_today.today())
            if not date_str or date_str == "null":
                date_str = str(date_today.today())
            from config import COLLECTION_FINANCES
            op = create_operation(user_id, type_, description, montant, date_str, "", "")
            get_collection(COLLECTION_FINANCES).insert_one(op)
            emoji = "💵" if type_ == "revenu" else "💸"
            return f"{emoji} {type_.capitalize()} enregistré : {description} — {montant:.2f} $"
        except Exception as e:
            return f"❌ Erreur lors de l'ajout : {str(e)}"

    elif "ACTION: DELETE_FINANCE" in premiere_ligne:
        try:
            from bson import ObjectId as ObjId
            from config import COLLECTION_FINANCES
            parts = premiere_ligne.split("|")
            id_   = extraire_valeur(parts[1], "id").strip()
            result = get_collection(COLLECTION_FINANCES).delete_one(
                {"_id": ObjId(id_), "user_id": user_id}
            )
            if result.deleted_count > 0:
                return "✅ Opération supprimée."
            return "❌ Opération introuvable."
        except Exception as e:
            return f"❌ Erreur suppression : {str(e)}"

    return response


@chat_bp.route("/chat", methods=["POST"])
def chat():
    auth = require_auth()
    if auth: return auth

    try:
        data    = request.get_json()
        message = data.get("message", "").strip()

        if not message:
            return jsonify({"error": "Message vide."}), 400

        user_id = session["user_id"]
        langue  = get_user_langue(user_id)

        conversations = get_collection(COLLECTION_CONVERSATIONS)
        history_docs  = list(conversations.find(
            {"user_id": user_id}
        ).sort("created_at", -1).limit(20))
        history_docs.reverse()  # remettre dans l'ordre chronologique

        history = []
        for doc in history_docs:
            history.append({"role": "user",  "parts": [doc["message"]]})
            history.append({"role": "model", "parts": [doc["response"]]})

        context      = get_user_context(user_id)
        memories     = get_memories_context(user_id)
        rag_context  = get_rag_context(user_id, message)

        full_message = f"{context}{memories}{rag_context}\nMessage de l'utilisateur : {message}"

        raw_response   = ask_gemini(full_message, history, langue)
        final_response = parse_and_execute_action(raw_response, user_id)

        conversations.insert_one({
            "user_id":    user_id,
            "message":    message,
            "response":   final_response,
            "created_at": datetime.utcnow()
        })

        t = threading.Thread(
            target=extraire_et_sauvegarder,
            args=(user_id, message),
            daemon=True
        )
        t.start()

        return jsonify({"response": final_response}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@chat_bp.route("/chat/history", methods=["GET"])
def get_history():
    auth = require_auth()
    if auth: return auth

    try:
        conversations = get_collection(COLLECTION_CONVERSATIONS)
        history = list(conversations.find(
            {"user_id": session["user_id"]}
        ).sort("created_at", 1).limit(1500))

        for doc in history:
            doc["_id"] = str(doc["_id"])

        return jsonify(history), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@chat_bp.route("/chat/clear", methods=["DELETE"])
def clear_history():
    auth = require_auth()
    if auth: return auth

    try:
        conversations = get_collection(COLLECTION_CONVERSATIONS)
        conversations.delete_many({"user_id": session["user_id"]})
        return jsonify({"message": "Historique effacé."}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500