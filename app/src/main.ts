/**
 * Cablage de l'interface de stabilite de talus.
 *
 * Ce module ne calcule RIEN : il tient la saisie, appelle le noyau par `form`,
 * et confie la mise en forme aux modules purs. La generation n'est qu'un champ
 * de la saisie : la basculer ne touche a aucune valeur saisie.
 */

import {
  blocsEnTexte,
  brancherFeuilles,
  definirLangue,
  echapper,
  langueDuDocument,
  lireNombre,
  noteDeCalculHtml, telechargerNotePdf,
  notationHtml,
  ouvrirOuTelecharger,
  resultatsEnCsv,
  svgAutonome,
  telecharger,
  type BarreFeuilles,
  type Json,
  avertissement2eGeneration,
  avertissementAnnexeLu,
} from 'aedificium-ui';
import {
  CHOIX_MODE_CERCLE,
  type ModeCercle,
  lireSaisie,
  nappeHorizontale,
  relire,
  saisieParDefaut,
  serialiser,
  talusType,
  verifier,
  type BandeSaisie,
  type Calcul,
  type CoucheSaisie,
  type PointSaisi,
  type RegionSaisie,
  type RenfortSaisie,
  type Resultat,
  type Saisie,
  CHOIX_TYPE_RENFORT,
} from './form';
import { coupe, vueGouvernante, vuesDisponibles } from './dessin';
import { classeurDuCalcul, fichierExcel, TYPE_XLSX } from './excel';
import { STYLES_TRACE } from './export';
import { noteDuCalcul } from './note';
import { textes } from './textes';
import { aide, attributAide } from './aides';
import { blocEntrees, blocsResultat, messageDErreur, renfortsHtml, tranchesHtml, verdictsHtml, voletsHtml } from './vue';
import './style.css';
import { brancherAides, brancherColonnes, langueCourante } from 'aedificium-ui';

// La langue d'abord : tout rendu la lit (`index.html` ou `en/index.html`).
definirLangue(langueDuDocument(document));

const CLE_SAISIE = 'stabilite-talus/saisie';
const CLE_CARTOUCHE = 'stabilite-talus:cartouche';

function exige<T extends Element>(selecteur: string): T {
  const e = document.querySelector<T>(selecteur);
  if (e === null) throw new Error(textes().page.elementAbsent(selecteur));
  return e;
}

const formulaire = exige<HTMLFormElement>('#formulaire');

// Infobulles d'aide des champs (aedificium-ui) : survol du libelle, focus au clavier, toucher.
// Delegation sur la racine : les listes regenerees gardent leur aide.
brancherAides(formulaire, aide);
const zones = {
  erreur: exige<HTMLElement>('[data-role="erreur"]'),
  profil: exige<HTMLElement>('[data-role="profil"]'),
  piezo: exige<HTMLElement>('[data-role="piezo"]'),
  polyligne: exige<HTMLElement>('[data-role="polyligne"]'),
  bandes: exige<HTMLElement>('[data-role="bandes"]'),
  couches: exige<HTMLElement>('[data-role="couches"]'),
  regions: exige<HTMLElement>('[data-role="regions"]'),
  renforts: exige<HTMLElement>('[data-role="renforts"]'),
  vues: exige<HTMLElement>('[data-role="vues"]'),
  coupe: exige<HTMLElement>('[data-role="coupe"]'),
  tranches: exige<HTMLElement>('[data-role="tranches"]'),
  verdicts: exige<HTMLElement>('[data-role="verdicts"]'),
  volets: exige<HTMLElement>('[data-role="volets"]'),
};
const champProjet = exige<HTMLInputElement>('[data-role="projet"]');
const champElement = exige<HTMLInputElement>('[data-role="element"]');

function charger(): Saisie | null {
  try {
    const t = window.localStorage.getItem(CLE_SAISIE);
    return t === null ? null : relire(t);
  } catch {
    return null;
  }
}

function memoriser(): void {
  try {
    window.localStorage.setItem(CLE_SAISIE, serialiser(saisie));
  } catch {
    // Stockage indisponible : la page fonctionne sans.
  }
}

function lireCartouche(): { projet: string; element: string } {
  try {
    const t = window.localStorage.getItem(CLE_CARTOUCHE);
    if (t === null) return { projet: '', element: '' };
    const c = JSON.parse(t) as { projet?: unknown; element?: unknown };
    return {
      projet: typeof c.projet === 'string' ? c.projet : '',
      element: typeof c.element === 'string' ? c.element : '',
    };
  } catch {
    return { projet: '', element: '' };
  }
}

let saisie: Saisie = charger() ?? saisieParDefaut();

