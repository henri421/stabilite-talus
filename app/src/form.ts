/**
 * La saisie, en chaines, et sa conversion en donnees du noyau. PUR.
 *
 * Une seule saisie pour les deux generations : basculer de l'une a l'autre ne
 * change aucune valeur saisie. Les champs propres a une generation restent saisis
 * quand l'autre est active ; le noyau ne lit que ceux de la generation retenue.
 */

import { hauteurCritiqueTalus, type ResultatHauteurCritique } from '../../src/critique';
import { lireNombre } from 'aedificium-ui';
import { combinaisonsStabilite1g, combinaisonsStabilite2g, profil1g, profil2g, profilAnb2022 } from 'sol-ec7';
import { profilLu1g } from './annexe';
import type { Approche, ClasseConsequences, CombinaisonStabilite, Risque } from 'sol-ec7';
import { verifierTalus, type DonneesTalus, type ResultatTalus } from '../../src/talus';
import {
  combinaisonUnite,
  fellenius,
  glissementPlan,
  rechercherPlan,
  type ResultatPlan,
} from '../../src/plan';
import { textes } from './textes';

export type Generation = '1re' | '2e';

/** Mode de surface : cercle recherche ou impose, entree-sortie, blocs, polyligne imposee (B5b). */
export type ModeCercle = 'recherche' | 'impose' | 'entree-sortie' | 'blocs' | 'polyligne';
export const CHOIX_MODE_CERCLE: readonly ModeCercle[] = ['recherche', 'impose', 'entree-sortie', 'blocs', 'polyligne'];

/** Methode des tranches saisie : Bishop, Spencer, Morgenstern-Price (f constante ou demi-sinus), Janbu. */
export type ChoixMethode = 'bishop' | 'spencer' | 'mp-constante' | 'mp-demi-sinus' | 'janbu';
export const CHOIX_METHODE: readonly ChoixMethode[] = ['bishop', 'spencer', 'mp-constante', 'mp-demi-sinus', 'janbu'];

/** Un point saisi, en texte (virgule decimale acceptee). */
export interface PointSaisi {
  x: string;
  y: string;
}

/** Une couche saisie : les champs du comportement non retenu restent saisis mais ne sont pas lus. */
export interface CoucheSaisie {
  nom: string;
  drainage: 'draine' | 'non_draine';
  base: string;
  gamma: string;
  gammaSat: string;
  phi: string;
  c: string;
  cu: string;
}

export interface BandeSaisie {
  x0: string;
  x1: string;
  q: string;
  nature: 'G' | 'Q';
}

/** Un polygone de materiau (B5c) : nom, parametres comme une couche (cote de base = le point le plus bas), contour. */
export interface RegionSaisie {
  nom: string;
  drainage: 'draine' | 'non_draine';
  gamma: string;
  gammaSat: string;
  phi: string;
  c: string;
  cu: string;
  contour: PointSaisi[];
}

/** Un renfort general (B5d) : type, tete, longueur, inclinaison, sens, resistances en texte. Les champs non retenus pour le type restent saisis. */
export interface RenfortSaisie {
  type: 'geosynthetique' | 'clou' | 'tirant';
  x0: string;
  y0: string;
  L: string;
  inclinaison: string;
  sens: 'droite' | 'gauche';
  Rt: string;
  rpo: string;
  /** Tirant seulement : longueur libre, non comptee a l'arrachement. */
  longueurLibre: string;
  /** Clou et tirant : resistance en tete ; vide, pas de limite. */
  Rtete: string;
}

export const CHOIX_TYPE_RENFORT: readonly RenfortSaisie['type'][] = ['geosynthetique', 'clou', 'tirant'];

