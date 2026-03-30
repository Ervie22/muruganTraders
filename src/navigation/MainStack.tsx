import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { View, ActivityIndicator } from "react-native";
import AdminDashboard from "../screens/AdminDashboard";
import ExecutiveDashboard from "../screens/ExecutiveDashboard";
import CreateUserScreen from "../screens/CreateUserScreen";
import ManageConsumerScreen from "../screens/ManageConsumerScreen";
import ManageLoanScreen from "../screens/ManageLoanScreen";
import ManageParkingScreen from "../screens/ManageParkingScreen";
import ManageReportScreen from "../screens/ManageReportScreen";
import ManageUserScreen from "../screens/ManageUserScreen";
import ParkingSummaryScreen from "../screens/ParkingSummaryScreen";
import UserAttendanceScreen from "../screens/UserAttendanceScreen";
import { useAuth } from "../auth/useAuth";
import { useTheme } from "../theme/ThemeProvider";
const Stack = createNativeStackNavigator();

export default function MainStack() {
  const { profile, loading } = useAuth();

  // 🔄 Show loader while profile is being fetched or still loading
  if (loading || !profile) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color="#00A6D9" />
      </View>
    );
  }

  // ✅ Navigate based on user role
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {profile.role === "admin" ? (
        <>
          <Stack.Screen
            name="AdminDashboard"
            component={AdminDashboard}
            options={{ title: "Admin Dashboard" }}
          />
          <Stack.Screen
            name="CreateUser"
            component={CreateUserScreen}
            options={{ title: "Create User" }}
          />
          <Stack.Screen
            name="ManageUser"
            component={ManageUserScreen}
            options={{ title: "Manage User" }}
          />
          <Stack.Screen
            name="ManageConsumer"
            component={ManageConsumerScreen}
            options={{ title: "Manage Consumer" }}
          />
          <Stack.Screen
            name="ManageLoan"
            component={ManageLoanScreen}
            options={{ title: "Manage Loan" }}
          />
          <Stack.Screen
            name="ManageParking"
            component={ManageParkingScreen}
            options={{ title: "Manage Parking" }}
          />
          <Stack.Screen
            name="ManageReport"
            component={ManageReportScreen}
            options={{ title: "Manage Report" }}
          />
          <Stack.Screen
              name="ParkingSummary"
              component={ParkingSummaryScreen}
              options={{ title: "Parking Summary" }}
            />
          <Stack.Screen
            name="UserAttendance"
            component={UserAttendanceScreen}
            options={{ title: "User Attendance" }}
          />
        </>
      ) : (
        <>
          <Stack.Screen
            name="ExecutiveDashboard"
            component={ExecutiveDashboard}
            options={{ title: "Executive Dashboard" }}
          />
          <Stack.Screen
              name="ManageParking"
              component={ManageParkingScreen}
              options={{ title: "Manage Parking" }}
            />
          <Stack.Screen
              name="ParkingSummary"
              component={ParkingSummaryScreen}
              options={{ title: "Parking Summary" }}
            />
        </>
        
        
      )}
    </Stack.Navigator>
  );
}