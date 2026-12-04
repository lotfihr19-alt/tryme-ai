import { StatusBar } from "expo-status-bar";
import { StyleSheet, Text, View } from "react-native";

/**
 * Phase 4 placeholder. The mobile app will share types and API contracts with
 * the web app (packages/types) and call the same REST endpoints; it never
 * talks to the AI provider directly.
 */
export default function App() {
  return (
    <View style={styles.root}>
      <Text style={styles.logo}>TRYME <Text style={{ color: "#e8391b" }}>AI</Text></Text>
      <Text style={styles.body}>Mobile app scaffold. Customer fitting room and live camera arrive in Phase 4.</Text>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "#fff" },
  logo: { fontSize: 32, fontWeight: "700", color: "#121113" },
  body: { marginTop: 12, fontSize: 16, color: "#615c58", textAlign: "center" },
});