/** Une seule saisie pour les deux generations : tout est du texte, sauf les choix et les listes. */
export interface Saisie {
  generation: Generation;
  profilNormatif: 'recommande' | 'anb2022' | 'lu';
  risque: Risque;
  approche1: Approche;
  consequences: ClasseConsequences;
  profil: PointSaisi[];
  couches: CoucheSaisie[];
  avecNappe: boolean;
  piezo: PointSaisi[];
  bandes: BandeSaisie[];
  /** Polygones de materiau (B5c), en plus des couches horizontales. */
  regions: RegionSaisie[];
  /** Renforts generaux (B5d) : geosynthetiques, clous, tirants. */
  renforts: RenfortSaisie[];
  modeCercle: ModeCercle;
  /** Recherche : cote sous laquelle le cercle ne descend pas ; vide, pas de limite. */
  coteLimite: string;
  xc: string;
  yc: string;
  R: string;
  /** Surface saisie (B5b) : plages d'abscisses de l'entree et de la sortie, nombre de segments (blocs). */
  entreeDe: string;
  entreeA: string;
  sortieDe: string;
  sortieA: string;
  segments: '2' | '3';
  /** Polyligne imposee (B5b), de l'amont vers l'aval. */
  polyligne: PointSaisi[];
  /** Coefficient de securite global exige ; vide, pas de seuil. */
  Fmin: string;
  /** Hauteur critique des talus semblables (F caracteristique = Fmin, ou 1 sans seuil). */
  hauteurCritique: boolean;
  /** Glissement plan active : seuls ses deux champs sont alors lus. */
  planActif: boolean;
  /** Abscisse du point de depart du plan (m). */
  planDepart: string;
  /** Inclinaison du plan (degres) ; vide, recherche du plan critique. */
  planBeta: string;
  /** Cote de l'eau libre devant le talus (m) ; vide, sans eau libre. */
  eauLibre: string;
  /** Methode des tranches ; Bishop simplifie par defaut. */
  methode: ChoixMethode;
}

export interface Calcul {
  donnees: DonneesTalus;
  /** Seuil de F global, ou null si la saisie est vide. */
  Fmin: number | null;
  /** Plan impose ou recherche ; null si le glissement plan n'est pas active. */
  plan: { depart: number; beta: number | null } | null;
  /** Cote de l'eau libre, ou null si la saisie est vide. */
  eauLibre: number | null;
  /** Hauteur critique demandee. */
  hauteurCritique: boolean;
}

export type Lecture = { ok: true; calcul: Calcul } | { ok: false; message: string };

/** Verification du F global, quand un seuil est saisi ; null sinon. */
export interface Global {
  F: number;
  Fmin: number;
  taux: number;
  conforme: boolean;
}

/** Resultat du glissement plan : le plan caracteristique, une entree par combinaison, le seuil eventuel. */
export interface ResultatPlanApp {
  caracteristique: ResultatPlan;
  combinaisons: { nom: string; F: number; taux: number; conforme: boolean; resultat: ResultatPlan }[];
  global: Global | null;
}

/**
 * Le resultat du noyau, avec la generation, les coefficients, le verdict global facultatif,
 * le F de Fellenius du cercle caracteristique et le glissement plan s'il est active.
 */
export type Resultat = ResultatTalus & {
  generation: Generation;
  coefficients: CombinaisonStabilite[];
  global: Global | null;
  fellenius: number;
  /** Hauteur critique demandee : resultat, ou motif si elle n'existe pas ; null sinon. */
  hauteurCritique: ResultatHauteurCritique | { erreur: string } | null;
  plan: ResultatPlanApp | null;
};

type Point = DonneesTalus['profil'][number];
type CoucheTalus = DonneesTalus['couches'][number];
type BandeTalus = DonneesTalus['bandes'][number];
type Cercle = NonNullable<DonneesTalus['cercle']>;

