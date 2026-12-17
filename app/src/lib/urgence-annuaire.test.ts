import type { Contact } from "@/types/models";

import {
  chercherDansAnnuaire,
  objetDuMessage,
  sansSignatures,
  decouperAdresse,
  formatTel,
  lireSms,
  remplissagePour,
} from "./urgence-annuaire";

const c = (
  p: Partial<Contact> & Pick<Contact, "id" | "cat" | "nom">,
): Contact => ({
  sub: "",
  adresse: "",
  ville: "",
  tels: [],
  codes: [],
  docs: [],
  searchText: "",
  createdAt: 0,
  updatedAt: 0,
  ...p,
});

const contacts: Contact[] = [
  c({
    id: "r1",
    cat: "Résidences",
    nom: "Résidence Les Mimosas",
    bailleur: "Erilia",
    adresse: "12 avenue des Fleurs, 06400 Cannes",
    ville: "Cannes",
  }),
  c({
    id: "r2",
    cat: "Résidences",
    nom: "Le Clos Fleuri",
    bailleur: "CDC Habitat",
    adresse: "3 chemin du Moulin, 06110 Le Cannet",
    ville: "Le Cannet",
  }),
  c({
    id: "l1",
    cat: "Locataires",
    nom: "Mme Fournier Laura",
    residence: "Résidence Les Mimosas",
    residenceContactId: "r1",
    adresse: "12 avenue des Fleurs, Bât B, Apt 34, 06400 Cannes",
    ville: "Cannes",
    tels: [
      { label: "Fixe", numero: "04 93 00 00 01" },
      { label: "Portable", numero: "06 11 22 33 44" },
    ],
  }),
  c({
    id: "l2",
    cat: "Locataires",
    nom: "M. Martin Paul",
    residence: "Le Clos Fleuri",
    adresse: "3 chemin du Moulin, 06110 Le Cannet",
    ville: "Le Cannet",
    tels: [{ label: "Appeler", numero: "07 55 66 77 88" }],
  }),
  c({
    id: "l3",
    cat: "Locataires",
    nom: "Mme Martin Sophie",
    residence: "Résidence Les Mimosas",
    adresse: "12 avenue des Fleurs, Bât A, 06400 Cannes",
    ville: "Cannes",
  }),
  c({ id: "f1", cat: "Fournisseurs", nom: "Quincaillerie Martin" }),
];

const BAILLEURS = ["Erilia", "CDC Habitat", "Batigère"];

describe("decouperAdresse", () => {
  it("sépare rue, code postal et ville", () => {
    expect(decouperAdresse("12 av X, Bât B, 06400 Cannes")).toEqual({
      rue: "12 av X, Bât B",
      codePostal: "06400",
      ville: "Cannes",
    });
    expect(decouperAdresse("3 chemin du Moulin, 06110 Le Cannet").ville).toBe(
      "Le Cannet",
    );
    expect(decouperAdresse("sans code").rue).toBe("sans code");
  });
});

describe("formatTel", () => {
  it("met le numéro en paires", () => {
    expect(formatTel("0611223344")).toBe("06 11 22 33 44");
    expect(formatTel("+33611223344")).toBe("06 11 22 33 44");
  });
});

describe("remplissagePour", () => {
  it("locataire : tout, avec le portable et le bailleur de la résidence", () => {
    const r = remplissagePour(contacts[2], contacts);
    expect(r).toMatchObject({
      bailleur: "Erilia",
      residence: "Résidence Les Mimosas",
      rue: "12 avenue des Fleurs, Bât B, Apt 34",
      codePostal: "06400",
      ville: "Cannes",
      lieu: "logement_occupe",
      locNom: "Mme Fournier Laura",
      locTel: "06 11 22 33 44",
    });
  });
  it("résidence : parties communes, sans locataire", () => {
    expect(remplissagePour(contacts[1], contacts)).toMatchObject({
      residence: "Le Clos Fleuri",
      lieu: "parties_communes",
      locNom: "",
      bailleur: "CDC Habitat",
    });
  });
  it("ignore les autres fiches", () => {
    expect(remplissagePour(contacts[5], contacts)).toBeNull();
  });
});

