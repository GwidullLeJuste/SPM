/**
 * Notifications sur le téléphone (iPhone, Android) : à la connexion, le téléphone est
 * enregistré (users/{uid}/appareils) pour que le serveur puisse lui envoyer les
 * notifications ; il est retiré à la déconnexion. Toucher une notification ouvre l'écran
 * concerné (champ `url` des données).
 */
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { deleteDoc, doc, setDoc } from "firebase/firestore";
import { Platform } from "react-native";

import { db } from "./firebase";

let dernier: { uid: string; id: string } | null = null;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Identifiant du document : la partie entre crochets du jeton Expo. */
function idAppareil(token: string): string {
  return (
    (/\[(.+)\]/.exec(token)?.[1] ?? token)
      .replace(/[^\w-]/g, "")
      .slice(0, 120) || "appareil"
  );
}

/** Demande l'autorisation (une seule fois) et enregistre ce téléphone. Sans effet ailleurs. */
export async function enregistrerAppareil(uid: string): Promise<void> {
  if (!Device.isDevice || (Platform.OS !== "ios" && Platform.OS !== "android"))
    return;
  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "SPM",
        // AndroidImportance est bien exporté (export * d'un fichier .types) : faux positif du plugin import
        // eslint-disable-next-line import/namespace
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted")
      status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== "granted") return;
    const projectId =
      (
        Constants.expoConfig?.extra as
          | { eas?: { projectId?: string } }
          | undefined
      )?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return; // application pas encore construite avec EAS
    const { data: token } = await Notifications.getExpoPushTokenAsync({
      projectId,
    });
    const id = idAppareil(token);
    await setDoc(doc(db, "users", uid, "appareils", id), {
      token,
      plateforme: Platform.OS,
      updatedAt: Date.now(),
    });
    dernier = { uid, id };
  } catch {
    // pas de notification sur ce téléphone : l'application marche sans
  }
}

/** À la déconnexion : ce téléphone ne reçoit plus les notifications de ce compte. */
export async function oublierAppareil(): Promise<void> {
  const d = dernier;
  dernier = null;
  if (!d) return;
  await deleteDoc(doc(db, "users", d.uid, "appareils", d.id)).catch(
    () => undefined,
  );
}

/** Écran à ouvrir quand on touche une notification. */
export function ecouterOuvertures(ouvrir: (url: string) => void): () => void {
  const voir = (r: Notifications.NotificationResponse | null) => {
    const url = r?.notification.request.content.data?.url;
    if (typeof url === "string" && url.startsWith("/")) ouvrir(url);
  };
  void Notifications.getLastNotificationResponseAsync()
    .then(voir)
    .catch(() => undefined);
  const sub = Notifications.addNotificationResponseReceivedListener(voir);
  return () => sub.remove();
}
