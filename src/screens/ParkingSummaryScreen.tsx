// src/screens/ParkingSummaryScreen.tsx
// ─────────────────────────────────────────────────────────────────────────────
//  PARKING SUMMARY
//  • Admin  : today totals + vehicle-type breakdown + filters (date, type,
//             createdBy, payment) + full scrollable bill list + PDF export
//  • Executive: today bills only (own bills) + cash/QR split + PDF export
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Modal,
  TextInput,
} from "react-native";
import {
  getFirestore,
  collection,
  query,
  where,
  orderBy,
  getDocs,
  Timestamp,
} from "@react-native-firebase/firestore";
import { useAuth } from "../auth/useAuth";

// ─── Types ────────────────────────────────────────────────────────────────────
interface ParkingBill {
  id: string;
  vehicleType: string;
  vehicleNo: string;
  mobileNo: string;
  charge: number;
  createdBy: string;
  paymentType: "cash" | "qr";
  createdAt: any;
}

interface SummaryStats {
  total: number;
  cash: number;
  qr: number;
  count: number;
  byVehicle: Record<string, { total: number; cash: number; qr: number; count: number }>;
  byUser: Record<string, { total: number; count: number }>;
}

// ─── Constants ────────────────────────────────────────────────────────────────
const BRAND       = "#002B5B";
const GREEN       = "#0b6623";
const LIGHT_BG    = "#f0f4ff";
const VEHICLE_TYPES = ["bike", "car", "auto", "van", "bus", "truck", "mini lorry"];

// ─── Helpers ──────────────────────────────────────────────────────────────────
const formatDate = (ts: any): string => {
  if (!ts) return "—";
  const d = ts?.toDate ? ts.toDate() : ts instanceof Date ? ts : new Date(ts);
  return d.toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: true,
  });
};

