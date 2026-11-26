// Lot G4 : coefficient de securite global facultatif (methode classique). A ne pas modifier.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lireSaisie, relire, saisieParDefaut, serialiser, verifier } from '../../app/src/form';
import { verdictsHtml } from '../../app/src/vue';
import { noteDuCalcul } from '../../app/src/note';

const calculer = (Fmin: string) => {
  const l = lireSaisie({ ...saisieParDefaut(), Fmin });
  if (!l.ok) throw new Error(l.message);
  return { calcul: l.calcul, r: verifier(l.calcul) };
};
const carte = (html: string): string => html.match(/<div class="verdict[^"]*" data-verification="caracteristique">[\s\S]*?<\/div>/)![0];

describe('G4 : seuil Fmin sur le F caracteristique', () => {
  it('saisie : vide par defaut, lu en nombre, refuse si illisible ou <= 0, relu', () => {
    expect(saisieParDefaut().Fmin).toBe('');
    expect(calculer('').calcul.Fmin).toBe(null);
    expect(calculer('1,5').calcul.Fmin).toBe(1.5);
    for (const v of ['x', '0', '-1']) expect(lireSaisie({ ...saisieParDefaut(), Fmin: v }).ok).toBe(false);
    const s = { ...saisieParDefaut(), Fmin: '2' };
    expect(relire(serialiser(s))).toEqual(s);
    const ancien = JSON.parse(serialiser(saisieParDefaut()));
    delete ancien.Fmin;
    expect(relire(JSON.stringify(ancien)).Fmin).toBe('');
  });
  it('resultat : global nul sans seuil ; taux = Fmin / F sinon', () => {
    expect(calculer('').r.global).toBe(null);
    const { r } = calculer('1,5');
    const F = r.caracteristique.F;
    expect(r.global).toEqual({ F, Fmin: 1.5, taux: 1.5 / F, conforme: 1.5 / F <= 1 });
  });
  it('vue : sans seuil, carte indicative sans jauge ; avec seuil, jauge et depassement', () => {
    expect(carte(verdictsHtml(calculer('').r))).not.toContain('class="jauge"');
    const { r } = calculer('1,5');
    const c = carte(verdictsHtml(r));
    expect(c).toContain('class="jauge"');
    expect(c).toContain('1,5');
    const haut = calculer('100').r;
    expect(carte(verdictsHtml(haut))).toMatch(/class="verdict[^"]*depasse/);
  });
  it('note : une verification de plus avec le seuil, aucune sans', () => {
    const sans = calculer('');
    const avec = calculer('1,5');
    const n0 = noteDuCalcul(sans.calcul, sans.r, { projet: '', element: '', date: '2026-11-26' });
    const n1 = noteDuCalcul(avec.calcul, avec.r, { projet: '', element: '', date: '2026-11-26' });
    expect(n1.verifications.length).toBe(n0.verifications.length + 1);
    const g = n1.verifications[n1.verifications.length - 1];
    expect(g.nom).toContain('global');
    expect(g.taux).toBeCloseTo(avec.r.global!.taux, 12);
    expect(g.ok).toBe(avec.r.global!.conforme);
  });
  it('pages : champ Fmin en francais et en anglais', () => {
    for (const p of ['app/index.html', 'app/en/index.html']) expect(readFileSync(p, 'utf8')).toContain('data-champ="Fmin"');
  });
});
