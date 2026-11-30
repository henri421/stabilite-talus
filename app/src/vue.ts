/**
 * Rendu HTML des verdicts, volets, tranches et blocs du resultat. PUR : aucun calcul ici, sauf les
 * presentations (angles en degres, largeurs de jauge bornees). Tout vient du resultat du noyau
 * (`form.ts`) ou de la saisie lue (`Calcul`).
 */

import { type BlocResultat, echapper, nombreAffiche, notationHtml, tauxAffiche } from 'aedificium-ui';
import { choixDeMethode, type Calcul, type Resultat } from './form';
import { phrase, ponctuer, textes } from './textes';

type Combinaison = Resultat['combinaisons'][number];
type Tranche = Combinaison['resultat']['tranches'][number];
interface Coefficient {
  valeur: number;
  source: string;
}

/** Nombre affiche ; une valeur non finie ne sort jamais en clair. */
const aff = (v: number, d = 1): string => (Number.isFinite(v) ? nombreAffiche(v, d) : textes().vue.nonCalculable);
const taux = (v: number): string => (Number.isFinite(v) ? tauxAffiche(v) : textes().vue.nonCalculable);
const sym = (s: string): string => notationHtml(s);
/** Texte du noyau ou de la saisie, traduit au besoin, echappe pour le HTML. */
const texte = (s: string): string => echapper(phrase(s));

/** Largeur de jauge, bornee a 100 ; 100 pour un taux infini, 0 pour NaN. */
function largeur(t: number): string {
  if (Number.isNaN(t)) return '0';
  if (!Number.isFinite(t)) return t > 0 ? '100' : '0';
  return String(Math.min(100, Math.max(0, Math.round(t * 1000) / 10)));
}

/** Angle de la base, en degres (presentation seule). */
const degres = (rad: number): number => (rad * 180) / Math.PI;

/** Entrees d'un objet de coefficients, sans type d'index. */
const entrees = (o: object): [string, Coefficient][] => Object.entries(o) as [string, Coefficient][];

/** Coefficient gamma_R;e d'une combinaison, ou undefined si le noyau ne le rend pas. */
function gammaRe(r: Resultat, nom: string): number | undefined {
  return r.coefficients.find((c) => c.nom === nom)?.gRe.valeur;
}

/** Clause de la carte : 1re ou 2e generation. */
const clause = (r: Resultat): string => (r.generation === '2e' ? textes().vue.clauses.generation2 : textes().vue.clauses.generation1);

/** Carte d'une combinaison : F_d, taux, cercle, gouvernante. Un taux au-dela de 1 est marque. */
function carteCombinaison(r: Resultat, c: Combinaison): string {
  const t = textes().vue;
  const g = gammaRe(r, c.nom);
  const gouv = c.nom === r.gouvernant ? ` <span class="gouvernant">${t.gouvernant}</span>` : '';
  const depasse = !(c.taux <= 1);
  const ref = g === undefined ? '' : `γ<sub>R;e</sub> = ${aff(g, 2)}, `;
  const detail = `F<sub>d</sub> = ${aff(c.F, 3)} ; ${ref}${decrireSurface(c.cercle, c.polyligne)}`;
  return (
    `<div class="verdict${depasse ? ' depasse' : ''}" data-verification="${echapper(c.nom)}">` +
    `<h3>${texte(c.nom)}${gouv} <span class="clause">${clause(r)}</span></h3>` +
    `<div class="jauge"><i style="width:${largeur(c.taux)}%"></i></div>` +
    `<span class="taux">${taux(c.taux)}</span>` +
    `<p>${ponctuer(detail)}</p></div>`
  );
}

/** Carte du F caracteristique : sans seuil, jauge et Fmin ; a titre indicatif. */
function carteCaracteristique(r: Resultat): string {
  const t = textes().vue;
  const k = r.caracteristique;
  const g = r.global;
  const cercle = decrireSurface(k.cercle, k.polyligne);
  const titre =
    `<h3>${t.caracteristique.titre} <span class="clause">${t.caracteristique.clause}</span></h3>`;
  if (g === null) {
    const detail = `F = ${aff(k.F, 3)}, ${cercle}`;
    return (
      `<div class="verdict constat" data-verification="caracteristique">` +
      titre +
      `<p>${ponctuer(detail)}</p>` +
      ligneFellenius(r) +
      ligneHauteurCritique(r) +
      `<p class="note">${t.caracteristique.note}</p></div>`
    );
  }
  const depasse = !(g.taux <= 1);
  const detail = `F = ${aff(g.F, 3)} ${depasse ? "&lt;" : "≥"} Fmin = ${aff(g.Fmin, 2)}, ${cercle}`;
  return (
    `<div class="verdict${depasse ? ' depasse' : ''}" data-verification="caracteristique">` +
    titre +
    `<p>${ponctuer(detail)}</p>` +
    ligneFellenius(r) +
    ligneHauteurCritique(r) +
    `<div class="jauge"><i style="width:${largeur(g.taux)}%"></i></div>` +
    `<span class="taux">${taux(g.taux)}</span></div>`
  );
}