/**
 * Feuilles de calcul d'un projet de la suite. Dans un projet, chaque saisie
 * va dans la feuille courante, pas dans la memoire « hors projet » de l'app.
 */
let barre: BarreFeuilles | null = null;

interface Dernier {
  calcul: Calcul;
  resultat: Resultat;
}
let dernier: Dernier | null = null;
/** Vue du dessin : 'caracteristique' ou le nom d'une combinaison. */
let vue: string | null = null;

type Racine = Record<string, unknown>;
type ChampCouche = 'nom' | 'base' | 'gamma' | 'gammaSat' | 'phi' | 'c' | 'cu';
const CHAMPS_COUCHE: readonly string[] = ['nom', 'base', 'gamma', 'gammaSat', 'phi', 'c', 'cu'];
type ChampRegion = 'nom' | 'gamma' | 'gammaSat' | 'phi' | 'c' | 'cu';
const CHAMPS_REGION: readonly string[] = ['nom', 'gamma', 'gammaSat', 'phi', 'c', 'cu'];
const CHAMPS_BANDE: readonly string[] = ['x0', 'x1', 'q', 'nature'];
type ChampRenfort = 'type' | 'sens' | 'x0' | 'y0' | 'L' | 'inclinaison' | 'Rt' | 'rpo' | 'longueurLibre' | 'Rtete';
const CHAMPS_RENFORT: readonly string[] = ['type', 'sens', 'x0', 'y0', 'L', 'inclinaison', 'Rt', 'rpo', 'longueurLibre', 'Rtete'];

function boutons(selecteur: string): HTMLButtonElement[] {
  return [...formulaire.querySelectorAll<HTMLButtonElement>(selecteur)];
}

/** Recopie la saisie dans les champs `data-champ`, puis redessine les listes. */
function ecrireSaisie(): void {
  for (const e of formulaire.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-champ]')) {
    const cle = e.dataset.champ;
    if (cle === undefined) continue;
    const v = (saisie as unknown as Racine)[cle];
    // Une liste (polyligne) se dessine dans sa zone : son marquage `data-champ` ne recoit pas de valeur.
    if (Array.isArray(v)) continue;
    if (e instanceof HTMLInputElement && e.type === 'checkbox') e.checked = v === true;
    else e.value = String(v);
  }
  dessinerListes();
  ajusterAffichage();
}

/** Liste de points d'apres le nom porte par la ligne (profil par defaut). */
function listeDePoints(nom: string | undefined): PointSaisi[] {
  if (nom === 'piezo') return saisie.piezo;
  return nom === 'polyligne' ? saisie.polyligne : saisie.profil;
}

function ligneDePoint(liste: 'profil' | 'piezo' | 'polyligne', p: PointSaisi, i: number): string {
  const t = textes().page;
  const cellule = (coord: 'x' | 'y'): string =>
    `<td><input type="text" inputmode="decimal" data-liste="${liste}" data-index="${i}" data-coord="${coord}" value="${echapper(p[coord])}" aria-label="${coord}, point ${i + 1}" /></td>`;
  return `<tr>${cellule('x')}${cellule('y')}<td><button type="button" data-action="retirer-point" data-liste="${liste}" data-index="${i}" aria-label="${t.retirerPoint(i + 1)}">×</button></td></tr>`;
}

function ligneDeBande(b: BandeSaisie, i: number): string {
  const t = textes();
  const cellule = (cle: 'x0' | 'x1' | 'q', aria: string): string =>
    `<td><input type="text" inputmode="decimal" data-bande="${i}" data-champ-bande="${cle}" value="${echapper(b[cle])}" aria-label="${aria}, ${t.page.surcharge(i + 1)}" /></td>`;
  const nature = (valeur: 'G' | 'Q'): string => (b.nature === valeur ? ' selected' : '');
  const champs = t.refus.champsBande;
  return `<tr>${cellule('x0', champs.x0)}${cellule('x1', champs.x1)}${cellule('q', champs.q)}
    <td><select data-bande="${i}" data-champ-bande="nature" aria-label="${t.page.nature}, ${t.page.surcharge(i + 1)}"><option value="G"${nature('G')}>G</option><option value="Q"${nature('Q')}>Q</option></select></td>
    <td><button type="button" data-action="retirer-bande" data-bande="${i}" aria-label="${t.page.retirerSurcharge(i + 1)}">×</button></td></tr>`;
}

