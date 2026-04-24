import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from flask import Flask, send_from_directory
from flask_cors import CORS
from config import FLASK_PORT, FLASK_DEBUG
from routes.auth import auth_bp
from routes.tasks import tasks_bp
from routes.events import events_bp
from routes.notes import notes_bp
from routes.chat import chat_bp
from routes.documents import documents_bp
from routes.profile import profile_bp
from routes.finances import finances_bp
from routes.speech import speech_bp
from routes.support import support_bp
from routes.account import account_bp

app = Flask(
    __name__,
    template_folder="../frontend",
    static_folder="../frontend"
)

app.secret_key = os.urandom(24)

CORS(app, supports_credentials=True)

# Enregistrer les blueprints
app.register_blueprint(auth_bp,       url_prefix="/api")
app.register_blueprint(tasks_bp,      url_prefix="/api")
app.register_blueprint(events_bp,     url_prefix="/api")
app.register_blueprint(notes_bp,      url_prefix="/api")
app.register_blueprint(chat_bp,       url_prefix="/api")
app.register_blueprint(documents_bp,  url_prefix="/api")
app.register_blueprint(profile_bp,    url_prefix="/api")
app.register_blueprint(finances_bp,   url_prefix="/api")
app.register_blueprint(speech_bp,     url_prefix="/api")
app.register_blueprint(support_bp,    url_prefix="/api")
app.register_blueprint(account_bp,    url_prefix="/api")

# Servir le frontend
@app.route("/")
def index():
    return send_from_directory("../frontend", "landing.html")

@app.route("/<path:filename>")
def serve_static(filename):
    return send_from_directory("../frontend", filename)

if __name__ == "__main__":
    print(f"🦇 Alfred AI lancé sur http://127.0.0.1:{FLASK_PORT}")
    app.run(host='0.0.0.0', port=FLASK_PORT, debug=FLASK_DEBUG)