import React, { useEffect, useState, useMemo } from "react";
import {
  View,
  TouchableOpacity,
  Modal,
  TextInput,
  FlatList,
  Alert,
  StyleSheet,
  ScrollView,
} from "react-native";
import firestore from "@react-native-firebase/firestore";
import { useNavigation } from "@react-navigation/native";
import { Text } from "../theme/GlobalText";

// ✅ Define User Type
interface User {
  id: string;
  name: string;
  mobile: string;
  role: string;
  perDaySalary?: number;
  deleted?: boolean;
}

const SALARY_ROLES = ["admin", "executive"];

export default function ManageUserScreen() {
  const nav = useNavigation();
  const [users, setUsers] = useState<User[]>([]);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [editVisible, setEditVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [salaryInput, setSalaryInput] = useState("");
  const [updating, setUpdating] = useState(false);

  // 🔹 Load users (excluding deleted)
  useEffect(() => {
    const unsubscribe = firestore()
      .collection("users")
      .onSnapshot((snapshot) => {
        const data: User[] = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...(doc.data() as Omit<User, "id">),
        }));
        setUsers(data.filter((u) => !u.deleted));
      });
    return unsubscribe;
  }, []);

  // 🔹 Filtered users by search
  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        (u.name ?? "").toLowerCase().includes(q) ||
        (u.mobile ?? "").includes(q) ||
        (u.role ?? "").toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  const showsSalaryField = (role: string) =>
    SALARY_ROLES.includes(role.toLowerCase());

  // 🔹 Open edit modal
  const openEditModal = (user: User) => {
    setSelectedUser(user);
    setSalaryInput(
      user.perDaySalary != null ? String(user.perDaySalary) : ""
    );
    setEditVisible(true);
  };

  // 🔹 Update user
  const handleUpdate = async () => {
    if (!selectedUser) return;

    if (!selectedUser.name?.trim() || !selectedUser.mobile?.trim()) {
      Alert.alert("Validation", "Name and Mobile are required");
      return;
    }

    const needsSalary = showsSalaryField(selectedUser.role);
    const salaryNum = parseFloat(salaryInput);
    if (needsSalary && (!salaryInput || isNaN(salaryNum) || salaryNum < 0)) {
      Alert.alert("Validation", "Please enter a valid per day salary");
      return;
    }

    setUpdating(true);
    try {
      const updatePayload: any = {
        name: selectedUser.name.trim(),
        mobile: selectedUser.mobile.trim(),
        role: selectedUser.role,
        updatedAt: firestore.FieldValue.serverTimestamp(),
      };

      if (needsSalary) {
        updatePayload.perDaySalary = salaryNum;
      } else {
        // Clear salary if role changed away from admin/executive
        updatePayload.perDaySalary = firestore.FieldValue.delete();
      }

      await firestore()
        .collection("users")
        .doc(selectedUser.id)
        .update(updatePayload);

      Alert.alert("Success", "User updated successfully");
      setEditVisible(false);
      setSelectedUser(null);
      setSalaryInput("");
    } catch (error) {
      console.error(error);
      Alert.alert("Error", "Failed to update user");
    } finally {
      setUpdating(false);
    }
  };

  // 🔹 Soft Delete user
  const handleDelete = (id: string) => {
    Alert.alert("Confirm Delete", "Do you really want to delete this user?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await firestore().collection("users").doc(id).update({
              deleted: true,
              deletedAt: firestore.FieldValue.serverTimestamp(),
            });
          } catch (error) {
            console.error(error);
            Alert.alert("Error", "Failed to delete user");
          }
        },
      },
    ]);
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role.toLowerCase()) {
      case "admin": return { bg: "#fef3c7", text: "#b45309" };
      case "executive": return { bg: "#e0f2fe", text: "#0369a1" };
      case "consumer": return { bg: "#f0fdf4", text: "#15803d" };
      default: return { bg: "#f4f4f4", text: "#555" };
    }
  };

  // 🔹 Render one row
  const renderUserRow = ({ item }: { item: User }) => {
    const badge = getRoleBadgeColor(item.role);
    return (
      <View style={styles.userRow}>
        {/* Avatar */}
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {(item.name ?? "?")[0].toUpperCase()}
          </Text>
        </View>

        {/* Info */}
        <View style={{ flex: 1 }}>
          <Text style={styles.userName}>{item.name}</Text>
          <Text style={styles.userMobile}>📞 {item.mobile}</Text>
          {showsSalaryField(item.role) && item.perDaySalary != null && (
            <Text style={styles.userSalary}>
              💰 ₹{Number(item.perDaySalary).toLocaleString("en-IN")}/day
            </Text>
          )}
        </View>

        {/* Role badge */}
        <View style={[styles.roleBadge, { backgroundColor: badge.bg }]}>
          <Text style={[styles.roleText, { color: badge.text }]}>
            {item.role}
          </Text>
        </View>

        {/* Actions */}
        <View style={styles.actionsCol}>
          <TouchableOpacity
            style={styles.editBtn}
            onPress={() => openEditModal(item)}
          >
            <Text style={styles.editBtnText}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={() => handleDelete(item.id)}
          >
            <Text style={styles.deleteBtnText}>Del</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Manage Users</Text>
          <Text style={styles.headerSub}>{users.length} total users</Text>
        </View>
        <TouchableOpacity
          style={styles.createBtn}
          onPress={() => nav.navigate("CreateUser" as never)}
        >
          <Text style={styles.createBtnText}>+ Create</Text>
        </TouchableOpacity>
      </View>

      {/* ── Search Bar ── */}
      <View style={styles.searchBar}>
        <Text style={{ fontSize: 15, marginRight: 6 }}>🔍</Text>
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search by name, mobile or role..."
          placeholderTextColor="#aaa"
          style={styles.searchInput}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery("")}>
            <Text style={{ color: "#aaa", fontSize: 16, paddingHorizontal: 4 }}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* ── Result count when searching ── */}
      {searchQuery.trim().length > 0 && (
        <Text style={styles.resultCount}>
          {filteredUsers.length} result{filteredUsers.length !== 1 ? "s" : ""} for "{searchQuery}"
        </Text>
      )}

      {/* ── User List ── */}
      {filteredUsers.length > 0 ? (
        <FlatList
          data={filteredUsers}
          renderItem={renderUserRow}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
        />
      ) : (
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>👤</Text>
          <Text style={styles.emptyText}>
            {searchQuery ? `No users found for "${searchQuery}"` : "No users found"}
          </Text>
        </View>
      )}

      {/* ── Edit Modal ── */}
      {selectedUser && (
        <Modal visible={editVisible} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.modalBox}>
              <ScrollView showsVerticalScrollIndicator={false}>
                {/* Modal Header */}
                <View style={styles.modalHeaderRow}>
                  <View>
                    <Text style={styles.modalTitle}>Edit User</Text>
                    <Text style={styles.modalSub}>
                      Update details for {selectedUser.name}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.modalCloseBtn}
                    onPress={() => {
                      setEditVisible(false);
                      setSelectedUser(null);
                      setSalaryInput("");
                    }}
                  >
                    <Text style={{ fontWeight: "700", color: "#555" }}>✕</Text>
                  </TouchableOpacity>
                </View>

                {/* Name */}
                <Text style={styles.fieldLabel}>Full Name</Text>
                <TextInput
                  placeholder="Enter name"
                  placeholderTextColor="#bbb"
                  value={selectedUser.name ?? ""}
                  onChangeText={(t) =>
                    setSelectedUser({ ...selectedUser, name: t })
                  }
                  style={styles.input}
                />

                {/* Mobile */}
                <Text style={styles.fieldLabel}>Mobile Number</Text>
                <TextInput
                  placeholder="Enter mobile"
                  placeholderTextColor="#bbb"
                  value={selectedUser.mobile ?? ""}
                  onChangeText={(t) =>
                    setSelectedUser({ ...selectedUser, mobile: t })
                  }
                  style={styles.input}
                  keyboardType="phone-pad"
                />

                {/* Role */}
                <Text style={styles.fieldLabel}>Role</Text>
                <TextInput
                  placeholder="Enter role"
                  placeholderTextColor="#bbb"
                  value={selectedUser.role ?? ""}
                  onChangeText={(t) =>
                    setSelectedUser({ ...selectedUser, role: t })
                  }
                  style={styles.input}
                />

                {/* ── Per Day Salary (only for admin / executive) ── */}
                {showsSalaryField(selectedUser.role) && (
                  <>
                    <Text style={styles.fieldLabel}>
                      Per Day Salary{" "}
                      <Text style={{ color: "#b22222" }}>*</Text>
                    </Text>
                    <View style={styles.salaryInputWrapper}>
                      <Text style={styles.rupeeSymbol}>₹</Text>
                      <TextInput
                        placeholder="0"
                        placeholderTextColor="#bbb"
                        value={salaryInput}
                        onChangeText={setSalaryInput}
                        keyboardType="decimal-pad"
                        style={styles.salaryInput}
                      />
                      <Text style={styles.perDayLabel}>/day</Text>
                    </View>
                    <Text style={styles.salaryHint}>
                      💡 Salary is stored per working day for {selectedUser.role} role.
                    </Text>
                  </>
                )}

                {/* Buttons */}
                <View style={styles.modalBtnRow}>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={() => {
                      setEditVisible(false);
                      setSelectedUser(null);
                      setSalaryInput("");
                    }}
                    disabled={updating}
                  >
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.updateBtn, updating && { opacity: 0.7 }]}
                    onPress={handleUpdate}
                    disabled={updating}
                  >
                    <Text style={styles.updateBtnText}>
                      {updating ? "Saving…" : "Update User"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const BRAND = "#001f5b";

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f0f4ff" },

  // ── Header ──────────────────────────────────────────────────────────────
  header: {
    backgroundColor: BRAND,
    paddingTop: 52,
    paddingBottom: 16,
    paddingHorizontal: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  headerTitle: { color: "#fff", fontSize: 22, fontWeight: "800" },
  headerSub: { color: "#8fa9e0", fontSize: 13, marginTop: 2 },
  createBtn: {
    backgroundColor: "#1a4db5",
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
  createBtnText: { color: "#fff", fontWeight: "700", fontSize: 13 },

  // ── Search ───────────────────────────────────────────────────────────────
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 4,
    borderRadius: 12,
    paddingHorizontal: 12,
    elevation: 2,
    shadowColor: BRAND,
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
  },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 14, color: BRAND },
  resultCount: {
    color: "#8fa3c8",
    fontSize: 12,
    marginHorizontal: 20,
    marginBottom: 6,
    marginTop: 2,
  },

  // ── User Row ─────────────────────────────────────────────────────────────
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    marginHorizontal: 16,
    marginTop: 10,
    borderRadius: 14,
    padding: 12,
    gap: 10,
    elevation: 2,
    shadowColor: BRAND,
    shadowOpacity: 0.07,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#dce7ff",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: BRAND, fontWeight: "800", fontSize: 17 },
  userName: { color: BRAND, fontWeight: "700", fontSize: 14 },
  userMobile: { color: "#5a73a8", fontSize: 12, marginTop: 2 },
  userSalary: { color: "#0b6623", fontSize: 11, marginTop: 2, fontWeight: "600" },
  roleBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: "flex-start",
  },
  roleText: { fontSize: 11, fontWeight: "700" },
  actionsCol: { gap: 6 },
  editBtn: {
    backgroundColor: "#e0f2fe",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    alignItems: "center",
  },
  editBtnText: { color: "#0369a1", fontWeight: "700", fontSize: 12 },
  deleteBtn: {
    backgroundColor: "#fef2f2",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    alignItems: "center",
  },
  deleteBtnText: { color: "#b22222", fontWeight: "700", fontSize: 12 },

  // ── Empty State ───────────────────────────────────────────────────────────
  emptyState: { alignItems: "center", paddingTop: 60 },
  emptyIcon: { fontSize: 44, marginBottom: 10 },
  emptyText: { color: "#8fa3c8", fontSize: 15 },

  // ── Edit Modal ────────────────────────────────────────────────────────────
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,10,30,0.5)",
    justifyContent: "flex-end",
  },
  modalBox: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: "90%",
  },
  modalHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  modalTitle: { fontSize: 18, fontWeight: "800", color: BRAND },
  modalSub: { color: "#8fa3c8", fontSize: 12, marginTop: 2 },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#eef2ff",
    alignItems: "center",
    justifyContent: "center",
  },

  fieldLabel: {
    color: BRAND,
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 6,
    marginTop: 4,
  },
  input: {
    borderWidth: 1.5,
    borderColor: "#dce7ff",
    padding: 11,
    borderRadius: 10,
    marginBottom: 10,
    color: BRAND,
    fontSize: 15,
    backgroundColor: "#f8faff",
  },

  // ── Salary Input ──────────────────────────────────────────────────────────
  salaryInputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 2,
    borderColor: BRAND,
    borderRadius: 12,
    backgroundColor: "#f8faff",
    paddingHorizontal: 14,
    marginBottom: 4,
  },
  rupeeSymbol: { color: BRAND, fontSize: 20, fontWeight: "800", marginRight: 6 },
  salaryInput: {
    flex: 1,
    fontSize: 22,
    fontWeight: "800",
    color: BRAND,
    paddingVertical: 12,
  },
  perDayLabel: { color: "#8fa3c8", fontSize: 13, fontWeight: "600" },
  salaryHint: {
    color: "#5a73a8",
    fontSize: 11,
    lineHeight: 16,
    backgroundColor: "#eef2ff",
    borderRadius: 8,
    padding: 8,
    marginTop: 4,
    marginBottom: 8,
  },

  // ── Modal Buttons ─────────────────────────────────────────────────────────
  modalBtnRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: "#eef2ff",
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  cancelBtnText: { color: "#5a73a8", fontWeight: "700", fontSize: 14 },
  updateBtn: {
    flex: 2,
    backgroundColor: BRAND,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  updateBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
});