/** Un bloc par couche (pas de tableau) : nom, comportement, cote de base, poids, puis φ’ et c’ ou c_u. */
function blocCouche(c: CoucheSaisie, i: number): string {
  const n = i + 1;
  const t = textes().page;
  const draine = c.drainage === 'draine';
  const champ = (cle: Exclude<ChampCouche, 'nom'>, libelle: string, aria: string): string =>
    `<label><span${attributAide(`couche/${cle}`)}>${libelle}</span><input type="text" inputmode="decimal" data-couche="${i}" data-champ-couche="${cle}" value="${echapper(c[cle])}" aria-label="${t.champCouche(aria, n)}" /></label>`;
  return `<fieldset>
    <legend>${t.couche(n)}</legend>
    <label><span>${t.nom}</span><input type="text" data-couche="${i}" data-champ-couche="nom" value="${echapper(c.nom)}" aria-label="${t.nomCouche(n)}" /></label>
    <div class="boutons">
      <button type="button" data-couche="${i}" data-drainage="draine" aria-pressed="${draine}">${t.drainee}</button>
      <button type="button" data-couche="${i}" data-drainage="non_draine" aria-pressed="${!draine}">${t.nonDrainee}</button>
      <button type="button" data-action="retirer-couche" data-couche="${i}" aria-label="${t.retirerCouche(n)}">${t.retirer}</button>
    </div>
    ${champ('base', t.coteBaseLibelle, t.coteBase)}
    <label><span${attributAide('couche/gamma')}>γ (kN/m³)</span><input type="text" inputmode="decimal" data-couche="${i}" data-champ-couche="gamma" value="${echapper(c.gamma)}" aria-label="${t.champCouche('γ', n)}" /></label>
    <label><span${attributAide('couche/gammaSat')}>γ<sub>sat</sub> (kN/m³)</span><input type="text" inputmode="decimal" data-couche="${i}" data-champ-couche="gammaSat" value="${echapper(c.gammaSat)}" aria-label="${t.champCouche('γsat', n)}" /></label>
    ${draine ? champ('phi', 'φ’<sub>k</sub> (°)', 'φ’k') + champ('c', 'c’<sub>k</sub> (kPa)', 'c’k') : champ('cu', 'c<sub>u,k</sub> (kPa)', 'c_u,k')}
  </fieldset>`;
}

/** Une ligne du contour d'un polygone (B5c) : x et y du point j de la region i. */
function ligneDePointRegion(i: number, p: PointSaisi, j: number): string {
  const t = textes().page;
  const cellule = (coord: 'x' | 'y'): string =>
    `<td><input type="text" inputmode="decimal" data-region="${i}" data-coord="${coord}" data-index="${j}" value="${echapper(p[coord])}" aria-label="${coord}, ${t.region(i + 1)}, ${j + 1}" /></td>`;
  return `<tr>${cellule('x')}${cellule('y')}<td><button type="button" data-action="retirer-point-region" data-region="${i}" data-index="${j}" aria-label="${t.retirerPointRegion(j + 1, i + 1)}">×</button></td></tr>`;
}

/** Un bloc par region (B5b-like) : nom, comportement, parametres comme une couche, puis le contour en tableau. */
function blocRegion(g: RegionSaisie, i: number): string {
  const n = i + 1;
  const t = textes().page;
  const draine = g.drainage === 'draine';
  const champ = (cle: Exclude<ChampRegion, 'nom'>, libelle: string, aria: string): string =>
    `<label><span${attributAide(`couche/${cle}`)}>${libelle}</span><input type="text" inputmode="decimal" data-region="${i}" data-champ-region="${cle}" value="${echapper(g[cle])}" aria-label="${t.champRegion(aria, n)}" /></label>`;
  const contour = g.contour.map((p, j) => ligneDePointRegion(i, p, j)).join('');
  return `<fieldset>
    <legend>${t.region(n)}</legend>
    <label><span>${t.nom}</span><input type="text" data-region="${i}" data-champ-region="nom" value="${echapper(g.nom)}" aria-label="${t.nomRegion(n)}" /></label>
    <div class="boutons">
      <button type="button" data-region="${i}" data-drainage="draine" aria-pressed="${draine}">${t.drainee}</button>
      <button type="button" data-region="${i}" data-drainage="non_draine" aria-pressed="${!draine}">${t.nonDrainee}</button>
      <button type="button" data-action="retirer-region" data-region="${i}" aria-label="${t.retirerRegion(n)}">${t.retirer}</button>
    </div>
    <label><span${attributAide('couche/gamma')}>γ (kN/m³)</span><input type="text" inputmode="decimal" data-region="${i}" data-champ-region="gamma" value="${echapper(g.gamma)}" aria-label="${t.champRegion('γ', n)}" /></label>
    <label><span${attributAide('couche/gammaSat')}>γ<sub>sat</sub> (kN/m³)</span><input type="text" inputmode="decimal" data-region="${i}" data-champ-region="gammaSat" value="${echapper(g.gammaSat)}" aria-label="${t.champRegion('γsat', n)}" /></label>
    ${draine ? champ('phi', 'φ’<sub>k</sub> (°)', 'φ’k') + champ('c', 'c’<sub>k</sub> (kPa)', 'c’k') : champ('cu', 'c<sub>u,k</sub> (kPa)', 'c_u,k')}
    <table class="points">
      <thead><tr><th scope="col" class="n">x</th><th scope="col" class="n">y</th><th scope="col"><span class="clause">${t.retirer}</span></th></tr></thead>
      <tbody>${contour}</tbody>
    </table>
    <div class="boutons">
      <button type="button" data-action="ajouter-point-region" data-region="${i}">${t.ajouterPoint}</button>
    </div>
  </fieldset>`;
}

