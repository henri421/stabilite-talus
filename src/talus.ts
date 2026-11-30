/**
Noyau de l'outil stabilite-talus : assemble la saisie (degres, couches, profil normatif)
et les coefficients de sol-ec7 pour verifier la stabilite generale d'un talus par la
methode de Bishop simplifiee (EN 1997-1:2004, section 11 et annexe A ; EN 1997-3:2025,
4.6.3). Noyau pur : l'interface ne calcule rien.

Unites : m, kN/m, kPa, kN/m3 ; angles en degres dans DonneesTalus (radians dans sol-ec7).
x horizontal croissant, y altitude.

L'outil CONSTATE et ne PRESCRIT PAS : il rend des taux de travail, sans seuil de
conformite autre que taux <= 1 pour chaque combinaison, et ne propose ni cercle ni detail.
*/
import {
  analyserCercle,
  analyserSurface,
  combinaisonsStabilite1g,
  combinaisonsStabilite2g,
  profil1g,
  profil2g,
  profilAnb2022,
  rechercherBlocs,
  rechercherCercleCritique,
  rechercherEntreeSortie,
  type Profil1g,
} from 'sol-ec7';
import type {
  Approche,
  Bande,
  Cercle,
  ClasseConsequences,
  CombinaisonStabilite,
  CoucheTalus,
  DonneesBishop,
  FonctionInterTranches,
  MethodeStabilite,
  Point,
  RegionMateriau,
  RenfortGeneral,
  ResultatCercle,
  Risque,
} from 'sol-ec7';

/** Poids volumique de l'eau (kN/m3) : valeur usuelle de l'EN 1997-1, modifiable plus tard. */
const GAMMA_W = 9.81;
/** Nombre de tranches, le meme pour la recherche et pour le cercle rendu. */
const NB_TRANCHES = 50;

/**
 * Surface de glissement saisie. Absente : cercle imposé ou recherche du cercle critique (comme avant B5b).
 * Présente, elle prime sur `cercle` : entrée-sortie (cercle passant par une plage d'entrée et une de sortie),
 * blocs (polyligne à 2 ou 3 segments, recherche), polyligne imposée.
 */
export type SurfaceSaisie =
  | { type: 'entree-sortie'; xEntree: [number, number]; xSortie: [number, number] }
  | { type: 'blocs'; xEntree: [number, number]; xSortie: [number, number]; segments: 2 | 3 }
  | { type: 'polyligne'; points: Point[] };

/** Couche saisie en degres, cotes de base du haut vers le bas. */
export interface CoucheSaisie {
  nom: string;
  base: number;
  gamma: number;
  gammaSat: number;
  drainage: 'draine' | 'non_draine';
  phiDeg?: number;
  c?: number;
  cu?: number;
}

/**
 * Polygone de materiau saisi (B5c) : son contour (au moins 3 sommets, dans l'ordre) et ses parametres
 * comme une couche. Il prime sur les couches horizontales la ou il s'applique ; sa cote de base n'est
 * pas lue par le calcul.
 */
export interface RegionSaisie {
  contour: Point[];
  couche: CoucheSaisie;
}

export interface DonneesTalus {
  generation: '1re' | '2e';
  /** 1re generation : profil de coefficients. */
  profilNormatif: 'recommande' | 'anb2022' | 'lu';
  /** Profil 1re generation fourni par l'app (annexe nationale, lot E) ; prime sur `profilNormatif`. */
  profil1g?: Profil1g;
  risque: Risque;
  approche: Approche;
  /** 2e generation : classe de consequences. */
  cc: ClasseConsequences;
  profil: Point[];
  couches: CoucheSaisie[];
  piezo: Point[] | null;
  bandes: Bande[];
  /** Cercle impose ; null : recherche du cercle critique pour chaque combinaison (sans `surface`). */
  cercle: Cercle | null;
  coteLimite?: number;
  /** Surface saisie (B5b) ; absente : `cercle` comme avant. */
  surface?: SurfaceSaisie;
  /** Methode des tranches ; absent : Bishop simplifie (comme avant B5a). */
  methode?: MethodeStabilite;
  /** Fonction f(x) inter-tranches, Morgenstern-Price seulement ; absent : demi-sinus. */
  fonction?: FonctionInterTranches;
  /** Polygones de materiau (B5c) ; absent ou vide : couches seules, nombres d'avant B5c. */
  regions?: RegionSaisie[];
  /** Renforts generaux (B5d) : geosynthetiques, clous, tirants ; absent ou vide : aucun renfort. */
  renforts?: RenfortTalus[];
}

