"""Tests de la gestion des utilisateurs, sur une base temporaire.

    python -m unittest test_utilisateurs        (demande : pip install httpx)
"""
import os
import tempfile
import unittest
from pathlib import Path

_dossier = tempfile.TemporaryDirectory()
os.environ["TERRAAI_DB"] = str(Path(_dossier.name) / "test.db")

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import utilisateurs as mod  # noqa: E402

app = FastAPI()
app.include_router(mod.routeur)
http = TestClient(app)
MDP = "motdepasse-test"


def entete(jeton):
    return {"Authorization": f"Bearer {jeton}"}


class TestUtilisateurs(unittest.TestCase):
    def setUp(self):
        mod._echecs.clear()
        with mod.base() as c:
            for table in ("sessions", "journal", "utilisateurs"):
                c.execute(f"DELETE FROM {table}")
            self.admin_id = mod.inserer(
                c, {"nom": "Admin", "telephone": "+22670000000", "role": "admin"}, mod.hacher(MDP))["id"]
        self.admin = entete(self.connecter("70000000").json()["jeton"])

    def connecter(self, tel, mdp=MDP):
        return http.post("/auth/connexion", json={"telephone": tel, "mot_de_passe": mdp})

    def inscrire(self, tel="71 11 11 11", **k):
        r = http.post("/auth/inscription", json={"nom": "Awa", "telephone": tel, "mot_de_passe": MDP, **k})
        self.assertEqual(r.status_code, 201, r.text)
        return r.json()["utilisateur"]["id"], entete(r.json()["jeton"])

    def test_inscription_et_profil(self):
        uid, h = self.inscrire(region="centre-nord", cultures=["mil", "niebe", "mil"])
        moi = http.get("/moi", headers=h).json()
        self.assertEqual((moi["id"], moi["telephone"], moi["role"]), (uid, "+22671111111", "agriculteur"))
        self.assertEqual((moi["cultures"], moi["region_nom"]), (["mil", "niebe"], "Centre-Nord"))
        self.assertNotIn("mot_de_passe", moi)
        r = http.patch("/moi", headers=h, json={"superficie": "5 hectares", "region": None})
        self.assertEqual((r.json()["superficie"], r.json()["region"], r.json()["nom"]), ("5 hectares", None, "Awa"))

    def test_inscription_refusee(self):
        self.inscrire()
        corps = {"nom": "Awa", "telephone": "72222222", "mot_de_passe": MDP}
        for change, code in (({"telephone": "+226 71 11 11 11"}, 409), ({"telephone": "12"}, 422),
                             ({"mot_de_passe": "court"}, 422), ({"nom": "  "}, 422), ({"nom": None}, 422),
                             ({"region": "paris"}, 422), ({"cultures": ["kiwi"]}, 422)):
            r = http.post("/auth/inscription", json={**corps, **change})
            self.assertEqual(r.status_code, code, (change, r.text))

    def test_personne_ne_se_donne_un_role(self):
        uid, h = self.inscrire(role="admin")
        self.assertEqual(http.get("/moi", headers=h).json()["role"], "agriculteur")
        http.patch("/moi", headers=h, json={"role": "admin", "telephone": "79999999"})
        moi = http.get("/moi", headers=h).json()
        self.assertEqual((moi["role"], moi["telephone"]), ("agriculteur", "+22671111111"))

    def test_toutes_les_routes_admin_sont_protegees(self):
        _, h = self.inscrire()
        n = 0
        for chemin, methodes in app.openapi()["paths"].items():
            if chemin.startswith("/admin"):
                for m in methodes:
                    url = chemin.replace("{uid}", str(self.admin_id))
                    self.assertEqual(http.request(m, url).status_code, 401, (m, url))
                    self.assertEqual(http.request(m, url, headers=h).status_code, 403, (m, url))
                    n += 1
        self.assertEqual(n, 8)

    def test_trop_d_essais(self):
        self.inscrire()
        for _ in range(mod.ECHECS_MAX):
            self.assertEqual(self.connecter("71111111", "mauvais").status_code, 401)
        self.assertEqual(self.connecter("71111111").status_code, 429)
        self.assertEqual(self.connecter("70000000").status_code, 200)

    def test_deconnexion_et_expiration(self):
        _, h = self.inscrire()
        http.post("/auth/deconnexion", headers=h)
        self.assertEqual(http.get("/moi", headers=h).status_code, 401)
        h = entete(self.connecter("71111111").json()["jeton"])
        with mod.base() as c:
            c.execute("UPDATE sessions SET expire_le = 1")
        self.assertEqual(http.get("/moi", headers=h).status_code, 401)

    def test_changer_mot_de_passe(self):
        _, h = self.inscrire()
        autre = entete(self.connecter("71111111").json()["jeton"])
        url = "/moi/mot-de-passe"
        self.assertEqual(http.post(url, headers=h, json={"ancien": "faux", "nouveau": "nouveau-mdp"}).status_code, 400)
        self.assertEqual(http.post(url, headers=h, json={"ancien": MDP, "nouveau": "nouveau-mdp"}).status_code, 200)
        self.assertEqual(http.get("/moi", headers=h).status_code, 200)
        self.assertEqual(http.get("/moi", headers=autre).status_code, 401)
        self.assertEqual(self.connecter("71111111").status_code, 401)
        self.assertEqual(self.connecter("71111111", "nouveau-mdp").status_code, 200)

    def test_liste_recherche_et_statistiques(self):
        self.inscrire("71111111", region="sahel", cultures=["mil"])
        self.inscrire("72222222", region="sahel", cultures=["mil", "coton"])
        def total(**p):
            return http.get("/admin/utilisateurs", headers=self.admin, params=p).json()["total"]
        self.assertEqual((total(), total(region="sahel"), total(role="admin"), total(actif=False)), (3, 2, 1, 0))
        self.assertEqual((total(recherche="awa"), total(recherche="72 22"), total(recherche="%")), (2, 1, 0))
        r = http.get("/admin/utilisateurs", headers=self.admin, params={"taille": 2, "page": 2}).json()
        self.assertEqual(len(r["utilisateurs"]), 1)
        s = http.get("/admin/statistiques", headers=self.admin).json()
        self.assertEqual((s["total"], s["agriculteurs"], s["nouveaux_7_jours"]), (3, 2, 3))
        self.assertEqual(s["par_region"], [{"region": "sahel", "nom": "Sahel", "nombre": 2}])
        self.assertEqual(s["par_culture"][0], {"culture": "mil", "nombre": 2})

    def test_desactiver_coupe_l_acces(self):
        uid, h = self.inscrire()
        url = f"/admin/utilisateurs/{uid}"
        self.assertFalse(http.patch(url, headers=self.admin, json={"actif": False}).json()["actif"])
        self.assertEqual(http.get("/moi", headers=h).status_code, 401)
        self.assertEqual(self.connecter("71111111").status_code, 403)
        http.patch(url, headers=self.admin, json={"actif": True})
        self.assertEqual(self.connecter("71111111").status_code, 200)

    def test_creation_par_admin_avec_mot_de_passe_provisoire(self):
        r = http.post("/admin/utilisateurs", headers=self.admin,
                      json={"nom": "Collègue", "telephone": "73333333", "role": "admin"}).json()
        provisoire = r["mot_de_passe_provisoire"]
        h = entete(self.connecter("73333333", provisoire).json()["jeton"])
        self.assertEqual(http.get("/admin/utilisateurs", headers=h).status_code, 403)
        http.post("/moi/mot-de-passe", headers=h, json={"ancien": provisoire, "nouveau": MDP})
        self.assertEqual(http.get("/admin/utilisateurs", headers=h).status_code, 200)

    def test_reinitialiser(self):
        uid, h = self.inscrire()
        r = http.post(f"/admin/utilisateurs/{uid}/reinitialiser", headers=self.admin).json()
        self.assertEqual(http.get("/moi", headers=h).status_code, 401)
        self.assertEqual(self.connecter("71111111").status_code, 401)
        u = self.connecter("71111111", r["mot_de_passe_provisoire"]).json()["utilisateur"]
        self.assertTrue(u["doit_changer_mdp"])

    def test_un_admin_ne_se_bloque_pas(self):
        url = f"/admin/utilisateurs/{self.admin_id}"
        self.assertEqual(http.delete(url, headers=self.admin).status_code, 409)
        self.assertEqual(http.patch(url, headers=self.admin, json={"role": "agriculteur"}).status_code, 409)
        self.assertEqual(http.patch(url, headers=self.admin, json={"actif": False}).status_code, 409)
        self.assertEqual(http.patch(url, headers=self.admin, json={"nom": "Chef", "role": "admin"}).status_code, 200)
        with self.assertRaises(mod.HTTPException), mod.base() as c:
            c.execute("DELETE FROM utilisateurs")
            mod._garder_un_admin(c)
        self.assertEqual(http.get("/moi", headers=self.admin).status_code, 200)

    def test_suppression_et_journal(self):
        uid, h = self.inscrire()
        http.patch(f"/admin/utilisateurs/{uid}", headers=self.admin, json={"nom": "Awa Secret"})
        self.assertEqual(http.delete(f"/admin/utilisateurs/{uid}", headers=self.admin).status_code, 200)
        self.assertEqual(http.get("/moi", headers=h).status_code, 401)
        self.assertEqual(http.get(f"/admin/utilisateurs/{uid}", headers=self.admin).status_code, 404)
        r = http.get("/admin/journal", headers=self.admin)
        self.assertEqual([e["action"] for e in r.json()["evenements"]], ["suppression", "modification"])
        self.assertNotIn("Secret", r.text)


if __name__ == "__main__":
    unittest.main()
