import * as ImagePicker from 'expo-image-picker';
import type { Photo } from './historique';

// La photo est compressée : le modèle la réduit de toute façon, et le réseau est souvent lent.
const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.4, base64: true,
};

/** Renvoie la photo, « refus » si l'accès n'est pas autorisé, ou null si la personne annule. */
export async function choisirPhoto(origine: 'camera' | 'galerie'): Promise<Photo | 'refus' | null> {
  const camera = origine === 'camera';
  const { granted } = camera
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!granted) return 'refus';
  const res = camera
    ? await ImagePicker.launchCameraAsync(OPTIONS)
    : await ImagePicker.launchImageLibraryAsync(OPTIONS);
  const image = res.assets?.[0];
  return image ? { uri: image.uri, base64: image.base64 ?? '' } : null;
}
