import { getDB } from "../db/db";
import api from "./api";

// Interfazeak definitu datuen egitura ziurtatzeko
interface Ordua {
  id?: number;
  remote_id: number | null;
  proiektu_id: number;
  langile_id: number;
  hasiera_data: string;
  amaiera_data: string;
  ordu_kopurua: number;
  deskribapena: string;
  is_dirty: number;
  updated_at: string;
}

interface Proiektua {
  id: number;
  izena: string;
}

interface Langilea {
  id: number;
  izena: string;
}

export const SyncService = {
  /**
   * Sinkronizazio fluxu osoa
   */
  async syncEverything(): Promise<void> {
    try {
      console.log("Sinkronizazioa hasten...");
      await this.pushHours();
      await this.pullAllData();
      console.log("Sinkronizazioa ondo amaitu da.");
    } catch (error) {
      console.error("Sinkronizazio errore orokorra:", error);
    }
  },

  /**
   * PUSH: Lokalean aldatutako orduak (is_dirty = 1) zerbitzarira bidali
   */
  async pushHours(): Promise<void> {
    const db = await getDB();

    // Bilatu bidali gabe daudenak
    const dirtyRows = (await db.getAllAsync(
      "SELECT * FROM orduak WHERE is_dirty = 1",
    )) as Ordua[];

    if (dirtyRows.length === 0) return;

    try {
      const response = await api.post(`/sync-hours`, {
        orduak: dirtyRows,
      });

      if (response.data.status === "success") {
        const savedItems = response.data.data;

        for (const item of savedItems) {
          // Garrantzitsua: remote_id eguneratu eta is_dirty garbitu
          await db.runAsync(
            `UPDATE orduak 
             SET is_dirty = 0, remote_id = ?, updated_at = ? 
             WHERE id = ? OR remote_id = ?`,
            [item.id, item.updated_at, item.id, item.id],
          );
        }
      }
    } catch (error) {
      console.error("Errorea PUSH egitean:", error);
      throw error;
    }
  },

  /**
   * PULL: Zerbitzariko datu guztiak deskargatu eta SQLite sinkronizatu
   */
  async pullAllData(): Promise<void> {
    const db = await getDB();

    try {
      const response = await api.get<{
        proiektuak: Proiektua[];
        langileak: Langilea[];
        orduak: any[];
      }>(`/sync-data`);

      const { proiektuak, langileak, orduak } = response.data;

      // --- PROIEKTUAK ---
      for (const p of proiektuak) {
        await db.runAsync(
          "INSERT OR REPLACE INTO proiektuak (id, izena) VALUES (?, ?)",
          [p.id, p.izena],
        );
      }

      // --- LANGILEAK ---
      for (const l of langileak) {
        await db.runAsync(
          "INSERT OR REPLACE INTO langileak (id, izena) VALUES (?, ?)",
          [l.id, l.izena],
        );
      }

      // --- ORDUAK ---
      for (const o of orduak) {
        // Begiratu ea lokalean badagoen remote_id horrekin
        const localRow = await db.getFirstAsync(
          "SELECT id FROM orduak WHERE remote_id = ?",
          [o.id],
        );

        if (!localRow) {
          await db.runAsync(
            `INSERT INTO orduak 
             (remote_id, proiektu_id, langile_id, hasiera_data, amaiera_data, ordu_kopurua, deskribapena, is_dirty, updated_at) 
             VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
            [
              o.id,
              o.proiektu_id,
              o.langile_id,
              o.hasiera_data,
              o.amaiera_data,
              o.ordu_kopurua,
              o.deskribapena,
              o.updated_at,
            ],
          );
        } else {
          // Lokalean badago, baina is_dirty = 0 bada (ez badugu lokalean aldatu),
          // zerbitzarikoa gailentzen da
          await db.runAsync(
            `UPDATE orduak SET 
              proiektu_id = ?, langile_id = ?, hasiera_data = ?, 
              amaiera_data = ?, ordu_kopurua = ?, deskribapena = ?, 
              updated_at = ? 
             WHERE remote_id = ? AND is_dirty = 0`,
            [
              o.proiektu_id,
              o.langile_id,
              o.hasiera_data,
              o.amaiera_data,
              o.ordu_kopurua,
              o.deskribapena,
              o.updated_at,
              o.id,
            ],
          );
        }
      }
    } catch (error) {
      console.error("Errorea PULL egitean:", error);
      throw error;
    }
  },
};
