/**
 * Météo et prix : viennent du serveur, jamais de valeurs inventées.
 * La dernière réponse reste sur le téléphone, avec son heure, pour être
 * consultée sans réseau.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { MarketPrice } from '../types/types';
import { appelJson } from './api';

const MINUTE = 60_000;
const JOUR = 24 * 60 * MINUTE;

// ─── Ce que renvoie le serveur ───────────────────────────────────────────────

export type Icone = 'sunny' | 'partly-sunny' | 'cloudy' | 'rainy' | 'thunderstorm';
type Prevision = {
  day: string; tempMax: number; tempMin: number; condition: string; icon: Icone; rainChance: number;
};
export type Meteo = {
  temperature: number; condition: string; icon: Icone;
  humidity: number; windSpeed: number; rainChance: number;
  forecast: Prevision[];
};

export type PrixOfficiel = {
  product: string; category: MarketPrice['category']; unit: string; price: number; variation: number;
};
export type Prix = {
  /** Date du relevé par marché (AAAA-MM-JJ). */
  lastUpdated: string;
  /** Origine du relevé par marché. Vide ou absente : à signaler. */
  source?: string;
  prices: MarketPrice[];
  history: Record<string, number[]>;
  officiels?: { mois: string; source: string; lien: string; prix: PrixOfficiel[] };
};

// ─── Lecture avec copie sur le téléphone ─────────────────────────────────────

type Etat<T> = {
  valeur: T | null;
  /** Heure de réception (ms). */
  recu: number;
  chargement: boolean;
  erreur: string | null;
};

const VIDE: Etat<never> = { valeur: null, recu: 0, chargement: true, erreur: null };
const etats = new Map<string, Etat<unknown>>();
const enCours = new Map<string, Promise<void>>();
const abonnes = new Set<() => void>();

function publier(chemin: string, partiel: Partial<Etat<unknown>>) {
  etats.set(chemin, { ...(etats.get(chemin) ?? VIDE), ...partiel });
  abonnes.forEach((prevenir) => prevenir());
}

async function lire(cle: string, chemin: string) {
  if (!etats.get(chemin)?.valeur) {
    const copie = await AsyncStorage.getItem(cle).then((t) => (t ? JSON.parse(t) : null)).catch(() => null);
    if (copie?.chemin === chemin) publier(chemin, { valeur: copie.valeur, recu: copie.recu });
  }
  publier(chemin, { chargement: true });
  try {
    const valeur = await appelJson<unknown>(chemin);
    const recu = Date.now();
    publier(chemin, { valeur, recu, chargement: false, erreur: null });
    AsyncStorage.setItem(cle, JSON.stringify({ chemin, valeur, recu })).catch(() => {});
  } catch (err) {
    publier(chemin, { chargement: false, erreur: (err as Error).message });
  }
}

function useDonnee<T>(cle: string, chemin: string | null, fraicheur: number) {
  const etat = useSyncExternalStore(
    (prevenir) => { abonnes.add(prevenir); return () => { abonnes.delete(prevenir); }; },
    () => (chemin && etats.get(chemin)) || VIDE,
    () => VIDE,
  ) as Etat<T>;

  const actualiser = useCallback(() => {
    if (!chemin) return;
    if (!enCours.has(chemin)) {
      enCours.set(chemin, lire(cle, chemin).finally(() => enCours.delete(chemin)));
    }
  }, [cle, chemin]);

  // À chaque retour sur l'écran, si les données ont vieilli.
  useFocusEffect(useCallback(() => {
    const recu = (chemin && etats.get(chemin)?.recu) || 0;
    if (Date.now() - recu > fraicheur) actualiser();
  }, [chemin, fraicheur, actualiser]));

  return { ...etat, actualiser };
}

/** `lieu` vaut null tant qu'on ne sait pas encore où se trouve l'agriculteur. */
export function useMeteo(lieu: { lat: number; lon: number } | null) {
  // Un chiffre après la virgule (environ 10 km) : assez pour la météo, et la
  // position exacte du champ ne quitte pas le téléphone.
  const chemin = lieu && `/weather?lat=${lieu.lat.toFixed(1)}&lon=${lieu.lon.toFixed(1)}`;
  return useDonnee<Meteo>('copie_meteo', chemin, 30 * MINUTE);
}

