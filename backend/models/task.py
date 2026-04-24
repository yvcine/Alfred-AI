from datetime import datetime

def create_task(user_id, nom, date=None, priorite="normale", description=None):
    """Crée une nouvelle tâche."""
    return {
        "user_id":      user_id,
        "nom":          nom,
        "statut":       "a_faire",
        "priorite":     priorite,
        "description":  description or None,
        "date_echeance": date,
        "created_at":   datetime.utcnow(),
        "updated_at":   datetime.utcnow()
    }