/** Renfort general tel que le noyau de sol-ec7 le lit (m, kN/m, degres). */
export type RenfortTalus = RenfortGeneral;

export interface ResultatCombinaison {
  nom: string;
  /** Cercle de la surface ; null pour les blocs et la polyligne. */
  cercle: Cercle | null;
  /** Polyligne de la surface (blocs, polyligne imposée) ; null pour un cercle. */
  polyligne: Point[] | null;
  F: number;
  taux: number;
  conforme: boolean;
  resultat: Extract<ResultatCercle, { valide: true }>;
}

export interface ResultatTalus {
  /** Nom du profil de coefficients. */
  profil: string;
  /** Coefficients a 1, sans verdict ; le resultat porte les tranches, pour le dessin. */
  caracteristique: {
    cercle: Cercle | null;
    polyligne: Point[] | null;
    F: number;
    resultat: Extract<ResultatCercle, { valide: true }>;
  };
  combinaisons: ResultatCombinaison[];
  gouvernant: string;
  tauxMax: number;
  /** Avertissements de tous les cercles rendus, sans doublon. */
  alertes: string[];
}

/**
 * Passe une couche aux unites de sol-ec7 : phi converti en radians. L'angle hors de
 * ]0 ; 90[ degres est refuse ici, avant conversion, avec le signe phi.
 */
function versCouche(c: CoucheSaisie): CoucheTalus {
  const commun = { nom: c.nom, base: c.base, gamma: c.gamma, gammaSat: c.gammaSat, drainage: c.drainage };
  if (c.drainage === 'draine') {
    if (c.phiDeg !== undefined && !(c.phiDeg > 0 && c.phiDeg < 90)) {
      throw new Error(`L'angle de frottement φ' de la couche ${c.nom} doit être dans ]0 ; 90[ (degrés).`);
    }
    return { ...commun, phi: c.phiDeg === undefined ? undefined : (c.phiDeg * Math.PI) / 180, c: c.c };
  }
  return { ...commun, cu: c.cu };
}

/** Regions passees au moteur seulement si elles sont saisies. Leve si un contour a moins de 3 sommets. */
function regionsDe(d: DonneesTalus): { regions?: RegionMateriau[] } {
  if (d.regions === undefined || d.regions.length === 0) return {};
  return {
    regions: d.regions.map((r, k) => {
      if (r.contour.length < 3) {
        throw new Error(`La région ${k + 1} (${r.couche.nom}) doit compter au moins 3 sommets.`);
      }
      return { contour: r.contour, couche: versCouche(r.couche) };
    }),
  };
}

/** Renforts passes au moteur seulement s'ils sont saisis : absents, aucune force, nombres d'avant B5d. */
function renfortsDe(d: DonneesTalus): { renfortsGeneraux?: RenfortGeneral[] } {
  if (d.renforts === undefined || d.renforts.length === 0) return {};
  return { renfortsGeneraux: d.renforts };
}

/** Methode et fonction passees au noyau seulement si elles sont saisies : absentes, Bishop d'avant B5a. */
function methodeDe(d: DonneesTalus): { methode?: MethodeStabilite; fonction?: FonctionInterTranches } {
  return {
    ...(d.methode === undefined ? {} : { methode: d.methode }),
    ...(d.fonction === undefined ? {} : { fonction: d.fonction }),
  };
}

