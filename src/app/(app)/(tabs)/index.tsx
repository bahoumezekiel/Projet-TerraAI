import { RefreshControl, ScrollView, View, Text, Pressable, StatusBar } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useUserProfile } from '../../../hooks/useUserProfile';
import { useLocation } from '../../../hooks/useLocation';
import { CHEFS_LIEUX } from '../../../data/regions';
import {
  alertesMeteo, joursAVenir, useMeteo, usePrix, type AlerteMeteo, type Icone,
} from '../../../services/donnees';
import { dateLisible } from '../../../components/ListeAnalyses';
import { SansDonnees } from '../../../components/EtatDonnees';
import { PrixOfficiels } from '../../../components/PrixOfficiels';

interface QuickAction {
  id: string;
  label: string;
  icon: string;
  color: string;
  bg: string;
  route: string;
}

const QUICK_ACTIONS: QuickAction[] = [
  { id: '1', label: 'Diagnostic', icon: 'leaf', color: '#2E5C31', bg: '#E8F5E9', route: '/(app)/(tabs)/diagnostic' },
  { id: '2', label: 'Ravageurs', icon: 'bug', color: '#D95C14', bg: '#FFF3E0', route: '/(app)/ravageurs' },
  { id: '3', label: 'Assistant', icon: 'chatbubble-ellipses', color: '#1565C0', bg: '#E3F2FD', route: '/(app)/(tabs)/assistant' },
  { id: '4', label: 'Calendrier', icon: 'calendar', color: '#6A1B9A', bg: '#F3E5F5', route: '/(app)/calendrier' },
  { id: '5', label: 'Marchés', icon: 'trending-up', color: '#00695C', bg: '#E0F2F1', route: '/(app)/(tabs)/marche' },
  { id: '6', label: 'Profil', icon: 'person-circle', color: '#4E342E', bg: '#EFEBE9', route: '/(app)/(tabs)/profil' },
];

const CULTURE_EMOJIS: Record<string, string> = {
  mil: '🌾', sorgho: '🌾', mais: '🌽', riz: '🌾',
  niebe: '🌱', arachide: '🥜', soja: '🌱',
  sesame: '🌱', coton: '🌿',
  tomate: '🍅', oignon: '🧅', gombo: '🌿',
};

const CULTURE_LABELS: Record<string, string> = {
  mil: 'Mil', sorgho: 'Sorgho', mais: 'Maïs', riz: 'Riz',
  niebe: 'Niébé', arachide: 'Arachide', soja: 'Soja',
  sesame: 'Sésame', coton: 'Coton',
  tomate: 'Tomate', oignon: 'Oignon', gombo: 'Gombo',
};

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Bonjour';
  if (h < 18) return 'Bon après-midi';
  return 'Bonsoir';
}

function getInitiale(nom: string | null): string {
  if (!nom) return '?';
  return nom.charAt(0).toUpperCase();
}

// ─── Météo ────────────────────────────────────────────────────────────────────
const EMOJIS_METEO: Record<Icone, string> = {
  sunny: '☀️', 'partly-sunny': '⛅', cloudy: '☁️', rainy: '🌧️', thunderstorm: '⛈️',
};

