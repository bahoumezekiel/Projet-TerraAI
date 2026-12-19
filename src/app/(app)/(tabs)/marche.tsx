import { useState } from 'react';
import { View, Text, ScrollView, Pressable, RefreshControl, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SansDonnees } from '../../../components/EtatDonnees';
import { CATEGORY_EMOJIS, nombre, PrixOfficiels, Variation } from '../../../components/PrixOfficiels';
import { dateLisible } from '../../../components/ListeAnalyses';
import { anciennete, dateReleve, usePrix } from '../../../services/donnees';
import type { MarketPrice } from '../../../types/types';

const CATEGORIES = [
  { key: 'all', label: '🌐 Tout' },
  { key: 'céréale', label: '🌾 Céréales' },
  { key: 'légumineuse', label: '🌱 Légumineuses' },
  { key: 'oléagineux', label: '🥜 Oléagineux' },
  { key: 'maraîcher', label: '🍅 Maraîcher' },
];

// ─── Mini graphique barres ─────────────────────────────────────────────────
function MiniChart({ data, color }: { data: number[]; color: string }) {
  const last14 = data.slice(-14);
  const min = Math.min(...last14);
  const max = Math.max(...last14);
  const range = max - min || 1;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 32 }}>
      {last14.map((value, i) => {
        const h = Math.max(4, ((value - min) / range) * 28);
        const isLast = i === last14.length - 1;
        return (
          <View key={i} style={{
            width: 5, height: h, borderRadius: 2,
            backgroundColor: isLast ? color : `${color}55`,
          }} />
        );
      })}
    </View>
  );
}

const meilleur = (item: MarketPrice) => item.prices.reduce((a, b) => (b.price > a.price ? b : a));

// ─── Card prix ─────────────────────────────────────────────────────────────
function PriceCard({ item, historique, selectedMarket, onPress }: {
  item: MarketPrice; historique?: number[]; selectedMarket: string; onPress: () => void;
}) {
  // « Tous » : le marché qui paie le mieux, toujours nommé.
  const displayPrice = selectedMarket === 'Tous'
    ? meilleur(item)
    : item.prices.find((p) => p.market === selectedMarket);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 16,
        marginBottom: 12,
        opacity: pressed ? 0.92 : 1,
        elevation: 3,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.07, shadowRadius: 8,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 10 }}>
        {/* Produit */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
          <View style={{
            width: 48, height: 48, borderRadius: 16,
            backgroundColor: '#F5F2EB',
            alignItems: 'center', justifyContent: 'center',
          }}>
            <Text style={{ fontSize: 24 }}>{CATEGORY_EMOJIS[item.category]}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: '#1A1A1A' }}>
              {item.product}
            </Text>
            <Text style={{ fontSize: 12, color: '#9CA3AF', marginTop: 1 }}>
              {displayPrice ? `${selectedMarket === 'Tous' ? 'Le plus haut : ' : ''}${displayPrice.market}` : 'Pas de prix relevé ici'}
            </Text>
          </View>
        </View>

        {/* Prix + variation */}
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontSize: 20, fontWeight: '800', color: '#1A1A1A' }}>
            {displayPrice ? nombre(displayPrice.price) : '–'}
            <Text style={{ fontSize: 12, fontWeight: '400', color: '#6B7280' }}> FCFA/{item.unit}</Text>
          </Text>
          {displayPrice && (
            <View style={{ marginTop: 4 }}><Variation valeur={displayPrice.variation} /></View>
          )}
        </View>
      </View>

      {/* Mini chart */}
      {historique && historique.length > 1 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 11, color: '#9CA3AF' }}>Ouagadougou, 14 jours avant le relevé</Text>
          <MiniChart data={historique} color="#2E5C31" />
        </View>
      )}
    </Pressable>
  );
}

