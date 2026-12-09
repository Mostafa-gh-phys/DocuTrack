const {app, BrowserWindow, Menu, shell, ipcMain, dialog} = require('electron');
const fs = require('fs');
const http = require('http');
const path = require('path');

// Restrict renderer JS heap and background CPU usage without impairing document decoding
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=512');
app.commandLine.appendSwitch('renderer-process-limit', '2');

let mainWindow = null;
let serverInstance = null;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.bcmap': 'application/octet-stream',
};

const SUPPORTED_BOOK_EXTS = new Set(['.pdf', '.epub', '.djvu']);

function readHttpJsonBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      if (raw.length < 2 * 1024 * 1024) raw += chunk.toString('utf8');
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
  });
  res.end(JSON.stringify(payload));
}

const DESKTOP_LIBGEN_MIRRORS = [
  {url: 'https://libgen.bz', label: 'libgen.bz (Plus)', engine: 'plus'},
  {url: 'https://libgen.vg', label: 'libgen.vg (Plus)', engine: 'plus'},
  {url: 'https://libgen.la', label: 'libgen.la (Plus)', engine: 'plus'},
  {url: 'https://libgen.li', label: 'libgen.li (Plus)', engine: 'plus'},
  {url: 'https://libgen.is', label: 'libgen.is (Classic)', engine: 'classic'},
  {url: 'https://libgen.rs', label: 'libgen.rs (Classic)', engine: 'classic'},
  {url: 'https://libgen.st', label: 'libgen.st (Classic)', engine: 'classic'},
];

