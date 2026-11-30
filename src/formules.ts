/**
 * Description du calcul pour le classeur Excel commun (fiche 11.3, T6, mode Valeurs) :
 * les saisies, les resultats du noyau en valeurs figees, et les verifications en formules.
 * La mise en page est celle d'aedificium-ui (`classeurDeCalcul`) ; ce module ne fournit
 * que des donnees.
 *
 * Le cercle critique et le facteur F de chaque combinaison viennent d'une recherche et
 * d'une iteration de Bishop : le classeur ne les refait pas, il les ecrit en valeurs
 * figees, avec le moment moteur et le poids des tranches (la grille n'admet ni plage ni
 * somme). Il en va de meme de la hauteur critique (dichotomie) et du F de Fellenius.
 * Restent des formules : le facteur F du glissement plan (resistance / effort moteur) et
 * les verifications, dont la sollicitation et la resistance renvoient aux noms (taux =
 * gamma_R;e / F, ou F_min / F pour la methode classique). Les donnees sont donc
 * verrouillees dans le classeur.
 *
 * Import de TYPES seulement : le noyau reste sans dependance a l'execution.
 * Unites : m, kN/m, kPa, kN/m3 ; angles en degres.
 */

import type { CartoucheXlsx, ClasseurCalcul, GroupeXlsx, LigneCalculXlsx, LigneDonneeXlsx, VerificationXlsx } from 'aedificium-ui';
import type { CombinaisonStabilite } from 'sol-ec7';
import type { ResultatHauteurCritique } from './critique';
import type { ResultatPlan } from './plan';
import type { DonneesTalus, ResultatTalus } from './talus';

/** Verification d'un F global (methode classique) : F, seuil, taux. */
export interface GlobalClasseur {
  F: number;
  Fmin: number;
  taux: number;
  conforme: boolean;
}

/** Glissement plan : plan caracteristique, une entree par combinaison, seuil eventuel. */
export interface PlanClasseur {
  caracteristique: ResultatPlan;
  combinaisons: { nom: string; F: number; taux: number; conforme: boolean; resultat: ResultatPlan }[];
  global: GlobalClasseur | null;
}

/**
 * Le resultat du noyau, avec les coefficients partiels de chaque combinaison. Les champs
 * facultatifs (F global, Fellenius, hauteur critique, glissement plan) sont ceux du resultat
 * de l'app ; absents, le classeur ne porte que le calcul de Bishop.
 */
export type ResultatClasseur = ResultatTalus & {
  coefficients: readonly CombinaisonStabilite[];
  fellenius?: number;
  global?: GlobalClasseur | null;
  hauteurCritique?: ResultatHauteurCritique | { erreur: string } | null;
  plan?: PlanClasseur | null;
};

/** Saisies du glissement plan et de l'eau libre, que le resultat ne rappelle pas. */
export interface SaisiesComplementaires {
  /** Plan : abscisse de depart et inclinaison imposee (null : plan recherche). */
  plan?: { depart: number; beta: number | null } | null;
  eauLibre?: number | null;
}

/** Plus petit nombre de decimales (0 a 3) qui ecrit la valeur sans la deformer. */
function decimalesDe(v: number): number {
  for (let d = 0; d < 3; d++) if (Math.abs(Number(v.toFixed(d)) - v) < 1e-9) return d;
  return 3;
}

const donnee = (grandeur: string, symbole: string, nom: string, valeur: number, unite: string): LigneDonneeXlsx => ({
  grandeur, symbole, nom, valeur, unite, decimales: decimalesDe(valeur),
});
const texte = (grandeur: string, valeur: string): LigneDonneeXlsx => ({ grandeur, symbole: '', valeur, unite: '' });
/** Ligne de calcul ; sans formule, c'est une valeur figee du noyau. */
const ligne = (grandeur: string, symbole: string, nom: string, valeur: number, unite: string, decimales: number, formule?: string, clause?: string): LigneCalculXlsx => ({
  grandeur, symbole, nom, formule, valeur, unite, decimales, clause,
});

