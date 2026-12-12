/**
 * MODE DÉMO — données d'exemple 100 % inventées (noms, téléphones, adresses fictifs).
 * Les dates sont calculées par rapport au jour où les données sont créées.
 */
import { addDays, format, startOfWeek } from 'date-fns';

import { computeDateEcheance } from '@/lib/dates';
import { computeTotals } from '@/lib/format';
import type {
  AccessCode,
  AppUser,
  Bailleur,
  Contact,
  ContactCategory,
  ContactPhone,
  Expense,
  ExpenseCategory,
  ExpenseStatus,
  LieuType,
  PaymentMethod,
  Report,
  ReportLine,
  WorkOrder,
  WorkOrderStatus,
} from '@/types/models';

import type { DemoState } from './store';

export const DEMO_UIDS = {
  admin: 'demo-admin',
  secretaire: 'demo-secretaire',
  ouvrier1: 'demo-ouvrier-1',
  ouvrier2: 'demo-ouvrier-2',
  ouvrier3: 'demo-ouvrier-3',
} as const;

const iso = (d: Date) => format(d, 'yyyy-MM-dd');

/** Texte de recherche normalisé (minuscules, sans accents). */
export function normalizeSearch(...parts: (string | undefined | null)[]): string {
  return parts
    .filter(Boolean)
    .join(' ')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

export function buildSeed(): DemoState {
  const now = Date.now();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const monday = startOfWeek(today, { weekStartsOn: 1 });
  const dayIso = (offset: number) => iso(addDays(today, offset));
  const slot = (dayFromMonday: number, hour: number, minutes = 0, durationH = 1.5) => {
    const start = addDays(monday, dayFromMonday);
    start.setHours(hour, minutes, 0, 0);
    return { start: start.getTime(), end: start.getTime() + durationH * 3_600_000 };
  };

  /* ---------------- Utilisateurs ---------------- */
  const users: AppUser[] = [
    { uid: DEMO_UIDS.admin, email: 'admin@spm-demo.fr', displayName: 'Marc Delorme', role: 'admin', phone: '06 00 00 10 01', color: '#1F6FEB', active: true, createdAt: now - 400 * 86_400_000 },
    { uid: DEMO_UIDS.secretaire, email: 'secretaire@spm-demo.fr', displayName: 'Sophie Garnier', role: 'secretaire', phone: '06 00 00 10 02', color: '#B054D8', active: true, createdAt: now - 300 * 86_400_000, invitedBy: DEMO_UIDS.admin },
    { uid: DEMO_UIDS.ouvrier1, email: 'ouvrier1@spm-demo.fr', displayName: 'Julien Ferrand', role: 'ouvrier', phone: '06 00 00 10 03', color: '#E8590C', active: true, createdAt: now - 250 * 86_400_000, invitedBy: DEMO_UIDS.admin },
    { uid: DEMO_UIDS.ouvrier2, email: 'ouvrier2@spm-demo.fr', displayName: 'Karim Benali', role: 'ouvrier', phone: '06 00 00 10 04', color: '#2F9E44', active: true, createdAt: now - 200 * 86_400_000, invitedBy: DEMO_UIDS.admin },
    { uid: DEMO_UIDS.ouvrier3, email: 'ouvrier3@spm-demo.fr', displayName: 'Thomas Roux', role: 'ouvrier', phone: '06 00 00 10 05', color: '#0C8599', active: true, createdAt: now - 120 * 86_400_000, invitedBy: DEMO_UIDS.admin },
  ];
  const O = [DEMO_UIDS.ouvrier1, DEMO_UIDS.ouvrier2, DEMO_UIDS.ouvrier3];

  /* ---------------- Bailleurs ---------------- */
  const bailleurs: Bailleur[] = [
    { id: 'erilia', nom: 'Erilia', delaiDefautJours: 15 },
    { id: 'cdc-habitat', nom: 'CDC Habitat', delaiDefautJours: 10 },
    { id: 'batigere', nom: 'Batigère', delaiDefautJours: 15 },
    { id: 'cote-azur-habitat', nom: "Côte d'Azur Habitat", delaiDefautJours: 8 },
  ];

  /* ---------------- Bons de travaux ---------------- */
  type Row = [
    bailleur: string,
    residence: string,
    rue: string,
    cp: string,
    ville: string,
    lieu: LieuType,
    locataire: [string, string?] | null,
    objet: string,
    emisIlYa: number, // jours
    delai: number | null,
    status: WorkOrderStatus,
    rdv: [dayFromMonday: number, hour: number, min?: number] | null,
    ouvrier: number | null,
  ];
  const rows: Row[] = [
    ['Erilia', 'Les Mimosas', '12 avenue des Mimosas, Bât B, Apt 21', '06400', 'Cannes', 'logement_occupe', ['Mme Lefèvre Nadia', '06 00 00 21 11'], 'Serrure porte palière bloquée', 30, 15, 'a_planifier', null, null],
    ['Erilia', 'Les Mimosas', '12 avenue des Mimosas, Bât A', '06400', 'Cannes', 'parties_communes', null, 'Ferme-porte hall d’entrée à remplacer', 25, 15, 'devis_a_faire', null, 0],
    ['Erilia', 'Le Clos des Oliviers', '4 rue des Glycines, Apt 8', '06110', 'Le Cannet', 'logement_occupe', ['M. Morel Patrick', '06 00 00 21 12'], 'Volet roulant chambre bloqué en position basse', 20, 15, 'a_planifier', null, null],
    ['Erilia', 'Le Clos des Oliviers', '4 rue des Glycines, Apt 14', '06110', 'Le Cannet', 'logement_vide', null, 'Remise en état menuiseries avant relocation', 12, 15, 'planifie', [0, 8, 30], 0],
    ['CDC Habitat', 'Résidence Azur Parc', '27 boulevard des Pins, Bât C, Apt 42', '06000', 'Nice', 'logement_occupe', ['Mme Petit Laura', '06 00 00 21 13'], 'Crémone fenêtre séjour cassée', 18, 10, 'planifie', [1, 9], 1],
    ['CDC Habitat', 'Résidence Azur Parc', '27 boulevard des Pins, Bât A', '06000', 'Nice', 'parties_communes', null, 'Porte local poubelles ne ferme plus', 16, 10, 'a_planifier', null, null],
    ['CDC Habitat', 'Les Terrasses du Port', '8 quai des Pêcheurs, Apt 3', '06600', 'Antibes', 'logement_occupe', ['M. Garcia Antoine', '06 00 00 21 14'], 'Fourniture de 3 clés boîte aux lettres', 6, 10, 'planifie', [2, 14], 2],
    ['CDC Habitat', 'Les Terrasses du Port', '8 quai des Pêcheurs, Apt 11', '06600', 'Antibes', 'logement_occupe', ['Mme Roussel Claire', '06 00 00 21 15'], 'Porte-fenêtre balcon difficile à fermer', 14, 10, 'en_cours', [3, 10], 2],
    ['Batigère', 'Domaine des Lavandes', '15 chemin des Lavandes, Villa 6', '06130', 'Grasse', 'logement_occupe', ['M. Fontaine Rémi', '06 00 00 21 16'], 'Remplacement moteur volet roulant séjour', 22, 15, 'devis_a_faire', null, null],
    ['Batigère', 'Domaine des Lavandes', '15 chemin des Lavandes, Bât 2', '06130', 'Grasse', 'parties_communes', null, 'Serrure portail piéton à changer', 9, 15, 'planifie', [7, 9], 0],
    ['Batigère', 'Les Hauts de Grasse', '3 montée des Orangers, Apt 5', '06130', 'Grasse', 'logement_occupe', ['Mme Bernard Elise', '06 00 00 21 17'], 'Cylindre porte d’entrée à remplacer (perte de clés)', 5, 15, 'planifie', [8, 14, 30], 1],
    ["Côte d'Azur Habitat", 'Cité des Rosiers', '22 avenue des Rosiers, Bât D, Apt 17', '06210', 'Mandelieu-la-Napoule', 'logement_occupe', ['M. Lambert Yanis', '06 00 00 21 18'], 'Sangle volet roulant cassée', 15, 8, 'a_planifier', null, null],
    ["Côte d'Azur Habitat", 'Cité des Rosiers', '22 avenue des Rosiers, Bât D', '06210', 'Mandelieu-la-Napoule', 'parties_communes', null, 'Vitrage porte hall fissuré', 11, 8, 'planifie', [4, 8], 2],
    ["Côte d'Azur Habitat", 'Le Hameau du Loup', '6 allée des Cyprès, Apt 2', '06800', 'Cagnes-sur-Mer', 'logement_occupe', ['Mme Durand Inès', '06 00 00 21 19'], 'Porte de placard coulissante déraillée', 4, 8, 'planifie', [9, 10], 0],
    ["Côte d'Azur Habitat", 'Le Hameau du Loup', '6 allée des Cyprès, Apt 9', '06800', 'Cagnes-sur-Mer', 'logement_vide', null, 'Changement de serrure après départ locataire', 3, 8, 'a_planifier', null, null],
    ['Erilia', 'Les Jardins de la Croisette', '40 rue des Hortensias, Apt 31', '06400', 'Cannes', 'logement_occupe', ['M. Chevalier Bruno', '06 00 00 21 20'], 'Poignée porte-fenêtre arrachée', 2, 15, 'planifie', [10, 15], 1],
    ['Erilia', 'Les Jardins de la Croisette', '40 rue des Hortensias, Bât A', '06400', 'Cannes', 'parties_communes', null, 'Serrure PTT panneau boîtes aux lettres', 8, 15, 'planifie', [11, 9], 0],
    ['Erilia', 'Le Clos des Oliviers', '4 rue des Glycines, Apt 2', '06110', 'Le Cannet', 'logement_occupe', ['Mme Guerin Sarah', '06 00 00 21 21'], 'Double cardan volet roulant cuisine', 1, 15, 'a_planifier', null, null],
    ['CDC Habitat', 'Résidence Azur Parc', '27 boulevard des Pins, Bât B, Apt 12', '06000', 'Nice', 'logement_occupe', ['M. Perrin Hugo', '06 00 00 21 22'], 'Porte d’entrée frotte au sol', 40, 10, 'termine', [0, 14], 1],
    ['Batigère', 'Les Hauts de Grasse', '3 montée des Orangers, Apt 12', '06130', 'Grasse', 'logement_occupe', ['Mme Faure Odile', '06 00 00 21 23'], 'Remplacement serrure boîte aux lettres', 35, 15, 'facture', null, 2],
    ["Côte d'Azur Habitat", 'Cité des Rosiers', '22 avenue des Rosiers, Bât A, Apt 3', '06210', 'Mandelieu-la-Napoule', 'logement_occupe', ['M. Robin Kevin', '06 00 00 21 24'], 'Entrée d’air fenêtre chambre', 28, 8, 'termine', [1, 15], 0],
    ['Erilia', 'Les Mimosas', '12 avenue des Mimosas, Bât C, Apt 44', '06400', 'Cannes', 'logement_occupe', ['Mme Blanc Agnès', '06 00 00 21 25'], 'Fenêtre salle de bain ne ferme plus', 45, 15, 'facture', null, 1],
    ['CDC Habitat', 'Les Terrasses du Port', '8 quai des Pêcheurs, Local vélos', '06600', 'Antibes', 'parties_communes', null, 'Porte local vélos forcée', 10, 10, 'annule', null, null],
    ['Batigère', 'Domaine des Lavandes', '15 chemin des Lavandes, Villa 2', '06130', 'Grasse', 'logement_occupe', ['M. Henry Damien', '06 00 00 21 26'], 'Volet battant à refixer', 13, 15, 'en_cours', [5, 9], 2],
    ["Côte d'Azur Habitat", 'Le Hameau du Loup', '6 allée des Cyprès, Bât 1', '06800', 'Cagnes-sur-Mer', 'parties_communes', null, 'Contrôle des ferme-portes (6 portes)', 7, 8, 'devis_a_faire', null, 2],
  ];

  const workOrders: WorkOrder[] = rows.map((r, i) => {
    const [bailleur, residence, rue, codePostal, ville, lieuType, loc, objet, emisIlYa, delai, status, rdv, ouvrier] = r;
    const dateEmission = dayIso(-emisIlYa);
    const createdAt = addDays(today, -emisIlYa).getTime() + 9 * 3_600_000;
    const prefix = bailleur === 'Erilia' ? 'BT 2026 ' : bailleur === 'CDC Habitat' ? 'OS-26-' : bailleur === 'Batigère' ? 'DT2026-' : 'CAH-';
    return {
      id: `wo-${String(i + 1).padStart(2, '0')}`,
      numeroBon: `${prefix}${130_400 + i * 37}`,
      bailleur,
      residence,
      adresse: { rue, codePostal, ville },
      lieuType,
      locataire: loc ? { nom: loc[0], telephone: loc[1] } : null,
      objet,
      dateEmission,
      delaiJours: delai,
      dateEcheance: computeDateEcheance(dateEmission, delai),
      status,
      assignedTo: ouvrier == null ? [] : [O[ouvrier]],
      rdv: rdv ? slot(rdv[0], rdv[1], rdv[2] ?? 0) : null,
      notes: i === 0 ? 'Locataire disponible le matin uniquement.' : undefined,
      createdBy: i % 3 === 0 ? DEMO_UIDS.admin : DEMO_UIDS.secretaire,
      createdAt,
      updatedAt: createdAt,
    } as WorkOrder;
  });
  // Retire les notes vides (undefined)
  workOrders.forEach((w) => w.notes === undefined && delete w.notes);
  // Une urgence sans bon (message du gestionnaire)
  const urg = workOrders.find((w) => w.objet === 'Vitrage porte hall fissuré');
  if (urg) {
    urg.urgence = true;
    urg.numeroBon = `URG-${urg.dateEmission.replace(/-/g, '')}-0815`;
    urg.notes = 'Appel du gestionnaire : vitrage fissuré, sécuriser dans la journée.';
  }

  /* ---------------- Attestations & devis ---------------- */
  const L = (code: string, designation: string, quantite: number, prixUnitaireHT: number, unite = 'u'): ReportLine => ({ code, designation, quantite, unite, prixUnitaireHT });
  const DEP = L('DEP-1', 'Déplacement', 1, 38, 'forfait');
  const reportSpecs: {
    wo: number | null;
    type: 'attestation' | 'devis';
    status: Report['status'];
    constat: string;
    travaux: string;
    lignes: ReportLine[];
    joursAvant: number;
    author: string;
  }[] = [
    { wo: 18, type: 'attestation', status: 'envoye', constat: 'Porte d’entrée frotte au sol suite à affaissement des paumelles.', travaux: 'Remise en jeu de la porte, réglage des paumelles et du pêne.', lignes: [L('ME2-7', 'Remise en jeu menuiserie', 1, 62), DEP], joursAvant: 5, author: O[1] },
    { wo: 19, type: 'attestation', status: 'finalise', constat: 'Serrure de boîte aux lettres hors d’usage.', travaux: 'Fourniture et pose d’une serrure de boîte aux lettres avec 2 clés.', lignes: [L('SE3-311', 'Fourniture et pose serrure boîte aux lettres', 1, 46), DEP], joursAvant: 20, author: O[2] },
    { wo: 20, type: 'attestation', status: 'finalise', constat: 'Absence d’entrée d’air sur la fenêtre de la chambre.', travaux: 'Création d’une entrée d’air sur le dormant de la fenêtre.', lignes: [L('ME2-3', 'Création entrée d’air', 1, 74), DEP], joursAvant: 4, author: O[0] },
    { wo: 21, type: 'attestation', status: 'envoye', constat: 'Crémone de la fenêtre de salle de bain cassée.', travaux: 'Fourniture et pose d’une crémone, réglage de l’ouvrant.', lignes: [L('SE2-8', 'Fourniture et pose crémone', 1, 88), L('ME2-7', 'Remise en jeu menuiserie', 1, 62), DEP], joursAvant: 30, author: O[1] },
    { wo: 1, type: 'devis', status: 'brouillon', constat: 'Ferme-porte du hall fuyard, la porte claque.', travaux: 'Remplacement du ferme-porte du hall d’entrée (force 4).', lignes: [L('SE4-12', 'Fourniture et pose ferme-porte force 4', 1, 186), DEP], joursAvant: 2, author: O[0] },
    { wo: 8, type: 'devis', status: 'finalise', constat: 'Moteur du volet roulant du séjour hors service.', travaux: 'Remplacement du moteur par un moteur Somfy radio avec télécommande.', lignes: [L('VR3-5', 'Fourniture et pose moteur volet roulant radio + télécommande', 1, 312), L('ME2-7', 'Remise en jeu volet roulant', 1, 62), DEP], joursAvant: 6, author: O[1] },
    { wo: 24, type: 'devis', status: 'envoye', constat: '6 ferme-portes des parties communes à contrôler, 2 hors service.', travaux: 'Remplacement de 2 ferme-portes et réglage des 4 autres.', lignes: [L('SE4-12', 'Fourniture et pose ferme-porte force 4', 2, 186), L('SE4-2', 'Réglage ferme-porte', 4, 28), DEP], joursAvant: 3, author: O[2] },
    { wo: null, type: 'devis', status: 'brouillon', constat: 'Demande du gestionnaire : sécurisation du local technique.', travaux: 'Fourniture et pose d’une serrure 3 points et de 4 clés A2P.', lignes: [L('SE3-23', 'Fourniture et pose serrure', 1, 145), L('SE3-2B', 'Fourniture clé A2P', 4, 18), DEP], joursAvant: 1, author: DEMO_UIDS.secretaire },
  ];
  const reports: Report[] = reportSpecs.map((s, i) => {
    const wo = s.wo == null ? null : workOrders[s.wo];
    const at = addDays(today, -s.joursAvant).getTime() + 15 * 3_600_000;
    const { totalHT, totalTTC } = computeTotals(s.lignes, 10);
    return {
      id: `rep-${i + 1}`,
      type: s.type,
      workOrderId: wo?.id ?? null,
      numeroBon: wo?.numeroBon ?? '',
      bailleur: wo?.bailleur ?? 'Erilia',
      residence: wo?.residence ?? 'Les Mimosas',
      adresse: wo ? { ...wo.adresse } : { rue: '12 avenue des Mimosas, Local technique', codePostal: '06400', ville: 'Cannes' },
      lieuType: wo?.lieuType ?? 'parties_communes',
      locataire: wo?.locataire ? { ...wo.locataire } : null,
      objet: wo?.objet ?? 'Sécurisation local technique',
      dateIntervention: iso(addDays(today, -s.joursAvant)),
      constat: s.constat,
      travauxRealises: s.travaux,
      lignes: s.lignes,
      tauxTVA: 10,
      totalHT,
      totalTTC,
      photoPaths: [],
      status: s.status,
      authorId: s.author,
      createdAt: at,
      updatedAt: at,
    };
  });

  /* ---------------- Annuaire ---------------- */
  const contacts: Contact[] = [];
  const addContact = (
    cat: ContactCategory,
    nom: string,
    sub: string,
    adresse: string,
    ville: string,
    tels: ContactPhone[],
    extra: Partial<Contact> = {},
  ) => {
    const codes: AccessCode[] = extra.codes ?? [];
    const c: Contact = {
      id: `ct-${String(contacts.length + 1).padStart(2, '0')}`,
      cat,
      nom,
      sub,
      adresse,
      ville,
      tels,
      codes,
      docs: extra.docs ?? [],
      searchText: '',
      createdAt: now - (40 - contacts.length) * 86_400_000,
      updatedAt: now - (40 - contacts.length) * 86_400_000,
      ...extra,
    };
    c.searchText = normalizeSearch(c.nom, c.sub, c.adresse, c.ville, c.bailleur, c.residence, ...c.tels.map((t) => t.numero.replace(/\s/g, '')), ...c.tels.map((t) => t.numero), ...c.codes.map((k) => `${k.label} ${k.code}`), ...c.docs.map((d) => d.numero));
    contacts.push(c);
    return c.id;
  };
  const tel = (numero: string, label = 'Appeler'): ContactPhone => ({ label, numero });

  // Gestionnaires
  const gErilia = addContact('Gestionnaires', 'Céline Marchand', 'Erilia — Agence Cannes', '5 rue des Palmiers, 06400 Cannes', 'Cannes', [tel('06 00 00 31 01')], { bailleur: 'Erilia', mail: 'c.marchand@exemple-bailleur.fr' });
  const gCdc = addContact('Gestionnaires', 'David Moreau', 'CDC Habitat — Agence Nice', '18 avenue des Arts, 06000 Nice', 'Nice', [tel('06 00 00 31 02')], { bailleur: 'CDC Habitat', mail: 'd.moreau@exemple-bailleur.fr' });
  const gBat = addContact('Gestionnaires', 'Aurélie Simon', 'Batigère — Antenne Grasse', '9 place des Tilleuls, 06130 Grasse', 'Grasse', [tel('06 00 00 31 03')], { bailleur: 'Batigère' });
  const gCah = addContact('Gestionnaires', 'Nicolas Girard', "Côte d'Azur Habitat — Secteur Ouest", '2 rue de l’Estérel, 06210 Mandelieu-la-Napoule', 'Mandelieu-la-Napoule', [tel('06 00 00 31 04')], { bailleur: "Côte d'Azur Habitat" });
  addContact('Gestionnaires', 'Julie Mercier', 'Erilia — Agence Le Cannet', '30 boulevard des Acacias, 06110 Le Cannet', 'Le Cannet', [tel('06 00 00 31 05'), tel('04 00 00 31 06', 'Fixe')], { bailleur: 'Erilia' });

  // Résidences (avec codes d'accès)
  const resIds: Record<string, string> = {};
  const res = (nom: string, sub: string, adresse: string, ville: string, bailleur: string, gest: string, codes: AccessCode[], gardien?: string) => {
    resIds[nom] = addContact('Résidences', nom, sub, adresse, ville, gardien ? [tel(gardien, 'Gardien')] : [], { bailleur, gestionnaireContactId: gest, codes });
  };
  res('Les Mimosas', 'Erilia — 3 bâtiments, gardien sur place', '12 avenue des Mimosas, 06400 Cannes', 'Cannes', 'Erilia', gErilia, [{ label: 'Portail', code: '4821' }, { label: 'Bât A', code: '1957B' }, { label: 'Bât B', code: '2364A' }], '06 00 00 41 01');
  res('Le Clos des Oliviers', 'Erilia — 2 bâtiments', '4 rue des Glycines, 06110 Le Cannet', 'Le Cannet', 'Erilia', gErilia, [{ label: 'Portillon piéton', code: '7730' }]);
  res('Résidence Azur Parc', 'CDC Habitat — Bât A à C', '27 boulevard des Pins, 06000 Nice', 'Nice', 'CDC Habitat', gCdc, [{ label: 'Hall A', code: 'A1290' }, { label: 'Hall C', code: 'C5512' }, { label: 'Parking', code: '0612' }], '06 00 00 41 02');
  res('Les Terrasses du Port', 'CDC Habitat', '8 quai des Pêcheurs, 06600 Antibes', 'Antibes', 'CDC Habitat', gCdc, [{ label: 'Entrée', code: '3348' }]);
  res('Domaine des Lavandes', 'Batigère — villas + bât 2', '15 chemin des Lavandes, 06130 Grasse', 'Grasse', 'Batigère', gBat, [{ label: 'Portail véhicules', code: '9178' }]);
  res('Cité des Rosiers', "Côte d'Azur Habitat — Bât A à D", '22 avenue des Rosiers, 06210 Mandelieu-la-Napoule', 'Mandelieu-la-Napoule', "Côte d'Azur Habitat", gCah, [{ label: 'Bât D', code: '6041' }, { label: 'Local poubelles', code: 'Clé triangle' }], '06 00 00 41 03');

  // Locataires (liés aux bons)
  [0, 2, 4, 6, 10, 13].forEach((idx) => {
    const wo = workOrders[idx];
    if (!wo.locataire) return;
    const [, ...rest] = wo.adresse.rue.split(', ');
    addContact('Locataires', wo.locataire.nom, `${wo.residence} — ${rest.join(', ') || 'logement'}`, `${wo.adresse.rue}, ${wo.adresse.codePostal} ${wo.adresse.ville}`, wo.adresse.ville, wo.locataire.telephone ? [tel(wo.locataire.telephone)] : [], {
      bailleur: wo.bailleur,
      residence: wo.residence,
      residenceContactId: resIds[wo.residence],
      docs: [{ type: 'BT', numero: wo.numeroBon, date: wo.dateEmission, objet: wo.objet, storagePath: `demo/bt-${wo.id}.pdf`, workOrderId: wo.id }],
    });
  });

  // Fournisseurs
  addContact('Fournisseurs', 'Quincaillerie du Port', 'Serrurerie, clés, cylindres', '3 rue du Commerce, 06400 Cannes', 'Cannes', [tel('06 00 00 51 01')], { mail: 'contact@quincaillerie-exemple.fr' });
  addContact('Fournisseurs', 'Menuiseries Pro Azur', 'Pièces de menuiserie et volets roulants', '41 zone des Bréguières, 06600 Antibes', 'Antibes', [tel('06 00 00 51 02')]);
  addContact('Fournisseurs', 'Vitrerie de la Siagne', 'Vitrages sur mesure', '7 chemin du Moulin, 06210 Mandelieu-la-Napoule', 'Mandelieu-la-Napoule', [tel('06 00 00 51 03')]);

  /* ---------------- Notes de frais ---------------- */
  const userName = (uid: string) => users.find((u) => u.uid === uid)?.displayName ?? '';
  type ExpRow = [uid: string, joursAvant: number, fournisseur: string, cat: ExpenseCategory, ttc: number, pay: PaymentMethod, status: ExpenseStatus, wo?: number];
  const expRows: ExpRow[] = [
    [O[0], 1, 'Brico Côte', 'materiel', 42.9, 'carte_societe', 'a_traiter', 0],
    [O[0], 3, 'Station Azur Énergies', 'carburant', 78.4, 'carte_societe', 'valide'],
    [O[1], 2, 'Quincaillerie du Port', 'materiel', 23.5, 'avance_ouvrier', 'a_traiter', 4],
    [O[1], 6, 'Parking des Arts', 'peage_parking', 6.8, 'avance_ouvrier', 'valide'],
    [O[1], 15, 'Menuiseries Pro Azur', 'materiel', 164.0, 'carte_societe', 'valide', 8],
    [O[2], 4, 'Autoroute A8 — péage', 'peage_parking', 9.2, 'avance_ouvrier', 'rembourse'],
    [O[2], 5, 'Le Petit Comptoir', 'repas', 14.5, 'avance_ouvrier', 'refuse'],
    [O[2], 8, 'Outils Express', 'outillage', 59.99, 'carte_societe', 'a_traiter'],
    [O[0], 12, 'Brico Côte', 'materiel', 31.2, 'avance_ouvrier', 'rembourse', 20],
    [O[1], 0, 'Station Azur Énergies', 'carburant', 65.0, 'carte_societe', 'a_traiter'],
  ];
  const expenses: Expense[] = expRows.map(([uid, j, fournisseur, categorie, montantTTC, paymentMethod, status, woIdx], i) => {
    const at = addDays(today, -j).getTime() + 17 * 3_600_000;
    const taux = categorie === 'repas' ? 10 : 20;
    const wo = woIdx == null ? null : workOrders[woIdx];
    const e: Expense = {
      id: `exp-${String(i + 1).padStart(2, '0')}`,
      authorId: uid,
      authorName: userName(uid),
      date: dayIso(-j),
      fournisseur,
      categorie,
      montantTTC,
      tauxTVA: taux,
      montantTVA: Math.round((montantTTC - montantTTC / (1 + taux / 100)) * 100) / 100,
      paymentMethod,
      workOrderId: wo?.id ?? null,
      photoPaths: [],
      status,
      createdAt: at,
      updatedAt: at,
    };
    if (wo) e.numeroBon = wo.numeroBon;
    if (status === 'rembourse') {
      e.rembourseLe = dayIso(-Math.max(0, j - 2));
      e.rembourseParId = DEMO_UIDS.secretaire;
    }
    if (status === 'refuse') e.notes = 'Repas non pris en charge (chantier à moins de 10 km).';
    return e;
  });

  const byId = <T,>(list: T[], key: (x: T) => string) => Object.fromEntries(list.map((x) => [key(x), x]));
  return {
    version: 1,
    seededAt: now,
    users: byId(users, (u) => u.uid),
    workOrders: byId(workOrders, (w) => w.id),
    reports: byId(reports, (r) => r.id),
    contacts: byId(contacts, (c) => c.id),
    expenses: byId(expenses, (e) => e.id),
    bailleurs: byId(bailleurs, (b) => b.id),
    files: {},
    sessionUid: null,
  };
}
