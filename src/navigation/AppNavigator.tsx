// src/navigation/AppNavigator.tsx
import React from "react";
import { NavigationContainer, DefaultTheme, DarkTheme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { AuthProvider } from "../auth/AuthProvider";
import AuthStack from "./AuthStack";
import MainStack from "./MainStack";
import { useAuth } from "../auth/useAuth";
import { ActivityIndicator, View, useColorScheme } from "react-native";
import { ThemeProvider } from "../theme/ThemeProvider";

const RootStack = createNativeStackNavigator();

// 🧠 RootSwitch: decides whether to show AuthStack or MainStack
function RootSwitch() {
  const { user, profile, loading } = useAuth();
  

  // ⏳ Still checking Firebase Auth or fetching Firestore profile
  if (loading || (user && !profile)) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color="#00A6D9" />
      </View>
    );
  }

  // 🔀 Show proper stack based on login state
  return user ? <MainStack /> : <AuthStack />;
}

export default function AppNavigator() {
   const scheme = useColorScheme();
  return (
    <AuthProvider> 
        <NavigationContainer  theme={scheme === "dark" ? DarkTheme : DefaultTheme}>
          <RootStack.Navigator screenOptions={{ headerShown: false }}>
            <RootStack.Screen name="Root" component={RootSwitch} />
          </RootStack.Navigator>
        </NavigationContainer>
    </AuthProvider>
  );
}