// ─── Modal détail ──────────────────────────────────────────────────────────
function PriceDetailModal({ item, historique, date, onClose }: {
  item: MarketPrice; historique?: number[]; date: string; onClose: () => void;
}) {
  const bestPrice = meilleur(item);

  return (
    <View style={{
      position: 'absolute', inset: 0,
      backgroundColor: 'rgba(0,0,0,0.55)',
      justifyContent: 'flex-end', zIndex: 100,
    }}>
      <Pressable style={{ flex: 1 }} onPress={onClose} />
      <View style={{
        backgroundColor: '#FFFFFF',
        borderTopLeftRadius: 28, borderTopRightRadius: 28,
        maxHeight: '85%',
      }}>
        {/* Handle */}
        <View style={{ alignItems: 'center', paddingTop: 12, paddingBottom: 4 }}>
          <View style={{ width: 44, height: 4, borderRadius: 2, backgroundColor: '#E0E0E0' }} />
        </View>

        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
          {/* Header modal */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 20 }}>
            <View style={{
              width: 56, height: 56, borderRadius: 18,
              backgroundColor: '#F5F2EB',
              alignItems: 'center', justifyContent: 'center',
            }}>
              <Text style={{ fontSize: 28 }}>{CATEGORY_EMOJIS[item.category]}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 20, fontWeight: '800', color: '#1A1A1A' }}>
                {item.product}
              </Text>
              <Text style={{ fontSize: 12, color: '#9CA3AF', marginTop: 2 }}>
                Relevé du {dateReleve(date)}
              </Text>
            </View>
          </View>

          {/* Meilleur prix */}
          <View style={{
            backgroundColor: '#E8F5E9', borderRadius: 18, padding: 16,
            marginBottom: 20, flexDirection: 'row', alignItems: 'center', gap: 12,
          }}>
            <View style={{
              width: 42, height: 42, borderRadius: 14,
              backgroundColor: '#2E5C31', alignItems: 'center', justifyContent: 'center',
            }}>
              <Ionicons name="star" size={20} color="#FFFFFF" />
            </View>
            <View>
              <Text style={{ fontSize: 12, color: '#2E7D32', fontWeight: '600' }}>
                Prix le plus haut ce jour-là
              </Text>
              <Text style={{ fontSize: 18, fontWeight: '800', color: '#1B5E20', marginTop: 2 }}>
                {bestPrice.market} : {nombre(bestPrice.price)} FCFA/{item.unit}
              </Text>
            </View>
          </View>

          {/* Prix par marché */}
          <Text style={{ fontSize: 15, fontWeight: '700', color: '#1A1A1A', marginBottom: 12 }}>
            Prix par marché
          </Text>
          {item.prices.map((p, i) => {
            const isBest = p.market === bestPrice.market;
            return (
              <View key={p.market} style={{
                flexDirection: 'row', alignItems: 'center',
                justifyContent: 'space-between',
                paddingVertical: 14,
                borderBottomWidth: i < item.prices.length - 1 ? 1 : 0,
                borderBottomColor: '#F5F0E8',
              }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{
                    width: 34, height: 34, borderRadius: 10,
                    backgroundColor: isBest ? '#E8F5E9' : '#F5F2EB',
                    alignItems: 'center', justifyContent: 'center',
                  }}>
                    <Ionicons name="location" size={16} color={isBest ? '#2E5C31' : '#9CA3AF'} />
                  </View>
                  <Text style={{ fontSize: 14, fontWeight: isBest ? '700' : '500', color: '#1A1A1A' }}>
                    {p.market}
                    {isBest ? ' ⭐' : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: '#1A1A1A' }}>
                    {nombre(p.price)} FCFA
                  </Text>
                  <Variation valeur={p.variation} />
                </View>
              </View>
            );
          })}

          {/* Évolution avant le relevé */}
          {historique && historique.length > 1 && (
            <View style={{ marginTop: 20 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: '#1A1A1A', marginBottom: 12 }}>
                Ouagadougou, {historique.length} jours avant le relevé
              </Text>
              <View style={{
                backgroundColor: '#F5F2EB', borderRadius: 16, padding: 16,
              }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 90 }}>
                  {historique.map((value, i) => {
                    const data = historique;
                    const min = Math.min(...data);
                    const max = Math.max(...data);
                    const range = max - min || 1;
                    const h = Math.max(6, ((value - min) / range) * 80);
                    const isLast = i === data.length - 1;
                    return (
                      <View key={i} style={{
                        flex: 1, height: h, borderRadius: 3,
                        backgroundColor: isLast ? '#2E5C31' : '#A5D6A7',
                      }} />
                    );
                  })}
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
                  <Text style={{ fontSize: 11, color: '#6B7280' }}>
                    {dateReleve(date, historique.length - 1)} : {nombre(historique[0])} F
                  </Text>
                  <Text style={{ fontSize: 11, color: '#6B7280' }}>
                    {dateReleve(date)} : {nombre(historique[historique.length - 1])} F
                  </Text>
                </View>
              </View>
            </View>
          )}

          {/* Bouton fermer */}
          <Pressable
            onPress={onClose}
            style={{
              backgroundColor: '#2E5C31', borderRadius: 18,
              paddingVertical: 16, alignItems: 'center', marginTop: 20,
              elevation: 4, shadowColor: '#2E5C31',
              shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 6,
            }}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>Fermer</Text>
          </Pressable>
        </ScrollView>
      </View>
    </View>
  );
}

