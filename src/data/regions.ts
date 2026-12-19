/** Chef-lieu de chaque région : sert à la météo quand la position est inconnue. */
export const CHEFS_LIEUX: Record<string, { ville: string; lat: number; lon: number }> = {
  'boucle-mouhoun': { ville: 'Dédougou', lat: 12.46, lon: -3.46 },
  cascades: { ville: 'Banfora', lat: 10.63, lon: -4.76 },
  centre: { ville: 'Ouagadougou', lat: 12.37, lon: -1.52 },
  'centre-est': { ville: 'Tenkodogo', lat: 11.78, lon: -0.37 },
  'centre-nord': { ville: 'Kaya', lat: 13.09, lon: -1.08 },
  'centre-ouest': { ville: 'Koudougou', lat: 12.25, lon: -2.36 },
  'centre-sud': { ville: 'Manga', lat: 11.66, lon: -1.07 },
  est: { ville: "Fada N'Gourma", lat: 12.06, lon: 0.35 },
  'hauts-bassins': { ville: 'Bobo-Dioulasso', lat: 11.18, lon: -4.3 },
  nord: { ville: 'Ouahigouya', lat: 13.58, lon: -2.42 },
  'plateau-central': { ville: 'Ziniaré', lat: 12.58, lon: -1.3 },
  sahel: { ville: 'Dori', lat: 14.03, lon: -0.03 },
  'sud-ouest': { ville: 'Gaoua', lat: 10.33, lon: -3.18 },
};