export function saisieParDefaut(): Saisie {
  return {
    generation: '1re',
    profilNormatif: 'recommande',
    risque: 'normal',
    approche1: 'DA1',
    consequences: 'CC2',
    profil: [
      { x: '-25', y: '10' },
      { x: '0', y: '10' },
      { x: '15', y: '0' },
      { x: '40', y: '0' },
    ],
    couches: [
      { nom: 'Limon', drainage: 'draine', base: '4', gamma: '19', gammaSat: '20', phi: '30', c: '10', cu: '' },
      { nom: 'Argile', drainage: 'non_draine', base: '-40', gamma: '20', gammaSat: '21', phi: '', c: '', cu: '60' },
    ],
    avecNappe: true,
    piezo: [
      { x: '-25', y: '7' },
      { x: '0', y: '7' },
      { x: '15', y: '0' },
      { x: '40', y: '0' },
    ],
    bandes: [],
    regions: [],
    renforts: [],
    modeCercle: 'recherche',
    coteLimite: '-10',
    xc: '5',
    yc: '18',
    R: '20',
    entreeDe: '-5',
    entreeA: '0',
    sortieDe: '12',
    sortieA: '20',
    segments: '2',
    polyligne: [],
    Fmin: '',
    hauteurCritique: false,
    planActif: false,
    planDepart: '15',
    planBeta: '',
    eauLibre: '',
    methode: 'bishop',
  };
}

class Refus extends Error {}

/** Methode et fonction du noyau pour un choix ; Bishop ne passe rien (comportement d'avant B5a). */
export function methodeDonnees(c: ChoixMethode): Pick<DonneesTalus, 'methode' | 'fonction'> {
  switch (c) {
    case 'spencer':
      return { methode: 'spencer' };
    case 'janbu':
      return { methode: 'janbu' };
    case 'mp-constante':
      return { methode: 'morgenstern-price', fonction: 'constante' };
    case 'mp-demi-sinus':
      return { methode: 'morgenstern-price', fonction: 'demi-sinus' };
    default:
      return {};
  }
}

/** Choix affiche pour des donnees du noyau : l'inverse de `methodeDonnees`. */
export function choixDeMethode(d: DonneesTalus): ChoixMethode {
  if (d.methode === 'spencer') return 'spencer';
  if (d.methode === 'janbu') return 'janbu';
  if (d.methode === 'morgenstern-price') return d.fonction === 'constante' ? 'mp-constante' : 'mp-demi-sinus';
  return 'bishop';
}

type SurfaceTalus = NonNullable<DonneesTalus['surface']>;

/** Surface saisie pour un mode de surface : plages d'abscisses et segments, ou polyligne imposee. */
function lireSurface(s: Saisie): SurfaceTalus {
  const r = textes().refus;
  if (s.modeCercle === 'polyligne') {
    return { type: 'polyligne', points: lirePoints(s.polyligne, r.listes.polyligne) };
  }
  const ctx = (champ: string): string => r.surface(champ);
  const champs = r.champsSurface;
  const xEntree: [number, number] = [nb(s.entreeDe, ctx(champs.entreeDe)), nb(s.entreeA, ctx(champs.entreeA))];
  const xSortie: [number, number] = [nb(s.sortieDe, ctx(champs.sortieDe)), nb(s.sortieA, ctx(champs.sortieA))];
  if (s.modeCercle === 'entree-sortie') return { type: 'entree-sortie', xEntree, xSortie };
  return { type: 'blocs', xEntree, xSortie, segments: s.segments === '3' ? 3 : 2 };
}

/** Lit un nombre, ou refuse en nommant le contexte (liste, rang, couche, champ). */
function nb(brut: string, contexte: string): number {
  const v = lireNombre(brut);
  if (v === null) throw new Refus(textes().refus.nombre(contexte, brut));
  return v;
}

function lirePoints(points: PointSaisi[], liste: string): Point[] {
  const r = textes().refus;
  return points.map((p, i) => ({
    x: nb(p.x, r.point(liste, i + 1, 'x')),
    y: nb(p.y, r.point(liste, i + 1, 'y')),
  }));
}

