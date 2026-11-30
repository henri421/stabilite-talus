// B5e : surface, methode, regions et renforts generaux dans le classeur Excel (valeurs figees). Ne pas modifier.
import { describe, expect, it } from 'vitest';
import { classeurDeCalcul, ecartsDeConcordance, verifierGabaritXlsx, type ClasseurCalcul, type LigneCalculXlsx } from 'aedificium-ui';
import { saisieParDefaut, type RenfortSaisie, type Saisie } from '../app/src/form';
import { classeurDuCalcul } from '../app/src/excel';
import { calculer } from './app/_commun';

const INFOS = { titre: 'Stabilité', projet: 'P', element: 'E', date: '2026-11-30' };
const LIMITE = 60_000;
const base = saisieParDefaut();

// Talus et cercle impose de tests/app/renforts.test.ts : le clou coupe le cercle.
const TALUS: Partial<Saisie> = {
  profil: [{ x: '-25', y: '10' }, { x: '0', y: '10' }, { x: '10', y: '0' }, { x: '35', y: '0' }],
  piezo: [{ x: '-25', y: '7' }, { x: '0', y: '7' }, { x: '10', y: '0' }, { x: '35', y: '0' }],
  xc: '2',
  yc: '16',
  R: '15',
};
const CLOU: RenfortSaisie = { type: 'clou', x0: '12', y0: '1.5', L: '20', inclinaison: '0', sens: 'gauche', Rt: '100', rpo: '10', longueurLibre: '', Rtete: '' };
const TIRANT: RenfortSaisie = { type: 'tirant', x0: '-20', y0: '9', L: '12', inclinaison: '15', sens: 'droite', Rt: '150', rpo: '25', longueurLibre: '3', Rtete: '50' };
const LENTILLE = { nom: 'Lentille', drainage: 'draine' as const, gamma: '18', gammaSat: '19', phi: '25', c: '5', cu: '', contour: [{ x: '-10', y: '6' }, { x: '0', y: '6' }, { x: '0', y: '2' }] };

function classeurDe(s: Saisie): { c: ClasseurCalcul; ctx: ReturnType<typeof calculer> } {
  const ctx = calculer(s);
  return { c: classeurDuCalcul(ctx.calcul, ctx.r, INFOS), ctx };
}
const lignesDe = (c: ClasseurCalcul): LigneCalculXlsx[] => c.calcul.flatMap((g) => g.lignes);
const valeur = (c: ClasseurCalcul, nom: string): number => {
  const l = lignesDe(c).find((x) => x.nom === nom) ?? c.donnees.flatMap((g) => g.lignes).find((x) => x.nom === nom);
  if (!l) throw new Error(`ligne absente : ${nom}`);
  return l.valeur as number;
};
const titres = (c: ClasseurCalcul): string[] => [...c.donnees.map((g) => g.titre), ...c.calcul.map((g) => g.titre)];
const texteDonnee = (c: ClasseurCalcul, grandeur: string): string | undefined =>
  c.donnees.flatMap((g) => g.lignes).find((l) => l.grandeur === grandeur)?.valeur as string | undefined;

describe('classeur etape 15 : par defaut, rien de nouveau', () => {
  it('le classeur par defaut n a aucune ligne ni groupe des nouveautes', () => {
    const { c } = classeurDe(base);
    expect(titres(c)).toEqual(['Géométrie', 'Matériaux', 'Hypothèses', 'Combinaison DA1-1', 'Combinaison DA1-2', 'F caractéristique', 'Coefficients partiels, DA1-1', 'Coefficients partiels, DA1-2']);
    const grandeurs = [...c.donnees.flatMap((g) => g.lignes), ...lignesDe(c)].map((l) => l.grandeur);
    for (const mot of ['Type de surface', 'Méthode des tranches', 'Paramètre λ', 'Effort retenu', 'Matériaux en polygones', 'Renforts généraux', 'Nom, région', 'Type, renfort']) {
      expect(grandeurs.some((g) => g.includes(mot)), mot).toBe(false);
    }
    expect(c.donnees.some((g) => g.titre === 'Matériaux en polygones' || g.titre === 'Renforts généraux')).toBe(false);
  }, LIMITE);

  it('Bishop saisi : l application ne passe pas de methode au noyau, donc aucune ligne de methode', () => {
    const { c } = classeurDe({ ...base, methode: 'bishop' });
    expect(texteDonnee(c, 'Méthode des tranches')).toBeUndefined();
  }, LIMITE);
});

