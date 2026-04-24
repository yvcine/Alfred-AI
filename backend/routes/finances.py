from flask import Blueprint, request, jsonify, session
from services.mongodb import get_collection
from models.finance import create_operation
from config import COLLECTION_FINANCES
from bson import ObjectId
from datetime import datetime

finances_bp = Blueprint("finances", __name__)


def require_auth():
    if "user_id" not in session:
        return jsonify({"error": "Non connecté."}), 401
    return None


@finances_bp.route("/finances/solde-initial", methods=["GET"])
def get_solde_initial():
    auth = require_auth()
    if auth: return auth
    try:
        col = get_collection("finances_config")
        doc = col.find_one({"user_id": session["user_id"]})
        return jsonify({"solde_initial": doc["solde_initial"] if doc else 0}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@finances_bp.route("/finances/solde-initial", methods=["POST"])
def set_solde_initial():
    auth = require_auth()
    if auth: return auth
    try:
        data = request.get_json()
        val = float(data.get("solde_initial", 0))
        col = get_collection("finances_config")
        col.update_one(
            {"user_id": session["user_id"]},
            {"$set": {"user_id": session["user_id"], "solde_initial": val}},
            upsert=True
        )
        return jsonify({"solde_initial": val}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@finances_bp.route("/finances", methods=["GET"])
def get_finances():
    """Retourne toutes les opérations de l'utilisateur."""
    auth = require_auth()
    if auth: return auth

    try:
        col = get_collection(COLLECTION_FINANCES)
        ops = list(col.find({"user_id": session["user_id"]}).sort("date", -1))
        for op in ops:
            op["_id"] = str(op["_id"])
            # Sérialiser les dates datetime en string ISO
            for field in ("created_at", "updated_at"):
                if field in op and hasattr(op[field], "isoformat"):
                    op[field] = op[field].isoformat()
        return jsonify(ops), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@finances_bp.route("/finances", methods=["POST"])
def add_finance():
    """Crée une nouvelle opération."""
    auth = require_auth()
    if auth: return auth

    try:
        data = request.get_json()
        type_ = data.get("type", "").strip()
        description = data.get("description", "").strip()
        montant = data.get("montant")
        date = data.get("date", "").strip()
        categorie = data.get("categorie", "").strip()
        note = data.get("note", "").strip()

        if type_ not in ("revenu", "depense"):
            return jsonify({"error": "Type invalide."}), 400
        if not description:
            return jsonify({"error": "La description est obligatoire."}), 400
        if montant is None or float(montant) <= 0:
            return jsonify({"error": "Le montant doit être positif."}), 400
        if not date:
            return jsonify({"error": "La date est obligatoire."}), 400

        col = get_collection(COLLECTION_FINANCES)
        op = create_operation(session["user_id"], type_, description, montant, date, categorie, note)
        result = col.insert_one(op)
        op["_id"] = str(result.inserted_id)
        op["created_at"] = op["created_at"].isoformat()
        op["updated_at"] = op["updated_at"].isoformat()

        return jsonify(op), 201

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@finances_bp.route("/finances/<op_id>", methods=["PUT"])
def update_finance(op_id):
    """Modifie une opération existante."""
    auth = require_auth()
    if auth: return auth

    try:
        data = request.get_json()
        col = get_collection(COLLECTION_FINANCES)

        fields = {"updated_at": datetime.utcnow()}
        for key in ("type", "description", "montant", "date", "categorie", "note"):
            if key in data:
                fields[key] = data[key]

        if "type" in fields and fields["type"] not in ("revenu", "depense"):
            return jsonify({"error": "Type invalide."}), 400
        if "montant" in fields:
            fields["montant"] = float(fields["montant"])

        col.update_one(
            {"_id": ObjectId(op_id), "user_id": session["user_id"]},
            {"$set": fields}
        )

        return jsonify({"message": "Opération mise à jour."}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@finances_bp.route("/finances/<op_id>", methods=["DELETE"])
def delete_finance(op_id):
    """Supprime une opération."""
    auth = require_auth()
    if auth: return auth

    try:
        col = get_collection(COLLECTION_FINANCES)
        col.delete_one({"_id": ObjectId(op_id), "user_id": session["user_id"]})
        return jsonify({"message": "Opération supprimée."}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@finances_bp.route("/finances/summary", methods=["GET"])
def get_summary():
    """Retourne un résumé (total revenus, dépenses, solde) pour Alfred."""
    auth = require_auth()
    if auth: return auth

    try:
        col = get_collection(COLLECTION_FINANCES)
        ops = list(col.find({"user_id": session["user_id"]}))

        revenus = sum(float(op["montant"]) for op in ops if op.get("type") == "revenu")
        depenses = sum(float(op["montant"]) for op in ops if op.get("type") == "depense")

        return jsonify({
            "revenus": revenus,
            "depenses": depenses,
            "solde": revenus - depenses,
            "nb_operations": len(ops),
        }), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500