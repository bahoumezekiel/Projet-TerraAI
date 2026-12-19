import { useState } from 'react';
import { View, Text, ScrollView, Pressable, StatusBar, DimensionValue } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useDiagnostic } from '../../hooks/useDiagnostic';
import type { Photo } from '../../services/historique';
import { choisirPhoto } from '../../services/photo';
import { AVERTISSEMENT, EchecAnalyse, FicheResultat } from '../../components/ResultatDiagnostic';

const CAMERA_FEED_URL = 'https://miaoda-site-img.s3cdn.medo.dev/images/KLing_fc37e60b-957b-4b14-a5b8-e9ce73a6c999.jpg';

// ─── Vue caméra ───────────────────────────────────────────────────────────────
function CameraView({ imageUri, isScanning, onScan }: {
  imageUri: string | null;
  isScanning: boolean;
  onScan: () => void;
}) {
  const corners = [
    { top: '20%' as DimensionValue, left: '8%' as DimensionValue },
    { top: '20%' as DimensionValue, right: '8%' as DimensionValue },
    { bottom: '20%' as DimensionValue, left: '8%' as DimensionValue },
    { bottom: '20%' as DimensionValue, right: '8%' as DimensionValue },
  ];

  const displayImage = imageUri ?? CAMERA_FEED_URL;

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <View style={{ flex: 1, position: 'relative' }}>
        <Image
          style={{ width: '100%', height: '100%' }}
          source={{ uri: displayImage }}
          contentFit="cover"
        />
        <View style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.2)' }} />

        {corners.map((pos, i) => (
          <View key={i} style={{
            position: 'absolute',
            ...pos,
            width: 32, height: 32,
            borderColor: '#69F0AE',
            borderTopWidth: i < 2 ? 3 : 0,
            borderBottomWidth: i >= 2 ? 3 : 0,
            borderLeftWidth: i % 2 === 0 ? 3 : 0,
            borderRightWidth: i % 2 === 1 ? 3 : 0,
          }} />
        ))}

        <View style={{
          position: 'absolute', bottom: 20, left: 0, right: 0,
          alignItems: 'center',
        }}>
          {isScanning ? (
            <View style={{
              flexDirection: 'row', alignItems: 'center', gap: 8,
              backgroundColor: 'rgba(0,0,0,0.75)',
              borderRadius: 24, paddingHorizontal: 16, paddingVertical: 10,
            }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF5722' }} />
              <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>
                Analyse IA en cours...
              </Text>
            </View>
          ) : (
            <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13, textAlign: 'center' }}>
              {imageUri ? 'Photo prête à analyser' : 'Prenez une photo de vos cultures'}
            </Text>
          )}
        </View>
      </View>

      <View style={{
        flexDirection: 'row', alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 32, paddingVertical: 20,
        backgroundColor: '#111',
      }}>
        <View style={{ width: 48, height: 48 }} />

        <Pressable
          onPress={onScan}
          disabled={isScanning}
          accessibilityRole="button"
          accessibilityLabel={imageUri ? 'Analyser la photo' : 'Prendre une photo'}
          style={{
            width: 72, height: 72, borderRadius: 36,
            backgroundColor: '#2E5C31',
            borderWidth: 4, borderColor: 'rgba(255,255,255,0.25)',
            alignItems: 'center', justifyContent: 'center',
            elevation: 6, shadowColor: '#2E5C31',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.4, shadowRadius: 8,
          }}
        >
          <Ionicons
            name={imageUri ? 'scan' : 'camera'}
            size={30}
            color="#FFFFFF"
          />
        </Pressable>

        <View style={{
          width: 48, height: 48, borderRadius: 16,
          backgroundColor: 'rgba(255,255,255,0.1)',
          alignItems: 'center', justifyContent: 'center',
        }}>
          <Ionicons name="flash" size={22} color="#FFFFFF" />
        </View>
      </View>
    </View>
  );
}

