export interface BoardsListResult {
  summaries: BoardSummaryRecord[];
  deletedIds: string[];
}

export interface BoardSummaryRecord {
  id: string;
  title: string;
  thumbnailDataUrl: string;
  thumbnailVersion?: number;
  createdAt: string;
  updatedAt: string;
}

export interface BoardRecordLike extends BoardSummaryRecord {
  canvasData: unknown;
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

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

declare module 'react' {
  interface CSSProperties {
    WebkitAppRegion?: 'drag' | 'no-drag';
  }
}
