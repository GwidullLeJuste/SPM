/**
 * Ouvre un lien externe (tel:, sms:, appli GPS…).
 * Web : nouvel onglet, sinon la page entière (aperçu en ligne qui bloque les onglets).
 */
import { Linking, Platform } from 'react-native';

export function openUrl(url: string): void {
  if (!url) return;
  if (Platform.OS !== 'web') {
    Linking.openURL(url).catch(() => undefined);
    return;
  }
  const isApp = !/^https?:/i.test(url);
  const w = isApp ? null : window.open(url, '_blank', 'noopener');
  if (w) return;
  try {
    window.top!.location.href = url;
  } catch {
    window.location.href = url;
  }
}
