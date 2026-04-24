import os
from dotenv import load_dotenv

load_dotenv()

# Gemini
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
GEMINI_MODEL = "gemini-2.0-flash"
GEMINI_FALLBACK_MODEL = "gemini-2.5-flash"

# MongoDB
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/")
MONGO_DB_NAME = os.getenv("MONGO_DB_NAME", "alfred_ai_v1")

# Flask
FLASK_PORT = int(os.getenv("FLASK_PORT", 8080))
FLASK_DEBUG = os.getenv("FLASK_DEBUG", "false").lower() == "true"

# ElevenLabs
ELEVENLABS_API_KEY = os.getenv("ELEVENLABS_API_KEY")
ELEVENLABS_VOICE_ID = os.getenv("ELEVENLABS_VOICE_ID", "JBFqnCBsd6RMkjVDRZzb")  # George (multilingue)
ELEVENLABS_MODEL_ID = "eleven_multilingual_v2"

# Collections MongoDB
COLLECTION_USERS          = "users"
COLLECTION_TASKS          = "tasks"
COLLECTION_EVENTS         = "events"
COLLECTION_NOTES          = "notes"
COLLECTION_CONVERSATIONS  = "conversations"
COLLECTION_DOCUMENTS      = "documents"
COLLECTION_MEMORIES       = "memories"       # mémoires long terme d'Alfred
COLLECTION_FINANCES       = "finances"