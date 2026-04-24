from datetime import datetime

def create_memory(user_id, fait):
    """Crée une nouvelle entrée mémoire pour un utilisateur."""
    return {
        "user_id": user_id,
        "fait": fait,               # ex: "S'appelle Yacine"
        "created_at": datetime.utcnow()
    }