type PlanCombinaison = NonNullable<Resultat['plan']>['combinaisons'][number];

/** Carte d'une combinaison du glissement plan : F, taux, plan retenu. */
function cartePlanCombinaison(c: PlanCombinaison): string {
  const t = textes().vue;
  const res = c.resultat;
  const depasse = !(c.taux <= 1);
  const detail =
    `F = ${aff(c.F, 3)} ; ${t.plan.beta(aff(res.beta, 2))}, ` +
    `${t.plan.trace(aff(res.depart.x, 2), aff(res.depart.y, 2), aff(res.sortie.x, 2), aff(res.sortie.y, 2))}`;
  return (
    `<div class="verdict${depasse ? ' depasse' : ''}" data-verification="plan-${echapper(c.nom)}">` +
    `<h3>${texte(c.nom)} <span class="clause">${t.plan.clause}</span></h3>` +
    `<div class="jauge"><i style="width:${largeur(c.taux)}%"></i></div>` +
    `<span class="taux">${taux(c.taux)}</span>` +
    `<p>${ponctuer(detail)}</p></div>`
  );
}

/** Carte du plan caracteristique : sans seuil, ou avec la jauge du Fmin quand il est saisi. */
function cartePlanCaracteristique(r: Resultat): string {
  const t = textes().vue;
  const p = r.plan;
  if (p === null) return '';
  const k = p.caracteristique;
  const g = p.global;
  const cercle = `${t.plan.beta(aff(k.beta, 2))}, ${t.plan.longueur(aff(k.L, 2))}`;
  const titre =
    `<h3>${t.plan.caracteristique} <span class="clause">${t.plan.clauseCaracteristique}</span></h3>`;
  if (g === null) {
    const detail = `F = ${aff(k.F, 3)}, ${cercle}`;
    return (
      `<div class="verdict constat" data-verification="plan-caracteristique">` +
      titre +
      `<p>${ponctuer(detail)}</p></div>`
    );
  }
  const depasse = !(g.taux <= 1);
  const detail = `F = ${aff(g.F, 3)} ${depasse ? "&lt;" : "≥"} Fmin = ${aff(g.Fmin, 2)}, ${cercle}`;
  return (
    `<div class="verdict${depasse ? ' depasse' : ''}" data-verification="plan-caracteristique">` +
    titre +
    `<p>${ponctuer(detail)}</p>` +
    `<div class="jauge"><i style="width:${largeur(g.taux)}%"></i></div>` +
    `<span class="taux">${taux(g.taux)}</span></div>`
  );
}

/** Ligne du F de Fellenius, compare au F de Bishop du meme cercle, dans la carte caracteristique. */
function ligneFellenius(r: Resultat): string {
  if (!Number.isFinite(r.fellenius)) return '';
  const t = textes().vue.fellenius;
  return `<p class="fellenius">${t.titre} <span class="clause">${t.clause}</span> : ${ponctuer(t.detail(aff(r.fellenius, 3), aff(r.caracteristique.F, 3)))}</p>`;
}

/** Hauteur critique des talus semblables, si elle est demandee. */
export function ligneHauteurCritique(r: Resultat): string {
  const h = r.hauteurCritique;
  if (h === null) return '';
  const t = textes().vue.hauteurCritique;
  const corps = 'erreur' in h ? `${t.erreur} : ${sym(phrase(h.erreur))}` : t.detail(aff(h.Hc, 2), aff(h.H0, 2), aff(h.Fcible, 2));
  return `<p class="hauteur-critique" data-role="hauteur-critique">${t.titre} <span class="clause">${t.clause}</span> : ${ponctuer(corps)}</p>`;
}

