from datetime import datetime

def create_event(user_id, nom, date, description="", heure_debut="", heure_fin=""):
    return {
        "user_id":     user_id,
        "nom":         nom,
        "date":        date,
        "heure_debut": heure_debut,
        "heure_fin":   heure_fin,
        "description": description,
        "created_at":  datetime.utcnow()
    }