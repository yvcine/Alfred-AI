from flask import Blueprint, request, jsonify, session
from services.mongodb import get_collection
from models.user import hash_password, verify_password
from config import (
    COLLECTION_USERS, COLLECTION_TASKS, COLLECTION_EVENTS,
    COLLECTION_NOTES, COLLECTION_CONVERSATIONS, COLLECTION_DOCUMENTS,
    COLLECTION_MEMORIES, COLLECTION_FINANCES
)
from bson import ObjectId

account_bp = Blueprint("account", __name__)


def require_auth():
    if "user_id" not in session:
        return jsonify({"error": "Non connecté."}), 401
    return None


# ─── PUT /api/account ─────────────────────────────────────────────────────────

@account_bp.route("/account", methods=["PUT"])
def update_account():
    """Modifier username, email, et/ou mot de passe."""
    auth = require_auth()
    if auth: return auth

    try:
        data = request.get_json()
        users = get_collection(COLLECTION_USERS)
        user  = users.find_one({"_id": ObjectId(session["user_id"])})

        if not user:
            return jsonify({"error": "Utilisateur introuvable."}), 404

        update = {}

        # Username
        new_username = data.get("username", "").strip()
        if new_username and new_username != user.get("username"):
            if users.find_one({"username": new_username}):
                return jsonify({"error": "Ce nom d'utilisateur est déjà pris."}), 409
            update["username"] = new_username

        # Email
        new_email = data.get("email", "").strip()
        if new_email and new_email != user.get("email"):
            if users.find_one({"email": new_email}):
                return jsonify({"error": "Cet email est déjà utilisé."}), 409
            update["email"] = new_email

        # Mot de passe
        current_password = data.get("current_password", "").strip()
        new_password     = data.get("new_password", "").strip()

        if new_password:
            if not current_password:
                return jsonify({"error": "Le mot de passe actuel est requis."}), 400
            if not verify_password(current_password, user["password"]):
                return jsonify({"error": "Mot de passe actuel incorrect."}), 401
            if len(new_password) < 6:
                return jsonify({"error": "Le nouveau mot de passe doit contenir au moins 6 caractères."}), 400
            update["password"] = hash_password(new_password)

        if not update:
            return jsonify({"error": "Aucun changement détecté."}), 400

        users.update_one({"_id": ObjectId(session["user_id"])}, {"$set": update})

        # Mettre à jour la session si username changé
        if "username" in update:
            session["username"] = update["username"]

        return jsonify({"message": "Compte mis à jour avec succès."}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─── GET /api/account ─────────────────────────────────────────────────────────

@account_bp.route("/account", methods=["GET"])
def get_account():
    """Retourne les infos du compte (sans mot de passe)."""
    auth = require_auth()
    if auth: return auth

    try:
        users = get_collection(COLLECTION_USERS)
        user  = users.find_one(
            {"_id": ObjectId(session["user_id"])},
            {"password": 0}
        )
        if not user:
            return jsonify({"error": "Utilisateur introuvable."}), 404

        user["_id"] = str(user["_id"])
        return jsonify(user), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─── DELETE /api/account ──────────────────────────────────────────────────────

@account_bp.route("/account", methods=["DELETE"])
def delete_account():
    """Supprimer le compte et toutes les données associées."""
    auth = require_auth()
    if auth: return auth

    try:
        data = request.get_json()
        password = data.get("password", "").strip()

        if not password:
            return jsonify({"error": "Le mot de passe est requis pour confirmer la suppression."}), 400

        users = get_collection(COLLECTION_USERS)
        user  = users.find_one({"_id": ObjectId(session["user_id"])})

        if not user:
            return jsonify({"error": "Utilisateur introuvable."}), 404

        if not verify_password(password, user["password"]):
            return jsonify({"error": "Mot de passe incorrect."}), 401

        uid = session["user_id"]

        # Supprimer toutes les données
        get_collection(COLLECTION_TASKS).delete_many({"user_id": uid})
        get_collection(COLLECTION_EVENTS).delete_many({"user_id": uid})
        get_collection(COLLECTION_NOTES).delete_many({"user_id": uid})
        get_collection(COLLECTION_CONVERSATIONS).delete_many({"user_id": uid})
        get_collection(COLLECTION_DOCUMENTS).delete_many({"user_id": uid})
        get_collection(COLLECTION_MEMORIES).delete_many({"user_id": uid})
        get_collection(COLLECTION_FINANCES).delete_many({"user_id": uid})

        # Supprimer l'utilisateur
        users.delete_one({"_id": ObjectId(uid)})

        session.clear()
        return jsonify({"message": "Compte supprimé avec succès."}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500