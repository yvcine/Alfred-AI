import os
import zipfile
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
import numpy as np

# Extraction de texte selon le type
try:
    import pdfplumber
    PDF_SUPPORT = True
except ImportError:
    PDF_SUPPORT = False

try:
    from docx import Document as DocxDocument
    DOCX_SUPPORT = True
except ImportError:
    DOCX_SUPPORT = False


# ─── EXTRACTION DE TEXTE ───────────────────────────────────────────────────────

def extraire_texte(fichier_path, type_fichier):
    """Extrait le texte brut d'un fichier selon son type."""
    try:
        if type_fichier == "txt":
            return _extraire_txt(fichier_path)
        elif type_fichier == "pdf":
            return _extraire_pdf(fichier_path)
        elif type_fichier == "docx":
            return _extraire_docx(fichier_path)
        elif type_fichier == "zip":
            return _extraire_zip(fichier_path)
        else:
            return ""
    except Exception as e:
        print(f"Erreur extraction texte ({type_fichier}) : {e}")
        return ""


def _extraire_txt(path):
    """Lit un fichier texte brut."""
    with open(path, "r", encoding="utf-8", errors="ignore") as f:
        return f.read()


def _extraire_pdf(path):
    """Extrait le texte d'un PDF avec pdfplumber."""
    if not PDF_SUPPORT:
        return ""
    texte = []
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            t = page.extract_text()
            if t:
                texte.append(t)
    return "\n".join(texte)


def _extraire_docx(path):
    """Extrait le texte d'un fichier Word."""
    if not DOCX_SUPPORT:
        return ""
    doc = DocxDocument(path)
    return "\n".join([p.text for p in doc.paragraphs if p.text.strip()])


def _extraire_zip(path):
    """Extrait et concatène le texte de tous les fichiers supportés dans un ZIP."""
    textes = []
    with zipfile.ZipFile(path, "r") as z:
        for nom_fichier in z.namelist():
            ext = nom_fichier.rsplit(".", 1)[-1].lower()
            if ext not in ("pdf", "txt", "docx"):
                continue
            # Extraire temporairement
            tmp_path = path + f"_tmp_{nom_fichier.replace('/', '_')}"
            try:
                with z.open(nom_fichier) as src, open(tmp_path, "wb") as dst:
                    dst.write(src.read())
                texte = extraire_texte(tmp_path, ext)
                if texte:
                    textes.append(f"=== {nom_fichier} ===\n{texte}")
            finally:
                if os.path.exists(tmp_path):
                    os.remove(tmp_path)
    return "\n\n".join(textes)


# ─── DÉCOUPAGE EN CHUNKS ───────────────────────────────────────────────────────

def chunker(texte, taille=400, overlap=50):
    """
    Découpe le texte en chunks de ~taille mots avec chevauchement.
    Un chevauchement évite de couper une idée en plein milieu.
    """
    if not texte or not texte.strip():
        return []

    mots = texte.split()
    chunks = []
    i = 0

    while i < len(mots):
        chunk = " ".join(mots[i:i + taille])
        if chunk.strip():
            chunks.append(chunk)
        i += taille - overlap  # avance avec chevauchement

    return chunks


# ─── RECHERCHE TF-IDF ─────────────────────────────────────────────────────────

def rechercher(query, documents, top_k=3):
    """
    Recherche les chunks les plus pertinents pour une query.

    documents : liste de dicts MongoDB (avec champ "chunks")
    Retourne  : liste de strings (meilleurs extraits), triés par pertinence
    """
    if not documents or not query.strip():
        return []

    # Aplatir tous les chunks avec leur doc d'origine
    tous_chunks = []
    for doc in documents:
        for chunk in doc.get("chunks", []):
            if chunk.strip():
                tous_chunks.append(chunk)

    if not tous_chunks:
        return []

    try:
        # TF-IDF vectorisation
        vectorizer = TfidfVectorizer(
            min_df=1,
            stop_words=None,   # pas de stop words — textes académiques FR/EN mélangés
            ngram_range=(1, 2) # unigrammes + bigrammes pour plus de précision
        )

        corpus = tous_chunks + [query]
        tfidf_matrix = vectorizer.fit_transform(corpus)

        # Similarité cosinus entre la query (dernier élément) et tous les chunks
        query_vec = tfidf_matrix[-1]
        chunks_matrix = tfidf_matrix[:-1]
        scores = cosine_similarity(query_vec, chunks_matrix).flatten()

        # Top-k indices triés par score décroissant
        top_indices = np.argsort(scores)[::-1][:top_k]

        resultats = []
        for idx in top_indices:
            if scores[idx] > 0.05:  # seuil minimal de pertinence
                resultats.append(tous_chunks[idx])

        return resultats

    except Exception as e:
        print(f"Erreur TF-IDF : {e}")
        return []


def formater_contexte_rag(resultats, query):
    """
    Formate les résultats RAG pour les injecter dans le prompt Gemini.
    Retourne une string prête à être ajoutée au contexte.
    """
    if not resultats:
        return ""

    extraits = "\n\n---\n\n".join(resultats)
    return f"""
Documents pertinents trouvés pour "{query}" :

{extraits}

---
Utilise ces extraits pour répondre à la question de l'utilisateur si c'est pertinent.
"""