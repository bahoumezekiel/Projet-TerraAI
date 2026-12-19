/**
 * Compte de l'agriculteur : inscription, connexion et profil.
 *
 * Le profil est toujours gardé sur le téléphone : l'application s'ouvre donc
 * sans réseau. Quand un compte est connecté, le serveur fait référence et la
 * copie locale est rafraîchie à chaque ouverture.
 */
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { appelJson, ErreurServeur } from './api';
import { effacerHistorique } from './historique';

export type Langue = 'fr' | 'moore';

export type ProfilLocal = {
  langue: Langue;
  region: string | null;
  cultures: string[];
  nom: string | null;
  telephone: string | null;
  superficie: string | null;
};

export type EtatCompte = {
  /** false tant que la mémoire du téléphone n'a pas été lue. */
  pret: boolean;
  configure: boolean;
  connecte: boolean;
  /** Mot de passe provisoire donné par un administrateur : à remplacer. */
  doitChangerMdp: boolean;
  profil: ProfilLocal;
};

type Utilisateur = {
  nom: string;
  telephone: string;
  region: string | null;
  cultures: string[];
  superficie: string | null;
  langue: Langue;
  doit_changer_mdp: boolean;
};

type Session = { jeton: string; utilisateur: Utilisateur };

// ─── Mémoire du téléphone ────────────────────────────────────────────────────

const CLES = {
  langue: 'langue',
  region: 'region',
  cultures: 'cultures',
  nom: 'user_nom',
  telephone: 'user_telephone',
  superficie: 'user_superficie',
} as const;
const CLE_CONFIGURE = 'onboarding_done';
const CLE_DOIT_CHANGER = 'doit_changer_mdp';
const CLE_JETON = 'terraai.jeton';

// SecureStore (coffre chiffré du téléphone) n'existe pas dans un navigateur.
const coffre = Platform.OS === 'web'
  ? {
      lire: () => AsyncStorage.getItem(CLE_JETON),
      ecrire: (v: string) => AsyncStorage.setItem(CLE_JETON, v),
      vider: () => AsyncStorage.removeItem(CLE_JETON),
    }
  : {
      lire: () => SecureStore.getItemAsync(CLE_JETON),
      ecrire: (v: string) => SecureStore.setItemAsync(CLE_JETON, v),
      vider: () => SecureStore.deleteItemAsync(CLE_JETON),
    };

const PROFIL_VIDE: ProfilLocal = {
  langue: 'fr', region: null, cultures: [], nom: null, telephone: null, superficie: null,
};

let jeton: string | null = null;
let etat: EtatCompte = {
  pret: false, configure: false, connecte: false, doitChangerMdp: false, profil: PROFIL_VIDE,
};
/** Augmente à chaque action : une réponse plus ancienne qu'elle est ignorée. */
let version = 0;

const abonnes = new Set<() => void>();

function publier(changement: Partial<EtatCompte>) {
  etat = { ...etat, ...changement };
  abonnes.forEach((prevenir) => prevenir());
}

export function useCompte(): EtatCompte {
  return useSyncExternalStore(
    (prevenir) => { abonnes.add(prevenir); return () => { abonnes.delete(prevenir); }; },
    () => etat,
    () => etat,
  );
}

/**
 * Où envoyer la personne selon son compte. Chemins complets : « / » seul
 * désigne à la fois la page de départ et l'onglet Accueil.
 */
export function pageDepart() {
  if (etat.connecte && etat.doitChangerMdp) return '/mot-de-passe' as const;
  return etat.configure ? '/(app)/(tabs)' as const : '/onboarding/langue' as const;
}

let chargement: Promise<void> | null = null;

/** Lit la mémoire du téléphone (une seule fois par ouverture). */
export function charger(): Promise<void> {
  chargement ??= (async () => {
    let valeurs: Record<string, string | null> = {};
    try {
      valeurs = Object.fromEntries(
        await AsyncStorage.multiGet([...Object.values(CLES), CLE_CONFIGURE, CLE_DOIT_CHANGER]),
      );
      jeton = await coffre.lire();
    } catch (err) {
      // Coffre illisible (téléphone restauré, par exemple) : il suffira de se reconnecter.
      console.warn('[TerraAI][Compte] Lecture impossible :', err);
    }
    let cultures: string[] = [];
    try { cultures = JSON.parse(valeurs[CLES.cultures] ?? '[]'); } catch { /* valeur abîmée */ }
    publier({
      pret: true,
      configure: valeurs[CLE_CONFIGURE] === 'true',
      connecte: jeton !== null,
      doitChangerMdp: valeurs[CLE_DOIT_CHANGER] === 'true',
      profil: {
        langue: valeurs[CLES.langue] === 'moore' ? 'moore' : 'fr',
        region: valeurs[CLES.region] || null,
        cultures,
        nom: valeurs[CLES.nom] || null,
        telephone: valeurs[CLES.telephone] || null,
        superficie: valeurs[CLES.superficie] || null,
      },
    });
  })();
  return chargement;
}

