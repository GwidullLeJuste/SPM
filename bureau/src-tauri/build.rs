fn main() {
    println!("cargo:rerun-if-env-changed=SPM_URL");
    tauri_build::build()
}