/** Un bloc par renfort (B5d) : type et sens, tete, longueur, inclinaison, resistances ; longueur libre et R_tete selon le type. */
function blocRenfort(g: RenfortSaisie, i: number): string {
  const n = i + 1;
  const t = textes().page;
  const aria = (libelle: string): string => libelle.replace(/<[^>]+>/g, '');
  const champ = (cle: Exclude<ChampRenfort, 'type' | 'sens'>): string =>
    `<label><span${attributAide(`renfort/${cle}`)}>${t.libellesRenfort[cle]}</span><input type="text" inputmode="decimal" data-renfort="${i}" data-champ-renfort="${cle}" value="${echapper(g[cle])}" aria-label="${t.champRenfort(aria(t.libellesRenfort[cle]), n)}" /></label>`;
  const types = CHOIX_TYPE_RENFORT.map((v) => `<option value="${v}"${g.type === v ? ' selected' : ''}>${t.typesRenfort[v]}</option>`).join('');
  const sens = (v: 'droite' | 'gauche', libelle: string): string => `<option value="${v}"${g.sens === v ? ' selected' : ''}>${libelle}</option>`;
  return `<fieldset>
    <legend>${t.renfort(n)}</legend>
    <label><span${attributAide('renfort/type')}>${t.typeRenfort}</span><select data-renfort="${i}" data-champ-renfort="type" aria-label="${t.champRenfort(t.typeRenfort, n)}">${types}</select></label>
    <label><span${attributAide('renfort/sens')}>${t.sensRenfort}</span><select data-renfort="${i}" data-champ-renfort="sens" aria-label="${t.champRenfort(t.sensRenfort, n)}">${sens('droite', t.sensDroite)}${sens('gauche', t.sensGauche)}</select></label>
    ${champ('x0')}${champ('y0')}${champ('L')}${champ('inclinaison')}${champ('Rt')}${champ('rpo')}
    ${g.type === 'tirant' ? champ('longueurLibre') : ''}
    ${g.type === 'geosynthetique' ? '' : champ('Rtete')}
    <div class="boutons">
      <button type="button" data-action="retirer-renfort" data-renfort="${i}" aria-label="${t.retirerRenfort(n)}">${t.retirer}</button>
    </div>
  </fieldset>`;
}

/** Les listes se redessinent quand leurs lignes changent ; une saisie ne les redessine pas (le curseur resterait perdu). */
function dessinerListes(): void {
  zones.renforts.innerHTML = saisie.renforts.map((g, i) => blocRenfort(g, i)).join('');
  zones.regions.innerHTML = saisie.regions.map((g, i) => blocRegion(g, i)).join('');
  zones.profil.innerHTML = saisie.profil.map((p, i) => ligneDePoint('profil', p, i)).join('');
  zones.piezo.innerHTML = saisie.piezo.map((p, i) => ligneDePoint('piezo', p, i)).join('');
  zones.polyligne.innerHTML = saisie.polyligne.map((p, i) => ligneDePoint('polyligne', p, i)).join('');
  zones.bandes.innerHTML = saisie.bandes.map((b, i) => ligneDeBande(b, i)).join('');
  zones.couches.innerHTML = saisie.couches.map((c, i) => blocCouche(c, i)).join('');
}

function montrerErreur(message: string | null): void {
  zones.erreur.hidden = message === null;
  zones.erreur.innerHTML = message === null ? '' : notationHtml(message);
}

