// Pas de fenêtre de console sous Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    spm_bureau_lib::run()
}
