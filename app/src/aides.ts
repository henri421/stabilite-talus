/**
 * Textes des infobulles d'aide des champs (aedificium-ui, `brancherAides`). PUR.
 *
 * Cle : le `data-champ` d'un champ de la page, ou `liste/champ` pour les listes generees
 * (`couche/phi`, `renfort/Rt`, `bande/q` ; les polygones reprennent les cles `couche/`).
 * Texte [francais, anglais], lu au rendu dans la langue courante. Une clause n'est citee que si elle est sure.
 */

import { langueCourante } from 'aedificium-ui';

const AIDES: Record<string, [string, string]> = {
  // --- Profil ---
  H: ['Dénivelée entre le pied et la crête du talus type.', 'Height between the toe and the crest of the standard slope.'],
  n: ['Fruit du talus : nombre de mètres horizontaux pour un mètre vertical. 1,5 correspond à environ 34°, 2 à environ 27°.', 'Slope gradient: horizontal metres per vertical metre. 1.5 is about 34°, 2 about 27°.'],
  crete: ['Longueur de terrain plat gardée derrière la crête. Elle doit laisser la place aux cercles qui sortent en arrière.', 'Length of flat ground kept behind the crest. It must leave room for the circles that exit at the back.'],
  pied: ['Longueur de terrain plat gardée devant le pied, pour les cercles qui sortent en avant.', 'Length of flat ground kept in front of the toe, for the circles that exit forward.'],
  // --- Couches et polygones (listes generees) ---
  'couche/base': ['Cote de la base de la couche. La couche monte jusqu’à la couche du dessus, ou jusqu’au terrain.', 'Level of the layer base. The layer extends up to the layer above, or to the ground surface.'],
  'couche/gamma': ['Poids volumique au-dessus de la ligne piézométrique : 17 à 20 kN/m³ pour la plupart des sols.', 'Unit weight above the phreatic line: 17 to 20 kN/m³ for most soils.'],
  'couche/gammaSat': ['Poids volumique saturé, sous la ligne piézométrique : souvent 1 à 2 kN/m³ de plus que γ.', 'Saturated unit weight, below the phreatic line: often 1 to 2 kN/m³ more than γ.'],
  'couche/phi': ['Angle de frottement effectif caractéristique : estimation prudente de la valeur qui gouverne la rupture. Il est divisé par γ<sub>φ’</sub> (1,25 en M2).', 'Characteristic effective friction angle: cautious estimate of the value governing failure. It is divided by γ<sub>φ’</sub> (1.25 in M2).'],
  'couche/c': ['Cohésion effective caractéristique, souvent faible ou nulle à long terme. Elle est divisée par γ<sub>c’</sub> (1,25 en M2).', 'Characteristic effective cohesion, often small or zero in the long term. It is divided by γ<sub>c’</sub> (1.25 in M2).'],
  'couche/cu': ['Cohésion non drainée caractéristique, pour un sol fin chargé rapidement (court terme). Elle est divisée par γ<sub>cu</sub> (1,4 en M2).', 'Characteristic undrained shear strength, for a fine soil loaded quickly (short term). It is divided by γ<sub>cu</sub> (1.4 in M2).'],
  // --- Renforts (liste generee) ---
  'renfort/type': ['Géosynthétique, clou ou tirant. Le type fixe les résistances demandées : longueur libre pour un tirant, pas de limite en tête pour un géosynthétique.', 'Geosynthetic, nail or anchor. The type sets the resistances asked for: free length for an anchor, no head limit for a geosynthetic.'],
  'renfort/sens': ['Côté vers lequel le renfort part de sa tête : vers la droite ou vers la gauche, dans le terrain.', 'Side towards which the reinforcement runs from its head: to the right or to the left, into the ground.'],
  'renfort/x0': ['Abscisse de la tête du renfort, en général sur le parement ou le terrain.', 'Abscissa of the reinforcement head, usually on the facing or the ground surface.'],
  'renfort/y0': ['Cote de la tête du renfort.', 'Level of the reinforcement head.'],
  'renfort/L': ['Longueur totale du renfort, depuis la tête.', 'Total length of the reinforcement, from the head.'],
  'renfort/inclinaison': ['Angle sous l’horizontale : 0° pour une nappe géosynthétique, 10 à 20° pour un clou, davantage pour un tirant.', 'Angle below the horizontal: 0° for a geosynthetic layer, 10 to 20° for a nail, more for an anchor.'],
  'renfort/Rt': ['Résistance en traction du renfort, par mètre de talus : la plus petite des limites du matériau.', 'Tensile resistance of the reinforcement, per metre of slope: the lowest limit of the material.'],
  'renfort/rpo': ['Résistance à l’arrachement par mètre de longueur ancrée, au-delà de la surface de rupture. À tirer d’essais d’arrachement.', 'Pull-out resistance per metre of anchored length, beyond the slip surface. To be derived from pull-out tests.'],
  'renfort/longueurLibre': ['Longueur libre du tirant, depuis la tête, qui ne transmet pas d’effort au terrain.', 'Free length of the anchor, from the head, which transmits no force to the ground.'],
  'renfort/Rtete': ['Effort maximal que la tête peut reprendre (plaque, parement). Vide : pas de limite en tête.', 'Maximum force the head can carry (plate, facing). Empty: no limit at the head.'],
  // --- Nappe ---
  avecNappe: ['Prend en compte une pression d’eau sous une ligne piézométrique. Sans elle, le calcul est à sec.', 'Takes into account water pressure below a phreatic line. Without it, the calculation is dry.'],
  'cote-horizontale': ['Cote d’une ligne piézométrique horizontale, à la place d’un tableau de points.', 'Level of a horizontal phreatic line, instead of a table of points.'],
  // --- Surcharges en bande ---
  'bande/x0': ['Abscisse du début de la bande chargée.', 'Abscissa of the start of the loaded strip.'],
  'bande/x1': ['Abscisse de la fin de la bande chargée.', 'Abscissa of the end of the loaded strip.'],
  'bande/q': ['Pression verticale répartie sur la bande : 10 kPa environ pour un trafic léger ou un chantier.', 'Uniform vertical pressure on the strip: about 10 kPa for light traffic or site loads.'],
  'bande/nature': ['Permanente (G) ou variable (Q). Une surcharge variable n’est comptée que là où elle est défavorable.', 'Permanent (G) or variable (Q). A variable surcharge is counted only where it is unfavourable.'],
  // --- Cercle et surface ---
  coteLimite: ['Cote d’un substratum que la surface de rupture ne traverse pas. Vide : pas de limite.', 'Level of a bedrock the slip surface does not cross. Empty: no limit.'],
  xc: ['Abscisse du centre du cercle imposé.', 'Abscissa of the centre of the given circle.'],
  yc: ['Ordonnée du centre du cercle imposé, au-dessus du terrain.', 'Ordinate of the centre of the given circle, above the ground.'],
  R: ['Rayon du cercle imposé.', 'Radius of the given circle.'],
  entreeDe: ['Début de la plage où la surface entre dans le terrain, en général derrière la crête.', 'Start of the range where the surface enters the ground, usually behind the crest.'],
  entreeA: ['Fin de la plage d’entrée.', 'End of the entry range.'],
  sortieDe: ['Début de la plage où la surface ressort, en général près du pied.', 'Start of the range where the surface exits, usually near the toe.'],
  sortieA: ['Fin de la plage de sortie.', 'End of the exit range.'],
  segments: ['Nombre de segments de la surface en blocs : 2 pour un coin, 3 pour un bloc glissant sur une couche faible.', 'Number of segments of the block surface: 2 for a wedge, 3 for a block sliding on a weak layer.'],
  methode: ['Méthode des tranches. Bishop simplifié pour un cercle ; Spencer et Morgenstern-Price satisfont tous les équilibres ; Janbu simplifié seulement celui des forces. L’EN 1997-1:2004 (11.5.1) laisse le choix de la méthode.', 'Method of slices. Simplified Bishop for a circle; Spencer and Morgenstern-Price satisfy all equilibrium conditions; simplified Janbu only force equilibrium. EN 1997-1:2004 (11.5.1) leaves the method open.'],
  Fmin: ['Seuil du coefficient de sécurité global, méthode classique hors Eurocode : 1,5 usuel, 2 pour un ouvrage sensible. Vide : pas de seuil.', 'Threshold for the global factor of safety, classical method outside the Eurocodes: 1.5 usual, 2 for a sensitive structure. Empty: no threshold.'],
  hauteurCritique: ['Cherche la hauteur pour laquelle F atteint Fmin (ou 1), en agrandissant ou réduisant toute la coupe autour du pied.', 'Finds the height at which F reaches Fmin (or 1), scaling the whole section up or down about the toe.'],
  planActif: ['Ajoute un glissement sur un plan (bloc rigide), utile pour un remblai sur pente ou une couche inclinée.', 'Adds sliding on a plane (rigid block), useful for an embankment on a slope or an inclined layer.'],
  planDepart: ['Abscisse du point où le plan sort du terrain.', 'Abscissa of the point where the plane leaves the ground.'],
  planBeta: ['Inclinaison du plan sous l’horizontale. Vide : recherche du plan le plus défavorable.', 'Inclination of the plane below the horizontal. Empty: search for the most unfavourable plane.'],
  eauLibre: ['Cote de l’eau libre devant le talus (retenue, rivière). Elle n’est comptée que dans le glissement plan.', 'Level of free water in front of the slope (reservoir, river). It is counted only in plane sliding.'],
  // --- Coefficients ---
  profilNormatif: ['Jeu de coefficients partiels : valeurs recommandées de l’EN 1997-1 ou annexe nationale.', 'Set of partial factors: recommended values of EN 1997-1 or a national annex.'],
  risque: ['Niveau de risque de l’ouvrage, qui module les coefficients avec l’annexe belge.', 'Risk level of the structure, which adjusts the factors with the Belgian annex.'],
  approche1: ['Approche de calcul de l’EN 1997-1:2004. En stabilité générale, DA1-2 et DA3 portent les coefficients sur les matériaux (M2), qui gouvernent en général.', 'Design approach of EN 1997-1:2004. For overall stability, DA1-2 and DA3 apply the factors to the materials (M2), which usually govern.'],
  consequences: ['Classe de conséquences de l’ouvrage (2<sup>e</sup> génération) : CC3 pour une rupture aux conséquences graves.', 'Consequence class of the structure (2nd generation): CC3 for a failure with severe consequences.'],
};

/** Texte de l'aide d'une cle, dans la langue courante ; `undefined` si la cle n'a pas d'aide. */
export function aide(cle: string): string | undefined {
  const a = AIDES[cle];
  return a ? a[langueCourante() === 'en' ? 1 : 0] : undefined;
}

/** Toutes les cles qui ont une aide. */
export const CLES_AIDE: readonly string[] = Object.keys(AIDES);

/** Attribut `data-aide` d'un libelle genere, vide si la cle n'a pas d'aide. */
export const attributAide = (cle: string): string => (AIDES[cle] ? ` data-aide="${cle}"` : '');
