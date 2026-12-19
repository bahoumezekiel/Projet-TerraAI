import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

/** Page avec bandeau vert, qui remonte quand le clavier s'ouvre. */
export function PageFormulaire({ titre, sousTitre, entete, children }: {
  titre: string; sousTitre: string; entete?: ReactNode; children: ReactNode;
}) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
      <View style={{ backgroundColor: '#2E5C31', padding: 24, paddingTop: 16 }}>
        {entete}
        <Text style={{ fontSize: 22, fontWeight: '700', color: '#FFFFFF' }}>{titre}</Text>
        <Text style={{ fontSize: 13, color: '#A5D6A7', marginTop: 4 }}>{sousTitre}</Text>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={{ padding: 24 }} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Champ({ label, secret, ...props }: TextInputProps & { label: string; secret?: boolean }) {
  const [visible, setVisible] = useState(false);
  return (
    <View style={{ marginBottom: 20 }}>
      <Text style={{ fontSize: 13, fontWeight: '600', color: '#6B7280', marginBottom: 8 }}>{label}</Text>
      <View style={{
        flexDirection: 'row', alignItems: 'center', backgroundColor: '#F5F2EB',
        borderRadius: 12, borderWidth: 1, borderColor: props.value ? '#2E5C31' : '#E8E3D8',
      }}>
        <TextInput
          placeholderTextColor="#9CA3AF"
          accessibilityLabel={label}
          maxLength={secret ? 128 : 80}
          {...(secret ? { autoCapitalize: 'none', autoCorrect: false } as const : {})}
          {...props}
          secureTextEntry={secret && !visible}
          style={{ flex: 1, minWidth: 0, padding: 16, fontSize: 15, color: '#1A1A1A' }}
        />
        {secret && (
          <Pressable
            onPress={() => setVisible(!visible)}
            accessibilityRole="button"
            accessibilityLabel={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
            style={{ padding: 14 }}
          >
            <Ionicons name={visible ? 'eye-off' : 'eye'} size={20} color="#6B7280" />
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function Bouton({ texte, onPress, actif = true, enCours = false }: {
  texte: string; onPress: () => void; actif?: boolean; enCours?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!actif || enCours}
      accessibilityRole="button"
      style={{
        backgroundColor: actif ? '#2E5C31' : '#D1D5DB',
        borderRadius: 16, padding: 18, alignItems: 'center',
      }}
    >
      {enCours
        ? <ActivityIndicator color="#FFFFFF" />
        : <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 16 }}>{texte}</Text>}
    </Pressable>
  );
}

export function Lien({ texte, onPress }: { texte: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ padding: 16, alignItems: 'center' }}>
      <Text style={{ fontSize: 15, fontWeight: '700', color: '#2E5C31', textAlign: 'center' }}>{texte}</Text>
    </Pressable>
  );
}

export function MessageErreur({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: '#FEF2F2', borderRadius: 12, padding: 14, marginBottom: 16 }}>
      <Text style={{ fontSize: 14, color: '#B91C1C', lineHeight: 20 }}>{children}</Text>
    </View>
  );
}

export const messageDe = (err: unknown) =>
  err instanceof Error ? err.message : 'Une erreur est survenue. Réessayez.';
