// B5b : modes de surface dans l'application (saisie, format, dessin, anglais). A ne pas modifier.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { definirLangue } from 'aedificium-ui';
import { lireSaisie, relire, saisieParDefaut, serialiser, type Saisie } from '../../app/src/form';
import { coupe } from '../../app/src/dessin';
import { noteDuCalcul } from '../../app/src/note';
import { blocEntrees } from '../../app/src/vue';
import { calculer, impose } from './_commun';

const cartouche = { projet: '', element: '', date: '2026-11-30' };
const POLYLIGNE = [
  { x: '-2', y: '10' },
  { x: '4', y: '5' },
  { x: '10', y: '2' },
  { x: '18', y: '0' },
];
const ENTRE_SORTIE: Partial<Saisie> = { modeCercle: 'entree-sortie', entreeDe: '-5', entreeA: '0', sortieDe: '12', sortieA: '20' };
const BLOCS: Partial<Saisie> = { ...ENTRE_SORTIE, modeCercle: 'blocs', segments: '3', methode: 'spencer' };

describe('B5b : lecture de la saisie des trois modes', () => {
  it('recherche et imposé : aucune surface', () => {
    const r = lireSaisie(saisieParDefaut());
    if (!r.ok) throw new Error(r.message);
    expect(r.calcul.donnees.surface).toBeUndefined();
  });

  it('entrée-sortie : deux plages x, pas de cote limite', () => {
    const l = lireSaisie({ ...saisieParDefaut(), ...ENTRE_SORTIE });
    if (!l.ok) throw new Error(l.message);
    expect(l.calcul.donnees.surface).toEqual({ type: 'entree-sortie', xEntree: [-5, 0], xSortie: [12, 20] });
    expect(l.calcul.donnees.cercle).toBeNull();
    expect(l.calcul.donnees.coteLimite).toBeUndefined();
  });

  it('blocs : deux plages et le nombre de segments', () => {
    const l = lireSaisie({ ...saisieParDefaut(), ...BLOCS, methode: 'spencer' });
    if (!l.ok) throw new Error(l.message);
    expect(l.calcul.donnees.surface).toEqual({ type: 'blocs', xEntree: [-5, 0], xSortie: [12, 20], segments: 3 });
  });

  it('polyligne imposée : tableau de points lu en nombres', () => {
    const l = lireSaisie({ ...saisieParDefaut(), modeCercle: 'polyligne', polyligne: POLYLIGNE });
    if (!l.ok) throw new Error(l.message);
    expect(l.calcul.donnees.surface).toEqual({
      type: 'polyligne',
      points: [
        { x: -2, y: 10 },
        { x: 4, y: 5 },
        { x: 10, y: 2 },
        { x: 18, y: 0 },
      ],
    });
  });

  it('une plage illisible est refusée en nommant le champ', () => {
    const l = lireSaisie({ ...saisieParDefaut(), ...ENTRE_SORTIE, sortieA: 'abc' });
    expect(l.ok).toBe(false);
    if (!l.ok) expect(l.message).toContain('abc');
  });
});

describe('B5b : format', () => {
  it('aller-retour pour chacun des trois modes', () => {
    for (const s of [
      { ...saisieParDefaut(), ...ENTRE_SORTIE },
      { ...saisieParDefaut(), ...BLOCS },
      { ...saisieParDefaut(), modeCercle: 'polyligne' as const, polyligne: POLYLIGNE },
    ] as Saisie[]) {
      expect(relire(serialiser(s))).toEqual(s);
    }
  });

  it('ancien fichier (sans champs de surface) relu en recherche, valeurs par defaut', () => {
    const ancien = JSON.parse(serialiser(saisieParDefaut()));
    for (const cle of ['entreeDe', 'entreeA', 'sortieDe', 'sortieA', 'segments', 'polyligne']) delete ancien[cle];
    const s = relire(JSON.stringify(ancien));
    expect(s.modeCercle).toBe('recherche');
    expect(s.segments).toBe('2');
    expect(s.polyligne).toEqual([]);
  });

  it('mode inconnu ramene a la recherche', () => {
    const inconnu = JSON.parse(serialiser(saisieParDefaut()));
    inconnu.modeCercle = 'autre';
    expect(relire(JSON.stringify(inconnu)).modeCercle).toBe('recherche');
  });
});

