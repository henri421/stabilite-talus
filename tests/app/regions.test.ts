// B5c : matériaux en polygones dans l'application (saisie, format, dessin, entrées, anglais). A ne pas modifier.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { definirLangue } from 'aedificium-ui';
import { lireSaisie, relire, saisieParDefaut, serialiser, type RegionSaisie, type Saisie } from '../../app/src/form';
import { coupe } from '../../app/src/dessin';
import { noteDuCalcul } from '../../app/src/note';
import { textes } from '../../app/src/textes';
import { blocEntrees } from '../../app/src/vue';
import { calculer, impose } from './_commun';

const cartouche = { projet: '', element: '', date: '2026-11-30' };
const LENTILLE: RegionSaisie = {
  nom: 'Lentille',
  drainage: 'draine',
  gamma: '18',
  gammaSat: '19',
  phi: '8',
  c: '0',
  cu: '',
  contour: [
    { x: '-4', y: '1' },
    { x: '8', y: '1' },
    { x: '8', y: '6' },
    { x: '-4', y: '6' },
  ],
};
const ARGILE_MOLLE: RegionSaisie = {
  nom: 'Argile molle',
  drainage: 'non_draine',
  gamma: '17',
  gammaSat: '18',
  phi: '',
  c: '',
  cu: '20',
  contour: [
    { x: '12', y: '-2' },
    { x: '20', y: '-2' },
    { x: '20', y: '-6' },
  ],
};
const AVEC_REGIONS: Saisie = { ...saisieParDefaut(), regions: [LENTILLE, ARGILE_MOLLE] };

describe('B5c : lecture de la saisie', () => {
  it('sans région : aucun champ regions dans le noyau', () => {
    const l = lireSaisie(saisieParDefaut());
    if (!l.ok) throw new Error(l.message);
    expect(l.calcul.donnees.regions).toBeUndefined();
  });

  it('une région : contour et couche lus en nombres, cote de base au point le plus bas', () => {
    const l = lireSaisie({ ...saisieParDefaut(), regions: [LENTILLE] });
    if (!l.ok) throw new Error(l.message);
    expect(l.calcul.donnees.regions).toEqual([
      {
        contour: [
          { x: -4, y: 1 },
          { x: 8, y: 1 },
          { x: 8, y: 6 },
          { x: -4, y: 6 },
        ],
        couche: { nom: 'Lentille', base: 1, gamma: 18, gammaSat: 19, drainage: 'draine', phiDeg: 8, c: 0 },
      },
    ]);
  });

  it('région non drainée : c_u lu, pas de φ’', () => {
    const l = lireSaisie({ ...saisieParDefaut(), regions: [ARGILE_MOLLE] });
    if (!l.ok) throw new Error(l.message);
    const couche = l.calcul.donnees.regions?.[0].couche;
    expect(couche).toEqual({ nom: 'Argile molle', base: -6, gamma: 17, gammaSat: 18, drainage: 'non_draine', cu: 20 });
  });

  it('un point illisible est refusé en nommant la valeur', () => {
    const l = lireSaisie({ ...saisieParDefaut(), regions: [{ ...LENTILLE, contour: [{ x: 'abc', y: '1' }, ...LENTILLE.contour.slice(1)] }] });
    expect(l.ok).toBe(false);
    if (!l.ok) expect(l.message).toContain('abc');
  });
});

describe('B5c : format', () => {
  it('aller-retour avec deux régions', () => {
    expect(relire(serialiser(AVEC_REGIONS))).toEqual(AVEC_REGIONS);
  });

  it('ancien fichier (sans regions) relu sans région', () => {
    const ancien = JSON.parse(serialiser(saisieParDefaut()));
    delete ancien.regions;
    expect(relire(JSON.stringify(ancien)).regions).toEqual([]);
  });
});

describe('B5c : dessin et entrées', () => {
  it('la région est dessinée en polygone, sans NaN, avec son nom', () => {
    const { calcul, r } = calculer({ ...impose(), regions: [LENTILLE] });
    const svg = coupe(calcul, r, 'caracteristique', { cotes: true, tranches: true });
    expect(svg).not.toMatch(/NaN|Infinity/);
    expect(svg).toMatch(/<polygon class="region"/);
    expect(svg).toContain('Lentille');
  }, 60000);

  it('entrées et note : une ligne par région, la région figure', () => {
    const { calcul, r } = calculer({ ...impose(), regions: [LENTILLE] });
    expect(JSON.stringify(blocEntrees(calcul))).toContain('Lentille');
    expect(JSON.stringify(noteDuCalcul(calcul, r, cartouche))).toContain('Lentille');
  }, 60000);
});

describe('B5c : pages et anglais', () => {
  const fr = readFileSync(new URL('../../app/index.html', import.meta.url), 'utf8');
  const en = readFileSync(new URL('../../app/en/index.html', import.meta.url), 'utf8');

  it('le bloc des régions existe dans les deux pages ; ses boutons par région sont posés par main.ts', () => {
    const main = readFileSync(new URL('../../app/src/main.ts', import.meta.url), 'utf8');
    for (const html of [fr, en]) {
      expect(html).toContain('data-role="regions"');
      expect(html).toContain('data-action="ajouter-region"');
    }
    for (const action of ['retirer-region', 'ajouter-point-region', 'retirer-point-region']) {
      expect(main).toContain(`data-action="${action}"`);
    }
  });

  it('libellés anglais du bloc sans accent ni mot français', () => {
    definirLangue('en');
    try {
      const libelles = [
        ...en.matchAll(/data-action="ajouter-region"[^>]*>([^<]*)<\/button>/g),
      ].map((m) => m[1]);
      libelles.push(textes().page.ajouterPoint, textes().page.retirerRegion(1), textes().page.nomRegion(1));
      expect(libelles).toHaveLength(4);
      for (const l of libelles) {
        expect(l).not.toMatch(/[éèàçôêâîù]/);
        expect(l).not.toMatch(/\b(une|un|région|le|la|des)\b/i);
      }
      expect(en).not.toMatch(/Matériaux en polygones|Ajouter une région/);
    } finally {
      definirLangue('fr');
    }
  });

  it('entrées et note en anglais : pas de « région » ni de « polygone » français', () => {
    definirLangue('en');
    try {
      const { calcul, r } = calculer({ ...impose(), regions: [LENTILLE] });
      const texte = JSON.stringify(blocEntrees(calcul)) + JSON.stringify(noteDuCalcul(calcul, r, cartouche));
      expect(texte).toContain('Region');
      // Les classes SVG « couche » ne sont pas du texte : seuls les libellés français comptent.
      expect(texte).not.toMatch(/Région|région|Couche /);
    } finally {
      definirLangue('fr');
    }
  }, 60000);
});
