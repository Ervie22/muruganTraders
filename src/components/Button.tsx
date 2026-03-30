// src/components/Button.tsx
import React from "react";
import { TouchableOpacity, Text, ActivityIndicator } from "react-native";

export const Button = ({ title, onPress, loading }: { title: string; onPress?: () => void; loading?: boolean }) => {
  return (
    <TouchableOpacity onPress={onPress} style={{ padding: 12, backgroundColor: "#007AFF", borderRadius: 8, alignItems: "center" }} disabled={loading}>
      {loading ? <ActivityIndicator /> : <Text style={{ color: "#fff" }}>{title}</Text>}
    </TouchableOpacity>
  );
};