function WeatherCard({ lieu, meteo }: { lieu: string; meteo: ReturnType<typeof useMeteo> }) {
  const w = meteo.valeur;
  const jours = w ? joursAVenir(w, meteo.recu) : [];
  if (!w || jours.length === 0) {
    return (
      <SansDonnees quoi="de la météo" chargement={meteo.chargement} erreur={meteo.erreur} reessayer={meteo.actualiser} />
    );
  }

  return (
    <View style={{
      borderRadius: 20,
      overflow: 'hidden',
      marginBottom: 20,
      elevation: 6,
      shadowColor: '#1B4D3E',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 8,
    }}>
      <LinearGradient
        colors={['#1B4D3E', '#256B45', '#2E7D32']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ padding: 20 }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 }}>
              <Ionicons name="location" size={13} color="#C8E6C9" />
              <Text style={{ color: '#C8E6C9', fontSize: 12, flexShrink: 1 }}>{lieu}</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              <Text style={{ fontSize: 56, fontWeight: '800', color: '#FFFFFF', lineHeight: 60 }}>
                {w.temperature}°
              </Text>
              <Text style={{ fontSize: 32, marginBottom: 6 }}>{EMOJIS_METEO[w.icon]}</Text>
            </View>
            <Text style={{ color: '#FFFFFF', fontSize: 13, marginTop: 2 }}>{w.condition}</Text>
            <Text style={{ color: '#C8E6C9', fontSize: 12, marginTop: 10, lineHeight: 18 }}>
              Risque de pluie : {w.rainChance} %{'\n'}
              Humidité : {w.humidity} %{'\n'}
              Vent : {w.windSpeed} km/h
            </Text>
          </View>

          {/* Prévisions */}
          <View style={{ backgroundColor: 'rgba(0,0,0,0.18)', borderRadius: 14, padding: 12, gap: 10 }}>
            {jours.map((j) => (
              <View key={j.day}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ color: '#FFFFFF', fontSize: 12, width: 34 }}>{j.dans === 0 ? 'Auj.' : j.day}</Text>
                  <Text style={{ fontSize: 14 }}>{EMOJIS_METEO[j.icon]}</Text>
                  <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '600' }}>
                    {j.tempMin}° / {j.tempMax}°
                  </Text>
                </View>
                <Text style={{ color: '#C8E6C9', fontSize: 11, marginTop: 1 }}>pluie {j.rainChance} %</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 }}>
          <Ionicons name={meteo.erreur ? 'cloud-offline-outline' : 'time-outline'} size={14} color={meteo.erreur ? '#FFE082' : '#C8E6C9'} />
          <Text style={{ color: meteo.erreur ? '#FFE082' : '#C8E6C9', fontSize: 12, fontWeight: '600', flex: 1 }}>
            {meteo.erreur ? 'Pas de mise à jour possible. Météo reçue : ' : 'Météo reçue : '}{dateLisible(meteo.recu)}
          </Text>
        </View>
      </LinearGradient>
    </View>
  );
}

// ─── Accès rapide ─────────────────────────────────────────────────────────────
function QuickActionCard({ action, onPress }: { action: QuickAction; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        width: '30%',
        backgroundColor: action.bg,
        borderRadius: 18,
        padding: 14,
        alignItems: 'center',
        elevation: pressed ? 2 : 4,
        shadowColor: action.color,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 4,
        transform: [{ scale: pressed ? 0.96 : 1 }],
      })}
    >
      <View style={{
        width: 48,
        height: 48,
        borderRadius: 16,
        backgroundColor: action.color,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 8,
        elevation: 3,
        shadowColor: action.color,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
      }}>
        <Ionicons name={action.icon as any} size={24} color="#FFFFFF" />
      </View>
      <Text style={{
        fontSize: 11,
        fontWeight: '700',
        color: action.color,
        textAlign: 'center',
        lineHeight: 14,
      }}>
        {action.label}
      </Text>
    </Pressable>
  );
}

// ─── Alerte ───────────────────────────────────────────────────────────────────
function AlertCard({ alerte }: { alerte: AlerteMeteo }) {
  return (
    <View style={{
      backgroundColor: '#FFFBEB',
      borderRadius: 16,
      padding: 14,
      marginBottom: 10,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
    }}>
      <Text style={{ fontSize: 24 }}>{alerte.icone}</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 14, fontWeight: '700', color: '#92400E', marginBottom: 2 }}>
          {alerte.titre}
        </Text>
        <Text style={{ fontSize: 13, color: '#92400E', lineHeight: 18 }}>
          {alerte.message}
        </Text>
      </View>
    </View>
  );
}

