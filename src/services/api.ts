import Constants from 'expo-constants';

// Sur un vrai téléphone, « localhost » désigne le téléphone lui-même. En
// développement, on vise donc l'ordinateur qui fait tourner Expo.
const ordinateur = __DEV__ ? Constants.expoConfig?.hostUri?.split(':')[0] : undefined;
const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? `http://${ordinateur ?? 'localhost'}:8000`;
const TIMEOUT_MS = 20000;

// ─── Appels JSON ───────────────────────────────────────────────────

/** Le serveur a répondu par un refus. Le message peut être affiché tel quel. */
export class ErreurServeur extends Error {
  constructor(public statut: number, message: string) {
    super(message);
  }
}

/** Le serveur n'a pas répondu. */
export class ErreurReseau extends Error {
  constructor() {
    super('Connexion au serveur impossible. Vérifiez votre réseau, puis réessayez.');
  }
}

function messageServeur(statut: number, detail: unknown): string {
  if (statut >= 500) return 'Le serveur a un problème. Réessayez plus tard.';
  if (typeof detail === 'string') return detail;
  // Erreurs de validation de FastAPI : seules les nôtres (« Value error ») sont en français.
  const msg = Array.isArray(detail) ? String(detail[0]?.msg ?? '') : '';
  return msg.startsWith('Value error, ') ? msg.slice(13) : 'Vérifiez les informations saisies.';
}

export async function appelJson<T>(
  chemin: string,
  { methode = 'GET', corps, jeton, delai = TIMEOUT_MS }:
    { methode?: string; corps?: object; jeton?: string | null; delai?: number } = {},
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), delai);
  let reponse: Response;
  let donnees: any;
  try {
    reponse = await fetch(`${BASE_URL}${chemin}`, {
      method: methode,
      headers: {
        ...(corps ? { 'Content-Type': 'application/json' } : {}),
        ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}),
      },
      body: corps ? JSON.stringify(corps) : undefined,
      signal: controller.signal,
    });
    donnees = await reponse.json().catch(() => null);
  } catch {
    throw new ErreurReseau();
  } finally {
    clearTimeout(timeout);
  }
  if (!reponse.ok) throw new ErreurServeur(reponse.status, messageServeur(reponse.status, donnees?.detail));
  if (donnees === null) throw new ErreurReseau(); // réponse coupée, ou page d'un portail Wi-Fi
  return donnees;
}

// ─── Diagnostic photo ────────────────────────────────────────────────────────

export type TypeDiagnostic = 'disease' | 'pest';

/** Fiche de conseils rédigée par le serveur (voir fiches.py). */
export type Fiche = {
  nom: string;
  nom_scientifique: string;
  cultures: string[];
  description: string;
  severite: 'faible' | 'modéré' | 'élevé' | '';
  traitements: string[];
  prevention: string[];
  source: 'catalogue' | 'assistant' | 'repli' | 'incertain';
  incertain?: boolean;
};

export type Prediction = { prediction: string; confidence: number; fiche?: Fiche };

// ─── Assistant ───────────────────────────────────────────────────────────────

export type Source = { title: string; url: string };

/** Une question sur la vente déclenche une recherche sur le web, qui peut être longue. */
const TIMEOUT_ASSISTANT_MS = 150000;

export async function demanderAssistant(corps: {
  message: string;
  region: string | null;
  cultures: string[];
  historique: { role: 'user' | 'assistant'; content: string }[];
}): Promise<{ response: string; sources?: Source[] }> {
  try {
    const r = await appelJson<{ response: string; sources?: Source[] }>('/chat', {
      methode: 'POST', corps, delai: TIMEOUT_ASSISTANT_MS,
    });
    if (!r.response?.trim()) throw new ErreurServeur(502, '');
    return r;
  } catch (err) {
    if (err instanceof ErreurServeur) {
      throw new Error("L'assistant ne peut pas répondre pour l'instant. Réessayez plus tard.");
    }
    throw err;
  }
}

/** La première analyse est lente : le serveur charge alors son modèle. */
const TIMEOUT_PHOTO_MS = 60000;

export async function analyserPhoto(type: TypeDiagnostic, base64: string): Promise<Prediction> {
  try {
    return await appelJson<Prediction>(`/predict/${type}-b64`, {
      methode: 'POST', corps: { image_b64: base64 }, delai: TIMEOUT_PHOTO_MS,
    });
  } catch (err) {
    if (err instanceof ErreurServeur && err.statut === 400) {
      throw new Error('Cette photo ne peut pas être lue. Prenez-en une autre.');
    }
    throw err;
  }
}
