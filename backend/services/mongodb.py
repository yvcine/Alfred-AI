from pymongo import MongoClient
from config import MONGO_URI, MONGO_DB_NAME

# Connexion MongoDB
client = MongoClient(MONGO_URI)
db = client[MONGO_DB_NAME]

def get_collection(collection_name):
    """Retourne une collection MongoDB."""
    return db[collection_name]

def ping():
    """Vérifie si MongoDB est accessible."""
    try:
        client.admin.command("ping")
        return True
    except Exception:
        return False