/** Verdicts : stabilite, glissement plan s'il est active, puis le groupe indicatif. */
export function verdictsHtml(r: Resultat): string {
  const t = textes().vue;
  const cartes = r.combinaisons.map((c) => carteCombinaison(r, c)).join('');
  const alertes = r.alertes.map((a) => `<p class="alerte">${sym(phrase(a))}</p>`).join('');
  const plan =
    r.plan === null
      ? ''
      : `<section class="groupe-verdicts" data-groupe="plan"><h2>${t.plan.titre}</h2>` +
        `${r.plan.combinaisons.map(cartePlanCombinaison).join('')}${cartePlanCaracteristique(r)}</section>`;
  return ponctuer(
    `<section class="groupe-verdicts" data-groupe="stabilite"><h2>${texte(r.profil)}</h2>` +
      `${cartes}<p class="note">${t.noteTaux}</p>${alertes}</section>` +
      plan +
      `<section class="groupe-verdicts" data-groupe="indicatif"><h2>${t.groupes.indicatif}</h2>` +
      `${carteCaracteristique(r)}</section>`,
  );
}

/** Symbole d'un coefficient partiel, en HTML ; une cle inconnue s'affiche telle quelle. */
const SYM_COEF: Record<string, string> = {
  gG_dst: 'γ<sub>G,dst</sub>',
  gG_stb: 'γ<sub>G,stb</sub>',
  gQ_dst: 'γ<sub>Q,dst</sub>',
  gQ_stb: 'γ<sub>Q,stb</sub>',
  gPhi: 'γ<sub>φ′</sub>',
  gC: 'γ<sub>c′</sub>',
  gCu: 'γ<sub>cu</sub>',
  gRe: 'γ<sub>R;e</sub>',
};

/** Coefficients partiels de chaque combinaison, avec leur source, sans calcul. */
function coefficientsHtml(r: Resultat): string {
  const t = textes().vue;
  const lignes = r.coefficients
    .flatMap((c) => {
      const groupes: [string, object][] = [
        [t.groupesCoef.actions, c.actions],
        [t.groupesCoef.sol, c.sol],
        [t.groupesCoef.resistance, { gRe: c.gRe }],
      ];
      return groupes.flatMap(([groupe, coefs]) =>
        entrees(coefs).map(
          ([k, co]) =>
            `<tr><td>${texte(c.nom)}, ${t.modes[c.mode]}</td><td>${groupe}</td>` +
            `<td>${SYM_COEF[k] ?? echapper(k)}</td><td class="n">${aff(co.valeur, 2)}</td>` +
            `<td>${texte(co.source)}</td></tr>`,
        ),
      );
    })
    .join('');
  const c = t.colonnes;
  return (
    `<details class="deriv"><summary>${t.volets.coefficients}</summary><div class="defile"><table><thead><tr>` +
    `<th>${c.combinaison}</th><th>${c.groupe}</th><th>${c.coefficient}</th><th class="n">${c.valeur}</th><th>${c.source}</th>` +
    `</tr></thead><tbody>${lignes}</tbody></table></div></details>`
  );
}

/** Volets : coefficients partiels avec leur source, puis les hypotheses de calcul. */
export function voletsHtml(r: Resultat): string {
  const t = textes().vue;
  return ponctuer(
    coefficientsHtml(r) +
      `<details class="deriv"><summary>${t.volets.hypotheses}</summary>` +
      `<div><ul>${t.hypotheses.map((h) => `<li>${h}</li>`).join('')}</ul></div></details>`,
  );
}

/** Tableau des tranches du cercle de la vue : 'caracteristique' ou le nom d'une combinaison. */
export function tranchesHtml(r: Resultat, vue: string): string {
  const t = textes().vue.tranches;
  const res =
    vue === 'caracteristique' ? r.caracteristique.resultat : r.combinaisons.find((c) => c.nom === vue)?.resultat;
  if (!res) return '';
  const nom = vue === 'caracteristique' ? textes().vue.caracteristique.titre : phrase(vue);
  const lignes = res.tranches
    .map((tr: Tranche) => {
      const q = tr.Q > 0 && !tr.qRetenue ? ` (${t.nonRetenue})` : '';
      return (
        `<tr data-tranche><td class="n">${aff(tr.x, 2)}</td><td class="n">${aff(tr.b, 2)}</td>` +
        `<td class="n">${aff(tr.W, 1)}</td><td class="n">${aff(tr.G, 1)}</td><td class="n">${aff(tr.Q, 1)}${q}</td>` +
        `<td class="n">${aff(tr.u, 1)}</td><td class="n">${aff(degres(tr.alpha), 1)}</td>` +
        `<td>${echapper(tr.materiau)}</td><td class="n">${aff(tr.mAlpha, 3)}</td></tr>`
      );
    })
    .join('');
  const c = t.colonnes;
  return (
    `<details class="deriv"><summary>${t.titre(nom, res.tranches.length)}</summary><div class="defile"><table><thead><tr>` +
    `<th class="n">${c.x}</th><th class="n">${c.b}</th><th class="n">${c.W}</th><th class="n">${c.G}</th>` +
    `<th class="n">${c.Q}</th><th class="n">${c.u}</th><th class="n">${c.alpha}</th><th>${c.materiau}</th>` +
    `<th class="n">${c.mAlpha}</th></tr></thead><tbody>${lignes}</tbody></table></div></details>`
  );
}