/** Profil de coefficients et combinaisons de stabilite generale. Leve si l'approche est refusee. */
function choisirProfil(d: DonneesTalus): { profil: string; combinaisons: CombinaisonStabilite[] } {
  if (d.generation === '2e') {
    const p = profil2g();
    return { profil: p.nom, combinaisons: combinaisonsStabilite2g(d.cc, p) };
  }
  // ANB 2022 : DA1 imposee, combinaisonsStabilite1g leve si l'approche saisie est autre.
  const p = d.profil1g ?? (d.profilNormatif === 'anb2022' ? profilAnb2022(d.risque) : profil1g());
  return { profil: p.nom, combinaisons: combinaisonsStabilite1g(d.approche, p) };
}

/** Coefficients a 1 : valeurs caracteristiques, sans verdict. Une action variable favorable reste non prise en compte. */
function combinaisonCaracteristique(): CombinaisonStabilite {
  const source = 'valeur caractéristique, coefficient à 1';
  const un = { valeur: 1, source };
  return {
    nom: 'caractéristique',
    mode: 'actions',
    actions: {
      gG_dst: un,
      gG_stb: un,
      gQ_dst: un,
      gQ_stb: { valeur: 0, source: `${source} ; action variable favorable non comptée` },
    },
    sol: { gPhi: un, gC: un, gCu: un },
    gRe: un,
  };
}

type Solution = {
  cercle: Cercle | null;
  polyligne: Point[] | null;
  resultat: Extract<ResultatCercle, { valide: true }>;
};

/** Refus en francais : Bishop suppose un cercle ; blocs et polyligne passent par un autre calcul des tranches. */
const MSG_BISHOP_SURFACE = 'Bishop simplifié suppose une surface circulaire : choisir Spencer, Morgenstern-Price ou Janbu.';

/** Methode absente ou Bishop : la surface doit etre un cercle. */
function bishopEnDefaut(d: DonneesTalus): boolean {
  return d.methode === undefined || d.methode === 'bishop';
}

/** Surface saisie (entree-sortie, blocs, polyligne) : passe au moteur general. Leve si invalide. */
function solutionSurface(donnees: DonneesBishop, s: SurfaceSaisie, d: DonneesTalus): Solution {
  const nom = donnees.combinaison.nom;
  if (s.type === 'polyligne') {
    if (bishopEnDefaut(d)) throw new Error(MSG_BISHOP_SURFACE);
    const r = analyserSurface(donnees, { points: s.points });
    if (!r.valide) throw new Error(`La surface polyligne est invalide (${nom}) : ${r.motif}.`);
    return { cercle: null, polyligne: s.points, resultat: r };
  }
  if (s.type === 'blocs') {
    if (bishopEnDefaut(d)) throw new Error(MSG_BISHOP_SURFACE);
    const b = rechercherBlocs(donnees, { xEntree: s.xEntree, xSortie: s.xSortie, segments: s.segments });
    const critique = b.critique;
    if (!critique.valide) throw new Error(`Aucune surface en blocs valide (${nom}) : ${critique.motif}.`);
    return { cercle: null, polyligne: b.surface.points, resultat: critique };
  }
  const e = rechercherEntreeSortie(donnees, { xEntree: s.xEntree, xSortie: s.xSortie });
  if (!e.valide) throw new Error(`Aucun cercle valide entre les plages d'entrée et de sortie (${nom}) : ${e.motif}.`);
  if (e.cercle === null) throw new Error(`Aucun cercle valide entre les plages d'entrée et de sortie (${nom}).`);
  return { cercle: e.cercle, polyligne: null, resultat: e };
}

/**
 * Stabilite sur la surface saisie si elle existe, sinon sur le cercle impose (leve si invalide,
 * avec le motif), ou sur le cercle critique de la combinaison (leve si la recherche n'aboutit).
 */
