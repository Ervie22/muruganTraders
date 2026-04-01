// src/screens/UserAttendanceScreen.tsx
// 🌐 Tamil Primary · English Secondary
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
} from "react-native";
import {
  getFirestore,
  collection,
  doc,
  query,
  where,
  getDocs,
  updateDoc,
  addDoc,
  serverTimestamp,
  onSnapshot,
  orderBy,
} from "firebase/firestore";
import { useAuth } from "../auth/useAuth";

// ─── Brand ────────────────────────────────────────────────────────────────────
const BRAND = "#001f5b";
const BRAND_LIGHT = "#1a4db5";

// ─── Tamil ↔ English bilingual strings ───────────────────────────────────────
const T = {
  // Header
  headerTitle: { ta: "வருகை & சம்பளம்", en: "Attendance & Payroll" },
  staffCount: (n: number) => ({ ta: `${n} பணியாளர்கள்`, en: `${n} staff members` }),

  // Tabs
  tabAttendance: { ta: "📋 வருகை", en: "Attendance" },
  tabSalary: { ta: "💰 சம்பளம்", en: "Salary" },
  tabAdvance: { ta: "💸 முன்பணம்", en: "Advance" },
  tabSummary: { ta: "📊 சுருக்கம்", en: "Summary" },

  // Attendance statuses
  present: { ta: "உள்ளார்", en: "Present" },
  halfday: { ta: "அரை நாள்", en: "Half Day" },
  absent: { ta: "இல்லார்", en: "Absent" },
  unmarked: { ta: "பதிவிடவில்லை", en: "Unmarked" },

  // Date nav
  today: { ta: "இன்று", en: "TODAY" },

  // Salary tab
  totalPending: { ta: "மொத்த நிலுவை சம்பளம்", en: "Total Pending Payroll" },
  staffPending: (n: number) => ({ ta: `${n} பணியாளர்களுக்கு நிலுவை உள்ளது`, en: `${n} staff with pending salary` }),
  perDay: { ta: "/நாள் விகிதம்", en: "/day rate" },
  advancePending: { ta: "முன்பண நிலுவை", en: "Advance pending" },
  lastPaid: { ta: "கடந்த முறை செலுத்தப்பட்டது ✓", en: "Last paid ✓" },
  paySalary: { ta: "சம்பளம் தரு", en: "Pay Salary" },
  noBalance: { ta: "நிலுவை இல்லை", en: "No Balance" },
  advanceExcess: (amt: string) => ({ ta: `⚠ முன்பண அதிகம் (₹${amt})`, en: `⚠ Advance Excess (₹${amt})` }),

  // Advance tab
  totalAdvance: { ta: "மொத்த முன்பணம்", en: "Total Advance Given" },
  staffAdvance: (n: number) => ({ ta: `${n} பணியாளர்கள் முன்பணம் பெற்றனர்`, en: `${n} staff received advance` }),
  giveAdvance: { ta: "＋ முன்பணம் கொடு", en: "Give Advance" },
  noAdvance: { ta: "முன்பண பதிவுகள் இல்லை", en: "No advance records yet" },
  transactions: (n: number) => ({ ta: `${n} பரிவர்த்தனை`, en: `${n} transaction${n !== 1 ? "s" : ""}` }),

  // Summary tab
  summaryTitle: { ta: "பணியாளர் சம்பள சுருக்கம்", en: "Staff Salary Summary" },
  daysPresent: { ta: "உள்ளார் நாட்கள்", en: "Days Present" },
  daysAbsent: { ta: "இல்லார் நாட்கள்", en: "Days Absent" },
  daysHalf: { ta: "அரை நாட்கள்", en: "Half Days" },
  grossSalary: { ta: "மொத்த சம்பளம்", en: "Gross Salary" },
  totalAdvanceTaken: { ta: "முன்பணம் எடுத்தது", en: "Advance Taken" },
  netSalary: { ta: "நிகர சம்பளம்", en: "Net Salary" },
  noSummary: { ta: "சுருக்க தரவு இல்லை", en: "No summary data" },

  // Modals
  editAttendance: { ta: "வருகை திருத்து", en: "Edit Attendance" },
  selectStatus: { ta: "நிலை தேர்ந்தெடு", en: "Select Status" },
  saveChanges: { ta: "மாற்றங்களை சேமி", en: "Save Changes" },
  cancel: { ta: "ரத்து செய்", en: "Cancel" },
  selectStaff: { ta: "பணியாளரை தேர்ந்தெடு", en: "Select Staff Member" },
  searchStaff: { ta: "தேடு...", en: "Search staff..." },
  advanceAmount: { ta: "முன்பண தொகை", en: "Advance Amount" },
  noteOptional: { ta: "குறிப்பு (விருப்பமானது)", en: "Note (optional)" },
  reasonPlaceholder: { ta: "முன்பணத்தின் காரணம்...", en: "Reason for advance..." },
  giveAdvanceConfirm: { ta: "முன்பணம் கொடு", en: "Give Advance" },
  currentBalance: { ta: "தற்போதைய இருப்பு", en: "Current balance" },
  negativeWarning: (amt: string) => ({
    ta: `⚠ சம்பள இருப்பு எதிர்மறையாகும் (₹${amt}). இது எதிர்கால சம்பளத்தில் இருந்து கழிக்கப்படும்.`,
    en: `⚠ Salary balance will go negative (₹${amt}). This will be recovered from future earnings.`,
  }),

  // Pay confirm
  payConfirmTitle: { ta: "சம்பளம் தரு", en: "Pay Salary" },
  payConfirmMsg: (amt: string, name: string) => ({
    ta: `${name} க்கு ₹${amt} செலுத்தவா?\n\nசம்பளம் செலுத்தப்பட்டதாக குறிக்கப்படும், இருப்பு ₹0 ஆகும்.`,
    en: `Pay ₹${amt} to ${name}?\n\nThis will mark salary as paid and reset balance to ₹0.`,
  }),
  confirmPay: { ta: "உறுதிப்படுத்து", en: "Confirm Pay" },
  paidSuccess: (name: string) => ({ ta: `${name} க்கு சம்பளம் & முன்பணம் தீர்க்கப்பட்டது ✓`, en: `Salary paid & advances cleared for ${name}` }),

  // Errors
  errSave: { ta: "வருகை சேமிக்க தவறியது", en: "Failed to save attendance" },
  errPay: { ta: "பணம் செலுத்த தவறியது", en: "Failed to process payment" },
  errAdvance: { ta: "முன்பணம் சேமிக்க தவறியது", en: "Failed to save advance" },
  selectUser: { ta: "பயனரை தேர்ந்தெடுக்கவும்", en: "Select a user" },
  validAmt: { ta: "சரியான தொகை உள்ளிடவும்", en: "Enter a valid advance amount" },
  noStaff: { ta: "பணியாளர்கள் இல்லை", en: "No staff users found" },
  noStaffSalary: { ta: "பணியாளர்கள் இல்லை", en: "No staff found" },

  // Edit attendance
  editAtt: { ta: "வருகை திருத்து", en: "Edit Attendance" },
};