/** Les lignes qui dependent d'un choix s'affichent avec lui ; leur valeur reste en memoire. */
function ajusterAffichage(): void {
  for (const b of boutons('[data-generation]')) {
    b.setAttribute('aria-pressed', String(b.dataset.generation === saisie.generation));
  }
  const bandeau = document.querySelector<HTMLElement>('[data-role="bandeau-2e-gen"]');
  if (bandeau !== null) {
    bandeau.hidden = saisie.generation !== '2e';
    bandeau.textContent = avertissement2eGeneration();
  }
  const bandeauLu = document.querySelector<HTMLElement>('[data-role="bandeau-annexe"]');
  if (bandeauLu !== null) {
    bandeauLu.textContent = avertissementAnnexeLu(false);
    bandeauLu.hidden = saisie.generation !== '1re' || saisie.profilNormatif !== 'lu' || bandeauLu.textContent === '';
  }
  for (const b of boutons('[data-cercle]')) {
    b.setAttribute('aria-pressed', String(b.dataset.cercle === saisie.modeCercle));
  }
  for (const g of formulaire.querySelectorAll<HTMLElement>('[data-groupe]')) {
    g.hidden = g.dataset.groupe !== saisie.generation;
  }
  for (const z of formulaire.querySelectorAll<HTMLElement>('[data-si-cercle]')) {
    z.hidden = z.dataset.siCercle !== saisie.modeCercle;
  }
  for (const z of formulaire.querySelectorAll<HTMLElement>('[data-si-profil]')) {
    z.hidden = z.dataset.siProfil !== saisie.profilNormatif;
  }
  for (const z of formulaire.querySelectorAll<HTMLElement>('[data-si-nappe]')) {
    z.hidden = !saisie.avecNappe;
  }
  // ANB 2022 : l'approche est DA1, liste grisee (`lireSaisie` passe DA1 de toute facon).
  const approche = formulaire.querySelector<HTMLSelectElement>('[data-champ="approche1"]');
  if (approche !== null) {
    const anb = saisie.profilNormatif === 'anb2022';
    approche.disabled = anb;
    if (anb) approche.value = 'DA1';
  }
}

function optionsDessin(): { cotes: boolean; tranches: boolean } {
  return {
    cotes: exige<HTMLInputElement>('[data-option="cotes"]').checked,
    tranches: exige<HTMLInputElement>('[data-option="tranches"]').checked,
  };
}

const libelleVue = (v: string): string => (v === 'caracteristique' ? textes().page.caracteristique : v);

function dessinerVues(): void {
  const vues = dernier === null ? [] : vuesDisponibles(dernier.resultat);
  if (dernier !== null && (vue === null || !vues.includes(vue))) vue = vueGouvernante(dernier.resultat);
  zones.vues.innerHTML = vues
    .map((v) => `<button type="button" data-vue="${echapper(v)}" aria-pressed="${v === vue}">${echapper(libelleVue(v))}</button>`)
    .join('');
}

function renduDessin(): void {
  if (dernier === null || vue === null) {
    zones.coupe.innerHTML = '';
    zones.tranches.innerHTML = '';
    return;
  }
  zones.coupe.innerHTML = coupe(dernier.calcul, dernier.resultat, vue, optionsDessin());
  zones.tranches.innerHTML = tranchesHtml(dernier.resultat, vue) + renfortsHtml(dernier.calcul, dernier.resultat, vue);
}

function viderResultats(): void {
  dernier = null;
  vue = null;
  zones.vues.innerHTML = '';
  zones.verdicts.innerHTML = '';
  zones.volets.innerHTML = '';
  renduDessin();
}

function recalculer(): void {
  if (barre?.dansUnProjet()) barre.signaler();
  else memoriser();
  ajusterAffichage();
  const lecture = lireSaisie(saisie);
  if (!lecture.ok) {
    montrerErreur(lecture.message);
    viderResultats();
    return;
  }
  let resultat: Resultat;
  try {
    resultat = verifier(lecture.calcul);
  } catch (e) {
    montrerErreur(messageDErreur(e));
    viderResultats();
    return;
  }
  montrerErreur(null);
  dernier = { calcul: lecture.calcul, resultat };
  zones.verdicts.innerHTML = verdictsHtml(resultat);
  zones.volets.innerHTML = voletsHtml(resultat);
  dessinerVues();
  renduDessin();
}

