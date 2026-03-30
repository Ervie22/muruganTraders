// src/screens/LoginScreen.tsx
import React, { useState, useContext } from "react";
import {
  View,
  TextInput,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
} from "react-native";
import { Button } from "../components/Button";
import { AuthContext } from "../auth/AuthProvider";
import { useTheme } from "../theme/ThemeProvider";
import { Text } from "../theme/GlobalText";

export default function LoginScreen() {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const auth = useContext(AuthContext);
  if (!auth) throw new Error("AuthContext not found");
  const { signInWithName } = auth;

  async function onLogin() {
    if (!name || !password) {
      Alert.alert("Error", "Please enter both name and password");
      return;
    }

    setLoading(true);
    try {
      await signInWithName(name.trim(), password);
    } catch (err: any) {
      Alert.alert("Login failed", err.message || "Invalid credentials");
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: "#fff" }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            paddingHorizontal: 24,
          }}
        >
          {/* 🖼️ App Logo */}
          <Image
            source={require("../assets/murugan3.png")} // make sure your logo file path is correct
            style={{ width: 200, height: 200, marginBottom: 40 }}
            resizeMode="contain"
          />

          <Text
            style={{
              fontSize: 22,
              fontWeight: "600",
              marginBottom: 20,
              color: "#333",
            }}
          >
            Sign in
          </Text>

          {/* Name Field */}
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Enter your name"
            autoCapitalize="none"
            style={{
              width: "100%",
              borderWidth: 1,
              borderColor: "#ccc",
              color: "#333",
              padding: 12,
              borderRadius: 10,
              marginBottom: 14,
              fontSize: 16,
            }}
          />

          {/* Password Field */}
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Enter your password"
            secureTextEntry
            style={{
              width: "100%",
              borderWidth: 1,
              borderColor: "#ccc",
              color: "#333",
              padding: 12,
              borderRadius: 10,
              marginBottom: 20,
              fontSize: 16,
            }}
          />

          {/* Login Button */}
          <Button
            title={loading ? "Signing in..." : "Login"}
            onPress={onLogin}
            loading={loading}
          />
        </View>
      </TouchableWithoutFeedback>
    </KeyboardAvoidingView>
  );
}
