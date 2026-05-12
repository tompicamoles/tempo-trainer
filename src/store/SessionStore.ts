import { openDB, type IDBPDatabase } from "idb";
import type { Preset } from "../engine/types";

const DB_NAME = "tempo-trainer";
const DB_VERSION = 1;
const STORE = "presets";

export class SessionStore {
  private db: IDBPDatabase | null = null;

  async init(): Promise<void> {
    this.db = await openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: "id" });
        }
      },
    });
  }

  private require(): IDBPDatabase {
    if (this.db === null) throw new Error("SessionStore not initialized");
    return this.db;
  }

  async savePreset(preset: Preset): Promise<void> {
    await this.require().put(STORE, preset);
  }

  async getPreset(id: string): Promise<Preset | undefined> {
    return this.require().get(STORE, id);
  }

  async listPresets(): Promise<Preset[]> {
    return this.require().getAll(STORE);
  }

  async deletePreset(id: string): Promise<void> {
    await this.require().delete(STORE, id);
  }

  close(): void {
    this.db?.close();
    this.db = null;
  }
}
