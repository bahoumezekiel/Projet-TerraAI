import { useCompte, type ProfilLocal } from '../services/compte';

export type UserOnboardingProfile = ProfilLocal & { regionLabel: string | null };

const REGIONS_MAP: Record<string, string> = {
  'boucle-mouhoun': 'Boucle du Mouhoun',
  'cascades': 'Cascades',
  'centre': 'Centre',
  'centre-est': 'Centre-Est',
  'centre-nord': 'Centre-Nord',
  'centre-ouest': 'Centre-Ouest',
  'centre-sud': 'Centre-Sud',
  'est': 'Est',
  'hauts-bassins': 'Hauts-Bassins',
  'nord': 'Nord',
  'plateau-central': 'Plateau Central',
  'sahel': 'Sahel',
  'sud-ouest': 'Sud-Ouest',
};

export function useUserProfile() {
  const { pret, profil } = useCompte();

  const profile: UserOnboardingProfile = {
    ...profil,
    regionLabel: profil.region ? REGIONS_MAP[profil.region] ?? profil.region : null,
  };
  return { profile, loading: !pret };
}
