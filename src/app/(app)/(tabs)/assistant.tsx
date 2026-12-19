import { useCallback, useState, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, ScrollView,
  Pressable, KeyboardAvoidingView, Linking, Platform, StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { demanderAssistant, type Source } from '../../../services/api';
import { ajouterMessage, useHistorique, viderConversation } from '../../../services/historique';
import { Lien, MessageErreur, messageDe } from '../../../components/Formulaire';
import { useUserProfile } from '../../../hooks/useUserProfile';
import { useSpeech } from '../../../hooks/useSpeech';
import type { ChatMessage } from '../../../types/types';

const ACCUEIL = `Bonjour ! Je suis l'assistant TerraAI. Posez-moi vos questions sur vos cultures : semis, engrais, maladies, ravageurs, récolte ou vente.

Je ne connais pas les prix ni la météo du jour.`;

const QUESTIONS_RAPIDES = [
  '🌾 Quand semer le mil ?',
  '🐛 Comment lutter contre la chenille légionnaire ?',
  '🌱 Quel engrais pour le maïs ?',
  '🧅 Comment conserver les oignons ?',
];

function heureDe(ms: number) {
  const n = new Date(ms);
  return `${n.getHours().toString().padStart(2, '0')}:${n.getMinutes().toString().padStart(2, '0')}`;
}

/** Texte lisible à voix haute : sans puces ni émojis. */
const pourLaVoix = (t: string) =>
  t.replace(/^\s*[-•]\s*/gm, '').replace(/\p{Extended_Pictographic}/gu, '').replace(/\n+/g, '. ');

/** Sites consultés pour trouver des acheteurs. */
function Sources({ sources }: { sources: Source[] }) {
  const liens = sources.filter((s) => /^https?:\/\//i.test(s.url));
  if (liens.length === 0) return null;
  return (
    <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: '#F0EBE0', paddingTop: 8 }}>
      <Text style={{ fontSize: 12, fontWeight: '700', color: '#6B7280' }}>Sites consultés</Text>
      {liens.map((s) => (
        <Pressable key={s.url} onPress={() => Linking.openURL(s.url).catch(() => {})} accessibilityRole="link" style={{ paddingVertical: 6 }}>
          <Text style={{ fontSize: 13, color: '#1565C0' }} numberOfLines={1}>{s.title || s.url}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// ─── Rendu message formaté ─────────────────────────────────────────────────
function MessageText({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <View style={{ gap: 2 }}>
      {lines.map((line, i) => {
        if (!line.trim()) return <View key={i} style={{ height: 4 }} />;
        const isBold = line.startsWith('**') && line.includes('**', 2);
        const cleanLine = line.replace(/\*\*/g, '');
        return (
          <Text key={i} style={{
            fontSize: 14, lineHeight: 21, color: '#1A1A1A',
            fontWeight: isBold ? '700' : '400',
          }}>
            {cleanLine}
          </Text>
        );
      })}
    </View>
  );
}

// ─── Bulle de message ──────────────────────────────────────────────────────
function ChatBubble({ message, onSpeak }: { message: ChatMessage; onSpeak?: (text: string) => void }) {
  const isUser = message.role === 'user';
  return (
    <View style={{ marginBottom: 16, alignItems: isUser ? 'flex-end' : 'flex-start' }}>
      {!isUser && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <LinearGradient
            colors={['#2E7D52', '#2E5C31']}
            style={{
              width: 32, height: 32, borderRadius: 10,
              alignItems: 'center', justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 14 }}>🌿</Text>
          </LinearGradient>
          <Text style={{ fontSize: 12, fontWeight: '700', color: '#2E5C31' }}>TerraAI</Text>
        </View>
      )}

      <View style={{
        maxWidth: '85%',
        backgroundColor: isUser ? '#2E5C31' : '#FFFFFF',
        borderRadius: 18,
        borderBottomRightRadius: isUser ? 4 : 18,
        borderBottomLeftRadius: isUser ? 18 : 4,
        paddingHorizontal: 16,
        paddingVertical: 12,
        elevation: isUser ? 3 : 2,
        shadowColor: isUser ? '#2E5C31' : '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: isUser ? 0.25 : 0.07,
        shadowRadius: 6,
      }}>
        {isUser ? (
          <Text style={{ fontSize: 14, lineHeight: 21, color: '#FFFFFF' }}>
            {message.content}
          </Text>
        ) : (
          <>
            <MessageText content={message.content} />
            {message.sources && <Sources sources={message.sources} />}
          </>
        )}
      </View>

      {/* Timestamp + bouton écouter */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, paddingHorizontal: 4 }}>
        <Text style={{ fontSize: 11, color: '#9CA3AF' }}>{message.date ? heureDe(message.date) : ''}</Text>
        {!isUser && onSpeak && (
          <Pressable onPress={() => onSpeak(message.content)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Écouter">
            <Ionicons name="volume-medium-outline" size={18} color="#6B7280" />
          </Pressable>
        )}
      </View>
    </View>
  );
}

// ─── Indicateur de frappe ─────────────────────────────────────────────────
function TypingIndicator() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
      <LinearGradient
        colors={['#2E7D52', '#2E5C31']}
        style={{
          width: 32, height: 32, borderRadius: 10,
          alignItems: 'center', justifyContent: 'center',
        }}
      >
        <Text style={{ fontSize: 14 }}>🌿</Text>
      </LinearGradient>
      <View style={{
        backgroundColor: '#FFFFFF', borderRadius: 18, borderBottomLeftRadius: 4,
        paddingHorizontal: 16, paddingVertical: 12,
        elevation: 2, shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.07, shadowRadius: 4,
      }}>
        <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={{
              width: 7, height: 7, borderRadius: 4,
              backgroundColor: '#A5D6A7',
            }} />
          ))}
          <Text style={{ fontSize: 12, color: '#9CA3AF', marginLeft: 4 }}>
            TerraAI écrit...
          </Text>
        </View>
      </View>
    </View>
  );
}