describe("chercherDansAnnuaire", () => {
  it("trouve par nom, sans les fournisseurs", () => {
    const r = chercherDansAnnuaire("martin", contacts);
    expect(r.map((x) => x.contactId).sort()).toEqual(["l2", "l3"]);
  });
  it("le nom qui commence par la recherche passe devant", () => {
    const r = chercherDansAnnuaire("fleur", contacts);
    expect(r[0].contactId).toBe("r2"); // « Le Clos Fleuri » (nom), avant les adresses « des Fleurs »
  });
  it("trouve par la résidence, les accents ignorés", () => {
    const r = chercherDansAnnuaire("mimosas", contacts);
    expect(r[0].contactId).toBe("r1");
    expect(r.map((x) => x.contactId)).toEqual(
      expect.arrayContaining(["l1", "l3"]),
    );
  });
  it("trouve par un bout de téléphone", () => {
    expect(chercherDansAnnuaire("06 11 22", contacts)[0].contactId).toBe("l1");
    expect(chercherDansAnnuaire("7788", contacts)[0].contactId).toBe("l2");
  });
  it("rien sous deux lettres", () => {
    expect(chercherDansAnnuaire("m", contacts)).toEqual([]);
  });
});

describe("lireSms", () => {
  it("téléphone connu : le locataire, sans demander", () => {
    const r = lireSms(
      "Bonjour, fuite sous évier chez la locataire, joignable au 06.11.22.33.44. Merci",
      contacts,
      BAILLEURS,
    );
    expect(r.sure).toBe(true);
    expect(r.propositions[0].contactId).toBe("l1");
    expect(r.telInconnu).toBe("");
    expect(r.objet).toMatch(/^fuite sous évier/);
  });

  it("nom complet et résidence", () => {
    const r = lireSms(
      "Urgence résidence les Mimosas, Mme FOURNIER Laura n'a plus d'eau chaude",
      contacts,
      BAILLEURS,
    );
    expect(r.sure).toBe(true);
    expect(r.propositions[0].contactId).toBe("l1");
  });

  it("homonymes : on propose sans choisir", () => {
    const r = lireSms("Mme Martin, porte d'entrée bloquée", contacts);
    expect(r.sure).toBe(false);
    expect(r.propositions.map((p) => p.contactId)).toEqual(
      expect.arrayContaining(["l2", "l3"]),
    );
  });

  it("homonymes départagés par la résidence", () => {
    const r = lireSms("Mme Martin aux Mimosas, porte bloquée", contacts);
    expect(r.propositions[0].contactId).toBe("l3");
  });

  it("résidence seule (parties communes)", () => {
    const r = lireSms(
      "Portail du Clos Fleuri bloqué ouvert, merci d'intervenir",
      contacts,
    );
    expect(r.propositions[0]).toMatchObject({
      contactId: "r2",
      lieu: "parties_communes",
    });
  });

  it("résidence et logement écrits dans le message", () => {
    const r = lireSms("Clos Fleuri bât A apt 3 : plus d'eau", contacts);
    expect(r.propositions[0]).toMatchObject({
      contactId: "r2",
      rue: "3 chemin du Moulin, Bâtiment A / Appartement n° 3",
      lieu: "logement_occupe",
    });
  });

  it("le prénom du gestionnaire (signature) n'est pas un locataire", () => {
    const r = lireSms(
      "Bonjour,\nPorte bloquée aux Mimosas.\nBien à toi,\nPaul Martin\nGestionnaire d'immeubles\nAgence de Cannes",
      contacts,
    );
    expect(r.propositions.map((p) => p.contactId)).toEqual(["r1"]);
  });

  it("un nom de famille seul, sans civilité ni autre indice, ne suffit pas", () => {
    expect(lireSms("Fuite chez Martin", contacts).propositions).toEqual([]);
  });

  it("inconnu : téléphone, adresse, ville, bâtiment, bailleur lus dans le texte", () => {
    const r = lireSms(
      "CDC : M. Nouveau, 25 rue des Lilas, Bât C apt 12, 06150 Cannes la Bocca. Tél 07 01 02 03 04. Plus de chauffage",
      contacts,
      BAILLEURS,
    );
    expect(r.propositions).toEqual([]);
    expect(r.telInconnu).toBe("07 01 02 03 04");
    expect(r.rue).toBe("25 rue des Lilas");
    expect(r.codePostal).toBe("06150");
    expect(r.ville).toBe("Cannes");
    expect(r.batLogt).toBe("Bâtiment C / Appartement n° 12");
    expect(r.bailleur).toBe("CDC Habitat");
  });

  it("ville composée connue de l'annuaire", () => {
    expect(lireSms("Fuite au Cannet", contacts).ville).toBe("Le Cannet");
    expect(lireSms("Fuite, Le Cannet", contacts).ville).toBe("Le Cannet");
  });
});