// ─── Screen principal ──────────────────────────────────────────────────────
export default function MarcheScreen() {
  const [selectedMarket, setSelectedMarket] = useState('Tous');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedItem, setSelectedItem] = useState<MarketPrice | null>(null);

  const { valeur, recu, chargement, erreur, actualiser } = usePrix();
  const produits = valeur?.prices ?? [];
  const marches = ['Tous', ...new Set(produits.flatMap((p) => p.prices.map((q) => q.market)))];
  const filteredPrices = produits.filter(
    (item) => selectedCategory === 'all' || item.category === selectedCategory
  );
  const age = valeur && anciennete(valeur.lastUpdated);

  return (
    <View style={{ flex: 1, backgroundColor: '#F5F2EB' }}>
      <StatusBar barStyle="light-content" backgroundColor="#1A3C28" />
      <SafeAreaView style={{ flex: 1 }}>

        {/* Header */}
        <LinearGradient
          colors={['#1A3C28', '#2E5C31']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20 }}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '800' }}>
            📊 Prix des marchés
          </Text>
          {valeur && (
            <Text style={{ color: erreur ? '#FFE082' : '#C8E6C9', fontSize: 12, marginTop: 4 }}>
              {erreur ? 'Pas de mise à jour possible. Prix reçus : ' : 'Prix reçus : '}{dateLisible(recu)}
            </Text>
          )}
        </LinearGradient>

        {/* Liste */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={chargement && valeur !== null} onRefresh={actualiser} colors={['#2E5C31']} tintColor="#2E5C31" />
          }
        >
          {!valeur && (
            <SansDonnees quoi="des prix" chargement={chargement} erreur={erreur} reessayer={actualiser} />
          )}
          {valeur?.officiels && <PrixOfficiels officiels={valeur.officiels} />}

          {valeur && (
            <>
              <Text style={{ fontSize: 17, fontWeight: '800', color: '#1A1A1A' }}>
                Prix par marché
              </Text>
              <Text style={{ fontSize: 14, fontWeight: '600', color: '#2E5C31', marginTop: 2, marginBottom: 12 }}>
                Relevé du {dateReleve(valeur.lastUpdated)}{age ? `, ${age}` : ''}
              </Text>

              {(age || !valeur.source) && (
                <View style={{
                  backgroundColor: '#FFFBEB', borderRadius: 16, padding: 14, marginBottom: 14,
                  flexDirection: 'row', gap: 10,
                }}>
                  <Ionicons name="warning" size={20} color="#B45309" />
                  <Text style={{ flex: 1, fontSize: 13, color: '#92400E', lineHeight: 19 }}>
                    {age ? 'Ce relevé est ancien : les prix ont pu changer. ' : ''}
                    {!valeur.source ? 'Sa source n’est pas confirmée. ' : ''}
                    Demandez le prix au marché avant de vendre.
                  </Text>
                </View>
              )}
              {!!valeur.source && (
                <Text style={{ fontSize: 12, color: '#6B7280', marginBottom: 14 }}>Source : {valeur.source}</Text>
              )}

              {/* Filtres marché */}
              <View style={{ marginHorizontal: -16, paddingBottom: 10 }}>
                <ScrollView
                  horizontal showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
                >
                  {marches.map((market) => {
                    const isSelected = selectedMarket === market;
                    return (
                      <Pressable
                        key={market}
                        onPress={() => setSelectedMarket(market)}
                        style={{
                          paddingHorizontal: 16, paddingVertical: 8,
                          borderRadius: 20,
                          backgroundColor: isSelected ? '#2E5C31' : '#FFFFFF',
                          borderWidth: 1.5,
                          borderColor: isSelected ? '#2E5C31' : '#E8E3D8',
                        }}
                      >
                        <Text style={{
                          fontSize: 13, fontWeight: '600',
                          color: isSelected ? '#FFFFFF' : '#4B5563',
                        }}>
                          {market === 'Tous' ? '📍 Tous' : market}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Filtres catégorie */}
              <View style={{ marginHorizontal: -16, paddingBottom: 14 }}>
                <ScrollView
                  horizontal showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
                >
                  {CATEGORIES.map((cat) => {
                    const isSelected = selectedCategory === cat.key;
                    return (
                      <Pressable
                        key={cat.key}
                        onPress={() => setSelectedCategory(cat.key)}
                        style={{
                          paddingHorizontal: 14, paddingVertical: 6,
                          borderRadius: 20,
                          backgroundColor: isSelected ? '#F59E0B' : '#FFF9C4',
                        }}
                      >
                        <Text style={{
                          fontSize: 12, fontWeight: '600',
                          color: isSelected ? '#FFFFFF' : '#92400E',
                        }}>
                          {cat.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              {filteredPrices.map((item) => (
                <PriceCard
                  key={item.id}
                  item={item}
                  historique={valeur.history[item.product]}
                  selectedMarket={selectedMarket}
                  onPress={() => setSelectedItem(item)}
                />
              ))}
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      {/* Modal */}
      {selectedItem && valeur && (
        <PriceDetailModal
          item={selectedItem}
          historique={valeur.history[selectedItem.product]}
          date={valeur.lastUpdated}
          onClose={() => setSelectedItem(null)}
        />
      )}
    </View>
  );
}