/** Force d'un renfort general coupe, telle que le noyau la rend. */
type ForceRenfort = Resultat['caracteristique']['resultat']['renfortsGeneraux'][number];

/** Gouvernant d'un renfort : cle des textes (`renforts.gouverne`). */
const CLE_GOUVERNE: Record<ForceRenfort['gouverne'], 'rupture' | 'stable' | 'tete'> = {
  rupture: 'rupture',
  'arrachement-stable': 'stable',
  'arrachement-tete': 'tete',
};

/** Une ligne par renfort de la saisie : force retenue et ce qui gouverne ; null si la surface ne le coupe pas. */
export function lignesRenforts(
  calcul: Calcul,
  forces: ForceRenfort[],
): { rang: number; nom: string; type: string; T: number | null; gouverne: string | null }[] {
  const t = textes().renforts;
  return (calcul.donnees.renforts ?? []).map((g, k) => {
    const f = forces.find((x) => x.indice === k);
    return {
      rang: k + 1,
      nom: t.renfort(k + 1),
      type: t.types[g.type],
      T: f === undefined ? null : f.T,
      gouverne: f === undefined ? null : t.gouverne[CLE_GOUVERNE[f.gouverne]],
    };
  });
}

/** Tableau des renforts de la vue : 'caracteristique' ou le nom d'une combinaison ; vide sans renfort. */
export function renfortsHtml(calcul: Calcul, r: Resultat, vue: string): string {
  if ((calcul.donnees.renforts ?? []).length === 0) return '';
  const res = vue === 'caracteristique' ? r.caracteristique.resultat : r.combinaisons.find((c) => c.nom === vue)?.resultat;
  if (!res) return '';
  const t = textes().renforts;
  const lignes = lignesRenforts(calcul, res.renfortsGeneraux)
    .map(
      (l) =>
        `<tr><td>${echapper(l.nom)}</td><td>${echapper(l.type)}</td><td class="n">${l.T === null ? '' : aff(l.T, 1)}</td>` +
        `<td>${echapper(l.gouverne ?? t.nonCoupe)}</td></tr>`,
    )
    .join('');
  const nom = vue === 'caracteristique' ? textes().vue.caracteristique.titre : phrase(vue);
  const c = t.colonnes;
  return (
    `<details class="deriv"><summary>${t.titre(nom)}</summary><div class="defile"><table><thead><tr>` +
    `<th>${c.renfort}</th><th>${c.type}</th><th class="n">${c.T}</th><th>${c.gouverne}</th></tr></thead>` +
    `<tbody>${lignes}</tbody></table></div></details>`
  );
}

/** Blocs de la note : les renforts de la vue caracteristique puis de la combinaison gouvernante ; vide sans renfort. */
export function blocsRenforts(calcul: Calcul, r: Resultat): BlocResultat[] {
  if ((calcul.donnees.renforts ?? []).length === 0) return [];
  const t = textes().renforts;
  const gouvernante = r.combinaisons.find((c) => c.nom === r.gouvernant);
  const vues: [string, ForceRenfort[]][] = [[textes().vue.caracteristique.titre, r.caracteristique.resultat.renfortsGeneraux]];
  if (gouvernante !== undefined) vues.push([phrase(gouvernante.nom), gouvernante.resultat.renfortsGeneraux]);
  return vues.map(([nom, forces]) => ({
    titre: t.titre(nom),
    lignes: lignesRenforts(calcul, forces).map((l) => ({
      symbole: `R${l.rang}`,
      libelle: `${l.nom}, ${l.type}`,
      valeur: l.T === null ? t.nonCoupe : `${aff(l.T, 1)} kN/m, ${l.gouverne ?? ''}`,
    })),
    note: null,
  }));
}