// ─── Screen principal ─────────────────────────────────────────────────────────
export default function HomeScreen() {
  const router = useRouter();
  const { profile } = useUserProfile();
  const location = useLocation();

  const displayCity = location.city ?? profile.regionLabel ?? 'Burkina Faso';
  const displayNom = profile.nom ?? 'Agriculteur';

  // Position du téléphone, sinon chef-lieu de la région, sinon la capitale.
  const chefLieu = CHEFS_LIEUX[profile.region ?? ''] ?? CHEFS_LIEUX.centre;
  const lieu = location.loading ? null
    : location.latitude !== null && location.longitude !== null
      ? { lat: location.latitude, lon: location.longitude, nom: location.city ?? 'Votre position' }
      : { ...chefLieu, nom: chefLieu.ville };
  const meteo = useMeteo(lieu);
  const prix = usePrix();
  const alertes = meteo.valeur ? alertesMeteo(meteo.valeur, meteo.recu) : [];

  return (
    <View style={{ flex: 1, backgroundColor: '#F5F2EB' }}>
      <StatusBar barStyle="light-content" backgroundColor="#1B4D3E" />
      <SafeAreaView style={{ flex: 1 }}>

        {/* ── Header dégradé ── */}
        <LinearGradient
          colors={['#1A3C28', '#2E5C31']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20 }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#A5D6A7', fontSize: 13 }}>
                {getGreeting()} 👋
              </Text>
              <Text style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '800', marginTop: 2 }}>
                {displayNom}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                <Ionicons name="location-outline" size={12} color="#A5D6A7" />
                <Text style={{ color: '#A5D6A7', fontSize: 12 }}>
                  {displayCity}
                  {profile.superficie ? ` · ${profile.superficie}` : ''}
                </Text>
              </View>
            </View>

            {/* Avatar */}
            <View style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              backgroundColor: 'rgba(255,255,255,0.18)',
              borderWidth: 2,
              borderColor: 'rgba(255,255,255,0.3)',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Text style={{ fontSize: 22, fontWeight: '800', color: '#FFFFFF' }}>
                {getInitiale(profile.nom)}
              </Text>
            </View>
          </View>

          {/* Badges */}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
            <View style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              backgroundColor: 'rgba(255,255,255,0.12)',
              borderRadius: 20,
              paddingHorizontal: 12,
              paddingVertical: 6,
            }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#69F0AE' }} />
              <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '600' }}>
                Agentic AI actif
              </Text>
            </View>

            {profile.regionLabel && (
              <View style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                backgroundColor: 'rgba(255,255,255,0.12)',
                borderRadius: 20,
                paddingHorizontal: 12,
                paddingVertical: 6,
              }}>
                <Ionicons name="map-outline" size={11} color="#A5D6A7" />
                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '600' }}>
                  {profile.regionLabel}
                </Text>
              </View>
            )}

            {profile.cultures.length > 0 && (
              <View style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                backgroundColor: 'rgba(255,255,255,0.12)',
                borderRadius: 20,
                paddingHorizontal: 12,
                paddingVertical: 6,
              }}>
                <Text style={{ fontSize: 11 }}>🌱</Text>
                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '600' }}>
                  {profile.cultures.length} culture{profile.cultures.length > 1 ? 's' : ''}
                </Text>
              </View>
            )}
          </View>
        </LinearGradient>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          refreshControl={
            <RefreshControl
              refreshing={meteo.chargement && meteo.valeur !== null}
              onRefresh={() => { meteo.actualiser(); prix.actualiser(); }}
              colors={['#2E5C31']}
              tintColor="#2E5C31"
            />
          }
        >
          {/* Météo */}
          <WeatherCard lieu={lieu?.nom ?? displayCity} meteo={meteo} />

          {/* Alertes tirées des prévisions */}
          {alertes.length > 0 && (
            <View style={{ marginBottom: 14 }}>
              {alertes.map((a) => <AlertCard key={a.id} alerte={a} />)}
            </View>
          )}

          {/* Mes cultures */}
          {profile.cultures.length > 0 && (
            <View style={{ marginBottom: 20 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: '#1A1A1A', marginBottom: 12 }}>
                🌱 Mes cultures
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -4 }}>
                <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 4 }}>
                  {profile.cultures.map((c) => (
                    <View key={c} style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      backgroundColor: '#FFFFFF',
                      borderRadius: 20,
                      paddingHorizontal: 14,
                      paddingVertical: 8,
                      elevation: 2,
                      shadowColor: '#2E5C31',
                      shadowOffset: { width: 0, height: 1 },
                      shadowOpacity: 0.1,
                      shadowRadius: 3,
                    }}>
                      <Text style={{ fontSize: 16 }}>{CULTURE_EMOJIS[c] ?? '🌿'}</Text>
                      <Text style={{ fontSize: 12, fontWeight: '600', color: '#2E5C31' }}>
                        {CULTURE_LABELS[c] ?? c}
                      </Text>
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          )}

          {/* Accès rapide */}
          <Text style={{ fontSize: 15, fontWeight: '700', color: '#1A1A1A', marginBottom: 12 }}>
            Accès rapide
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 24 }}>
            {QUICK_ACTIONS.map((action) => (
              <QuickActionCard
                key={action.id}
                action={action}
                onPress={() => router.push(action.route as any)}
              />
            ))}
          </View>

          {/* Prix */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: '#1A1A1A' }}>
              Prix des récoltes
            </Text>
            <Pressable onPress={() => router.push('/(app)/(tabs)/marche')} hitSlop={10}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#2E5C31' }}>
                Prix par marché →
              </Text>
            </Pressable>
          </View>
          {!prix.valeur ? (
            <SansDonnees quoi="des prix" chargement={prix.chargement} erreur={prix.erreur} reessayer={prix.actualiser} />
          ) : prix.valeur.officiels && (
            <PrixOfficiels officiels={prix.valeur.officiels} />
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}