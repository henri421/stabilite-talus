/**
 * Contenu de la note de calcul commune (`noteDeCalculHtml` d'aedificium-ui). PUR : aucun calcul.
 *
 * Les lignes d'entree et les blocs de resultat viennent de `vue.ts` (`blocEntrees`, `blocsResultat`).
 * Les verifications sont les taux du noyau, une par combinaison de stabilite ; le F caracteristique,
 * indicatif, n'y figure pas. Pas de verdict global : la note dit la verification determinante.
 */

import { avertissement2eGeneration, avertissementAnnexeLu, type ElementNote, type LigneResultat, type NoteDeCalcul, type VerificationNote, nombreAffiche } from 'aedificium-ui';
import { choixDeMethode, type Calcul, type Resultat } from './form';
import { coupe, vueGouvernante } from './dessin';
import { phrase, ponctuer, textes } from './textes';
import { blocEntrees, blocsRenforts, blocsResultat } from './vue';
import { VERSION_OUTIL } from './version';

type Section = 'geometrie' | 'materiaux' | 'hypotheses' | 'charges';

interface Coefficient {
  valeur: number;
  source: string;
}

/** Normes affichees dans le cartouche (non traduites). */
const NORME_1RE = 'EN 1997-1:2004';
const NORME_1RE_ANB = 'EN 1997-1:2004, NBN EN 1997-1 ANB:2022';
const NORME_1RE_LU = 'EN 1997-1:2004, ILNAS-EN 1997-1/AN-LU:2020';
const NORMES_2E = 'EN 1997-1:2024, EN 1997-3:2025, EN 1990:2023';

/** Symboles des coefficients rendus par le noyau ; une cle inconnue s'affiche telle quelle. */
const SYM_COEF: Record<string, string> = {
  gG_dst: 'γG,dst',
  gG_stb: 'γG,stb',
  gQ_dst: 'γQ,dst',
  gQ_stb: 'γQ,stb',
  gPhi: 'γφ′',
  gC: 'γc′',
  gCu: 'γcu',
  gRe: 'γR;e',
};

const bloc = (titre: string, lignes: LigneResultat[], note: string | null = null): ElementNote => ({
  type: 'bloc',
  bloc: { titre, lignes, note },
});

/** Section d'une ligne d'entree : la geometrie, les couches, les surcharges, sinon les choix (nappe compris). */
function sectionDe(symbole: string): Section {
  const s = textes().entrees.symboles;
  if (symbole === s.profil || symbole === s.cercle || symbole === s.surface || symbole === s.coteLimite) return 'geometrie';
  if (symbole.startsWith(`${s.couche} `) || symbole.startsWith(`${s.region} `) || symbole.startsWith(`${s.renfort} `)) return 'materiaux';
  if (symbole.startsWith(`${s.bande} `)) return 'charges';
  return 'hypotheses';
}

export function normeDe(calcul: Calcul, r: Resultat): string {
  if (r.generation === '2e') return NORMES_2E;
  if (calcul.donnees.profilNormatif === 'lu') return NORME_1RE_LU;
  return calcul.donnees.profilNormatif === 'anb2022' ? NORME_1RE_ANB : NORME_1RE;
}

/**
 * Une verification par combinaison (Bishop), le F global s'il est saisi, puis les memes
 * pour le glissement plan s'il est active (ses noms contiennent « plan »).
 */
function verificationsDe(r: Resultat): VerificationNote[] {
  const t = textes().note;
  const clauses = t.clauses;
  const clause = r.generation === '2e' ? clauses.generation2 : clauses.generation1;
  const combinaisons: VerificationNote[] = r.combinaisons.map((c) => ({
    nom: phrase(c.nom),
    clause,
    taux: c.taux,
    ok: c.taux <= 1,
  }));
  const global: VerificationNote[] =
    r.global === null ? [] : [{ nom: t.global.nom, clause: t.global.clause, taux: r.global.taux, ok: r.global.conforme }];
  const plan: VerificationNote[] =
    r.plan === null
      ? []
      : r.plan.combinaisons.map((c) => ({
          nom: t.plan.nom(phrase(c.nom)),
          clause: t.plan.clause,
          taux: c.taux,
          ok: c.conforme,
        }));
  const planGlobal: VerificationNote[] =
    r.plan?.global == null
      ? []
      : [{ nom: t.plan.global.nom, clause: t.plan.global.clause, taux: r.plan.global.taux, ok: r.plan.global.conforme }];
  return [...combinaisons, ...global, ...plan, ...planGlobal];
}

