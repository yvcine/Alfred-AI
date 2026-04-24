from flask import Blueprint, request, jsonify, session
from services.mongodb import get_collection
from models.event import create_event
from config import COLLECTION_EVENTS
from bson import ObjectId

events_bp = Blueprint("events", __name__)

def require_auth():
    if "user_id" not in session:
        return jsonify({"error": "Non connecté."}), 401
    return None


@events_bp.route("/events", methods=["GET"])
def get_events():
    auth = require_auth()
    if auth: return auth
    try:
        events = get_collection(COLLECTION_EVENTS)
        user_events = list(events.find({"user_id": session["user_id"]}))
        for event in user_events:
            event["_id"] = str(event["_id"])
        return jsonify(user_events), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@events_bp.route("/events", methods=["POST"])
def add_event():
    auth = require_auth()
    if auth: return auth
    try:
        data = request.get_json()
        nom         = data.get("nom", "").strip()
        date        = data.get("date", "").strip()
        heure_debut = data.get("heure_debut", "").strip()
        heure_fin   = data.get("heure_fin", "").strip()
        description = data.get("description", "").strip()

        if not nom or not date:
            return jsonify({"error": "Le nom et la date sont obligatoires."}), 400

        events = get_collection(COLLECTION_EVENTS)
        event = create_event(session["user_id"], nom, date, description, heure_debut, heure_fin)
        result = events.insert_one(event)
        event["_id"] = str(result.inserted_id)
        return jsonify(event), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@events_bp.route("/events/<event_id>", methods=["PUT"])
def update_event(event_id):
    auth = require_auth()
    if auth: return auth
    try:
        data = request.get_json()
        nom         = data.get("nom", "").strip()
        date        = data.get("date", "").strip()
        heure_debut = data.get("heure_debut", "").strip()
        heure_fin   = data.get("heure_fin", "").strip()
        description = data.get("description", "").strip()

        if not nom or not date:
            return jsonify({"error": "Le nom et la date sont obligatoires."}), 400

        events = get_collection(COLLECTION_EVENTS)
        events.update_one(
            {"_id": ObjectId(event_id), "user_id": session["user_id"]},
            {"$set": {"nom": nom, "date": date, "heure_debut": heure_debut, "heure_fin": heure_fin, "description": description}}
        )
        updated = events.find_one({"_id": ObjectId(event_id), "user_id": session["user_id"]})
        updated["_id"] = str(updated["_id"])
        return jsonify(updated), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@events_bp.route("/events/<event_id>", methods=["DELETE"])
def delete_event(event_id):
    auth = require_auth()
    if auth: return auth
    try:
        events = get_collection(COLLECTION_EVENTS)
        events.delete_one({"_id": ObjectId(event_id), "user_id": session["user_id"]})
        return jsonify({"message": "Événement supprimé."}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500