from flask import Blueprint, request, jsonify, session
from services.mongodb import get_collection
from config import COLLECTION_USERS, COLLECTION_MEMORIES
from bson import ObjectId

profile_bp = Blueprint("profile", __name__)

# Tous les champs du profil universel
PROFILE_FIELDS = [
    "prenom", "nom", "age", "ville", "langue",
    "situation", "domaine", "poste", "objectifs_pro",
    "diplome", "en_etudes", "programme", "objectifs_scolaires",
    "style_travail", "ton_prefere", "competences",
    "loisirs", "sport", "musique", "famille",
    "notes_perso", "liens", "username"
]

TOTAL_FIELDS = len(PROFILE_FIELDS)


def require_auth():
    if "user_id" not in session:
        return jsonify({"error": "Non connecté."}), 401
    return None


def compute_completion(user: dict) -> int:
    """Retourne le % de complétion du profil (0-100)."""
    filled = sum(
        1 for f in PROFILE_FIELDS
        if user.get(f) and str(user[f]).strip() != ""
    )
    return round((filled / TOTAL_FIELDS) * 100)


# ─── GET /api/profile ─────────────────────────────────────────────────────────

@profile_bp.route("/profile", methods=["GET"])
def get_profile():
    auth = require_auth()
    if auth: return auth

    try:
        col  = get_collection(COLLECTION_USERS)
        user = col.find_one({"_id": ObjectId(session["user_id"])}, {"password": 0})

        if not user:
            return jsonify({"error": "Utilisateur introuvable."}), 404

        user["_id"]          = str(user["_id"])
        user["completion"]   = compute_completion(user)
        user["total_fields"] = TOTAL_FIELDS
        return jsonify(user), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─── PUT /api/profile ─────────────────────────────────────────────────────────

@profile_bp.route("/profile", methods=["PUT"])
def update_profile():
    auth = require_auth()
    if auth: return auth

    try:
        data = request.get_json()

        update_fields = {}
        for champ in PROFILE_FIELDS:
            if champ in data:
                update_fields[champ] = data[champ]

        if not update_fields:
            return jsonify({"error": "Aucun champ valide à mettre à jour."}), 400

        col = get_collection(COLLECTION_USERS)
        col.update_one(
            {"_id": ObjectId(session["user_id"])},
            {"$set": update_fields}
        )

        user = col.find_one({"_id": ObjectId(session["user_id"])}, {"password": 0})
        return jsonify({
            "message":      "Profil mis à jour.",
            "completion":   compute_completion(user),
            "total_fields": TOTAL_FIELDS
        }), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─── GET /api/profile/memories ────────────────────────────────────────────────

@profile_bp.route("/profile/memories", methods=["GET"])
def get_memories():
    auth = require_auth()
    if auth: return auth

    try:
        col      = get_collection(COLLECTION_MEMORIES)
        memories = list(col.find(
            {"user_id": session["user_id"]},
            {"fait": 1, "created_at": 1}
        ).sort("created_at", -1))

        for m in memories:
            m["_id"] = str(m["_id"])

        return jsonify(memories), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─── DELETE /api/profile/memories/<id> ───────────────────────────────────────

@profile_bp.route("/profile/memories/<memory_id>", methods=["DELETE"])
def delete_memory(memory_id):
    auth = require_auth()
    if auth: return auth

    try:
        col = get_collection(COLLECTION_MEMORIES)
        col.delete_one({"_id": ObjectId(memory_id), "user_id": session["user_id"]})
        return jsonify({"message": "Mémoire supprimée."}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─── DELETE /api/profile/memories ────────────────────────────────────────────

@profile_bp.route("/profile/memories", methods=["DELETE"])
def clear_memories():
    auth = require_auth()
    if auth: return auth

    try:
        data = request.get_json()
        password = data.get("password", "").strip()

        if not password:
            return jsonify({"error": "Le mot de passe est requis pour confirmer."}), 400

        users = get_collection(COLLECTION_USERS)
        user  = users.find_one({"_id": ObjectId(session["user_id"])})

        if not user:
            return jsonify({"error": "Utilisateur introuvable."}), 404

        from models.user import verify_password
        if not verify_password(password, user["password"]):
            return jsonify({"error": "Mot de passe incorrect."}), 401

        col = get_collection(COLLECTION_MEMORIES)
        col.delete_many({"user_id": session["user_id"]})
        return jsonify({"message": "Mémoires effacées."}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ─── POST /api/profile/avatar ────────────────────────────────────────────────

import base64
from flask import request as flask_request

@profile_bp.route("/profile/avatar", methods=["POST"])
def upload_avatar():
    auth = require_auth()
    if auth: return auth

    try:
        data = flask_request.get_json()
        avatar_data = data.get("avatar", "")

        # Valider que c'est bien une image base64
        if not avatar_data.startswith("data:image/"):
            return jsonify({"error": "Format d'image invalide."}), 400

        col = get_collection(COLLECTION_USERS)
        col.update_one(
            {"_id": ObjectId(session["user_id"])},
            {"$set": {"avatar": avatar_data}}
        )

        return jsonify({"message": "Photo de profil mise à jour.", "avatar": avatar_data}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500