/** Donnees d'entree : profil, couches, nappe, bandes, cercle ou cote limite, puis les choix normatifs. */
export function blocEntrees(calcul: Calcul): BlocResultat {
  const t = textes().entrees;
  const S = t.symboles;
  const d = calcul.donnees;
  const lignes: { symbole: string; libelle: string; valeur: string }[] = [];
  const ligne = (symbole: string, libelle: string, valeur: string): void => {
    lignes.push({ symbole, libelle, valeur });
  };

  const pts = d.profil;
  if (pts.length > 0) {
    ligne(
      S.profil,
      t.profil,
      `${t.points(pts.length)}, ${t.plage(aff(pts[0].x, 2), aff(pts[pts.length - 1].x, 2))}`,
    );
  }

  d.couches.forEach((c, i) => {
    const comp =
      c.drainage === 'draine'
        ? `${t.drainee}, φ′k = ${aff(c.phiDeg ?? Number.NaN)} °, c′k = ${aff(c.c ?? Number.NaN)} kPa`
        : `${t.nonDrainee}, c_u,k = ${aff(c.cu ?? Number.NaN)} kPa`;
    ligne(
      `${S.couche} ${i + 1}`,
      t.couche(c.nom),
      `${comp}, base ${aff(c.base, 2)} m, γ = ${aff(c.gamma, 2)} kN/m³, γsat = ${aff(c.gammaSat, 2)} kN/m³`,
    );
  });

  // Renforts generaux (B5d) : une ligne par renfort, type, tete, longueur, inclinaison, sens, resistances.
  (d.renforts ?? []).forEach((g, i) => {
    const r = textes().renforts;
    const sens = g.sens === 1 ? textes().page.sensDroite : textes().page.sensGauche;
    const libre = g.longueurLibre === undefined ? '' : ` · ${r.libre} = ${aff(g.longueurLibre, 2)} m`;
    const tete = g.Rtete === undefined ? '' : ` · ${r.rtete} = ${aff(g.Rtete, 1)} kN/m`;
    ligne(
      `${S.renfort} ${i + 1}`,
      r.renfort(i + 1),
      `${r.types[g.type]} · ${r.tete} (${aff(g.x0, 2)} ; ${aff(g.y0, 2)}) m · L = ${aff(g.L, 2)} m · ${aff(g.inclinaison, 1)} ° · ${sens} · R_t = ${aff(g.Rt, 1)} kN/m · r_po = ${aff(g.rpo, 1)} kN/m/m${libre}${tete}`,
    );
  });

  // Polygones de materiau (B5c) : une ligne par region, sans cote de base (le contour la donne).
  (d.regions ?? []).forEach((g, i) => {
    const c = g.couche;
    const comp =
      c.drainage === 'draine'
        ? `${t.drainee}, φ′k = ${aff(c.phiDeg ?? Number.NaN)} °, c′k = ${aff(c.c ?? Number.NaN)} kPa`
        : `${t.nonDrainee}, c_u,k = ${aff(c.cu ?? Number.NaN)} kPa`;
    ligne(
      `${S.region} ${i + 1}`,
      t.region(c.nom),
      `${comp}, γ = ${aff(c.gamma, 2)} kN/m³, γsat = ${aff(c.gammaSat, 2)} kN/m³, ${t.points(g.contour.length)}`,
    );
  });

  if (d.piezo !== null) {
    ligne(S.nappe, t.nappe, `${t.points(d.piezo.length)}, ${t.poidsEau}`);
  }

  d.bandes.forEach((b, i) => {
    ligne(
      `${S.bande} ${i + 1}`,
      t.bande,
      `${t.plage(aff(b.x0, 2), aff(b.x1, 2))}, q = ${aff(b.q)} kPa, ${t.nature[b.nature]}`,
    );
  });

  if (d.cercle !== null) {
    ligne(S.cercle, t.cercleImpose, textes().vue.cercle(aff(d.cercle.xc, 2), aff(d.cercle.yc, 2), aff(d.cercle.R, 2)));
  } else if (d.surface !== undefined) {
    ligne(S.surface, t.surface, decrireSaisie(d.surface));
  } else {
    ligne(S.coteLimite, t.coteLimite, d.coteLimite === undefined ? t.aucune : `${aff(d.coteLimite, 2)} m`);
  }
  ligne(S.methode, t.methode, t.methodes[choixDeMethode(d)]);

  ligne(t.symboleGeneration, t.generation, t.generations[d.generation]);
  if (d.generation === '1re') {
    const anb = d.profilNormatif === 'anb2022';
    ligne(S.approche, t.approche, anb ? `${d.approche}, ${t.approcheImposee}` : d.approche);
    if (anb) ligne(S.risque, t.risque, t.risques[d.risque]);
    ligne(S.profilNormatif, t.profilNormatif, t.profils[d.profilNormatif]);
  } else {
    ligne(S.classe, t.classe, d.cc);
  }

  return { titre: t.titre, lignes, note: null };
}

