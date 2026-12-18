use crate::models::{
    Annotation, BackupExportPayload, BookMetadata, DocumentTextChunk,
};
use crate::security::{sanitize_extension, sanitize_id};
use rusqlite::{params, Connection, OptionalExtension};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

pub struct LibraryStore {
    conn: Mutex<Connection>,
    pub data_dir: PathBuf,
    pub vault_dir: PathBuf,
    pub db_path: PathBuf,
}

impl LibraryStore {
    pub fn open(data_dir: PathBuf) -> Result<Self, String> {
        fs::create_dir_all(&data_dir).map_err(|e| format!("Failed to create data dir: {e}"))?;
        let vault_dir = data_dir.join("books");
        fs::create_dir_all(&vault_dir).map_err(|e| format!("Failed to create books vault: {e}"))?;
        let db_path = data_dir.join("docutrack.sqlite");

        let conn = Connection::open(&db_path).map_err(|e| format!("SQLite open error: {e}"))?;
        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            PRAGMA synchronous = NORMAL;
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS books (
                id TEXT PRIMARY KEY,
                owner_id TEXT NOT NULL DEFAULT 'local',
                title TEXT NOT NULL,
                author TEXT NOT NULL,
                format TEXT NOT NULL,
                folder_path TEXT NOT NULL DEFAULT '/',
                file_size INTEGER NOT NULL DEFAULT 0,
                page_count INTEGER NOT NULL DEFAULT 1,
                current_page INTEGER NOT NULL DEFAULT 1,
                progress INTEGER NOT NULL DEFAULT 0,
                is_favorite INTEGER NOT NULL DEFAULT 0,
                offline_pinned INTEGER NOT NULL DEFAULT 1,
                tags_json TEXT NOT NULL DEFAULT '[]',
                cover_url TEXT,
                excerpt TEXT,
                language TEXT,
                content_hash TEXT,
                disk_rel_path TEXT,
                added_at INTEGER NOT NULL,
                last_opened_at INTEGER,
                updated_at_ms INTEGER NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_books_hash ON books(content_hash);
            CREATE INDEX IF NOT EXISTS idx_books_updated ON books(updated_at_ms DESC);

            CREATE TABLE IF NOT EXISTS annotations (
                id TEXT PRIMARY KEY,
                owner_id TEXT NOT NULL DEFAULT 'local',
                book_id TEXT NOT NULL,
                page INTEGER NOT NULL,
                chapter_title TEXT,
                kind TEXT,
                quote TEXT NOT NULL,
                note TEXT NOT NULL,
                color TEXT NOT NULL,
                tags_json TEXT NOT NULL DEFAULT '[]',
                position_json TEXT,
                rects_json TEXT,
                ink_strokes_json TEXT,
                created_at_ms INTEGER NOT NULL,
                updated_at_ms INTEGER NOT NULL,
                FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_annotations_book ON annotations(book_id, page);

            CREATE TABLE IF NOT EXISTS text_chunks (
                book_id TEXT NOT NULL,
                page INTEGER NOT NULL,
                book_title TEXT NOT NULL,
                chapter_title TEXT,
                text TEXT NOT NULL,
                PRIMARY KEY (book_id, page),
                FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS kv_store (
                key TEXT PRIMARY KEY,
                value_json TEXT NOT NULL,
                updated_at_ms INTEGER NOT NULL
            );
            ",
        )
        .map_err(|e| format!("SQLite schema error: {e}"))?;

        Ok(Self {
            conn: Mutex::new(conn),
            data_dir,
            vault_dir,
            db_path,
        })
    }

    pub fn counts(&self) -> (usize, usize) {
        let conn = match self.conn.lock() {
            Ok(g) => g,
            Err(_) => return (0, 0),
        };
        let books: i64 = conn
            .query_row("SELECT COUNT(*) FROM books", [], |r| r.get(0))
            .unwrap_or(0);
        let anns: i64 = conn
            .query_row("SELECT COUNT(*) FROM annotations", [], |r| r.get(0))
            .unwrap_or(0);
        (books.max(0) as usize, anns.max(0) as usize)
    }

    pub fn list_books(&self) -> Result<Vec<BookMetadata>, String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT id, owner_id, title, author, format, folder_path, file_size, page_count,
                        current_page, progress, is_favorite, offline_pinned, tags_json,
                        cover_url, excerpt, language, content_hash, disk_rel_path,
                        added_at, last_opened_at, updated_at_ms
                 FROM books
                 ORDER BY COALESCE(last_opened_at, added_at) DESC",
            )
            .map_err(|e| e.to_string())?;

        let rows = stmt
            .query_map([], |row| {
                let tags_raw: String = row.get(12)?;
                let tags: Vec<String> = serde_json::from_str(&tags_raw).unwrap_or_default();
                Ok(BookMetadata {
                    id: row.get(0)?,
                    owner_id: row.get(1)?,
                    title: row.get(2)?,
                    author: row.get(3)?,
                    format: row.get(4)?,
                    folder_path: row.get(5)?,
                    file_size: row.get::<_, i64>(6)?.max(0) as u64,
                    page_count: row.get::<_, i64>(7)?.max(1) as u32,
                    current_page: row.get::<_, i64>(8)?.max(1) as u32,
                    progress: row.get::<_, i64>(9)?.clamp(0, 100) as u32,
                    is_favorite: row.get::<_, i64>(10)? != 0,
                    offline_pinned: row.get::<_, i64>(11)? != 0,
                    tags,
                    cover_url: row.get(13)?,
                    excerpt: row.get(14)?,
                    language: row.get(15)?,
                    content_hash: row.get(16)?,
                    disk_rel_path: row.get(17)?,
                    added_at: row.get(18)?,
                    last_opened_at: row.get(19)?,
                    updated_at_ms: row.get(20)?,
                })
            })
            .map_err(|e| e.to_string())?;

        let mut books = Vec::new();
        for row in rows {
            books.push(row.map_err(|e| e.to_string())?);
        }
        Ok(books)
    }

