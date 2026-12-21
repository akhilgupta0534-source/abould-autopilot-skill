import React from "react";
import { SafeAreaView, StyleSheet, Text } from "react-native";
import { tokens } from "./src/lib/tokens";

export default function App() {
  return (
    <SafeAreaView style={styles.root}>
      <Text style={styles.title}>Abould Autopilot React Native Scaffold (E0)</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: tokens.light.bg },
  title: { color: tokens.light.text, fontSize: 16, fontWeight: "600" },
});