/** Nom du coefficient partiel et libelle, par cle du noyau. */
const COEFFICIENTS: Record<string, { nom: string; symbole: string; grandeur: string }> = {
  gG_dst: { nom: 'gamma_G_dst', symbole: 'γ_G,dst', grandeur: 'Actions permanentes défavorables' },
  gG_stb: { nom: 'gamma_G_stb', symbole: 'γ_G,stb', grandeur: 'Actions permanentes favorables' },
  gQ_dst: { nom: 'gamma_Q_dst', symbole: 'γ_Q,dst', grandeur: 'Actions variables défavorables' },
  gQ_stb: { nom: 'gamma_Q_stb', symbole: 'γ_Q,stb', grandeur: 'Actions variables favorables' },
  gPhi: { nom: 'gamma_phi', symbole: 'γ_φ′', grandeur: 'Angle de frottement' },
  gC: { nom: 'gamma_c', symbole: 'γ_c′', grandeur: 'Cohésion effective' },
  gCu: { nom: 'gamma_cu', symbole: 'γ_cu', grandeur: 'Cohésion non drainée' },
};

/** Source abregee a sa clause (derniere partie) : la colonne Clause est etroite. */
function court(source: string): string {
  const parties = source.split(', ');
  return parties[parties.length - 1];
}

const CLAUSES = { '1re': '§11.5.1', '2e': 'EN 1997-3 §4.6.3' };
const TYPE_SURFACE: Record<'entree-sortie' | 'blocs' | 'polyligne', string> = {
  'entree-sortie': 'entrée-sortie',
  blocs: 'blocs',
  polyligne: 'polyligne imposée',
};
const TYPE_RENFORT: Record<'geosynthetique' | 'clou' | 'tirant', string> = { geosynthetique: 'géosynthétique', clou: 'clou', tirant: 'tirant' };
const GOUVERNE: Record<'rupture' | 'arrachement-stable' | 'arrachement-tete', string> = {
  rupture: 'la rupture gouverne',
  'arrachement-stable': 'l’arrachement côté stable gouverne',
  'arrachement-tete': 'l’arrachement côté parement et tête gouverne',
};

/** Methode des tranches, en clair (Morgenstern-Price : sa fonction f(x), demi-sinus par defaut). */
function nomMethode(d: DonneesTalus): string {
  switch (d.methode) {
    case 'spencer':
      return 'Spencer';
    case 'janbu':
      return 'Janbu simplifié';
    case 'morgenstern-price':
      return `Morgenstern-Price, f(x) ${d.fonction === 'constante' ? 'constante' : 'demi-sinus'}`;
    default:
      return 'Bishop simplifié';
  }
}
const CLAUSE_PLAN = 'glissement plan';
const CLAUSE_GLOBAL = 'F ≥ Fmin';

/**
 * Le classeur du calcul : donnees, resultats figes et verifications (une par combinaison de
 * stabilite, puis le F global et le glissement plan s'ils sont demandes). Le F
 * caracteristique, indicatif, n'est pas verifie. La hauteur critique, si le noyau la
 * rend, figure au calcul ; sans valeur (erreur du noyau), elle n'y figure pas.
 */