    pub fn upsert_book(&self, book: &BookMetadata) -> Result<(), String> {
        let safe_id = sanitize_id(&book.id)?;
        let tags_json = serde_json::to_string(&book.tags).unwrap_or_else(|_| "[]".to_string());
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.execute(
            "INSERT INTO books (
                id, owner_id, title, author, format, folder_path, file_size, page_count,
                current_page, progress, is_favorite, offline_pinned, tags_json,
                cover_url, excerpt, language, content_hash, disk_rel_path,
                added_at, last_opened_at, updated_at_ms
            ) VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8,
                ?9, ?10, ?11, ?12, ?13,
                ?14, ?15, ?16, ?17, ?18,
                ?19, ?20, ?21
            )
            ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                author = excluded.author,
                format = excluded.format,
                folder_path = excluded.folder_path,
                file_size = excluded.file_size,
                page_count = excluded.page_count,
                current_page = excluded.current_page,
                progress = excluded.progress,
                is_favorite = excluded.is_favorite,
                offline_pinned = excluded.offline_pinned,
                tags_json = excluded.tags_json,
                cover_url = excluded.cover_url,
                excerpt = excluded.excerpt,
                language = excluded.language,
                content_hash = excluded.content_hash,
                disk_rel_path = excluded.disk_rel_path,
                last_opened_at = excluded.last_opened_at,
                updated_at_ms = excluded.updated_at_ms",
            params![
                safe_id,
                book.owner_id,
                book.title,
                book.author,
                book.format,
                book.folder_path,
                book.file_size as i64,
                book.page_count as i64,
                book.current_page as i64,
                book.progress.min(100) as i64,
                if book.is_favorite { 1 } else { 0 },
                if book.offline_pinned { 1 } else { 0 },
                tags_json,
                book.cover_url,
                book.excerpt,
                book.language,
                book.content_hash,
                book.disk_rel_path,
                book.added_at,
                book.last_opened_at,
                book.updated_at_ms,
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_book(&self, id: &str) -> Result<(), String> {
        let safe_id = sanitize_id(id)?;
        let fmt: Option<String> = {
            let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
            let existing = conn
                .query_row("SELECT format FROM books WHERE id = ?1", params![safe_id], |r| r.get(0))
                .optional()
                .map_err(|e| e.to_string())?;
            conn.execute("DELETE FROM books WHERE id = ?1", params![safe_id])
                .map_err(|e| e.to_string())?;
            existing
        };

        if let Some(ext) = fmt {
            let path = self.vault_file_path(&safe_id, &ext);
            if path.exists() {
                let _ = fs::remove_file(path);
            }
        }
        Ok(())
    }

    pub fn list_annotations(&self, book_id: Option<&str>) -> Result<Vec<Annotation>, String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let mut results = Vec::new();
        let sql = if book_id.is_some() {
            "SELECT id, owner_id, book_id, page, chapter_title, kind, quote, note, color,
                    tags_json, position_json, rects_json, ink_strokes_json, created_at_ms, updated_at_ms
             FROM annotations WHERE book_id = ?1 ORDER BY page ASC, created_at_ms ASC"
        } else {
            "SELECT id, owner_id, book_id, page, chapter_title, kind, quote, note, color,
                    tags_json, position_json, rects_json, ink_strokes_json, created_at_ms, updated_at_ms
             FROM annotations ORDER BY updated_at_ms DESC"
        };

        let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
        let map_row = |row: &rusqlite::Row<'_>| -> rusqlite::Result<Annotation> {
            let tags_raw: String = row.get(9)?;
            let pos_raw: Option<String> = row.get(10)?;
            let rects_raw: Option<String> = row.get(11)?;
            let ink_raw: Option<String> = row.get(12)?;
            Ok(Annotation {
                id: row.get(0)?,
                owner_id: row.get(1)?,
                book_id: row.get(2)?,
                page: row.get::<_, i64>(3)?.max(1) as u32,
                chapter_title: row.get(4)?,
                kind: row.get(5)?,
                quote: row.get(6)?,
                note: row.get(7)?,
                color: row.get(8)?,
                tags: serde_json::from_str(&tags_raw).unwrap_or_default(),
                position: pos_raw.and_then(|s| serde_json::from_str(&s).ok()),
                rects: rects_raw.and_then(|s| serde_json::from_str(&s).ok()),
                ink_strokes: ink_raw.and_then(|s| serde_json::from_str(&s).ok()),
                created_at_ms: row.get(13)?,
                updated_at_ms: row.get(14)?,
            })
        };

