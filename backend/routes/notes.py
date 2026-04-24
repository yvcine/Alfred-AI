from flask import Blueprint, request, jsonify, session
from services.mongodb import get_collection
from models.note import create_note
from config import COLLECTION_NOTES
from bson import ObjectId
from datetime import datetime

notes_bp = Blueprint("notes", __name__)

def require_auth():
    """Vérifie si l'utilisateur est connecté."""
    if "user_id" not in session:
        return jsonify({"error": "Non connecté."}), 401
    return None


@notes_bp.route("/notes", methods=["GET"])
def get_notes():
    """Retourne toutes les notes de l'utilisateur."""
    auth = require_auth()
    if auth: return auth

    try:
        notes = get_collection(COLLECTION_NOTES)
        user_notes = list(notes.find({"user_id": session["user_id"]}))
        for note in user_notes:
            note["_id"] = str(note["_id"])
        return jsonify(user_notes), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@notes_bp.route("/notes", methods=["POST"])
def add_note():
    """Crée une nouvelle note."""
    auth = require_auth()
    if auth: return auth

    try:
        data = request.get_json()
        titre = data.get("titre", "").strip()
        contenu = data.get("contenu", "").strip()

        if not titre:
            return jsonify({"error": "Le titre est obligatoire."}), 400

        notes = get_collection(COLLECTION_NOTES)
        note = create_note(session["user_id"], titre, contenu)
        result = notes.insert_one(note)
        note["_id"] = str(result.inserted_id)

        return jsonify(note), 201

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@notes_bp.route("/notes/<note_id>", methods=["PUT"])
def update_note(note_id):
    """Met à jour une note."""
    auth = require_auth()
    if auth: return auth

    try:
        data = request.get_json()
        notes = get_collection(COLLECTION_NOTES)

        update_fields = {"updated_at": datetime.utcnow()}
        if "titre" in data:
            update_fields["titre"] = data["titre"]
        if "contenu" in data:
            update_fields["contenu"] = data["contenu"]

        notes.update_one(
            {"_id": ObjectId(note_id), "user_id": session["user_id"]},
            {"$set": update_fields}
        )

        return jsonify({"message": "Note mise à jour."}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@notes_bp.route("/notes/<note_id>", methods=["DELETE"])
def delete_note(note_id):
    """Supprime une note."""
    auth = require_auth()
    if auth: return auth

    try:
        notes = get_collection(COLLECTION_NOTES)
        notes.delete_one({"_id": ObjectId(note_id), "user_id": session["user_id"]})
        return jsonify({"message": "Note supprimée."}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500