async function handleDesktopApiRoute(req, res, reqUrl) {
  const pathname = reqUrl.pathname;

  if (pathname === '/api/health') {
    return sendJson(res, 200, {status: 'ok', desktop: true});
  }

  // Native desktop web translation endpoint (Google Translate + MyMemory)
  if (pathname === '/api/translate/web' && req.method === 'POST') {
    const body = await readHttpJsonBody(req);
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 2800) : '';
    const targetCode = typeof body.targetCode === 'string' ? body.targetCode.trim() : 'es';
    const sourceCode = typeof body.sourceCode === 'string' && body.sourceCode.trim() ? body.sourceCode.trim() : 'auto';
    if (!text) return sendJson(res, 400, {error: 'Text to translate is required.'});

    try {
      const gtUrl = new URL('https://translate.googleapis.com/translate_a/single');
      gtUrl.searchParams.set('client', 'gtx');
      gtUrl.searchParams.set('sl', sourceCode === targetCode ? 'auto' : sourceCode);
      gtUrl.searchParams.set('tl', targetCode === 'auto' ? 'en' : targetCode);
      gtUrl.searchParams.set('dt', 't');
      gtUrl.searchParams.set('q', text);
      const gtRes = await fetch(gtUrl.toString(), {signal: AbortSignal.timeout(8000)});
      if (gtRes.ok) {
        const gtData = await gtRes.json();
        if (Array.isArray(gtData) && Array.isArray(gtData[0])) {
          const translatedText = gtData[0]
            .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
            .join('')
            .trim();
          const detectedLanguage = typeof gtData[2] === 'string' ? gtData[2].toUpperCase() : 'AUTO';
          if (translatedText) {
            return sendJson(res, 200, {
              available: true,
              translatedText,
              detectedLanguage,
              providerUsed: 'Google Translate (Online)',
            });
          }
        }
      }
    } catch {
      // Fallback below
    }

    try {
      const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 500))}&langpair=${encodeURIComponent(
        `${sourceCode === 'auto' ? 'en' : sourceCode}|${targetCode}`,
      )}`;
      const mmRes = await fetch(mmUrl, {signal: AbortSignal.timeout(7000)});
      if (mmRes.ok) {
        const mmData = await mmRes.json();
        const translatedText = mmData?.responseData?.translatedText?.trim();
        if (mmData?.responseStatus === 200 && translatedText && !/MYMEMORY WARNING/i.test(translatedText)) {
          return sendJson(res, 200, {
            available: true,
            translatedText,
            detectedLanguage: sourceCode.toUpperCase(),
            providerUsed: 'MyMemory Online',
          });
        }
      }
    } catch {
      // Ignore
    }

    return sendJson(res, 200, {
      available: false,
      error: 'Online translation endpoint unavailable from this network.',
    });
  }

  // Native desktop LibGen mirrors probe
  if (pathname === '/api/libgen/mirrors') {
    const body = req.method === 'POST' ? await readHttpJsonBody(req) : {};
    const customMirror =
      (typeof body.customMirror === 'string' && body.customMirror) ||
      reqUrl.searchParams.get('customMirror') ||
      '';
    const candidates = [...DESKTOP_LIBGEN_MIRRORS];
    if (customMirror.trim()) {
      try {
        const u = new URL(customMirror.trim());
        if ((u.protocol === 'https:' || u.protocol === 'http:') && !candidates.some((c) => c.url === u.origin)) {
          candidates.unshift({
            url: u.origin,
            label: `${u.hostname} (Custom)`,
            engine: /(libgen\.li|libgen\.vg|libgen\.la|libgen\.bz)/.test(u.origin) ? 'plus' : 'classic',
          });
        }
      } catch {
        // Ignore
      }
    }

    const mirrors = await Promise.all(
      candidates.map(async (c) => {
        const started = Date.now();
        try {
          const r = await fetch(c.url, {method: 'GET', signal: AbortSignal.timeout(4500)});
          return {
            ...c,
            open: r.status < 500,
            statusCode: r.status,
            latencyMs: Date.now() - started,
          };
        } catch (err) {
          return {
            ...c,
            open: false,
            latencyMs: null,
            error: err instanceof Error ? err.message : 'Unreachable',
          };
        }
      }),
    );

    mirrors.sort((a, b) => {
      if (a.open !== b.open) return a.open ? -1 : 1;
      return (a.latencyMs ?? 99999) - (b.latencyMs ?? 99999);
    });

    const best = mirrors.find((m) => m.open);
    return sendJson(res, 200, {
      mirrors,
      bestMirror: best ? best.url : null,
      discoveredCount: 0,
    });
  }

  // Native desktop Open Archive / LibGen-compatible search fallback JSON so JSON endpoints never emit HTML
  if (pathname === '/api/libgen/search') {
    const q = (reqUrl.searchParams.get('q') || '').trim();
    const limit = Math.min(50, Math.max(10, Number(reqUrl.searchParams.get('limit') || 25)));
    if (!q) return sendJson(res, 400, {error: 'Search query required.'});

    try {
      const searchUrl = new URL('https://archive.org/advancedsearch.php');
      searchUrl.searchParams.set('q', `(${q}) AND mediatype:texts`);
      searchUrl.searchParams.append('fl[]', 'identifier');
      searchUrl.searchParams.append('fl[]', 'title');
      searchUrl.searchParams.append('fl[]', 'creator');
      searchUrl.searchParams.append('fl[]', 'publisher');
      searchUrl.searchParams.append('fl[]', 'year');
      searchUrl.searchParams.append('fl[]', 'language');
      searchUrl.searchParams.append('fl[]', 'format');
      searchUrl.searchParams.append('fl[]', 'item_size');
      searchUrl.searchParams.set('rows', String(limit));
      searchUrl.searchParams.set('output', 'json');

      const ar = await fetch(searchUrl.toString(), {signal: AbortSignal.timeout(9000)});
      if (!ar.ok) return sendJson(res, 502, {error: `Catalog returned HTTP ${ar.status}`});
      const json = await ar.json();
      const docs = Array.isArray(json?.response?.docs) ? json.response.docs : [];
      const results = docs
        .filter((d) => d && d.identifier)
        .map((d) => {
          const formatsRaw = Array.isArray(d.format)
            ? d.format.map((x) => String(x || '').toLowerCase())
            : typeof d.format === 'string'
              ? [d.format.toLowerCase()]
              : [];
          const ext = formatsRaw.some((f) => f.includes('djvu'))
            ? 'djvu'
            : formatsRaw.some((f) => f.includes('epub'))
              ? 'epub'
              : 'pdf';
          const titleStr = Array.isArray(d.title) ? d.title[0] : d.title || d.identifier;
          const creatorStr = Array.isArray(d.creator) ? d.creator.join(', ') : d.creator || 'Unknown Author';
          const pubStr = Array.isArray(d.publisher) ? d.publisher[0] : d.publisher || 'Internet Archive';
          const langStr = Array.isArray(d.language) ? d.language[0] : d.language || 'English';
          const parsedYear = d.year ? Number(String(d.year).match(/\d{4}/)?.[0] || 0) || null : null;
          const sizeBytes = Number(d.item_size || 0);
          const sizeLabel =
            sizeBytes > 1024 * 1024
              ? `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`
              : sizeBytes > 1024
                ? `${Math.round(sizeBytes / 1024)} KB`
                : '—';
          return {
            id: String(d.identifier),
            md5: '',
            title: String(titleStr),
            authors: String(creatorStr),
            publisher: String(pubStr),
            year: parsedYear,
            pages: null,
            language: String(langStr),
            sizeLabel,
            sizeBytes,
            extension: ext,
            mirrorOrigin: 'https://archive.org',
            detailUrl: `https://archive.org/details/${encodeURIComponent(d.identifier)}`,
            downloadPageUrl: `https://archive.org/download/${encodeURIComponent(d.identifier)}/${encodeURIComponent(d.identifier)}.${ext}`,
          };
        });
      return sendJson(res, 200, {results, usedMirror: 'https://archive.org'});
    } catch (err) {
      return sendJson(res, 502, {error: err instanceof Error ? err.message : 'Catalog search failed.'});
    }
  }

  return sendJson(res, 404, {error: `Unsupported desktop API route: ${pathname}`});
}