        if let Some(bid) = book_id {
            let safe = sanitize_id(bid)?;
            let iter = stmt.query_map(params![safe], map_row).map_err(|e| e.to_string())?;
            for item in iter {
                results.push(item.map_err(|e| e.to_string())?);
            }
        } else {
            let iter = stmt.query_map([], map_row).map_err(|e| e.to_string())?;
            for item in iter {
                results.push(item.map_err(|e| e.to_string())?);
            }
        }
        Ok(results)
    }

    pub fn upsert_annotation(&self, ann: &Annotation) -> Result<(), String> {
        let safe_id = sanitize_id(&ann.id)?;
        let safe_book_id = sanitize_id(&ann.book_id)?;
        let tags_json = serde_json::to_string(&ann.tags).unwrap_or_else(|_| "[]".to_string());
        let pos_json = ann.position.as_ref().and_then(|v| serde_json::to_string(v).ok());
        let rects_json = ann.rects.as_ref().and_then(|v| serde_json::to_string(v).ok());
        let ink_json = ann.ink_strokes.as_ref().and_then(|v| serde_json::to_string(v).ok());
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.execute(
            "INSERT INTO annotations (
                id, owner_id, book_id, page, chapter_title, kind, quote, note, color,
                tags_json, position_json, rects_json, ink_strokes_json, created_at_ms, updated_at_ms
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)
            ON CONFLICT(id) DO UPDATE SET
                page = excluded.page,
                chapter_title = excluded.chapter_title,
                kind = excluded.kind,
                quote = excluded.quote,
                note = excluded.note,
                color = excluded.color,
                tags_json = excluded.tags_json,
                position_json = excluded.position_json,
                rects_json = excluded.rects_json,
                ink_strokes_json = excluded.ink_strokes_json,
                updated_at_ms = excluded.updated_at_ms",
            params![
                safe_id,
                ann.owner_id,
                safe_book_id,
                ann.page as i64,
                ann.chapter_title,
                ann.kind,
                ann.quote,
                ann.note,
                ann.color,
                tags_json,
                pos_json,
                rects_json,
                ink_json,
                ann.created_at_ms,
                ann.updated_at_ms,
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_annotation(&self, id: &str) -> Result<(), String> {
        let safe_id = sanitize_id(id)?;
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.execute("DELETE FROM annotations WHERE id = ?1", params![safe_id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn save_text_chunks(&self, chunks: &[DocumentTextChunk]) -> Result<(), String> {
        let mut conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        {
            let mut stmt = tx
                .prepare(
                    "INSERT INTO text_chunks (book_id, page, book_title, chapter_title, text)
                     VALUES (?1, ?2, ?3, ?4, ?5)
                     ON CONFLICT(book_id, page) DO UPDATE SET
                         book_title = excluded.book_title,
                         chapter_title = excluded.chapter_title,
                         text = excluded.text",
                )
                .map_err(|e| e.to_string())?;
            for chunk in chunks {
                let safe_book_id = sanitize_id(&chunk.book_id)?;
                stmt.execute(params![
                    safe_book_id,
                    chunk.page as i64,
                    chunk.book_title,
                    chunk.chapter_title,
                    chunk.text,
                ])
                .map_err(|e| e.to_string())?;
            }
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn search_text_chunks(&self, query: &str, limit: usize) -> Result<Vec<DocumentTextChunk>, String> {
        let q = query.trim().to_lowercase();
        if q.is_empty() {
            return Ok(Vec::new());
        }
        let pattern = format!("%{}%", q);
        let safe_limit = limit.clamp(1, 200) as i64;
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT book_id, book_title, page, chapter_title, text
                 FROM text_chunks
                 WHERE LOWER(text) LIKE ?1 OR LOWER(book_title) LIKE ?1
                 LIMIT ?2",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![pattern, safe_limit], |r| {
                Ok(DocumentTextChunk {
                    book_id: r.get(0)?,
                    book_title: r.get(1)?,
                    page: r.get::<_, i64>(2)?.max(1) as u32,
                    chapter_title: r.get(3)?,
                    text: r.get(4)?,
                })
            })
            .map_err(|e| e.to_string())?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row.map_err(|e| e.to_string())?);
        }
        Ok(out)
    }

    pub fn get_kv(&self, key: &str) -> Result<Option<serde_json::Value>, String> {
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        let raw: Option<String> = conn
            .query_row("SELECT value_json FROM kv_store WHERE key = ?1", params![key], |r| r.get(0))
            .optional()
            .map_err(|e| e.to_string())?;
        Ok(raw.and_then(|s| serde_json::from_str(&s).ok()))
    }

    pub fn set_kv(&self, key: &str, value: &serde_json::Value) -> Result<(), String> {
        let json = serde_json::to_string(value).map_err(|e| e.to_string())?;
        let conn = self.conn.lock().map_err(|_| "Database lock poisoned".to_string())?;
        conn.execute(
            "INSERT INTO kv_store (key, value_json, updated_at_ms)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at_ms = excluded.updated_at_ms",
            params![key, json, now_ms()],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn vault_file_path(&self, id: &str, format: &str) -> PathBuf {
        let safe_ext = sanitize_extension(format);
        self.vault_dir.join(format!("{id}.{safe_ext}"))
    }

    pub fn write_book_bytes(&self, id: &str, format: &str, bytes: &[u8]) -> Result<PathBuf, String> {
        let safe_id = sanitize_id(id)?;
        let path = self.vault_file_path(&safe_id, format);
        fs::write(&path, bytes).map_err(|e| format!("Failed writing book file: {e}"))?;
        Ok(path)
    }

    pub fn read_book_bytes(&self, id: &str, format: &str) -> Result<Vec<u8>, String> {
        let safe_id = sanitize_id(id)?;
        let path = self.vault_file_path(&safe_id, format);
        fs::read(&path).map_err(|e| format!("Failed reading book file: {e}"))
    }

    pub fn copy_file_into_vault(&self, source_path: &Path, id: &str, format: &str) -> Result<PathBuf, String> {
        let safe_id = sanitize_id(id)?;
        let dest = self.vault_file_path(&safe_id, format);
        fs::copy(source_path, &dest).map_err(|e| format!("Failed copying book into vault: {e}"))?;
        Ok(dest)
    }

    pub fn export_backup(&self) -> Result<BackupExportPayload, String> {
        Ok(BackupExportPayload {
            app: "DocuTrack".to_string(),
            schema_version: 2,
            exported_at_ms: now_ms(),
            books: self.list_books()?,
            annotations: self.list_annotations(None)?,
            preferences: self.get_kv("preferences")?,
        })
    }

    pub fn import_backup(&self, payload: &BackupExportPayload) -> Result<(usize, usize), String> {
        if payload.app != "DocuTrack" {
            return Err("Invalid backup archive: unrecognized application identifier.".to_string());
        }
        let mut books_imported = 0usize;
        let mut anns_imported = 0usize;
        for book in &payload.books {
            self.upsert_book(book)?;
            books_imported += 1;
        }
        for ann in &payload.annotations {
            self.upsert_annotation(ann)?;
            anns_imported += 1;
        }
        if let Some(ref prefs) = payload.preferences {
            self.set_kv("preferences", prefs)?;
        }
        Ok((books_imported, anns_imported))
    }
}
