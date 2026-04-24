from datetime import datetime
import bcrypt

def hash_password(password):
    """Hache un mot de passe."""
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

def verify_password(password, hashed):
    """Vérifie un mot de passe contre son hash."""
    return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))

def create_user(username, email, password):
    """Crée un nouvel utilisateur."""
    return {
        "username": username,
        "email": email,
        "password": hash_password(password),
        "programme": "",
        "created_at": datetime.utcnow()
    }