function lireCouche(c: CoucheSaisie, rang: number): CoucheTalus {
  const r = textes().refus;
  const nom = c.nom.trim() === '' ? r.coucheSansNom(rang) : c.nom.trim();
  const ctx = (champ: string): string => r.couche(nom, champ);
  const champs = r.champsCouche;
  const commun = {
    nom,
    base: nb(c.base, ctx(champs.base)),
    gamma: nb(c.gamma, ctx(champs.gamma)),
    gammaSat: nb(c.gammaSat, ctx(champs.gammaSat)),
  };
  if (c.drainage === 'draine') {
    const phiDeg = nb(c.phi, ctx(champs.phi));
    if (!(phiDeg > 0 && phiDeg < 90)) {
      throw new Refus(r.phi(nom, c.phi));
    }
    return { ...commun, drainage: 'draine', phiDeg, c: nb(c.c, ctx(champs.c)) };
  }
  const cu = nb(c.cu, ctx(champs.cu));
  if (cu <= 0) throw new Refus(r.cu(nom, c.cu));
  return { ...commun, drainage: 'non_draine', cu };
}

function lireBande(b: BandeSaisie, rang: number): BandeTalus {
  const r = textes().refus;
  const ctx = (champ: string): string => r.bande(rang, champ);
  return {
    x0: nb(b.x0, ctx(r.champsBande.x0)),
    x1: nb(b.x1, ctx(r.champsBande.x1)),
    q: nb(b.q, ctx(r.champsBande.q)),
    nature: b.nature,
  };
}

type RegionTalus = NonNullable<DonneesTalus['regions']>[number];

/** Un polygone de materiau : parametres lus comme ceux d'une couche, cote de base = le point le plus bas du contour. */
function lireRegion(g: RegionSaisie, rang: number): RegionTalus {
  const r = textes().refus;
  const nom = g.nom.trim() === '' ? r.regionSansNom(rang) : g.nom.trim();
  const ctx = (champ: string): string => r.region(nom, champ);
  const champs = r.champsRegion;
  const contour = lirePoints(g.contour, r.listes.region(nom));
  const base = contour.reduce((m, p) => (p.y < m ? p.y : m), contour.length === 0 ? 0 : contour[0].y);
  const commun = { nom, base, gamma: nb(g.gamma, ctx(champs.gamma)), gammaSat: nb(g.gammaSat, ctx(champs.gammaSat)) };
  if (g.drainage === 'draine') {
    const phiDeg = nb(g.phi, ctx(champs.phi));
    if (!(phiDeg > 0 && phiDeg < 90)) throw new Refus(r.regionPhi(nom, g.phi));
    return { contour, couche: { ...commun, drainage: 'draine', phiDeg, c: nb(g.c, ctx(champs.c)) } };
  }
  const cu = nb(g.cu, ctx(champs.cu));
  if (cu <= 0) throw new Refus(r.regionCu(nom, g.cu));
  return { contour, couche: { ...commun, drainage: 'non_draine', cu } };
}

type RenfortTalus = NonNullable<DonneesTalus['renforts']>[number];

/**
 * Un renfort general : geometrie et resistances lues en nombres. La longueur libre n'est lue que pour
 * un tirant, la resistance en tete que pour un clou ou un tirant (vide : pas de limite en tete).
 */
function lireRenfort(g: RenfortSaisie, rang: number): RenfortTalus {
  const r = textes().refus;
  const ctx = (champ: string): string => r.renfort(rang, champ);
  const champs = r.champsRenfort;
  const sens: 1 | -1 = g.sens === 'gauche' ? -1 : 1;
  const commun = {
    type: g.type,
    x0: nb(g.x0, ctx(champs.x0)),
    y0: nb(g.y0, ctx(champs.y0)),
    L: nb(g.L, ctx(champs.L)),
    inclinaison: nb(g.inclinaison, ctx(champs.inclinaison)),
    sens,
    Rt: nb(g.Rt, ctx(champs.Rt)),
    rpo: nb(g.rpo, ctx(champs.rpo)),
  };
  if (g.type === 'geosynthetique') return commun;
  const rtete = g.Rtete.trim() === '' ? {} : { Rtete: nb(g.Rtete, ctx(champs.Rtete)) };
  if (g.type === 'clou') return { ...commun, ...rtete };
  return { ...commun, longueurLibre: nb(g.longueurLibre, ctx(champs.longueurLibre)), ...rtete };
}

