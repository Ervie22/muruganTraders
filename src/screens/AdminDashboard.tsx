import React from "react";
import { View, TouchableOpacity, FlatList, Image } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { useAuth } from "../auth/useAuth";
import { Text } from "../theme/GlobalText";

// 🌐 Tamil + English bilingual label helper
const BilingualLabel = ({
  tamil,
  english,
  style,
}: {
  tamil: string;
  english: string;
  style?: object;
}) => (
  <View style={{ alignItems: "center" }}>
    <Text style={[{ fontSize: 16, fontWeight: "700", color: "#333" }, style]}>
      {tamil}
    </Text>
    <Text style={{ fontSize: 11, color: "#888", fontWeight: "400" }}>
      {english}
    </Text>
  </View>
);

export default function AdminDashboard() {
  const { profile, signOut } = useAuth();
  const nav = useNavigation();

  const menuItems = [
    {
      id: "1",
      tamil: "பயனர்கள்",       // Users
      english: "Users",
      image: require("../assets/users.jpg"),
      screen: "ManageUser",
    },
    {
      id: "2",
      tamil: "வருகை பதிவு",    // Attendance
      english: "Attendance",
      image: require("../assets/attendance-mark.png"),
      screen: "UserAttendance",
    },
    // {
    //   id: "3",
    //   tamil: "கடன்கள்",       // Loans
    //   english: "Loans",
    //   image: require("../assets/loans.jpg"),
    //   screen: "ManageLoan",
    // },
    // {
    //   id: "4",
    //   tamil: "வாகன நிறுத்தம்", // Parking
    //   english: "Parking",
    //   image: require("../assets/parking.png"),
    //   screen: "ManageParking",
    // },
    // {
    //   id: "5",
    //   tamil: "நிறுத்தம் சுருக்கம்", // Parking Summary
    //   english: "Parking Summary",
    //   image: require("../assets/parking.png"),
    //   screen: "ParkingSummary",
    // },
    // {
    //   id: "6",
    //   tamil: "அறிக்கைகள்",    // Reports
    //   english: "Reports",
    //   image: require("../assets/report.jpg"),
    //   screen: "ManageReport",
    // },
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
        style={{
          width: 50,
          height: 50,
          resizeMode: "contain",
          marginBottom: 8,
        }}
      />
      <BilingualLabel tamil={item.tamil} english={item.english} />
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
        <View>
          <Text style={{ fontSize: 22, fontWeight: "700" }}>
            நிர்வாக பலகை {/* Admin Dashboard */}
          </Text>
          <Text style={{ fontSize: 12, color: "#888" }}>Admin Dashboard</Text>
        </View>

        <TouchableOpacity onPress={signOut} style={{ alignItems: "center" }}>
          <Image
            source={require("../assets/logout.jpg")}
            style={{ width: 26, height: 26, tintColor: "#d9534f" }}
          />
          <Text style={{ fontSize: 10, color: "#d9534f", marginTop: 2 }}>
            வெளியேறு {/* Logout */}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Welcome Section */}
      <View
        style={{
          marginBottom: 20,
          backgroundColor: "#fef9f0",
          borderRadius: 10,
          padding: 14,
          borderLeftWidth: 4,
          borderLeftColor: "#f0a500",
        }}
      >
        <Text style={{ fontSize: 18, fontWeight: "600", marginBottom: 4 }}>
          வணக்கம், {profile?.name}! {/* Welcome */}
        </Text>
        <Text style={{ color: "#555", marginBottom: 2 }}>
          📱 தொலைபேசி / Mobile: {profile?.mobile}
        </Text>
        <Text style={{ color: "#555" }}>
          📍 இடம் / Location: {profile?.location}
        </Text>
      </View>

      {/* Section Label */}
      <View style={{ marginBottom: 10 }}>
        <Text style={{ fontSize: 16, fontWeight: "700", color: "#333" }}>
          பிரிவுகள் {/* Sections */}
        </Text>
        <Text style={{ fontSize: 12, color: "#999" }}>Sections</Text>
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