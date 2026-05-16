export type StorageObject = {
  /** Opaque key the backend uses to find the bytes later. */
  key: string;
  /** Original filename for display only. */
  filename: string;
  mimeType: string;
  sizeBytes: number;
};

export interface Storage {
  put(input: {
    tenantId: string;
    filename: string;
    mimeType: string;
    bytes: Uint8Array;
  }): Promise<StorageObject>;
  read(key: string): Promise<Uint8Array>;
  remove(key: string): Promise<void>;
}