/** Une saisie dans un champ : point, couche, surcharge ou champ simple. Les listes ne se redessinent pas ici. */
function lireEdition(cible: EventTarget | null): void {
  if (!(cible instanceof HTMLInputElement || cible instanceof HTMLSelectElement)) return;
  const d = cible.dataset;

  if (d.renfort !== undefined && d.champRenfort !== undefined) {
    const g = saisie.renforts[Number(d.renfort)];
    if (g === undefined || !CHAMPS_RENFORT.includes(d.champRenfort)) return;
    if (d.champRenfort === 'type') {
      g.type = CHOIX_TYPE_RENFORT.includes(cible.value as RenfortSaisie['type']) ? (cible.value as RenfortSaisie['type']) : 'geosynthetique';
      dessinerListes();
    } else if (d.champRenfort === 'sens') {
      g.sens = cible.value === 'gauche' ? 'gauche' : 'droite';
    } else {
      g[d.champRenfort as Exclude<ChampRenfort, 'type' | 'sens'>] = cible.value;
    }
  } else if (d.region !== undefined && d.coord !== undefined && d.index !== undefined) {
    const p = saisie.regions[Number(d.region)]?.contour[Number(d.index)];
    if (p === undefined) return;
    if (d.coord === 'x') p.x = cible.value;
    else p.y = cible.value;
  } else if (d.region !== undefined && d.champRegion !== undefined) {
    const g = saisie.regions[Number(d.region)];
    if (g === undefined || !CHAMPS_REGION.includes(d.champRegion)) return;
    g[d.champRegion as ChampRegion] = cible.value;
  } else if (d.coord !== undefined && d.index !== undefined) {
    const liste = listeDePoints(d.liste);
    const p = liste[Number(d.index)];
    if (p === undefined) return;
    if (d.coord === 'x') p.x = cible.value;
    else p.y = cible.value;
  } else if (d.couche !== undefined && d.champCouche !== undefined) {
    const c = saisie.couches[Number(d.couche)];
    if (c === undefined || !CHAMPS_COUCHE.includes(d.champCouche)) return;
    c[d.champCouche as ChampCouche] = cible.value;
  } else if (d.bande !== undefined && d.champBande !== undefined) {
    const b = saisie.bandes[Number(d.bande)];
    if (b === undefined || !CHAMPS_BANDE.includes(d.champBande)) return;
    if (d.champBande === 'nature') b.nature = cible.value === 'Q' ? 'Q' : 'G';
    else b[d.champBande as 'x0' | 'x1' | 'q'] = cible.value;
  } else if (d.champ !== undefined) {
    const valeur = cible instanceof HTMLInputElement && cible.type === 'checkbox' ? cible.checked : cible.value;
    (saisie as unknown as Racine)[d.champ] = valeur;
    if (d.champ === 'avecNappe' || d.champ === 'profilNormatif') ajusterAffichage();
  } else {
    return;
  }
  recalculer();
}

formulaire.addEventListener('input', (evenement) => lireEdition(evenement.target));

for (const option of document.querySelectorAll<HTMLInputElement>('[data-option]')) {
  option.addEventListener('input', () => renduDessin());
}

function cartouche(): { projet: string; element: string; date: string } {
  return {
    projet: champProjet.value,
    element: champElement.value,
    date: new Date().toISOString().slice(0, 10),
  };
}

/** Lit un champ de la fiche « Talus type ». */
function nombreDuTalusType(type: string): number | null {
  return lireNombre(exige<HTMLInputElement>(`[data-type="${type}"]`).value);
}

/** Nombre ecrit comme a la saisie : virgule decimale, sans zero inutile. */
function nombreSaisi(v: number): string {
  return String(Math.round(v * 1000) / 1000).replace('.', ',');
}

/** Point ajoute : 5 m apres le dernier, a la meme cote ; (0 ; 0) si la liste est vide ou illisible. */
function pointSuivant(liste: { x: string; y: string }[]): { x: string; y: string } {
  const der = liste[liste.length - 1];
  const x = der === undefined ? null : lireNombre(der.x);
  return x === null || der === undefined ? { x: '0', y: '0' } : { x: nombreSaisi(x + 5), y: der.y };
}

