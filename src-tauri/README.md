# DocuTrack — Rust + Tauri 2.0 Desktop Edition

This edition runs alongside the existing web and Electron editions (`src/`, `server.ts`, `electron/`).

## Native Rust Modules (`src-tauri/src/`)
- **`models.rs`**: Strongly typed `serde` models aligned with DocuTrack's library, annotations, LibGen, translation, pronunciation, and cloud sync schemas.
- **`storage.rs`**: Embedded SQLite (`rusqlite` `bundled` with WAL mode) for books, annotations, search chunks, and preferences, plus a disk vault (`books/<id>.<ext>`) and backup export/import.
- **`scanner.rs`**: Recursive disk scanner with streaming SHA-256 hashing and duplicate grouping (binary hash + normalized title/format).
- **`watcher.rs`**: Real OS filesystem watcher (`notify`) emitting `docutrack://watched-folder-event` when PDF/EPUB/DjVu files change.
- **`pdf_meta.rs`**: Legacy `%PDF-` preamble stripper plus PDF, EPUB (`zip` OPF), and DjVu header/metadata inspection.
- **`libgen.rs`**: Native `reqwest` (`rustls-tls`) mirror prober, Classic & Plus HTML search parser across all 7 topics, nginx/block detection, multi-mirror fallback downloads, and direct vault import (120 MB safety cap).
- **`translate.rs`**: Native Google Translate / MyMemory web translation, Google Vocabulary Pronunciation info + dictionaryapi.dev IPA lookup, Google TTS MP3 audio proxy, and strict loopback-only Ollama / LM Studio proxy.
- **`sync.rs`**: SSRF-checked WebDAV (`PROPFIND`, `MKCOL`, `GET`, `PUT`) and Custom HTTPS JSON cloud sync engine.
- **`security.rs`**: Private/loopback/metadata IP blocking (IPv4 & IPv6), manual checked redirects, loopback-only AI URL allowlist, and path/filename sanitization.
- **`commands.rs`**: Registered Tauri 2.0 `#[tauri::command]` interface.

## Build Locally
Prerequisites: Rust stable toolchain (`rustup`), Node.js 22+, and on Linux `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libssl-dev libfuse2 file`.

```bash
npm install --legacy-peer-deps
npx @tauri-apps/cli@^2 icon public/pwa-512x512.png
cargo test --manifest-path src-tauri/Cargo.toml --lib
npx @tauri-apps/cli@^2 build --bundles appimage   # Linux .AppImage
npx @tauri-apps/cli@^2 build --bundles nsis       # Windows .exe installer
```

## GitHub Actions Releases
Push a tag starting with `tauri-v` (for example `tauri-v1.0.0`) or manually run **Build & Release DocuTrack (Rust + Tauri 2.0)** in the GitHub Actions tab to compile, test, and publish both `.AppImage` and `.exe` installers without conflicting with the Electron release workflow (`v*`).
