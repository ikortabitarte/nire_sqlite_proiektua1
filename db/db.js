import * as SQLite from "expo-sqlite";

let dbPromise = null;

export function getDB() {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync("database.db");
  }
  return dbPromise;
}

/** Taulak sortu eta gakoak aktibatu */
export async function initDB() {
  const db = await getDB();

  await db.withTransactionAsync(async () => {
    // FK
    await db.execAsync("PRAGMA foreign_keys = ON;");

    // Taulak sortu
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS proiektuak (
        id INTEGER PRIMARY KEY NOT NULL,
        izena TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS langileak (
        id INTEGER PRIMARY KEY NOT NULL,
        izena TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS orduak (
        id INTEGER PRIMARY KEY NOT NULL,
        proiektu_id INTEGER NOT NULL,
        langile_id INTEGER NOT NULL,
        hasiera_data TEXT NOT NULL,
        amaiera_data TEXT NOT NULL,
        ordu_kopurua INTEGER NOT NULL,
        deskribapena TEXT NOT NULL,
        FOREIGN KEY (proiektu_id) REFERENCES proiektuak(id),
        FOREIGN KEY (langile_id) REFERENCES langileak(id)
      );
    `);

    // 3. MIGRAZIOAK: Zutabe berriak gehitu existitzen den taulari
    // Erroreak kudeatzen ditugu zutabea dagoeneko existitzen bada (try/catch)
    const columnsToAdd = [
      "ALTER TABLE orduak ADD COLUMN remote_id INTEGER;",
      "ALTER TABLE orduak ADD COLUMN updated_at TEXT DEFAULT CURRENT_TIMESTAMP;",
      "ALTER TABLE orduak ADD COLUMN is_dirty INTEGER DEFAULT 0;",
    ];

    for (const sql of columnsToAdd) {
      try {
        await db.execAsync(sql);
        console.log(`Migrazioa eginda: ${sql}`);
      } catch (e) {
        // Zutabea badagoeneko badago, SQLite-k errorea emango du
        console.log("Zutabea bazegoen, ez da gehitu.");
      }
    }
    // 4. DATUAK EGUNERATU (Zaharrak direnak sinkronizaziorako prestatu)
    try {
      const gaur = new Date().toISOString(); // "2024-03-21T10:00:00.000Z" formatua

      // remote_id NULL dutenak bakarrik prozesatu
      const orduakGuztiak = await db.getAllAsync(
        "SELECT id FROM orduak WHERE remote_id IS NULL;",
      );

      if (orduakGuztiak.length > 0) {
        console.log(`${orduakGuztiak.length} erregistro eguneratzen...`);

        for (const fila of orduakGuztiak) {
          await db.runAsync(
            `UPDATE orduak 
             SET remote_id = ?, 
                 is_dirty = 1, 
                 updated_at = ? 
             WHERE id = ?;`,
            [fila.id, gaur, fila.id],
          );
        }
        console.log("Zutabe berriak gaurko datarekin bete dira.");
      }
    } catch (err) {
      console.error("Errorea datuak hasieratzean:", err);
    }
  });
  console.log("DB hasieratuta");
}

/** 6 proiektu, 6 langile eta 15 ordu */
export async function seedDB() {
  const db = await getDB();

  await db.withTransactionAsync(async () => {
    await db.execAsync("PRAGMA foreign_keys = ON;");

    // datuak?
    const row = await db.getFirstAsync(
      "SELECT COUNT(*) AS cnt FROM proiektuak;",
    );
    const cnt = row?.cnt ?? 0;
    if (cnt > 0) {
      console.log("Seed dagoeneko eginda");
      return;
    }

    // --- 1) PROIEKTUAK ---
    const proiektuak = [
      "EuskarApp Garapena",
      "Web Korporatiboa",
      "Datuen Azterketa",
      "Dokumentu Kudeaketa",
      "Sare Sozialen Plataforma",
      "Energia Aplikazioa",
    ];
    for (const izena of proiektuak) {
      await db.runAsync("INSERT INTO proiektuak (izena) VALUES (?);", [izena]);
    }

    // --- 2) LANGILEAK ---
    const langileak = [
      "Ane Lertxundi",
      "Jon Mendizabal",
      "Irati Olaizola",
      "Mikel Agirre",
      "Leire Arrieta",
      "Ander Etxebarria",
    ];
    for (const izena of langileak) {
      await db.runAsync("INSERT INTO langileak (izena) VALUES (?);", [izena]);
    }

    // --- 3) ORDUAK ---
    const orduak = [
      { p: 1, l: 1, h: "2025-11-01", a: "2025-11-01", o: 5, d: "UI diseinua" },
      { p: 1, l: 2, h: "2025-11-02", a: "2025-11-02", o: 4, d: "API garapena" },
      {
        p: 2,
        l: 3,
        h: "2025-11-03",
        a: "2025-11-03",
        o: 6,
        d: "Frontend egokitzapena",
      },
      {
        p: 2,
        l: 4,
        h: "2025-11-04",
        a: "2025-11-04",
        o: 3,
        d: "Test automatizatuak",
      },
      {
        p: 3,
        l: 5,
        h: "2025-11-05",
        a: "2025-11-05",
        o: 7,
        d: "Datuen modelaketa",
      },
      {
        p: 3,
        l: 6,
        h: "2025-11-06",
        a: "2025-11-06",
        o: 4,
        d: "Script eguneraketa",
      },
      {
        p: 4,
        l: 1,
        h: "2025-11-07",
        a: "2025-11-07",
        o: 5,
        d: "Dokumentazio gida",
      },
      {
        p: 4,
        l: 2,
        h: "2025-11-08",
        a: "2025-11-08",
        o: 8,
        d: "Backend hobetzea",
      },
      {
        p: 5,
        l: 3,
        h: "2025-11-09",
        a: "2025-11-09",
        o: 6,
        d: "Komunikazio interfazea",
      },
      {
        p: 5,
        l: 4,
        h: "2025-11-10",
        a: "2025-11-10",
        o: 3,
        d: "Bideo tutorialak",
      },
      {
        p: 6,
        l: 5,
        h: "2025-11-11",
        a: "2025-11-11",
        o: 4,
        d: "Energia neurketa",
      },
      {
        p: 6,
        l: 6,
        h: "2025-11-12",
        a: "2025-11-12",
        o: 7,
        d: "Txosten teknikoa",
      },
      {
        p: 1,
        l: 3,
        h: "2025-11-13",
        a: "2025-11-13",
        o: 5,
        d: "Diseinu bilera",
      },
      {
        p: 2,
        l: 5,
        h: "2025-11-14",
        a: "2025-11-14",
        o: 6,
        d: "Erabiltzaile proba",
      },
      {
        p: 3,
        l: 2,
        h: "2025-11-15",
        a: "2025-11-15",
        o: 4,
        d: "API dokumentazioa",
      },
    ];

    for (const item of orduak) {
      await db.runAsync(
        `INSERT INTO orduak
         (proiektu_id, langile_id, hasiera_data, amaiera_data, ordu_kopurua, deskribapena)
         VALUES (?, ?, ?, ?, ?, ?);`,
        [item.p, item.l, item.h, item.a, item.o, item.d],
      );
    }

    console.log("Seed datuak txertatuta!");
  });
}
