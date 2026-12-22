import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Camera from "expo-camera";
import * as Location from "expo-location";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { getDB, initDB, seedDB } from "../db/db";
import sareaInfoStatus from "../hooks/sarea-info-status";
import { SyncService } from "../services/sync-service";

type Proiektua = { id: number; izena: string };

// Egoerak: Hasi barik / Egiten / Amaituta
type Egoera = "HASI_BARIK" | "EGITEN" | "AMAITUTA";
type EgoeraMapa = { [id: number]: Egoera };

const EGOERA_KEY = "proiektuEgoerak";

export default function HomeTab() {
  const [proiektuak, setProiektuak] = useState<Proiektua[]>([]);
  const [egoerak, setEgoerak] = useState<EgoeraMapa>({});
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

  // Item batean klik egitean: egoera aldatu eta gorde
  const onPressItem = async (id: number) => {
    setEgoerak((aurrekoa) => {
      const berria: EgoeraMapa = { ...aurrekoa };
      const next = hurrengoEgoera(aurrekoa[id]);
      berria[id] = next;

      // AsyncStorage-n gorde (ez dugu await egiten hemen, azkarra izan dadin)
      AsyncStorage.setItem(EGOERA_KEY, JSON.stringify(berria)).catch((err) =>
        console.error("Egoerak gordetzean errorea:", err),
      );

      return berria;
    });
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
  // 1. KAMERA BAIMENA
  const eskatuKameraBaimena = async () => {
    const { status } = await Camera.requestCameraPermissionsAsync();

    if (status === "granted") {
      return true;
    } else {
      Alert.alert(
        "Baimena behar da",
        "Kamera baimena beharrezkoa da argazkiak   ateratzeko.",
      );
      return false;
    }
  };
  // 2. KOKAPEN BAIMENA
  const eskatuKokapenBaimena = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();

    if (status === "granted") {
      // baimena lortzean koordenatuak kontsolan inprimatu ditzakegu
      const location = await Location.getCurrentPositionAsync({});
      console.log(
        "Kokapena:",
        location.coords.latitude,
        location.coords.longitude,
      );
      return true;
    } else {
      Alert.alert(
        "Baimena behar da",
        "Kokapena behar dugu proiektua non dagoen          jakiteko.",
      );
      return false;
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
        <FlatList
          data={proiektuak}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => {
            const egoera = egoerak[item.id];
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
                <Text
                  style={[
                    styles.name,
                    egoera === "AMAITUTA" && styles.textDone,
                  ]}
                >
                  • {item.izena}
                </Text>
                {!!egoera && (
                  <Text style={styles.badge}>{egoeraEtiketa(egoera)}</Text>
                )}
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={<Text>Ez dago proiekturik.</Text>}
        />
      </View>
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
