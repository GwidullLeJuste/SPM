/** Coordonnées de l'entreprise (document parametres/entreprise). */
import { doc, getDoc } from 'firebase/firestore';

import { ENTREPRISE_DEFAUT, type Entreprise } from '@/constants/entreprise';

import { db } from './firebase';

export async function getEntreprise(): Promise<Entreprise> {
  try {
    const snap = await getDoc(doc(db, 'parametres', 'entreprise'));
    return { ...ENTREPRISE_DEFAUT, ...(snap.exists() ? (snap.data() as Partial<Entreprise>) : {}) };
  } catch {
    return ENTREPRISE_DEFAUT;
  }
}
