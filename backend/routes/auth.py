from flask import Blueprint, request, jsonify, session
from services.mongodb import get_collection
from models.user import create_user, verify_password
from config import COLLECTION_USERS

auth_bp = Blueprint("auth", __name__)

@auth_bp.route("/register", methods=["POST"])
def register():
    """Inscription d'un nouvel utilisateur."""
    try:
        data = request.get_json()
        username = data.get("username", "").strip()
        email = data.get("email", "").strip()
        password = data.get("password", "").strip()

        # Validation
        if not username or not email or not password:
            return jsonify({"error": "Tous les champs sont obligatoires."}), 400

        if len(password) < 6:
            return jsonify({"error": "Le mot de passe doit contenir au moins 6 caractères."}), 400

        users = get_collection(COLLECTION_USERS)

        # Vérifier si l'email existe déjà
        if users.find_one({"email": email}):
            return jsonify({"error": "Cet email est déjà utilisé."}), 409

        # Créer l'utilisateur
        user = create_user(username, email, password)
        result = users.insert_one(user)

        session["user_id"] = str(result.inserted_id)
        session["username"] = username

        return jsonify({"message": "Compte créé avec succès.", "username": username}), 201

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@auth_bp.route("/login", methods=["POST"])
def login():
    """Connexion d'un utilisateur."""
    try:
        data = request.get_json()
        email = data.get("email", "").strip()
        password = data.get("password", "").strip()

        if not email or not password:
            return jsonify({"error": "Email et mot de passe obligatoires."}), 400

        users = get_collection(COLLECTION_USERS)
        user = users.find_one({"email": email})

        if not user or not verify_password(password, user["password"]):
            return jsonify({"error": "Email ou mot de passe incorrect."}), 401

        session["user_id"] = str(user["_id"])
        session["username"] = user["username"]

        return jsonify({"message": "Connexion réussie.", "username": user["username"]}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@auth_bp.route("/reset-password", methods=["POST"])
def reset_password():
    """Réinitialisation du mot de passe via email."""
    try:
        data = request.get_json()
        email = data.get("email", "").strip()
        new_password = data.get("new_password", "").strip()

        if not email or not new_password:
            return jsonify({"error": "Tous les champs sont obligatoires."}), 400

        if len(new_password) < 6:
            return jsonify({"error": "Le mot de passe doit contenir au moins 6 caractères."}), 400

        from models.user import hash_password
        users = get_collection(COLLECTION_USERS)
        user = users.find_one({"email": email})

        if not user:
            return jsonify({"error": "Aucun compte trouvé avec cet email."}), 404

        users.update_one(
            {"email": email},
            {"$set": {"password": hash_password(new_password)}}
        )

        return jsonify({"message": "Mot de passe réinitialisé avec succès."}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@auth_bp.route("/logout", methods=["POST"])
def logout():
    """Déconnexion."""
    session.clear()
    return jsonify({"message": "Déconnecté avec succès."}), 200


@auth_bp.route("/me", methods=["GET"])
def me():
    if "user_id" not in session:
        return jsonify({"error": "Non connecté."}), 401
    try:
        from bson import ObjectId
        col  = get_collection(COLLECTION_USERS)
        user = col.find_one({"_id": ObjectId(session["user_id"])}, {"password": 0})
        return jsonify({
            "user_id":  session["user_id"],
            "username": session["username"],
            "prenom":   user.get("prenom", "") if user else "",
            "avatar":   user.get("avatar", "") if user else "",
        }), 200
    except Exception:
        return jsonify({"user_id": session["user_id"], "username": session["username"]}), 200