describe('classeur etape 15 : methode', () => {
  it('Spencer : libelle et facteur lambda de chaque combinaison, egal au noyau', () => {
    const { c, ctx } = classeurDe({ ...base, methode: 'spencer' });
    expect(texteDonnee(c, 'Méthode des tranches')).toBe('Spencer');
    ctx.r.combinaisons.forEach((k, i) => {
      expect(k.resultat.lambda).not.toBeNull();
      expect(valeur(c, `lambda_${i + 1}`)).toBe(k.resultat.lambda);
    });
    expect(valeur(c, 'F_d_1')).toBe(ctx.r.combinaisons[0].F);
  }, LIMITE);

  it('Morgenstern-Price demi-sinus : libelle avec la fonction f(x), lambda egal au noyau', () => {
    const { c, ctx } = classeurDe({ ...base, methode: 'mp-demi-sinus' });
    expect(texteDonnee(c, 'Méthode des tranches')).toBe('Morgenstern-Price, f(x) demi-sinus');
    expect(valeur(c, 'lambda_1')).toBe(ctx.r.combinaisons[0].resultat.lambda);
  }, LIMITE);

  it('Morgenstern-Price constante : libelle avec la fonction constante', () => {
    const { c } = classeurDe({ ...base, methode: 'mp-constante' });
    expect(texteDonnee(c, 'Méthode des tranches')).toBe('Morgenstern-Price, f(x) constante');
  }, LIMITE);

  it('Bishop : pas de lambda dans les combinaisons', () => {
    const { c } = classeurDe(base);
    expect(lignesDe(c).some((l) => l.nom.startsWith('lambda_'))).toBe(false);
  });
});

describe('classeur etape 15 : surface saisie', () => {
  it('entree-sortie : type, plages, et surface critique en cercle pour chaque combinaison', () => {
    const { c, ctx } = classeurDe({ ...base, modeCercle: 'entree-sortie', entreeDe: '-5', entreeA: '0', sortieDe: '12', sortieA: '20' });
    expect(texteDonnee(c, 'Type de surface')).toBe('entrée-sortie');
    expect(valeur(c, 'x_ent_min')).toBe(-5);
    expect(valeur(c, 'x_sor_max')).toBe(20);
    ctx.r.combinaisons.forEach((k, i) => {
      expect(valeur(c, `R_${i + 1}`)).toBe(k.cercle!.R);
    });
  }, LIMITE);

  it('blocs : type, nombre de segments, sommets de la polyligne critique pour chaque combinaison', () => {
    const { c, ctx } = classeurDe({ ...base, modeCercle: 'blocs', entreeDe: '-5', entreeA: '0', sortieDe: '12', sortieA: '20', segments: '3', methode: 'spencer' });
    expect(texteDonnee(c, 'Type de surface')).toBe('blocs');
    expect(valeur(c, 'n_seg')).toBe(3);
    ctx.r.combinaisons.forEach((k, i) => {
      const pl = k.polyligne!;
      expect(k.cercle).toBeNull();
      expect(valeur(c, `x_pl_${i + 1}_1`)).toBe(pl[0].x);
      expect(valeur(c, `y_pl_${i + 1}_${pl.length}`)).toBe(pl[pl.length - 1].y);
      expect(valeur(c, `lambda_${i + 1}`)).toBe(k.resultat.lambda);
    });
  }, LIMITE);

  it('cercle impose : la geometrie du cercle reste celle d avant, sans type de surface', () => {
    const { c } = classeurDe({ ...base, ...TALUS, modeCercle: 'impose' });
    expect(texteDonnee(c, 'Type de surface')).toBeUndefined();
    expect(valeur(c, 'R_imp')).toBe(15);
  }, LIMITE);
});

