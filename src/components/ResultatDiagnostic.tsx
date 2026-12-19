import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import type { TypeDiagnostic } from '../services/api';
import type { Resultat } from '../services/historique';
import { Bouton, Lien } from './Formulaire';

const GRAVITE = {
  faible: { color: '#166534', bg: '#F0FDF4', texte: 'Gravité faible' },
  modéré: { color: '#92400E', bg: '#FFF8E1', texte: 'Gravité modérée' },
  élevé: { color: '#991B1B', bg: '#FFF1F2', texte: 'Gravité élevée' },
};

export const AVERTISSEMENT: Partial<Record<TypeDiagnostic, string>> = {
  pest: 'La reconnaissance des insectes se trompe encore souvent. Comparez avec ce que vous voyez avant de traiter.',
};

const ORIGINE = {
  catalogue: 'Fiche du catalogue TerraAI.',
  assistant: 'Fiche rédigée par l\'assistant. Confirmez avec un agent agricole avant de traiter.',
  repli: 'Fiche courte : les conseils détaillés ne sont pas disponibles pour l\'instant.',
  incertain: null,
};

function Carte({ emoji, titre, children }: { emoji?: string; titre?: string; children: ReactNode }) {
  return (
    <View style={{
      backgroundColor: '#FFFFFF', borderRadius: 20, padding: 18,
      elevation: 3, shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8,
    }}>
      {titre && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <Text style={{ fontSize: 20 }}>{emoji}</Text>
          <Text style={{ flex: 1, fontSize: 16, fontWeight: '700', color: '#1A1A1A' }}>{titre}</Text>
        </View>
      )}
      {children}
    </View>
  );
}

function Pastille({ color, bg, texte }: { color: string; bg: string; texte: string }) {
  return (
    <View style={{ backgroundColor: bg, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6 }}>
      <Text style={{ fontSize: 13, fontWeight: '700', color }}>{texte}</Text>
    </View>
  );
}

/** Fiche envoyée par le serveur, pour une maladie comme pour un ravageur. */
export function FicheResultat({ photo, resultat, avertissement, texteBouton = 'Nouvelle photo', onNouvelle }: {
  photo: string | null; resultat: Resultat; avertissement?: string; texteBouton?: string; onNouvelle: () => void;
}) {
  const { fiche, confiance, sain } = resultat;
  const gravite = !sain && !fiche.incertain && fiche.severite ? GRAVITE[fiche.severite] : null;

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 40 }}>
      <View style={{ height: photo ? 260 : 130, backgroundColor: '#2E5C31' }}>
        {photo && <Image style={{ width: '100%', height: '100%' }} source={{ uri: photo }} contentFit="cover" />}
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.8)']}
          style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: 16, paddingTop: 60 }}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '800' }}>{fiche.nom}</Text>
          {fiche.nom_scientifique !== '' && (
            <Text style={{ color: '#E0E0E0', fontSize: 12, fontStyle: 'italic', marginTop: 2 }}>
              {fiche.nom_scientifique}
            </Text>
          )}
        </LinearGradient>
      </View>

      <View style={{ padding: 16, gap: 14 }}>
        <Carte>
          {!fiche.incertain && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              {sain && <Pastille {...GRAVITE.faible} texte="Aucune maladie" />}
              {gravite && <Pastille {...gravite} />}
              <Pastille color="#2E5C31" bg="#E8F5E9" texte={`Confiance ${confiance.toFixed(0)} %`} />
            </View>
          )}
          <Text style={{ fontSize: 14, color: '#374151', lineHeight: 22 }}>{fiche.description}</Text>
          {!fiche.incertain && fiche.cultures.length > 0 && (
            <Text style={{ fontSize: 14, color: '#374151', lineHeight: 22, marginTop: 10 }}>
              <Text style={{ fontWeight: '700' }}>Culture : {fiche.cultures.join(', ')}.</Text>
              {' '}Si ce n'est pas votre plante, ne tenez pas compte de ce résultat.
            </Text>
          )}
          {!fiche.incertain && avertissement && (
            <Text style={{ fontSize: 14, color: '#92400E', lineHeight: 22, marginTop: 10 }}>{avertissement}</Text>
          )}
        </Carte>

        {fiche.traitements.length > 0 && (
          <Carte emoji={fiche.incertain ? '📷' : '💊'} titre={fiche.incertain ? 'Pour une meilleure photo' : 'Que faire'}>
            {fiche.traitements.map((t, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 12, marginBottom: 12, alignItems: 'flex-start' }}>
                <View style={{
                  width: 26, height: 26, borderRadius: 8, marginTop: 1,
                  backgroundColor: '#2E5C31', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>{i + 1}</Text>
                </View>
                <Text style={{ flex: 1, fontSize: 14, color: '#374151', lineHeight: 21 }}>{t}</Text>
              </View>
            ))}
          </Carte>
        )}

        {fiche.prevention.length > 0 && (
          <Carte emoji="🛡️" titre="Prévention">
            {fiche.prevention.map((t, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#2E5C31', marginTop: 7 }} />
                <Text style={{ flex: 1, fontSize: 14, color: '#374151', lineHeight: 21 }}>{t}</Text>
              </View>
            ))}
          </Carte>
        )}

        {ORIGINE[fiche.source] && (
          <Text style={{ fontSize: 12, color: '#6B7280', lineHeight: 18, textAlign: 'center' }}>
            {ORIGINE[fiche.source]}
          </Text>
        )}
        <Bouton texte={texteBouton} onPress={onNouvelle} />
      </View>
    </ScrollView>
  );
}

/** L'analyse a échoué : on le dit, sans proposer de diagnostic. */
export function EchecAnalyse({ erreur, onReessayer, onNouvelle }: {
  erreur: string; onReessayer: () => void; onNouvelle: () => void;
}) {
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}>
      <View accessibilityRole="alert" style={{ alignItems: 'center', marginBottom: 28 }}>
        <Ionicons name="cloud-offline-outline" size={56} color="#D95C14" />
        <Text style={{ fontSize: 20, fontWeight: '800', color: '#1A1A1A', textAlign: 'center', marginTop: 16 }}>
          Votre photo n'a pas été analysée
        </Text>
        <Text style={{ fontSize: 15, color: '#4B5563', textAlign: 'center', marginTop: 10, lineHeight: 22 }}>
          {erreur}
        </Text>
      </View>
      <Bouton texte="Réessayer avec cette photo" onPress={onReessayer} />
      <Lien texte="Nouvelle photo" onPress={onNouvelle} />
    </ScrollView>
  );
}