export function usePrix() {
  return useDonnee<Prix>('copie_prix', '/market/prices', 30 * MINUTE);
}

// ─── Dates ───────────────────────────────────────────────────────────────────

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet',
  'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** « 2026-07-15 » → « 15 juillet 2026 » ; `recul` enlève des jours. */
export function dateReleve(iso: string, recul = 0): string {
  const d = new Date(Date.parse(iso) - recul * JOUR);
  return `${d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** « 2026-09 » → « septembre 2026 ». */
export function moisLisible(mois: string): string {
  const [annee, m] = mois.split('-');
  return `${MOIS[Number(m) - 1]} ${annee}`;
}

/** « il y a 5 mois », ou null si le relevé a moins de deux semaines. */
export function anciennete(iso: string): string | null {
  const jours = Math.floor((Date.now() - Date.parse(iso)) / JOUR);
  if (jours < 14) return null;
  if (jours < 60) return `il y a ${jours} jours`;
  return `il y a ${Math.floor(jours / 30.4)} mois`;
}

// ─── Météo : jours à venir et conseils ───────────────────────────────────────

/** Le Burkina Faso est à l'heure UTC toute l'année. */
const numeroJour = (ms: number) => Math.floor(ms / JOUR);

/** Les prévisions dont le jour n'est pas passé (la copie peut dater d'hier). */
export function joursAVenir(meteo: Meteo, recu: number) {
  return meteo.forecast
    .map((p, i) => ({ ...p, dans: numeroJour(recu) + i + 1 - numeroJour(Date.now()) }))
    .filter((p) => p.dans >= 0);
}

const NOMS_JOURS: Record<string, string> = {
  Lun: 'lundi', Mar: 'mardi', Mer: 'mercredi', Jeu: 'jeudi', Ven: 'vendredi', Sam: 'samedi', Dim: 'dimanche',
};
const quand = (dans: number, jour: string) =>
  dans === 0 ? "aujourd'hui" : dans === 1 ? 'demain' : NOMS_JOURS[jour] ?? jour;

export type AlerteMeteo = { id: string; icone: string; titre: string; message: string };

/** Alertes tirées des prévisions reçues, et de rien d'autre. */
export function alertesMeteo(meteo: Meteo, recu: number): AlerteMeteo[] {
  const alertes: AlerteMeteo[] = [];
  const jours = joursAVenir(meteo, recu);
  const recuAujourdhui = numeroJour(recu) === numeroJour(Date.now());

  const pluie = recuAujourdhui && meteo.rainChance >= 60
    ? { rainChance: meteo.rainChance, icon: meteo.icon, dans: 0, day: '' }
    : jours.find((j) => j.rainChance >= 60);
  if (pluie) {
    const orage = pluie.icon === 'thunderstorm';
    alertes.push({
      id: 'pluie',
      icone: orage ? '⛈️' : '🌧️',
      titre: `${orage ? 'Orage' : 'Pluie'} probable ${quand(pluie.dans, pluie.day)} (${pluie.rainChance} %)`,
      message: 'Évitez de traiter ou d’épandre de l’engrais juste avant : la pluie emporterait le produit.',
    });
  }
  const chaud = jours.find((j) => j.tempMax >= 40);
  if (chaud) {
    alertes.push({
      id: 'chaleur',
      icone: '🌡️',
      titre: `Forte chaleur ${quand(chaud.dans, chaud.day)} : ${chaud.tempMax}°`,
      message: 'Arrosez tôt le matin ou le soir, et évitez de travailler au champ en plein midi.',
    });
  }
  if (meteo.windSpeed >= 30 && Date.now() - recu < 3 * 60 * MINUTE) {
    alertes.push({
      id: 'vent',
      icone: '💨',
      titre: `Vent fort : ${meteo.windSpeed} km/h`,
      message: 'Ne pulvérisez pas : le vent disperserait le produit.',
    });
  }
  return alertes;
}