/** Convertit la saisie ; refuse en nommant le premier champ illisible. */
export function lireSaisie(s: Saisie): Lecture {
  try {
    const r = textes().refus;
    const profil = lirePoints(s.profil, r.listes.profil);
    const couches = s.couches.map((c, i) => lireCouche(c, i + 1));
    const piezo = s.avecNappe ? lirePoints(s.piezo, r.listes.piezo) : null;
    const bandes = s.bandes.map((b, i) => lireBande(b, i + 1));
    const regions = s.regions.map((g, i) => lireRegion(g, i + 1));
    const renforts = s.renforts.map((g, i) => lireRenfort(g, i + 1));

    let cercle: Cercle | null = null;
    let coteLimite: number | undefined;
    let surface: SurfaceTalus | undefined;
    if (s.modeCercle === 'impose') {
      cercle = {
        xc: nb(s.xc, r.cercle(r.champsCercle.xc)),
        yc: nb(s.yc, r.cercle(r.champsCercle.yc)),
        R: nb(s.R, r.cercle(r.champsCercle.R)),
      };
    } else if (s.modeCercle === 'recherche') {
      if (s.coteLimite.trim() !== '') coteLimite = nb(s.coteLimite, r.cote);
    } else {
      surface = lireSurface(s);
    }

    let Fmin: number | null = null;
    if (s.Fmin.trim() !== '') {
      Fmin = nb(s.Fmin, r.Fmin);
      if (Fmin <= 0) throw new Refus(r.FminPositif(s.Fmin));
    }

    // Glissement plan : sans lui, ses champs restent saisis mais ne sont pas lus.
    let plan: Calcul['plan'] = null;
    if (s.planActif) {
      const depart = nb(s.planDepart, r.plan.depart);
      let beta: number | null = null;
      if (s.planBeta.trim() !== '') {
        beta = nb(s.planBeta, r.plan.beta);
        if (!(beta > 0 && beta < 90)) throw new Refus(r.betaBorne(s.planBeta));
      }
      plan = { depart, beta };
    }

    let eauLibre: number | null = null;
    if (s.eauLibre.trim() !== '') eauLibre = nb(s.eauLibre, r.eauLibre);

    // ANB 2022 : l'approche est DA1, quelle que soit la liste.
    const approche: Approche = s.profilNormatif === 'anb2022' ? 'DA1' : s.approche1;

    const donnees: DonneesTalus = {
      generation: s.generation,
      profilNormatif: s.profilNormatif,
      ...(s.profilNormatif === 'lu' ? { profil1g: profilLu1g() } : {}),
      risque: s.risque,
      approche,
      cc: s.consequences,
      profil,
      couches,
      piezo,
      bandes,
      ...(regions.length === 0 ? {} : { regions }),
      ...(renforts.length === 0 ? {} : { renforts }),
      cercle,
      coteLimite,
      ...(surface === undefined ? {} : { surface }),
      ...methodeDonnees(s.methode),
    };
    return { ok: true, calcul: { donnees, Fmin, plan, eauLibre, hauteurCritique: s.hauteurCritique } };
  } catch (e) {
    if (e instanceof Refus) return { ok: false, message: e.message };
    throw e;
  }
}

/**
 * Verification du talus, puis coefficients de chaque combinaison (leurs sources
 * viennent du noyau). Leve si le noyau refuse la saisie ; le message est celui du noyau.
 */
