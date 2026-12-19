import { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { Bouton, Champ, Lien, MessageErreur, PageFormulaire, messageDe } from '../../components/Formulaire';
import { ErreurReseau } from '../../services/api';
import {
  enregistrerLocal, inscription, modifierProfil, pageDepart, terminerConfiguration, useCompte,
} from '../../services/compte';

/** Dernière étape : crée le compte, ou met à jour celui qui est déjà connecté. */
export default function ProfilScreen() {
  const router = useRouter();
  const { connecte, profil } = useCompte();
  const [nom, setNom] = useState(profil.nom ?? '');
  const [telephone, setTelephone] = useState(profil.telephone ?? '');
  const [motDePasse, setMotDePasse] = useState('');
  const [superficie, setSuperficie] = useState(profil.superficie ?? '');
  const [loading, setLoading] = useState(false);
  const [erreur, setErreur] = useState('');
  const [horsLigne, setHorsLigne] = useState(false);

  const actif = nom.trim().length >= 2
    && (connecte || (telephone.trim() !== '' && motDePasse.length >= 8));

  const ouvrirApp = () => router.dismissTo(pageDepart());

  const handleFinish = async () => {
    if (!actif || loading) return;
    setErreur('');
    setHorsLigne(false);
    setLoading(true);
    const champs = { nom: nom.trim(), superficie: superficie || null };
    try {
      if (connecte) {
        const { langue, region, cultures } = profil;
        await modifierProfil({ ...champs, langue, region, cultures });
      } else {
        await enregistrerLocal({ ...champs, telephone: telephone.trim() });
        await inscription(telephone, motDePasse);
      }
      ouvrirApp();
    } catch (err) {
      setErreur(messageDe(err));
      setHorsLigne(err instanceof ErreurReseau);
      setLoading(false);
    }
  };

  const continuerSansCompte = async () => {
    await terminerConfiguration();
    ouvrirApp();
  };

  return (
    <PageFormulaire
      titre={connecte ? '👤 Votre profil' : '👤 Votre compte'}
      sousTitre="Dernière étape — personnalisez votre expérience"
      entete={(
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 20 }}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={{
              width: i === 3 ? 24 : 8, height: 8, borderRadius: 4, backgroundColor: '#FFFFFF',
            }} />
          ))}
        </View>
      )}
    >
      <Champ label="NOM COMPLET" value={nom} onChangeText={setNom}
        placeholder="Ex : Moussa Kaboré" autoComplete="name" />

      {!connecte && (
        <>
          <Champ label="TÉLÉPHONE" value={telephone} onChangeText={setTelephone}
            placeholder="70 12 34 56" keyboardType="phone-pad" autoComplete="tel" />
          <Champ label="MOT DE PASSE (8 caractères minimum)" secret value={motDePasse}
            onChangeText={setMotDePasse} autoComplete="new-password" />
        </>
      )}

      <Text style={{ fontSize: 13, fontWeight: '600', color: '#6B7280', marginBottom: 8 }}>
        SUPERFICIE EXPLOITÉE (optionnel)
      </Text>
      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 32 }}>
        {['< 1 ha', '1-5 ha', '5-10 ha', '> 10 ha'].map((s) => (
          <Pressable
            key={s}
            onPress={() => setSuperficie(superficie === s ? '' : s)}
            style={{
              flex: 1, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 10, borderWidth: 2,
              borderColor: superficie === s ? '#2E5C31' : '#E8E3D8',
              backgroundColor: superficie === s ? '#E8F5E9' : '#FFFFFF',
              alignItems: 'center',
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: '600', color: superficie === s ? '#2E5C31' : '#6B7280' }}>
              {s}
            </Text>
          </Pressable>
        ))}
      </View>

      <MessageErreur>{erreur}</MessageErreur>
      <Bouton
        texte={connecte ? 'Enregistrer' : 'Créer mon compte'}
        onPress={handleFinish} actif={actif} enCours={loading}
      />
      {!connecte && horsLigne && (
        <Lien texte="Continuer sans compte pour l'instant" onPress={continuerSansCompte} />
      )}
      {!connecte && <Lien texte="J'ai déjà un compte" onPress={() => router.push('/connexion')} />}

      <Text style={{ textAlign: 'center', color: '#6B7280', fontSize: 12, marginTop: 8, lineHeight: 18 }}>
        Votre profil est enregistré sur le serveur de TerraAI. Seule l'équipe TerraAI peut le consulter.
      </Text>
    </PageFormulaire>
  );
}