/** Surface saisie, en une ligne : plages et segments, ou nombre de sommets de la polyligne. */
function decrireSaisie(s: NonNullable<Calcul['donnees']['surface']>): string {
  const t = textes().entrees.surfaces;
  const plage = (r: [number, number]): string => `${aff(r[0], 2)} ; ${aff(r[1], 2)}`;
  if (s.type === 'polyligne') return t.polyligne(s.points.length);
  if (s.type === 'blocs') return t.blocs(s.segments, plage(s.xEntree), plage(s.xSortie));
  return t.entreeSortie(plage(s.xEntree), plage(s.xSortie));
}

/** Surface critique, en une ligne : centre et rayon du cercle, ou nombre de sommets de la polyligne. */
function decrireSurface(cercle: { xc: number; yc: number; R: number } | null, polyligne: { x: number; y: number }[] | null): string {
  const t = textes().vue;
  if (cercle !== null) return t.cercle(aff(cercle.xc, 2), aff(cercle.yc, 2), aff(cercle.R, 1));
  return polyligne === null ? '' : t.polyligne(polyligne.length);
}

/** Lignes du tableau de resultats pour la surface : centre et rayon, ou nombre de sommets. */
function lignesSurface(
  cercle: { xc: number; yc: number; R: number } | null,
  polyligne: { x: number; y: number }[] | null
): { symbole: string; libelle: string; valeur: string }[] {
  if (cercle !== null) return lignesCercle(cercle);
  if (polyligne === null) return [];
  return [{ symbole: textes().entrees.symboles.surface, libelle: textes().entrees.surface, valeur: textes().vue.polyligne(polyligne.length) }];
}

/** Lignes de centre et de rayon d'un cercle. */
function lignesCercle(cer: { xc: number; yc: number; R: number }): { symbole: string; libelle: string; valeur: string }[] {
  const t = textes().resultats;
  return [
    { symbole: 'x_c', libelle: t.abscisse, valeur: `${aff(cer.xc, 2)} m` },
    { symbole: 'y_c', libelle: t.ordonnee, valeur: `${aff(cer.yc, 2)} m` },
    { symbole: 'R', libelle: t.rayon, valeur: `${aff(cer.R, 2)} m` },
  ];
}

/** Resultats : synthese, une section par combinaison, puis le F caracteristique. */
export function blocsResultat(r: Resultat): BlocResultat[] {
  const t = textes().resultats;
  const synthese: BlocResultat = {
    titre: t.titre,
    lignes: [
      { symbole: t.symboles.tauxMax, libelle: t.tauxMax, valeur: taux(r.tauxMax) },
      { symbole: t.symboles.gouvernant, libelle: t.gouvernant, valeur: phrase(r.gouvernant) },
    ],
    note: null,
  };
  const combinaisons: BlocResultat[] = r.combinaisons.map((c) => {
    const g = gammaRe(r, c.nom);
    return {
      titre: phrase(c.nom),
      lignes: [
        { symbole: 'F_d', libelle: t.F, valeur: aff(c.F, 3) },
        ...(g === undefined ? [] : [{ symbole: 'γ_R;e', libelle: t.gammaRe, valeur: aff(g, 2) }]),
        { symbole: t.symboles.taux, libelle: t.taux, valeur: taux(c.taux) },
        ...lignesSurface(c.cercle, c.polyligne),
      ],
      note: null,
    };
  });
  const caracteristique: BlocResultat = {
    titre: textes().vue.caracteristique.titre,
    lignes: [
      { symbole: 'F', libelle: t.F, valeur: aff(r.caracteristique.F, 3) },
      ...lignesSurface(r.caracteristique.cercle, r.caracteristique.polyligne),
    ],
    note: null,
  };
  return [synthese, ...combinaisons, caracteristique];
}

export function messageDErreur(e: unknown): string {
  return phrase(e instanceof Error ? e.message : String(e));
}