/** Coefficients partiels de chaque combinaison, avec leur source, en blocs de la section calculs. */
function blocsCoefficients(r: Resultat): ElementNote[] {
  const t = textes();
  const groupes = t.vue.groupesCoef;
  return r.coefficients.map((c) => {
    const jeux: [string, object][] = [
      [groupes.actions, c.actions],
      [groupes.sol, c.sol],
      [groupes.resistance, { gRe: c.gRe }],
    ];
    const lignes: LigneResultat[] = jeux.flatMap(([groupe, coefs]) =>
      Object.entries(coefs).map(([k, co]: [string, Coefficient]) => ({
        symbole: SYM_COEF[k] ?? k,
        libelle: ponctuer(`${groupe} : ${phrase(co.source)}`),
        valeur: Number.isFinite(co.valeur) ? nombreAffiche(co.valeur, 2) : t.vue.nonCalculable,
      })),
    );
    return bloc(ponctuer(`${t.note.coefficients}, ${phrase(c.nom)}`), lignes, t.vue.modes[c.mode]);
  });
}

/**
 * Les hypotheses de la note : la premiere decrit Bishop ; elle est remplacee par celle de la methode retenue.
 */
function hypothesesDe(calcul: Calcul, hypotheses: string[]): string[] {
  const choix = choixDeMethode(calcul.donnees);
  if (choix === 'bishop') return hypotheses;
  return [textes().note.methodesHypothese[choix], ...hypotheses.slice(1)];
}

/** Facteur lambda par combinaison, pour Spencer et Morgenstern-Price seulement (lambda null sinon). */
function blocLambda(r: Resultat): ElementNote[] {
  if (r.caracteristique.resultat.lambda === null) return [];
  const t = textes().note.lambda;
  const lignes: LigneResultat[] = r.combinaisons.map((c) => ({
    symbole: 'λ',
    libelle: ponctuer(phrase(c.nom)),
    valeur: c.resultat.lambda === null ? textes().vue.nonCalculable : nombreAffiche(c.resultat.lambda, 4),
  }));
  return [bloc(ponctuer(t.titre), lignes, t.libelle)];
}

/** Note du calcul courant, sans verdict global. */
export function noteDuCalcul(
  calcul: Calcul,
  r: Resultat,
  cartouche: { projet: string; element: string; date: string },
): NoteDeCalcul {
  const t = textes();
  const n = t.note;
  const titre = t.entrees.titre;

  const entrees = blocEntrees(calcul);
  const lignes = (s: Section): LigneResultat[] => entrees.lignes.filter((l) => sectionDe(l.symbole) === s);

  const charges = lignes('charges');
  // Resultats : le premier bloc (synthese) reste a l'ecran ; la note donne un bloc par combinaison et le F caracteristique.
  const [, ...detail] = blocsResultat(r);

  return {
    cartouche: {
      version: VERSION_OUTIL,
      projet: cartouche.projet,
      element: cartouche.element.trim() === '' ? n.element : cartouche.element,
      date: cartouche.date,
      norme: normeDe(calcul, r),
      outil: 'stabilite-talus',
    },
    sections: {
      geometrie: [
        bloc(titre, lignes('geometrie')),
        { type: 'figure', svg: coupe(calcul, r, vueGouvernante(r), { cotes: true, tranches: true }), legende: n.legendeCoupe },
      ],
      materiaux: [bloc(titre, lignes('materiaux'))],
      hypotheses: [
        bloc(titre, lignes('hypotheses')),
        { type: 'liste', items: [phrase(r.profil), ...hypothesesDe(calcul, n.hypotheses)] },
      ],
      charges: charges.length > 0 ? [bloc(titre, charges)] : [{ type: 'texte', texte: n.aucuneCharge }],
      calculs: [
        ...detail.map((b): ElementNote => ({ type: 'bloc', bloc: b })),
        ...blocsRenforts(calcul, r).map((b): ElementNote => ({ type: 'bloc', bloc: b })),
        ...blocsCoefficients(r),
        ...blocLambda(r),
        ...blocHauteurCritique(r),
      ],
    },
    verifications: verificationsDe(r),
    avertissements: [
      ...(r.generation === '2e' ? [avertissement2eGeneration()] : []),
      ...(r.generation === '1re' && calcul.donnees.profilNormatif === 'lu' ? [avertissementAnnexeLu(false)].filter((a) => a !== '') : []), ...r.alertes.map((a) => phrase(a))],
  };
}

/** Hauteur critique des talus semblables, en bloc de la section calculs, si elle est demandee. */
function blocHauteurCritique(r: Resultat): ElementNote[] {
  const h = r.hauteurCritique;
  if (h === null) return [];
  const t = textes().vue.hauteurCritique;
  const valeur = 'erreur' in h ? `${t.erreur} : ${phrase(h.erreur)}` : `${nombreAffiche(h.Hc, 2)} m (F = ${nombreAffiche(h.Fcible, 2)} ; H = ${nombreAffiche(h.H0, 2)} m)`;
  return [{ type: 'bloc', bloc: { titre: t.titre, lignes: [{ symbole: 'H_c', libelle: t.clause, valeur }], note: null } }];
}