function startDesktopServer() {
  return new Promise((resolve, reject) => {
    const distDir = path.join(__dirname, '..', 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');

    const server = http.createServer((req, res) => {
      void (async () => {
        try {
          const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
          if (reqUrl.pathname.startsWith('/api/')) {
            await handleDesktopApiRoute(req, res, reqUrl);
            return;
          }

          let relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
          if (!relPath) relPath = 'index.html';

          const candidate = path.normalize(path.join(distDir, relPath));
          const insideDist = candidate.startsWith(distDir);

          const targetFile =
            insideDist && fs.existsSync(candidate) && fs.statSync(candidate).isFile()
              ? candidate
              : indexHtmlPath;

          if (!fs.existsSync(targetFile)) {
            res.writeHead(200, {'Content-Type': 'text/plain; charset=utf-8'});
            res.end('DocuTrack desktop build missing dist/ bundle. Run npm run build first.');
            return;
          }

          const ext = path.extname(targetFile).toLowerCase();
          const contentType = MIME_TYPES[ext] || 'application/octet-stream';
          const data = fs.readFileSync(targetFile);
          res.writeHead(200, {'Content-Type': contentType});
          res.end(data);
        } catch (err) {
          res.writeHead(500, {'Content-Type': 'text/plain; charset=utf-8'});
          res.end(err instanceof Error ? err.message : 'Internal Server Error');
        }
      })();
    });

    const PREFERRED_PORT = 34819;
    let triedFallback = false;

    server.on('error', (err) => {
      if (!triedFallback && err && err.code === 'EADDRINUSE') {
        triedFallback = true;
        server.listen(0, '127.0.0.1');
        return;
      }
      reject(err);
    });

    server.once('listening', () => {
      const addr = server.address();
      serverInstance = server;
      resolve(addr.port);
    });

    server.listen(PREFERRED_PORT, '127.0.0.1');
  });
}

function resolveSafeChildPath(rootDir, relPath) {
  const normalizedRoot = path.resolve(rootDir);
  const rootBase = path.basename(normalizedRoot);
  const cleanedRel = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = cleanedRel.split('/').filter(Boolean);
  const innerParts = parts[0] === rootBase ? parts.slice(1) : parts;
  const resolved = path.resolve(normalizedRoot, ...innerParts);
  if (!resolved.startsWith(normalizedRoot + path.sep) && resolved !== normalizedRoot) {
    throw new Error('Unsafe path traversal blocked.');
  }
  return resolved;
}

function registerDesktopIpcHandlers() {
  ipcMain.handle('docutrack:pick-folder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory', 'createDirectory'],
      title: 'Select Hard-Disk Library Sync Folder',
    });
    if (result.canceled || !result.filePaths || result.filePaths.length === 0) return null;
    const folderPath = result.filePaths[0];
    return {
      folderPath,
      folderName: path.basename(folderPath) || 'Library',
    };
  });

  ipcMain.handle('docutrack:scan-folder', async (_event, rootDir) => {
    if (!rootDir || typeof rootDir !== 'string' || !fs.existsSync(rootDir)) return [];
    const normalizedRoot = path.resolve(rootDir);
    const rootName = path.basename(normalizedRoot) || 'Library';
    const out = [];

    async function walk(dir, relPrefix) {
      const entries = await fs.promises.readdir(dir, {withFileTypes: true});
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          await walk(full, `${relPrefix}/${entry.name}`);
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          if (!SUPPORTED_BOOK_EXTS.has(ext)) continue;
          const st = await fs.promises.stat(full);
          out.push({
            relPath: `${relPrefix}/${entry.name}`,
            name: entry.name,
            size: st.size,
            lastModified: Math.round(st.mtimeMs),
          });
        }
      }
    }

    await walk(normalizedRoot, rootName);
    return out;
  });

  ipcMain.handle('docutrack:read-folder-file', async (_event, rootDir, relPath) => {
    try {
      const target = resolveSafeChildPath(rootDir, relPath);
      const buf = await fs.promises.readFile(target);
      return new Uint8Array(buf);
    } catch {
      return null;
    }
  });

  ipcMain.handle('docutrack:write-folder-file', async (_event, rootDir, relPath, bytes) => {
    try {
      const target = resolveSafeChildPath(rootDir, relPath);
      await fs.promises.mkdir(path.dirname(target), {recursive: true});
      const nodeBuf = Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
      await fs.promises.writeFile(target, nodeBuf);
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('docutrack:delete-folder-file', async (_event, rootDir, relPath) => {
    try {
      const target = resolveSafeChildPath(rootDir, relPath);
      if (fs.existsSync(target)) {
        await fs.promises.unlink(target);
      }
      return true;
    } catch {
      return false;
    }
  });
}

async function createWindow() {
  const port = await startDesktopServer();
  const iconCandidates = [
    path.join(__dirname, '..', 'dist', 'pwa-512x512.png'),
    path.join(__dirname, '..', 'public', 'pwa-512x512.png'),
  ];
  const resolvedIcon = iconCandidates.find((p) => fs.existsSync(p));

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 920,
    minHeight: 620,
    title: 'DocuTrack',
    autoHideMenuBar: true,
    ...(resolvedIcon ? {icon: resolvedIcon} : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: true,
    },
  });

  if (typeof mainWindow.removeMenu === 'function') {
    mainWindow.removeMenu();
  }
  mainWindow.setMenuBarVisibility(false);

  mainWindow.webContents.setWindowOpenHandler(({url}) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      void shell.openExternal(url);
    }
    return {action: 'deny'};
  });

  await mainWindow.loadURL(`http://127.0.0.1:${port}`);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  registerDesktopIpcHandlers();
  void createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (serverInstance) {
    serverInstance.close();
    serverInstance = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
