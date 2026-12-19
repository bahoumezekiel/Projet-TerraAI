import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { uriPhoto, useHistorique, type Analyse } from '../services/historique';
import { AVERTISSEMENT, FicheResultat } from './ResultatDiagnostic';

const MOIS = ['jan.', 'fév.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export function dateLisible(ms: number): string {
  const d = new Date(ms);
  const heure = `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`;
  return `${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}, ${heure}`;
}

/** Analyses gardées sur le téléphone. Toucher une ligne rouvre sa fiche. */
export function ListeAnalyses() {
  const { analyses } = useHistorique();
  const [ouverte, setOuverte] = useState<Analyse | null>(null);

  if (analyses.length === 0) {
    return (
      <Text style={{ fontSize: 14, color: '#6B7280', lineHeight: 21 }}>
        Aucun diagnostic pour l'instant. Les photos que vous ferez analyser apparaîtront ici.
      </Text>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      {analyses.map((a) => {
        const photo = uriPhoto(a);
        return (
          <Pressable
            key={a.id}
            onPress={() => setOuverte(a)}
            accessibilityRole="button"
            style={{
              backgroundColor: '#FFFFFF', borderRadius: 18, overflow: 'hidden',
              flexDirection: 'row', alignItems: 'center',
              elevation: 3, shadowColor: '#000',
              shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 6,
            }}
          >
            <View style={{ width: 84, height: 84, backgroundColor: '#E8F5E9', alignItems: 'center', justifyContent: 'center' }}>
              {photo
                ? <Image style={{ width: 84, height: 84 }} source={{ uri: photo }} contentFit="cover" />
                : <Text style={{ fontSize: 28 }}>{a.type === 'pest' ? '🐛' : '🌿'}</Text>}
            </View>
            <View style={{ flex: 1, padding: 12 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: '#1A1A1A' }} numberOfLines={2}>
                {a.fiche.nom}
              </Text>
              <Text style={{ fontSize: 12, color: '#6B7280', marginTop: 4 }}>{dateLisible(a.date)}</Text>
            </View>
          </Pressable>
        );
      })}

      <Modal visible={ouverte !== null} animationType="slide" onRequestClose={() => setOuverte(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#F5F2EB' }}>
          {ouverte && (
            <FicheResultat
              photo={uriPhoto(ouverte)} resultat={ouverte} avertissement={AVERTISSEMENT[ouverte.type]}
              texteBouton="Fermer" onNouvelle={() => setOuverte(null)}
            />
          )}
        </SafeAreaView>
      </Modal>
    </View>
  );
}
