// src/screens/CreateUserScreen.tsx
import React, { useState } from "react";
import {
  View,
  TextInput,
  Alert,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { firestore as db } from "../api/firebase";
import { Button } from "../components/Button";
import { Text } from "../theme/GlobalText";
import { useNavigation } from "@react-navigation/native";

export default function CreateUserScreen() {
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [location, setLocation] = useState("");
  const [role, setRole] = useState<"admin" | "executive" | "cook" | "helper"  | "cashier">("executive");
  const [password, setPassword] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [perDaySalary, setPerDaySalary] = useState("");
  const SALARY_ROLES = ["admin", "executive"];
  const showsSalaryField = (role: string) =>
  SALARY_ROLES.includes(role.toLowerCase());

  const navigation = useNavigation();

  // ------------------------------------
  // VALIDATION
  // ------------------------------------
  const validate = () => {
    if (!name.trim()) {
      Alert.alert("Validation", "Name is required");
      return false;
    }

    if (!password.trim() || !confirmPass.trim()) {
      Alert.alert("Validation", "Password & Confirm Password are required");
      return false;
    }

    if (password !== confirmPass) {
      Alert.alert("Validation", "Passwords do not match");
      return false;
    }

    if (!/^\d{10}$/.test(mobile)) {
      Alert.alert("Validation", "Mobile number must be 10 digits");
      return false;
    }

    return true;
  };

  // ------------------------------------
  // CREATE USER
  // ------------------------------------
  async function onCreate() {
    if (!validate()) return;
    if (showsSalaryField(role)) {
      const salaryNum = parseFloat(perDaySalary);
      if (!perDaySalary || isNaN(salaryNum) || salaryNum < 0) {
        Alert.alert("Validation", "Please enter a valid per day salary");
        return;
      }
    }
    setLoading(true);
    try {
      const userPayload: any = {
        name,
        mobile,
        password, // ⚠️ for learning only
        location,
        role,
        deleted: false,
        createdAt: serverTimestamp(),
      };
 
      if (showsSalaryField(role)) {
        userPayload.perDaySalary = parseFloat(perDaySalary);
      }
 
      await addDoc(collection(db, "users"), userPayload);
      

      Alert.alert("Success", "User created successfully!");

      // Reset fields
      setName("");
      setMobile("");
      setLocation("");
      setPassword("");
      setConfirmPass("");
      setRole("executive");

      navigation.navigate("ManageUser" as never);
    } catch (err: any) {
      Alert.alert("Error", err.message || "Unable to create user");
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <ScrollView>
        <Text style={styles.header}>Create User</Text>

        {/* NAME */}
        <Text style={styles.label}>Name</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter name"
          value={name}
          onChangeText={setName}
          placeholderTextColor="#7f8c8d"
        />

        {/* PASSWORD */}
        <Text style={styles.label}>Password</Text>
        <View style={styles.passWrapper}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Enter password"
            secureTextEntry={!showPass}
            value={password}
            onChangeText={setPassword}
            placeholderTextColor="#7f8c8d"
          />
          <TouchableOpacity onPress={() => setShowPass(!showPass)}>
            <Text style={styles.showText}>{showPass ? "Hide" : "Show"}</Text>
          </TouchableOpacity>
        </View>

        {/* CONFIRM PASSWORD */}
        <Text style={styles.label}>Confirm Password</Text>
        <View style={styles.passWrapper}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Re-enter password"
            secureTextEntry={!showConfirmPass}
            value={confirmPass}
            onChangeText={setConfirmPass}
            placeholderTextColor="#7f8c8d"
          />
          <TouchableOpacity onPress={() => setShowConfirmPass(!showConfirmPass)}>
            <Text style={styles.showText}>{showConfirmPass ? "Hide" : "Show"}</Text>
          </TouchableOpacity>
        </View>

        {/* MOBILE */}
        <Text style={styles.label}>Mobile (10 digits)</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter mobile number"
          keyboardType="numeric"
          maxLength={10}
          value={mobile}
          onChangeText={setMobile}
          placeholderTextColor="#7f8c8d"
        />

        {/* LOCATION */}
        <Text style={styles.label}>Location</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter location"
          value={location}
          onChangeText={setLocation}
          placeholderTextColor="#7f8c8d"
        />

        {/* ROLE DROPDOWN */}
        <Text style={styles.label}>Role</Text>
        <View style={styles.dropdown}>
        <TouchableOpacity onPress={() => setRole("admin")}>
          <Text style={[styles.dropItem, role === "admin" && styles.selected]}>
            Admin
          </Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setRole("executive")}>
          <Text
            style={[
              styles.dropItem,
              role === "executive" && styles.selected,
            ]}
          >
            Executive
          </Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setRole("cook")}>
          <Text
            style={[
              styles.dropItem,
              role === "cook" && styles.selected,
            ]}
          >
            Cook
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setRole("helper")}>
          <Text
            style={[
              styles.dropItem,
              role === "helper" && styles.selected,
            ]}
          >
            Helper
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setRole("cashier")}>
          <Text
            style={[
              styles.dropItem,
              role === "cashier" && styles.selected,
            ]}
          >
            Cashier
          </Text>
        </TouchableOpacity>
        </View>
        {showsSalaryField(role) && (
          <>
            <Text style={styles.fieldLabel}>
              Per Day Salary <Text style={{ color: "#b22222" }}>*</Text>
            </Text>
            <View style={styles.salaryInputWrapper}>
              <Text style={styles.rupeeSymbol}>₹</Text>
              <TextInput
                placeholder="0"
                placeholderTextColor="#bbb"
                value={perDaySalary}
                onChangeText={setPerDaySalary}
                keyboardType="decimal-pad"
                style={styles.salaryInput}
              />
              <Text style={styles.perDayLabel}>/day</Text>
            </View>
            <Text style={styles.salaryHint}>
              💡 Enter the per working day salary for this {role}.
            </Text>
            <Button title="Create User" onPress={onCreate} loading={loading} />
          
          
          </>
        
        )}
      </ScrollView> 
    </View>
  );
}

// ----------------------------------
// STYLES
// ----------------------------------
const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: "#fff",
  },
  header: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 12,
    color: "#002B5B",
  },
  label: {
    color: "#002B5B",
    marginTop: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: "#ccc",
    padding: 8,
    borderRadius: 6,
    marginTop: 4,
    color: "#002B5B",
  },
  passWrapper: {
    flexDirection: "row",
    alignItems: "center",
  },
  showText: {
    color: "#002B5B",
    marginLeft: 10,
    fontWeight: "600",
  },
  dropdown: {
    marginTop: 6,
    marginBottom: 12,
  },
  dropItem: {
    padding: 10,
    borderWidth: 1,
    borderColor: "#ccc",
    marginVertical: 3,
    borderRadius: 6,
    color: "#002B5B",
  },
  selected: {
    backgroundColor: "#c8d9ff",
    borderColor: "#002B5B",
  },
});
