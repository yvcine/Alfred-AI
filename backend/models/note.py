from datetime import datetime

def create_note(user_id, titre, contenu=""):
    """Crée une nouvelle note."""
    return {
        "user_id": user_id,
        "titre": titre,
        "contenu": contenu,
        "created_at": datetime.utcnow(),
        "updated_at": datetime.utcnow()
    }