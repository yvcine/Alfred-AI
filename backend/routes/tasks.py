from flask import Blueprint, request, jsonify, session
from services.mongodb import get_collection
from models.task import create_task
from config import COLLECTION_TASKS
from bson import ObjectId
from datetime import datetime

tasks_bp = Blueprint("tasks", __name__)

def require_auth():
    if "user_id" not in session:
        return jsonify({"error": "Non connecté."}), 401
    return None

@tasks_bp.route("/tasks", methods=["GET"])
def get_tasks():
    auth = require_auth()
    if auth: return auth
    try:
        tasks = get_collection(COLLECTION_TASKS)
        user_tasks = list(tasks.find({"user_id": session["user_id"]}))
        for task in user_tasks:
            task["_id"] = str(task["_id"])
        return jsonify(user_tasks), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@tasks_bp.route("/tasks", methods=["POST"])
def add_task():
    auth = require_auth()
    if auth: return auth
    try:
        data = request.get_json()
        nom         = data.get("nom", "").strip()
        date        = data.get("date_echeance", None)
        priorite    = data.get("priorite", "normale")
        description = data.get("description", "")
        if description:
            description = description.strip()

        if not nom:
            return jsonify({"error": "Le nom de la tâche est obligatoire."}), 400

        tasks = get_collection(COLLECTION_TASKS)
        task  = create_task(session["user_id"], nom, date, priorite, description)
        result = tasks.insert_one(task)
        task["_id"] = str(result.inserted_id)
        return jsonify(task), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@tasks_bp.route("/tasks/<task_id>", methods=["PUT"])
def update_task(task_id):
    auth = require_auth()
    if auth: return auth
    try:
        data = request.get_json()
        tasks = get_collection(COLLECTION_TASKS)

        update_fields = {"updated_at": datetime.utcnow()}
        if "statut"      in data: update_fields["statut"]       = data["statut"]
        if "nom"         in data: update_fields["nom"]          = data["nom"]
        if "date_echeance" in data: update_fields["date_echeance"] = data["date_echeance"]
        if "priorite"    in data: update_fields["priorite"]     = data["priorite"]
        if "description" in data: update_fields["description"]  = data["description"]

        tasks.update_one(
            {"_id": ObjectId(task_id), "user_id": session["user_id"]},
            {"$set": update_fields}
        )
        return jsonify({"message": "Tâche mise à jour."}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@tasks_bp.route("/tasks/<task_id>", methods=["DELETE"])
def delete_task(task_id):
    auth = require_auth()
    if auth: return auth
    try:
        tasks = get_collection(COLLECTION_TASKS)
        tasks.delete_one({"_id": ObjectId(task_id), "user_id": session["user_id"]})
        return jsonify({"message": "Tâche supprimée."}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500