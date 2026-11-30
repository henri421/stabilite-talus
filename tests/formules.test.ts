/** Classeur Excel (fiche 11.3, T6, mode Valeurs) : concordance, gabarit, valeurs figees, anglais. */

import { afterEach, describe, expect, it } from 'vitest';
import { classeurDeCalcul, definirLangue, ecartsDeConcordance, verifierGabaritXlsx, type CartoucheXlsx, type ClasseurCalcul } from 'aedificium-ui';
import { saisieParDefaut, type Saisie } from '../app/src/form';
import { classeurDuCalcul } from '../app/src/excel';
import { classeurTalus } from '../src/formules';
import { calculer, eauHaute, impose, instable, LIMON, versLaGauche } from './app/_commun';

const CARTOUCHE: CartoucheXlsx = { titre: 'Stabilité', projet: 'P', element: 'E', outil: 'stabilite-talus', version: '0.0.0', norme: 'EN 1997-1:2004', date: '2026-11-29' };
const INFOS = { titre: 'Stabilité', projet: 'P', element: 'E', date: '2026-11-29' };
const LIMITE = 60_000;

const base = saisieParDefaut();
/** Cas du classeur : chaque branche du noyau (generations, couches, nappe, bandes, plan, hauteur critique). */
const CAS: [string, Saisie][] = [
  ['1re generation, DA1', base],
  ['DA2', { ...base, approche1: 'DA2' }],
  ['DA3, bande permanente', { ...base, approche1: 'DA3', bandes: [{ x0: '-12', x1: '-4', q: '10', nature: 'G' }] }],
  ['ANB risque eleve', { ...base, profilNormatif: 'anb2022', risque: 'eleve' }],
  ['2e generation, CC3', { ...base, generation: '2e', consequences: 'CC3' }],
  ['non conforme (argile molle)', instable()],
  ['cercle impose', impose()],
  ['sans nappe, une couche drainee', { ...base, avecNappe: false, couches: [{ ...LIMON, base: '-40' }] }],
  ['eau haute, bande variable', { ...eauHaute(), bandes: [{ x0: '-12', x1: '-4', q: '10', nature: 'Q' }] }],
  ['vers la gauche, sans cote limite', { ...versLaGauche(), coteLimite: '' }],
  ['glissement plan cherche, F global, hauteur critique', { ...base, planActif: true, planDepart: '15', Fmin: '1.2', hauteurCritique: true, eauLibre: '1' }],
  ['glissement plan impose, 2e generation', { ...base, generation: '2e', planActif: true, planDepart: '15', planBeta: '25' }],
];

function classeurDe(s: Saisie): { c: ClasseurCalcul; ctx: ReturnType<typeof calculer> } {
  const ctx = calculer(s);
  return { c: classeurDuCalcul(ctx.calcul, ctx.r, INFOS), ctx };
}

afterEach(() => definirLangue('fr'));

describe('classeur : concordance et gabarit', () => {
  for (const [nom, s] of CAS) {
    it(`${nom} : formules concordantes, gabarit valide`, () => {
      const { c } = classeurDe(s);
      expect(ecartsDeConcordance(c)).toEqual([]);
      expect(verifierGabaritXlsx(classeurDeCalcul(c))).toEqual([]);
    }, LIMITE);
  }
});

