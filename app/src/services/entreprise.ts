/** Coordonnées de l'entreprise (document parametres/entreprise) et journal des changements. */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  writeBatch,
} from "firebase/firestore";

import { ENTREPRISE_DEFAUT, type Entreprise } from "@/constants/entreprise";
import {
  champsModifies,
  nettoyerEntreprise,
  type JournalParametres,
} from "@/lib/parametres";

import { db } from "./firebase";

export async function getEntreprise(): Promise<Entreprise> {
  try {
    const snap = await getDoc(doc(db, "parametres", "entreprise"));
    return {
      ...ENTREPRISE_DEFAUT,
      ...(snap.exists() ? (snap.data() as Partial<Entreprise>) : {}),
    };
  } catch {
    return ENTREPRISE_DEFAUT;
  }
}

/**
 * Enregistre les coordonnées (patron seul) et ajoute une ligne au journal : qui, quand, quels champs.
 * Les deux écritures passent ensemble ou pas du tout.
 */
export async function saveEntreprise(
  avant: Entreprise,
  apres: Entreprise,
  par: { uid: string; nom: string },
): Promise<(keyof Entreprise)[]> {
  const propre = nettoyerEntreprise(apres);
  const champs = champsModifies(avant, propre);
  if (!champs.length) return [];
  const le = Date.now();
  const batch = writeBatch(db);
  batch.set(doc(db, "parametres", "entreprise"), {
    ...propre,
    updatedBy: par.uid,
    updatedAt: le,
  });
  batch.set(doc(collection(db, "parametresJournal")), {
    par: par.uid,
    parNom: par.nom,
    le,
    champs,
  });
  await batch.commit();
  return champs;
}

/** Ajoute une ligne au journal (ex. cachet remplacé). */
export async function noterJournal(
  par: { uid: string; nom: string },
  champs: string[],
): Promise<void> {
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "parametresJournal")), {
    par: par.uid,
    parNom: par.nom,
    le: Date.now(),
    champs,
  });
  await batch.commit();
}

/** Derniers changements (patron seul). */
export async function getJournalParametres(
  n = 20,
): Promise<JournalParametres[]> {
  const snap = await getDocs(
    query(collection(db, "parametresJournal"), orderBy("le", "desc"), limit(n)),
  );
  return snap.docs.map((d) => ({
    ...(d.data() as Omit<JournalParametres, "id">),
    id: d.id,
  }));
}