/* Mails réels de gestionnaires, mêmes formes, noms et numéros inventés */
describe("mails de gestionnaires", () => {
  const annuaire: Contact[] = [
    c({
      id: "ray",
      cat: "Résidences",
      nom: "Le Ray",
      bailleur: "Erilia",
      adresse: "54 boulevard Gorbella, 06100 Nice",
      ville: "Nice",
    }),
    c({
      id: "boissy",
      cat: "Résidences",
      nom: "Résidence Les Acacias",
      bailleur: "Erilia",
      adresse: "8 rue Boissy d'Anglas, 06000 Nice",
      ville: "Nice",
    }),
    c({
      id: "loc-ray",
      cat: "Locataires",
      nom: "M. Tartempion Marc",
      residence: "Le Ray",
      adresse: "54 bd Gorbella, Bât H, Logt 016, 06100 Nice",
      ville: "Nice",
      tels: [{ label: "Appeler", numero: "07 00 00 00 01" }],
      docs: [{ type: "BT", numero: "2026-11111", storagePath: "x" }],
    }),
    c({
      id: "gest",
      cat: "Gestionnaires",
      nom: "DUPRÉ Victor",
      bailleur: "Erilia",
      tels: [{ label: "Mob.", numero: "06 00 00 00 99" }],
    }),
  ];
  const B = ["Erilia", "CDC Habitat", "Batigère"];

  const mail1 = `Bonjour Philippe,

Le locataire me relance de nouveau, il me dit ne pas avoir eu d'appel pour son volet roulant. Le volet est bloqué fermé il faut vraiment intervenir en URGENCE stp.

Dans l'attente de ton retour rapide,

Bien à toi,

Victor DUPRÉ
Gestionnaire d'immeubles
Dir. Régionale Cote d'azur
Agence de Nice
Mob. 06 00 00 00 99

Bonjour Philippe,

Loubna t'a envoyé sur le Ray en Aout chez M. Tartempion (BT 2026-11111) pour le volet roulant du séjour.
J'ai préparé la RT 2026_2222222

Voici les coordonées de M. Tartempion :
07.00.00.00.01
LE RAY Bat H Logement 016
54 Bd Gorbella
06100 Nice

Bien à toi,`;

  it("mail 1 : locataire connu (téléphone, n° de bon, résidence), objet = la demande", () => {
    const r = lireSms(mail1, annuaire, B);
    expect(r.sure).toBe(true);
    expect(r.propositions[0].contactId).toBe("loc-ray");
    expect(r.bailleur).toBe("Erilia"); // le logo ne se copie pas : vient du gestionnaire
    expect(r.objet).toBe(
      "Le locataire me relance de nouveau, il me dit ne pas avoir eu d'appel pour son volet roulant. Le volet est bloqué fermé il faut vraiment intervenir en URGENCE stp.",
    );
  });

  it("mail 1, locataire pas encore dans l'annuaire : la résidence, et ce qui est écrit", () => {
    const sansLoc = annuaire.filter((x) => x.id !== "loc-ray");
    const r = lireSms(mail1, sansLoc, B);
    expect(r.propositions[0]).toMatchObject({
      contactId: "ray",
      rue: "54 boulevard Gorbella, Bâtiment H / Appartement n° 016",
      lieu: "logement_occupe",
    });
    expect(r.sure).toBe(true);
    expect(r.telInconnu).toBe("07 00 00 00 01"); // pas le portable du gestionnaire
  });

  it("mail 2 (CDC) : rien de connu, la signature est ignorée", () => {
    const mail2 = `demande de devis B36 LOU PISTOU Mr DUCHEMIN

Bonjour Philippe

Peux-tu stp me faire un devis pour le volet HS du salon d'un de mes locataires ?

Je t'en remercie par avance

DUCHEMIN Paul
06 00 00 00 02
paul.duchemin@exemple.fr
EI 0111 - UG 003572
RESIDENCE LOU PISTOU
Porte 36
6 RUE DES ROMARINS
BAT B
06700 ST LAURENT DU VAR

Bien cordialement

Alice MARTEL
Responsable de secteur Adjoint
Direction interrégionale Provence - Alpes - Côte d'Azur - Corse
Nouvel'R - Bâtiment C
143 Boulevard René Cassin 06200 Nice
Portable : 07 00 00 00 03
alice.martel@cdc-habitat.fr`;
    const r = lireSms(mail2, annuaire, B);
    expect(r.propositions).toEqual([]);
    expect(r.bailleur).toBe("CDC Habitat");
    expect(r.telInconnu).toBe("06 00 00 00 02");
    expect(r.nomLu).toBe("M. Duchemin");
    expect(r.rue).toBe("6 RUE DES ROMARINS");
    expect(r.codePostal).toBe("06700");
    expect(r.ville).toBe("Saint Laurent du Var");
    expect(r.batLogt).toBe("Bâtiment B / Appartement n° 36");
    expect(r.objet).toBe(
      "Peux-tu stp me faire un devis pour le volet HS du salon d'un de mes locataires ?",
    );
  });

  it("mail 3 : résidence reconnue par sa rue, partie commune au 5e", () => {
    const mail3 = `TR: Important : carreau de fenêtre à refixer partie commune 5 e

Bonjour Philippe,

Pourrais-tu intervenir sur la résidence 8 rue Boissy d'Anglas afin de remettre la vitre de la fenêtre au 5eme étage stp ?

Bien à toi,

Victor DUPRÉ
Gestionnaire d'immeubles
Mob. 06 00 00 00 99`;
    const r = lireSms(mail3, annuaire, B);
    expect(r.sure).toBe(true);
    expect(r.propositions[0]).toMatchObject({
      contactId: "boissy",
      lieu: "parties_communes",
    });
    expect(r.propositions[0].rue).toContain("5e étage");
    expect(r.telInconnu).toBe("");
    expect(r.objet).toBe(
      "Important : carreau de fenêtre à refixer partie commune 5 e",
    );
  });

  it("capture : rue coupée en fin de ligne, partie commune", () => {
    const r = lireSms(
      "TR: carreau à refixer partie commune 5 e\nBonjour Philippe,\nPourrais-tu intervenir sur la résidence 8 rue Inconnue\nd'Anglas afin de remettre la vitre au 5eme\nétage stp ?",
      annuaire,
      B,
    );
    expect(r.rue).toBe("8 rue Inconnue d'Anglas");
    expect(r.communs).toBe(true);
  });

  it("signature effacée jusqu'au message suivant", () => {
    expect(
      sansSignatures("Agence de Nice\nMob. 06 00 00 00 99\nBonjour X"),
    ).toBe("\n\nBonjour X");
    expect(objetDuMessage("Bonjour, fuite\nMerci")).toBe("fuite");
    // capture d'écran : l'objet du mail est coupé sur plusieurs lignes
    expect(
      objetDuMessage(
        "RE: Demande d'intervention rapide -\nvolet bloqué - M. X - Le Ray H\nBonjour Philippe,\nTexte",
      ),
    ).toBe("Demande d'intervention rapide - volet bloqué - M. X - Le Ray H");
    expect(
      objetDuMessage(
        "TR: Important : carreau de fenêtre\nà refixer partie commune 5 e\nBoîte de réception",
      ),
    ).toBe("Important : carreau de fenêtre à refixer partie commune 5 e");
  });
});
