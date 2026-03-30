// src/screens/ExecutiveDashboard.tsx
import React from "react";
import { View, TouchableOpacity, FlatList, Image } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { useAuth } from "../auth/useAuth";
import { Text } from "../theme/GlobalText";

// ✅ Fix 1: Function name was "AdminDashboard" — renamed to "ExecutiveDashboard"
export default function ExecutiveDashboard() {
  const { profile, signOut } = useAuth();
  const nav = useNavigation();

  const menuItems = [
    {
      id: "1",
      title: "Parking",
      image: require("../assets/parking.png"),
      screen: "ManageParking",
    },
    {
      id: "2",
      title: "Parking Summary",
      image: require("../assets/parking.png"),
      screen: "ParkingSummary",
    },
  ];

  const renderItem = ({ item }: any) => (
    <TouchableOpacity
      style={{
        flex: 1,
        margin: 10,
        backgroundColor: "#f4f4f4",
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: 20,
        shadowColor: "#000",
        shadowOpacity: 0.1,
        shadowOffset: { width: 0, height: 2 },
        shadowRadius: 4,
        elevation: 3,
      }}
      onPress={() => nav.navigate(item.screen as never)}
    >
      <Image
        source={item.image}
        style={{ width: 50, height: 50, resizeMode: "contain", marginBottom: 8 }}
      />
      <Text style={{ fontSize: 16, fontWeight: "600", color: "#333" }}>
        {item.title}
      </Text>
    </TouchableOpacity>
  );

  return (
    <View style={{ flex: 1, padding: 16, backgroundColor: "#fff" }}>
      {/* Header with Logout */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 20,
        }}
      >
        {/* ✅ Fix 2: Title was "Admin Dashboard" — corrected to "Executive Dashboard" */}
        <Text style={{ fontSize: 22, fontWeight: "700" }}>Executive Dashboard</Text>
        <TouchableOpacity onPress={signOut}>
          <Image
            source={require("../assets/logout.jpg")}
            style={{ width: 26, height: 26, tintColor: "#d9534f" }}
          />
        </TouchableOpacity>
      </View>

      {/* Welcome Section */}
      <View style={{ marginBottom: 20 }}>
        <Text style={{ fontSize: 18, fontWeight: "500" }}>
          Welcome, {profile?.name}
        </Text>
        <Text>Mobile: {profile?.mobile}</Text>
        <Text>Location: {profile?.location}</Text>
      </View>

      {/* Grid Menu */}
      <FlatList
        data={menuItems}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={{ justifyContent: "space-between" }}
        contentContainerStyle={{ paddingBottom: 20 }}
      />
    </View>
  );
}
