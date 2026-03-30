// src/screens/ManageReportScreen.tsx
import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Platform,
  StatusBar,
  Modal,
  Share,
  Alert,
} from "react-native";
import {
  getFirestore,
  collection,
  query,
  where,
  getDocs,
} from "@react-native-firebase/firestore";

// ─── Types ───────────────────────────────────────────────────────────────────
type LoanType = "daily" | "weekly" | "monthly";

interface DueRecord {
  id: string;
  loanId: string;
  consumerId: string;
  consumerName: string;
  amount: number;
  paid: boolean;
  loanType: LoanType;
  dueDate: Date | null;
}

interface UserLoanSummary {
  consumerId: string;
  consumerName: string;
  mobile: string;
  loanType: LoanType;
  loanAmount: number;
  dueAmount: number;
  paidDueCount: number;
  pendingDueCount: number;
  totalPaidAmount: number;
  totalPendingAmount: number;
}

interface ReportData {
  date: Date;
  daily: { paid: DueRecord[]; unpaid: DueRecord[] };
  weekly: { paid: DueRecord[]; unpaid: DueRecord[] };
  monthly: { paid: DueRecord[]; unpaid: DueRecord[] };
  totalExpected: number;
  totalCollected: number;
  totalPending: number;
  collectionRate: number;
  defaulters: { name: string; unpaidCount: number; unpaidAmount: number }[];
  payers: { name: string; amount: number; loanType: string }[];
  userSummaries: {
    daily: UserLoanSummary[];
    weekly: UserLoanSummary[];
    monthly: UserLoanSummary[];
  };
}

// ─── Constants ───────────────────────────────────────────────────────────────
const BRAND = "#001f5b";

// ─── Helpers ─────────────────────────────────────────────────────────────────
const isSameDay = (a: Date, b: Date) =>
  a.getDate() === b.getDate() &&
  a.getMonth() === b.getMonth() &&
  a.getFullYear() === b.getFullYear();