// ─── Screen principal ─────────────────────────────────────────────────────
export default function AssistantScreen() {
  const { profile } = useUserProfile();
  const { speak, stop, isSpeaking } = useSpeech();

  const { conversation } = useHistorique();
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [echec, setEchec] = useState<{ question: string; message: string } | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const demande = useRef(0); // ignore la réponse si la conversation a été effacée
  const visible = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    return () => clearTimeout(t);
  }, [conversation, isTyping, echec]);

  useEffect(() => () => { demande.current++; }, []);

  // La voix ne continue pas, et ne démarre pas, sur un autre écran.
  useFocusEffect(useCallback(() => {
    visible.current = true;
    return () => { visible.current = false; stop(); };
  }, [stop]));

  const handleSpeak = (text: string) => {
    if (isSpeaking) { stop(); return; }
    speak(pourLaVoix(text));
  };

  /** Envoie la question, avec les échanges précédents pour que la suite soit comprise. */
  const demander = async (question: string, precedentes: ChatMessage[]) => {
    const n = ++demande.current;
    setEchec(null);
    setIsTyping(true);
    const historique = precedentes.slice(-10).map(({ role, content }) => ({ role, content }));
    try {
      const { response, sources } = await demanderAssistant({
        message: question, region: profile.regionLabel, cultures: profile.cultures, historique,
      });
      if (n !== demande.current) return;
      await ajouterMessage({ role: 'assistant', content: response, sources });
      if (visible.current) speak(pourLaVoix(response));
    } catch (err) {
      if (n === demande.current) setEchec({ question, message: messageDe(err) });
    } finally {
      if (n === demande.current) setIsTyping(false);
    }
  };

  const sendMessage = (text: string) => {
    const question = text.trim();
    if (!question || isTyping) return;
    setInputText('');
    ajouterMessage({ role: 'user', content: question });
    demander(question, conversation);
  };

  const resetConversation = () => {
    demande.current++;
    stop();
    setEchec(null);
    setIsTyping(false);
    viderConversation();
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
          style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18 }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '800' }}>
                🤖 Assistant IA
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
                <Text style={{ color: '#A5D6A7', fontSize: 12 }}>
                  {profile.nom ? `Bonjour ${profile.nom.split(' ')[0]}` : 'Vos questions sur vos cultures'}
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {/* Bouton voix */}
              <Pressable
                onPress={() => isSpeaking ? stop() : null}
                style={{
                  width: 38, height: 38, borderRadius: 12,
                  backgroundColor: isSpeaking ? '#69F0AE' : 'rgba(255,255,255,0.15)',
                  alignItems: 'center', justifyContent: 'center',
                }}
              >
                <Ionicons
                  name={isSpeaking ? 'volume-high' : 'volume-medium-outline'}
                  size={18}
                  color={isSpeaking ? '#1A3C28' : '#FFFFFF'}
                />
              </Pressable>
              {/* Bouton reset */}
              <Pressable
                onPress={resetConversation}
                style={{
                  width: 38, height: 38, borderRadius: 12,
                  backgroundColor: 'rgba(255,255,255,0.15)',
                  alignItems: 'center', justifyContent: 'center',
                }}
              >
                <Ionicons name="refresh" size={18} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        </LinearGradient>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          {/* Messages */}
          <ScrollView
            ref={scrollRef}
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 16, paddingBottom: 8 }}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
          >
            <ChatBubble message={{ id: 'accueil', date: 0, role: 'assistant', content: ACCUEIL }} />
            {conversation.map((msg) => (
              <ChatBubble
                key={msg.id}
                message={msg}
                onSpeak={msg.role === 'assistant' ? handleSpeak : undefined}
              />
            ))}
            {isTyping && <TypingIndicator />}
            {echec && !isTyping && (
              <View>
                <MessageErreur>{echec.message}</MessageErreur>
                <Lien texte="Réessayer" onPress={() => demander(echec.question, conversation.slice(0, -1))} />
              </View>
            )}
            <View style={{ height: 8 }} />
          </ScrollView>

          {/* Questions rapides */}
          <View style={{ backgroundColor: '#F5F2EB', paddingVertical: 8 }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
            >
              {QUESTIONS_RAPIDES.map((q) => (
                <Pressable
                  key={q}
                  disabled={isTyping}
                  onPress={() => sendMessage(q.replace(/^\S+\s/, ''))}
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: 20,
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderWidth: 1.5,
                    borderColor: '#A5D6A7',
                    elevation: 2,
                    shadowColor: '#2E5C31',
                    shadowOffset: { width: 0, height: 1 },
                    shadowOpacity: 0.1,
                    shadowRadius: 3,
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#2E5C31' }}>
                    {q}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {/* Barre saisie */}
          <View style={{
            flexDirection: 'row', alignItems: 'flex-end', gap: 10,
            paddingHorizontal: 16, paddingVertical: 12,
            backgroundColor: '#FFFFFF',
            borderTopWidth: 1, borderTopColor: '#F0EBE0',
          }}>
            <TextInput
              style={{
                flex: 1, backgroundColor: '#F5F2EB',
                borderRadius: 22, paddingHorizontal: 18,
                paddingTop: 12, paddingBottom: 12,
                fontSize: 14, color: '#1A1A1A',
                minHeight: 46, maxHeight: 110,
                borderWidth: 1.5, borderColor: '#E8E3D8',
              }}
              placeholder="Posez votre question agricole..."
              placeholderTextColor="#9CA3AF"
              value={inputText}
              onChangeText={setInputText}
              multiline
              maxLength={1000}
              onSubmitEditing={() => sendMessage(inputText)}
            />
            <Pressable
              onPress={() => sendMessage(inputText)}
              disabled={!inputText.trim() || isTyping}
              style={({ pressed }) => ({
                width: 46, height: 46, borderRadius: 16,
                backgroundColor: inputText.trim() && !isTyping ? '#2E5C31' : '#D1D5DB',
                alignItems: 'center', justifyContent: 'center',
                opacity: pressed ? 0.85 : 1,
                elevation: inputText.trim() ? 4 : 0,
                shadowColor: '#2E5C31',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.3, shadowRadius: 4,
              })}
            >
              <Ionicons name="send" size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}