describe('classeur etape 15 : regions', () => {
  it('une region : nom, parametres et sommets du contour, et groupe dedie', () => {
    const { c } = classeurDe({ ...base, regions: [LENTILLE] });
    expect(texteDonnee(c, 'Nom, région 1')).toBe('Lentille');
    expect(texteDonnee(c, 'Comportement, région 1')).toBe('drainée');
    expect(valeur(c, 'gamma_reg_1')).toBe(18);
    expect(valeur(c, 'phi_reg_1')).toBe(25);
    expect(valeur(c, 'c_reg_1')).toBe(5);
    expect(valeur(c, 'x_reg_1_1')).toBe(-10);
    expect(valeur(c, 'y_reg_1_3')).toBe(2);
    expect(c.donnees.some((g) => g.titre === 'Matériaux en polygones')).toBe(true);
  }, LIMITE);

  it('region non drainee : cohesion non drainee, sans phi', () => {
    const { c } = classeurDe({ ...base, regions: [{ ...LENTILLE, nom: 'Vase', drainage: 'non_draine', cu: '20' }] });
    expect(valeur(c, 'cu_reg_1')).toBe(20);
    expect(lignesDe(c).length).toBeGreaterThan(0);
    expect(c.donnees.flatMap((g) => g.lignes).some((l) => l.nom === 'phi_reg_1')).toBe(false);
  }, LIMITE);
});

describe('classeur etape 15 : renforts generaux', () => {
  it('clou : donnees du renfort, et effort T coupe avec ce qui gouverne, egal au noyau', () => {
    const s: Saisie = { ...base, ...TALUS, modeCercle: 'impose', renforts: [CLOU] };
    const { c, ctx } = classeurDe(s);
    expect(texteDonnee(c, 'Type, renfort 1')).toBe('clou');
    expect(texteDonnee(c, 'Sens, renfort 1')).toBe('vers les x décroissants');
    expect(valeur(c, 'Rt_ren_1')).toBe(100);
    expect(valeur(c, 'rpo_ren_1')).toBe(10);
    expect(c.donnees.flatMap((g) => g.lignes).some((l) => l.nom === 'Llibre_ren_1')).toBe(false);
    ctx.r.combinaisons.forEach((k, i) => {
      const f = k.resultat.renfortsGeneraux;
      expect(f.length).toBeGreaterThan(0);
      expect(valeur(c, `T_ren_${i + 1}_1`)).toBe(f[0].T);
      const ligne = lignesDe(c).find((l) => l.nom === `T_ren_${i + 1}_1`)!;
      expect(ligne.grandeur).toMatch(/^Effort retenu, renfort 1 : .+ gouverne$/);
    });
  }, LIMITE);

  it('tirant : longueur libre et resistance en tete saisies figurent', () => {
    const { c } = classeurDe({ ...base, renforts: [TIRANT] });
    expect(texteDonnee(c, 'Type, renfort 1')).toBe('tirant');
    expect(valeur(c, 'Llibre_ren_1')).toBe(3);
    expect(valeur(c, 'Rtete_ren_1')).toBe(50);
    expect(valeur(c, 'incl_ren_1')).toBe(15);
    expect(texteDonnee(c, 'Sens, renfort 1')).toBe('vers les x croissants');
  }, LIMITE);
});

describe('classeur etape 15 : concordance et gabarit', () => {
  const CAS: [string, Saisie][] = [
    ['Spencer, entree-sortie', { ...base, methode: 'spencer', modeCercle: 'entree-sortie', entreeDe: '-5', entreeA: '0', sortieDe: '12', sortieA: '20' }],
    ['blocs Spencer', { ...base, methode: 'spencer', modeCercle: 'blocs', entreeDe: '-5', entreeA: '0', sortieDe: '12', sortieA: '20', segments: '2' }],
    ['Morgenstern-Price, regions', { ...base, methode: 'mp-demi-sinus', regions: [LENTILLE] }],
    ['clou coupe, impose', { ...base, ...TALUS, modeCercle: 'impose', renforts: [CLOU, TIRANT] }],
    ['tirant, recherche', { ...base, renforts: [TIRANT] }],
  ];
  for (const [nom, s] of CAS) {
    it(`${nom} : formules concordantes, gabarit valide`, () => {
      const { c } = classeurDe(s);
      expect(ecartsDeConcordance(c)).toEqual([]);
      expect(verifierGabaritXlsx(classeurDeCalcul(c))).toEqual([]);
    }, LIMITE);
  }
});
