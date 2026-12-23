import { CameraView } from "expo-camera";
import { useRef, useState } from "react";
import { Alert, Button, Modal, StyleSheet, View } from "react-native";

type Props = {
  ikusgai: boolean;
  onArgazkia: (uri: string) => void; // argazkia atera denean
  onItxi: () => void; // erabiltzaileak utzi duenean
};

export default function KameraModala({ ikusgai, onArgazkia, onItxi }: Props) {
  const kameraRef = useRef<CameraView>(null);
  const [prest, setPrest] = useState(false);

  const itxi = () => {
    setPrest(false);
    onItxi();
  };

  const argazkiaAtera = async () => {
    setPrest(false); // bi aldiz ez sakatzeko
    try {
      const argazkia = await kameraRef.current?.takePictureAsync({
        quality: 0.5,
      });
      // ref hutsik badago, erabiltzaileak "Utzi" sakatu du bitartean
      if (argazkia && kameraRef.current) onArgazkia(argazkia.uri);
    } catch (err) {
      console.error("Argazkia ateratzean errorea:", err);
      Alert.alert("Errorea", "Ezin izan da argazkia atera. Saiatu berriro.");
      setPrest(true);
    }
  };

  return (
    <Modal visible={ikusgai} animationType="slide" onRequestClose={itxi}>
      <View style={styles.container}>
        <CameraView
          ref={kameraRef}
          style={styles.kamera}
          facing="back"
          onCameraReady={() => setPrest(true)}
        />
        <View style={styles.botoiak}>
          <Button title="Utzi" color="#F44336" onPress={itxi} />
          <Button
            title="Argazkia atera"
            onPress={argazkiaAtera}
            disabled={!prest}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "black" },
  kamera: { flex: 1 },
  botoiak: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingTop: 24,
    paddingBottom: 56,
  },
});
