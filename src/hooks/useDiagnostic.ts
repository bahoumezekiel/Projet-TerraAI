import { useCallback, useRef, useState } from 'react';
import { analyserPhoto, type TypeDiagnostic } from '../services/api';
import { enregistrerAnalyse, type Photo, type Resultat } from '../services/historique';

type Etat = { photo: Photo | null; resultat: Resultat | null; erreur: string | null; enCours: boolean };

const VIDE: Etat = { photo: null, resultat: null, erreur: null, enCours: false };

/**
 * Analyse d'une photo par le serveur. En cas d'échec, il n'y a PAS de résultat :
 * un diagnostic d'exemple pourrait faire traiter un champ pour rien.
 */
export function useDiagnostic(type: TypeDiagnostic) {
  const [etat, setEtat] = useState<Etat>(VIDE);
  const demande = useRef(0); // ignore la réponse d'une analyse abandonnée

  const analyser = useCallback(async (photo: Photo) => {
    const n = ++demande.current;
    setEtat({ ...VIDE, photo, enCours: true });
    let suite: Partial<Etat>;
    try {
      const { prediction, confidence, fiche } = await analyserPhoto(type, photo.base64);
      // « class_12 » : le serveur n'a pas les noms, la fiche serait devinée.
      if (!fiche || (!fiche.incertain && /^class_\d+$/.test(prediction))) {
        throw new Error('Le serveur ne peut pas nommer ce qu\'il a reconnu. Réessayez plus tard.');
      }
      suite = { resultat: { fiche, confiance: confidence, sain: !fiche.incertain && /healthy$/i.test(prediction) } };
    } catch (err) {
      console.warn('[TerraAI][Diagnostic]', err);
      suite = { erreur: err instanceof Error ? err.message : 'Une erreur est survenue. Réessayez.' };
    }
    if (n !== demande.current) return;
    setEtat({ ...VIDE, photo, ...suite });
    // « Photo peu claire » n'est pas un diagnostic : on ne la garde pas.
    if (suite.resultat && !suite.resultat.fiche.incertain) enregistrerAnalyse(type, photo, suite.resultat);
  }, [type]);

  const reset = useCallback(() => {
    demande.current++;
    setEtat(VIDE);
  }, []);

  return { ...etat, analyser, reset };
}