export function classeurTalus(d: DonneesTalus, r: ResultatClasseur, cartouche: CartoucheXlsx, saisies: SaisiesComplementaires = {}): ClasseurCalcul {
  const fini = (v: number): boolean => Number.isFinite(v);
  const global = r.global ?? null;
  const plan = r.plan ?? null;
  const Fmin = global?.Fmin ?? plan?.global?.Fmin ?? null;

  // --- Donnees : les memes groupes que la note de calcul ----------------------------------
  const geometrie: LigneDonneeXlsx[] = [];
  d.profil.forEach((p, i) => {
    geometrie.push(donnee(`Abscisse du profil, point ${i + 1}`, 'x', `x_pro_${i + 1}`, p.x, 'm'));
    geometrie.push(donnee(`Cote du profil, point ${i + 1}`, 'y', `y_pro_${i + 1}`, p.y, 'm'));
  });
  // La surface saisie prime sur le cercle, comme dans le noyau.
  if (d.surface !== undefined) {
    const s = d.surface;
    geometrie.push(texte('Type de surface', TYPE_SURFACE[s.type]));
    if (s.type === 'polyligne') {
      s.points.forEach((p, i) => {
        geometrie.push(donnee(`Surface polyligne, point ${i + 1}`, 'x', `x_pl_${i + 1}`, p.x, 'm'));
        geometrie.push(donnee(`Surface polyligne, point ${i + 1}`, 'y', `y_pl_${i + 1}`, p.y, 'm'));
      });
    } else {
      geometrie.push(donnee('Surface, entrée, abscisse mini', 'x', 'x_ent_min', s.xEntree[0], 'm'));
      geometrie.push(donnee('Surface, entrée, abscisse maxi', 'x', 'x_ent_max', s.xEntree[1], 'm'));
      geometrie.push(donnee('Surface, sortie, abscisse mini', 'x', 'x_sor_min', s.xSortie[0], 'm'));
      geometrie.push(donnee('Surface, sortie, abscisse maxi', 'x', 'x_sor_max', s.xSortie[1], 'm'));
      if (s.type === 'blocs') geometrie.push(donnee('Surface, nombre de segments', 'n', 'n_seg', s.segments, '-'));
    }
  } else if (d.cercle !== null) {
    geometrie.push(donnee('Cercle imposé, abscisse du centre', 'x_c', 'x_c_imp', d.cercle.xc, 'm'));
    geometrie.push(donnee('Cercle imposé, ordonnée du centre', 'y_c', 'y_c_imp', d.cercle.yc, 'm'));
    geometrie.push(donnee('Cercle imposé, rayon', 'R', 'R_imp', d.cercle.R, 'm'));
  } else if (d.coteLimite === undefined) {
    geometrie.push(texte('Cote limite de recherche', 'aucune'));
  } else {
    geometrie.push(donnee('Cote limite de recherche', 'z_lim', 'cote_limite', d.coteLimite, 'm'));
  }

  const materiaux: LigneDonneeXlsx[] = [];
  d.couches.forEach((c, i) => {
    const n = i + 1;
    materiaux.push(texte(`Nom, couche ${n}`, c.nom));
    materiaux.push(texte(`Comportement, couche ${n}`, c.drainage === 'draine' ? 'drainée' : 'non drainée'));
    materiaux.push(donnee(`Cote de base, couche ${n}`, 'z_b', `base_${n}`, c.base, 'm'));
    materiaux.push(donnee(`Poids volumique, couche ${n}`, 'γ', `gamma_${n}`, c.gamma, 'kN/m³'));
    materiaux.push(donnee(`Poids volumique saturé, couche ${n}`, 'γ_sat', `gamma_sat_${n}`, c.gammaSat, 'kN/m³'));
    if (c.drainage === 'draine') {
      if (c.phiDeg !== undefined) materiaux.push(donnee(`Angle de frottement, couche ${n}`, 'φ′_k', `phi_${n}`, c.phiDeg, '°'));
      if (c.c !== undefined) materiaux.push(donnee(`Cohésion effective, couche ${n}`, 'c′_k', `c_${n}`, c.c, 'kPa'));
    } else if (c.cu !== undefined) {
      materiaux.push(donnee(`Cohésion non drainée, couche ${n}`, 'c_u,k', `cu_${n}`, c.cu, 'kPa'));
    }
  });

  // Polygones de materiau : absents, aucun groupe (classeur d'avant B5c).
  const regionsLignes: LigneDonneeXlsx[] = [];
  (d.regions ?? []).forEach((g, i) => {
    const n = i + 1;
    const c = g.couche;
    regionsLignes.push(texte(`Nom, région ${n}`, c.nom));
    regionsLignes.push(texte(`Comportement, région ${n}`, c.drainage === 'draine' ? 'drainée' : 'non drainée'));
    regionsLignes.push(donnee(`Poids volumique, région ${n}`, 'γ', `gamma_reg_${n}`, c.gamma, 'kN/m³'));
    regionsLignes.push(donnee(`Poids volumique saturé, région ${n}`, 'γ_sat', `gamma_sat_reg_${n}`, c.gammaSat, 'kN/m³'));
    if (c.drainage === 'draine') {
      if (c.phiDeg !== undefined) regionsLignes.push(donnee(`Angle de frottement, région ${n}`, 'φ′_k', `phi_reg_${n}`, c.phiDeg, '°'));
      if (c.c !== undefined) regionsLignes.push(donnee(`Cohésion effective, région ${n}`, 'c′_k', `c_reg_${n}`, c.c, 'kPa'));
    } else if (c.cu !== undefined) {
      regionsLignes.push(donnee(`Cohésion non drainée, région ${n}`, 'c_u,k', `cu_reg_${n}`, c.cu, 'kPa'));
    }
    g.contour.forEach((p, j) => {
      regionsLignes.push(donnee(`Région ${n}, sommet ${j + 1}`, 'x', `x_reg_${n}_${j + 1}`, p.x, 'm'));
      regionsLignes.push(donnee(`Région ${n}, sommet ${j + 1}`, 'y', `y_reg_${n}_${j + 1}`, p.y, 'm'));
    });
  });

  // Renforts generaux : absents, aucun groupe.
  const renfortsLignes: LigneDonneeXlsx[] = [];
  (d.renforts ?? []).forEach((g, i) => {
    const n = i + 1;
    renfortsLignes.push(texte(`Type, renfort ${n}`, TYPE_RENFORT[g.type]));
    renfortsLignes.push(donnee(`Tête, abscisse, renfort ${n}`, 'x_0', `x0_ren_${n}`, g.x0, 'm'));
    renfortsLignes.push(donnee(`Tête, cote, renfort ${n}`, 'y_0', `y0_ren_${n}`, g.y0, 'm'));
    renfortsLignes.push(donnee(`Longueur, renfort ${n}`, 'L', `L_ren_${n}`, g.L, 'm'));
    renfortsLignes.push(donnee(`Inclinaison sous l’horizontale, renfort ${n}`, 'α', `incl_ren_${n}`, g.inclinaison, '°'));
    renfortsLignes.push(texte(`Sens, renfort ${n}`, g.sens === 1 ? 'vers les x croissants' : 'vers les x décroissants'));
    renfortsLignes.push(donnee(`Rupture en traction, renfort ${n}`, 'R_t', `Rt_ren_${n}`, g.Rt, 'kN/m'));
    renfortsLignes.push(donnee(`Arrachement par mètre ancré, renfort ${n}`, 'r_po', `rpo_ren_${n}`, g.rpo, 'kN/m par m'));
    if (g.longueurLibre !== undefined) renfortsLignes.push(donnee(`Longueur libre, renfort ${n}`, 'L_libre', `Llibre_ren_${n}`, g.longueurLibre, 'm'));
    if (g.Rtete !== undefined && fini(g.Rtete)) renfortsLignes.push(donnee(`Résistance en tête, renfort ${n}`, 'R_tête', `Rtete_ren_${n}`, g.Rtete, 'kN/m'));
  });

  const hypotheses: LigneDonneeXlsx[] = [];
  if (d.piezo !== null) {
    d.piezo.forEach((p, i) => {
      hypotheses.push(donnee(`Abscisse de la ligne piézométrique, point ${i + 1}`, 'x', `x_nap_${i + 1}`, p.x, 'm'));
      hypotheses.push(donnee(`Cote de la ligne piézométrique, point ${i + 1}`, 'y', `y_nap_${i + 1}`, p.y, 'm'));
    });
  }
  hypotheses.push(texte('Génération', d.generation === '1re' ? '1re génération' : '2e génération'));
  if (d.generation === '1re') {
    hypotheses.push(texte('Approche', d.approche));
    if (d.profilNormatif === 'anb2022') hypotheses.push(texte('Risque', d.risque === 'eleve' ? 'élevé' : d.risque));
    hypotheses.push(
      texte('Profil normatif', d.profilNormatif === 'recommande' ? 'valeurs recommandées' : d.profilNormatif === 'anb2022' ? 'NBN EN 1997-1 ANB:2022' : 'Luxembourg (AN-LU:2020, à vérifier)'),
    );
  } else {
    hypotheses.push(texte('Classe de conséquences', d.cc));
  }
  hypotheses.push(texte('Profil de coefficients', r.profil));
  if (d.methode !== undefined) hypotheses.push(texte('Méthode des tranches', nomMethode(d)));
  if (Fmin !== null) hypotheses.push(donnee('Facteur de sécurité global minimal', 'F_min', 'F_min', Fmin, '-'));

  const charges: LigneDonneeXlsx[] = [];
  d.bandes.forEach((b, i) => {
    const n = i + 1;
    charges.push(donnee(`Abscisse de début, bande ${n}`, 'x_0', `bande_${n}_x0`, b.x0, 'm'));
    charges.push(donnee(`Abscisse de fin, bande ${n}`, 'x_1', `bande_${n}_x1`, b.x1, 'm'));
    charges.push(donnee(`Charge, bande ${n}`, 'q', `bande_${n}_q`, b.q, 'kPa'));
    charges.push(texte(`Nature, bande ${n}`, b.nature === 'G' ? 'permanente' : 'variable'));
  });

  const glissement: LigneDonneeXlsx[] = [];
  if (plan !== null && saisies.plan != null) {
    glissement.push(donnee('Abscisse du départ du plan', 'x_dep', 'x_dep', saisies.plan.depart, 'm'));
    if (saisies.plan.beta === null) glissement.push(texte('Inclinaison du plan', 'recherchée'));
    else glissement.push(donnee('Inclinaison imposée du plan', 'β', 'beta_imp', saisies.plan.beta, '°'));
    if (saisies.eauLibre != null) glissement.push(donnee('Cote de l’eau libre', 'z_eau', 'cote_eau', saisies.eauLibre, 'm'));
  }

  const donnees: GroupeXlsx<LigneDonneeXlsx>[] = [
    { titre: 'Géométrie', lignes: geometrie },
    { titre: 'Matériaux', lignes: materiaux },
    ...(regionsLignes.length > 0 ? [{ titre: 'Matériaux en polygones', lignes: regionsLignes }] : []),
    { titre: 'Hypothèses', lignes: hypotheses },
    ...(charges.length > 0 ? [{ titre: 'Charges', lignes: charges }] : []),
    ...(renfortsLignes.length > 0 ? [{ titre: 'Renforts généraux', lignes: renfortsLignes }] : []),
    ...(glissement.length > 0 ? [{ titre: 'Glissement plan', lignes: glissement }] : []),
  ];

  // --- Calcul : valeurs du noyau, figees ; verifications en formules -----------------------
  const calcul: GroupeXlsx<LigneCalculXlsx>[] = [];
  const verifications: VerificationXlsx[] = [];
  const gReDe = (nom: string): number | undefined => {
    const v = r.coefficients.find((k) => k.nom === nom)?.gRe.valeur;
    return v !== undefined && fini(v) ? v : undefined;
  };
  const cercle = (c: { xc: number; yc: number; R: number }, s: string): LigneCalculXlsx[] =>
    [
      ligne('Centre, abscisse', 'x_c', `x_c_${s}`, c.xc, 'm', 2),
      ligne('Centre, ordonnée', 'y_c', `y_c_${s}`, c.yc, 'm', 2),
      ligne('Rayon', 'R', `R_${s}`, c.R, 'm', 2),
    ].filter((l) => fini(l.valeur));
  // Surface sans cercle (blocs, polyligne) : ses sommets, figes.
  const surface = (c: { xc: number; yc: number; R: number } | null, pl: { x: number; y: number }[] | null, s: string): LigneCalculXlsx[] => {
    if (c !== null) return cercle(c, s);
    return (pl ?? [])
      .flatMap((p, i) => [
        ligne(`Surface polyligne, point ${i + 1}`, 'x', `x_pl_${s}_${i + 1}`, p.x, 'm', 2),
        ligne(`Surface polyligne, point ${i + 1}`, 'y', `y_pl_${s}_${i + 1}`, p.y, 'm', 2),
      ])
      .filter((l) => fini(l.valeur));
  };
  const tranches = (res: ResultatTalus['caracteristique']['resultat'], s: string): LigneCalculXlsx[] =>
    [
      ligne('Moment moteur sur le cercle', 'M_dst', `M_dst_${s}`, res.momentMoteur, 'kN·m/m', 1),
      ligne('Poids du sol des tranches', 'ΣW', `W_tr_${s}`, res.tranches.reduce((a, t) => a + t.W, 0), 'kN/m', 1),
    ].filter((l) => fini(l.valeur));

  /**
   * Verification gamma_R;e / F : la sollicitation et la resistance renvoient aux noms.
   * Sans gamma_R;e ou sans F fini, elle porte sur le taux du noyau, fige. `rang` est celui de
   * la combinaison dans les blocs de Bishop, ou vit la ligne gamma_R;e.
   */
  const verifierTaux = (nom: string, rang: number, gRe: number | undefined, nomF: string, F: number, taux: number, clause: string, nomTaux: string, lignes: LigneCalculXlsx[]): void => {
    if (gRe !== undefined && fini(F)) {
      verifications.push({ nom, sollicitation: `gamma_Re_${rang}`, resistance: nomF, unite: '-', valeurSollicitation: gRe, valeurResistance: F, decimales: 3, clause });
    } else if (fini(taux)) {
      lignes.push(ligne('Taux', 'taux', nomTaux, taux, '-', 3, undefined, clause));
      verifications.push({ nom, sollicitation: nomTaux, resistance: '1', unite: '-', valeurSollicitation: taux, valeurResistance: 1, decimales: 3, clause });
    }
  };

  const clause = CLAUSES[d.generation];
  r.combinaisons.forEach((c, i) => {
    const s = String(i + 1);
    const gRe = gReDe(c.nom);
    const lignes: LigneCalculXlsx[] = [];
    if (fini(c.F)) lignes.push(ligne('Facteur de sécurité F_d', 'F_d', `F_d_${s}`, c.F, '-', 3));
    if (gRe !== undefined) lignes.push(ligne('Coefficient γ_R;e', 'γ_R;e', `gamma_Re_${s}`, gRe, '-', 2));
    verifierTaux(c.nom, i + 1, gRe, `F_d_${s}`, c.F, c.taux, clause, `taux_${s}`, lignes);
    lignes.push(...surface(c.cercle, c.polyligne, s), ...tranches(c.resultat, s));
    // Spencer et Morgenstern-Price : facteur lambda ; renforts generaux coupes : effort retenu et ce qui gouverne.
    if (c.resultat.lambda !== null && fini(c.resultat.lambda)) {
      lignes.push(ligne('Paramètre λ des tranches (Spencer : tan θ ; Morgenstern-Price : λ)', 'λ', `lambda_${s}`, c.resultat.lambda, '-', 3));
    }
    for (const f of c.resultat.renfortsGeneraux) {
      if (fini(f.T)) lignes.push(ligne(`Effort retenu, renfort ${f.indice + 1} : ${GOUVERNE[f.gouverne]}`, 'T', `T_ren_${s}_${f.indice + 1}`, f.T, 'kN/m', 1));
    }
    calcul.push({ titre: `Combinaison ${c.nom}`, lignes });
  });

  const k = r.caracteristique;
  calcul.push({
    titre: 'F caractéristique',
    lignes: [
      ...(fini(k.F) ? [ligne('Facteur de sécurité F', 'F', 'F_k', k.F, '-', 3)] : []),
      ...(r.fellenius !== undefined && fini(r.fellenius) ? [ligne('Facteur de Fellenius', 'F_Fel', 'F_fel', r.fellenius, '-', 3)] : []),
      ...surface(k.cercle, k.polyligne, 'k'),
      ...tranches(k.resultat, 'k'),
    ],
  });

  r.combinaisons.forEach((c, i) => {
    const jeu = r.coefficients.find((x) => x.nom === c.nom);
    if (jeu === undefined) return;
    const lignes: LigneCalculXlsx[] = [];
    for (const [groupe, coefs] of [['actions', jeu.actions], ['sol', jeu.sol]] as const) {
      for (const [cle, co] of Object.entries(coefs) as [string, { valeur: number; source: string }][]) {
        if (!fini(co.valeur)) continue;
        const def = COEFFICIENTS[cle] ?? { nom: `v_${cle}`, symbole: cle, grandeur: groupe === 'actions' ? 'Action' : 'Sol' };
        lignes.push(ligne(def.grandeur, def.symbole, `${def.nom}_${i + 1}`, co.valeur, '-', Math.max(2, decimalesDe(co.valeur)), undefined, court(co.source)));
      }
    }
    // gamma_R;e figure deja dans le bloc de la combinaison.
    if (lignes.length > 0) calcul.push({ titre: `Coefficients partiels, ${c.nom}`, lignes });
  });

  // --- F global (methode classique) : F_min / F --------------------------------------------
  if (global !== null && fini(global.F)) {
    verifications.push({
      nom: 'Coefficient de sécurité global (méthode classique)',
      sollicitation: 'F_min',
      resistance: 'F_k',
      unite: '-',
      valeurSollicitation: global.Fmin,
      valeurResistance: global.F,
      decimales: 3,
      clause: CLAUSE_GLOBAL,
    });
  }

  // --- Glissement plan : valeurs du noyau figees, F = R / T en formule ----------------------
  if (plan !== null) {
    const bloc = (p: ResultatPlan, s: string, complet: boolean): LigneCalculXlsx[] => {
      const lignes = [
        ligne('Inclinaison du plan', 'β', `beta_p_${s}`, p.beta, '°', 2),
        ...(complet
          ? [
              ligne('Longueur du plan', 'L', `L_p_${s}`, p.L, 'm', 2),
              ligne('Poids du sol', 'W', `W_p_${s}`, p.W, 'kN/m', 1),
              ligne('Poids de l’eau libre', 'W_eau', `W_eau_p_${s}`, p.Weau, 'kN/m', 1),
              ligne('Charges permanentes en bande', 'G', `G_p_${s}`, p.G, 'kN/m', 1),
              ligne('Charges variables en bande', 'Q', `Q_p_${s}`, p.Q, 'kN/m', 1),
              ligne('Poussée de l’eau libre', 'H_eau', `H_eau_p_${s}`, p.Heau, 'kN/m', 1),
              ligne('Pression interstitielle sur le plan', 'U', `U_p_${s}`, p.U, 'kN/m', 1),
            ]
          : []),
        ligne('Effort normal effectif', 'N', `N_p_${s}`, p.N, 'kN/m', 1),
        ligne('Effort moteur', 'T', `T_p_${s}`, p.T, 'kN/m', 1),
        ligne('Résistance le long du plan', 'R', `R_p_${s}`, p.R, 'kN/m', 1),
      ].filter((l) => fini(l.valeur));
      // L'effort moteur du noyau est strictement positif : F = R / T est toujours defini.
      lignes.push(ligne('Facteur de sécurité du plan', 'F_p', `F_p_${s}`, p.F, '-', 3, `R_p_${s}/T_p_${s}`, CLAUSE_PLAN));
      return lignes;
    };
    calcul.push({ titre: 'Glissement plan, caractéristique', lignes: bloc(plan.caracteristique, 'k', true) });
    plan.combinaisons.forEach((c, i) => {
      const lignes = bloc(c.resultat, String(i + 1), false);
      verifierTaux(`Glissement plan, ${c.nom}`, i + 1, gReDe(c.nom), `F_p_${i + 1}`, c.F, c.taux, CLAUSE_PLAN, `taux_p_${i + 1}`, lignes);
      calcul.push({ titre: `Glissement plan, ${c.nom}`, lignes });
    });
    if (plan.global !== null && fini(plan.global.F)) {
      verifications.push({
        nom: 'Glissement plan, coefficient de sécurité global',
        sollicitation: 'F_min',
        resistance: 'F_p_k',
        unite: '-',
        valeurSollicitation: plan.global.Fmin,
        valeurResistance: plan.global.F,
        decimales: 3,
        clause: CLAUSE_GLOBAL,
      });
    }
  }

  // --- Hauteur critique : dichotomie du noyau, valeurs figees -------------------------------
  const h = r.hauteurCritique ?? null;
  if (h !== null && !('erreur' in h)) {
    calcul.push({
      titre: 'Hauteur critique',
      lignes: [
        ligne('Hauteur du talus saisi', 'H_0', 'H_0', h.H0, 'm', 2),
        ligne('Facteur de sécurité du talus saisi', 'F_0', 'F_0', h.F0, '-', 3),
        ligne('Facteur visé', 'F_cible', 'F_cible', h.Fcible, '-', 2),
        ligne('Hauteur critique', 'H_c', 'H_c', h.Hc, 'm', 2),
      ].filter((l) => fini(l.valeur)),
    });
  }

  return { cartouche, donnees, calcul: calcul.filter((g) => g.lignes.length > 0), verifications };
}