document.addEventListener('click', (evenement) => {
  const cible = evenement.target;
  if (!(cible instanceof HTMLElement)) return;
  const d = cible.dataset;

  if (d.generation === '1re' || d.generation === '2e') {
    saisie.generation = d.generation;
    ecrireSaisie();
    return recalculer();
  }

  if (CHOIX_MODE_CERCLE.includes(d.cercle as ModeCercle)) {
    saisie.modeCercle = d.cercle as ModeCercle;
    ajusterAffichage();
    return recalculer();
  }

  if (d.region !== undefined && (d.drainage === 'draine' || d.drainage === 'non_draine')) {
    const g = saisie.regions[Number(d.region)];
    if (g === undefined) return;
    g.drainage = d.drainage;
    dessinerListes();
    return recalculer();
  }
  if (d.drainage === 'draine' || d.drainage === 'non_draine') {
    const c = saisie.couches[Number(d.couche)];
    if (c === undefined) return;
    c.drainage = d.drainage;
    dessinerListes();
    return recalculer();
  }

  if (d.vue !== undefined) {
    vue = d.vue;
    dessinerVues();
    return renduDessin();
  }

  const action = d.action;
  if (action === undefined) return;

  if (action === 'ajouter-renfort') {
    // Un géosynthétique horizontal, tiré vers la gauche depuis la face : à ajuster, la coupe dépend du talus.
    saisie.renforts.push({
      type: 'geosynthetique',
      x0: '12',
      y0: '1.5',
      L: '20',
      inclinaison: '0',
      sens: 'gauche',
      Rt: '100',
      rpo: '10',
      longueurLibre: '0',
      Rtete: '',
    });
    dessinerListes();
    return recalculer();
  }
  if (action === 'retirer-renfort') {
    const i = Number(d.renfort);
    if (Number.isInteger(i)) saisie.renforts.splice(i, 1);
    dessinerListes();
    return recalculer();
  }
  if (action === 'ajouter-region') {
    // Un triangle sous le terrain, aux parametres du sable par defaut : a ajuster.
    saisie.regions.push({
      nom: '',
      drainage: 'draine',
      gamma: '18',
      gammaSat: '19',
      phi: '30',
      c: '0',
      cu: '',
      contour: [
        { x: '0', y: '0' },
        { x: '5', y: '0' },
        { x: '5', y: '-2' },
      ],
    });
    dessinerListes();
    return recalculer();
  }
  if (action === 'retirer-region') {
    const i = Number(d.region);
    if (Number.isInteger(i)) saisie.regions.splice(i, 1);
    dessinerListes();
    return recalculer();
  }
  if (action === 'ajouter-point-region') {
    const g = saisie.regions[Number(d.region)];
    if (g !== undefined) g.contour.push(pointSuivant(g.contour));
    dessinerListes();
    return recalculer();
  }
  if (action === 'retirer-point-region') {
    const g = saisie.regions[Number(d.region)];
    const j = Number(d.index);
    if (g !== undefined && Number.isInteger(j)) g.contour.splice(j, 1);
    dessinerListes();
    return recalculer();
  }

  if (action === 'ajouter-point') {
    saisie.profil.push(pointSuivant(saisie.profil));
    dessinerListes();
    return recalculer();
  }
  if (action === 'ajouter-point-polyligne') {
    saisie.polyligne.push(pointSuivant(saisie.polyligne));
    dessinerListes();
    return recalculer();
  }
  if (action === 'ajouter-point-nappe') {
    saisie.piezo.push(pointSuivant(saisie.piezo));
    dessinerListes();
    return recalculer();
  }
  if (action === 'retirer-point') {
    const liste = listeDePoints(d.liste);
    const i = Number(d.index);
    if (Number.isInteger(i)) liste.splice(i, 1);
    dessinerListes();
    return recalculer();
  }
  if (action === 'talus-type') {
    const H = nombreDuTalusType('H');
    const n = nombreDuTalusType('n');
    const crete = nombreDuTalusType('crete');
    const pied = nombreDuTalusType('pied');
    if (H === null || n === null || crete === null || pied === null) {
      return montrerErreur(textes().page.talusType);
    }
    saisie.profil = talusType(H, n, crete, pied);
    dessinerListes();
    return recalculer();
  }
  if (action === 'nappe-horizontale') {
    const y = exige<HTMLInputElement>('[data-role="cote-horizontale"]').value;
    saisie.piezo = nappeHorizontale(y, saisie.profil);
    dessinerListes();
    return recalculer();
  }
  if (action === 'ajouter-couche') {
    // Une nouvelle couche reprend la derniere, 10 m plus bas : la saisie reste calculable.
    const der = saisie.couches[saisie.couches.length - 1];
    const base = der === undefined ? null : lireNombre(der.base);
    saisie.couches.push(
      der === undefined || base === null
        ? { nom: '', drainage: 'draine', base: '-20', gamma: '19', gammaSat: '20', phi: '30', c: '0', cu: '' }
        : { ...der, nom: '', base: nombreSaisi(base - 10) }
    );
    dessinerListes();
    return recalculer();
  }
  if (action === 'retirer-couche') {
    const i = Number(d.couche);
    if (Number.isInteger(i)) saisie.couches.splice(i, 1);
    dessinerListes();
    return recalculer();
  }
  if (action === 'ajouter-bande') {
    // Une bande de 5 m au debut du profil, 10 kPa variable : a ajuster.
    const x0 = lireNombre(saisie.profil[0]?.x ?? '') ?? 0;
    saisie.bandes.push({ x0: nombreSaisi(x0 + 1), x1: nombreSaisi(x0 + 6), q: '10', nature: 'Q' });
    dessinerListes();
    return recalculer();
  }
  if (action === 'retirer-bande') {
    const i = Number(d.bande);
    if (Number.isInteger(i)) saisie.bandes.splice(i, 1);
    dessinerListes();
    return recalculer();
  }
  if (action === 'enregistrer') {
    return telecharger('stabilite-talus.json', serialiser(saisie), 'application/json;charset=utf-8');
  }
  if (action === 'reinitialiser') {
    saisie = saisieParDefaut();
    ecrireSaisie();
    return recalculer();
  }

  if (!action.startsWith('exporter-')) return;
  if (dernier === null || vue === null) return montrerErreur(textes().messages.rienAExporter);
  const e = dernier;
  if (action === 'exporter-coupe') {
    const trace = coupe(e.calcul, e.resultat, vue, optionsDessin());
    telecharger('stabilite-talus-coupe.svg', svgAutonome(trace, STYLES_TRACE), 'image/svg+xml;charset=utf-8');
  } else if (action === 'exporter-excel') {
    const classeur = classeurDuCalcul(e.calcul, e.resultat, {
      titre: exige<HTMLElement>('header h1').textContent ?? 'stabilite-talus',
      ...cartouche(),
    });
    const f = fichierExcel(classeur, e.resultat.generation);
    telecharger(f.nom, f.octets, TYPE_XLSX);
  } else if (action === 'exporter-resultats') {
    const blocs = [blocEntrees(e.calcul), ...blocsResultat(e.resultat)];
    telecharger('stabilite-talus-resultats.csv', resultatsEnCsv(blocsEnTexte(blocs)), 'text/csv;charset=utf-8');
  } else if (action === 'exporter-note' || action === 'exporter-note-pdf') {
    const note = noteDuCalcul(e.calcul, e.resultat, cartouche());
    const noteCalc = note;
    // PDF construit au clic ; en cas d'echec, la note HTML prend le relais.
    if (action === 'exporter-note-pdf') void telechargerNotePdf('stabilite-talus-note.pdf', noteCalc, STYLES_TRACE).catch(() => ouvrirOuTelecharger('stabilite-talus-note.html', noteDeCalculHtml(noteCalc, STYLES_TRACE)));
    else ouvrirOuTelecharger('stabilite-talus-note.html', noteDeCalculHtml(noteCalc, STYLES_TRACE));
  }
});

