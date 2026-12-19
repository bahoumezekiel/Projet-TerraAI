/**
 * Historique de l'agriculteur : analyses de photos, questions et conversation.
 * Il reste sur le téléphone (rien n'est envoyé au serveur) et se lit sans réseau.
 */
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import type { ChatMessage } from '../types/types';
import type { Fiche, TypeDiagnostic } from './api';

export type Photo = { uri: string; base64: string };
export type Resultat = { fiche: Fiche; confiance: number; sain: boolean };

export type Analyse = Resultat & {
  id: string;
  date: number;
  type: TypeDiagnostic;
  /** Nom du fichier seul : le dossier de l'application peut changer d'adresse. */
  photo: string | null;
};
export type Question = { id: string; date: number; texte: string };

type Historique = {
  analyses: Analyse[];
  questions: Question[];
  conversation: ChatMessage[];
  /** Totaux depuis le début : les listes, elles, ne gardent que les plus récents. */
  totaux: Record<TypeDiagnostic | 'question', number>;
};

const CLE = 'historique';
const MAX_ANALYSES = 50;
const MAX_QUESTIONS = 30;
const MAX_MESSAGES = 40;

const VIDE: Historique = {
  analyses: [], questions: [], conversation: [], totaux: { disease: 0, pest: 0, question: 0 },
};

let etat = VIDE;
const abonnes = new Set<() => void>();

export function useHistorique(): Historique {
  return useSyncExternalStore(
    (prevenir) => { abonnes.add(prevenir); return () => { abonnes.delete(prevenir); }; },
    () => etat,
    () => etat,
  );
}

function publier(suivant: Historique) {
  etat = suivant;
  abonnes.forEach((prevenir) => prevenir());
}

let chargement: Promise<void> | null = null;

export function chargerHistorique(): Promise<void> {
  chargement ??= AsyncStorage.getItem(CLE)
    .then((brut) => { if (brut) publier({ ...VIDE, ...JSON.parse(brut) }); })
    .catch((err) => console.warn('[TerraAI][Historique] Lecture impossible :', err));
  return chargement;
}

async function modifier(changer: (h: Historique) => Historique) {
  await chargerHistorique(); // sinon on écraserait ce qui est déjà enregistré
  publier(changer(etat));
  try {
    await AsyncStorage.setItem(CLE, JSON.stringify(etat));
  } catch (err) {
    console.warn('[TerraAI][Historique] Enregistrement impossible :', err);
  }
}

// ─── Photos ──────────────────────────────────────────────────────────────────

// Pas de stockage de fichiers dans un navigateur : l'historique y est sans photo.
const PHOTOS_POSSIBLES = Platform.OS !== 'web';
const dossier = () => new Directory(Paths.document, 'diagnostics');

export const uriPhoto = (a: Analyse) =>
  (PHOTOS_POSSIBLES && a.photo ? new File(dossier(), a.photo).uri : null);

function garderPhoto(id: string, base64: string): string | null {
  if (!PHOTOS_POSSIBLES) return null;
  try {
    dossier().create({ intermediates: true, idempotent: true });
    const fichier = new File(dossier(), `${id}.jpg`);
    fichier.write(base64, { encoding: 'base64' });
    return fichier.name;
  } catch (err) {
    console.warn('[TerraAI][Historique] Photo non gardée :', err); // stockage plein, par exemple
    return null;
  }
}

function effacerPhoto(a: Analyse) {
  if (!PHOTOS_POSSIBLES || !a.photo) return;
  try {
    const fichier = new File(dossier(), a.photo);
    if (fichier.exists) fichier.delete();
  } catch { /* sans conséquence : la fiche n'est plus affichée */ }
}

// ─── Actions ─────────────────────────────────────────────────────────────────

const nouvelId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export function enregistrerAnalyse(type: TypeDiagnostic, photo: Photo, resultat: Resultat) {
  return modifier((h) => {
    const id = nouvelId();
    const analyse: Analyse = {
      ...resultat, id, type, date: Date.now(), photo: garderPhoto(id, photo.base64),
    };
    h.analyses.slice(MAX_ANALYSES - 1).forEach(effacerPhoto);
    return {
      ...h,
      analyses: [analyse, ...h.analyses.slice(0, MAX_ANALYSES - 1)],
      totaux: { ...h.totaux, [type]: h.totaux[type] + 1 },
    };
  });
}

export function ajouterMessage(message: Omit<ChatMessage, 'id' | 'date'>) {
  return modifier((h) => {
    const m: ChatMessage = { ...message, id: nouvelId(), date: Date.now() };
    const suite = { ...h, conversation: [...h.conversation, m].slice(-MAX_MESSAGES) };
    if (m.role === 'assistant') return suite;
    return {
      ...suite,
      questions: [{ id: m.id, date: m.date, texte: m.content }, ...h.questions].slice(0, MAX_QUESTIONS),
      totaux: { ...h.totaux, question: h.totaux.question + 1 },
    };
  });
}

export const viderConversation = () => modifier((h) => ({ ...h, conversation: [] }));

/** À la déconnexion : le téléphone peut être partagé. */
export async function effacerHistorique() {
  await chargerHistorique();
  etat.analyses.forEach(effacerPhoto);
  publier(VIDE);
  await AsyncStorage.removeItem(CLE);
}
