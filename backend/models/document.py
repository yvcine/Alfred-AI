from datetime import datetime

def create_document(user_id, nom, fichier_path, type_fichier, texte_extrait, chunks):
    """Crée un nouveau document."""
    return {
        "user_id": user_id,
        "nom": nom,                         # nom original du fichier
        "fichier_path": fichier_path,       # chemin sur disque
        "type_fichier": type_fichier,       # pdf, txt, docx, zip
        "texte_extrait": texte_extrait,     # texte brut complet
        "chunks": chunks,                   # liste de strings (paragraphes)
        "taille_chunks": len(chunks),
        "created_at": datetime.utcnow()
    }