exige<HTMLInputElement>('[data-role="ouvrir"]').addEventListener('change', async (e) => {
  const entree = e.target as HTMLInputElement;
  const f = entree.files?.[0];
  entree.value = '';
  if (f === undefined) return;
  try {
    saisie = relire(await f.text());
  } catch (err) {
    return montrerErreur(messageDErreur(err));
  }
  ecrireSaisie();
  recalculer();
});

const cartoucheMemorise = lireCartouche();
champProjet.value = cartoucheMemorise.projet;
champElement.value = cartoucheMemorise.element;
for (const champ of [champProjet, champElement]) {
  champ.addEventListener('input', () => {
    try {
      window.localStorage.setItem(CLE_CARTOUCHE, JSON.stringify({ projet: champProjet.value, element: champElement.value }));
    } catch {
      // Stockage indisponible : la page fonctionne sans.
    }
  });
}

barre = brancherFeuilles({
  app: 'stabilite-talus',
  nomApp: exige<HTMLElement>('header h1').textContent ?? 'stabilite-talus',
  conteneur: exige<HTMLElement>('[data-role="feuilles"]'),
  lire: () => JSON.parse(serialiser(saisie)) as Json,
  charger: (d) => {
    saisie = d === null ? saisieParDefaut() : relire(JSON.stringify(d));
    ecrireSaisie();
    recalculer();
  },
});

ecrireSaisie();
recalculer();

/**
 * Colonnes redimensionnables (aedificium-ui) : la saisie et les resultats se partagent la largeur au
 * gre de l'utilisateur, largeurs gardees dans ce navigateur, double-clic pour revenir
 * aux largeurs par defaut. Seulement au-dessus de 60rem ; en dessous, la feuille de
 * style empile les colonnes et rien n'est applique.
 */
const grille = document.querySelector('main');
if (grille instanceof HTMLElement) {
  brancherColonnes(grille, {
    cle: 'stabilite-talus',
    minimums: [320, 400],
    actifSi: '(min-width: 60.01rem)',
    libelle:
      langueCourante() === 'en'
        ? 'Drag to resize the columns; double-click: default widths'
        : 'Tirer pour redimensionner les colonnes ; double-clic : largeurs par défaut',
  });
}

// Hors navigateur (tests), pas de service worker.
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  void import('./pwa').then((m) => m.enregistrerServiceWorker());
}
