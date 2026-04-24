import os
from flask import Blueprint, request, jsonify, session
from services.mongodb import get_collection
from services.rag import extraire_texte, chunker, rechercher, formater_contexte_rag
from models.document import create_document
from config import COLLECTION_DOCUMENTS
from bson import ObjectId

documents_bp = Blueprint("documents", __name__)

# Dossier d'upload (relatif à la racine du projet)
UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "../../uploads")
TYPES_AUTORISES = {"pdf", "txt", "docx", "zip"}
TAILLE_MAX_MB = 10


def require_auth():
    """Vérifie si l'utilisateur est connecté."""
    if "user_id" not in session:
        return jsonify({"error": "Non connecté."}), 401
    return None


def dossier_user(user_id):
    """Retourne (et crée si besoin) le dossier uploads de l'utilisateur."""
    path = os.path.join(UPLOAD_DIR, user_id)
    os.makedirs(path, exist_ok=True)
    return path


# ─── GET /api/documents ────────────────────────────────────────────────────────

@documents_bp.route("/documents", methods=["GET"])
def get_documents():
    """Retourne la liste des documents de l'utilisateur."""
    auth = require_auth()
    if auth: return auth

    try:
        col = get_collection(COLLECTION_DOCUMENTS)
        docs = list(col.find(
            {"user_id": session["user_id"]},
            {"texte_extrait": 0, "chunks": 0}  # on n'envoie pas le texte brut
        ))
        for doc in docs:
            doc["_id"] = str(doc["_id"])
        return jsonify(docs), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─── POST /api/documents ───────────────────────────────────────────────────────

@documents_bp.route("/documents", methods=["POST"])
def upload_document():
    """Upload et indexe un document."""
    auth = require_auth()
    if auth: return auth

    try:
        if "fichier" not in request.files:
            return jsonify({"error": "Aucun fichier envoyé."}), 400

        fichier = request.files["fichier"]

        if not fichier.filename:
            return jsonify({"error": "Nom de fichier invalide."}), 400

        # Vérifier l'extension
        ext = fichier.filename.rsplit(".", 1)[-1].lower()
        if ext not in TYPES_AUTORISES:
            return jsonify({"error": f"Type non supporté. Acceptés : {', '.join(TYPES_AUTORISES)}"}), 400

        # Vérifier la taille
        fichier.seek(0, 2)
        taille_mb = fichier.tell() / (1024 * 1024)
        fichier.seek(0)
        if taille_mb > TAILLE_MAX_MB:
            return jsonify({"error": f"Fichier trop volumineux (max {TAILLE_MAX_MB} Mo)."}), 400

        user_id = session["user_id"]

        # Sauvegarder sur disque
        dossier = dossier_user(user_id)
        fichier_path = os.path.join(dossier, fichier.filename)
        fichier.save(fichier_path)

        # Extraire le texte
        texte = extraire_texte(fichier_path, ext)
        if not texte.strip():
            os.remove(fichier_path)
            return jsonify({"error": "Impossible d'extraire du texte de ce fichier."}), 400

        # Découper en chunks
        chunks = chunker(texte)

        # Sauvegarder dans MongoDB
        col = get_collection(COLLECTION_DOCUMENTS)
        doc = create_document(user_id, fichier.filename, fichier_path, ext, texte, chunks)
        result = col.insert_one(doc)
        doc["_id"] = str(result.inserted_id)

        # Ne pas renvoyer le texte complet dans la réponse
        doc.pop("texte_extrait", None)
        doc.pop("chunks", None)

        return jsonify(doc), 201

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─── DELETE /api/documents/<id> ────────────────────────────────────────────────

@documents_bp.route("/documents/<doc_id>", methods=["DELETE"])
def delete_document(doc_id):
    """Supprime un document (MongoDB + fichier disque)."""
    auth = require_auth()
    if auth: return auth

    try:
        col = get_collection(COLLECTION_DOCUMENTS)
        doc = col.find_one({"_id": ObjectId(doc_id), "user_id": session["user_id"]})

        if not doc:
            return jsonify({"error": "Document introuvable."}), 404

        # Supprimer le fichier sur disque
        if os.path.exists(doc["fichier_path"]):
            os.remove(doc["fichier_path"])

        # Supprimer de MongoDB
        col.delete_one({"_id": ObjectId(doc_id)})

        return jsonify({"message": "Document supprimé."}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─── POST /api/documents/search ───────────────────────────────────────────────

@documents_bp.route("/documents/search", methods=["POST"])
def search_documents():
    """Recherche dans les documents de l'utilisateur (TF-IDF)."""
    auth = require_auth()
    if auth: return auth

    try:
        data = request.get_json()
        query = data.get("query", "").strip()

        if not query:
            return jsonify({"error": "Query vide."}), 400

        col = get_collection(COLLECTION_DOCUMENTS)
        docs = list(col.find({"user_id": session["user_id"]}, {"chunks": 1}))

        resultats = rechercher(query, docs, top_k=3)

        return jsonify({"resultats": resultats}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─── GET /api/documents/context ───────────────────────────────────────────────

@documents_bp.route("/documents/context", methods=["POST"])
def get_rag_context():
    """
    Retourne le contexte RAG formaté pour une query.
    Utilisé par chat.py pour enrichir le prompt Gemini.
    """
    auth = require_auth()
    if auth: return auth

    try:
        data = request.get_json()
        query = data.get("query", "").strip()

        if not query:
            return jsonify({"contexte": ""}), 200

        col = get_collection(COLLECTION_DOCUMENTS)
        docs = list(col.find({"user_id": session["user_id"]}, {"chunks": 1}))

        resultats = rechercher(query, docs, top_k=3)
        contexte = formater_contexte_rag(resultats, query)

        return jsonify({"contexte": contexte}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500