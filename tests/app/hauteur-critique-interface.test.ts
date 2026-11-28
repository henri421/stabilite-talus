// Champ de hauteur critique dans l'interface : saisie, calcul, carte indicative, note, anglais.
import { afterEach, describe, expect, it } from 'vitest';
import { constatsAffichage, definirLangue, noteDeCalculHtml, texteVisible } from 'aedificium-ui';
import { lireSaisie, relire, saisieParDefaut, serialiser, verifier, type Saisie } from '../../app/src/form';
import { verdictsHtml } from '../../app/src/vue';
import { noteDuCalcul } from '../../app/src/note';
import { hauteurCritiqueTalus } from '../../src/critique';
import { lire } from './_commun';

const CART = { projet: '', element: '', date: '2026-11-28' };
const calculer = (s: Saisie) => {
  const l = lireSaisie(s);
  if (!l.ok) throw new Error(l.message);
  return { calcul: l.calcul, r: verifier(l.calcul) };
};
const avec = (extra: Partial<Saisie> = {}): Saisie => ({ ...saisieParDefaut(), hauteurCritique: true, ...extra });

afterEach(() => definirLangue('fr'));

describe('hauteur critique dans l’interface', () => {
  it('désactivée par défaut, relue, ancien fichier sans le champ', () => {
    expect(saisieParDefaut().hauteurCritique).toBe(false);
    expect(relire(serialiser(avec()))).toEqual(avec());
    const ancien = JSON.parse(serialiser(saisieParDefaut()));
    delete ancien.hauteurCritique;
    expect(relire(JSON.stringify(ancien))).toEqual(saisieParDefaut());
    expect(calculer(saisieParDefaut()).r.hauteurCritique).toBe(null);
    expect(verdictsHtml(calculer(saisieParDefaut()).r)).not.toContain('data-role="hauteur-critique"');
  });

  it('cible : F_min saisi, sinon 1 ; même valeur que le noyau', () => {
    const { calcul, r } = calculer(avec());
    expect(r.hauteurCritique).toEqual(hauteurCritiqueTalus(calcul.donnees, 1));
    const f = calculer(avec({ Fmin: '1,5' })).r.hauteurCritique;
    expect(f && 'Hc' in f ? f.Fcible : null).toBe(1.5);
  }, 60000);

  it('carte indicative et note en français, puis sans reste de français en anglais', () => {
    for (const langue of ['fr', 'en'] as const) {
      definirLangue(langue);
      const { calcul, r } = calculer(avec());
      const h = verdictsHtml(r);
      expect(h).toContain('data-role="hauteur-critique"');
      const note = noteDeCalculHtml(noteDuCalcul(calcul, r, CART), '');
      expect(note).toContain('H<sub>c</sub>');
      if (langue === 'en') expect(constatsAffichage(texteVisible(h + note), { langue: 'en' })).toEqual([]);
    }
  }, 60000);

  it('motif affiché quand il n’y a pas de hauteur critique', () => {
    const s = avec({ couches: [{ nom: 'Sable', drainage: 'draine', base: '-40', gamma: '18', gammaSat: '20', phi: '38', c: '0', cu: '' }], avecNappe: false });
    const { r } = calculer(s);
    expect(r.hauteurCritique && 'erreur' in r.hauteurCritique).toBe(true);
    expect(verdictsHtml(r)).toMatch(/non trouvée/);
  }, 60000);

  it('pages : la case existe en français et en anglais', () => {
    for (const p of ['../../app/index.html', '../../app/en/index.html']) expect(lire(p)).toContain('data-champ="hauteurCritique"');
  });
});
