import AsyncStorage from "@react-native-async-storage/async-storage";
import { Camera } from "expo-camera";
import * as Location from "expo-location";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import KameraModala from "../components/kamera-modala";
import { getDB, initDB, seedDB } from "../db/db";
import sareaInfoStatus from "../hooks/sarea-info-status";
import { SyncService } from "../services/sync-service";

type Proiektua = { id: number; izena: string };

// Egoerak: Hasi barik / Egiten / Amaituta
type Egoera = "HASI_BARIK" | "EGITEN" | "AMAITUTA";
type EgoeraMapa = { [id: number]: Egoera };

// Frogak: non hasi den lana eta emaitzaren argazkia
type Froga = {
  kokapena?: { latitude: number; longitude: number };
  argazkia?: string;
};
type FrogaMapa = { [id: number]: Froga };

const EGOERA_KEY = "proiektuEgoerak";
const FROGA_KEY = "proiektuFrogak";

export default function HomeTab() {
  const [proiektuak, setProiektuak] = useState<Proiektua[]>([]);
  const [egoerak, setEgoerak] = useState<EgoeraMapa>({});
  const [frogak, setFrogak] = useState<FrogaMapa>({});
  const [kokatzen, setKokatzen] = useState(false); // GPSaren zain
  const [kamerakoId, setKamerakoId] = useState<number | null>(null); // null = kamera itxita
  const { connected } = sareaInfoStatus();
  const [isSyncing, setIsSyncing] = useState(false);

  const kargatu = async () => {
    try {
      const db = await getDB();
      const rows = (await db.getAllAsync(
        "SELECT id, izena FROM proiektuak ORDER BY izena ASC;",
      )) as Proiektua[];
      setProiektuak(rows);
    } catch (err) {
      console.error("SELECT errorea:", err);
    }
  };

  // AsyncStorage-tik egoerak kargatu
  const kargatuEgoerak = async () => {
    try {
      const json = await AsyncStorage.getItem(EGOERA_KEY);
      if (json) {
        const parsed = JSON.parse(json) as EgoeraMapa;
        setEgoerak(parsed);
      }
      const frogaJson = await AsyncStorage.getItem(FROGA_KEY);
      if (frogaJson) setFrogak(JSON.parse(frogaJson) as FrogaMapa);
    } catch (err) {
      console.error("Egoerak kargatzean errorea:", err);
    }
  };

  // Hasierako karga eta sinkronizazioa: DB + seed + proiektuak + egoerak
  useEffect(() => {
    const handleSync = async () => {
      // Soilik sinkronizatu konektatuta bagaude eta ez badago beste sinkronizazio bat martxan
      if (connected && !isSyncing) {
        try {
          setIsSyncing(true);
          await SyncService.syncEverything();
          console.log("Sinkronizazio automatikoa burututa");
        } catch (error) {
          console.error("Errorea sinkronizazioan:", error);
        } finally {
          setIsSyncing(false);
        }
      } else {
        console.log(
          "Ez dago konektatuta edo sinkronizazio bat dago martxan, ez da sinkronizatuko",
        );
        await initDB();
        await seedDB();
      }
      await kargatu();
      await kargatuEgoerak();
    };
    handleSync();
  }, [connected]); // 'connected' aldatzen denean (offline -> online), exekutatu egingo da

  // Egoera aldatzeko funtzio bat
  const hurrengoEgoera = (oraingoa?: Egoera): Egoera => {
    if (oraingoa === "HASI_BARIK") return "EGITEN";
    if (oraingoa === "EGITEN") return "AMAITUTA";
    // undefined edo AMAITUTA bada → Hasi barik
    return "HASI_BARIK";
  };

  // Egoera berria (eta froga, baldin badago) gorde
  const gordeEgoera = async (id: number, egoera: Egoera, froga?: Froga) => {
    const egoeraBerriak = { ...egoerak, [id]: egoera };
    const frogaBerriak = { ...frogak, [id]: { ...frogak[id], ...froga } };
    setEgoerak(egoeraBerriak);
    setFrogak(frogaBerriak);
    try {
      await AsyncStorage.setItem(EGOERA_KEY, JSON.stringify(egoeraBerriak));
      await AsyncStorage.setItem(FROGA_KEY, JSON.stringify(frogaBerriak));
    } catch (err) {
      console.error("Egoerak gordetzean errorea:", err);
    }
  };

  // Item batean klik egitean: egoera batzuek baimena eskatzen dute
  const onPressItem = async (id: number) => {
    if (kokatzen) return; // GPSaren zain gaude: klik gehiago ez onartu
    const next = hurrengoEgoera(egoerak[id]);

    if (next === "EGITEN") {
      // 1. Kokapenik gabe ezin da lana hasi
      const kokapena = await lortuKokapena();
      if (kokapena) await gordeEgoera(id, next, { kokapena });
    } else if (next === "AMAITUTA") {
      // 2. Argazkirik gabe ezin da amaitu: kamera ireki, egoera gero aldatuko da
      if (await eskatuKameraBaimena()) setKamerakoId(id);
    } else {
      await gordeEgoera(id, next);
    }
  };

  // Kamerak argazkia itzultzen duenean amaitzen da proiektua
  const onArgazkia = async (uri: string) => {
    if (kamerakoId === null) return;
    setKamerakoId(null);
    await gordeEgoera(kamerakoId, "AMAITUTA", { argazkia: uri });
  };

  const egoeraEtiketa = (egoera?: Egoera): string => {
    switch (egoera) {
      case "HASI_BARIK":
        return "Hasi barik";
      case "EGITEN":
        return "Egiten";
      case "AMAITUTA":
        return "Amaituta";
      default:
        return "";
    }
  };

  // Baimena ukatzean: azaldu zergatik behar den eta ezarpenetara bidea eman
  const baimenaUkatuta = (mezua: string) => {
    Alert.alert("Baimena behar da", mezua, [
      { text: "Utzi", style: "cancel" },
      { text: "Ezarpenak ireki", onPress: () => Linking.openSettings() },
    ]);
  };

  // KAMERA BAIMENA
  const eskatuKameraBaimena = async () => {
    const { granted } = await Camera.requestCameraPermissionsAsync();
    if (!granted) {
      baimenaUkatuta("Kamera behar dugu proiektuaren emaitza frogatzeko.");
    }
    return granted;
  };

  // KOKAPEN BAIMENA + koordenatuak (null, ezin izan bada lortu)
  const lortuKokapena = async () => {
    setKokatzen(true);
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) {
        baimenaUkatuta("Kokapena behar dugu lana non hasi den jakiteko.");
        return null;
      }
      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      return { latitude: coords.latitude, longitude: coords.longitude };
    } catch (err) {
      console.log("Kokapena lortzean errorea:", err);
      Alert.alert("Kokapenik ez", "Begiratu GPSa piztuta dagoen.");
      return null;
    } finally {
      setKokatzen(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Sarearen egoera erakusteko barra txiki bat */}
      <View
        style={[
          styles.statusBanner,
          { backgroundColor: connected ? "#4CAF50" : "#F44336" },
        ]}
      >
        <Text style={styles.statusText}>
          {connected ? "Linean (Online)" : "Konexiorik gabe (Offline)"}
        </Text>
      </View>
      <View style={styles.content}>
        <Text style={styles.title}>Proiektuak</Text>
        {isSyncing && (
          <View style={styles.syncingBox}>
            <ActivityIndicator color="#0000ff" />
            <Text>Datuak sinkronizatzen...</Text>
          </View>
        )}
        {kokatzen && (
          <View style={styles.syncingBox}>
            <ActivityIndicator color="#0000ff" />
            <Text>Kokapena lortzen...</Text>
          </View>
        )}
        <FlatList
          data={proiektuak}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => {
            const egoera = egoerak[item.id];
            const { kokapena, argazkia } = frogak[item.id] ?? {};
            const hasita = egoera === "EGITEN" || egoera === "AMAITUTA";
            return (
              <TouchableOpacity
                onPress={() => onPressItem(item.id)}
                style={[
                  styles.item,
                  egoera === "HASI_BARIK" && styles.itemTodo,
                  egoera === "EGITEN" && styles.itemDoing,
                  egoera === "AMAITUTA" && styles.itemDone,
                ]}
              >
                <View style={styles.info}>
                  <Text
                    style={[
                      styles.name,
                      egoera === "AMAITUTA" && styles.textDone,
                    ]}
                  >
                    • {item.izena}
                  </Text>
                  {hasita && kokapena && (
                    <Text style={styles.kokapena}>
                      📍 {kokapena.latitude.toFixed(4)},{" "}
                      {kokapena.longitude.toFixed(4)}
                    </Text>
                  )}
                </View>
                {egoera === "AMAITUTA" && argazkia && (
                  <Image source={{ uri: argazkia }} style={styles.argazkia} />
                )}
                {!!egoera && (
                  <Text style={styles.badge}>{egoeraEtiketa(egoera)}</Text>
                )}
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={<Text>Ez dago proiekturik.</Text>}
        />
      </View>
      <KameraModala
        ikusgai={kamerakoId !== null}
        onArgazkia={onArgazkia}
        onItxi={() => setKamerakoId(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, gap: 12 },
  title: { fontSize: 20, fontWeight: "700", marginBottom: 8 },
  item: {
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#ccc",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  // Egoera bakoitzerako estiloak
  itemTodo: {
    backgroundColor: "#f5f5f5", // Hasi barik: gris argia
  },
  itemDoing: {
    backgroundColor: "#fff4e0", // Egiten: laranja argia
  },
  itemDone: {
    backgroundColor: "#e5f7ea", // Amaituta: berde argia
  },
  info: { flexShrink: 1, marginRight: 8 },
  kokapena: { fontSize: 12, color: "#666" },
  argazkia: { width: 48, height: 48, borderRadius: 6, marginRight: 8 },
  name: { fontSize: 16 },
  textDone: {
    textDecorationLine: "line-through",
    color: "#1e7d41",
  },
  badge: {
    fontSize: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: "#ddd",
  },
  statusBanner: { padding: 5, alignItems: "center" },
  statusText: { color: "white", fontWeight: "bold", fontSize: 12 },
  content: {
    flex: 1,
    padding: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  syncingBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 10,
  },
});