export function verifier(calcul: Calcul): Resultat {
  const d = calcul.donnees;
  const coefficients =
    d.generation === '2e'
      ? combinaisonsStabilite2g(d.cc, profil2g())
      : combinaisonsStabilite1g(d.approche, d.profil1g ?? (d.profilNormatif === 'anb2022' ? profilAnb2022(d.risque) : profil1g()));
  const resultat = verifierTalus(d);
  const global: Global | null =
    calcul.Fmin === null
      ? null
      : (() => {
          const F = resultat.caracteristique.F;
          const taux = calcul.Fmin / F;
          return { F, Fmin: calcul.Fmin, taux, conforme: taux <= 1 };
        })();

  // Glissement plan : le plan caracteristique a coefficients 1, puis chaque combinaison.
  let plan: ResultatPlanApp | null = null;
  if (calcul.plan !== null) {
    if (d.regions !== undefined && d.regions.length > 0) {
      throw new Error('Le glissement plan ne tient pas compte des matériaux en polygones : le désactiver ou retirer les régions.');
    }
    if (d.renforts !== undefined && d.renforts.length > 0) {
      throw new Error('Le glissement plan ne tient pas compte des renforts : le désactiver ou retirer les renforts.');
    }
    const base = {
      profil: d.profil,
      couches: d.couches,
      piezo: d.piezo,
      bandes: d.bandes,
      eauLibre: calcul.eauLibre,
      depart: calcul.plan.depart,
    };
    const calculerPlan = (cb: CombinaisonStabilite): ResultatPlan =>
      calcul.plan!.beta === null
        ? rechercherPlan(base, cb)
        : glissementPlan({ ...base, beta: calcul.plan!.beta }, cb);
    const caracteristique = calculerPlan(combinaisonUnite());
    const combinaisons = coefficients.map((cb) => {
      const res = calculerPlan(cb);
      return { nom: cb.nom, F: res.F, taux: res.taux, conforme: res.taux <= 1, resultat: res };
    });
    const planGlobal: Global | null =
      calcul.Fmin === null
        ? null
        : (() => {
            const taux = calcul.Fmin / caracteristique.F;
            return { F: caracteristique.F, Fmin: calcul.Fmin, taux, conforme: taux <= 1 };
          })();
    plan = { caracteristique, combinaisons, global: planGlobal };
  }

  return {
    ...resultat,
    generation: d.generation,
    coefficients,
    global,
    // Fellenius lit les couches horizontales seules : sans objet avec des materiaux en polygones.
    fellenius: d.regions !== undefined && d.regions.length > 0 ? Number.NaN : fellenius(resultat.caracteristique.resultat, d.couches),
    plan,
    hauteurCritique: !calcul.hauteurCritique
      ? null
      : (() => {
          try {
            return hauteurCritiqueTalus(d, calcul.Fmin ?? 1);
          } catch (e) {
            return { erreur: e instanceof Error ? e.message : String(e) };
          }
        })(),
  };
}

/** Nombre a la francaise : virgule decimale, sans zero inutile, 12 chiffres significatifs au plus. */
function nombreTexte(v: number): string {
  return String(Number(v.toPrecision(12))).replace('.', ',');
}

/**
 * « Talus type » : profil d'un talus de hauteur H (m), d'inclinaison n horizontal pour 1 vertical,
 * avec une crete et un pied horizontaux de longueurs donnees ; la crete finit en x = 0, a la cote H,
 * le pied commence a la cote 0. Nombres ecrits a la francaise, sans zero inutile.
 */
export function talusType(H: number, n: number, crete: number, pied: number): PointSaisi[] {
  return [
    { x: nombreTexte(-crete), y: nombreTexte(H) },
    { x: nombreTexte(0), y: nombreTexte(H) },
    { x: nombreTexte(n * H), y: nombreTexte(0) },
    { x: nombreTexte(n * H + pied), y: nombreTexte(0) },
  ];
}

/** « Horizontale » : ligne piezometrique a la cote y, sur l'emprise en x du profil saisi. */
export function nappeHorizontale(y: string, profil: PointSaisi[]): PointSaisi[] {
  if (profil.length === 0) return [];
  return [
    { x: profil[0].x, y },
    { x: profil[profil.length - 1].x, y },
  ];
}

