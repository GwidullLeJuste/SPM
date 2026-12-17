//! Logiciel SPM pour Windows : une fenêtre qui ouvre l'appli SPM en service
//! (Firebase Hosting). Les écrans sont ceux de l'appli, toujours à jour.
//! Aucune fonction du logiciel n'est accessible aux pages (pas de commandes,
//! aucune permission dans `capabilities/`) ; toute adresse hors de l'appli
//! s'ouvre dans le navigateur de l'ordinateur.

use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;
use url::Url;

/// Adresse de l'appli, fixée à la fabrication (variable `SPM_URL`). Pas d'adresse
/// par défaut : un nom de site libre pourrait être pris par quelqu'un d'autre.
fn adresse_appli() -> Option<Url> {
    lire_adresse(option_env!("SPM_URL"))
}

fn lire_adresse(brute: Option<&str>) -> Option<Url> {
    let url = Url::parse(brute?.trim()).ok()?;
    (url.scheme() == "https" && url.host_str().is_some()).then_some(url)
}

/// Pages qui restent dans la fenêtre : la page « pas de connexion » du logiciel
/// et l'appli elle-même (même origine). Le reste part dans le navigateur.
fn reste_dans_la_fenetre(cible: &Url, appli: Option<&Url>) -> bool {
    match cible.scheme() {
        "tauri" | "about" | "blob" | "data" => true,
        "http" | "https" => {
            // Page de démarrage du logiciel (Windows la sert en http://tauri.localhost).
            let locale = cible.scheme() == "http" && cible.host_str() == Some("tauri.localhost");
            let meme_appli = appli.is_some_and(|appli| {
                cible.scheme() == appli.scheme()
                    && cible.host_str() == appli.host_str()
                    && cible.port_or_known_default() == appli.port_or_known_default()
            });
            locale || meme_appli
        }
        _ => false,
    }
}

/// Adresses confiées au navigateur ou à la messagerie de l'ordinateur. Tout autre
/// schéma (file:, ms-*, search-ms:, javascript:…) est abandonné.
fn ouvrir_dehors(app: &AppHandle, cible: &Url) {
    if matches!(cible.scheme(), "https" | "http" | "mailto" | "tel") {
        let _ = app.opener().open_url(cible.as_str(), None::<&str>);
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            // Deuxième lancement : on remet la fenêtre déjà ouverte au premier plan.
            if let Some(fenetre) = app.get_webview_window("principale") {
                let _ = fenetre.unminimize();
                let _ = fenetre.show();
                let _ = fenetre.set_focus();
            }
        }))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let appli = adresse_appli();
            // Sans adresse, la page de démarrage affiche « Adresse de l'appli manquante ».
            let adresse_js = serde_json::to_string(&appli.as_ref().map(Url::as_str))?;
            let poignee = app.handle().clone();
            let appli_nav = appli.clone();
            let poignee_fenetre = app.handle().clone();
            let appli_fenetre = appli.clone();
            WebviewWindowBuilder::new(app, "principale", WebviewUrl::App("index.html".into()))
                .title("SPM")
                .inner_size(1280.0, 820.0)
                .min_inner_size(400.0, 600.0)
                .initialization_script(&format!("window.__SPM_ADRESSE = {adresse_js};"))
                .on_navigation(move |cible| {
                    if reste_dans_la_fenetre(cible, appli_nav.as_ref()) {
                        return true;
                    }
                    ouvrir_dehors(&poignee, cible);
                    false
                })
                // « Nouvelle fenêtre » (liens mail, agenda…) : jamais de 2e fenêtre ;
                // une page de l'appli s'ouvre dans la fenêtre, le reste dehors.
                .on_new_window(move |cible, _| {
                    let appli = appli_fenetre.as_ref();
                    let dans_appli = appli.is_some() && matches!(cible.scheme(), "https")
                        && reste_dans_la_fenetre(&cible, appli);
                    if dans_appli {
                        if let Some(fenetre) = poignee_fenetre.get_webview_window("principale") {
                            let _ = fenetre.navigate(cible);
                        }
                    } else {
                        ouvrir_dehors(&poignee_fenetre, &cible);
                    }
                    NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("impossible de lancer le logiciel SPM");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn garde_seulement_l_appli() {
        let appli = Url::parse("https://spm-bons.web.app").unwrap();
        let ok = |a: &str| reste_dans_la_fenetre(&Url::parse(a).unwrap(), Some(&appli));
        assert!(ok("https://spm-bons.web.app/bon/12"));
        assert!(ok("http://tauri.localhost/index.html"));
        assert!(!ok("https://tauri.localhost/index.html"));
        assert!(ok("tauri://localhost/index.html"));
        assert!(!ok("https://spm-bons.web.app.exemple.com/"));
        assert!(!ok("http://spm-bons.web.app/"));
        assert!(!ok("https://exemple.com/"));
        assert!(!ok("file:///C:/Windows/"));
        let sans = Url::parse("https://spm-bons.web.app/").unwrap();
        assert!(!reste_dans_la_fenetre(&sans, None));
    }

    #[test]
    fn adresse_https_obligatoire() {
        assert!(lire_adresse(None).is_none());
        assert!(lire_adresse(Some("")).is_none());
        assert!(lire_adresse(Some("http://exemple.fr")).is_none());
        assert!(lire_adresse(Some("javascript:alert(1)")).is_none());
        assert_eq!(
            lire_adresse(Some(" https://exemple.web.app ")).unwrap().as_str(),
            "https://exemple.web.app/"
        );
    }
}
