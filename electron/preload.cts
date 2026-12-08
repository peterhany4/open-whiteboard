import { contextBridge, ipcRenderer } from 'electron';

export interface BoardRecordLike {
  id: string;
  title: string;
  thumbnailDataUrl: string;
  createdAt: string;
  updatedAt: string;
  canvasData: unknown;
}

export interface BoardSummaryLike {
  id: string;
  title: string;
  thumbnailDataUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface BoardsListResult {
  summaries: BoardSummaryLike[];
  deletedIds: string[];
}

export interface ClipboardReadResult {
  text: string;
  imageDataUrl: string | null;
  imageMime: string | null;
  fileName?: string | null;
}

export interface ElectronAPI {
  isElectron: boolean;
  minimize: () => Promise<void>;
  maximize: () => Promise<void>;
  close: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  onMaximizeChange: (callback: (isMaximized: boolean) => void) => () => void;
  saveWhiteboard: (
    defaultTitle: string,
    fileContent: string
  ) => Promise<{ success: boolean; canceled?: boolean; filePath?: string }>;
  openWhiteboard: () => Promise<{
    success: boolean;
    canceled?: boolean;
    filePath?: string;
    content?: string;
  }>;
  openImage: () => Promise<{
    success: boolean;
    canceled?: boolean;
    filePath?: string;
    fileName?: string;
    dataUrl?: string;
  }>;
  openDocument: () => Promise<{
    success: boolean;
    canceled?: boolean;
    filePath?: string;
    fileName?: string;
    arrayBuffer?: ArrayBuffer;
  }>;
  listBoards: () => Promise<BoardsListResult>;
  getBoard: (id: string) => Promise<BoardRecordLike | null>;
  saveBoard: (record: BoardRecordLike) => Promise<boolean>;
  saveBoardSync: (record: BoardRecordLike) => boolean;
  deleteBoard: (id: string) => Promise<boolean>;
  readClipboard: () => Promise<ClipboardReadResult>;
  writeClipboardText: (text: string) => Promise<boolean>;
}

const electronAPI: ElectronAPI = {
  isElectron: true,
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
  onMaximizeChange: (callback: (isMaximized: boolean) => void) => {
    const handler = (_: any, isMax: boolean) => callback(isMax);
    ipcRenderer.on('window:maximize-change', handler);
    return () => {
      ipcRenderer.removeListener('window:maximize-change', handler);
    };
  },
  saveWhiteboard: (defaultTitle: string, fileContent: string) =>
    ipcRenderer.invoke('file:save-whiteboard', { defaultTitle, fileContent }),
  openWhiteboard: () => ipcRenderer.invoke('file:open-whiteboard'),
  openImage: () => ipcRenderer.invoke('file:open-image'),
  openDocument: () => ipcRenderer.invoke('file:open-document'),
  listBoards: () => ipcRenderer.invoke('boards:list'),
  getBoard: (id: string) => ipcRenderer.invoke('boards:get', id),
  saveBoard: (record: BoardRecordLike) => ipcRenderer.invoke('boards:save', record),
  saveBoardSync: (record: BoardRecordLike) => ipcRenderer.sendSync('boards:save-sync', record),
  deleteBoard: (id: string) => ipcRenderer.invoke('boards:delete', id),
  readClipboard: () => ipcRenderer.invoke('clipboard:read'),
  writeClipboardText: (text: string) => ipcRenderer.invoke('clipboard:write-text', text),
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);