const FORMAT = 'stabilite-talus/1';

export function serialiser(s: Saisie): string {
  return JSON.stringify({ format: FORMAT, ...s }, null, 2);
}

function texteOu(valeur: unknown, defaut: string): string {
  return typeof valeur === 'string' ? valeur : defaut;
}

function boolOu(valeur: unknown, defaut: boolean): boolean {
  return typeof valeur === 'boolean' ? valeur : defaut;
}

function choixOu<T extends string>(valeur: unknown, autorisees: readonly T[], defaut: T): T {
  return typeof valeur === 'string' && (autorisees as readonly string[]).includes(valeur) ? (valeur as T) : defaut;
}

/** Un point valide a deux textes ; un autre element de liste est ecarte. */
function pointsOu(valeur: unknown, defaut: PointSaisi[]): PointSaisi[] {
  if (!Array.isArray(valeur)) return defaut;
  return valeur.flatMap((p: unknown) => {
    if (typeof p !== 'object' || p === null) return [];
    const o = p as Record<string, unknown>;
    return typeof o.x === 'string' && typeof o.y === 'string' ? [{ x: o.x, y: o.y }] : [];
  });
}

/** Une couche valide a tous ses textes ; le drainage inconnu prend la valeur par defaut. */
function coucheOu(valeur: unknown): CoucheSaisie | null {
  if (typeof valeur !== 'object' || valeur === null) return null;
  const o = valeur as Record<string, unknown>;
  const { nom, base, gamma, gammaSat, phi, c, cu } = o;
  if (
    typeof nom !== 'string' ||
    typeof base !== 'string' ||
    typeof gamma !== 'string' ||
    typeof gammaSat !== 'string' ||
    typeof phi !== 'string' ||
    typeof c !== 'string' ||
    typeof cu !== 'string'
  ) {
    return null;
  }
  return {
    nom,
    drainage: choixOu(o.drainage, ['draine', 'non_draine'] as const, 'draine'),
    base,
    gamma,
    gammaSat,
    phi,
    c,
    cu,
  };
}

/** Un polygone valide a ses textes de parametres ; le drainage inconnu prend la valeur par defaut. */
function regionOu(valeur: unknown): RegionSaisie | null {
  if (typeof valeur !== 'object' || valeur === null) return null;
  const o = valeur as Record<string, unknown>;
  const { nom, gamma, gammaSat, phi, c, cu } = o;
  if (
    typeof nom !== 'string' ||
    typeof gamma !== 'string' ||
    typeof gammaSat !== 'string' ||
    typeof phi !== 'string' ||
    typeof c !== 'string' ||
    typeof cu !== 'string'
  ) {
    return null;
  }
  return {
    nom,
    drainage: choixOu(o.drainage, ['draine', 'non_draine'] as const, 'draine'),
    gamma,
    gammaSat,
    phi,
    c,
    cu,
    contour: pointsOu(o.contour, []),
  };
}

/** Un renfort valide : type et sens inconnus pris par defaut ; textes absents vides. */
function renfortOu(valeur: unknown): RenfortSaisie | null {
  if (typeof valeur !== 'object' || valeur === null) return null;
  const o = valeur as Record<string, unknown>;
  return {
    type: choixOu(o.type, CHOIX_TYPE_RENFORT, 'geosynthetique'),
    x0: texteOu(o.x0, '0'),
    y0: texteOu(o.y0, '0'),
    L: texteOu(o.L, '10'),
    inclinaison: texteOu(o.inclinaison, '0'),
    sens: choixOu(o.sens, ['droite', 'gauche'] as const, 'droite'),
    Rt: texteOu(o.Rt, '100'),
    rpo: texteOu(o.rpo, '10'),
    longueurLibre: texteOu(o.longueurLibre, '0'),
    Rtete: texteOu(o.Rtete, ''),
  };
}

