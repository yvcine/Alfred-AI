from datetime import datetime

def create_operation(user_id, type_, description, montant, date, categorie="", note=""):
    """Crée une nouvelle opération financière."""
    return {
        "user_id": user_id,
        "type": type_,              # "revenu" ou "depense"
        "description": description,
        "montant": float(montant),
        "date": date,               # "YYYY-MM-DD"
        "categorie": categorie,
        "note": note,
        "created_at": datetime.utcnow(),
        "updated_at": datetime.utcnow(),
    }