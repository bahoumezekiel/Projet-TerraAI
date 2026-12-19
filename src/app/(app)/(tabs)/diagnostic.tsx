import { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Animated,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useDiagnostic } from '../../../hooks/useDiagnostic';
import { useHistorique } from '../../../services/historique';
import { ListeAnalyses } from '../../../components/ListeAnalyses';
import { choisirPhoto } from '../../../services/photo';
import { EchecAnalyse, FicheResultat } from '../../../components/ResultatDiagnostic';

// Ce que le modèle a appris à reconnaître (classes_disease.json), pour les cultures courantes ici.
const CULTURES_RECONNUES = [
  { emoji: '🌽', nom: 'Maïs', detail: 'Rouille, helminthosporiose, cercosporiose' },
  { emoji: '🍅', nom: 'Tomate', detail: 'Mildiou, alternariose, virus et 5 autres problèmes' },
  { emoji: '🫑', nom: 'Poivron et piment', detail: 'Taches bactériennes' },
  { emoji: '🥔', nom: 'Pomme de terre', detail: 'Mildiou, alternariose' },
  { emoji: '🎃', nom: 'Courge', detail: 'Oïdium' },
];

// ─── Écran analyse ────────────────────────────────────────────────────────────
function AnalyseScreen({ imageUri }: { imageUri: string }) {
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const [step, setStep] = useState(0);
  const steps = ['Détection', 'Classification', 'Recommandations'];

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.08, duration: 700, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    ).start();

    const t1 = setTimeout(() => setStep(1), 900);
    const t2 = setTimeout(() => setStep(2), 1900);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: '#F5F2EB', alignItems: 'center', justifyContent: 'center', padding: 32 }}>
      <Animated.View style={{
        transform: [{ scale: pulseAnim }],
        borderRadius: 24, overflow: 'hidden',
        width: 220, height: 220, marginBottom: 32,
        elevation: 8, shadowColor: '#2E5C31',
        shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 12,
      }}>
        <Image
          style={{ width: 220, height: 220 }}
          source={{ uri: imageUri }}
          contentFit="cover"
        />
        <View style={{
          position: 'absolute', inset: 0,
          backgroundColor: 'rgba(46,92,49,0.5)',
          alignItems: 'center', justifyContent: 'center',
        }}>
          <ActivityIndicator size="large" color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600', marginTop: 10 }}>
            Analyse en cours...
          </Text>
        </View>
      </Animated.View>

      <Text style={{ fontSize: 20, fontWeight: '800', color: '#1A1A1A', textAlign: 'center' }}>
        🔬 Analyse de votre plante
      </Text>
      <Text style={{ fontSize: 13, color: '#6B7280', textAlign: 'center', marginTop: 8, lineHeight: 20 }}>
        Connexion au modèle IA en cours{'\n'}identification de la maladie éventuelle
      </Text>

      <View style={{ flexDirection: 'row', gap: 8, marginTop: 28 }}>
        {steps.map((s, i) => (
          <View key={s} style={{
            paddingHorizontal: 14, paddingVertical: 8,
            borderRadius: 20,
            backgroundColor: i <= step ? '#2E5C31' : '#E8F5E9',
            flexDirection: 'row', alignItems: 'center', gap: 5,
          }}>
            {i < step && (
              <Ionicons name="checkmark" size={12} color="#FFFFFF" />
            )}
            {i === step && (
              <ActivityIndicator size={10} color="#FFFFFF" />
            )}
            <Text style={{
              fontSize: 12, fontWeight: '700',
              color: i <= step ? '#FFFFFF' : '#2E5C31',
            }}>
              {s}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// ─── Screen principal ─────────────────────────────────────────────────────────
export default function DiagnosticScreen() {
  const [historique, setHistorique] = useState(false);
  const { analyses } = useHistorique();
  const [permissionDenied, setPermissionDenied] = useState(false);
  const { photo, resultat, erreur, enCours, analyser, reset: vider } = useDiagnostic('disease');
  const screen = historique ? 'historique' : enCours ? 'analyse' : resultat ? 'resultat' : erreur ? 'echec' : 'accueil';

  const prendre = async (origine: 'camera' | 'galerie') => {
    const choix = await choisirPhoto(origine);
    setPermissionDenied(choix === 'refus');
    if (choix && choix !== 'refus') analyser(choix);
  };

  const reset = () => {
    setHistorique(false);
    vider();
    setPermissionDenied(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#F5F2EB' }}>
      <StatusBar barStyle="light-content" backgroundColor="#1A3C28" />
      <SafeAreaView style={{ flex: 1 }}>

        {/* Header */}
        <LinearGradient
          colors={['#1A3C28', '#2E5C31']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            paddingHorizontal: 20,
            paddingTop: 12,
            paddingBottom: 18,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
          }}
        >
          {screen !== 'accueil' && (
            <Pressable
              onPress={reset}
              style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
            </Pressable>
          )}
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '800' }}>
              {screen === 'accueil' ? '🌿 Diagnostic IA' :
               screen === 'analyse' ? '🔬 Analyse...' :
               screen === 'resultat' ? '📋 Résultat' :
               screen === 'echec' ? 'Analyse impossible' : '📂 Historique'}
            </Text>
            <Text style={{ color: '#A5D6A7', fontSize: 11, marginTop: 1 }}>
              {screen === 'accueil' ? 'Maladies des feuilles' :
               screen === 'analyse' ? 'Traitement en cours...' :
               screen === 'resultat' ? 'Analyse terminée' :
               screen === 'echec' ? 'Aucun diagnostic' : `${analyses.length} analyse${analyses.length > 1 ? 's' : ''} sur ce téléphone`}
            </Text>
          </View>
          {screen === 'accueil' && (
            <Pressable
              onPress={() => setHistorique(true)}
              style={{
                flexDirection: 'row', alignItems: 'center', gap: 6,
                backgroundColor: 'rgba(255,255,255,0.15)',
                borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8,
              }}
            >
              <Ionicons name="time-outline" size={14} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '600' }}>
                Historique
              </Text>
            </Pressable>
          )}
        </LinearGradient>

        {/* ── Accueil ── */}
        {screen === 'accueil' && (
          <ScrollView
            contentContainerStyle={{ paddingBottom: 40 }}
            showsVerticalScrollIndicator={false}
          >
            <View style={{ height: 220, position: 'relative' }}>
              <Image
                style={{ width: '100%', height: '100%' }}
                source={{ uri: 'https://miaoda-site-img.s3cdn.medo.dev/images/KLing_c0006b1c-4ee3-4c4c-9b54-d17cfc05765d.jpg' }}
                contentFit="cover"
              />
              <LinearGradient
                colors={['rgba(0,0,0,0.1)', 'rgba(0,0,0,0.65)']}
                style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'flex-end', padding: 24 }}
              >
                <Text style={{ fontSize: 40, marginBottom: 8 }}>🌿</Text>
                <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '800', textAlign: 'center' }}>
                  Diagnostic IA des maladies
                </Text>
                <Text style={{ color: '#E0E0E0', fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 19 }}>
                  Photographiez une seule feuille, de près et en pleine lumière
                </Text>
              </LinearGradient>
            </View>

            <View style={{ padding: 16 }}>
              <View style={{
                flexDirection: 'row', gap: 12, alignItems: 'center',
                backgroundColor: '#E8F5E9', borderRadius: 18,
                padding: 16, marginBottom: 20,
                borderLeftWidth: 4, borderLeftColor: '#2E5C31',
              }}>
                <View style={{
                  width: 44, height: 44, borderRadius: 14,
                  backgroundColor: '#2E5C31', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Ionicons name="flash" size={22} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: '#1B5E20' }}>
                    Cultures reconnues
                  </Text>
                  <Text style={{ fontSize: 12, color: '#2E7D32', marginTop: 3, lineHeight: 18 }}>
                    Le mil, le sorgho, le coton, le niébé et le sésame ne sont pas encore reconnus : le résultat serait faux.
                  </Text>
                </View>
              </View>

              {permissionDenied && (
                <View style={{
                  backgroundColor: '#FFF1F2', borderRadius: 14, padding: 14,
                  borderLeftWidth: 4, borderLeftColor: '#EF4444', marginBottom: 16,
                }}>
                  <Text style={{ fontSize: 13, color: '#991B1B' }}>
                    ⚠️ Permission refusée. Veuillez autoriser l'accès dans les paramètres.
                  </Text>
                </View>
              )}

              <View style={{ gap: 12, marginBottom: 28 }}>
                <Pressable
                  onPress={() => prendre('camera')}
                  style={({ pressed }) => ({
                    borderRadius: 18, overflow: 'hidden',
                    opacity: pressed ? 0.9 : 1,
                    elevation: 5,
                    shadowColor: '#2E5C31',
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.3, shadowRadius: 8,
                  })}
                >
                  <LinearGradient
                    colors={['#2E7D52', '#2E5C31']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={{
                      flexDirection: 'row', alignItems: 'center',
                      justifyContent: 'center', gap: 12, paddingVertical: 18,
                    }}
                  >
                    <View style={{
                      width: 42, height: 42, borderRadius: 14,
                      backgroundColor: 'rgba(255,255,255,0.2)',
                      alignItems: 'center', justifyContent: 'center',
                    }}>
                      <Ionicons name="camera" size={22} color="#FFFFFF" />
                    </View>
                    <View>
                      <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 16 }}>
                        Prendre une photo
                      </Text>
                      <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 11, marginTop: 1 }}>
                        Il faut du réseau
                      </Text>
                    </View>
                  </LinearGradient>
                </Pressable>

                <Pressable
                  onPress={() => prendre('galerie')}
                  style={({ pressed }) => ({
                    borderRadius: 18, borderWidth: 2, borderColor: '#2E5C31',
                    backgroundColor: '#FFFFFF', flexDirection: 'row',
                    alignItems: 'center', justifyContent: 'center',
                    gap: 12, paddingVertical: 16,
                    opacity: pressed ? 0.85 : 1,
                    elevation: 2,
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 1 },
                    shadowOpacity: 0.08, shadowRadius: 4,
                  })}
                >
                  <Ionicons name="images-outline" size={22} color="#2E5C31" />
                  <Text style={{ fontWeight: '700', fontSize: 15, color: '#2E5C31' }}>
                    Choisir depuis la galerie
                  </Text>
                </Pressable>
              </View>

              <Text style={{ fontSize: 15, fontWeight: '700', color: '#1A1A1A', marginBottom: 12 }}>
                Maladies reconnues par culture
              </Text>
              <View style={{ gap: 10 }}>
                {CULTURES_RECONNUES.map((c) => (
                  <View key={c.nom} style={{
                    backgroundColor: '#FFFFFF', borderRadius: 16,
                    padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12,
                    elevation: 2, shadowColor: '#000',
                    shadowOffset: { width: 0, height: 1 },
                    shadowOpacity: 0.06, shadowRadius: 4,
                  }}>
                    <Text style={{ fontSize: 26 }}>{c.emoji}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: '#1A1A1A' }}>{c.nom}</Text>
                      <Text style={{ fontSize: 12, color: '#6B7280', marginTop: 2 }}>{c.detail}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          </ScrollView>
        )}

        {/* ── Analyse ── */}
        {screen === 'analyse' && photo && (
          <AnalyseScreen imageUri={photo.uri} />
        )}

        {/* ── Résultat ── */}
        {screen === 'resultat' && photo && resultat && (
          <FicheResultat photo={photo.uri} resultat={resultat} onNouvelle={reset} />
        )}

        {/* ── Échec ── */}
        {screen === 'echec' && photo && erreur && (
          <EchecAnalyse erreur={erreur} onReessayer={() => analyser(photo)} onNouvelle={reset} />
        )}

        {/* ── Historique ── */}
        {screen === 'historique' && (
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
            <ListeAnalyses />
          </ScrollView>
        )}

      </SafeAreaView>
    </View>
  );
}