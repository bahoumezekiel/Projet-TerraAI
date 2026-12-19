 
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { PortalHost } from '@rn-primitives/portal';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { charger, synchroniser } from '../services/compte';
import { chargerHistorique } from '../services/historique';
import '../global.css';
 

const RootLayout: React.FC = () => {
  useEffect(() => {
    // La mise à jour depuis le serveur se fait en fond : elle ne retarde pas l'ouverture.
    charger().then(synchroniser);
    chargerHistorique();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Stack 
      initialRouteName="index"
      screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(app)" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="connexion" />
        <Stack.Screen name="mot-de-passe" />
      </Stack>
      <PortalHost />
    </GestureHandlerRootView>
  );
};

export default RootLayout;