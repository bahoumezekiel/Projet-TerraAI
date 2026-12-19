import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Bouton, Champ, Lien, MessageErreur, PageFormulaire, messageDe } from '../components/Formulaire';
import { connexion, pageDepart, useCompte } from '../services/compte';

export default function ConnexionScreen() {
  const router = useRouter();
  const { configure, profil } = useCompte();
  const [telephone, setTelephone] = useState(profil.telephone ?? '');
  const [motDePasse, setMotDePasse] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState('');

  const actif = telephone.trim() !== '' && motDePasse !== '';

  const valider = async () => {
    if (!actif || enCours) return;
    setErreur('');
    setEnCours(true);
    try {
      await connexion(telephone, motDePasse);
      router.dismissTo(pageDepart());
    } catch (err) {
      setErreur(messageDe(err));
      setEnCours(false);
    }
  };

  return (
    <PageFormulaire titre="🔑 Connexion" sousTitre="Retrouvez votre profil sur ce téléphone">
      <Champ label="TÉLÉPHONE" value={telephone} onChangeText={setTelephone}
        placeholder="70 12 34 56" keyboardType="phone-pad" autoComplete="tel" />
      <Champ label="MOT DE PASSE" secret value={motDePasse} onChangeText={setMotDePasse}
        autoComplete="current-password" onSubmitEditing={valider} />
      <MessageErreur>{erreur}</MessageErreur>
      <Bouton texte="Se connecter" onPress={valider} actif={actif} enCours={enCours} />
      <Lien
        texte={configure ? 'Créer un compte' : 'Pas encore de compte ? Commencer'}
        onPress={() => router.replace(configure ? '/onboarding/profil' : '/onboarding/langue')}
      />
    </PageFormulaire>
  );
}
