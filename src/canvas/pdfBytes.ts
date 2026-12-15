/**
 * Open Whiteboard — Pure PDF Byte Helpers
 *
 * Shared by the canvas importer, PDF widget, and export engine. Kept free of
 * React/DOM imports so headless callers (Board Picker thumbnails) can decode
 * PDF payloads before any PDF UI component mounts.
 */

/**
 * Decodes a base64 `data:` URL (or a bare base64 payload) into raw PDF bytes.
 */
export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}
