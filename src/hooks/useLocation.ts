import { useEffect, useState } from 'react';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';

type LocationState = {
  granted: boolean;
  latitude: number | null;
  longitude: number | null;
  city: string | null;
  loading: boolean;
};

const CLE = 'user_location';
const ATTENTE_GPS_MS = 12000;

export function useLocation() {
  const [state, setState] = useState<LocationState>({
    granted: false,
    latitude: null,
    longitude: null,
    city: null,
    loading: true,
  });

  useEffect(() => {
    (async () => {
      // La dernière position connue s'affiche tout de suite, puis on la met à jour.
      const cached = await AsyncStorage.getItem(CLE);
      if (cached) setState({ ...JSON.parse(cached), loading: false });

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error('Position refusée');

      // Sans GPS, la réponse peut ne jamais venir.
      const location = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        new Promise<never>((_, refuser) => setTimeout(() => refuser(new Error('GPS trop long')), ATTENTE_GPS_MS)),
      ]);
      const { latitude, longitude } = location.coords;

      // Le nom de la ville demande du réseau : sans lui, on garde la position.
      const geocode = await Location.reverseGeocodeAsync({ latitude, longitude }).catch(() => []);
      const city = geocode[0]?.city ?? geocode[0]?.region ?? null;

      const result = { granted: true, latitude, longitude, city, loading: false };
      setState(result);
      if (city) await AsyncStorage.setItem(CLE, JSON.stringify(result));
    })().catch(() => setState((prev) => ({ ...prev, loading: false })));
  }, []);

  return state;
}