describe('classeur : valeurs figees et verifications', () => {
  const valeur = (c: ClasseurCalcul, nom: string): number => {
    for (const g of c.calcul) for (const l of g.lignes) if (l.nom === nom) return l.valeur;
    throw new Error(`ligne absente : ${nom}`);
  };
  const formule = (c: ClasseurCalcul, nom: string): string | undefined => c.calcul.flatMap((g) => g.lignes).find((l) => l.nom === nom)?.formule;

  it('Bishop : F, cercle, moment moteur et poids des tranches egalent le noyau, sans formule', () => {
    const { c, ctx } = classeurDe(base);
    ctx.r.combinaisons.forEach((k, i) => {
      const s = String(i + 1);
      expect(valeur(c, `F_d_${s}`)).toBe(k.F);
      expect(valeur(c, `x_c_${s}`)).toBe(k.cercle!.xc);
      expect(valeur(c, `y_c_${s}`)).toBe(k.cercle!.yc);
      expect(valeur(c, `R_${s}`)).toBe(k.cercle!.R);
      expect(valeur(c, `M_dst_${s}`)).toBe(k.resultat.momentMoteur);
      expect(valeur(c, `W_tr_${s}`)).toBeCloseTo(k.resultat.tranches.reduce((a, t) => a + t.W, 0), 9);
      for (const n of ['F_d_', 'x_c_', 'y_c_', 'R_', 'M_dst_', 'W_tr_']) expect(formule(c, n + s)).toBeUndefined();
    });
    expect(valeur(c, 'F_k')).toBe(ctx.r.caracteristique.F);
    expect(valeur(c, 'F_fel')).toBe(ctx.r.fellenius);
  });

  it('une verification par combinaison, de taux egal a celui du noyau, en formules', () => {
    for (const [nom, s] of CAS.slice(0, 8)) {
      const { c, ctx } = classeurDe(s);
      expect(c.verifications.length, nom).toBe(ctx.r.combinaisons.length);
      ctx.r.combinaisons.forEach((k, i) => {
        const v = c.verifications[i];
        expect(v.sollicitation).toBe(`gamma_Re_${i + 1}`);
        expect(v.resistance).toBe(`F_d_${i + 1}`);
        expect(v.valeurSollicitation / v.valeurResistance).toBeCloseTo(k.taux, 9);
      });
    }
  }, LIMITE);

  it('cas non conforme : une verification depasse 1', () => {
    const { c } = classeurDe(instable());
    expect(c.verifications.some((v) => v.valeurSollicitation / v.valeurResistance > 1)).toBe(true);
  }, LIMITE);

  it('une resistance nulle est admise : taux infini, non conforme', () => {
    const { calcul, r } = calculer(base);
    const nul = { ...r, combinaisons: r.combinaisons.map((k) => ({ ...k, F: 0, taux: Infinity })) };
    const c = classeurTalus(calcul.donnees, nul, CARTOUCHE);
    expect(c.verifications.length).toBe(r.combinaisons.length);
    expect(c.verifications[0].valeurResistance).toBe(0);
    expect(ecartsDeConcordance(c)).toEqual([]);
    expect(verifierGabaritXlsx(classeurDeCalcul(c))).toEqual([]);
  }, LIMITE);

  it('F global, glissement plan et hauteur critique : valeurs du noyau, F_p = R / T en formule', () => {
    const { c, ctx } = classeurDe(CAS[10][1]);
    const r = ctx.r;
    expect(r.global).not.toBeNull();
    expect(r.plan).not.toBeNull();
    expect(r.hauteurCritique).not.toBeNull();
    const noms = c.verifications.map((v) => v.nom);
    expect(noms).toContain('Coefficient de sécurité global (méthode classique)');
    expect(noms).toContain('Glissement plan, coefficient de sécurité global');
    expect(noms.filter((n) => n.startsWith('Glissement plan, ') && !n.includes('global')).length).toBe(r.combinaisons.length);
    const globale = c.verifications.find((v) => v.nom.startsWith('Coefficient'))!;
    expect([globale.sollicitation, globale.resistance]).toEqual(['F_min', 'F_k']);
    expect(globale.valeurSollicitation).toBe(r.global!.Fmin);
    const plan = r.plan!;
    expect(valeur(c, 'T_p_k')).toBe(plan.caracteristique.T);
    expect(valeur(c, 'R_p_k')).toBe(plan.caracteristique.R);
    expect(valeur(c, 'F_p_k')).toBe(plan.caracteristique.F);
    expect(formule(c, 'F_p_k')).toBe('R_p_k/T_p_k');
    expect(formule(c, 'T_p_k')).toBeUndefined();
    plan.combinaisons.forEach((k, i) => {
      expect(valeur(c, `F_p_${i + 1}`)).toBe(k.resultat.F);
      expect(valeur(c, `beta_p_${i + 1}`)).toBe(k.resultat.beta);
    });
    const h = r.hauteurCritique as { H0: number; F0: number; Hc: number; Fcible: number };
    expect([valeur(c, 'H_0'), valeur(c, 'F_0'), valeur(c, 'F_cible'), valeur(c, 'H_c')]).toEqual([h.H0, h.F0, h.Fcible, h.Hc]);
    expect(formule(c, 'H_c')).toBeUndefined();
  }, LIMITE);

  it('glissement plan impose : l inclinaison est une donnee', () => {
    const { c } = classeurDe(CAS[11][1]);
    const l = c.donnees.flatMap((g) => g.lignes).find((x) => x.nom === 'beta_imp');
    expect(l?.valeur).toBe(25);
  }, LIMITE);

  it('sans glissement plan ni hauteur critique : aucun groupe correspondant', () => {
    const { c } = classeurDe(base);
    expect(c.calcul.some((g) => g.titre.startsWith('Glissement plan') || g.titre === 'Hauteur critique')).toBe(false);
    expect(c.donnees.some((g) => g.titre === 'Glissement plan')).toBe(false);
  });

  it('la hauteur critique sans solution (sol non cohesif) ne laisse aucun groupe', () => {
    const s: Saisie = { ...base, hauteurCritique: true, couches: [{ ...LIMON, c: '0', base: '-40' }], avecNappe: false };
    const { c, ctx } = classeurDe(s);
    expect(ctx.r.hauteurCritique !== null && 'erreur' in ctx.r.hauteurCritique).toBe(true);
    expect(c.calcul.some((g) => g.titre === 'Hauteur critique')).toBe(false);
    expect(ecartsDeConcordance(c)).toEqual([]);
  }, LIMITE);
});

describe('classeur en anglais', () => {
  const titres = (c: ClasseurCalcul): string[] => [
    ...c.donnees.flatMap((g) => [g.titre, ...g.lignes.map((l) => l.grandeur)]),
    ...c.calcul.flatMap((g) => [g.titre, ...g.lignes.map((l) => l.grandeur)]),
    ...c.verifications.map((v) => v.nom),
  ];

  for (const [nom, s] of [CAS[0], CAS[4], CAS[10], CAS[11]]) {
    it(`${nom} : concordance et plus aucun libelle francais`, () => {
      const fr = classeurDe(s).c;
      const ctx = calculer(s);
      definirLangue('en');
      const en = classeurDe(s).c;
      expect(ecartsDeConcordance(en)).toEqual([]);
      expect(verifierGabaritXlsx(classeurDeCalcul(en))).toEqual([]);
      const a = titres(fr);
      const b = titres(en);
      expect(b.length).toBe(a.length);
      // Meme structure ; chaque libelle francais est traduit (hors mots communs aux deux langues).
      const communs = new Set(['Action', 'Nature', ...ctx.r.combinaisons.map((k) => k.nom)]);
      const restes = a.filter((t, i) => t === b[i] && !communs.has(t));
      expect(restes).toEqual([]);
      expect(b.join(' ')).not.toMatch(/[éèêàçùô]|Combinaison|Glissement|Coefficient |Facteur|couche|bande/);
    }, LIMITE);
  }
});
