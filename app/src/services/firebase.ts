/**
 * Initialisation Firebase unique pour l'app.
 * Config lue depuis les variables EXPO_PUBLIC_FIREBASE_* (voir .env.example).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApp, getApps, initializeApp } from "firebase/app";
import * as FirebaseAuth from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getFunctions } from "firebase/functions";
import { getStorage } from "firebase/storage";
import { Platform } from "react-native";

import { FUNCTIONS_REGION } from "@/types/models";

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

const isNew = getApps().length === 0;
export const app = isNew ? initializeApp(firebaseConfig) : getApp();

function createAuth() {
  if (!isNew || Platform.OS === "web") return FirebaseAuth.getAuth(app);
  // getReactNativePersistence est exporté par le bundle React Native de firebase/auth
  const getRNPersistence = (
    FirebaseAuth as unknown as {
      getReactNativePersistence?: (
        s: typeof AsyncStorage,
      ) => FirebaseAuth.Persistence;
    }
  ).getReactNativePersistence;
  return FirebaseAuth.initializeAuth(app, {
    persistence: getRNPersistence ? getRNPersistence(AsyncStorage) : undefined,
  });
}

export const auth = createAuth();
export const db = getFirestore(app);
export const storage = getStorage(app);
// Réseau faible (sous-sol) : le lien d'un fichier (photo, PDF) est abandonné après 20 s
// au lieu de 2 min. Les envois gardent le délai par défaut (gros PDF sur réseau lent).
storage.maxOperationRetryTime = 20_000;
export const functions = getFunctions(app, FUNCTIONS_REGION);
