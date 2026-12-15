import { app, BrowserWindow, ipcMain, dialog, shell, clipboard } from 'electron';
import path from 'node:path';
import fs from 'node:fs';

function log(msg: string) {
  try {
    const logPath = path.join(app.getPath('userData'), 'launch.log');
    fs.appendFileSync(logPath, `[${new Date().toISOString()}] ${msg}\n`);
  } catch {}
}

log('--- Electron Main Process Evaluated ---');

interface WindowState {
  width: number;
  height: number;
  x?: number;
  y?: number;
  isMaximized?: boolean;
}

const DEFAULT_STATE: WindowState = {
  width: 1280,
  height: 820,
};

let mainWindow: BrowserWindow | null = null;

function getStateFilePath(): string {
  try {
    return path.join(app.getPath('userData'), 'window-state.json');
  } catch {
    return '';
  }
}

function loadWindowState(): WindowState {
  try {
    const statePath = getStateFilePath();
    if (statePath && fs.existsSync(statePath)) {
      const data = fs.readFileSync(statePath, 'utf-8');
      return { ...DEFAULT_STATE, ...JSON.parse(data) };
    }
  } catch (err) {
    console.warn('[Electron Main] Could not load window state, using default:', err);
  }
  return DEFAULT_STATE;
}

function saveWindowState(win: BrowserWindow) {
  try {
    const statePath = getStateFilePath();
    if (!statePath) return;
    const isMaximized = win.isMaximized();
    if (!isMaximized) {
      const bounds = win.getBounds();
      const state: WindowState = {
        width: bounds.width,
        height: bounds.height,
        x: bounds.x,
        y: bounds.y,
        isMaximized: false,
      };
      fs.writeFileSync(statePath, JSON.stringify(state), 'utf-8');
    } else {
      const existing = loadWindowState();
      fs.writeFileSync(
        statePath,
        JSON.stringify({ ...existing, isMaximized: true }),
        'utf-8'
      );
    }
  } catch (err) {
    console.warn('[Electron Main] Could not save window state:', err);
  }
}

// ================= Durable Board Persistence (userData/boards) =================

const DELETED_BOARDS_FILE = '_deleted.json';

interface BoardSummaryLike {
  id: string;
  title: string;
  thumbnailDataUrl: string;
  thumbnailVersion?: number;
  createdAt: string;
  updatedAt: string;
}

interface BoardRecordLike extends BoardSummaryLike {
  canvasData: unknown;
}

interface ClipboardReadResult {
  text: string;
  imageDataUrl: string | null;
  imageMime: string | null;
  fileName: string | null;
}

function getBoardsDir(): string {
  return path.join(app.getPath('userData'), 'boards');
}