const formatDisplay = (d: Date) => {
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

const formatFull = (d: Date) =>
  d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

const toDate = (raw: any): Date | null => {
  if (!raw) return null;
  if (raw?.toDate) return raw.toDate();
  if (raw?.seconds) return new Date(raw.seconds * 1000);
  if (raw instanceof Date) return raw;
  if (typeof raw === "string") return new Date(raw);
  return null;
};

const getAmount = (data: any): number => {
  const raw = data?.amount ?? data?.dueAmount ?? data?.due_amount ?? 0;
  const n = Number(raw);
  return isFinite(n) ? n : 0;
};

const csvCell = (val: string | number): string => {
  const str = String(val);
  return str.includes(",") || str.includes('"') || str.includes("\n")
    ? `"${str.replace(/"/g, '""')}"` : str;
};

const buildCSV = (headers: string[], rows: (string | number)[][]): string =>
  [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\n");

const shareCSV = async (csv: string, title: string) => {
  try {
    await Share.share({ message: csv, title });
  } catch (err) {
    Alert.alert("Export failed", String(err));
  }
};

// ─── MiniBar ─────────────────────────────────────────────────────────────────
function MiniBar({ paid, total, color }: { paid: number; total: number; color: string }) {
  const pct = total > 0 ? (paid / total) * 100 : 0;
  return (
    <View style={{ height: 8, backgroundColor: "#eef2ff", borderRadius: 4, overflow: "hidden", marginTop: 6 }}>
      <View style={{ width: `${pct}%` as any, height: 8, backgroundColor: color, borderRadius: 4 }} />
    </View>
  );
}

// ─── Calendar ────────────────────────────────────────────────────────────────
function CalendarModal({ visible, current, onSelect, onClose }: {
  visible: boolean; current: Date; onSelect: (d: Date) => void; onClose: () => void;
}) {
  const [viewing, setViewing] = useState(new Date(current.getFullYear(), current.getMonth(), 1));
  const today = new Date();
  const year = viewing.getFullYear();
  const month = viewing.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const DAYS = ["Su","Mo","Tu","We","Th","Fr","Sa"];
  const cells: (number | null)[] = [...Array(firstDay).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={cal.overlay}>
        <View style={cal.box}>
          <View style={cal.navRow}>
            <TouchableOpacity style={cal.navBtn} onPress={() => setViewing(new Date(year, month - 1, 1))}>
              <Text style={cal.navArrow}>‹</Text>
            </TouchableOpacity>
            <Text style={cal.monthLabel}>{MONTHS[month]} {year}</Text>
            <TouchableOpacity style={cal.navBtn} onPress={() => setViewing(new Date(year, month + 1, 1))}>
              <Text style={cal.navArrow}>›</Text>
            </TouchableOpacity>
          </View>
          <View style={cal.weekRow}>{DAYS.map((d) => <Text key={d} style={cal.weekDay}>{d}</Text>)}</View>
          <View style={cal.grid}>
            {cells.map((day, i) => {
              if (!day) return <View key={`e-${i}`} style={cal.cell} />;
              const cellDate = new Date(year, month, day);
              const isT = isSameDay(cellDate, today);
              const isSel = isSameDay(cellDate, current);
              const isFuture = cellDate > today;
              return (
                <TouchableOpacity key={day} style={[cal.cell, isT && cal.todayCell, isSel && cal.selectedCell, isFuture && cal.futureCell]}
                  onPress={() => { if (!isFuture) { onSelect(cellDate); onClose(); } }} disabled={isFuture}>
                  <Text style={[cal.cellText, isT && cal.todayCellText, isSel && cal.selectedCellText, isFuture && cal.futureCellText]}>{day}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TouchableOpacity style={cal.closeBtn} onPress={onClose}>
            <Text style={cal.closeBtnText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

// ─── Export Buttons ───────────────────────────────────────────────────────────
const CSV_HEADERS = [
  "User Name", "Mobile No", "Finance Type", "Finance Amount (Rs)",
  "Due Amount (Rs)", "Total Paid Amount (Rs)", "Total Pending Amount (Rs)",
  "Paid Due Count", "Pending Due Count",
];

const toCSVRow = (u: UserLoanSummary): (string | number)[] => [
  u.consumerName, u.mobile || "N/A", u.loanType,
  u.loanAmount, u.dueAmount, u.totalPaidAmount, u.totalPendingAmount,
  u.paidDueCount, u.pendingDueCount,
];

function ExportButtons({ summaries, loanType, dateLabel }: {
  summaries: UserLoanSummary[]; loanType: LoanType; dateLabel: string;
}) {
  const label = loanType.charAt(0).toUpperCase() + loanType.slice(1);
  const color = loanType === "daily" ? "#2e7d32" : loanType === "weekly" ? "#1565c0" : "#e65100";
  const bgColor = loanType === "daily" ? "#e8f5e9" : loanType === "weekly" ? "#e3f2fd" : "#fff3e0";
  const icon = loanType === "daily" ? "📅" : loanType === "weekly" ? "📆" : "🗓️";
  const pendingCount = summaries.filter((u) => u.pendingDueCount > 0).length;

  const exportAll = () => {
    if (summaries.length === 0) { Alert.alert("No Data", `No ${label} finance data to export.`); return; }
    const csv = buildCSV(CSV_HEADERS, summaries.map(toCSVRow));
    shareCSV(csv, `${label} Finance Report — ${dateLabel}`);
  };

  const exportPending = () => {
    const pending = summaries.filter((u) => u.pendingDueCount > 0);
    if (pending.length === 0) { Alert.alert("No Pending", `All ${label} dues are cleared!`); return; }
    const csv = buildCSV(CSV_HEADERS, pending.map(toCSVRow));
    shareCSV(csv, `${label} Pending Dues — ${dateLabel}`);
  };

  return (
    <View style={[eb.container, { borderColor: color + "50" }]}>
      {/* Header */}
      <View style={[eb.header, { backgroundColor: bgColor }]}>
        <Text style={{ fontSize: 18 }}>{icon}</Text>
        <Text style={[eb.headerText, { color }]}>{label} Finance</Text>
        <View style={{ alignItems: "flex-end" }}>
          <View style={[eb.badge, { backgroundColor: color }]}>
            <Text style={eb.badgeText}>{summaries.length} users</Text>
          </View>
          {pendingCount > 0 && (
            <Text style={eb.pendingNote}>{pendingCount} with pending</Text>
          )}
        </View>
      </View>

      {/* Buttons */}
      <View style={eb.btnRow}>
        <TouchableOpacity style={[eb.btn, { backgroundColor: color }]} onPress={exportAll}>
          <Text style={eb.btnIcon}>📤</Text>
          <View style={{ flex: 1 }}>
            <Text style={eb.btnTitle}>Export All Users</Text>
            <Text style={eb.btnSub}>{summaries.length} {label.toLowerCase()} users</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity style={[eb.btn, { backgroundColor: "#b22222" }]} onPress={exportPending}>
          <Text style={eb.btnIcon}>⚠️</Text>
          <View style={{ flex: 1 }}>
            <Text style={eb.btnTitle}>Export Pending</Text>
            <Text style={eb.btnSub}>{pendingCount} with dues left</Text>
          </View>
        </TouchableOpacity>
      </View>

      <Text style={eb.hint}>CSV: Name · Mobile · Finance Amt · Due Amt · Paid/Pending Count</Text>
    </View>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────
export default function ManageReportScreen() {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [calVisible, setCalVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<ReportData | null>(null);
  const [activeSection, setActiveSection] = useState<
    "overview" | "daily" | "weekly" | "monthly" | "defaulters" | "export"
  >("overview");

  const fetchReport = useCallback(async (date: Date) => {
    setLoading(true);
    setReport(null);
    try {
      const db = getFirestore();

      // 1) Loans map
      const loansSnap = await getDocs(collection(db, "loans"));
      const loanMap: Record<string, { loanType: LoanType; consumerName: string; consumerId: string; loanAmount: number }> = {};
      loansSnap.docs.forEach((d) => {
        const data = d.data() as any;
        loanMap[d.id] = {
          loanType: (data.loanType ?? "daily") as LoanType,
          consumerName: data.consumerName ?? "Unknown",
          consumerId: data.consumerId ?? "",
          loanAmount: Number(data.loanAmount ?? 0),
        };
      });

      // 2) Mobile map
      const usersSnap = await getDocs(query(collection(db, "users"), where("role", "==", "consumer")));
      const mobileMap: Record<string, string> = {};
      usersSnap.docs.forEach((d) => {
        const data = d.data() as any;
        mobileMap[d.id] = data.mobile ?? data.phone ?? data.mobileNumber ?? "N/A";
      });

      // 3) Dues for the selected date
      const startOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0);
      const endOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59);
      const dueSnap = await getDocs(query(collection(db, "loanDue"), where("dueDate", ">=", startOfDay), where("dueDate", "<=", endOfDay)));

      const allDues: DueRecord[] = dueSnap.docs.map((d) => {
        const data = d.data() as any;
        const loan = loanMap[data.loanId] ?? { loanType: "daily" as LoanType, consumerName: "Unknown", consumerId: "", loanAmount: 0 };
        return {
          id: d.id, loanId: data.loanId,
          consumerId: loan.consumerId || data.consumerId,
          consumerName: loan.consumerName,
          amount: getAmount(data), paid: !!data.paid,
          loanType: loan.loanType, dueDate: toDate(data.dueDate),
        };
      });

      // 4) Day breakdown
      const breakdown = (type: LoanType) => {
        const dues = allDues.filter((d) => d.loanType === type);
        return { paid: dues.filter((d) => d.paid), unpaid: dues.filter((d) => !d.paid) };
      };
      const daily = breakdown("daily");
      const weekly = breakdown("weekly");
      const monthly = breakdown("monthly");
      const sumAmt = (arr: DueRecord[]) => arr.reduce((s, d) => s + d.amount, 0);
      const totalCollected = sumAmt([...daily.paid, ...weekly.paid, ...monthly.paid]);
      const totalPending = sumAmt([...daily.unpaid, ...weekly.unpaid, ...monthly.unpaid]);
      const totalExpected = totalCollected + totalPending;
      const collectionRate = totalExpected > 0 ? (totalCollected / totalExpected) * 100 : 0;

      // 5) Defaulters & payers
      const defaulterMap: Record<string, { name: string; unpaidCount: number; unpaidAmount: number }> = {};
      [...daily.unpaid, ...weekly.unpaid, ...monthly.unpaid].forEach((d) => {
        if (!defaulterMap[d.consumerId]) defaulterMap[d.consumerId] = { name: d.consumerName, unpaidCount: 0, unpaidAmount: 0 };
        defaulterMap[d.consumerId].unpaidCount++;
        defaulterMap[d.consumerId].unpaidAmount += d.amount;
      });
      const defaulters = Object.values(defaulterMap).sort((a, b) => b.unpaidAmount - a.unpaidAmount).slice(0, 10);

      const payerMap: Record<string, { name: string; amount: number; loanType: string }> = {};
      [...daily.paid, ...weekly.paid, ...monthly.paid].forEach((d) => {
        if (!payerMap[d.consumerId]) payerMap[d.consumerId] = { name: d.consumerName, amount: 0, loanType: d.loanType };
        payerMap[d.consumerId].amount += d.amount;
      });
      const payers = Object.values(payerMap).sort((a, b) => b.amount - a.amount).slice(0, 10);

      // 6) User-wise summaries (all dues, not date-filtered)
      const buildUserSummaries = async (type: LoanType): Promise<UserLoanSummary[]> => {
        const loansOfType = Object.entries(loanMap).filter(([, v]) => v.loanType === type);
        const summaryMap: Record<string, UserLoanSummary> = {};

        await Promise.all(loansOfType.map(async ([loanId, info]) => {
          const snap = await getDocs(query(collection(db, "loanDue"), where("loanId", "==", loanId)));
          let paidCount = 0, pendingCount = 0, totalPaidAmt = 0, totalPendingAmt = 0, dueAmount = 0;
          snap.docs.forEach((d) => {
            const data = d.data() as any;
            const amt = getAmount(data);
            dueAmount = amt;
            if (data.paid) { paidCount++; totalPaidAmt += amt; }
            else { pendingCount++; totalPendingAmt += amt; }
          });

          const key = info.consumerId + "_" + loanId;
          summaryMap[key] = {
            consumerId: info.consumerId,
            consumerName: info.consumerName,
            mobile: mobileMap[info.consumerId] ?? "N/A",
            loanType: type,
            loanAmount: info.loanAmount,
            dueAmount,
            paidDueCount: paidCount,
            pendingDueCount: pendingCount,
            totalPaidAmount: totalPaidAmt,
            totalPendingAmount: totalPendingAmt,
          };
        }));

        return Object.values(summaryMap).sort((a, b) => a.consumerName.localeCompare(b.consumerName));
      };

      const [dailySummaries, weeklySummaries, monthlySummaries] = await Promise.all([
        buildUserSummaries("daily"),
        buildUserSummaries("weekly"),
        buildUserSummaries("monthly"),
      ]);

      setReport({
        date, daily, weekly, monthly,
        totalExpected, totalCollected, totalPending, collectionRate,
        defaulters, payers,
        userSummaries: { daily: dailySummaries, weekly: weeklySummaries, monthly: monthlySummaries },
      });
    } catch (err) {
      console.error("Report error:", err);
      Alert.alert("Error", "Failed to load report. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleDateSelect = (d: Date) => { setSelectedDate(d); fetchReport(d); };
  const isToday = isSameDay(selectedDate, new Date());
  const dateLabel = formatDisplay(selectedDate).replace(/\//g, "-");

  // ─── Overview ─────────────────────────────────────────────────────────────
  const renderOverview = () => {
    if (!report) return null;
    const { daily, weekly, monthly, totalExpected, totalCollected, totalPending, collectionRate } = report;
    const typeData = [
      { label: "Daily", icon: "📅", color: "#2e7d32", bgColor: "#e8f5e9", paid: daily.paid.length, unpaid: daily.unpaid.length, collected: daily.paid.reduce((s, d) => s + d.amount, 0), pending: daily.unpaid.reduce((s, d) => s + d.amount, 0) },
      { label: "Weekly", icon: "📆", color: "#1565c0", bgColor: "#e3f2fd", paid: weekly.paid.length, unpaid: weekly.unpaid.length, collected: weekly.paid.reduce((s, d) => s + d.amount, 0), pending: weekly.unpaid.reduce((s, d) => s + d.amount, 0) },
      { label: "Monthly", icon: "🗓️", color: "#e65100", bgColor: "#fff3e0", paid: monthly.paid.length, unpaid: monthly.unpaid.length, collected: monthly.paid.reduce((s, d) => s + d.amount, 0), pending: monthly.unpaid.reduce((s, d) => s + d.amount, 0) },
    ];
    const total = typeData.reduce((s, t) => s + t.paid + t.unpaid, 0);
    const totalPaidCount = typeData.reduce((s, t) => s + t.paid, 0);
    return (
      <View>
        <View style={s.heroCard}>
          <View style={s.heroRow}>
            <View style={s.heroBlock}><Text style={s.heroLabel}>Expected</Text><Text style={s.heroValue}>₹{totalExpected.toLocaleString()}</Text></View>
            <View style={[s.heroBlock, s.heroDivider]}><Text style={s.heroLabel}>Collected</Text><Text style={[s.heroValue, { color: "#0b6623" }]}>₹{totalCollected.toLocaleString()}</Text></View>
            <View style={s.heroBlock}><Text style={s.heroLabel}>Pending</Text><Text style={[s.heroValue, { color: "#b22222" }]}>₹{totalPending.toLocaleString()}</Text></View>
          </View>
          <View style={{ marginTop: 14 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
              <Text style={{ color: "#8fa3c8", fontSize: 12, fontWeight: "600" }}>Collection Rate</Text>
              <Text style={{ color: BRAND, fontWeight: "800", fontSize: 14 }}>{collectionRate.toFixed(1)}%</Text>
            </View>
            <View style={{ height: 12, backgroundColor: "#eef2ff", borderRadius: 6, overflow: "hidden" }}>
              <View style={{ width: `${collectionRate}%` as any, height: 12, borderRadius: 6, backgroundColor: collectionRate >= 80 ? "#0b6623" : collectionRate >= 50 ? "#f59e0b" : "#b22222" }} />
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
              <Text style={{ color: "#5a73a8", fontSize: 11 }}>{totalPaidCount} of {total} dues collected</Text>
              <Text style={{ color: "#5a73a8", fontSize: 11 }}>{total - totalPaidCount} pending</Text>
            </View>
          </View>
        </View>
        <Text style={s.sectionTitle}>Breakdown by Type</Text>
        {typeData.map((t) => (
          <View key={t.label} style={[s.typeCard, { borderLeftColor: t.color }]}>
            <View style={s.typeCardHeader}>
              <View style={[s.typeIconBox, { backgroundColor: t.bgColor }]}><Text style={{ fontSize: 18 }}>{t.icon}</Text></View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={s.typeCardLabel}>{t.label} Finance</Text>
                <Text style={{ color: "#8fa3c8", fontSize: 12 }}>{t.paid + t.unpaid} dues scheduled</Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={[s.typeCardAmount, { color: t.color }]}>₹{t.collected.toLocaleString()}</Text>
                <Text style={{ color: "#8fa3c8", fontSize: 11 }}>collected</Text>
              </View>
            </View>
            <MiniBar paid={t.paid} total={t.paid + t.unpaid} color={t.color} />
            <View style={s.typeCardFooter}>
              <View style={s.typeStat}><View style={[s.dot, { backgroundColor: t.color }]} /><Text style={s.typeStatText}>{t.paid} Paid</Text></View>
              <View style={s.typeStat}><View style={[s.dot, { backgroundColor: "#e0e0e0" }]} /><Text style={s.typeStatText}>{t.unpaid} Unpaid</Text></View>
              <Text style={[s.pendingAmt, { color: "#b22222" }]}>₹{t.pending.toLocaleString()} pending</Text>
            </View>
          </View>
        ))}
        {total > 0 && (
          <View style={s.insightCard}>
            <Text style={s.insightTitle}>💡 Day Insight</Text>
            <Text style={s.insightText}>
              {collectionRate >= 80 ? `Excellent day! ${collectionRate.toFixed(0)}% collected.`
                : collectionRate >= 50 ? `Moderate. ₹${totalPending.toLocaleString()} pending from ${total - totalPaidCount} consumers.`
                : `Low rate. Follow up with ${total - totalPaidCount} consumers for ₹${totalPending.toLocaleString()}.`}
            </Text>
          </View>
        )}
      </View>
    );
  };

  // ─── Type Detail ──────────────────────────────────────────────────────────
  const renderTypeDetail = (type: LoanType) => {
    if (!report) return null;
    const data = report[type];
    const color = type === "daily" ? "#2e7d32" : type === "weekly" ? "#1565c0" : "#e65100";
    const bgColor = type === "daily" ? "#e8f5e9" : type === "weekly" ? "#e3f2fd" : "#fff3e0";
    const icon = type === "daily" ? "📅" : type === "weekly" ? "📆" : "🗓️";
    const label = type.charAt(0).toUpperCase() + type.slice(1);
    if ([...data.paid, ...data.unpaid].length === 0) {
      return (
        <View style={s.emptyState}>
          <Text style={{ fontSize: 40, marginBottom: 10 }}>{icon}</Text>
          <Text style={{ color: BRAND, fontWeight: "700", fontSize: 16 }}>No {label} Dues</Text>
          <Text style={{ color: "#8fa3c8", fontSize: 13, marginTop: 4 }}>No dues scheduled for this date</Text>
        </View>
      );
    }
    const collected = data.paid.reduce((s, d) => s + d.amount, 0);
    const pending = data.unpaid.reduce((s, d) => s + d.amount, 0);
    return (
      <View>
        <View style={[s.typeSummaryBar, { backgroundColor: bgColor }]}>
          <View style={s.summaryChip}><Text style={[s.summaryChipNum, { color }]}>{data.paid.length}</Text><Text style={s.summaryChipLabel}>Paid</Text></View>
          <View style={s.summaryDivider} />
          <View style={s.summaryChip}><Text style={[s.summaryChipNum, { color: "#b22222" }]}>{data.unpaid.length}</Text><Text style={s.summaryChipLabel}>Unpaid</Text></View>
          <View style={s.summaryDivider} />
          <View style={s.summaryChip}><Text style={[s.summaryChipNum, { color: "#0b6623" }]}>₹{collected.toLocaleString()}</Text><Text style={s.summaryChipLabel}>Collected</Text></View>
          <View style={s.summaryDivider} />
          <View style={s.summaryChip}><Text style={[s.summaryChipNum, { color: "#b22222" }]}>₹{pending.toLocaleString()}</Text><Text style={s.summaryChipLabel}>Pending</Text></View>
        </View>
        {data.paid.length > 0 && (
          <>
            <Text style={[s.listHeader, { color: "#0b6623" }]}>✓ Paid ({data.paid.length})</Text>
            {data.paid.map((d, i) => (
              <View key={d.id} style={[s.dueItem, { borderLeftColor: "#0b6623" }]}>
                <View style={[s.dueIndex, { backgroundColor: "#0b6623" }]}><Text style={s.dueIndexText}>{i + 1}</Text></View>
                <View style={{ flex: 1 }}><Text style={s.dueName}>{d.consumerName}</Text></View>
                <View style={s.dueAmtBox}>
                  <Text style={[s.dueAmt, { color: "#0b6623" }]}>₹{d.amount.toLocaleString()}</Text>
                  <View style={[s.dueStatusPill, { backgroundColor: "#d9fcd9" }]}><Text style={{ color: "#0b6623", fontSize: 10, fontWeight: "700" }}>PAID</Text></View>
                </View>
              </View>
            ))}
          </>
        )}
        {data.unpaid.length > 0 && (
          <>
            <Text style={[s.listHeader, { color: "#b22222" }]}>⏳ Unpaid ({data.unpaid.length})</Text>
            {data.unpaid.map((d, i) => (
              <View key={d.id} style={[s.dueItem, { borderLeftColor: "#b22222" }]}>
                <View style={[s.dueIndex, { backgroundColor: "#b22222" }]}><Text style={s.dueIndexText}>{i + 1}</Text></View>
                <View style={{ flex: 1 }}><Text style={s.dueName}>{d.consumerName}</Text></View>
                <View style={s.dueAmtBox}>
                  <Text style={[s.dueAmt, { color: "#b22222" }]}>₹{d.amount.toLocaleString()}</Text>
                  <View style={[s.dueStatusPill, { backgroundColor: "#ffeaea" }]}><Text style={{ color: "#b22222", fontSize: 10, fontWeight: "700" }}>DUE</Text></View>
                </View>
              </View>
            ))}
          </>
        )}
      </View>
    );
  };

  // ─── Analysis / Defaulters ────────────────────────────────────────────────
  const renderDefaulters = () => {
    if (!report) return null;
    const { defaulters, payers } = report;
    return (
      <View>
        <Text style={s.sectionTitle}>⚠️ Pending Today</Text>
        {defaulters.length === 0 ? (
          <View style={[s.emptyState, { paddingVertical: 20 }]}>
            <Text style={{ fontSize: 32, marginBottom: 8 }}>🎉</Text>
            <Text style={{ color: BRAND, fontWeight: "700" }}>No defaulters today!</Text>
          </View>
        ) : defaulters.map((d, i) => (
          <View key={d.name + i} style={s.rankRow}>
            <View style={[s.rankBadge, { backgroundColor: i < 3 ? "#b22222" : "#eef2ff" }]}>
              <Text style={{ color: i < 3 ? "#fff" : BRAND, fontWeight: "800", fontSize: 13 }}>{i + 1}</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={s.rankName}>{d.name}</Text>
              <Text style={s.rankSub}>{d.unpaidCount} due(s) unpaid</Text>
            </View>
            <Text style={[s.rankAmt, { color: "#b22222" }]}>₹{d.unpaidAmount.toLocaleString()}</Text>
          </View>
        ))}

        <Text style={[s.sectionTitle, { marginTop: 20 }]}>🏆 Today's Payers</Text>
        {payers.length === 0 ? (
          <View style={[s.emptyState, { paddingVertical: 20 }]}>
            <Text style={{ color: "#8fa3c8" }}>No payments recorded yet</Text>
          </View>
        ) : payers.map((p, i) => (
          <View key={p.name + i} style={s.rankRow}>
            <View style={[s.rankBadge, { backgroundColor: i === 0 ? "#f59e0b" : i === 1 ? "#9e9e9e" : i === 2 ? "#cd7f32" : "#eef2ff" }]}>
              <Text style={{ color: i < 3 ? "#fff" : BRAND, fontWeight: "800", fontSize: 13 }}>{i + 1}</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={s.rankName}>{p.name}</Text>
              <Text style={s.rankSub}>{p.loanType} finance</Text>
            </View>
            <Text style={[s.rankAmt, { color: "#0b6623" }]}>₹{p.amount.toLocaleString()}</Text>
          </View>
        ))}
      </View>
    );
  };

  // ─── Export ───────────────────────────────────────────────────────────────
  const renderExport = () => {
    if (!report) return null;
    const { userSummaries } = report;
    return (
      <View>
        {/* Info banner */}
        <View style={s.exportBanner}>
          <Text style={{ fontSize: 22, marginBottom: 6 }}>📤</Text>
          <Text style={s.exportBannerTitle}>Export Finance Data</Text>
          <Text style={s.exportBannerSub}>
            {"Export All — every user for that finance type\nExport Pending — only users with outstanding dues"}
          </Text>
        </View>

        {/* CSV column reference */}
        <View style={s.columnsCard}>
          <Text style={s.columnsTitle}>📋 CSV Columns Included</Text>
          {CSV_HEADERS.map((col, i) => (
            <View key={col} style={s.columnRow}>
              <View style={s.columnBadge}><Text style={s.columnBadgeText}>{i + 1}</Text></View>
              <Text style={s.columnName}>{col}</Text>
            </View>
          ))}
        </View>

        {/* Per-type export buttons */}
        <ExportButtons summaries={userSummaries.daily} loanType="daily" dateLabel={dateLabel} />
        <ExportButtons summaries={userSummaries.weekly} loanType="weekly" dateLabel={dateLabel} />
        <ExportButtons summaries={userSummaries.monthly} loanType="monthly" dateLabel={dateLabel} />

        {/* User preview per type */}
        {(["daily", "weekly", "monthly"] as LoanType[]).map((type) => {
          const sums = userSummaries[type];
          if (sums.length === 0) return null;
          const color = type === "daily" ? "#2e7d32" : type === "weekly" ? "#1565c0" : "#e65100";
          const label = type.charAt(0).toUpperCase() + type.slice(1);
          const pendingUsers = sums.filter((u) => u.pendingDueCount > 0);
          return (
            <View key={type} style={s.previewCard}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                <Text style={[s.previewTitle, { color }]}>{label} Users</Text>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <View style={[s.miniStatPill, { backgroundColor: color + "20" }]}>
                    <Text style={[s.miniStatText, { color }]}>{sums.length} total</Text>
                  </View>
                  {pendingUsers.length > 0 && (
                    <View style={[s.miniStatPill, { backgroundColor: "#ffeaea" }]}>
                      <Text style={[s.miniStatText, { color: "#b22222" }]}>{pendingUsers.length} pending</Text>
                    </View>
                  )}
                </View>
              </View>

              {sums.slice(0, 6).map((u, i) => (
                <View key={u.consumerId + i} style={s.previewRow}>
                  <View style={[s.previewAvatar, { backgroundColor: color + "20" }]}>
                    <Text style={[s.previewAvatarText, { color }]}>{(u.consumerName[0] ?? "?").toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1, marginLeft: 8 }}>
                    <Text style={s.previewName}>{u.consumerName}</Text>
                    <Text style={s.previewPhone}>📞 {u.mobile}</Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={s.previewAmt}>₹{u.loanAmount.toLocaleString()}</Text>
                    <View style={{ flexDirection: "row", gap: 3, marginTop: 3 }}>
                      <View style={[s.miniPill, { backgroundColor: "#d9fcd9" }]}>
                        <Text style={{ color: "#0b6623", fontSize: 10, fontWeight: "700" }}>✓{u.paidDueCount}</Text>
                      </View>
                      <View style={[s.miniPill, { backgroundColor: u.pendingDueCount > 0 ? "#ffeaea" : "#f0f4ff" }]}>
                        <Text style={{ color: u.pendingDueCount > 0 ? "#b22222" : "#8fa3c8", fontSize: 10, fontWeight: "700" }}>
                          ⏳{u.pendingDueCount}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>
              ))}
              {sums.length > 6 && (
                <Text style={s.previewMore}>+{sums.length - 6} more users in full export</Text>
              )}
            </View>
          );
        })}
      </View>
    );
  };

  // ─── Tabs ─────────────────────────────────────────────────────────────────
  const SECTIONS: { key: typeof activeSection; label: string; icon: string; highlight?: boolean }[] = [
    { key: "overview", label: "Overview", icon: "📊" },
    { key: "daily", label: "Daily", icon: "📅" },
    { key: "weekly", label: "Weekly", icon: "📆" },
    { key: "monthly", label: "Monthly", icon: "🗓️" },
    { key: "defaulters", label: "Analysis", icon: "📋" },
    { key: "export", label: "Export", icon: "📤", highlight: true },
  ];

  return (
    <View style={s.container}>
      <StatusBar barStyle="light-content" backgroundColor={BRAND} />

      <View style={s.header}>
        <View>
          <Text style={s.headerTitle}>Daily Report</Text>
          <Text style={s.headerSub}>{isToday ? "Today · " : ""}{formatDisplay(selectedDate)}</Text>
        </View>
        <TouchableOpacity style={s.dateBtn} onPress={() => setCalVisible(true)}>
          <Text style={{ fontSize: 16 }}>📅</Text>
          <Text style={s.dateBtnText}>Change Date</Text>
        </TouchableOpacity>
      </View>

      <View style={s.datePillRow}>
        <View style={s.datePill}><Text style={s.datePillText}>{formatFull(selectedDate)}</Text></View>
        {!report && !loading && (
          <TouchableOpacity style={s.fetchBtn} onPress={() => fetchReport(selectedDate)}>
            <Text style={s.fetchBtnText}>Generate Report →</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading && (
        <View style={s.loadingBox}>
          <ActivityIndicator size="large" color={BRAND} />
          <Text style={s.loadingText}>Fetching report data...</Text>
        </View>
      )}

      {!loading && !report && (
        <View style={s.emptyState}>
          <Text style={{ fontSize: 56, marginBottom: 12 }}>📈</Text>
          <Text style={{ color: BRAND, fontWeight: "800", fontSize: 18 }}>Select a Date</Text>
          <Text style={{ color: "#8fa3c8", fontSize: 14, marginTop: 6, textAlign: "center" }}>
            {"Choose a date and tap Generate Report\nto view daily finance analytics"}
          </Text>
        </View>
      )}

      {!loading && report && (
        <View style={{ flex: 1 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.tabBar}
            contentContainerStyle={{ paddingHorizontal: 12, gap: 6, alignItems: "center" }}>
            {SECTIONS.map((sec) => (
              <TouchableOpacity key={sec.key}
                onPress={() => setActiveSection(sec.key)}
                style={[
                  s.tab,
                  activeSection === sec.key && s.tabActive,
                  sec.highlight && s.tabHighlight,
                  activeSection === sec.key && sec.highlight && s.tabHighlightActive,
                ]}>
                <Text style={{ fontSize: 13 }}>{sec.icon}</Text>
                <Text style={[s.tabText, activeSection === sec.key && s.tabTextActive]}>{sec.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
            {activeSection === "overview" && renderOverview()}
            {activeSection === "daily" && renderTypeDetail("daily")}
            {activeSection === "weekly" && renderTypeDetail("weekly")}
            {activeSection === "monthly" && renderTypeDetail("monthly")}
            {activeSection === "defaulters" && renderDefaulters()}
            {activeSection === "export" && renderExport()}

            <TouchableOpacity style={s.refreshBtn} onPress={() => fetchReport(selectedDate)}>
              <Text style={s.refreshBtnText}>🔄  Refresh Report</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      )}

      <CalendarModal visible={calVisible} current={selectedDate} onSelect={handleDateSelect} onClose={() => setCalVisible(false)} />
    </View>
  );
}

// ─── Main Styles ──────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f0f4ff" },
  header: { backgroundColor: BRAND, paddingTop: Platform.OS === "android" ? 16 : 52, paddingBottom: 16, paddingHorizontal: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  headerTitle: { color: "#fff", fontSize: 22, fontWeight: "800" },
  headerSub: { color: "#8fa9e0", fontSize: 13, marginTop: 2 },
  dateBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(255,255,255,0.15)", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" },
  dateBtnText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  datePillRow: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4, gap: 8 },
  datePill: { backgroundColor: "#dce7ff", borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8, alignSelf: "flex-start" },
  datePillText: { color: BRAND, fontWeight: "700", fontSize: 14 },
  fetchBtn: { backgroundColor: BRAND, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 10, alignSelf: "flex-start", marginTop: 6 },
  fetchBtnText: { color: "#fff", fontWeight: "800", fontSize: 14 },
  loadingBox: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  loadingText: { color: "#8fa3c8", fontSize: 14 },
  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 60 },
  tabBar: { maxHeight: 50, marginVertical: 8 },
  tab: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, backgroundColor: "#e4eaff" },
  tabActive: { backgroundColor: BRAND },
  tabHighlight: { backgroundColor: "#fff0e0", borderWidth: 1, borderColor: "#f59e0b60" },
  tabHighlightActive: { backgroundColor: "#e65100" },
  tabText: { color: BRAND, fontWeight: "600", fontSize: 12 },
  tabTextActive: { color: "#fff" },
  heroCard: { backgroundColor: "#fff", borderRadius: 16, padding: 16, elevation: 3, shadowColor: BRAND, shadowOpacity: 0.1, shadowOffset: { width: 0, height: 3 }, shadowRadius: 8, marginBottom: 16 },
  heroRow: { flexDirection: "row" },
  heroBlock: { flex: 1, alignItems: "center" },
  heroDivider: { borderLeftWidth: 1, borderRightWidth: 1, borderColor: "#eef2ff" },
  heroLabel: { color: "#8fa3c8", fontSize: 11, fontWeight: "600", marginBottom: 4 },
  heroValue: { color: BRAND, fontSize: 16, fontWeight: "800" },
  sectionTitle: { color: BRAND, fontWeight: "800", fontSize: 15, marginBottom: 10, marginTop: 4 },
  typeCard: { backgroundColor: "#fff", borderRadius: 14, padding: 14, marginBottom: 10, borderLeftWidth: 4, elevation: 2, shadowColor: BRAND, shadowOpacity: 0.07, shadowOffset: { width: 0, height: 2 }, shadowRadius: 6 },
  typeCardHeader: { flexDirection: "row", alignItems: "center" },
  typeIconBox: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  typeCardLabel: { color: BRAND, fontWeight: "700", fontSize: 15 },
  typeCardAmount: { fontSize: 16, fontWeight: "800" },
  typeCardFooter: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8 },
  typeStat: { flexDirection: "row", alignItems: "center", gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  typeStatText: { color: "#5a73a8", fontSize: 12, fontWeight: "600" },
  pendingAmt: { flex: 1, textAlign: "right", fontSize: 12, fontWeight: "700" },
  insightCard: { backgroundColor: "#fffbeb", borderRadius: 12, padding: 14, borderWidth: 1, borderColor: "#fde68a", marginTop: 4 },
  insightTitle: { color: "#92400e", fontWeight: "800", fontSize: 14, marginBottom: 6 },
  insightText: { color: "#78350f", fontSize: 13, lineHeight: 20 },
  typeSummaryBar: { flexDirection: "row", borderRadius: 12, padding: 12, marginBottom: 14 },
  summaryChip: { flex: 1, alignItems: "center" },
  summaryChipNum: { fontWeight: "800", fontSize: 15, marginBottom: 2 },
  summaryChipLabel: { color: "#5a73a8", fontSize: 11 },
  summaryDivider: { width: 1, backgroundColor: "rgba(0,0,0,0.08)", marginVertical: 2 },
  listHeader: { fontWeight: "800", fontSize: 14, marginTop: 10, marginBottom: 8 },
  dueItem: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", borderRadius: 10, padding: 10, marginBottom: 6, borderLeftWidth: 3, elevation: 1, shadowColor: BRAND, shadowOpacity: 0.05, shadowOffset: { width: 0, height: 1 }, shadowRadius: 3 },
  dueIndex: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", marginRight: 10 },
  dueIndexText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  dueName: { color: BRAND, fontWeight: "600", fontSize: 14 },
  dueAmtBox: { alignItems: "flex-end", gap: 3 },
  dueAmt: { fontWeight: "800", fontSize: 14 },
  dueStatusPill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5 },
  rankRow: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", borderRadius: 12, padding: 12, marginBottom: 8, elevation: 1, shadowColor: BRAND, shadowOpacity: 0.05, shadowOffset: { width: 0, height: 1 }, shadowRadius: 4 },
  rankBadge: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  rankName: { color: BRAND, fontWeight: "700", fontSize: 14 },
  rankSub: { color: "#8fa3c8", fontSize: 12, marginTop: 1 },
  rankAmt: { fontWeight: "800", fontSize: 15 },
  refreshBtn: { backgroundColor: "#eef2ff", borderRadius: 12, paddingVertical: 12, alignItems: "center", marginTop: 16 },
  refreshBtnText: { color: BRAND, fontWeight: "700", fontSize: 14 },
  // Export
  exportBanner: { backgroundColor: BRAND, borderRadius: 16, padding: 18, alignItems: "center", marginBottom: 14 },
  exportBannerTitle: { color: "#fff", fontWeight: "800", fontSize: 17, marginBottom: 6 },
  exportBannerSub: { color: "#a8c0f0", fontSize: 13, textAlign: "center", lineHeight: 22 },
  columnsCard: { backgroundColor: "#fff", borderRadius: 14, padding: 14, marginBottom: 14, elevation: 2, shadowColor: BRAND, shadowOpacity: 0.07, shadowOffset: { width: 0, height: 2 }, shadowRadius: 6 },
  columnsTitle: { color: BRAND, fontWeight: "800", fontSize: 14, marginBottom: 10 },
  columnRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 7 },
  columnBadge: { width: 22, height: 22, borderRadius: 11, backgroundColor: "#dce7ff", alignItems: "center", justifyContent: "center" },
  columnBadgeText: { color: BRAND, fontSize: 11, fontWeight: "700" },
  columnName: { color: "#4a5980", fontSize: 13 },
  previewCard: { backgroundColor: "#fff", borderRadius: 14, padding: 14, marginBottom: 12, elevation: 2, shadowColor: BRAND, shadowOpacity: 0.07, shadowOffset: { width: 0, height: 2 }, shadowRadius: 6 },
  previewTitle: { fontWeight: "800", fontSize: 15 },
  previewRow: { flexDirection: "row", alignItems: "center", paddingVertical: 8, borderBottomWidth: 1, borderColor: "#f0f4ff" },
  previewAvatar: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  previewAvatarText: { fontWeight: "800", fontSize: 14 },
  previewName: { color: BRAND, fontWeight: "600", fontSize: 13 },
  previewPhone: { color: "#8fa3c8", fontSize: 11, marginTop: 1 },
  previewAmt: { color: BRAND, fontWeight: "700", fontSize: 13 },
  miniPill: { paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5 },
  miniStatPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  miniStatText: { fontSize: 11, fontWeight: "700" },
  previewMore: { color: "#8fa3c8", fontSize: 12, textAlign: "center", marginTop: 10, fontStyle: "italic" },
});

// ─── Export Button Styles ─────────────────────────────────────────────────────
const eb = StyleSheet.create({
  container: { borderRadius: 14, borderWidth: 1, marginBottom: 14, overflow: "hidden", backgroundColor: "#fff", elevation: 2, shadowColor: BRAND, shadowOpacity: 0.07, shadowOffset: { width: 0, height: 2 }, shadowRadius: 6 },
  header: { flexDirection: "row", alignItems: "center", gap: 8, padding: 14 },
  headerText: { flex: 1, fontWeight: "800", fontSize: 15 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  badgeText: { color: "#fff", fontWeight: "700", fontSize: 11 },
  pendingNote: { color: "#b22222", fontSize: 10, fontWeight: "600", marginTop: 2 },
  btnRow: { flexDirection: "row", gap: 10, paddingHorizontal: 12, paddingBottom: 12 },
  btn: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 12 },
  btnIcon: { fontSize: 18 },
  btnTitle: { color: "#fff", fontWeight: "800", fontSize: 13 },
  btnSub: { color: "rgba(255,255,255,0.75)", fontSize: 11, marginTop: 1 },
  hint: { color: "#8fa3c8", fontSize: 11, paddingHorizontal: 12, paddingBottom: 12, fontStyle: "italic" },
});

// ─── Calendar Styles ──────────────────────────────────────────────────────────
const cal = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,10,30,0.5)", justifyContent: "center", alignItems: "center" },
  box: { backgroundColor: "#fff", borderRadius: 20, padding: 20, width: "88%", elevation: 10, shadowColor: BRAND, shadowOpacity: 0.2, shadowOffset: { width: 0, height: 8 }, shadowRadius: 20 },
  navRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 },
  navBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#eef2ff", alignItems: "center", justifyContent: "center" },
  navArrow: { color: BRAND, fontSize: 22, fontWeight: "700", lineHeight: 26 },
  monthLabel: { color: BRAND, fontWeight: "800", fontSize: 17 },
  weekRow: { flexDirection: "row", marginBottom: 6 },
  weekDay: { flex: 1, textAlign: "center", color: "#8fa3c8", fontSize: 12, fontWeight: "700" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: { width: "14.28%", aspectRatio: 1, alignItems: "center", justifyContent: "center" },
  cellText: { color: BRAND, fontSize: 14, fontWeight: "500" },
  todayCell: { backgroundColor: "#dce7ff", borderRadius: 20 },
  todayCellText: { color: BRAND, fontWeight: "800" },
  selectedCell: { backgroundColor: BRAND, borderRadius: 20 },
  selectedCellText: { color: "#fff", fontWeight: "800" },
  futureCell: { opacity: 0.3 },
  futureCellText: { color: "#aaa" },
  closeBtn: { backgroundColor: "#eef2ff", borderRadius: 12, paddingVertical: 11, alignItems: "center", marginTop: 14 },
  closeBtnText: { color: BRAND, fontWeight: "700", fontSize: 14 },
});