function solution(donnees: DonneesBishop, d: DonneesTalus): Solution {
  if (d.surface !== undefined) return solutionSurface(donnees, d.surface, d);
  const imposé = d.cercle;
  if (imposé) {
    const r = analyserCercle(donnees, imposé);
    if (!r.valide) {
      throw new Error(`Le cercle imposé est invalide (${donnees.combinaison.nom}) : ${r.motif}.`);
    }
    return { cercle: imposé, polyligne: null, resultat: r };
  }
  const options = d.coteLimite === undefined ? {} : { coteLimite: d.coteLimite };
  const t = rechercherCercleCritique(donnees, options);
  if (!t) {
    throw new Error(
      `Aucun cercle valide trouvé (${donnees.combinaison.nom}) : vérifier le profil, les couches et la cote limite.`
    );
  }
  return { cercle: t.cercle, polyligne: null, resultat: t.resultat };
}

/**
 * Verification de stabilite generale d'un talus : coefficients a 1 (caracteristique),
 * puis chaque combinaison du profil normatif. Taux = gamma_R;e / F, conforme si taux <= 1.
 * Leve si le cercle impose est invalide (message contenant le mot cercle, et le motif) ou
 * si une recherche n'aboutit pas, et sur toute saisie incoherente (message en francais).
 */
export function verifierTalus(d: DonneesTalus): ResultatTalus {
  const couches = d.couches.map(versCouche);
  const { profil, combinaisons } = choisirProfil(d);
  const donnees = (combinaison: CombinaisonStabilite): DonneesBishop => ({
    profil: d.profil,
    couches,
    piezo: d.piezo,
    gammaW: GAMMA_W,
    bandes: d.bandes,
    combinaison,
    nbTranches: NB_TRANCHES,
    ...methodeDe(d),
    ...regionsDe(d),
    ...renfortsDe(d),
  });

  const alertes: string[] = [];
  const ajouterAlertes = (avertissements: string[]): void => {
    for (const a of avertissements) {
      if (!alertes.includes(a)) alertes.push(a);
    }
  };

  const caracteristique = solution(donnees(combinaisonCaracteristique()), d);
  ajouterAlertes(caracteristique.resultat.avertissements);

  const resultats: ResultatCombinaison[] = combinaisons.map((comb) => {
    const s = solution(donnees(comb), d);
    ajouterAlertes(s.resultat.avertissements);
    const taux = s.resultat.taux;
    return {
      nom: comb.nom,
      cercle: s.cercle,
      polyligne: s.polyligne,
      F: s.resultat.F,
      taux,
      conforme: taux <= 1,
      resultat: s.resultat,
    };
  });

  // Le gouvernant est la combinaison de taux le plus eleve ; au premier rang en cas d'egalite.
  const gouvernant = resultats.reduce((a, b) => (b.taux > a.taux ? b : a));

  return {
    profil,
    caracteristique: {
      cercle: caracteristique.cercle,
      polyligne: caracteristique.polyligne,
      F: caracteristique.resultat.F,
      resultat: caracteristique.resultat,
    },
    combinaisons: resultats,
    gouvernant: gouvernant.nom,
    tauxMax: gouvernant.taux,
    alertes,
  };
}

/**
 * Facteur de securite caracteristique seul (coefficients a 1) : cercle impose, recherche ou entree-sortie.
 * Leve pour des blocs ou une polyligne : la hauteur critique suppose une surface circulaire.
 */
export function facteurCaracteristique(d: DonneesTalus): number {
  if (d.surface !== undefined && d.surface.type !== 'entree-sortie') {
    throw new Error(
      'La hauteur critique suppose une surface circulaire (cercle imposé, recherche ou entrée-sortie) : elle n’est pas calculée pour des blocs ou une polyligne.'
    );
  }
  const couches = d.couches.map(versCouche);
  const donnees: DonneesBishop = {
    profil: d.profil,
    couches,
    piezo: d.piezo,
    gammaW: GAMMA_W,
    bandes: d.bandes,
    combinaison: combinaisonCaracteristique(),
    nbTranches: NB_TRANCHES,
    ...methodeDe(d),
    ...regionsDe(d),
    ...renfortsDe(d),
  };
  return solution(donnees, d).resultat.F;
}