function ensureBoardsDir(): string {
  const dir = getBoardsDir();
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function sanitizeBoardId(id: unknown): string {
  return String(id ?? '').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function getBoardFilePath(id: unknown): string {
  return path.join(getBoardsDir(), `${sanitizeBoardId(id)}.json`);
}

function getDeletedFilePath(): string {
  return path.join(getBoardsDir(), DELETED_BOARDS_FILE);
}

function writeJsonAtomic(targetPath: string, data: unknown): void {
  ensureBoardsDir();
  const tmpPath = `${targetPath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data), 'utf-8');
  fs.renameSync(tmpPath, targetPath);
}

function readDeletedBoardIds(): string[] {
  try {
    const raw = fs.readFileSync(getDeletedFilePath(), 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

function writeDeletedBoardIds(ids: string[]): void {
  writeJsonAtomic(getDeletedFilePath(), [...new Set(ids)]);
}

function addDeletedBoardId(id: string): void {
  const ids = readDeletedBoardIds();
  if (!ids.includes(id)) {
    ids.push(id);
    writeDeletedBoardIds(ids);
  }
}

function removeDeletedBoardId(id: string): void {
  const ids = readDeletedBoardIds();
  if (ids.includes(id)) {
    writeDeletedBoardIds(ids.filter((existing) => existing !== id));
  }
}

function saveBoardRecord(record: BoardRecordLike): boolean {
  if (!record || typeof record.id !== 'string' || record.id.length === 0) return false;
  writeJsonAtomic(getBoardFilePath(record.id), record);
  removeDeletedBoardId(record.id);
  return true;
}

function readBoardRecord(id: string): BoardRecordLike | null {
  try {
    const raw = fs.readFileSync(getBoardFilePath(id), 'utf-8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed.id === 'string' ? (parsed as BoardRecordLike) : null;
  } catch {
    return null;
  }
}

function listBoardSummaries(): { summaries: BoardSummaryLike[]; deletedIds: string[] } {
  const summaries: BoardSummaryLike[] = [];
  try {
    const dir = ensureBoardsDir();
    for (const fileName of fs.readdirSync(dir)) {
      if (!fileName.endsWith('.json') || fileName.startsWith('_')) continue;
      const record = readBoardRecord(fileName.slice(0, -'.json'.length));
      if (!record) continue;
      summaries.push({
        id: record.id,
        title: record.title ?? 'Untitled whiteboard',
        thumbnailDataUrl: record.thumbnailDataUrl ?? '',
        ...(typeof record.thumbnailVersion === 'number'
          ? { thumbnailVersion: record.thumbnailVersion }
          : {}),
        createdAt: record.createdAt ?? new Date(0).toISOString(),
        updatedAt: record.updatedAt ?? new Date(0).toISOString(),
      });
    }
  } catch (err) {
    console.warn('[Electron Main] Could not list boards:', err);
  }
  return { summaries, deletedIds: readDeletedBoardIds() };
}

function deleteBoardRecord(id: string): boolean {
  try {
    const filePath = getBoardFilePath(id);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    addDeletedBoardId(id);
    return true;
  } catch (err) {
    console.warn('[Electron Main] Could not delete board:', err);
    return false;
  }
}

const IMAGE_EXTENSION_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
};

function imageFileToDataUrl(filePath: string): { dataUrl: string; mime: string } | null {
  try {
    const ext = path.extname(filePath).toLowerCase().replace('.', '');
    const mime = IMAGE_EXTENSION_MIME[ext];
    if (!mime || !fs.existsSync(filePath)) return null;
    const buffer = fs.readFileSync(filePath);
    return { dataUrl: `data:${mime};base64,${buffer.toString('base64')}`, mime };
  } catch {
    return null;
  }
}

function imageDataUrlFromBuffer(mime: string, buffer: Buffer): string {
  return `data:${mime};base64,${buffer.toString('base64')}`;
}

async function readCopiedImageFilePath(items: Electron.ClipboardItem[]): Promise<{
  dataUrl: string;
  mime: string;
  fileName: string;
} | null> {
  // Windows FileNameW clipboard format (UTF-16LE, NUL separated file paths).
  for (const item of items) {
    const fileNameFormat = item.types.find((type) => /filenamew/i.test(type));
    if (!fileNameFormat) continue;
    try {
      const blob = (await item.getType(fileNameFormat)) as Blob;
      const raw = Buffer.from(await blob.arrayBuffer());
      const decoded = raw.toString('utf16le').replace(/\u0000+$/g, '');
      for (const candidate of decoded.split('\u0000')) {
        if (!candidate.trim()) continue;
        const result = imageFileToDataUrl(candidate.trim());
        if (result) {
          return { ...result, fileName: path.basename(candidate.trim()) };
        }
      }
    } catch {
      // FileNameW payload is platform specific; try the next format.
    }
  }

  // Standard text/uri-list (file:// URLs), including Windows Explorer copies.
  for (const item of items) {
    const uriFormat = item.types.find((type) => /text\/uri-list/i.test(type));
    if (!uriFormat) continue;
    try {
      const blob = (await item.getType(uriFormat)) as Blob;
      const uriList = await blob.text();
      for (const line of uriList.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#') || !trimmed.startsWith('file://')) continue;
        const filePath = decodeURIComponent(trimmed.replace(/^file:\/\/\/?/, ''));
        const normalized = process.platform === 'win32' ? filePath.replace(/\//g, '\\') : filePath;
        const result = imageFileToDataUrl(normalized);
        if (result) {
          return { ...result, fileName: path.basename(normalized) };
        }
      }
    } catch {
      // text/uri-list may be absent or malformed.
    }
  }

  return null;
}

async function readSystemClipboard(): Promise<ClipboardReadResult> {
  const result: ClipboardReadResult = {
    text: '',
    imageDataUrl: null,
    imageMime: null,
    fileName: null,
  };

  try {
    result.text = (await clipboard.readText()) || '';
  } catch {
    result.text = '';
  }

  let items: Electron.ClipboardItem[] = [];
  try {
    items = await clipboard.read();
  } catch {
    items = [];
  }

  // Native image content (e.g., "Copy image" from a browser or Snipping Tool).
  for (const item of items) {
    const imageType = item.types.find((type) => type.startsWith('image/'));
    if (!imageType) continue;
    try {
      const blob = (await item.getType(imageType)) as Blob;
      const buffer = Buffer.from(await blob.arrayBuffer());
      if (buffer.length > 0) {
        const mime = imageType.toLowerCase().split(';')[0];
        result.imageDataUrl = imageDataUrlFromBuffer(mime, buffer);
        result.imageMime = mime;
        break;
      }
    } catch {
      // Some clipboard MIME types cannot be materialized; continue searching.
    }
  }

  if (!result.imageDataUrl) {
    const copiedFile = await readCopiedImageFilePath(items);
    if (copiedFile) {
      result.imageDataUrl = copiedFile.dataUrl;
      result.imageMime = copiedFile.mime;
      result.fileName = copiedFile.fileName;
    }
  }

  return result;
}

function createWindow() {
  log('createWindow called');
  const state = loadWindowState();
  const buildIcon = path.join(__dirname, '../build/icon.ico');
  const distIcon = path.join(__dirname, '../dist/favicon.ico');
  const iconPath = fs.existsSync(buildIcon)
    ? buildIcon
    : fs.existsSync(distIcon)
    ? distIcon
    : undefined;

  log(`Icon resolved: ${iconPath}`);
  mainWindow = new BrowserWindow({
    title: 'Open Whiteboard',
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    backgroundColor: '#1E1E1E',
    autoHideMenuBar: true,
    show: true,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: false,
    },
  });

  log(`BrowserWindow created. HWND: ${mainWindow.getNativeWindowHandle().readInt32LE(0)}`);

  if (state.isMaximized) {
    mainWindow.maximize();
  }

  mainWindow.once('ready-to-show', () => {
    log('ready-to-show fired');
    mainWindow?.show();
    mainWindow?.focus();
  });

  mainWindow.webContents.on('did-finish-load', () => {
    log('did-finish-load fired');
    mainWindow?.show();
  });

  mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    log(`did-fail-load: code=${code} desc=${desc} url=${url}`);
  });

  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    log(`render-process-gone: ${JSON.stringify(details)}`);
  });

  mainWindow.webContents.on('console-message', (_e, level, message, line, sourceId) => {
    log(`[Renderer Console lvl=${level}] ${message} (${sourceId}:${line})`);
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximize-change', true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximize-change', false);
  });

  mainWindow.on('enter-full-screen', () => {
    mainWindow?.webContents.send('window:maximize-change', true);
  });

  mainWindow.on('leave-full-screen', () => {
    mainWindow?.webContents.send('window:maximize-change', false);
  });

  mainWindow.on('close', () => {
    log('mainWindow close event');
    if (mainWindow) {
      saveWindowState(mainWindow);
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    log(`Loading dev URL: ${devUrl}`);
    mainWindow.loadURL(devUrl);
  } else {
    const localIndex = path.join(__dirname, '../dist/index.html');
    const fallbackIndex = path.join(app.getAppPath(), 'dist/index.html');
    const targetFile = fs.existsSync(localIndex) ? localIndex : fallbackIndex;
    log(`Loading target file: ${targetFile} (exists: ${fs.existsSync(targetFile)})`);
    mainWindow.loadFile(targetFile).catch((err) => {
      log(`mainWindow.loadFile error: ${err.message}`);
    });
  }
}

const gotTheLock = app.requestSingleInstanceLock();
log(`Single instance lock obtained: ${gotTheLock}`);
if (!gotTheLock) {
  log('Could not get single instance lock - quitting');
  app.quit();
} else {
  app.on('second-instance', () => {
    log('second-instance event received');
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    log('app.whenReady resolved');
    ipcMain.handle('window:minimize', () => {
      mainWindow?.minimize();
    });

    ipcMain.handle('window:maximize', () => {
      if (!mainWindow) return;
      if (mainWindow.isFullScreen()) {
        mainWindow.setFullScreen(false);
      } else if (mainWindow.isMaximized()) {
        mainWindow.unmaximize();
      } else {
        mainWindow.maximize();
      }
    });

    ipcMain.handle('window:close', () => {
      mainWindow?.close();
    });

    ipcMain.handle('window:isMaximized', () => {
      return mainWindow?.isMaximized() ?? false;
    });

    // ---- Durable board persistence ----
    ipcMain.handle('boards:list', () => listBoardSummaries());

    ipcMain.handle('boards:get', (_e, id: string) => readBoardRecord(id));

    ipcMain.handle('boards:save', (_e, record: BoardRecordLike) => {
      return saveBoardRecord(record);
    });

    ipcMain.on('boards:save-sync', (event, record: BoardRecordLike) => {
      try {
        event.returnValue = saveBoardRecord(record);
      } catch (err) {
        console.warn('[Electron Main] Synchronous board save failed:', err);
        event.returnValue = false;
      }
    });

    ipcMain.handle('boards:delete', (_e, id: string) => deleteBoardRecord(id));

    // ---- Native clipboard bridge ----
    ipcMain.handle('clipboard:read', () => readSystemClipboard());

    ipcMain.handle('clipboard:write-text', async (_e, text: string) => {
      try {
        await clipboard.writeText(typeof text === 'string' ? text : '');
        return true;
      } catch (err) {
        console.warn('[Electron Main] Clipboard write failed:', err);
        return false;
      }
    });

    ipcMain.handle(
      'file:save-whiteboard',
      async (_, { defaultTitle, fileContent }: { defaultTitle: string; fileContent: string }) => {
        if (!mainWindow) return { success: false };
        const safeTitle = (defaultTitle || 'Whiteboard').replace(/[\\/:*?"<>|]/g, '_');
        const result = await dialog.showSaveDialog(mainWindow, {
          title: 'Save Whiteboard File',
          defaultPath: `${safeTitle}.whiteboard`,
          filters: [
            { name: 'Open Whiteboard Bundle (*.whiteboard)', extensions: ['whiteboard'] },
            { name: 'JSON Document (*.json)', extensions: ['json'] },
          ],
        });

        if (result.canceled || !result.filePath) {
          return { success: false, canceled: true };
        }

        fs.writeFileSync(result.filePath, fileContent, 'utf-8');
        return { success: true, filePath: result.filePath };
      }
    );

    ipcMain.handle('file:open-whiteboard', async () => {
      if (!mainWindow) return { success: false };
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Open Whiteboard File',
        filters: [
          {
            name: 'Open Whiteboard Files (*.whiteboard, *.json)',
            extensions: ['whiteboard', 'json'],
          },
        ],
        properties: ['openFile'],
      });

      if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
        return { success: false, canceled: true };
      }

      const filePath = result.filePaths[0];
      const content = fs.readFileSync(filePath, 'utf-8');
      return { success: true, filePath, content };
    });

    ipcMain.handle('file:open-image', async () => {
      if (!mainWindow) return { success: false };
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Insert Local Image',
        filters: [
          {
            name: 'Image Files (*.png, *.jpg, *.jpeg, *.webp, *.svg)',
            extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg'],
          },
        ],
        properties: ['openFile'],
      });

      if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
        return { success: false, canceled: true };
      }

      const filePath = result.filePaths[0];
      const buffer = fs.readFileSync(filePath);
      const ext = path.extname(filePath).toLowerCase().replace('.', '');
      const mime = ext === 'svg' ? 'image/svg+xml' : ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
      const dataUrl = `data:${mime};base64,${buffer.toString('base64')}`;
      const fileName = path.basename(filePath);

      return { success: true, filePath, fileName, dataUrl };
    });

    ipcMain.handle('file:open-document', async () => {
      if (!mainWindow) return { success: false };
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Insert Local PDF Document',
        filters: [
          {
            name: 'PDF Documents (*.pdf)',
            extensions: ['pdf'],
          },
        ],
        properties: ['openFile'],
      });

      if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
        return { success: false, canceled: true };
      }

      const filePath = result.filePaths[0];
      const buffer = fs.readFileSync(filePath);
      const fileName = path.basename(filePath);

      return {
        success: true,
        filePath,
        fileName,
        arrayBuffer: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
      };
    });

    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