/** Une surcharge valide a ses trois nombres en texte ; la nature inconnue devient G. */
function bandeOu(valeur: unknown): BandeSaisie | null {
  if (typeof valeur !== 'object' || valeur === null) return null;
  const o = valeur as Record<string, unknown>;
  const { x0, x1, q } = o;
  if (typeof x0 !== 'string' || typeof x1 !== 'string' || typeof q !== 'string') return null;
  return { x0, x1, q, nature: choixOu(o.nature, ['G', 'Q'] as const, 'G') };
}

/** Relit un document enregistre ; les champs absents prennent leur valeur par defaut. */
export function relire(contenu: string): Saisie {
  const brut = JSON.parse(contenu) as Record<string, unknown>;
  if (brut.format !== FORMAT) {
    throw new Error(textes().refus.format(String(brut.format), FORMAT));
  }

  const d = saisieParDefaut();
  const couches = Array.isArray(brut.couches)
    ? brut.couches.flatMap((valeur: unknown) => {
        const couche = coucheOu(valeur);
        return couche === null ? [] : [couche];
      })
    : d.couches;
  const bandes = Array.isArray(brut.bandes)
    ? brut.bandes.flatMap((valeur: unknown) => {
        const bande = bandeOu(valeur);
        return bande === null ? [] : [bande];
      })
    : d.bandes;

  return {
    generation: choixOu(brut.generation, ['1re', '2e'] as const, d.generation),
    profilNormatif: choixOu(brut.profilNormatif, ['recommande', 'anb2022', 'lu'] as const, d.profilNormatif),
    risque: choixOu(brut.risque, ['faible', 'normal', 'eleve'] as const, d.risque),
    approche1: choixOu(brut.approche1, ['DA1', 'DA2', 'DA3'] as const, d.approche1),
    consequences: choixOu(brut.consequences, ['CC1', 'CC2', 'CC3'] as const, d.consequences),
    profil: pointsOu(brut.profil, d.profil),
    couches,
    avecNappe: boolOu(brut.avecNappe, d.avecNappe),
    piezo: pointsOu(brut.piezo, d.piezo),
    bandes,
    regions: Array.isArray(brut.regions)
      ? brut.regions.flatMap((valeur: unknown) => {
          const region = regionOu(valeur);
          return region === null ? [] : [region];
        })
      : d.regions,
    renforts: Array.isArray(brut.renforts)
      ? brut.renforts.flatMap((valeur: unknown) => {
          const renfort = renfortOu(valeur);
          return renfort === null ? [] : [renfort];
        })
      : d.renforts,
    modeCercle: choixOu(brut.modeCercle, CHOIX_MODE_CERCLE, d.modeCercle),
    coteLimite: texteOu(brut.coteLimite, d.coteLimite),
    xc: texteOu(brut.xc, d.xc),
    yc: texteOu(brut.yc, d.yc),
    R: texteOu(brut.R, d.R),
    entreeDe: texteOu(brut.entreeDe, d.entreeDe),
    entreeA: texteOu(brut.entreeA, d.entreeA),
    sortieDe: texteOu(brut.sortieDe, d.sortieDe),
    sortieA: texteOu(brut.sortieA, d.sortieA),
    segments: choixOu(brut.segments, ['2', '3'] as const, d.segments),
    polyligne: pointsOu(brut.polyligne, d.polyligne),
    Fmin: texteOu(brut.Fmin, d.Fmin),
    hauteurCritique: boolOu(brut.hauteurCritique, d.hauteurCritique),
    planActif: boolOu(brut.planActif, d.planActif),
    planDepart: texteOu(brut.planDepart, d.planDepart),
    planBeta: texteOu(brut.planBeta, d.planBeta),
    eauLibre: texteOu(brut.eauLibre, d.eauLibre),
    methode: choixOu(brut.methode, CHOIX_METHODE, d.methode),
  };
}