describe('B5b : dessin et entrees', () => {
  it('polyligne critique : dessinée, sans NaN ni Infinity', () => {
    const { calcul, r } = calculer({ ...saisieParDefaut(), methode: 'spencer', modeCercle: 'polyligne', polyligne: POLYLIGNE });
    const svg = coupe(calcul, r, 'caracteristique', { cotes: true, tranches: true });
    expect(svg).not.toMatch(/NaN|Infinity/);
    expect(svg).toMatch(/<polyline class="surface"/);
    expect(svg).not.toMatch(/<path class="cercle"/);
  });

  it('entrée-sortie : toujours un cercle, sans NaN', () => {
    const { calcul, r } = calculer({ ...saisieParDefaut(), ...ENTRE_SORTIE });
    const svg = coupe(calcul, r, 'caracteristique', { cotes: true, tranches: true });
    expect(svg).not.toMatch(/NaN|Infinity/);
    expect(svg).toMatch(/<path class="cercle"/);
  });

  it('entrées : la surface figure dans la section géométrie ; la note et les entrées ne plantent pas', () => {
    const { calcul, r } = calculer({ ...impose(), methode: 'spencer' });
    expect(JSON.stringify(blocEntrees(calcul))).not.toContain('polyline');
    const p = calculer({ ...saisieParDefaut(), methode: 'spencer', modeCercle: 'polyligne', polyligne: POLYLIGNE });
    expect(JSON.stringify(blocEntrees(p.calcul))).toContain('Surface');
    expect(JSON.stringify(noteDuCalcul(p.calcul, p.r, cartouche))).toContain('Surface');
    expect(r).toBeDefined();
  }, 60000);
});

describe('B5b : pages et anglais', () => {
  const fr = readFileSync(new URL('../../app/index.html', import.meta.url), 'utf8');
  const en = readFileSync(new URL('../../app/en/index.html', import.meta.url), 'utf8');
  const MODES = ['entree-sortie', 'blocs', 'polyligne'] as const;

  it('les trois modes et leurs champs existent dans les deux pages', () => {
    for (const html of [fr, en]) {
      for (const m of MODES) expect(html).toContain(`data-cercle="${m}"`);
      for (const c of ['entreeDe', 'entreeA', 'sortieDe', 'sortieA', 'segments']) expect(html).toContain(`data-champ="${c}"`);
      expect(html).toContain('data-role="polyligne"');
    }
  });

  it('libelles anglais des modes sans accent ni mot français', () => {
    definirLangue('en');
    try {
      const libelles = [...en.matchAll(/<button type="button" data-cercle="(?:entree-sortie|blocs|polyligne)"[^>]*>([^<]*)<\/button>/g)].map(
        (m) => m[1]
      );
      expect(libelles).toHaveLength(3);
      for (const l of libelles) {
        expect(l).not.toMatch(/[éèàçôêâîù]/);
        expect(l).not.toMatch(/\b(de|la|le|des|surface|bloc)\b/i);
      }
      const { calcul, r } = calculer({ ...saisieParDefaut(), methode: 'spencer', modeCercle: 'polyligne', polyligne: POLYLIGNE });
      const texte = JSON.stringify(blocEntrees(calcul)) + JSON.stringify(noteDuCalcul(calcul, r, cartouche));
      expect(texte).not.toMatch(/Méthode|Aucune|Surface imposée|cercle/);
    } finally {
      definirLangue('fr');
    }
  }, 60000);
});