const formatDateShort = (d: Date) =>
  `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;

const startOfDay = (d: Date) => {
  const s = new Date(d);
  s.setHours(0, 0, 0, 0);
  return s;
};

const endOfDay = (d: Date) => {
  const e = new Date(d);
  e.setHours(23, 59, 59, 999);
  return e;
};

const computeStats = (bills: ParkingBill[]): SummaryStats => {
  const stats: SummaryStats = {
    total: 0, cash: 0, qr: 0, count: bills.length,
    byVehicle: {}, byUser: {},
  };
  for (const b of bills) {
    const amt = Number(b.charge) || 0;
    stats.total += amt;
    if (b.paymentType === "cash") stats.cash += amt; else stats.qr += amt;

    // by vehicle
    if (!stats.byVehicle[b.vehicleType]) {
      stats.byVehicle[b.vehicleType] = { total: 0, cash: 0, qr: 0, count: 0 };
    }
    stats.byVehicle[b.vehicleType].total += amt;
    stats.byVehicle[b.vehicleType].count++;
    if (b.paymentType === "cash") stats.byVehicle[b.vehicleType].cash += amt;
    else stats.byVehicle[b.vehicleType].qr += amt;

    // by user
    if (!stats.byUser[b.createdBy]) stats.byUser[b.createdBy] = { total: 0, count: 0 };
    stats.byUser[b.createdBy].total += amt;
    stats.byUser[b.createdBy].count++;
  }
  return stats;
};

// ─── PDF Export ───────────────────────────────────────────────────────────────
const exportPDF = async (bills: ParkingBill[], stats: SummaryStats, title: string, subtitle: string) => {
  const todayStr = new Date().toLocaleDateString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
  });

  const vehicleRows = Object.entries(stats.byVehicle)
    .map(([vt, s], i) =>
      `<tr style="background:${i % 2 === 0 ? "#fff" : "#f8f9ff"}">
        <td style="padding:8px 10px;border-bottom:1px solid #eee">${vt.toUpperCase()}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #eee;text-align:center">${s.count}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #eee;text-align:right">Rs.${s.cash.toLocaleString("en-IN")}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #eee;text-align:right">Rs.${s.qr.toLocaleString("en-IN")}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #eee;text-align:right;font-weight:700">Rs.${s.total.toLocaleString("en-IN")}</td>
      </tr>`
    ).join("");

  const billRows = bills
    .map((b, i) =>
      `<tr style="background:${i % 2 === 0 ? "#fff" : "#f8f9ff"}">
        <td style="padding:7px 9px;border-bottom:1px solid #eee">${i + 1}</td>
        <td style="padding:7px 9px;border-bottom:1px solid #eee;font-weight:600">${b.vehicleNo}</td>
        <td style="padding:7px 9px;border-bottom:1px solid #eee">${b.vehicleType.toUpperCase()}</td>
        <td style="padding:7px 9px;border-bottom:1px solid #eee">${b.mobileNo}</td>
        <td style="padding:7px 9px;border-bottom:1px solid #eee">${b.paymentType.toUpperCase()}</td>
        <td style="padding:7px 9px;border-bottom:1px solid #eee">${b.createdBy}</td>
        <td style="padding:7px 9px;border-bottom:1px solid #eee;text-align:right;font-weight:700;color:#0b6623">Rs.${Number(b.charge).toLocaleString("en-IN")}</td>
        <td style="padding:7px 9px;border-bottom:1px solid #eee;font-size:11px">${formatDate(b.createdAt)}</td>
      </tr>`
    ).join("");

  const html = `<!DOCTYPE html><html><head>
    <meta charset="utf-8">
    <title>${title}</title>
    <style>
      *{margin:0;padding:0;box-sizing:border-box}
      body{font-family:Arial,sans-serif;font-size:13px;color:#1a1a2e;background:#fff}
      .hdr{background:#002B5B;padding:18px 22px}
      .hdr h1{color:#fff;font-size:17px;font-weight:800}
      .hdr p{color:#8fa9e0;font-size:12px;margin-top:3px}
      .cards{display:flex;gap:10px;padding:12px 22px}
      .card{flex:1;padding:10px 12px;border-radius:8px;border-left:4px solid #002B5B;background:#f0f4ff}
      .card.g{border-color:#0b6623;background:#f0fdf4}
      .card.b{border-color:#1565c0;background:#e3f2fd}
      .card small{font-size:10px;color:#5a73a8}
      .card strong{display:block;font-size:15px;font-weight:800;color:#002B5B;margin-top:2px}
      .card.g strong{color:#0b6623}.card.b strong{color:#1565c0}
      h2{padding:10px 22px 5px;font-size:13px;font-weight:700;color:#002B5B}
      table{width:calc(100% - 44px);margin:0 22px 14px;border-collapse:collapse}
      thead tr{background:#002B5B}
      th{color:#fff;padding:8px 9px;text-align:left;font-size:11px;font-weight:700}
      .foot{margin-top:16px;padding:10px 22px;text-align:center;color:#8fa3c8;font-size:10px;border-top:1px solid #eef2ff}
      @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
    </style>
  </head><body>
    <div class="hdr">
      <h1>Parking Summary - ${title}</h1>
      <p>${subtitle}</p>
    </div>
    <div class="cards">
      <div class="card"><small>Total</small><strong>Rs.${stats.total.toLocaleString("en-IN")}</strong></div>
      <div class="card g"><small>Cash</small><strong>Rs.${stats.cash.toLocaleString("en-IN")}</strong></div>
      <div class="card b"><small>QR/UPI</small><strong>Rs.${stats.qr.toLocaleString("en-IN")}</strong></div>
    </div>
    <h2>Vehicle Type Breakdown</h2>
    <table>
      <thead><tr><th>Type</th><th>Bills</th><th>Cash</th><th>QR</th><th>Total</th></tr></thead>
      <tbody>${vehicleRows || `<tr><td colspan="5" style="text-align:center;padding:16px;color:#888">No data</td></tr>`}</tbody>
    </table>
    <h2>Bill Details</h2>
    <table>
      <thead><tr><th>#</th><th>Vehicle No</th><th>Type</th><th>Mobile</th><th>Payment</th><th>By</th><th>Amount</th><th>Time</th></tr></thead>
      <tbody>${billRows || `<tr><td colspan="8" style="text-align:center;padding:16px;color:#888">No bills</td></tr>`}</tbody>
    </table>
    <div class="foot">Generated: ${todayStr} - Use Share/Print to save as PDF</div>
  </body></html>`;

  try {
    // ✅ Use Share instead of Linking+btoa — works reliably on Hermes/Android
    const { Share } = await import("react-native");
    await Share.share({
      title: `Parking Summary - ${title}`,
      message: html,
    });
  } catch (err: any) {
    console.error("Export error:", err);
    Alert.alert("Export Failed", err?.message ?? "Could not export report.");
  }
};

// ─────────────────────────────────────────────────────────────────────────────
//  MAIN SCREEN
// ─────────────────────────────────────────────────────────────────────────────
export default function ParkingSummaryScreen() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === "admin";

  // ── Data state ──
  const [bills, setBills]       = useState<ParkingBill[]>([]);
  const [loading, setLoading]   = useState(true);
  const [exporting, setExporting] = useState(false);

  // ── Filter state (admin only) ──
  const [filterDate, setFilterDate]         = useState<Date>(new Date());
  const [filterVehicle, setFilterVehicle]   = useState<string>("all");
  const [filterUser, setFilterUser]         = useState<string>("all");
  const [filterPayment, setFilterPayment]   = useState<string>("all");
  const [filterModalVisible, setFilterModalVisible] = useState(false);

  // Temp filter state inside modal
  const [tempDate, setTempDate]         = useState<Date>(new Date());
  const [tempDateStr, setTempDateStr]   = useState<string>("");
  const [tempVehicle, setTempVehicle]   = useState<string>("all");
  const [tempUser, setTempUser]         = useState<string>("all");
  const [tempPayment, setTempPayment]   = useState<string>("all");

  // ── Fetch bills ───────────────────────────────────────────────────────────
  const fetchBills = useCallback(async (date: Date) => {
    if (!profile?.name) return;
    setLoading(true);
    try {
      const db = getFirestore();
      const start = Timestamp.fromDate(startOfDay(date));
      const end   = Timestamp.fromDate(endOfDay(date));

      let q = query(
        collection(db, "parkingBill"),
        where("createdAt", ">=", start),
        where("createdAt", "<=", end),
        orderBy("createdAt", "desc")
      );

      // Executive sees only own bills
      if (!isAdmin) {
        q = query(
          collection(db, "parkingBill"),
          where("createdBy", "==", profile.name),
          where("createdAt", ">=", start),
          where("createdAt", "<=", end),
          orderBy("createdAt", "desc")
        );
      }

      const snap = await getDocs(q);
      const list: ParkingBill[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ParkingBill, "id">),
      }));
      setBills(list);
    } catch (err) {
      console.error("Fetch bills error:", err);
      Alert.alert("Error", "Failed to load parking bills.");
    } finally {
      setLoading(false);
    }
  }, [profile?.name, isAdmin]);

  useEffect(() => {
    fetchBills(filterDate);
  }, [fetchBills, filterDate]);

  // ── Filtered bills (client-side for vehicle/user/payment filters) ─────────
  const filteredBills = useMemo(() => {
    let result = bills;
    if (filterVehicle !== "all") result = result.filter((b) => b.vehicleType === filterVehicle);
    if (filterUser    !== "all") result = result.filter((b) => b.createdBy   === filterUser);
    if (filterPayment !== "all") result = result.filter((b) => b.paymentType === filterPayment);
    return result;
  }, [bills, filterVehicle, filterUser, filterPayment]);

  const stats       = useMemo(() => computeStats(filteredBills), [filteredBills]);
  const todayStats  = useMemo(() => computeStats(bills), [bills]);

  // Unique users from bills (for filter dropdown)
  const uniqueUsers = useMemo(() => [...new Set(bills.map((b) => b.createdBy))], [bills]);

  // ── Open filter modal ─────────────────────────────────────────────────────
  const openFilter = () => {
    setTempDate(filterDate);
    setTempDateStr(formatDateShort(filterDate));
    setTempVehicle(filterVehicle);
    setTempUser(filterUser);
    setTempPayment(filterPayment);
    setFilterModalVisible(true);
  };

  const applyFilters = () => {
    // Parse date input dd/mm/yyyy
    const parts = tempDateStr.split("/");
    if (parts.length === 3) {
      const d = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
      if (!isNaN(d.getTime())) {
        setFilterDate(d);
        fetchBills(d);
      }
    }
    setFilterVehicle(tempVehicle);
    setFilterUser(tempUser);
    setFilterPayment(tempPayment);
    setFilterModalVisible(false);
  };

  const resetFilters = () => {
    const today = new Date();
    setFilterDate(today);
    setFilterVehicle("all");
    setFilterUser("all");
    setFilterPayment("all");
    fetchBills(today);
    setFilterModalVisible(false);
  };

  // ── Export ────────────────────────────────────────────────────────────────
  const handleExport = async () => {
    setExporting(true);
    try {
      const dateLabel = formatDateShort(filterDate);
      const title    = isAdmin ? "Admin Summary" : `${profile?.name ?? "Executive"} Summary`;
      const subtitle = `Date: ${dateLabel} | Bills: ${filteredBills.length} | Total: Rs.${stats.total.toLocaleString("en-IN")}`;
      await exportPDF(filteredBills, stats, title, subtitle);
    } finally {
      setExporting(false);
    }
  };

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <View style={styles.container}>

      {/* ── Header ── */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Parking Summary</Text>
          <Text style={styles.headerSub}>
            {formatDateShort(filterDate)}
            {isAdmin ? " · Admin View" : ` · ${profile?.name ?? ""}`}
          </Text>
        </View>
        <View style={styles.headerActions}>
          {isAdmin && (
            <TouchableOpacity style={styles.filterBtn} onPress={openFilter}>
              <Text style={styles.filterBtnText}>⚙ Filter</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[styles.exportBtn, exporting && { opacity: 0.6 }]}
            onPress={handleExport}
            disabled={exporting}
          >
            {exporting
              ? <ActivityIndicator size="small" color="#fff" />
              : <Text style={styles.exportBtnText}>📄 Export</Text>
            }
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={BRAND} />
          <Text style={styles.loadingText}>Loading bills...</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>

          {/* ── Today Summary Cards ── */}
          <View style={styles.sectionTitle}>
            <Text style={styles.sectionTitleText}>📊 Summary</Text>
            <Text style={styles.sectionTitleSub}>{filteredBills.length} bills</Text>
          </View>

          <View style={styles.cardsRow}>
            <View style={[styles.summaryCard, { borderLeftColor: BRAND }]}>
              <Text style={styles.summaryCardLabel}>Total Collected</Text>
              <Text style={[styles.summaryCardValue, { color: BRAND }]}>
                ₹{stats.total.toLocaleString("en-IN")}
              </Text>
              <Text style={styles.summaryCardCount}>{stats.count} bills</Text>
            </View>
            <View style={[styles.summaryCard, { borderLeftColor: GREEN }]}>
              <Text style={styles.summaryCardLabel}>💵 Cash</Text>
              <Text style={[styles.summaryCardValue, { color: GREEN }]}>
                ₹{stats.cash.toLocaleString("en-IN")}
              </Text>
            </View>
            <View style={[styles.summaryCard, { borderLeftColor: "#1565c0" }]}>
              <Text style={styles.summaryCardLabel}>📲 QR/UPI</Text>
              <Text style={[styles.summaryCardValue, { color: "#1565c0" }]}>
                ₹{stats.qr.toLocaleString("en-IN")}
              </Text>
            </View>
          </View>

          {/* ── Active Filters Badge (admin) ── */}
          {isAdmin && (filterVehicle !== "all" || filterUser !== "all" || filterPayment !== "all") && (
            <View style={styles.activeFilterBadge}>
              <Text style={styles.activeFilterText}>
                🔍 Filters active:{" "}
                {[
                  filterVehicle !== "all" && filterVehicle,
                  filterUser    !== "all" && filterUser,
                  filterPayment !== "all" && filterPayment.toUpperCase(),
                ].filter(Boolean).join(" · ")}
              </Text>
              <TouchableOpacity onPress={resetFilters}>
                <Text style={styles.clearFilterText}>Clear ✕</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* ── Vehicle Type Breakdown ── */}
          <View style={styles.sectionTitle}>
            <Text style={styles.sectionTitleText}>🚗 By Vehicle Type</Text>
          </View>

          {Object.keys(stats.byVehicle).length === 0 ? (
            <Text style={styles.emptyText}>No data for selected filters</Text>
          ) : (
            Object.entries(stats.byVehicle).map(([vt, s]) => (
              <View key={vt} style={styles.vehicleRow}>
                <View style={styles.vehicleRowLeft}>
                  <Text style={styles.vehicleType}>{vt.toUpperCase()}</Text>
                  <Text style={styles.vehicleCount}>{s.count} bills</Text>
                </View>
                <View style={styles.vehicleRowRight}>
                  <Text style={styles.vehicleCash}>💵 ₹{s.cash.toLocaleString("en-IN")}</Text>
                  <Text style={styles.vehicleQr}>📲 ₹{s.qr.toLocaleString("en-IN")}</Text>
                  <Text style={styles.vehicleTotal}>₹{s.total.toLocaleString("en-IN")}</Text>
                </View>
              </View>
            ))
          )}

          {/* ── By User (admin only) ── */}
          {isAdmin && Object.keys(stats.byUser).length > 0 && (
            <>
              <View style={styles.sectionTitle}>
                <Text style={styles.sectionTitleText}>👤 By Executive</Text>
              </View>
              {Object.entries(stats.byUser).map(([user, s]) => (
                <View key={user} style={styles.userRow}>
                  <View style={styles.userAvatar}>
                    <Text style={styles.userAvatarText}>{(user[0] ?? "?").toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.userName}>{user}</Text>
                    <Text style={styles.userCount}>{s.count} bills collected</Text>
                  </View>
                  <Text style={styles.userTotal}>₹{s.total.toLocaleString("en-IN")}</Text>
                </View>
              ))}
            </>
          )}

          {/* ── Bill Details ── */}
          <View style={styles.sectionTitle}>
            <Text style={styles.sectionTitleText}>🧾 Bill Details</Text>
            <Text style={styles.sectionTitleSub}>{filteredBills.length} records</Text>
          </View>

          {filteredBills.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>📋</Text>
              <Text style={styles.emptyTitle}>No bills found</Text>
              <Text style={styles.emptyText}>Try changing the date or filters</Text>
            </View>
          ) : (
            filteredBills.map((b, i) => (
              <View key={b.id} style={styles.billCard}>
                <View style={styles.billCardIndex}>
                  <Text style={styles.billCardIndexText}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.billCardRow}>
                    <Text style={styles.billVehicleNo}>{b.vehicleNo}</Text>
                    <View style={[
                      styles.payBadge,
                      { backgroundColor: b.paymentType === "cash" ? "#e8f5e9" : "#e3f2fd" }
                    ]}>
                      <Text style={[
                        styles.payBadgeText,
                        { color: b.paymentType === "cash" ? GREEN : "#1565c0" }
                      ]}>
                        {b.paymentType === "cash" ? "💵 CASH" : "📲 QR"}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.billSub}>
                    {b.vehicleType.toUpperCase()} · 📞 {b.mobileNo}
                  </Text>
                  {isAdmin && (
                    <Text style={styles.billBy}>👤 {b.createdBy}</Text>
                  )}
                  <Text style={styles.billTime}>🕐 {formatDate(b.createdAt)}</Text>
                </View>
                <Text style={styles.billAmount}>₹{Number(b.charge).toLocaleString("en-IN")}</Text>
              </View>
            ))
          )}
        </ScrollView>
      )}

      {/* ════ FILTER MODAL (admin only) ════ */}
      <Modal visible={filterModalVisible} transparent animationType="slide" onRequestClose={() => setFilterModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>

            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>⚙ Filter Bills</Text>
              <TouchableOpacity onPress={() => setFilterModalVisible(false)} style={styles.modalClose}>
                <Text style={{ color: BRAND, fontWeight: "700", fontSize: 16 }}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Date */}
            <Text style={styles.filterLabel}>📅 Date (dd/mm/yyyy)</Text>
            <TextInput
              value={tempDateStr}
              onChangeText={setTempDateStr}
              placeholder="e.g. 28/03/2026"
              placeholderTextColor="#aaa"
              style={styles.filterInput}
              keyboardType="numeric"
              maxLength={10}
            />

            {/* Vehicle Type */}
            <Text style={styles.filterLabel}>🚗 Vehicle Type</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              <View style={{ flexDirection: "row", gap: 8, paddingVertical: 4 }}>
                {["all", ...VEHICLE_TYPES].map((t) => (
                  <TouchableOpacity
                    key={t}
                    onPress={() => setTempVehicle(t)}
                    style={[styles.filterChip, tempVehicle === t && styles.filterChipActive]}
                  >
                    <Text style={[styles.filterChipText, tempVehicle === t && { color: "#fff" }]}>
                      {t === "all" ? "All" : t.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            {/* Payment Type */}
            <Text style={styles.filterLabel}>💳 Payment Type</Text>
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }}>
              {["all", "cash", "qr"].map((pt) => (
                <TouchableOpacity
                  key={pt}
                  onPress={() => setTempPayment(pt)}
                  style={[styles.filterChip, tempPayment === pt && styles.filterChipActive]}
                >
                  <Text style={[styles.filterChipText, tempPayment === pt && { color: "#fff" }]}>
                    {pt === "all" ? "All" : pt === "cash" ? "💵 Cash" : "📲 QR"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Created By */}
            {uniqueUsers.length > 1 && (
              <>
                <Text style={styles.filterLabel}>👤 Executive</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                  <View style={{ flexDirection: "row", gap: 8, paddingVertical: 4 }}>
                    {["all", ...uniqueUsers].map((u) => (
                      <TouchableOpacity
                        key={u}
                        onPress={() => setTempUser(u)}
                        style={[styles.filterChip, tempUser === u && styles.filterChipActive]}
                      >
                        <Text style={[styles.filterChipText, tempUser === u && { color: "#fff" }]}>
                          {u === "all" ? "All" : u}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>
              </>
            )}

            <View style={{ flexDirection: "row", gap: 10, marginTop: 6 }}>
              <TouchableOpacity style={styles.resetBtn} onPress={resetFilters}>
                <Text style={{ color: "#5a73a8", fontWeight: "700" }}>Reset</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.applyBtn} onPress={applyFilters}>
                <Text style={{ color: "#fff", fontWeight: "800" }}>Apply Filters</Text>
              </TouchableOpacity>
            </View>

          </View>
        </View>
      </Modal>

    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  STYLES
// ─────────────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: LIGHT_BG },

  header: {
    backgroundColor: BRAND,
    paddingTop: Platform.OS === "android" ? 16 : 52,
    paddingBottom: 16,
    paddingHorizontal: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  headerTitle: { color: "#fff", fontSize: 20, fontWeight: "800" },
  headerSub:   { color: "#8fa9e0", fontSize: 12, marginTop: 2 },
  headerActions: { flexDirection: "row", gap: 8, alignItems: "center" },

  filterBtn: {
    backgroundColor: "rgba(255,255,255,0.18)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
  filterBtnText: { color: "#fff", fontWeight: "700", fontSize: 12 },

  exportBtn: {
    backgroundColor: GREEN,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
  },
  exportBtnText: { color: "#fff", fontWeight: "700", fontSize: 12 },

  loadingBox:  { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  loadingText: { color: "#8fa3c8", fontSize: 14 },

  sectionTitle: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 6,
  },
  sectionTitleText: { color: BRAND, fontSize: 14, fontWeight: "800" },
  sectionTitleSub:  { color: "#8fa3c8", fontSize: 12 },

  cardsRow: { flexDirection: "row", gap: 8, paddingHorizontal: 16, marginBottom: 4 },
  summaryCard: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 12,
    borderLeftWidth: 4,
    elevation: 2,
    shadowColor: BRAND,
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
  },
  summaryCardLabel: { color: "#8fa3c8", fontSize: 10, fontWeight: "600", marginBottom: 4 },
  summaryCardValue: { fontSize: 15, fontWeight: "800", marginBottom: 2 },
  summaryCardCount: { color: "#8fa3c8", fontSize: 10 },

  activeFilterBadge: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 6,
    backgroundColor: "#fff3cd",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: "#ffc107",
  },
  activeFilterText: { color: "#856404", fontSize: 12, fontWeight: "600", flex: 1 },
  clearFilterText:  { color: "#b22222", fontSize: 12, fontWeight: "700", marginLeft: 8 },

  vehicleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#fff",
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 10,
    padding: 12,
    elevation: 1,
    shadowColor: BRAND,
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
  },
  vehicleRowLeft:  { gap: 2 },
  vehicleRowRight: { alignItems: "flex-end", gap: 2 },
  vehicleType:     { color: BRAND, fontWeight: "800", fontSize: 14 },
  vehicleCount:    { color: "#8fa3c8", fontSize: 11 },
  vehicleCash:     { color: GREEN, fontSize: 12, fontWeight: "600" },
  vehicleQr:       { color: "#1565c0", fontSize: 12, fontWeight: "600" },
  vehicleTotal:    { color: BRAND, fontSize: 15, fontWeight: "800" },

  userRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#fff",
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 10,
    padding: 12,
    elevation: 1,
    shadowColor: BRAND,
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
  },
  userAvatar: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: "#dce7ff", alignItems: "center", justifyContent: "center",
  },
  userAvatarText: { color: BRAND, fontWeight: "800", fontSize: 15 },
  userName:       { color: BRAND, fontWeight: "700", fontSize: 14 },
  userCount:      { color: "#8fa3c8", fontSize: 11, marginTop: 1 },
  userTotal:      { color: GREEN, fontSize: 16, fontWeight: "800" },

  billCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#fff",
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 12,
    padding: 12,
    elevation: 2,
    shadowColor: BRAND,
    shadowOpacity: 0.07,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
  },
  billCardIndex: {
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: "#dce7ff", alignItems: "center", justifyContent: "center",
  },
  billCardIndexText: { color: BRAND, fontWeight: "800", fontSize: 11 },
  billCardRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 3 },
  billVehicleNo: { color: BRAND, fontWeight: "800", fontSize: 14 },
  payBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  payBadgeText: { fontSize: 11, fontWeight: "700" },
  billSub:    { color: "#5a73a8", fontSize: 12, marginTop: 1 },
  billBy:     { color: "#8fa3c8", fontSize: 11, marginTop: 1 },
  billTime:   { color: "#8fa3c8", fontSize: 11, marginTop: 1 },
  billAmount: { color: GREEN, fontSize: 17, fontWeight: "800", minWidth: 60, textAlign: "right" },

  emptyState: { alignItems: "center", paddingTop: 40, paddingBottom: 20 },
  emptyIcon:  { fontSize: 44, marginBottom: 10 },
  emptyTitle: { color: BRAND, fontSize: 16, fontWeight: "700" },
  emptyText:  { color: "#8fa3c8", fontSize: 13, marginTop: 4, textAlign: "center", paddingHorizontal: 16 },

  // Filter modal
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,10,30,0.5)", justifyContent: "flex-end" },
  modalBox: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    maxHeight: "85%",
  },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 },
  modalTitle: { fontSize: 17, fontWeight: "800", color: BRAND },
  modalClose: {
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: "#eef2ff", alignItems: "center", justifyContent: "center",
  },

  filterLabel: { color: BRAND, fontSize: 12, fontWeight: "700", marginBottom: 6, marginTop: 4 },
  filterInput: {
    borderWidth: 1.5, borderColor: "#dce7ff", padding: 10, borderRadius: 10,
    marginBottom: 10, color: BRAND, fontSize: 15, backgroundColor: "#f8faff",
  },
  filterChip: {
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8,
    backgroundColor: "#eef2ff", borderWidth: 1.5, borderColor: "#dce7ff",
  },
  filterChipActive: { backgroundColor: BRAND, borderColor: BRAND },
  filterChipText:   { color: BRAND, fontWeight: "700", fontSize: 12 },

  resetBtn: {
    flex: 1, backgroundColor: "#eef2ff", borderRadius: 12,
    paddingVertical: 13, alignItems: "center",
  },
  applyBtn: {
    flex: 2, backgroundColor: BRAND, borderRadius: 12,
    paddingVertical: 13, alignItems: "center",
  },
});
