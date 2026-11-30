// B5e : classeur en anglais des nouveautes (surface, methode, polygones, renforts). A ne pas modifier.
import { afterEach, describe, expect, it } from 'vitest';
import { classeurDeCalcul, definirLangue, ecartsDeConcordance, verifierGabaritXlsx, type ClasseurCalcul } from 'aedificium-ui';
import { saisieParDefaut, type RenfortSaisie, type Saisie } from '../../app/src/form';
import { classeurDuCalcul } from '../../app/src/excel';
import { calculer } from './_commun';

const LIMITE = 60_000;
const base = saisieParDefaut();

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

const INFOS = { titre: 'Stabilité', projet: 'P', element: 'E', date: '2026-11-30' };

/** Cinq cas etendus, comme ceux de tests/formules-etape15.test.ts. */
const CAS: [string, Saisie][] = [
  ['Spencer, entree-sortie', { ...base, methode: 'spencer', modeCercle: 'entree-sortie', entreeDe: '-5', entreeA: '0', sortieDe: '12', sortieA: '20' }],
  ['blocs Spencer', { ...base, methode: 'spencer', modeCercle: 'blocs', entreeDe: '-5', entreeA: '0', sortieDe: '12', sortieA: '20', segments: '2' }],
  ['Morgenstern-Price, regions', { ...base, methode: 'mp-demi-sinus', regions: [LENTILLE] }],
  ['clou coupe, impose', { ...base, ...TALUS, modeCercle: 'impose', renforts: [CLOU, TIRANT] }],
  ['tirant, recherche', { ...base, renforts: [TIRANT] }],
];

// Mots francais propres aux nouveautes : ils ne doivent plus figurer dans le classeur anglais.
const FRANCAIS = /[éèêàçùôûîï]|Combinaison|Glissement|Coefficient |Facteur|couche|bande|région|renfort|Effort|Paramètre|Méthode|Matériaux|Cohésion|Comportement|Longueur|Inclinaison|Tête|Rupture|Arrachement|Résistance|Poids|Angle de|sommet|Sens|Type de|vers les|Hypothèses|Géométrie|Nom,|Cote |Cercle|Charges/;

afterEach(() => definirLangue('fr'));

function libelles(c: ClasseurCalcul): string[] {
  return [
    ...c.donnees.flatMap((g) => [g.titre, ...g.lignes.flatMap((l) => [l.grandeur, ...(typeof l.valeur === 'string' ? [l.valeur] : [])])]),
    ...c.calcul.flatMap((g) => [g.titre, ...g.lignes.flatMap((l) => [l.grandeur, l.clause ?? ''])]),
    ...c.verifications.flatMap((v) => [v.nom, v.clause ?? '']),
  ];
}

describe('classeur etape 15 en anglais', () => {
  for (const [nom, s] of CAS) {
    it(`${nom} : concordance, gabarit, aucun libelle francais nouveau`, () => {
      const ctx = calculer(s);
      definirLangue('en');
      const en = classeurDuCalcul(ctx.calcul, ctx.r, INFOS);
      expect(ecartsDeConcordance(en)).toEqual([]);
      expect(verifierGabaritXlsx(classeurDeCalcul(en))).toEqual([]);
      const restes = libelles(en).filter((t) => FRANCAIS.test(t));
      expect(restes).toEqual([]);
    }, LIMITE);
  }
});
