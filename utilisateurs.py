"""
═══════════════════════════════════════════════════════════════════════════════
UTILISATEURS.PY — Comptes, connexion et administration
═══════════════════════════════════════════════════════════════════════════════

Branché dans app.py. Aucune dépendance en plus : SQLite et hashlib suffisent.

PREMIER ADMINISTRATEUR (à faire une seule fois, sur le serveur)
---------------------------------------------------------------
    python utilisateurs.py creer-admin

Il n'existe volontairement AUCUN mot de passe par défaut, et l'inscription
publique ne crée que des comptes « agriculteur ».

ENDPOINTS
---------
  Public
    POST   /auth/inscription                          créer son compte
    POST   /auth/connexion                            téléphone + mot de passe → jeton
  Connecté (en-tête « Authorization: Bearer <jeton> »)
    POST   /auth/deconnexion                          invalider le jeton
    GET    /moi                                       lire son profil
    PATCH  /moi                                       modifier son profil
    POST   /moi/mot-de-passe                          changer son mot de passe
  Administrateur
    GET    /admin/statistiques                        chiffres du tableau de bord
    GET    /admin/utilisateurs                        liste, recherche, filtres, pages
    POST   /admin/utilisateurs                        créer un compte
    GET    /admin/utilisateurs/{id}                   une fiche
    PATCH  /admin/utilisateurs/{id}                   modifier, activer, changer le rôle
    DELETE /admin/utilisateurs/{id}                   supprimer définitivement
    POST   /admin/utilisateurs/{id}/reinitialiser     nouveau mot de passe provisoire
    GET    /admin/journal                             qui a fait quoi

SÉCURITÉ
--------
  • Mots de passe hachés (scrypt + sel), jamais stockés ni renvoyés en clair.
  • Jetons aléatoires, dont seule l'empreinte est en base : désactiver un
    compte ou changer son mot de passe coupe immédiatement ses connexions.
  • 5 échecs de connexion → 15 minutes d'attente.
  • Il reste toujours au moins un administrateur actif.

La base terraai.db contient des données personnelles : elle est exclue de git.
Emplacement modifiable avec la variable d'environnement TERRAAI_DB.
═══════════════════════════════════════════════════════════════════════════════
"""
from __future__ import annotations

import getpass
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import sys
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Dict, Iterator, List, Literal, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, field_validator

BASE = Path(os.getenv("TERRAAI_DB") or Path(__file__).resolve().parent / "terraai.db")

