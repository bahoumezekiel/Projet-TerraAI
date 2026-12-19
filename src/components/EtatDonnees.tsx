import { View, Text, Pressable, ActivityIndicator } from 'react-native';

/** À la place des données quand il n'y en a aucune : attente, ou panne expliquée. */
export function SansDonnees({ quoi, chargement, erreur, reessayer }: {
  quoi: string; chargement: boolean; erreur: string | null; reessayer: () => void;
}) {
  return (
    <View style={{ backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, marginBottom: 20, alignItems: 'center', gap: 10 }}>
      {chargement || !erreur ? (
        <>
          <ActivityIndicator color="#2E5C31" />
          <Text style={{ fontSize: 13, color: '#4B5563' }}>Chargement {quoi}…</Text>
        </>
      ) : (
        <>
          <Text style={{ fontSize: 13, color: '#4B5563', textAlign: 'center', lineHeight: 19 }}>{erreur}</Text>
          <Pressable
            onPress={reessayer}
            accessibilityRole="button"
            style={{ backgroundColor: '#2E5C31', borderRadius: 14, paddingHorizontal: 20, paddingVertical: 12 }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>Réessayer</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}
