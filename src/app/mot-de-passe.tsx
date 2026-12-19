import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Bouton, Champ, Lien, MessageErreur, PageFormulaire, messageDe } from '../components/Formulaire';
import { changerMotDePasse, deconnexion, pageDepart, useCompte } from '../services/compte';

export default function MotDePasseScreen() {
  const router = useRouter();
  const { connecte, doitChangerMdp } = useCompte();
  // Figé à l'ouverture : l'écran ne change pas de forme au moment où il se ferme.
  const [obligatoire] = useState(doitChangerMdp);
  const [ancien, setAncien] = useState('');
  const [nouveau, setNouveau] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState('');

  const actif = ancien !== '' && nouveau.length >= 8;

  const valider = async () => {
    if (!actif || enCours) return;
    setErreur('');
    setEnCours(true);
    try {
      await changerMotDePasse(ancien, nouveau);
      if (obligatoire) router.dismissTo(pageDepart());
      else router.back();
    } catch (err) {
      setErreur(messageDe(err));
      setEnCours(false);
    }
  };

  return (
    <PageFormulaire
      titre="🔒 Nouveau mot de passe"
      sousTitre={obligatoire
        ? 'Remplacez le mot de passe provisoire que vous avez reçu'
        : 'Vos autres appareils seront déconnectés'}
    >
      <Champ label={obligatoire ? 'MOT DE PASSE PROVISOIRE' : 'MOT DE PASSE ACTUEL'} secret
        value={ancien} onChangeText={setAncien} autoComplete="current-password" />
      <Champ label="NOUVEAU MOT DE PASSE (8 caractères minimum)" secret
        value={nouveau} onChangeText={setNouveau} autoComplete="new-password" onSubmitEditing={valider} />
      <MessageErreur>{erreur}</MessageErreur>
      <Bouton texte="Enregistrer" onPress={valider} actif={actif} enCours={enCours} />
      {!connecte
        ? <Lien texte="Se reconnecter" onPress={() => router.replace('/connexion')} />
        : obligatoire
          ? <Lien texte="Se déconnecter" onPress={async () => { await deconnexion(); router.replace(pageDepart()); }} />
          : <Lien texte="Annuler" onPress={() => router.back()} />}
    </PageFormulaire>
  );
}
