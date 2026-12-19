import { View, Text, Pressable, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { moisLisible, type Prix } from '../services/donnees';
import type { MarketPrice } from '../types/types';

export const CATEGORY_EMOJIS: Record<MarketPrice['category'], string> = {
  céréale: '🌾', légumineuse: '🌱', oléagineux: '🥜', maraîcher: '🍅',
};

/** Espace entre les milliers : 22230 → « 22 230 ». */
export const nombre = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, '\u00A0');

export function Variation({ valeur }: { valeur: number }) {
  const couleur = valeur > 0 ? '#15803D' : valeur < 0 ? '#DC2626' : '#4B5563';
  return (
    <View style={{
      flexDirection: 'row', alignItems: 'center', gap: 4,
      backgroundColor: valeur > 0 ? '#F0FDF4' : valeur < 0 ? '#FFF1F2' : '#F3F4F6',
      borderRadius: 20, paddingHorizontal: 8, paddingVertical: 4,
    }}>
      {valeur !== 0 && (
        <Ionicons name={valeur > 0 ? 'trending-up' : 'trending-down'} size={12} color={couleur} />
      )}
      <Text style={{ fontSize: 11, fontWeight: '700', color: couleur }}>
        {valeur > 0 ? '+' : valeur < 0 ? '−' : ''}{String(Math.abs(valeur)).replace('.', ',')} %
      </Text>
    </View>
  );
}

/** Prix publiés chaque mois par l'État, avec leur mois et leur source. */
export function PrixOfficiels({ officiels }: { officiels: NonNullable<Prix['officiels']> }) {
  return (
    <View style={{
      backgroundColor: '#FFFFFF', borderRadius: 20, marginBottom: 20,
      elevation: 3, shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8,
    }}>
      <View style={{ padding: 16, paddingBottom: 8 }}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: '#1A1A1A' }}>
          Prix officiels de {moisLisible(officiels.mois)}
        </Text>
        <Text style={{ fontSize: 12, color: '#6B7280', marginTop: 3, lineHeight: 17 }}>
          Prix sur les marchés, tous lieux confondus. La flèche compare avec le mois d’avant.
        </Text>
      </View>
      {officiels.prix.map((p) => (
        <View key={p.product} style={{
          flexDirection: 'row', alignItems: 'center', gap: 10,
          paddingHorizontal: 16, paddingVertical: 12,
          borderTopWidth: 1, borderTopColor: '#F5F0E8',
        }}>
          <Text style={{ fontSize: 22 }}>{CATEGORY_EMOJIS[p.category]}</Text>
          <Text style={{ flex: 1, fontSize: 14, fontWeight: '600', color: '#1A1A1A' }}>{p.product}</Text>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: '#1A1A1A' }}>{nombre(p.price)} FCFA</Text>
            <Text style={{ fontSize: 11, color: '#6B7280' }}>le {p.unit}</Text>
          </View>
          <Variation valeur={p.variation} />
        </View>
      ))}
      <Pressable
        onPress={() => Linking.openURL(officiels.lien).catch(() => {})}
        accessibilityRole="link"
        style={{ padding: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F5F0E8' }}
      >
        <Text style={{ fontSize: 12, color: '#2E5C31', lineHeight: 17 }}>
          Source : {officiels.source}
        </Text>
      </Pressable>
    </View>
  );
}