JOUR = 86400
DUREE_SESSION = {"agriculteur": 30 * JOUR, "admin": JOUR // 2}
ECHECS_MAX, ATTENTE = 5, 15 * 60

# Mêmes identifiants que l'application mobile (useUserProfile.ts, cultures.tsx)
REGIONS = {
    "boucle-mouhoun": "Boucle du Mouhoun", "cascades": "Cascades", "centre": "Centre",
    "centre-est": "Centre-Est", "centre-nord": "Centre-Nord", "centre-ouest": "Centre-Ouest",
    "centre-sud": "Centre-Sud", "est": "Est", "hauts-bassins": "Hauts-Bassins", "nord": "Nord",
    "plateau-central": "Plateau Central", "sahel": "Sahel", "sud-ouest": "Sud-Ouest",
}
CULTURES = {"mil", "sorgho", "mais", "riz", "niebe", "arachide", "soja", "sesame",
            "coton", "tomate", "oignon", "gombo"}


# ═══════════════════════════════════════════════════════════════════════════
# BASE DE DONNÉES
# ═══════════════════════════════════════════════════════════════════════════

SCHEMA = """
CREATE TABLE IF NOT EXISTS utilisateurs (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    telephone          TEXT NOT NULL UNIQUE,
    nom                TEXT NOT NULL,
    mot_de_passe       TEXT NOT NULL,
    role               TEXT NOT NULL DEFAULT 'agriculteur' CHECK (role IN ('agriculteur', 'admin')),
    actif              INTEGER NOT NULL DEFAULT 1,
    doit_changer_mdp   INTEGER NOT NULL DEFAULT 0,
    region             TEXT,
    cultures           TEXT NOT NULL DEFAULT '[]',
    superficie         TEXT,
    langue             TEXT NOT NULL DEFAULT 'fr',
    cree_le            INTEGER NOT NULL,
    derniere_connexion INTEGER
);
CREATE TABLE IF NOT EXISTS sessions (
    empreinte      TEXT PRIMARY KEY,
    utilisateur_id INTEGER NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    expire_le      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_utilisateur ON sessions(utilisateur_id);
-- Le journal ne garde que des identifiants : supprimer un compte efface bien la personne.
CREATE TABLE IF NOT EXISTS journal (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    date     INTEGER NOT NULL,
    admin_id INTEGER NOT NULL,
    action   TEXT NOT NULL,
    cible_id INTEGER,
    details  TEXT
);
"""


@contextmanager
def base() -> Iterator[sqlite3.Connection]:
    """Une transaction : tout est enregistré, ou rien en cas d'erreur."""
    c = sqlite3.connect(BASE, timeout=10, isolation_level=None)
    try:
        c.row_factory = sqlite3.Row
        c.execute("PRAGMA foreign_keys = ON")
        c.execute("BEGIN IMMEDIATE")
        yield c
        c.execute("COMMIT")
    except BaseException:
        if c.in_transaction:
            c.execute("ROLLBACK")
        raise
    finally:
        c.close()


def initialiser() -> None:
    c = sqlite3.connect(BASE, timeout=10)
    try:
        c.executescript(SCHEMA)
    finally:
        c.close()


def maintenant() -> int:
    return int(time.time())


# ═══════════════════════════════════════════════════════════════════════════
# MOTS DE PASSE ET TÉLÉPHONES
# ═══════════════════════════════════════════════════════════════════════════

def hacher(mot_de_passe: str, sel: Optional[bytes] = None) -> str:
    sel = sel or secrets.token_bytes(16)
    h = hashlib.scrypt(mot_de_passe.encode(), salt=sel, n=2**14, r=8, p=1)
    return f"{sel.hex()}${h.hex()}"


def verifier(mot_de_passe: str, stocke: str) -> bool:
    sel = bytes.fromhex(stocke.split("$")[0])
    return hmac.compare_digest(hacher(mot_de_passe, sel), stocke)


# Vérifié quand le numéro est inconnu : le temps de réponse ne trahit pas son absence.
_HACHE_LEURRE = hacher(secrets.token_hex(16))


def normaliser_telephone(brut: str) -> str:
    """« 70 12 34 56 », « 0022670123456 » et « +226 70123456 » → « +22670123456 »."""
    t = re.sub(r"[\s().-]", "", brut)
    if t.startswith("00"):
        t = "+" + t[2:]
    elif re.fullmatch(r"[0-9]{8}", t):
        t = "+226" + t
    elif re.fullmatch(r"226[0-9]{8}", t):
        t = "+" + t
    if not re.fullmatch(r"\+[1-9][0-9]{7,14}", t) or (t.startswith("+226") and len(t) != 12):
        raise ValueError("Numéro de téléphone invalide (exemple : 70 12 34 56)")
    return t


# ═══════════════════════════════════════════════════════════════════════════
# MODÈLES
# ═══════════════════════════════════════════════════════════════════════════

Role = Literal["agriculteur", "admin"]


class Identifiants(BaseModel):
    telephone: str = Field(max_length=30)
    mot_de_passe: str = Field(max_length=128)

    @field_validator("telephone")
    @classmethod
    def _telephone(cls, v: str) -> str:
        return normaliser_telephone(v)


class Profil(BaseModel):
    """Champs modifiables. Un champ absent n'est pas touché."""
    nom: str = Field(None, max_length=80)
    region: Optional[str] = None
    cultures: List[str] = Field(None)
    superficie: Optional[str] = Field(None, max_length=40)
    langue: Literal["fr", "moore"] = Field(None)

    @field_validator("nom")
    @classmethod
    def _nom(cls, v: str) -> str:
        v = " ".join(v.split())
        if len(v) < 2:
            raise ValueError("Le nom doit contenir au moins 2 lettres")
        return v

    @field_validator("region")
    @classmethod
    def _region(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in REGIONS:
            raise ValueError(f"Région inconnue. Valeurs : {', '.join(REGIONS)}")
        return v

    @field_validator("cultures")
    @classmethod
    def _cultures(cls, v: List[str]) -> List[str]:
        inconnues = set(v) - CULTURES
        if inconnues:
            raise ValueError(f"Culture inconnue : {', '.join(sorted(inconnues))}")
        return list(dict.fromkeys(v))


class Inscription(Profil, Identifiants):
    nom: str = Field(max_length=80)
    mot_de_passe: str = Field(min_length=8, max_length=128)


class ProfilAdmin(Profil):
    telephone: str = Field(None, max_length=30)
    role: Role = Field(None)
    actif: bool = Field(None)

    @field_validator("telephone")
    @classmethod
    def _telephone(cls, v: str) -> str:
        return normaliser_telephone(v)


class CreationAdmin(ProfilAdmin):
    nom: str = Field(max_length=80)
    telephone: str = Field(max_length=30)


class ChangementMotDePasse(BaseModel):
    ancien: str = Field(max_length=128)
    nouveau: str = Field(min_length=8, max_length=128)


# ═══════════════════════════════════════════════════════════════════════════
# OPÉRATIONS COMMUNES
# ═══════════════════════════════════════════════════════════════════════════

def public(u: sqlite3.Row) -> Dict[str, Any]:
    """Fiche renvoyée par l'API — sans le mot de passe haché."""
    d = {k: u[k] for k in u.keys() if k != "mot_de_passe"}
    d["cultures"] = json.loads(d["cultures"])
    d["actif"] = bool(d["actif"])
    d["doit_changer_mdp"] = bool(d["doit_changer_mdp"])
    d["region_nom"] = REGIONS.get(d["region"])
    return d


def trouver(c: sqlite3.Connection, uid: int) -> sqlite3.Row:
    u = c.execute("SELECT * FROM utilisateurs WHERE id = ?", (uid,)).fetchone()
    if u is None:
        raise HTTPException(404, "Utilisateur introuvable")
    return u


def _colonnes(champs: Dict[str, Any]) -> Dict[str, Any]:
    if "cultures" in champs:
        champs["cultures"] = json.dumps(champs["cultures"])
    return champs


# Les noms de colonnes ci-dessous viennent des modèles Pydantic, jamais du client.

def inserer(c: sqlite3.Connection, champs: Dict[str, Any], mot_de_passe_hache: str) -> sqlite3.Row:
    champs = {**_colonnes(champs), "mot_de_passe": mot_de_passe_hache, "cree_le": maintenant()}
    try:
        cur = c.execute(
            f"INSERT INTO utilisateurs ({', '.join(champs)}) VALUES ({', '.join('?' * len(champs))})",
            tuple(champs.values()))
    except sqlite3.IntegrityError as exc:
        raise HTTPException(409, "Ce numéro de téléphone a déjà un compte") from exc
    return trouver(c, cur.lastrowid)


def modifier(c: sqlite3.Connection, uid: int, champs: Dict[str, Any]) -> sqlite3.Row:
    trouver(c, uid)
    if champs:
        champs = _colonnes(champs)
        try:
            c.execute(f"UPDATE utilisateurs SET {', '.join(f'{k} = ?' for k in champs)} WHERE id = ?",
                      (*champs.values(), uid))
        except sqlite3.IntegrityError as exc:
            raise HTTPException(409, "Ce numéro de téléphone a déjà un compte") from exc
    return trouver(c, uid)


def ouvrir_session(c: sqlite3.Connection, u: sqlite3.Row) -> Dict[str, Any]:
    jeton = secrets.token_urlsafe(32)
    expire = maintenant() + DUREE_SESSION[u["role"]]
    c.execute("DELETE FROM sessions WHERE expire_le <= ?", (maintenant(),))
    c.execute("INSERT INTO sessions VALUES (?, ?, ?)", (_empreinte(jeton), u["id"], expire))
    c.execute("UPDATE utilisateurs SET derniere_connexion = ? WHERE id = ?", (maintenant(), u["id"]))
    return {"jeton": jeton, "expire_le": expire, "utilisateur": public(trouver(c, u["id"]))}


def fermer_sessions(c: sqlite3.Connection, uid: int, sauf: str = "") -> None:
    c.execute("DELETE FROM sessions WHERE utilisateur_id = ? AND empreinte != ?", (uid, sauf))


def _empreinte(jeton: str) -> str:
    return hashlib.sha256(jeton.encode()).hexdigest()


def noter(c: sqlite3.Connection, admin: sqlite3.Row, action: str, cible: int, details: str = "") -> None:
    c.execute("INSERT INTO journal (date, admin_id, action, cible_id, details) VALUES (?, ?, ?, ?, ?)",
              (maintenant(), admin["id"], action, cible, details))


# ── Frein aux essais de mots de passe (en mémoire : remis à zéro au redémarrage) ──

_echecs: Dict[Tuple[str, str], List[float]] = {}


def _echecs_recents(cle: Tuple[str, str]) -> List[float]:
    limite = time.time() - ATTENTE
    if len(_echecs) > 10000:  # ménage, pour ne pas grossir sans fin
        for k in [k for k, v in list(_echecs.items()) if v[-1] < limite]:
            _echecs.pop(k, None)
    return [t for t in _echecs.get(cle, []) if t > limite]


# ═══════════════════════════════════════════════════════════════════════════
# QUI APPELLE ?
# ═══════════════════════════════════════════════════════════════════════════

_bearer = HTTPBearer(auto_error=False, description="Jeton renvoyé par /auth/connexion")


def jeton_courant(auth: Optional[HTTPAuthorizationCredentials] = Depends(_bearer)) -> str:
    if auth is None:
        raise HTTPException(401, "Connexion requise", headers={"WWW-Authenticate": "Bearer"})
    return _empreinte(auth.credentials)


def utilisateur_courant(empreinte: str = Depends(jeton_courant)) -> sqlite3.Row:
    with base() as c:
        u = c.execute(
            "SELECT u.* FROM sessions s JOIN utilisateurs u ON u.id = s.utilisateur_id "
            "WHERE s.empreinte = ? AND s.expire_le > ? AND u.actif = 1",
            (empreinte, maintenant())).fetchone()
    if u is None:
        raise HTTPException(401, "Session expirée, reconnectez-vous",
                            headers={"WWW-Authenticate": "Bearer"})
    return u


def admin_courant(u: sqlite3.Row = Depends(utilisateur_courant)) -> sqlite3.Row:
    if u["role"] != "admin":
        raise HTTPException(403, "Réservé aux administrateurs")
    if u["doit_changer_mdp"]:
        raise HTTPException(403, "Changez d'abord votre mot de passe provisoire")
    return u


# ═══════════════════════════════════════════════════════════════════════════
# ENDPOINTS — COMPTE PERSONNEL
# ═══════════════════════════════════════════════════════════════════════════

routeur = APIRouter()


@routeur.post("/auth/inscription", status_code=201, tags=["Compte"])
def inscription(d: Inscription) -> Dict[str, Any]:
    """Crée un compte agriculteur et le connecte."""
    champs = d.model_dump(exclude_unset=True, exclude={"mot_de_passe"})
    hache = hacher(d.mot_de_passe)
    with base() as c:
        return ouvrir_session(c, inserer(c, champs, hache))


@routeur.post("/auth/connexion", tags=["Compte"])
def connexion(d: Identifiants, requete: Request) -> Dict[str, Any]:
    cle = (d.telephone, requete.client.host if requete.client else "")
    echecs = _echecs_recents(cle)
    if len(echecs) >= ECHECS_MAX:
        raise HTTPException(429, "Trop d'essais. Réessayez dans 15 minutes.")
    with base() as c:
        u = c.execute("SELECT * FROM utilisateurs WHERE telephone = ?", (d.telephone,)).fetchone()
    correct = verifier(d.mot_de_passe, u["mot_de_passe"] if u else _HACHE_LEURRE)
    if u is None or not correct:
        _echecs[cle] = echecs + [time.time()]
        raise HTTPException(401, "Numéro ou mot de passe incorrect")
    if not u["actif"]:
        raise HTTPException(403, "Ce compte est désactivé")
    _echecs.pop(cle, None)
    with base() as c:
        return ouvrir_session(c, trouver(c, u["id"]))


@routeur.post("/auth/deconnexion", tags=["Compte"])
def deconnexion(empreinte: str = Depends(jeton_courant)) -> Dict[str, bool]:
    with base() as c:
        c.execute("DELETE FROM sessions WHERE empreinte = ?", (empreinte,))
    return {"deconnecte": True}


@routeur.get("/moi", tags=["Compte"])
def lire_moi(u: sqlite3.Row = Depends(utilisateur_courant)) -> Dict[str, Any]:
    return public(u)


@routeur.patch("/moi", tags=["Compte"])
def modifier_moi(d: Profil, u: sqlite3.Row = Depends(utilisateur_courant)) -> Dict[str, Any]:
    with base() as c:
        return public(modifier(c, u["id"], d.model_dump(exclude_unset=True)))


@routeur.post("/moi/mot-de-passe", tags=["Compte"])
def changer_mot_de_passe(
    d: ChangementMotDePasse,
    u: sqlite3.Row = Depends(utilisateur_courant),
    empreinte: str = Depends(jeton_courant),
) -> Dict[str, bool]:
    """Change le mot de passe et déconnecte les autres appareils."""
    if not verifier(d.ancien, u["mot_de_passe"]):
        raise HTTPException(400, "L'ancien mot de passe est incorrect")
    if d.nouveau == d.ancien:
        raise HTTPException(400, "Choisissez un mot de passe différent de l'ancien")
    hache = hacher(d.nouveau)
    with base() as c:
        modifier(c, u["id"], {"mot_de_passe": hache, "doit_changer_mdp": 0})
        fermer_sessions(c, u["id"], sauf=empreinte)
    return {"modifie": True}


# ═══════════════════════════════════════════════════════════════════════════
# ENDPOINTS — ADMINISTRATION
# ═══════════════════════════════════════════════════════════════════════════

def _garder_un_admin(c: sqlite3.Connection) -> None:
    """À appeler après une modification : l'erreur annule toute la transaction."""
    if not c.execute("SELECT 1 FROM utilisateurs WHERE role = 'admin' AND actif = 1").fetchone():
        raise HTTPException(409, "Il doit rester au moins un administrateur actif")


@routeur.get("/admin/statistiques", tags=["Administration"])
def statistiques(_: sqlite3.Row = Depends(admin_courant)) -> Dict[str, Any]:
    with base() as c:
        def nombre(condition: str, *p: Any) -> int:
            return c.execute(f"SELECT COUNT(*) FROM utilisateurs WHERE {condition}", p).fetchone()[0]
        regions = c.execute("SELECT region, COUNT(*) n FROM utilisateurs WHERE role = 'agriculteur' "
                            "GROUP BY region ORDER BY n DESC").fetchall()
        cultures = c.execute("SELECT j.value culture, COUNT(*) n FROM utilisateurs, "
                             "json_each(utilisateurs.cultures) j WHERE role = 'agriculteur' "
                             "GROUP BY j.value ORDER BY n DESC").fetchall()
        return {
            "total": nombre("1"),
            "agriculteurs": nombre("role = 'agriculteur'"),
            "administrateurs": nombre("role = 'admin'"),
            "desactives": nombre("actif = 0"),
            "nouveaux_7_jours": nombre("cree_le > ?", maintenant() - 7 * JOUR),
            "connectes_30_jours": nombre("derniere_connexion > ?", maintenant() - 30 * JOUR),
            "par_region": [{"region": r["region"], "nom": REGIONS.get(r["region"], "Non renseignée"),
                            "nombre": r["n"]} for r in regions],
            "par_culture": [{"culture": r["culture"], "nombre": r["n"]} for r in cultures],
        }


@routeur.get("/admin/utilisateurs", tags=["Administration"])
def lister(
    recherche: str = Query("", max_length=80, description="Nom ou téléphone"),
    region: Optional[str] = None,
    role: Optional[Role] = None,
    actif: Optional[bool] = None,
    page: int = Query(1, ge=1, le=1_000_000),
    taille: int = Query(20, ge=1, le=100),
    _: sqlite3.Row = Depends(admin_courant),
) -> Dict[str, Any]:
    conditions, p = ["1"], []
    if recherche.strip():
        def motif(t: str) -> str:
            return "%" + re.sub(r"([\\%_])", r"\\\1", t) + "%"
        texte = recherche.strip()
        chiffres = re.sub(r"[\s().-]", "", texte)
        conditions.append(r"(nom LIKE ? ESCAPE '\' OR telephone LIKE ? ESCAPE '\')")
        p += [motif(texte), motif(chiffres or texte)]
    for colonne, valeur in (("region", region), ("role", role), ("actif", actif)):
        if valeur is not None:
            conditions.append(f"{colonne} = ?")
            p.append(valeur)
    ou = " AND ".join(conditions)
    with base() as c:
        total = c.execute(f"SELECT COUNT(*) FROM utilisateurs WHERE {ou}", p).fetchone()[0]
        lignes = c.execute(f"SELECT * FROM utilisateurs WHERE {ou} ORDER BY id DESC LIMIT ? OFFSET ?",
                           (*p, taille, (page - 1) * taille)).fetchall()
    return {"total": total, "page": page, "taille": taille, "utilisateurs": [public(u) for u in lignes]}


@routeur.post("/admin/utilisateurs", status_code=201, tags=["Administration"])
def creer(d: CreationAdmin, admin: sqlite3.Row = Depends(admin_courant)) -> Dict[str, Any]:
    """Crée un compte. Le mot de passe provisoire n'est montré qu'UNE fois."""
    provisoire = secrets.token_urlsafe(9)
    hache = hacher(provisoire)
    with base() as c:
        u = inserer(c, {**d.model_dump(exclude_unset=True), "doit_changer_mdp": 1}, hache)
        noter(c, admin, "creation", u["id"], f"rôle {u['role']}")
        return {"utilisateur": public(u), "mot_de_passe_provisoire": provisoire}


@routeur.get("/admin/utilisateurs/{uid}", tags=["Administration"])
def lire(uid: int, _: sqlite3.Row = Depends(admin_courant)) -> Dict[str, Any]:
    with base() as c:
        return public(trouver(c, uid))


@routeur.patch("/admin/utilisateurs/{uid}", tags=["Administration"])
def modifier_utilisateur(uid: int, d: ProfilAdmin,
                         admin: sqlite3.Row = Depends(admin_courant)) -> Dict[str, Any]:
    champs = d.model_dump(exclude_unset=True)
    with base() as c:
        avant = public(trouver(c, uid))
        changes = {k: v for k, v in champs.items() if avant[k] != v}
        if uid == admin["id"] and changes.keys() & {"role", "actif"}:
            raise HTTPException(409, "Vous ne pouvez pas changer votre propre rôle ni vous désactiver")
        u = modifier(c, uid, dict(changes))
        if changes.keys() & {"role", "actif"}:
            _garder_un_admin(c)
            fermer_sessions(c, uid)
        if changes:
            # Rôle et état sont notés en clair ; pour le reste, seulement le nom du champ.
            noter(c, admin, "modification", uid, ", ".join(
                f"{k} = {v}" if k in ("role", "actif") else k for k, v in changes.items()))
        return public(u)


@routeur.post("/admin/utilisateurs/{uid}/reinitialiser", tags=["Administration"])
def reinitialiser(uid: int, admin: sqlite3.Row = Depends(admin_courant)) -> Dict[str, str]:
    """Nouveau mot de passe provisoire, montré UNE fois ; déconnecte l'utilisateur."""
    if uid == admin["id"]:
        raise HTTPException(409, "Pour votre propre compte, utilisez le changement de mot de passe")
    provisoire = secrets.token_urlsafe(9)
    hache = hacher(provisoire)
    with base() as c:
        modifier(c, uid, {"mot_de_passe": hache, "doit_changer_mdp": 1})
        fermer_sessions(c, uid)
        noter(c, admin, "reinitialisation", uid)
    return {"mot_de_passe_provisoire": provisoire}


@routeur.delete("/admin/utilisateurs/{uid}", tags=["Administration"])
def supprimer(uid: int, admin: sqlite3.Row = Depends(admin_courant)) -> Dict[str, Any]:
    """Suppression définitive. Pour une mise à l'écart temporaire : PATCH actif=false."""
    if uid == admin["id"]:
        raise HTTPException(409, "Vous ne pouvez pas supprimer votre propre compte")
    with base() as c:
        trouver(c, uid)
        c.execute("DELETE FROM utilisateurs WHERE id = ?", (uid,))
        _garder_un_admin(c)
        noter(c, admin, "suppression", uid)
    return {"supprime": True, "id": uid}


@routeur.get("/admin/journal", tags=["Administration"])
def lire_journal(page: int = Query(1, ge=1, le=1_000_000), taille: int = Query(50, ge=1, le=200),
                 _: sqlite3.Row = Depends(admin_courant)) -> Dict[str, Any]:
    with base() as c:
        total = c.execute("SELECT COUNT(*) FROM journal").fetchone()[0]
        lignes = c.execute(
            "SELECT j.*, a.nom admin_nom, u.nom cible_nom FROM journal j "
            "LEFT JOIN utilisateurs a ON a.id = j.admin_id LEFT JOIN utilisateurs u ON u.id = j.cible_id "
            "ORDER BY j.id DESC LIMIT ? OFFSET ?", (taille, (page - 1) * taille)).fetchall()
    return {"total": total, "page": page, "taille": taille, "evenements": [dict(x) for x in lignes]}


initialiser()


# ═══════════════════════════════════════════════════════════════════════════
# LIGNE DE COMMANDE — python utilisateurs.py creer-admin
# ═══════════════════════════════════════════════════════════════════════════

def _creer_admin() -> None:
    nom = input("Nom : ")
    telephone = input("Téléphone : ")
    mdp = getpass.getpass("Mot de passe (8 caractères minimum, invisible à la frappe) : ")
    if mdp != getpass.getpass("Encore une fois : "):
        sys.exit("Les deux mots de passe sont différents.")
    try:
        d = Inscription(nom=nom, telephone=telephone, mot_de_passe=mdp)
        with base() as c:
            u = inserer(c, {"nom": d.nom, "telephone": d.telephone, "role": "admin"}, hacher(mdp))
    except HTTPException as exc:
        sys.exit(str(exc.detail))
    except ValueError as exc:  # inclut les erreurs de validation Pydantic
        messages = [e["msg"] for e in exc.errors()] if hasattr(exc, "errors") else [str(exc)]
        sys.exit("\n".join(messages))
    print(f"Administrateur créé : {u['nom']} ({u['telephone']})")


if __name__ == "__main__":
    if sys.argv[1:] != ["creer-admin"]:
        sys.exit("Utilisation : python utilisateurs.py creer-admin")
    _creer_admin()