// Helper: render Tamil primary + English subtitle
const BL = ({
  label,
  style,
  enStyle,
  noEn,
}: {
  label: { ta: string; en: string };
  style?: object;
  enStyle?: object;
  noEn?: boolean;
}) => (
  <View>
    <Text style={style}>{label.ta}</Text>
    {!noEn && (
      <Text style={[{ fontSize: 10, color: "#94a3b8", fontWeight: "400" }, enStyle]}>
        {label.en}
      </Text>
    )}
  </View>
);

// ─── Types ────────────────────────────────────────────────────────────────────
type AttendanceStatus = "present" | "absent" | "halfday";
type TabType = "attendance" | "salary" | "advance" | "summary";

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
  date: string;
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

const fmt = (n: number) => n.toLocaleString("en-IN");

const STATUS_META: Record<
  AttendanceStatus,
  { label: { ta: string; en: string }; icon: string; bg: string; text: string; border: string }
> = {
  present: {
    label: T.present,
    icon: "✓",
    bg: "#f0fdf4",
    text: "#15803d",
    border: "#86efac",
  },
  halfday: {
    label: T.halfday,
    icon: "◑",
    bg: "#fefce8",
    text: "#a16207",
    border: "#fde047",
  },
  absent: {
    label: T.absent,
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

  const [activeTab, setActiveTab] = useState<TabType>("attendance");
  const [staffUsers, setStaffUsers] = useState<StaffUser[]>([]);

  // Attendance tab
  const [selectedDate, setSelectedDate] = useState(toDateString(new Date()));
  const [attendanceMap, setAttendanceMap] = useState<Record<string, AttendanceRecord>>({});
  const [loadingAttendance, setLoadingAttendance] = useState(false);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [editAttModal, setEditAttModal] = useState(false);
  const [editAttUser, setEditAttUser] = useState<StaffUser | null>(null);
  const [editAttStatus, setEditAttStatus] = useState<AttendanceStatus>("present");
  const [savingEdit, setSavingEdit] = useState(false);

  // Salary tab
  const [salaryMap, setSalaryMap] = useState<Record<string, SalaryRecord>>({});
  const [loadingSalary, setLoadingSalary] = useState(false);
  const [payingUserId, setPayingUserId] = useState<string | null>(null);

  // Advance tab
  const [advanceRecords, setAdvanceRecords] = useState<AdvanceRecord[]>([]);
  const [loadingAdvance, setLoadingAdvance] = useState(false);
  const [advanceModal, setAdvanceModal] = useState(false);
  const [advanceUser, setAdvanceUser] = useState<StaffUser | null>(null);
  const [advanceAmount, setAdvanceAmount] = useState("");
  const [advanceNote, setAdvanceNote] = useState("");
  const [savingAdvance, setSavingAdvance] = useState(false);
  const [advanceUserSearch, setAdvanceUserSearch] = useState("");

  // Summary tab
  const [allAttendance, setAllAttendance] = useState<AttendanceRecord[]>([]);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [summaryExpanded, setSummaryExpanded] = useState<string | null>(null);

  // ─── Load staff users ────────────────────────────────────────────────────
  useEffect(() => {
    const q = query(collection(db, "users"), where("deleted", "==", false));
    const unsub = onSnapshot(q, (snap) => {
      const list: StaffUser[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as any) }))
        .filter((u: any) => u.role !== "consumer");
      setStaffUsers(list);
    });
    return () => unsub();
  }, []);

  // ─── Load attendance for selected date ──────────────────────────────────
  useEffect(() => {
    if (activeTab !== "attendance") return;
    setLoadingAttendance(true);
    const q = query(collection(db, "attendance"), where("date", "==", selectedDate));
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

  // ─── Load salary ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (activeTab !== "salary" && activeTab !== "summary") return;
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

  // ─── Load advance ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (activeTab !== "advance" && activeTab !== "summary") return;
    setLoadingAdvance(true);
    const q = query(collection(db, "advanceDetails"), orderBy("createdAt", "desc"));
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

  // ─── Load all attendance for Summary ─────────────────────────────────────
  useEffect(() => {
    if (activeTab !== "summary") return;
    setLoadingSummary(true);
    getDocs(collection(db, "attendance"))
      .then((snap) => {
        const list: AttendanceRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as any),
        }));
        setAllAttendance(list);
      })
      .catch(console.error)
      .finally(() => setLoadingSummary(false));
  }, [activeTab]);

  // ─── Mark / update attendance ────────────────────────────────────────────
  const markAttendance = async (user: StaffUser, status: AttendanceStatus) => {
    setSavingUserId(user.id);
    try {
      const existing = attendanceMap[user.id];
      const salary = user.perDaySalary ?? 0;
      const earnedSalary =
        status === "present" ? salary : status === "halfday" ? salary / 2 : 0;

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

      if (status !== "absent") {
        const previousStatus = existing?.status;
        const previousEarned =
          previousStatus === "present" ? salary : previousStatus === "halfday" ? salary / 2 : 0;
        const delta = earnedSalary - previousEarned;
        const salarySnap = await getDocs(
          query(collection(db, "salary"), where("userId", "==", user.id))
        );
        if (salarySnap.empty) {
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
        if (existing && existing.status !== "absent") {
          const prevEarned = existing.status === "present" ? salary : salary / 2;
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

      const q = query(collection(db, "attendance"), where("date", "==", selectedDate));
      const refreshed = await getDocs(q);
      const map: Record<string, AttendanceRecord> = {};
      refreshed.docs.forEach((d) => {
        const data = d.data() as any;
        map[data.userId] = { id: d.id, ...data };
      });
      setAttendanceMap(map);
    } catch (err) {
      console.error(err);
      Alert.alert("பிழை / Error", T.errSave.ta);
    } finally {
      setSavingUserId(null);
    }
  };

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

  // ─── Pay salary ──────────────────────────────────────────────────────────
  const paySalary = async (rec: SalaryRecord) => {
    if (rec.salary <= 0) return;
    const msg = T.payConfirmMsg(fmt(rec.salary), rec.userName);
    Alert.alert(T.payConfirmTitle.ta, `${msg.ta}\n\n(${msg.en})`, [
      { text: T.cancel.ta, style: "cancel" },
      {
        text: T.confirmPay.ta,
        onPress: async () => {
          setPayingUserId(rec.userId);
          try {
            await updateDoc(doc(db, "salary", rec.id), {
              salaryPaid: true,
              salaryPaidDate: serverTimestamp(),
              salary: 0,
              updatedAt: serverTimestamp(),
            });
            const advanceQuery = query(
              collection(db, "advanceDetails"),
              where("userId", "==", rec.userId)
            );
            const advanceSnapshot = await getDocs(advanceQuery);
            const updatePromises = advanceSnapshot.docs.map((docItem) =>
              updateDoc(doc(db, "advanceDetails", docItem.id), {
                cleared: true,
                clearedAt: serverTimestamp(),
              })
            );
            await Promise.all(updatePromises);
            const s = T.paidSuccess(rec.userName);
            Alert.alert("✓", `${s.ta}\n${s.en}`);
          } catch (err) {
            console.error(err);
            Alert.alert("பிழை / Error", T.errPay.ta);
          } finally {
            setPayingUserId(null);
          }
        },
      },
    ]);
  };

  // ─── Give advance ─────────────────────────────────────────────────────────
  const submitAdvance = async () => {
    if (!advanceUser) { Alert.alert(T.selectUser.ta); return; }
    const amt = parseFloat(advanceAmount);
    if (!advanceAmount || isNaN(amt) || amt <= 0) {
      Alert.alert("சரிபார்ப்பு / Validation", T.validAmt.ta);
      return;
    }
    setSavingAdvance(true);
    try {
      await addDoc(collection(db, "advanceDetails"), {
        userId: advanceUser.id,
        userName: advanceUser.name,
        amount: amt,
        date: toDateString(new Date()),
        note: advanceNote.trim() || null,
        createdBy: profile?.name ?? "admin",
        createdAt: serverTimestamp(),
      });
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
      Alert.alert("✓", `${advanceUser.name} க்கு ₹${fmt(amt)} முன்பணம் கொடுக்கப்பட்டது`);
      setAdvanceModal(false);
      setAdvanceUser(null);
      setAdvanceAmount("");
      setAdvanceNote("");
      setAdvanceUserSearch("");
    } catch (err) {
      console.error(err);
      Alert.alert("பிழை / Error", T.errAdvance.ta);
    } finally {
      setSavingAdvance(false);
    }
  };

  // ─── Derived data ─────────────────────────────────────────────────────────
  const advanceSummary = useMemo(() => {
    const map: Record<string, { userName: string; total: number; records: AdvanceRecord[] }> = {};
    advanceRecords.forEach((r) => {
      if (!map[r.userId]) map[r.userId] = { userName: r.userName, total: 0, records: [] };
      map[r.userId].total += r.amount;
      map[r.userId].records.push(r);
    });
    return Object.entries(map).map(([userId, v]) => ({ userId, ...v }));
  }, [advanceRecords]);

  // Per-user salary summary for the Summary tab
  const userSummaries = useMemo(() => {
    return staffUsers.map((user) => {
      const userAtt = allAttendance.filter((a) => a.userId === user.id);
      const daysPresent = userAtt.filter((a) => a.status === "present").length;
      const daysAbsent = userAtt.filter((a) => a.status === "absent").length;
      const daysHalf = userAtt.filter((a) => a.status === "halfday").length;
      const perDay = user.perDaySalary ?? 0;
      const grossSalary = daysPresent * perDay + daysHalf * (perDay / 2);
      const totalAdvanceTaken = advanceRecords
        .filter((a) => a.userId === user.id)
        .reduce((s, a) => s + a.amount, 0);
      const netSalary = grossSalary - totalAdvanceTaken;
      const currentBalance = salaryMap[user.id]?.salary ?? 0;
      return {
        user,
        daysPresent,
        daysAbsent,
        daysHalf,
        grossSalary,
        totalAdvanceTaken,
        netSalary,
        currentBalance,
      };
    });
  }, [staffUsers, allAttendance, advanceRecords, salaryMap]);

  const changeDate = (days: number) => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + days);
    if (d > new Date()) return;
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
      {/* Date nav */}
      <View style={styles.dateNavRow}>
        <TouchableOpacity style={styles.dateNavBtn} onPress={() => changeDate(-1)}>
          <Text style={styles.dateNavArrow}>‹</Text>
        </TouchableOpacity>
        <View style={styles.dateCenterBlock}>
          <Text style={styles.dateDisplay}>{displayDate(selectedDate)}</Text>
          {isToday(selectedDate) && (
            <View style={styles.todayBadge}>
              <Text style={styles.todayBadgeText}>{T.today.ta} · {T.today.en}</Text>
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
            const count = staffUsers.filter((u) => attendanceMap[u.id]?.status === s).length;
            const m = STATUS_META[s];
            return (
              <View key={s} style={[styles.statChip, { backgroundColor: m.bg, borderColor: m.border }]}>
                <Text style={[styles.statChipCount, { color: m.text }]}>{count}</Text>
                <Text style={[styles.statChipLabel, { color: m.text }]}>{m.label.ta}</Text>
                <Text style={[styles.statChipSub, { color: m.text }]}>{m.label.en}</Text>
              </View>
            );
          })}
          <View style={[styles.statChip, { backgroundColor: "#f4f7ff", borderColor: "#c7d7f0" }]}>
            <Text style={[styles.statChipCount, { color: "#334155" }]}>
              {staffUsers.filter((u) => !attendanceMap[u.id]).length}
            </Text>
            <Text style={[styles.statChipLabel, { color: "#64748b" }]}>{T.unmarked.ta}</Text>
            <Text style={[styles.statChipSub, { color: "#94a3b8" }]}>{T.unmarked.en}</Text>
          </View>
        </View>
      )}

      {loadingAttendance ? (
        <ActivityIndicator color={BRAND} style={{ marginTop: 40 }} size="large" />
      ) : staffUsers.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>👥</Text>
          <Text style={styles.emptyText}>{T.noStaff.ta}</Text>
          <Text style={styles.emptyTextEn}>{T.noStaff.en}</Text>
        </View>
      ) : (
        staffUsers.map((user) => {
          const rec = attendanceMap[user.id];
          const isPast = !isToday(selectedDate);
          const isSaving = savingUserId === user.id;

          return (
            <View key={user.id} style={styles.attCard}>
              <View style={styles.attCardHeader}>
                <View style={styles.attAvatar}>
                  <Text style={styles.attAvatarText}>{(user.name ?? "?")[0].toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.attUserName}>{user.name}</Text>
                  <Text style={styles.attUserRole}>{user.role}</Text>
                  {user.perDaySalary != null && (
                    <Text style={styles.attUserSalary}>₹{fmt(user.perDaySalary)}/நாள்</Text>
                  )}
                </View>
                {rec ? (
                  <View
                    style={[
                      styles.currentStatusBadge,
                      { backgroundColor: STATUS_META[rec.status].bg, borderColor: STATUS_META[rec.status].border },
                    ]}
                  >
                    <Text style={{ fontSize: 13, marginRight: 3 }}>{STATUS_META[rec.status].icon}</Text>
                    <View>
                      <Text style={[styles.currentStatusText, { color: STATUS_META[rec.status].text }]}>
                        {STATUS_META[rec.status].label.ta}
                      </Text>
                      <Text style={{ fontSize: 9, color: STATUS_META[rec.status].text }}>
                        {STATUS_META[rec.status].label.en}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <View style={styles.unmarkedBadge}>
                    <Text style={styles.unmarkedText}>{T.unmarked.ta}</Text>
                    <Text style={{ fontSize: 9, color: "#94a3b8" }}>{T.unmarked.en}</Text>
                  </View>
                )}
              </View>

              {isSaving ? (
                <ActivityIndicator color={BRAND} style={{ marginTop: 10 }} />
              ) : isPast ? (
                <TouchableOpacity style={styles.editAttBtn} onPress={() => openEditAtt(user)}>
                  <Text style={styles.editAttBtnText}>✎ {T.editAtt.ta}</Text>
                  <Text style={{ fontSize: 10, color: BRAND_LIGHT }}>{T.editAtt.en}</Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.attBtnRow}>
                  {(["present", "halfday", "absent"] as AttendanceStatus[]).map((s) => {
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
                        <Text style={[styles.attStatusBtnIcon, { color: isActive ? "#fff" : m.text }]}>
                          {m.icon}
                        </Text>
                        <Text style={[styles.attStatusBtnText, { color: isActive ? "#fff" : m.text }]}>
                          {m.label.ta}
                        </Text>
                        <Text style={[styles.attStatusBtnEn, { color: isActive ? "rgba(255,255,255,0.75)" : m.text }]}>
                          {m.label.en}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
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
    const totalPending = Object.values(salaryMap).filter((r) => r.salary > 0).reduce((s, r) => s + r.salary, 0);
    return (
      <ScrollView style={styles.tabScroll} contentContainerStyle={{ paddingBottom: 32 }}>
        <View style={styles.salaryTotalCard}>
          <Text style={styles.salaryTotalLabel}>{T.totalPending.ta}</Text>
          <Text style={styles.salaryTotalLabelEn}>{T.totalPending.en}</Text>
          <Text style={styles.salaryTotalAmount}>₹{fmt(totalPending)}</Text>
          <Text style={styles.salaryTotalSub}>
            {T.staffPending(Object.values(salaryMap).filter((r) => r.salary > 0).length).ta}
          </Text>
        </View>

        {loadingSalary ? (
          <ActivityIndicator color={BRAND} style={{ marginTop: 40 }} size="large" />
        ) : staffUsers.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>💰</Text>
            <Text style={styles.emptyText}>{T.noStaffSalary.ta}</Text>
            <Text style={styles.emptyTextEn}>{T.noStaffSalary.en}</Text>
          </View>
        ) : (
          staffUsers.map((user) => {
            const rec = salaryMap[user.id];
            const amount = rec?.salary ?? 0;
            const isNegative = amount < 0;
            const isZero = amount === 0;
            const canPay = amount > 0;
            const isPaying = payingUserId === user.id;

            const payLabel = isNegative
              ? T.advanceExcess(fmt(Math.abs(amount))).ta
              : isZero
              ? T.noBalance.ta
              : `${T.paySalary.ta} ₹${fmt(amount)}`;

            return (
              <View key={user.id} style={styles.salaryCard}>
                <View style={styles.salaryCardTop}>
                  <View style={styles.attAvatar}>
                    <Text style={styles.attAvatarText}>{(user.name ?? "?")[0].toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.attUserName}>{user.name}</Text>
                    <Text style={styles.attUserRole}>{user.role}</Text>
                    {user.perDaySalary != null && (
                      <Text style={styles.attUserSalary}>
                        ₹{fmt(user.perDaySalary)}{T.perDay.ta}
                      </Text>
                    )}
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text
                      style={[
                        styles.salaryAmount,
                        isNegative ? { color: "#b91c1c" } : isZero ? { color: "#94a3b8" } : { color: "#15803d" },
                      ]}
                    >
                      ₹{fmt(amount)}
                    </Text>
                    {isNegative && (
                      <Text style={styles.salaryNegativeNote}>{T.advancePending.ta}</Text>
                    )}
                    {rec?.salaryPaid && (
                      <View style={styles.paidTag}>
                        <Text style={styles.paidTagText}>{T.lastPaid.ta}</Text>
                      </View>
                    )}
                  </View>
                </View>
                <TouchableOpacity
                  style={[styles.payBtn, !canPay && styles.payBtnDisabled]}
                  onPress={() => rec && paySalary(rec)}
                  disabled={!canPay || isPaying}
                >
                  {isPaying ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text style={[styles.payBtnText, !canPay && styles.payBtnTextDisabled]}>
                      {payLabel}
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
        <View style={[styles.salaryTotalCard, { backgroundColor: "#7c3aed" }]}>
          <Text style={[styles.salaryTotalLabel, { color: "#e9d5ff" }]}>{T.totalAdvance.ta}</Text>
          <Text style={[styles.salaryTotalLabelEn, { color: "#c4b5fd" }]}>{T.totalAdvance.en}</Text>
          <Text style={[styles.salaryTotalAmount, { color: "#fff" }]}>₹{fmt(totalAdvance)}</Text>
          <Text style={[styles.salaryTotalSub, { color: "#c4b5fd" }]}>
            {T.staffAdvance(advanceSummary.length).ta}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.giveAdvanceBtn}
          onPress={() => {
            setAdvanceUser(null); setAdvanceAmount(""); setAdvanceNote("");
            setAdvanceUserSearch(""); setAdvanceModal(true);
          }}
        >
          <Text style={styles.giveAdvanceBtnText}>{T.giveAdvance.ta}</Text>
          <Text style={{ color: "#d8b4fe", fontSize: 11 }}>{T.giveAdvance.en}</Text>
        </TouchableOpacity>

        {loadingAdvance ? (
          <ActivityIndicator color={BRAND} style={{ marginTop: 40 }} size="large" />
        ) : advanceSummary.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>💸</Text>
            <Text style={styles.emptyText}>{T.noAdvance.ta}</Text>
            <Text style={styles.emptyTextEn}>{T.noAdvance.en}</Text>
          </View>
        ) : (
          advanceSummary.map((entry) => (
            <View key={entry.userId} style={styles.advanceCard}>
              <View style={styles.advanceCardHeader}>
                <View style={styles.attAvatar}>
                  <Text style={styles.attAvatarText}>{(entry.userName ?? "?")[0].toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.attUserName}>{entry.userName}</Text>
                  <Text style={styles.attUserRole}>{T.transactions(entry.records.length).ta}</Text>
                </View>
                <Text style={styles.advanceTotalAmount}>₹{fmt(entry.total)}</Text>
              </View>
              {entry.records.map((r) => (
                <View key={r.id} style={styles.advanceEntry}>
                  <Text style={styles.advanceEntryDate}>📅 {displayDate(r.date)}</Text>
                  <Text style={styles.advanceEntryAmount}>₹{fmt(r.amount)}</Text>
                  {r.note ? <Text style={styles.advanceEntryNote}>💬 {r.note}</Text> : null}
                  <Text style={styles.advanceEntryBy}>by {r.createdBy}</Text>
                </View>
              ))}
            </View>
          ))
        )}
      </ScrollView>
    );
  };

  // ─── Render Summary Tab ───────────────────────────────────────────────────
  const renderSummaryTab = () => {
    const isLoading = loadingSummary || loadingSalary || loadingAdvance;

    return (
      <ScrollView style={styles.tabScroll} contentContainerStyle={{ paddingBottom: 32 }}>
        {/* Summary header card */}
        <View style={[styles.salaryTotalCard, { backgroundColor: "#0f4c2e" }]}>
          <Text style={[styles.salaryTotalLabel, { color: "#86efac" }]}>{T.summaryTitle.ta}</Text>
          <Text style={[styles.salaryTotalLabelEn, { color: "#4ade80" }]}>{T.summaryTitle.en}</Text>
          <Text style={[styles.salaryTotalAmount, { color: "#fff", fontSize: 20, marginTop: 6 }]}>
            {staffUsers.length} பணியாளர்கள்
          </Text>
        </View>

        {isLoading ? (
          <ActivityIndicator color={BRAND} style={{ marginTop: 40 }} size="large" />
        ) : userSummaries.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>📊</Text>
            <Text style={styles.emptyText}>{T.noSummary.ta}</Text>
            <Text style={styles.emptyTextEn}>{T.noSummary.en}</Text>
          </View>
        ) : (
          userSummaries.map(({ user, daysPresent, daysAbsent, daysHalf, grossSalary, totalAdvanceTaken, netSalary, currentBalance }) => {
            const isExpanded = summaryExpanded === user.id;
            const isNegative = netSalary < 0;

            return (
              <TouchableOpacity
                key={user.id}
                style={styles.summaryCard}
                onPress={() => setSummaryExpanded(isExpanded ? null : user.id)}
                activeOpacity={0.85}
              >
                {/* Top row */}
                <View style={styles.summaryCardHeader}>
                  <View style={styles.attAvatar}>
                    <Text style={styles.attAvatarText}>{(user.name ?? "?")[0].toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.attUserName}>{user.name}</Text>
                    <Text style={styles.attUserRole}>{user.role}</Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={[styles.summaryNetAmount, { color: isNegative ? "#b91c1c" : "#15803d" }]}>
                      ₹{fmt(netSalary)}
                    </Text>
                    <Text style={{ fontSize: 9, color: "#94a3b8" }}>{T.netSalary.en}</Text>
                    <Text style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>{isExpanded ? "▲" : "▼"}</Text>
                  </View>
                </View>

                {/* Quick attendance pills */}
                <View style={styles.summaryPillRow}>
                  <View style={[styles.summaryPill, { backgroundColor: "#f0fdf4", borderColor: "#86efac" }]}>
                    <Text style={[styles.summaryPillCount, { color: "#15803d" }]}>{daysPresent}</Text>
                    <Text style={[styles.summaryPillLabel, { color: "#15803d" }]}>உள்ளார்</Text>
                  </View>
                  <View style={[styles.summaryPill, { backgroundColor: "#fefce8", borderColor: "#fde047" }]}>
                    <Text style={[styles.summaryPillCount, { color: "#a16207" }]}>{daysHalf}</Text>
                    <Text style={[styles.summaryPillLabel, { color: "#a16207" }]}>அரை நாள்</Text>
                  </View>
                  <View style={[styles.summaryPill, { backgroundColor: "#fef2f2", borderColor: "#fca5a5" }]}>
                    <Text style={[styles.summaryPillCount, { color: "#b91c1c" }]}>{daysAbsent}</Text>
                    <Text style={[styles.summaryPillLabel, { color: "#b91c1c" }]}>இல்லார்</Text>
                  </View>
                  {totalAdvanceTaken > 0 && (
                    <View style={[styles.summaryPill, { backgroundColor: "#faf5ff", borderColor: "#ede9fe" }]}>
                      <Text style={[styles.summaryPillCount, { color: "#7c3aed", fontSize: 12 }]}>
                        ₹{fmt(totalAdvanceTaken)}
                      </Text>
                      <Text style={[styles.summaryPillLabel, { color: "#7c3aed" }]}>முன்பணம்</Text>
                    </View>
                  )}
                </View>

                {/* Expanded detail */}
                {isExpanded && (
                  <View style={styles.summaryDetail}>
                    <View style={styles.summaryDivider} />

                    {/* Attendance breakdown */}
                    <Text style={styles.summarySection}>📅 வருகை விவரம் · Attendance Breakdown</Text>
                    <View style={styles.summaryRow}>
                      <View style={styles.summaryRowLeft}>
                        <Text style={styles.summaryRowIcon}>✓</Text>
                        <View>
                          <Text style={styles.summaryRowLabel}>{T.daysPresent.ta}</Text>
                          <Text style={styles.summaryRowLabelEn}>{T.daysPresent.en}</Text>
                        </View>
                      </View>
                      <Text style={[styles.summaryRowValue, { color: "#15803d" }]}>
                        {daysPresent} நாட்கள்
                      </Text>
                    </View>
                    <View style={styles.summaryRow}>
                      <View style={styles.summaryRowLeft}>
                        <Text style={styles.summaryRowIcon}>◑</Text>
                        <View>
                          <Text style={styles.summaryRowLabel}>{T.daysHalf.ta}</Text>
                          <Text style={styles.summaryRowLabelEn}>{T.daysHalf.en}</Text>
                        </View>
                      </View>
                      <Text style={[styles.summaryRowValue, { color: "#a16207" }]}>
                        {daysHalf} நாட்கள்
                      </Text>
                    </View>
                    <View style={styles.summaryRow}>
                      <View style={styles.summaryRowLeft}>
                        <Text style={styles.summaryRowIcon}>✕</Text>
                        <View>
                          <Text style={styles.summaryRowLabel}>{T.daysAbsent.ta}</Text>
                          <Text style={styles.summaryRowLabelEn}>{T.daysAbsent.en}</Text>
                        </View>
                      </View>
                      <Text style={[styles.summaryRowValue, { color: "#b91c1c" }]}>
                        {daysAbsent} நாட்கள்
                      </Text>
                    </View>

                    <View style={styles.summaryDivider} />

                    {/* Salary breakdown */}
                    <Text style={styles.summarySection}>💰 சம்பள விவரம் · Salary Breakdown</Text>
                    {user.perDaySalary != null && (
                      <View style={styles.summaryRow}>
                        <Text style={styles.summaryRowLabel}>நாள் விகிதம் · Per Day Rate</Text>
                        <Text style={styles.summaryRowValue}>₹{fmt(user.perDaySalary)}</Text>
                      </View>
                    )}
                    <View style={styles.summaryRow}>
                      <View>
                        <Text style={styles.summaryRowLabel}>{T.grossSalary.ta}</Text>
                        <Text style={styles.summaryRowLabelEn}>{T.grossSalary.en}</Text>
                      </View>
                      <Text style={[styles.summaryRowValue, { color: "#15803d", fontWeight: "800" }]}>
                        ₹{fmt(grossSalary)}
                      </Text>
                    </View>
                    {totalAdvanceTaken > 0 && (
                      <View style={styles.summaryRow}>
                        <View>
                          <Text style={styles.summaryRowLabel}>( − ) {T.totalAdvanceTaken.ta}</Text>
                          <Text style={styles.summaryRowLabelEn}>{T.totalAdvanceTaken.en}</Text>
                        </View>
                        <Text style={[styles.summaryRowValue, { color: "#7c3aed" }]}>
                          − ₹{fmt(totalAdvanceTaken)}
                        </Text>
                      </View>
                    )}

                    {/* Net salary highlighted */}
                    <View style={[styles.summaryNetRow, { backgroundColor: isNegative ? "#fef2f2" : "#f0fdf4", borderColor: isNegative ? "#fca5a5" : "#86efac" }]}>
                      <View>
                        <Text style={[styles.summaryNetLabel, { color: isNegative ? "#b91c1c" : "#15803d" }]}>
                          {T.netSalary.ta}
                        </Text>
                        <Text style={{ fontSize: 10, color: isNegative ? "#b91c1c" : "#15803d" }}>
                          {T.netSalary.en}
                        </Text>
                      </View>
                      <Text style={[styles.summaryNetBigAmount, { color: isNegative ? "#b91c1c" : "#15803d" }]}>
                        ₹{fmt(netSalary)}
                      </Text>
                    </View>

                    {/* Ledger balance note */}
                    <View style={styles.summaryBalanceNote}>
                      <Text style={styles.summaryBalanceNoteText}>
                        📒 தற்போதைய இருப்பு (Firestore): ₹{fmt(currentBalance)}
                      </Text>
                    </View>
                  </View>
                )}
              </TouchableOpacity>
            );
          })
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
          <Text style={styles.headerTitle}>{T.headerTitle.ta}</Text>
          <Text style={styles.headerTitleEn}>{T.headerTitle.en}</Text>
          <Text style={styles.headerSub}>{T.staffCount(staffUsers.length).ta}</Text>
        </View>
      </View>

      {/* Tabs */}
      <View style={styles.tabBar}>
        {(
          [
            { key: "attendance", ta: "📋 வருகை", en: "Attendance" },
            { key: "salary", ta: "💰 சம்பளம்", en: "Salary" },
            { key: "advance", ta: "💸 முன்பணம்", en: "Advance" },
            { key: "summary", ta: "📊 சுருக்கம்", en: "Summary" },
          ] as { key: TabType; ta: string; en: string }[]
        ).map((tab) => (
          <TouchableOpacity
            key={tab.key}
            style={[styles.tabItem, activeTab === tab.key && styles.tabItemActive]}
            onPress={() => setActiveTab(tab.key)}
          >
            <Text style={[styles.tabItemText, activeTab === tab.key && styles.tabItemTextActive]}>
              {tab.ta}
            </Text>
            <Text style={[styles.tabItemSubText, activeTab === tab.key && { color: BRAND }]}>
              {tab.en}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {activeTab === "attendance" && renderAttendanceTab()}
      {activeTab === "salary" && renderSalaryTab()}
      {activeTab === "advance" && renderAdvanceTab()}
      {activeTab === "summary" && renderSummaryTab()}

      {/* Edit Attendance Modal */}
      <Modal visible={editAttModal} transparent animationType="slide" onRequestClose={() => setEditAttModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalTitle}>{T.editAttendance.ta}</Text>
                <Text style={styles.modalTitleEn}>{T.editAttendance.en}</Text>
                <Text style={styles.modalSub}>
                  {editAttUser?.name} · {displayDate(selectedDate)}
                </Text>
              </View>
              <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setEditAttModal(false)}>
                <Text style={{ fontWeight: "700", color: "#555" }}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>{T.selectStatus.ta}</Text>
            <Text style={styles.fieldLabelEn}>{T.selectStatus.en}</Text>
            <View style={{ gap: 10, marginBottom: 20, marginTop: 8 }}>
              {(["present", "halfday", "absent"] as AttendanceStatus[]).map((s) => {
                const m = STATUS_META[s];
                const active = editAttStatus === s;
                return (
                  <TouchableOpacity
                    key={s}
                    style={[
                      styles.editStatusOption,
                      active ? { backgroundColor: m.text, borderColor: m.text } : { backgroundColor: m.bg, borderColor: m.border },
                    ]}
                    onPress={() => setEditAttStatus(s)}
                  >
                    <Text style={[styles.editStatusOptionText, { color: active ? "#fff" : m.text }]}>
                      {m.icon}  {m.label.ta}
                    </Text>
                    <Text style={{ fontSize: 11, color: active ? "rgba(255,255,255,0.75)" : m.text }}>
                      {m.label.en}
                      {s === "halfday" && editAttUser?.perDaySalary
                        ? `  (₹${fmt(editAttUser.perDaySalary / 2)})`
                        : s === "present" && editAttUser?.perDaySalary
                        ? `  (₹${fmt(editAttUser.perDaySalary)})`
                        : ""}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditAttModal(false)} disabled={savingEdit}>
                <Text style={styles.cancelBtnText}>{T.cancel.ta}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.confirmBtn, savingEdit && { opacity: 0.7 }]} onPress={confirmEditAtt} disabled={savingEdit}>
                {savingEdit ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.confirmBtnText}>{T.saveChanges.ta}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Give Advance Modal */}
      <Modal visible={advanceModal} transparent animationType="slide" onRequestClose={() => setAdvanceModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.modalHeaderRow}>
                <View>
                  <Text style={styles.modalTitle}>{T.giveAdvance.ta}</Text>
                  <Text style={styles.modalTitleEn}>{T.giveAdvance.en}</Text>
                  <Text style={styles.modalSub}>சம்பள இருப்பில் இருந்து கழிக்கப்படும்</Text>
                </View>
                <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setAdvanceModal(false)}>
                  <Text style={{ fontWeight: "700", color: "#555" }}>✕</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel}>{T.selectStaff.ta}</Text>
              <Text style={styles.fieldLabelEn}>{T.selectStaff.en}</Text>
              <View style={styles.searchRow}>
                <Text style={{ fontSize: 14, marginRight: 6 }}>🔍</Text>
                <TextInput
                  value={advanceUserSearch}
                  onChangeText={setAdvanceUserSearch}
                  placeholder={T.searchStaff.ta}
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
                      style={[styles.advanceUserItem, isSelected && styles.advanceUserItemSelected]}
                      onPress={() => setAdvanceUser(u)}
                    >
                      <View style={styles.attAvatar}>
                        <Text style={[styles.attAvatarText, { fontSize: 14 }]}>{u.name[0].toUpperCase()}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.attUserName, isSelected && { color: "#fff" }]}>{u.name}</Text>
                        <Text style={[styles.attUserRole, isSelected && { color: "#c7d7ff" }]}>
                          {T.currentBalance.ta}: ₹{fmt(currentSalary)}
                        </Text>
                      </View>
                      {isSelected && <Text style={{ color: "#fff", fontSize: 16 }}>✓</Text>}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.fieldLabel}>{T.advanceAmount.ta} <Text style={{ color: "#b22222" }}>*</Text></Text>
              <Text style={styles.fieldLabelEn}>{T.advanceAmount.en}</Text>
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

              <Text style={styles.fieldLabel}>{T.noteOptional.ta}</Text>
              <Text style={styles.fieldLabelEn}>{T.noteOptional.en}</Text>
              <TextInput
                value={advanceNote}
                onChangeText={setAdvanceNote}
                placeholder={T.reasonPlaceholder.ta}
                placeholderTextColor="#aaa"
                style={styles.noteInput}
                multiline
              />

              {advanceUser && advanceAmount && !isNaN(parseFloat(advanceAmount)) &&
                (() => {
                  const current = salaryMap[advanceUser.id]?.salary ?? 0;
                  const remaining = current - parseFloat(advanceAmount);
                  if (remaining < 0) {
                    const warn = T.negativeWarning(fmt(remaining));
                    return (
                      <View style={styles.negativeWarning}>
                        <Text style={styles.negativeWarningText}>{warn.ta}</Text>
                        <Text style={[styles.negativeWarningText, { fontSize: 10, marginTop: 2 }]}>{warn.en}</Text>
                      </View>
                    );
                  }
                  return null;
                })()
              }

              <View style={styles.modalBtnRow}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => setAdvanceModal(false)} disabled={savingAdvance}>
                  <Text style={styles.cancelBtnText}>{T.cancel.ta}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.confirmBtn, { backgroundColor: "#7c3aed" }, savingAdvance && { opacity: 0.7 }]}
                  onPress={submitAdvance}
                  disabled={savingAdvance}
                >
                  {savingAdvance ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text style={styles.confirmBtnText}>{T.giveAdvanceConfirm.ta}</Text>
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
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f0f4ff" },

  header: {
    backgroundColor: BRAND,
    paddingTop: Platform.OS === "android" ? 16 : 52,
    paddingBottom: 16,
    paddingHorizontal: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  headerTitle: { color: "#fff", fontSize: 20, fontWeight: "800", letterSpacing: 0.3 },
  headerTitleEn: { color: "#8fa9e0", fontSize: 11, marginTop: 1 },
  headerSub: { color: "#8fa9e0", fontSize: 12, marginTop: 3 },

  tabBar: {
    flexDirection: "row",
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    elevation: 2,
  },
  tabItem: {
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },
  tabItemActive: { borderBottomColor: BRAND },
  tabItemText: { fontSize: 11, fontWeight: "700", color: "#94a3b8" },
  tabItemTextActive: { color: BRAND, fontWeight: "800" },
  tabItemSubText: { fontSize: 9, color: "#cbd5e1", marginTop: 1 },

  tabScroll: { flex: 1 },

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
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: "#eef2ff", alignItems: "center", justifyContent: "center",
  },
  dateNavBtnDisabled: { backgroundColor: "#f8faff" },
  dateNavArrow: { fontSize: 22, color: BRAND, fontWeight: "700" },
  dateCenterBlock: { alignItems: "center" },
  dateDisplay: { fontSize: 17, fontWeight: "800", color: BRAND },
  todayBadge: {
    backgroundColor: "#dbeafe", borderRadius: 6,
    paddingHorizontal: 8, paddingVertical: 2, marginTop: 3,
  },
  todayBadgeText: { color: "#1e40af", fontSize: 10, fontWeight: "800" },

  statsStrip: { flexDirection: "row", gap: 8, marginHorizontal: 16, marginBottom: 10 },
  statChip: { flex: 1, borderWidth: 1, borderRadius: 10, paddingVertical: 7, alignItems: "center" },
  statChipCount: { fontSize: 17, fontWeight: "800" },
  statChipLabel: { fontSize: 9, fontWeight: "700", marginTop: 1 },
  statChipSub: { fontSize: 8, fontWeight: "400", opacity: 0.75 },

  attCard: {
    backgroundColor: "#fff", marginHorizontal: 16, marginBottom: 10,
    borderRadius: 16, padding: 14, elevation: 2,
    shadowColor: BRAND, shadowOpacity: 0.07, shadowOffset: { width: 0, height: 2 }, shadowRadius: 6,
  },
  attCardHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  attAvatar: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: "#dce7ff", alignItems: "center", justifyContent: "center",
  },
  attAvatarText: { color: BRAND, fontWeight: "800", fontSize: 16 },
  attUserName: { color: BRAND, fontWeight: "700", fontSize: 14 },
  attUserRole: { color: "#8fa3c8", fontSize: 12, marginTop: 1 },
  attUserSalary: { color: "#15803d", fontSize: 11, fontWeight: "600", marginTop: 1 },

  currentStatusBadge: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 8, paddingVertical: 5, borderRadius: 10, borderWidth: 1,
  },
  currentStatusText: { fontSize: 11, fontWeight: "700" },
  unmarkedBadge: {
    backgroundColor: "#f1f5f9", paddingHorizontal: 8, paddingVertical: 5,
    borderRadius: 10, borderWidth: 1, borderColor: "#e2e8f0", alignItems: "center",
  },
  unmarkedText: { color: "#94a3b8", fontSize: 11, fontWeight: "600" },

  attBtnRow: { flexDirection: "row", gap: 6 },
  attStatusBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, borderWidth: 1.5, alignItems: "center" },
  attStatusBtnIcon: { fontSize: 14, fontWeight: "800" },
  attStatusBtnText: { fontSize: 11, fontWeight: "700" },
  attStatusBtnEn: { fontSize: 9, fontWeight: "400" },

  editAttBtn: {
    backgroundColor: "#eef2ff", borderRadius: 10, paddingVertical: 9,
    alignItems: "center", borderWidth: 1, borderColor: "#c7d7f0",
  },
  editAttBtnText: { color: BRAND, fontWeight: "700", fontSize: 13 },

  salaryTotalCard: { backgroundColor: BRAND, margin: 16, borderRadius: 16, padding: 18 },
  salaryTotalLabel: { color: "#8fa9e0", fontSize: 12, fontWeight: "700" },
  salaryTotalLabelEn: { color: "#8fa9e0", fontSize: 10, marginTop: 1 },
  salaryTotalAmount: { color: "#fff", fontSize: 32, fontWeight: "800", marginTop: 6 },
  salaryTotalSub: { color: "#8fa9e0", fontSize: 12, marginTop: 4 },

  salaryCard: {
    backgroundColor: "#fff", marginHorizontal: 16, marginBottom: 10,
    borderRadius: 16, padding: 14, elevation: 2,
    shadowColor: BRAND, shadowOpacity: 0.07, shadowOffset: { width: 0, height: 2 }, shadowRadius: 6,
  },
  salaryCardTop: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  salaryAmount: { fontSize: 18, fontWeight: "800" },
  salaryNegativeNote: { color: "#b91c1c", fontSize: 10, marginTop: 2 },
  paidTag: { backgroundColor: "#f0fdf4", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, marginTop: 3 },
  paidTagText: { color: "#15803d", fontSize: 10, fontWeight: "600" },
  payBtn: { backgroundColor: "#15803d", borderRadius: 10, paddingVertical: 11, alignItems: "center" },
  payBtnDisabled: { backgroundColor: "#e2e8f0" },
  payBtnText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  payBtnTextDisabled: { color: "#94a3b8" },

  giveAdvanceBtn: {
    backgroundColor: "#7c3aed", marginHorizontal: 16, marginBottom: 14,
    borderRadius: 14, paddingVertical: 13, alignItems: "center",
  },
  giveAdvanceBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },

  advanceCard: {
    backgroundColor: "#fff", marginHorizontal: 16, marginBottom: 10,
    borderRadius: 16, padding: 14, elevation: 2,
    shadowColor: "#7c3aed", shadowOpacity: 0.07, shadowOffset: { width: 0, height: 2 }, shadowRadius: 6,
  },
  advanceCardHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  advanceTotalAmount: { fontSize: 17, fontWeight: "800", color: "#7c3aed" },
  advanceEntry: {
    backgroundColor: "#faf5ff", borderRadius: 10, padding: 10, marginBottom: 6,
    borderWidth: 1, borderColor: "#ede9fe",
  },
  advanceEntryDate: { color: "#64748b", fontSize: 11 },
  advanceEntryAmount: { color: "#7c3aed", fontWeight: "800", fontSize: 15, marginTop: 2 },
  advanceEntryNote: { color: "#475569", fontSize: 11, marginTop: 2 },
  advanceEntryBy: { color: "#94a3b8", fontSize: 10, marginTop: 3 },

  // Summary tab
  summaryCard: {
    backgroundColor: "#fff", marginHorizontal: 16, marginBottom: 10,
    borderRadius: 16, padding: 14, elevation: 2,
    shadowColor: BRAND, shadowOpacity: 0.07, shadowOffset: { width: 0, height: 2 }, shadowRadius: 6,
  },
  summaryCardHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  summaryNetAmount: { fontSize: 18, fontWeight: "800" },
  summaryPillRow: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  summaryPill: {
    borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6,
    alignItems: "center", minWidth: 60,
  },
  summaryPillCount: { fontSize: 15, fontWeight: "800" },
  summaryPillLabel: { fontSize: 9, fontWeight: "700", marginTop: 1 },

  summaryDetail: { marginTop: 12 },
  summaryDivider: { height: 1, backgroundColor: "#e8eef8", marginVertical: 10 },
  summarySection: { fontSize: 12, fontWeight: "700", color: BRAND, marginBottom: 8 },
  summaryRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    marginBottom: 8, paddingHorizontal: 2,
  },
  summaryRowLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  summaryRowIcon: { fontSize: 14, width: 20, textAlign: "center" },
  summaryRowLabel: { fontSize: 13, fontWeight: "600", color: "#334155" },
  summaryRowLabelEn: { fontSize: 10, color: "#94a3b8" },
  summaryRowValue: { fontSize: 14, fontWeight: "700", color: "#334155" },

  summaryNetRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    borderWidth: 1.5, borderRadius: 12, padding: 12, marginTop: 4,
  },
  summaryNetLabel: { fontSize: 14, fontWeight: "800" },
  summaryNetBigAmount: { fontSize: 22, fontWeight: "800" },

  summaryBalanceNote: {
    backgroundColor: "#f4f7ff", borderRadius: 8, padding: 8, marginTop: 8,
    borderWidth: 1, borderColor: "#dce7ff",
  },
  summaryBalanceNoteText: { fontSize: 11, color: "#475569" },

  emptyState: { alignItems: "center", paddingTop: 60 },
  emptyIcon: { fontSize: 44, marginBottom: 10 },
  emptyText: { color: "#334155", fontSize: 15, fontWeight: "600" },
  emptyTextEn: { color: "#8fa3c8", fontSize: 12, marginTop: 2 },

  modalOverlay: { flex: 1, backgroundColor: "rgba(0,10,30,0.5)", justifyContent: "flex-end" },
  modalBox: {
    backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: 20, maxHeight: "90%",
  },
  modalHeaderRow: {
    flexDirection: "row", justifyContent: "space-between",
    alignItems: "flex-start", marginBottom: 16,
  },
  modalTitle: { fontSize: 18, fontWeight: "800", color: BRAND },
  modalTitleEn: { fontSize: 11, color: "#94a3b8", marginTop: 1 },
  modalSub: { color: "#8fa3c8", fontSize: 12, marginTop: 3 },
  modalCloseBtn: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: "#eef2ff", alignItems: "center", justifyContent: "center",
  },

  fieldLabel: { color: BRAND, fontSize: 13, fontWeight: "700", marginBottom: 2, marginTop: 6 },
  fieldLabelEn: { color: "#94a3b8", fontSize: 10, marginBottom: 6 },

  editStatusOption: { borderWidth: 1.5, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 16, alignItems: "center" },
  editStatusOptionText: { fontWeight: "700", fontSize: 14 },

  searchRow: {
    flexDirection: "row", alignItems: "center", backgroundColor: "#f4f7ff",
    borderRadius: 10, paddingHorizontal: 10, marginBottom: 6,
    borderWidth: 1, borderColor: "#dce7ff",
  },
  searchInput: { flex: 1, paddingVertical: 9, color: BRAND, fontSize: 14 },

  advanceUserItem: {
    flexDirection: "row", alignItems: "center", gap: 8, padding: 9,
    backgroundColor: "#f4f7ff", borderRadius: 10, marginBottom: 5,
    borderWidth: 1, borderColor: "#e4eaff",
  },
  advanceUserItemSelected: { backgroundColor: BRAND, borderColor: BRAND },

  amountInputWrapper: {
    flexDirection: "row", alignItems: "center", borderWidth: 2,
    borderColor: BRAND, borderRadius: 12, backgroundColor: "#f8faff",
    paddingHorizontal: 14, marginBottom: 6,
  },
  rupeeSymbol: { color: BRAND, fontSize: 20, fontWeight: "800", marginRight: 6 },
  amountInput: { flex: 1, fontSize: 24, fontWeight: "800", color: BRAND, paddingVertical: 12 },

  noteInput: {
    borderWidth: 1.5, borderColor: "#dce7ff", padding: 11, borderRadius: 10,
    marginBottom: 10, color: BRAND, fontSize: 14, backgroundColor: "#f8faff", minHeight: 60,
  },

  negativeWarning: {
    backgroundColor: "#fef2f2", borderRadius: 10, padding: 10, marginBottom: 10,
    borderWidth: 1, borderColor: "#fca5a5",
  },
  negativeWarningText: { color: "#b91c1c", fontSize: 12, lineHeight: 18 },

  modalBtnRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  cancelBtn: { flex: 1, backgroundColor: "#eef2ff", borderRadius: 12, paddingVertical: 13, alignItems: "center" },
  cancelBtnText: { color: "#5a73a8", fontWeight: "700", fontSize: 14 },
  confirmBtn: { flex: 2, backgroundColor: BRAND, borderRadius: 12, paddingVertical: 13, alignItems: "center" },
  confirmBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
});