// ─── Screen principal ─────────────────────────────────────────────────────────
export default function RavageursScreen() {
  const [prete, setPrete] = useState<Photo | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const { photo, resultat, erreur, enCours, analyser, reset } = useDiagnostic('pest');
  const imageUri = prete?.uri ?? null;

  const takePhoto = async () => {
    const choix = await choisirPhoto('camera');
    setPermissionDenied(choix === 'refus');
    if (choix && choix !== 'refus') setPrete(choix);
  };

  const recommencer = () => {
    reset();
    setPrete(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#F5F2EB' }}>
      <StatusBar barStyle="light-content" backgroundColor="#111" />
      <SafeAreaView style={{ flex: 1 }}>

        {/* ── Scanner ── */}
        {!resultat && !erreur && (
          <View style={{ flex: 1 }}>
            <LinearGradient
              colors={['#111', '#1A1A1A']}
              style={{
                flexDirection: 'row', alignItems: 'center',
                paddingHorizontal: 20, paddingTop: 12, paddingBottom: 14, gap: 12,
              }}
            >
              <View style={{
                width: 38, height: 38, borderRadius: 12,
                backgroundColor: '#FF5722', alignItems: 'center', justifyContent: 'center',
              }}>
                <Text style={{ fontSize: 18 }}>🐛</Text>
              </View>
              <View>
                <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '800' }}>
                  Scanner IA Ravageurs
                </Text>
                <Text style={{ color: '#9CA3AF', fontSize: 11, marginTop: 1 }}>
                  {imageUri ? 'Touchez pour analyser' : "Touchez l'appareil photo"}
                </Text>
              </View>
            </LinearGradient>

            {permissionDenied && (
              <View style={{
                backgroundColor: '#FFF1F2', borderRadius: 14, padding: 14,
                margin: 16, marginBottom: 0,
                borderLeftWidth: 4, borderLeftColor: '#EF4444',
              }}>
                <Text style={{ fontSize: 13, color: '#991B1B' }}>
                  ⚠️ Permission caméra refusée. Autorisez l'accès dans les paramètres.
                </Text>
              </View>
            )}

            <CameraView
              imageUri={imageUri}
              isScanning={enCours}
              onScan={() => (prete ? analyser(prete) : takePhoto())}
            />

            {/* Bouton reprendre photo */}
            {imageUri && !enCours && (
              <View style={{ backgroundColor: '#111', paddingHorizontal: 16, paddingVertical: 12 }}>
                <Pressable
                  onPress={takePhoto}
                  style={{
                    borderRadius: 16, borderWidth: 2, borderColor: '#69F0AE',
                    paddingVertical: 12, alignItems: 'center',
                    flexDirection: 'row', justifyContent: 'center', gap: 8,
                  }}
                >
                  <Ionicons name="camera-reverse-outline" size={18} color="#69F0AE" />
                  <Text style={{ color: '#69F0AE', fontWeight: '700', fontSize: 14 }}>
                    Reprendre une photo
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        )}

        {/* ── Résultat ou échec ── */}
        {photo && (resultat || erreur) && (
          <View style={{ flex: 1 }}>
            <LinearGradient
              colors={['#1A3C28', '#2E5C31']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
              style={{
                paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18,
                flexDirection: 'row', alignItems: 'center', gap: 12,
              }}
            >
              <Pressable
                onPress={recommencer}
                accessibilityRole="button"
                accessibilityLabel="Retour"
                style={{
                  width: 36, height: 36, borderRadius: 12,
                  backgroundColor: 'rgba(255,255,255,0.2)',
                  alignItems: 'center', justifyContent: 'center',
                }}
              >
                <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
              </Pressable>
              <Text style={{ flex: 1, color: '#FFFFFF', fontSize: 20, fontWeight: '800' }}>
                {resultat ? '🐛 Résultat' : 'Analyse impossible'}
              </Text>
            </LinearGradient>
            {resultat
              ? (
                <FicheResultat
                  photo={photo.uri} resultat={resultat} onNouvelle={recommencer}
                  avertissement={AVERTISSEMENT.pest}
                />
              )
              : <EchecAnalyse erreur={erreur!} onReessayer={() => analyser(photo)} onNouvelle={recommencer} />}
          </View>
        )}
      </SafeAreaView>
    </View>
  );
}