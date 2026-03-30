// src/screens/UserAttendanceScreen.tsx
import React, { useEffect, useState, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Modal,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  Alert,
  StatusBar,
  Platform,
  FlatList,
} from "react-native";
import {
  getFirestore,
  collection,
  doc,
  query,
  where,
  getDocs,
  updateDoc,
  serverTimestamp,
  QueryDocumentSnapshot,
  DocumentData,
} from "firebase/firestore";
import { useAuth } from "../auth/useAuth";

// ─── Types ────────────────────────────────────────────────────────────────────
type AttendanceStatus = "present" | "absent" | "halfday";
type TabType = "attendance" | "salary" | "advance";

interface StaffUser {
  id: string;
  name: string;
  role: string;
  mobile?: string;
  perDaySalary?: number;
}

interface AttendanceRecord {
  id: string;
  userId: string;
  userName: string;
  date: string; // "YYYY-MM-DD"
  status: AttendanceStatus;
  createdBy: string;
  createdAt: any;
}

interface SalaryRecord {
  id: string;
  userId: string;
  userName: string;
  salary: number;
  salaryPaid: boolean;
  salaryPaidDate: any;
  createdAt: any;
  updatedAt: any;
}

interface AdvanceRecord {
  id: string;
  userId: string;
  userName: string;
  amount: number;
  date: string;
  note?: string;
  createdBy: string;
  createdAt: any;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const toDateString = (d: Date) => {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

const displayDate = (str: string) => {
  const [y, m, d] = str.split("-");
  return `${d}/${m}/${y}`;
};

const isToday = (str: string) => str === toDateString(new Date());

const STATUS_META: Record<
  AttendanceStatus,
  { label: string; icon: string; bg: string; text: string; border: string }
> = {
  present: {
    label: "Present",
    icon: "✓",
    bg: "#f0fdf4",
    text: "#15803d",
    border: "#86efac",
  },
  halfday: {
    label: "Half Day",
    icon: "◑",
    bg: "#fefce8",
    text: "#a16207",
    border: "#fde047",
  },
  absent: {
    label: "Absent",
    icon: "✕",
    bg: "#fef2f2",
    text: "#b91c1c",
    border: "#fca5a5",
  },
};

// ─── Main Screen ──────────────────────────────────────────────────────────────
export default function UserAttendanceScreen() {
  const { profile } = useAuth();
  const db = getFirestore();

  // ── Tab ──
  const [activeTab, setActiveTab] = useState<TabType>("attendance");

  // ── Staff users (non-consumer) ──
  const [staffUsers, setStaffUsers] = useState<StaffUser[]>([]);

  // ── Attendance tab ──
  const [selectedDate, setSelectedDate] = useState(toDateString(new Date()));
  const [attendanceMap, setAttendanceMap] = useState<
    Record<string, AttendanceRecord>
  >({});
  const [loadingAttendance, setLoadingAttendance] = useState(false);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);

  // Edit attendance modal (past dates)
  const [editAttModal, setEditAttModal] = useState(false);
  const [editAttUser, setEditAttUser] = useState<StaffUser | null>(null);
  const [editAttStatus, setEditAttStatus] = useState<AttendanceStatus>("present");
  const [savingEdit, setSavingEdit] = useState(false);

  // ── Salary tab ──
  const [salaryMap, setSalaryMap] = useState<Record<string, SalaryRecord>>({});
  const [loadingSalary, setLoadingSalary] = useState(false);
  const [payingUserId, setPayingUserId] = useState<string | null>(null);

  // ── Advance tab ──
  const [advanceRecords, setAdvanceRecords] = useState<AdvanceRecord[]>([]);
  const [loadingAdvance, setLoadingAdvance] = useState(false);
  const [advanceModal, setAdvanceModal] = useState(false);
  const [advanceUser, setAdvanceUser] = useState<StaffUser | null>(null);
  const [advanceAmount, setAdvanceAmount] = useState("");
  const [advanceNote, setAdvanceNote] = useState("");
  const [savingAdvance, setSavingAdvance] = useState(false);
  const [advanceUserSearch, setAdvanceUserSearch] = useState("");

  // ─── Load staff users ──────────────────────────────────────────────────────
  useEffect(() => {
    const q = query(
      collection(db, "users"),
      where("deleted", "==", false)
    );
    const unsub = onSnapshot(q, (snap) => {
      const list: StaffUser[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as any) }))
        .filter((u: any) => u.role !== "consumer");
      setStaffUsers(list);
    });
    return () => unsub();
  }, []);

  // ─── Load attendance for selected date ────────────────────────────────────
  useEffect(() => {
    if (activeTab !== "attendance") return;
    setLoadingAttendance(true);
    const q = query(
      collection(db, "attendance"),
      where("date", "==", selectedDate)
    );
    getDocs(q)
      .then((snap) => {
        const map: Record<string, AttendanceRecord> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as any;
          map[data.userId] = { id: d.id, ...data };
        });
        setAttendanceMap(map);
      })
      .catch(console.error)
      .finally(() => setLoadingAttendance(false));
  }, [selectedDate, activeTab]);

  // ─── Load salary data ──────────────────────────────────────────────────────
  useEffect(() => {
    if (activeTab !== "salary") return;
    setLoadingSalary(true);
    const unsub = onSnapshot(collection(db, "salary"), (snap) => {
      const map: Record<string, SalaryRecord> = {};
      snap.docs.forEach((d) => {
        const data = d.data() as any;
        map[data.userId] = { id: d.id, ...data };
      });
      setSalaryMap(map);
      setLoadingSalary(false);
    });
    return () => unsub();
  }, [activeTab]);

  // ─── Load advance records ──────────────────────────────────────────────────
  useEffect(() => {
    if (activeTab !== "advance") return;
    setLoadingAdvance(true);
    const q = query(
      collection(db, "advanceDetails"),
      orderBy("createdAt", "desc")
    );
    const unsub = onSnapshot(q, (snap) => {
      const list: AdvanceRecord[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as any),
      }));
      setAdvanceRecords(list);
      setLoadingAdvance(false);
    });
    return () => unsub();
  }, [activeTab]);

  // ─── Mark / update attendance ──────────────────────────────────────────────
  const markAttendance = async (
    user: StaffUser,
    status: AttendanceStatus
  ) => {
    setSavingUserId(user.id);
    try {
      const existing = attendanceMap[user.id];
      const salary = user.perDaySalary ?? 0;
      const earnedSalary =
        status === "present" ? salary : status === "halfday" ? salary / 2 : 0;

      // 1. Write/update attendance collection
      if (existing) {
        await updateDoc(doc(db, "attendance", existing.id), {
          status,
          updatedBy: profile?.name ?? "admin",
          updatedAt: serverTimestamp(),
        });
      } else {
        await addDoc(collection(db, "attendance"), {
          userId: user.id,
          userName: user.name,
          date: selectedDate,
          status,
          createdBy: profile?.name ?? "admin",
          createdAt: serverTimestamp(),
        });
      }

      // 2. Update salary collection
      if (status !== "absent") {
        // Previous status — reverse old salary credit if editing
        const previousStatus = existing?.status;
        const previousEarned =
          previousStatus === "present"
            ? salary
            : previousStatus === "halfday"
            ? salary / 2
            : 0;
        const delta = earnedSalary - previousEarned;

        const salarySnap = await getDocs(
          query(collection(db, "salary"), where("userId", "==", user.id))
        );

        if (salarySnap.empty) {
          // Create new salary record
          await addDoc(collection(db, "salary"), {
            userId: user.id,
            userName: user.name,
            salary: earnedSalary,
            salaryPaid: false,
            salaryPaidDate: null,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const salDoc = salarySnap.docs[0];
          const current = salDoc.data().salary ?? 0;
          await updateDoc(doc(db, "salary", salDoc.id), {
            salary: current + delta,
            salaryPaid: false,
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        // Absent — if editing from present/halfday, reverse previously credited salary
        if (existing && existing.status !== "absent") {
          const prevEarned =
            existing.status === "present" ? salary : salary / 2;
          const salarySnap = await getDocs(
            query(collection(db, "salary"), where("userId", "==", user.id))
          );
          if (!salarySnap.empty) {
            const salDoc = salarySnap.docs[0];
            const current = salDoc.data().salary ?? 0;
            await updateDoc(doc(db, "salary", salDoc.id), {
              salary: current - prevEarned,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      // 3. Refresh attendance map
      const q = query(
        collection(db, "attendance"),
        where("date", "==", selectedDate)
      );
      const refreshed = await getDocs(q);
      const map: Record<string, AttendanceRecord> = {};
      refreshed.docs.forEach((d) => {
        const data = d.data() as any;
        map[data.userId] = { id: d.id, ...data };
      });
      setAttendanceMap(map);
    } catch (err) {
      console.error(err);
      Alert.alert("Error", "Failed to save attendance");
    } finally {
      setSavingUserId(null);
    }
  };

  // ─── Edit past attendance ──────────────────────────────────────────────────
  const openEditAtt = (user: StaffUser) => {
    const existing = attendanceMap[user.id];
    setEditAttUser(user);
    setEditAttStatus(existing?.status ?? "present");
    setEditAttModal(true);
  };

  const confirmEditAtt = async () => {
    if (!editAttUser) return;
    setSavingEdit(true);
    await markAttendance(editAttUser, editAttStatus);
    setSavingEdit(false);
    setEditAttModal(false);
    setEditAttUser(null);
  };

  // ─── Pay salary ───────────────────────────────────────────────────────────
  const paySalary = async (rec: SalaryRecord) => {
    if (rec.salary <= 0) return;
    Alert.alert(
      "Pay Salary",
      `Pay ₹${rec.salary.toLocaleString("en-IN")} to ${rec.userName}?\n\nThis will mark salary as paid and reset balance to ₹0.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Confirm Pay",
          onPress: async () => {
            setPayingUserId(rec.userId);
            try {
              await updateDoc(doc(db, "salary", rec.id), {
                salaryPaid: true,
                salaryPaidDate: serverTimestamp(),
                salary: 0,
                updatedAt: serverTimestamp(),
              });
             // ✅ 2. Get all advances for this user
              const advanceQuery = query(
                collection(db, "advanceDetails"),
                where("userId", "==", rec.userId)
              );

              // ❗ Fetch documents first
              const advanceSnapshot = await getDocs(advanceQuery);

              // ✅ 3. Update all records
              const updatePromises = advanceSnapshot.docs.map((docItem) => {
                return updateDoc(doc(db, "advanceDetails", docItem.id), {
                  cleared: true,
                  clearedAt: serverTimestamp(),
                });
              });

              await Promise.all(updatePromises);
              // ✅ 3. Delete all advance records
              

              Alert.alert("✓ Paid", `Salary paid & advances cleared for ${rec.userName}`);
            } catch (err) {
              console.error(err);
              Alert.alert("Error", "Failed to process payment");
            } finally {
              setPayingUserId(null);
            }
          },
        },
      ]
    );
  };

  // ─── Give advance ──────────────────────────────────────────────────────────
  const submitAdvance = async () => {
    if (!advanceUser) {
      Alert.alert("Select a user");
      return;
    }
    const amt = parseFloat(advanceAmount);
    if (!advanceAmount || isNaN(amt) || amt <= 0) {
      Alert.alert("Validation", "Enter a valid advance amount");
      return;
    }

    setSavingAdvance(true);
    try {
      // 1. Add advance record
      await addDoc(collection(db, "advanceDetails"), {
        userId: advanceUser.id,
        userName: advanceUser.name,
        amount: amt,
        date: toDateString(new Date()),
        note: advanceNote.trim() || null,
        createdBy: profile?.name ?? "admin",
        createdAt: serverTimestamp(),
      });

      // 2. Deduct from salary (or create negative)
      const salarySnap = await getDocs(
        query(collection(db, "salary"), where("userId", "==", advanceUser.id))
      );

      if (salarySnap.empty) {
        await addDoc(collection(db, "salary"), {
          userId: advanceUser.id,
          userName: advanceUser.name,
          salary: -amt,
          salaryPaid: false,
          salaryPaidDate: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const salDoc = salarySnap.docs[0];
        const current = salDoc.data().salary ?? 0;
        await updateDoc(doc(db, "salary", salDoc.id), {
          salary: current - amt,
          salaryPaid: false,
          updatedAt: serverTimestamp(),
        });
      }

      Alert.alert("✓ Done", `Advance of ₹${amt.toLocaleString("en-IN")} given to ${advanceUser.name}`);
      setAdvanceModal(false);
      setAdvanceUser(null);
      setAdvanceAmount("");
      setAdvanceNote("");
      setAdvanceUserSearch("");
    } catch (err) {
      console.error(err);
      Alert.alert("Error", "Failed to save advance");
    } finally {
      setSavingAdvance(false);
    }
  };

  // ─── Advance summary per user ──────────────────────────────────────────────
  const advanceSummary = useMemo(() => {
    const map: Record<string, { userName: string; total: number; records: AdvanceRecord[] }> = {};
    advanceRecords.forEach((r) => {
      if (!map[r.userId]) {
        map[r.userId] = { userName: r.userName, total: 0, records: [] };
      }
      map[r.userId].total += r.amount;
      map[r.userId].records.push(r);
    });
    return Object.entries(map).map(([userId, v]) => ({ userId, ...v }));
  }, [advanceRecords]);

  // ─── Date navigation ───────────────────────────────────────────────────────
  const changeDate = (days: number) => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + days);
    if (d > new Date()) return; // no future dates
    setSelectedDate(toDateString(d));
  };

  const filteredAdvanceUsers = useMemo(() => {
    const q = advanceUserSearch.toLowerCase();
    if (!q) return staffUsers;
    return staffUsers.filter((u) => u.name.toLowerCase().includes(q));
  }, [staffUsers, advanceUserSearch]);

  // ─── Render Attendance Tab ────────────────────────────────────────────────
  const renderAttendanceTab = () => (
    <ScrollView style={styles.tabScroll} contentContainerStyle={{ paddingBottom: 32 }}>
      {/* Date picker row */}
      <View style={styles.dateNavRow}>
        <TouchableOpacity style={styles.dateNavBtn} onPress={() => changeDate(-1)}>
          <Text style={styles.dateNavArrow}>‹</Text>
        </TouchableOpacity>
        <View style={styles.dateCenterBlock}>
          <Text style={styles.dateDisplay}>{displayDate(selectedDate)}</Text>
          {isToday(selectedDate) && (
            <View style={styles.todayBadge}>
              <Text style={styles.todayBadgeText}>TODAY</Text>
            </View>
          )}
        </View>
        <TouchableOpacity
          style={[styles.dateNavBtn, isToday(selectedDate) && styles.dateNavBtnDisabled]}
          onPress={() => changeDate(1)}
          disabled={isToday(selectedDate)}
        >
          <Text style={[styles.dateNavArrow, isToday(selectedDate) && { color: "#ccc" }]}>›</Text>
        </TouchableOpacity>
      </View>

      {/* Stats strip */}
      {staffUsers.length > 0 && (
        <View style={styles.statsStrip}>
          {(["present", "halfday", "absent"] as AttendanceStatus[]).map((s) => {
            const count = staffUsers.filter(
              (u) => attendanceMap[u.id]?.status === s
            ).length;
            const m = STATUS_META[s];
            return (
              <View key={s} style={[styles.statChip, { backgroundColor: m.bg, borderColor: m.border }]}>
                <Text style={[styles.statChipCount, { color: m.text }]}>{count}</Text>
                <Text style={[styles.statChipLabel, { color: m.text }]}>{m.label}</Text>
              </View>
            );
          })}
          <View style={[styles.statChip, { backgroundColor: "#f4f7ff", borderColor: "#c7d7f0" }]}>
            <Text style={[styles.statChipCount, { color: "#334155" }]}>
              {staffUsers.filter((u) => !attendanceMap[u.id]).length}
            </Text>
            <Text style={[styles.statChipLabel, { color: "#64748b" }]}>Unmarked</Text>
          </View>
        </View>
      )}

      {loadingAttendance ? (
        <ActivityIndicator color={BRAND} style={{ marginTop: 40 }} size="large" />
      ) : staffUsers.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>👥</Text>
          <Text style={styles.emptyText}>No staff users found</Text>
        </View>
      ) : (
        staffUsers.map((user) => {
          const rec = attendanceMap[user.id];
          const isPast = !isToday(selectedDate);
          const isSaving = savingUserId === user.id;

          return (
            <View key={user.id} style={styles.attCard}>
              {/* User info */}
              <View style={styles.attCardHeader}>
                <View style={styles.attAvatar}>
                  <Text style={styles.attAvatarText}>
                    {(user.name ?? "?")[0].toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.attUserName}>{user.name}</Text>
                  <Text style={styles.attUserRole}>{user.role}</Text>
                  {user.perDaySalary != null && (
                    <Text style={styles.attUserSalary}>
                      ₹{user.perDaySalary.toLocaleString("en-IN")}/day
                    </Text>
                  )}
                </View>

                {/* Current status badge */}
                {rec ? (
                  <View
                    style={[
                      styles.currentStatusBadge,
                      {
                        backgroundColor: STATUS_META[rec.status].bg,
                        borderColor: STATUS_META[rec.status].border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 13, marginRight: 3 }}>
                      {STATUS_META[rec.status].icon}
                    </Text>
                    <Text
                      style={[
                        styles.currentStatusText,
                        { color: STATUS_META[rec.status].text },
                      ]}
                    >
                      {STATUS_META[rec.status].label}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.unmarkedBadge}>
                    <Text style={styles.unmarkedText}>Unmarked</Text>
                  </View>
                )}
              </View>

              {/* Action buttons */}
              {isSaving ? (
                <ActivityIndicator color={BRAND} style={{ marginTop: 10 }} />
              ) : isPast ? (
                // Past date — show single Edit button
                <TouchableOpacity
                  style={styles.editAttBtn}
                  onPress={() => openEditAtt(user)}
                >
                  <Text style={styles.editAttBtnText}>
                    ✎ Edit Attendance
                  </Text>
                </TouchableOpacity>
              ) : (
                // Today — show 3 status buttons
                <View style={styles.attBtnRow}>
                  {(["present", "halfday", "absent"] as AttendanceStatus[]).map(
                    (s) => {
                      const m = STATUS_META[s];
                      const isActive = rec?.status === s;
                      return (
                        <TouchableOpacity
                          key={s}
                          style={[
                            styles.attStatusBtn,
                            isActive
                              ? { backgroundColor: m.text, borderColor: m.text }
                              : { backgroundColor: m.bg, borderColor: m.border },
                          ]}
                          onPress={() => markAttendance(user, s)}
                        >
                          <Text
                            style={[
                              styles.attStatusBtnText,
                              { color: isActive ? "#fff" : m.text },
                            ]}
                          >
                            {m.icon} {m.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    }
                  )}
                </View>
              )}
            </View>
          );
        })
      )}
    </ScrollView>
  );

  // ─── Render Salary Tab ────────────────────────────────────────────────────
  const renderSalaryTab = () => {
    const totalPending = Object.values(salaryMap)
      .filter((r) => r.salary > 0)
      .reduce((s, r) => s + r.salary, 0);

    return (
      <ScrollView style={styles.tabScroll} contentContainerStyle={{ paddingBottom: 32 }}>
        {/* Total pending card */}
        <View style={styles.salaryTotalCard}>
          <Text style={styles.salaryTotalLabel}>Total Pending Payroll</Text>
          <Text style={styles.salaryTotalAmount}>
            ₹{totalPending.toLocaleString("en-IN")}
          </Text>
          <Text style={styles.salaryTotalSub}>
            {Object.values(salaryMap).filter((r) => r.salary > 0).length} staff with pending salary
          </Text>
        </View>

        {loadingSalary ? (
          <ActivityIndicator color={BRAND} style={{ marginTop: 40 }} size="large" />
        ) : staffUsers.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>💰</Text>
            <Text style={styles.emptyText}>No staff found</Text>
          </View>
        ) : (
          staffUsers.map((user) => {
            const rec = salaryMap[user.id];
            const amount = rec?.salary ?? 0;
            const isNegative = amount < 0;
            const isZero = amount === 0;
            const canPay = amount > 0;
            const isPaying = payingUserId === user.id;

            const payBtnLabel = isNegative
              ? `⚠ Advance Excess (₹${Math.abs(amount).toLocaleString("en-IN")})`
              : isZero
              ? "No Balance"
              : `Pay ₹${amount.toLocaleString("en-IN")}`;

            return (
              <View key={user.id} style={styles.salaryCard}>
                <View style={styles.salaryCardTop}>
                  <View style={styles.attAvatar}>
                    <Text style={styles.attAvatarText}>
                      {(user.name ?? "?")[0].toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.attUserName}>{user.name}</Text>
                    <Text style={styles.attUserRole}>{user.role}</Text>
                    {user.perDaySalary != null && (
                      <Text style={styles.attUserSalary}>
                        ₹{user.perDaySalary.toLocaleString("en-IN")}/day rate
                      </Text>
                    )}
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text
                      style={[
                        styles.salaryAmount,
                        isNegative
                          ? { color: "#b91c1c" }
                          : isZero
                          ? { color: "#94a3b8" }
                          : { color: "#15803d" },
                      ]}
                    >
                      ₹{amount.toLocaleString("en-IN")}
                    </Text>
                    {isNegative && (
                      <Text style={styles.salaryNegativeNote}>Advance pending</Text>
                    )}
                    {rec?.salaryPaid && (
                      <View style={styles.paidTag}>
                        <Text style={styles.paidTagText}>Last paid ✓</Text>
                      </View>
                    )}
                  </View>
                </View>

                {/* Pay button */}
                <TouchableOpacity
                  style={[
                    styles.payBtn,
                    !canPay && styles.payBtnDisabled,
                  ]}
                  onPress={() => rec && paySalary(rec)}
                  disabled={!canPay || isPaying}
                >
                  {isPaying ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text
                      style={[
                        styles.payBtnText,
                        !canPay && styles.payBtnTextDisabled,
                      ]}
                    >
                      {payBtnLabel}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </ScrollView>
    );
  };

  // ─── Render Advance Tab ───────────────────────────────────────────────────
  const renderAdvanceTab = () => {
    const totalAdvance = advanceRecords.reduce((s, r) => s + r.amount, 0);

    return (
      <ScrollView style={styles.tabScroll} contentContainerStyle={{ paddingBottom: 32 }}>
        {/* Total advance card */}
        <View style={[styles.salaryTotalCard, { backgroundColor: "#7c3aed" }]}>
          <Text style={[styles.salaryTotalLabel, { color: "#e9d5ff" }]}>
            Total Advance Given
          </Text>
          <Text style={[styles.salaryTotalAmount, { color: "#fff" }]}>
            ₹{totalAdvance.toLocaleString("en-IN")}
          </Text>
          <Text style={[styles.salaryTotalSub, { color: "#c4b5fd" }]}>
            {advanceSummary.length} staff received advance
          </Text>
        </View>

        {/* Give Advance button */}
        <TouchableOpacity
          style={styles.giveAdvanceBtn}
          onPress={() => {
            setAdvanceUser(null);
            setAdvanceAmount("");
            setAdvanceNote("");
            setAdvanceUserSearch("");
            setAdvanceModal(true);
          }}
        >
          <Text style={styles.giveAdvanceBtnText}>＋ Give Advance</Text>
        </TouchableOpacity>

        {loadingAdvance ? (
          <ActivityIndicator color={BRAND} style={{ marginTop: 40 }} size="large" />
        ) : advanceSummary.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>💸</Text>
            <Text style={styles.emptyText}>No advance records yet</Text>
          </View>
        ) : (
          advanceSummary.map((entry) => (
            <View key={entry.userId} style={styles.advanceCard}>
              <View style={styles.advanceCardHeader}>
                <View style={styles.attAvatar}>
                  <Text style={styles.attAvatarText}>
                    {(entry.userName ?? "?")[0].toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.attUserName}>{entry.userName}</Text>
                  <Text style={styles.attUserRole}>
                    {entry.records.length} advance transaction
                    {entry.records.length !== 1 ? "s" : ""}
                  </Text>
                </View>
                <Text style={styles.advanceTotalAmount}>
                  ₹{entry.total.toLocaleString("en-IN")}
                </Text>
              </View>

              {/* Individual advance entries */}
              {entry.records.map((r) => (
                <View key={r.id} style={styles.advanceEntry}>
                  <Text style={styles.advanceEntryDate}>
                    📅 {displayDate(r.date)}
                  </Text>
                  <Text style={styles.advanceEntryAmount}>
                    ₹{r.amount.toLocaleString("en-IN")}
                  </Text>
                  {r.note ? (
                    <Text style={styles.advanceEntryNote}>💬 {r.note}</Text>
                  ) : null}
                  <Text style={styles.advanceEntryBy}>by {r.createdBy}</Text>
                </View>
              ))}
            </View>
          ))
        )}
      </ScrollView>
    );
  };

  // ─── Main render ──────────────────────────────────────────────────────────
  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={BRAND} />

      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Attendance & Payroll</Text>
          <Text style={styles.headerSub}>
            {staffUsers.length} staff members
          </Text>
        </View>
      </View>

      {/* Tabs */}
      <View style={styles.tabBar}>
        {([
          { key: "attendance", label: "📋 Attendance" },
          { key: "salary", label: "💰 Salary" },
          { key: "advance", label: "💸 Advance" },
        ] as { key: TabType; label: string }[]).map((tab) => (
          <TouchableOpacity
            key={tab.key}
            style={[styles.tabItem, activeTab === tab.key && styles.tabItemActive]}
            onPress={() => setActiveTab(tab.key)}
          >
            <Text
              style={[
                styles.tabItemText,
                activeTab === tab.key && styles.tabItemTextActive,
              ]}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Tab content */}
      {activeTab === "attendance" && renderAttendanceTab()}
      {activeTab === "salary" && renderSalaryTab()}
      {activeTab === "advance" && renderAdvanceTab()}

      {/* ── Edit Attendance Modal (past date) ── */}
      <Modal
        visible={editAttModal}
        transparent
        animationType="slide"
        onRequestClose={() => setEditAttModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalTitle}>Edit Attendance</Text>
                <Text style={styles.modalSub}>
                  {editAttUser?.name} · {displayDate(selectedDate)}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setEditAttModal(false)}
              >
                <Text style={{ fontWeight: "700", color: "#555" }}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Select Status</Text>
            <View style={{ gap: 10, marginBottom: 20 }}>
              {(["present", "halfday", "absent"] as AttendanceStatus[]).map(
                (s) => {
                  const m = STATUS_META[s];
                  const active = editAttStatus === s;
                  return (
                    <TouchableOpacity
                      key={s}
                      style={[
                        styles.editStatusOption,
                        active
                          ? { backgroundColor: m.text, borderColor: m.text }
                          : { backgroundColor: m.bg, borderColor: m.border },
                      ]}
                      onPress={() => setEditAttStatus(s)}
                    >
                      <Text
                        style={[
                          styles.editStatusOptionText,
                          { color: active ? "#fff" : m.text },
                        ]}
                      >
                        {m.icon}  {m.label}
                        {s === "halfday" && editAttUser?.perDaySalary
                          ? `  (₹${(editAttUser.perDaySalary / 2).toLocaleString("en-IN")})`
                          : s === "present" && editAttUser?.perDaySalary
                          ? `  (₹${editAttUser.perDaySalary.toLocaleString("en-IN")})`
                          : ""}
                      </Text>
                    </TouchableOpacity>
                  );
                }
              )}
            </View>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setEditAttModal(false)}
                disabled={savingEdit}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, savingEdit && { opacity: 0.7 }]}
                onPress={confirmEditAtt}
                disabled={savingEdit}
              >
                {savingEdit ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.confirmBtnText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Give Advance Modal ── */}
      <Modal
        visible={advanceModal}
        transparent
        animationType="slide"
        onRequestClose={() => setAdvanceModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.modalHeaderRow}>
                <View>
                  <Text style={styles.modalTitle}>Give Advance</Text>
                  <Text style={styles.modalSub}>
                    Amount will be deducted from salary balance
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.modalCloseBtn}
                  onPress={() => setAdvanceModal(false)}
                >
                  <Text style={{ fontWeight: "700", color: "#555" }}>✕</Text>
                </TouchableOpacity>
              </View>

              {/* User search */}
              <Text style={styles.fieldLabel}>Select Staff Member</Text>
              <View style={styles.searchRow}>
                <Text style={{ fontSize: 14, marginRight: 6 }}>🔍</Text>
                <TextInput
                  value={advanceUserSearch}
                  onChangeText={setAdvanceUserSearch}
                  placeholder="Search staff..."
                  placeholderTextColor="#aaa"
                  style={styles.searchInput}
                />
              </View>
              <ScrollView style={{ maxHeight: 140, marginBottom: 12 }}>
                {filteredAdvanceUsers.map((u) => {
                  const isSelected = advanceUser?.id === u.id;
                  const currentSalary = salaryMap[u.id]?.salary ?? 0;
                  return (
                    <TouchableOpacity
                      key={u.id}
                      style={[
                        styles.advanceUserItem,
                        isSelected && styles.advanceUserItemSelected,
                      ]}
                      onPress={() => setAdvanceUser(u)}
                    >
                      <View style={styles.attAvatar}>
                        <Text style={[styles.attAvatarText, { fontSize: 14 }]}>
                          {u.name[0].toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.attUserName,
                            isSelected && { color: "#fff" },
                          ]}
                        >
                          {u.name}
                        </Text>
                        <Text
                          style={[
                            styles.attUserRole,
                            isSelected && { color: "#c7d7ff" },
                          ]}
                        >
                          Current balance: ₹{currentSalary.toLocaleString("en-IN")}
                        </Text>
                      </View>
                      {isSelected && (
                        <Text style={{ color: "#fff", fontSize: 16 }}>✓</Text>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Advance amount */}
              <Text style={styles.fieldLabel}>
                Advance Amount <Text style={{ color: "#b22222" }}>*</Text>
              </Text>
              <View style={styles.amountInputWrapper}>
                <Text style={styles.rupeeSymbol}>₹</Text>
                <TextInput
                  value={advanceAmount}
                  onChangeText={setAdvanceAmount}
                  placeholder="0"
                  placeholderTextColor="#bbb"
                  keyboardType="decimal-pad"
                  style={styles.amountInput}
                />
              </View>

              {/* Note (optional) */}
              <Text style={styles.fieldLabel}>Note (optional)</Text>
              <TextInput
                value={advanceNote}
                onChangeText={setAdvanceNote}
                placeholder="Reason for advance..."
                placeholderTextColor="#aaa"
                style={styles.noteInput}
                multiline
              />

              {/* Warning if salary goes negative */}
              {advanceUser && advanceAmount && !isNaN(parseFloat(advanceAmount)) && (
                (() => {
                  const current = salaryMap[advanceUser.id]?.salary ?? 0;
                  const remaining = current - parseFloat(advanceAmount);
                  if (remaining < 0) {
                    return (
                      <View style={styles.negativeWarning}>
                        <Text style={styles.negativeWarningText}>
                          ⚠ Salary balance will go negative (₹{remaining.toLocaleString("en-IN")}).
                          This will be recovered from future earnings.
                        </Text>
                      </View>
                    );
                  }
                  return null;
                })()
              )}

              <View style={styles.modalBtnRow}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setAdvanceModal(false)}
                  disabled={savingAdvance}
                >
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.confirmBtn, { backgroundColor: "#7c3aed" }, savingAdvance && { opacity: 0.7 }]}
                  onPress={submitAdvance}
                  disabled={savingAdvance}
                >
                  {savingAdvance ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text style={styles.confirmBtnText}>Give Advance</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const BRAND = "#001f5b";
const BRAND_LIGHT = "#1a4db5";

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f0f4ff" },

  // Header
  header: {
    backgroundColor: BRAND,
    paddingTop: Platform.OS === "android" ? 16 : 52,
    paddingBottom: 16,
    paddingHorizontal: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  headerTitle: { color: "#fff", fontSize: 22, fontWeight: "800", letterSpacing: 0.3 },
  headerSub: { color: "#8fa9e0", fontSize: 13, marginTop: 2 },

  // Tab bar
  tabBar: {
    flexDirection: "row",
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    elevation: 2,
    shadowColor: BRAND,
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 2 },
  },
  tabItem: {
    flex: 1,
    paddingVertical: 13,
    alignItems: "center",
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },
  tabItemActive: {
    borderBottomColor: BRAND,
  },
  tabItemText: { fontSize: 12, fontWeight: "600", color: "#94a3b8" },
  tabItemTextActive: { color: BRAND, fontWeight: "800" },

  tabScroll: { flex: 1 },

  // Date navigation
  dateNavRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 8,
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    elevation: 2,
    shadowColor: BRAND,
    shadowOpacity: 0.07,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
  },
  dateNavBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#eef2ff",
    alignItems: "center",
    justifyContent: "center",
  },
  dateNavBtnDisabled: { backgroundColor: "#f8faff" },
  dateNavArrow: { fontSize: 22, color: BRAND, fontWeight: "700" },
  dateCenterBlock: { alignItems: "center" },
  dateDisplay: { fontSize: 17, fontWeight: "800", color: BRAND },
  todayBadge: {
    backgroundColor: "#dbeafe",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 3,
  },
  todayBadgeText: { color: "#1e40af", fontSize: 10, fontWeight: "800" },

  // Stats strip
  statsStrip: {
    flexDirection: "row",
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 10,
  },
  statChip: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: "center",
  },
  statChipCount: { fontSize: 18, fontWeight: "800" },
  statChipLabel: { fontSize: 10, fontWeight: "600", marginTop: 1 },

  // Attendance card
  attCard: {
    backgroundColor: "#fff",
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 16,
    padding: 14,
    elevation: 2,
    shadowColor: BRAND,
    shadowOpacity: 0.07,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
  },
  attCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  attAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#dce7ff",
    alignItems: "center",
    justifyContent: "center",
  },
  attAvatarText: { color: BRAND, fontWeight: "800", fontSize: 16 },
  attUserName: { color: BRAND, fontWeight: "700", fontSize: 14 },
  attUserRole: { color: "#8fa3c8", fontSize: 12, marginTop: 1 },
  attUserSalary: { color: "#15803d", fontSize: 11, fontWeight: "600", marginTop: 1 },

  currentStatusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
  },
  currentStatusText: { fontSize: 12, fontWeight: "700" },
  unmarkedBadge: {
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  unmarkedText: { color: "#94a3b8", fontSize: 12, fontWeight: "600" },

  attBtnRow: { flexDirection: "row", gap: 6 },
  attStatusBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: "center",
  },
  attStatusBtnText: { fontSize: 12, fontWeight: "700" },

  editAttBtn: {
    backgroundColor: "#eef2ff",
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#c7d7f0",
  },
  editAttBtnText: { color: BRAND, fontWeight: "700", fontSize: 13 },

  // Salary tab
  salaryTotalCard: {
    backgroundColor: BRAND,
    margin: 16,
    borderRadius: 16,
    padding: 18,
  },
  salaryTotalLabel: { color: "#8fa9e0", fontSize: 12, fontWeight: "600" },
  salaryTotalAmount: {
    color: "#fff",
    fontSize: 32,
    fontWeight: "800",
    marginTop: 4,
  },
  salaryTotalSub: { color: "#8fa9e0", fontSize: 12, marginTop: 4 },

  salaryCard: {
    backgroundColor: "#fff",
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 16,
    padding: 14,
    elevation: 2,
    shadowColor: BRAND,
    shadowOpacity: 0.07,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
  },
  salaryCardTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  salaryAmount: { fontSize: 18, fontWeight: "800" },
  salaryNegativeNote: { color: "#b91c1c", fontSize: 10, marginTop: 2 },
  paidTag: {
    backgroundColor: "#f0fdf4",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 3,
  },
  paidTagText: { color: "#15803d", fontSize: 10, fontWeight: "600" },

  payBtn: {
    backgroundColor: "#15803d",
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
  },
  payBtnDisabled: { backgroundColor: "#e2e8f0" },
  payBtnText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  payBtnTextDisabled: { color: "#94a3b8" },

  // Advance tab
  giveAdvanceBtn: {
    backgroundColor: "#7c3aed",
    marginHorizontal: 16,
    marginBottom: 14,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
  },
  giveAdvanceBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },

  advanceCard: {
    backgroundColor: "#fff",
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 16,
    padding: 14,
    elevation: 2,
    shadowColor: "#7c3aed",
    shadowOpacity: 0.07,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
  },
  advanceCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  advanceTotalAmount: { fontSize: 17, fontWeight: "800", color: "#7c3aed" },

  advanceEntry: {
    backgroundColor: "#faf5ff",
    borderRadius: 10,
    padding: 10,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: "#ede9fe",
  },
  advanceEntryDate: { color: "#64748b", fontSize: 11 },
  advanceEntryAmount: { color: "#7c3aed", fontWeight: "800", fontSize: 15, marginTop: 2 },
  advanceEntryNote: { color: "#475569", fontSize: 11, marginTop: 2 },
  advanceEntryBy: { color: "#94a3b8", fontSize: 10, marginTop: 3 },

  // Empty state
  emptyState: { alignItems: "center", paddingTop: 60 },
  emptyIcon: { fontSize: 44, marginBottom: 10 },
  emptyText: { color: "#8fa3c8", fontSize: 15 },

  // Modals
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

  editStatusOption: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  editStatusOptionText: { fontWeight: "700", fontSize: 14 },

  // Advance modal inputs
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f4f7ff",
    borderRadius: 10,
    paddingHorizontal: 10,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: "#dce7ff",
  },
  searchInput: { flex: 1, paddingVertical: 9, color: BRAND, fontSize: 14 },

  advanceUserItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 9,
    backgroundColor: "#f4f7ff",
    borderRadius: 10,
    marginBottom: 5,
    borderWidth: 1,
    borderColor: "#e4eaff",
  },
  advanceUserItemSelected: { backgroundColor: BRAND, borderColor: BRAND },

  amountInputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 2,
    borderColor: BRAND,
    borderRadius: 12,
    backgroundColor: "#f8faff",
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  rupeeSymbol: { color: BRAND, fontSize: 20, fontWeight: "800", marginRight: 6 },
  amountInput: {
    flex: 1,
    fontSize: 24,
    fontWeight: "800",
    color: BRAND,
    paddingVertical: 12,
  },

  noteInput: {
    borderWidth: 1.5,
    borderColor: "#dce7ff",
    padding: 11,
    borderRadius: 10,
    marginBottom: 10,
    color: BRAND,
    fontSize: 14,
    backgroundColor: "#f8faff",
    minHeight: 60,
  },

  negativeWarning: {
    backgroundColor: "#fef2f2",
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#fca5a5",
  },
  negativeWarningText: { color: "#b91c1c", fontSize: 12, lineHeight: 18 },

  modalBtnRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  cancelBtn: {
    flex: 1,
    backgroundColor: "#eef2ff",
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  cancelBtnText: { color: "#5a73a8", fontWeight: "700", fontSize: 14 },
  confirmBtn: {
    flex: 2,
    backgroundColor: BRAND,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  confirmBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
});