/** Enregistre sur le téléphone uniquement. */
export async function enregistrerLocal(champs: Partial<ProfilLocal>): Promise<void> {
  publier({ profil: { ...etat.profil, ...champs } });
  await AsyncStorage.multiSet(
    (Object.keys(champs) as (keyof ProfilLocal)[]).map((k): [string, string] => {
      const v = champs[k];
      return [CLES[k], Array.isArray(v) ? JSON.stringify(v) : v ?? ''];
    }),
  );
}

export async function terminerConfiguration(): Promise<void> {
  await AsyncStorage.setItem(CLE_CONFIGURE, 'true');
  publier({ configure: true });
}

// ─── Échanges avec le serveur ────────────────────────────────────────────────

async function garderUtilisateur(u: Utilisateur) {
  await enregistrerLocal({
    nom: u.nom, telephone: u.telephone, region: u.region,
    cultures: u.cultures, superficie: u.superficie, langue: u.langue,
  });
  await AsyncStorage.setItem(CLE_DOIT_CHANGER, String(u.doit_changer_mdp));
  publier({ doitChangerMdp: u.doit_changer_mdp });
}

async function ouvrirSession(s: Session) {
  version++;
  await coffre.ecrire(s.jeton);
  jeton = s.jeton;
  await garderUtilisateur(s.utilisateur);
  await terminerConfiguration();
  publier({ connecte: true });
}

async function oublierSession() {
  version++;
  jeton = null;
  publier({ connecte: false, doitChangerMdp: false });
  await Promise.all([coffre.vider(), AsyncStorage.removeItem(CLE_DOIT_CHANGER)]);
}

/** Appel avec le jeton. Session refusée : on déconnecte, le profil local reste. */
async function appelConnecte<T>(chemin: string, methode: string, corps?: object): Promise<T> {
  const utilise = jeton;
  try {
    return await appelJson<T>(chemin, { methode, corps, jeton: utilise });
  } catch (err) {
    if (err instanceof ErreurServeur && err.statut === 401 && jeton === utilise) {
      await oublierSession();
    }
    throw err;
  }
}

export async function inscription(telephone: string, motDePasse: string): Promise<void> {
  const { nom, region, cultures, superficie, langue } = etat.profil;
  await ouvrirSession(await appelJson<Session>('/auth/inscription', {
    methode: 'POST',
    corps: { telephone, mot_de_passe: motDePasse, nom, region, cultures, superficie, langue },
  }));
}

export async function connexion(telephone: string, motDePasse: string): Promise<void> {
  await ouvrirSession(await appelJson<Session>('/auth/connexion', {
    methode: 'POST', corps: { telephone, mot_de_passe: motDePasse },
  }));
}

/** Récupère les changements faits ailleurs. Sans réseau, on garde la copie locale. */
export async function synchroniser(): Promise<void> {
  if (!jeton) return;
  const depart = version;
  try {
    const u = await appelConnecte<Utilisateur>('/moi', 'GET');
    if (depart === version) await garderUtilisateur(u);
  } catch (err) {
    console.log('[TerraAI][Compte] Synchronisation reportée :', err instanceof Error ? err.message : err);
  }
}

/** Enregistre sur le serveur si un compte est connecté, puis sur le téléphone. */
export async function modifierProfil(champs: Partial<Omit<ProfilLocal, 'telephone'>>): Promise<void> {
  if (!jeton) return enregistrerLocal(champs);
  version++;
  const u = await appelConnecte<Utilisateur>('/moi', 'PATCH', champs);
  version++;
  await garderUtilisateur(u);
}

export async function changerMotDePasse(ancien: string, nouveau: string): Promise<void> {
  version++;
  await appelConnecte('/moi/mot-de-passe', 'POST', { ancien, nouveau });
  version++;
  await AsyncStorage.removeItem(CLE_DOIT_CHANGER);
  publier({ doitChangerMdp: false });
}

/** Déconnecte et efface les données personnelles : le téléphone peut être partagé. */
export async function deconnexion(): Promise<void> {
  const ancien = jeton;
  await oublierSession();
  await AsyncStorage.multiRemove([...Object.values(CLES), CLE_CONFIGURE, 'user_location']);
  await effacerHistorique();
  publier({ configure: false, profil: PROFIL_VIDE });
  if (ancien) {
    // Sans réseau, la session expirera d'elle-même sur le serveur.
    appelJson('/auth/deconnexion', { methode: 'POST', jeton: ancien }).catch(() => {});
  }
}
