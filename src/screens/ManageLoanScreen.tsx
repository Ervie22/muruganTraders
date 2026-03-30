// src/screens/ManageLoansScreen.tsx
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
  Linking,
} from "react-native";
import {
  getFirestore,
  collection,
  doc,
  query,
  where,
  getDocs,
  getDoc,
  addDoc,
  updateDoc,
  onSnapshot,
  serverTimestamp,
  increment,
  orderBy,
  limit,
} from "@react-native-firebase/firestore";
import { useAuth } from "../auth/useAuth";
import RNBlobUtil from 'react-native-blob-util';
import Share from 'react-native-share';

type LoanType = "daily" | "weekly" | "monthly";
type TabType = "all" | LoanType;

export default function ManageLoansScreen() {
  const { profile, loading } = useAuth();
  const [loans, setLoans] = useState<any[]>([]);
  const [selectedLoan, setSelectedLoan] = useState<any>(null);
  const [dues, setDues] = useState<any[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [loadingDues, setLoadingDues] = useState(false);
  const [exportingPDF, setExportingPDF] = useState(false);

  // ─── Collect Amount Modal state ───────────────────────────────────────────
  const [collectModalVisible, setCollectModalVisible] = useState(false);
  const [collectingDue, setCollectingDue] = useState<any>(null);
  const [collectAmountInput, setCollectAmountInput] = useState("");
  const [collectAmountError, setCollectAmountError] = useState("");
  const [savingCollect, setSavingCollect] = useState(false);

  // Tab & search
  const [activeTab, setActiveTab] = useState<TabType>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Create loan modal state
  const [createVisible, setCreateVisible] = useState(false);
  const [consumers, setConsumers] = useState<any[]>([]);
  const [selectedConsumer, setSelectedConsumer] = useState<any | null>(null);
  const [newLoanAmount, setNewLoanAmount] = useState<string>("");
  const [newLoanType, setNewLoanType] = useState<LoanType>("daily");
  const [creatingLoan, setCreatingLoan] = useState(false);

  const [existingVisible, setExistingVisible] = useState(false);
  const [existingAmount, setExistingAmount] = useState("");
  const [existingLoanType, setExistingLoanType] = useState<LoanType>("daily");
  const [existingPaidDues, setExistingPaidDues] = useState("");
  const [existingCollectedAmount, setExistingCollectedAmount] = useState("");
  const [submittingExisting, setSubmittingExisting] = useState(false);

  // Consumer search inside modal
  const [consumerSearch, setConsumerSearch] = useState("");

  const getAmount = (data: any) => {
    const raw = data?.amount ?? data?.dueAmount ?? data?.due_amount ?? 0;
    const n = Number(raw);
    return isFinite(n) ? n : 0;
  };

  const openDialer = (mobile: string) => {
    const cleaned = mobile.replace(/\s+/g, "");
    if (!cleaned || cleaned === "N/A") return;
    Linking.openURL(`tel:${cleaned}`).catch(() =>
      Alert.alert("Error", "Unable to open dialer")
    );
  };

  const escapeHTML = (str: any) => {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  };

  // Load consumers
  useEffect(() => {
    const db = getFirestore();
    const q = query(
      collection(db, "users"),
      where("role", "==", "consumer"),
      where("deleted", "==", false)
    );
    const unsub = onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      setConsumers(list);
    });
    return () => unsub();
  }, []);

  // Fetch all ongoing loans
  useEffect(() => {
    const db = getFirestore();
    const loansQuery = query(collection(db, "loans"), where("completed", "==", false));
    const unsubscribe = onSnapshot(loansQuery, async (snapshot) => {
      try {
        const loanList: any[] = [];
        for (const loanDoc of snapshot.docs) {
          const loanData = { id: loanDoc.id, ...loanDoc.data() };

          const dueSnap = await getDocs(
            query(collection(db, "loanDue"), where("loanId", "==", loanDoc.id))
          );

          let paidAmount = 0;
          let pendingAmount = 0;
          let paidCount = 0;
          let pendingCount = 0;

          dueSnap.docs.forEach((d) => {
            const data = d.data();
            const amt = getAmount(data);
            if (data.paid) {
              paidAmount += amt;
              paidCount++;
            } else {
              pendingAmount += amt;
              pendingCount++;
            }
          });

          // Get mobile + location from consumer document
          const consumerDocSnap = await getDoc(doc(db, "users", (loanData as any).consumerId));
          const cData = consumerDocSnap.data();
          const mobile = cData?.mobile ?? cData?.phone ?? cData?.mobileNumber ?? "N/A";
          const location = cData?.location ?? cData?.area ?? cData?.address ?? "N/A";

          loanList.push({
            ...loanData,
            paidAmount,
            pendingAmount,
            paidCount,
            pendingCount,
            totalCount: paidCount + pendingCount,
            mobile,
            location,
          });
        }
        setLoans(loanList);
      } catch (err) {
        console.error("Error computing loan summaries:", err);
      }
    });
    return () => unsubscribe();
  }, []);

  // Filtered loans by tab + search
  const filteredLoans = useMemo(() => {
    let result = loans;
    if (activeTab !== "all") {
      result = result.filter((l) => l.loanType === activeTab);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter((l) =>
        (l.consumerName ?? "").toLowerCase().includes(q)
      );
    }
    return result;
  }, [loans, activeTab, searchQuery]);

  // Tab counts
  const tabCounts = useMemo(() => ({
    all: loans.length,
    daily: loans.filter((l) => l.loanType === "daily").length,
    weekly: loans.filter((l) => l.loanType === "weekly").length,
    monthly: loans.filter((l) => l.loanType === "monthly").length,
  }), [loans]);

  // View Dues
  const handleViewDues = async (loan: any) => {
    setSelectedLoan(loan);
    setModalVisible(true);
    setLoadingDues(true);
    try {
      const db = getFirestore();
      const dueSnap = await getDocs(
        query(collection(db, "loanDue"), where("loanId", "==", loan.id))
      );

      const duesList = dueSnap.docs.map((doc) => {
        const data = doc.data();
        const amount = getAmount(data);

        let dueDateStr = "N/A";
        let dueTimestamp: any = null;
        const rawDue = data.dueDate ?? data.due_date;

        const formatDDMMYYYY = (date: any) => {
          const d = new Date(date);
          const day = String(d.getDate()).padStart(2, "0");
          const month = String(d.getMonth() + 1).padStart(2, "0");
          const year = d.getFullYear();
          return `${day}/${month}/${year}`;
        };

        if (rawDue?.toDate) {
          dueTimestamp = rawDue.toDate();
          dueDateStr = formatDDMMYYYY(dueTimestamp);
        } else if (rawDue?.seconds) {
          dueTimestamp = new Date(rawDue.seconds * 1000);
          dueDateStr = formatDDMMYYYY(dueTimestamp);
        } else if (rawDue instanceof Date) {
          dueTimestamp = rawDue;
          dueDateStr = formatDDMMYYYY(dueTimestamp);
        } else if (typeof rawDue === "string") {
          dueDateStr = formatDDMMYYYY(rawDue);
        }

        return {
          id: doc.id,
          paid: !!data.paid,
          notGiven: !!data.notGiven,
          amount,
          collectedAmount: data.collectedAmount ?? 0,
          dueDate: dueDateStr,
          dueTimestamp,
          raw: data,
        };
      });

      duesList.sort((a, b) => {
        if (a.dueTimestamp && b.dueTimestamp) return a.dueTimestamp - b.dueTimestamp;
        return 0;
      });

      setDues(duesList);
    } catch (err) {
      console.error("Error loading dues:", err);
      setDues([]);
    } finally {
      setLoadingDues(false);
    }
  };

  // ─── Step 1: Open Collect Amount modal when "Mark Paid" is tapped ────────
  const openCollectModal = (due: any) => {
    setCollectingDue(due);
    setCollectAmountInput(String(due.amount));
    setCollectAmountError("");
    setCollectModalVisible(true);
  };

  // ─── Step 2: Confirm — validate, write to DB, update loan amount ─────────
  const confirmCollectPayment = async () => {
    const entered = collectAmountInput.trim();
    if (!entered || isNaN(Number(entered)) || Number(entered) <= 0) {
      setCollectAmountError("Please enter a valid collected amount.");
      return;
    }
    const collected = parseFloat(Number(entered).toFixed(2));

    setSavingCollect(true);
    try {
      const db = getFirestore();
      const loanId = selectedLoan?.id;

      await updateDoc(doc(db, "loanDue", collectingDue.id), {
        paid: true,
        notGiven: false,
        collectedAmount: collected,
        paidAt: serverTimestamp(),
      });

      if (loanId) {
        await updateDoc(doc(db, "loans", loanId), {
          collectedAmount: increment(collected),
        });
      }

      setCollectModalVisible(false);
      setCollectingDue(null);
      if (selectedLoan) await handleViewDues(selectedLoan);
    } catch (err) {
      console.error(err);
      Alert.alert("Error", "Failed to save collected amount. Please try again.");
    } finally {
      setSavingCollect(false);
    }
  };

  // ─── Revert Paid → Unpaid ────────────────────────────────────────────────
  const revertPaidStatus = async (due: any) => {
    Alert.alert(
      "Mark as Unpaid",
      `This will revert ₹${Number(due.collectedAmount || due.amount).toLocaleString()} back to the loan balance. Continue?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Revert",
          style: "destructive",
          onPress: async () => {
            try {
              const db = getFirestore();
              const loanId = selectedLoan?.id;
              const prevCollected = due.collectedAmount || due.amount;

              await updateDoc(doc(db, "loanDue", due.id), {
                paid: false,
                collectedAmount: 0,
                paidAt: null,
              });

              if (loanId) {
                await updateDoc(doc(db, "loans", loanId), {
                  loanAmount: increment(prevCollected),
                  collectedAmount: increment(-prevCollected),
                });
              }

              if (selectedLoan) await handleViewDues(selectedLoan);
            } catch (err) {
              console.error(err);
              Alert.alert("Error", "Failed to revert payment.");
            }
          },
        },
      ]
    );
  };

  // ─── Mark as Not Given ───
  const markNotGiven = async (dueId: string, currentNotGiven: boolean) => {
    setDues((prev) =>
      prev.map((d) =>
        d.id === dueId ? { ...d, notGiven: !currentNotGiven, paid: false } : d
      )
    );

    try {
      const db = getFirestore();
      await updateDoc(doc(db, "loanDue", dueId), {
        notGiven: !currentNotGiven,
        paid: false,
        collectedAmount: 0,
        notGivenAt: !currentNotGiven ? serverTimestamp() : null,
      });

      const q = query(
        collection(db, "loanDue"),
        where("loanId", "==", selectedLoan.id),
        orderBy("dueDate", "desc"),
        limit(1)
      );
      const snapshot = await getDocs(q);
      if (!snapshot.empty) {
        const lastDoc = snapshot.docs[0];
        const lastData = lastDoc.data();

        let nextDueDate = new Date();
        if (lastData?.dueDate) {
          const lastDate = lastData.dueDate.toDate();

          if (lastData.loanType === "daily") {
            lastDate.setDate(lastDate.getDate() + 1);
          } else if (lastData.loanType === "weekly") {
            lastDate.setDate(lastDate.getDate() + 7);
          } else if (lastData.loanType === "monthly") {
            lastDate.setMonth(lastDate.getMonth() + 1);
          }

          nextDueDate = lastDate;
        }

        await addDoc(collection(db, "loanDue"), {
          loanId: lastData.loanId ?? "",
          consumerId: lastData.consumerId ?? "",
          consumerName: lastData.consumerName ?? "",
          loanAmount: lastData.loanAmount ?? 0,
          principalAmount: lastData.principalAmount ?? 0,
          collectedAmount: 0,
          loanType: lastData.loanType ?? "daily",
          dueDate: nextDueDate,
          completed: false,
          createdBy: profile?.name ?? "admin",
          createdAt: serverTimestamp(),
        });
      }

      if (selectedLoan) await handleViewDues(selectedLoan);
    } catch (err) {
      console.error(err);
      setDues((prev) =>
        prev.map((d) =>
          d.id === dueId ? { ...d, notGiven: currentNotGiven } : d
        )
      );
      Alert.alert("Error", "Failed to update due status");
    }
  };

  // ─── Export Collection Reports ────────────────────────────────────────────
  // FIX 1: Fetch location from users collection using loans.consumerId
  // FIX 2: Sort rows by location before rendering
  // FIX 3: Write full HTML to a temp file and share the file (not raw string)
  const exportCollectionPDFs = async () => {
    setExportingPDF(true);
    try {
      const db = getFirestore();
      const today = new Date();
      const todayStr = today.toLocaleDateString("en-IN", {
        day: "2-digit", month: "2-digit", year: "numeric",
      });

      const startOfToday = new Date(today);
      startOfToday.setHours(0, 0, 0, 0);

      const endOfToday = new Date(startOfToday);
      endOfToday.setDate(endOfToday.getDate() + 1);

      const startOfWeek = new Date(today);
      const dow = today.getDay();
      startOfWeek.setDate(today.getDate() + (dow === 0 ? -6 : 1 - dow));
      startOfWeek.setHours(0, 0, 0, 0);

      const paidDuesSnap = await getDocs(
        query(
          collection(db, "loanDue"),
          where("dueDate", ">=", startOfToday),
          where("dueDate", "<", endOfToday)
        )
      );

      type CollectionRow = {
        consumerName: string;
        loanType: string;
        loanAmount: number;
        dueAmount: number;
        collectedAmount: number;
        dueDate: string;
        location: string;       // ← NEW: location from users collection
      };

      const dailyRows: CollectionRow[] = [];
      const weeklyRows: CollectionRow[] = [];

      for (const dueDoc of paidDuesSnap.docs) {
        const data = dueDoc.data();

        const loanSnap = await getDoc(doc(db, "loans", data.loanId));
        const loanData = loanSnap.data();
        if (!loanData) continue;

        const typeLoan = loanData.loanType ?? "daily";

        // ── FIX: fetch user doc using loans.consumerId to get location ──
        const consumerId = loanData.consumerId ?? data.consumerId ?? "";
        let location = "N/A";
        if (consumerId) {
          try {
            const userSnap = await getDoc(doc(db, "users", consumerId));
            const userData = userSnap.data();
            // Try common field names for location
            location =
              userData?.location ??
              userData?.area ??
              userData?.address ??
              userData?.city ??
              userData?.locality ??
              "N/A";
          } catch (_) {
            location = "N/A";
          }
        }

        const fmt = (d: Date) =>
          `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;

        const rawDue = data.dueDate ?? data.due_date;
        let dueDateStr = "N/A";
        if (rawDue?.toDate) dueDateStr = fmt(rawDue.toDate());
        else if (rawDue?.seconds) dueDateStr = fmt(new Date(rawDue.seconds * 1000));

        const row: CollectionRow = {
          consumerName: loanData.consumerName ?? "Unknown",
          loanType: typeLoan,
          loanAmount: loanData.loanAmount ?? 0,
          dueAmount: getAmount(data),
          collectedAmount: data.collectedAmount ?? getAmount(data),
          dueDate: dueDateStr,
          location: String(location),
        };

        if (typeLoan === "daily") dailyRows.push(row);
        if (typeLoan === "weekly") weeklyRows.push(row);
      }

      // ── FIX: sort rows by location (alphabetically) ──────────────────
      const sortByLocation = (rows: CollectionRow[]) =>
        [...rows].sort((a, b) =>
          (a.location ?? "").localeCompare(b.location ?? "", "en-IN", { sensitivity: "base" })
        );

      const sortedDaily = sortByLocation(dailyRows);
      const sortedWeekly = sortByLocation(weeklyRows);

      // ── Build table rows HTML ─────────────────────────────────────────
      const buildTableBody = (rows: CollectionRow[]): string => {
        if (rows.length === 0) {
          return `<tr><td colspan="6" style="text-align:center;color:#888;padding:24px;">No records found for this period</td></tr>`;
        }

        let totalDue = 0;
        let totalCollected = 0;

        // Accumulate totals first so footer row is correct
        rows.forEach((r) => {
          totalDue += r.dueAmount;
          totalCollected += r.collectedAmount;
        });

        const rowsHTML = rows
          .map((r, i) => {
            return `<tr style="background:${i % 2 === 0 ? "#fff" : "#f8f9ff"}">
              <td style="padding:9px 11px;border-bottom:1px solid #eee">${i + 1}</td>
              <td style="padding:9px 11px;border-bottom:1px solid #eee;font-weight:600">${escapeHTML(r.consumerName)}</td>
              <td style="padding:9px 11px;border-bottom:1px solid #eee;color:#5a73a8">${escapeHTML(r.location)}</td>
              <td style="padding:9px 11px;border-bottom:1px solid #eee;text-align:right">Rs.${Number(r.loanAmount).toLocaleString("en-IN")}</td>
              <td style="padding:9px 11px;border-bottom:1px solid #eee;text-align:right">Rs.${Number(r.dueAmount).toLocaleString("en-IN")}</td>
              <td style="padding:9px 11px;border-bottom:1px solid #eee;text-align:right;color:#0b6623;font-weight:700">Rs.${Number(r.collectedAmount).toLocaleString("en-IN")}</td>
            </tr>`;
          })
          .join("");

        const footerRow = `<tr style="background:#eef2ff;font-weight:800">
          <td colspan="4" style="padding:10px 11px;text-align:right;border-top:2px solid #001f5b">TOTAL</td>
          <td style="padding:10px 11px;text-align:right;border-top:2px solid #001f5b">Rs.${totalDue.toLocaleString("en-IN")}</td>
          <td style="padding:10px 11px;text-align:right;border-top:2px solid #001f5b;color:#0b6623">Rs.${totalCollected.toLocaleString("en-IN")}</td>
        </tr>`;

        return rowsHTML + footerRow;
      };

      // ── Build complete HTML document ──────────────────────────────────
      const buildHTML = (
        title: string,
        subtitle: string,
        rows: CollectionRow[]
      ): string => {
        const totalDue = rows.reduce((s, r) => s + r.dueAmount, 0);
        const totalCollected = rows.reduce((s, r) => s + r.collectedAmount, 0);

        return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHTML(title)}</title>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:Arial,sans-serif;font-size:13px;color:#1a1a2e;background:#fff}
    .hdr{background:#001f5b;padding:20px 24px}
    .hdr h1{color:#fff;font-size:18px;font-weight:800}
    .hdr p{color:#8fa9e0;font-size:12px;margin-top:3px}
    .meta{display:flex;justify-content:space-between;padding:10px 24px;background:#f0f4ff;border-bottom:2px solid #dce7ff}
    .meta span{font-size:10px;color:#5a73a8}
    .meta strong{display:block;color:#001f5b;font-size:12px;margin-top:1px}
    .cards{display:flex;gap:12px;padding:14px 24px}
    .card{flex:1;padding:10px 14px;border-radius:8px;border-left:4px solid #001f5b;background:#f0f4ff}
    .card.g{border-color:#0b6623;background:#f0fdf4}
    .card small{font-size:10px;color:#5a73a8}
    .card strong{display:block;font-size:16px;font-weight:800;color:#001f5b;margin-top:2px}
    .card.g strong{color:#0b6623}
    h2{padding:10px 24px 6px;font-size:13px;font-weight:700;color:#001f5b}
    table{width:calc(100% - 48px);margin:0 24px;border-collapse:collapse}
    thead tr{background:#001f5b}
    th{color:#fff;padding:9px 11px;text-align:left;font-size:11px;font-weight:700}
    th:nth-child(4),th:nth-child(5),th:nth-child(6){text-align:right}
    .foot{margin-top:20px;padding:12px 24px;text-align:center;color:#8fa3c8;font-size:10px;border-top:1px solid #eef2ff}
    @media print{
      body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
    }
  </style>
</head>
<body>
  <div class="hdr">
    <h1>Loan Manager &mdash; ${escapeHTML(title)}</h1>
    <p>${escapeHTML(subtitle)}</p>
  </div>
  <div class="meta">
    <div><span>Generated</span><strong>${escapeHTML(todayStr)}</strong></div>
    <div><span>Records</span><strong>${rows.length}</strong></div>
  </div>
  <div class="cards">
    <div class="card">
      <small>Total Due Amount</small>
      <strong>Rs.${totalDue.toLocaleString("en-IN")}</strong>
    </div>
    <div class="card g">
      <small>Total Collected</small>
      <strong>Rs.${totalCollected.toLocaleString("en-IN")}</strong>
    </div>
  </div>
  <h2>Collection Details (Sorted by Location)</h2>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Consumer Name</th>
        <th>Location</th>
        <th>Loan Amount</th>
        <th>Due Amt</th>
        <th>Collected</th>
      </tr>
    </thead>
    <tbody>${buildTableBody(rows)}</tbody>
  </table>
  <div class="foot">
    Loan Manager &bull; ${new Date().toLocaleString("en-IN")} &bull; Sorted by location
  </div>
</body>
</html>`;
      };

      const weekStart = startOfWeek.toLocaleDateString("en-IN", {
        day: "2-digit", month: "2-digit", year: "numeric",
      });

      const dailyHTML = buildHTML(
        "Daily Collection Report",
        `Collections for ${todayStr}`,
        sortedDaily
      );
      const weeklyHTML = buildHTML(
        "Weekly Collection Report",
        `Collections from ${weekStart} to ${todayStr}`,
        sortedWeekly
      );

      // ── FIX: Write HTML to a temp file, then share the file ──────────
      // Sharing raw HTML string via Share.open truncates content.
      // Writing to a .html file and sharing the file path is reliable.
      const writeHTMLFile = async (html: string, filename: string): Promise<string> => {
        const dir = RNBlobUtil.fs.dirs.CacheDir;
        const path = `${dir}/${filename}_${Date.now()}.html`;
        await RNBlobUtil.fs.writeFile(path, html, "utf8");
        return path;
      };

      Alert.alert(
        "Export Collection Reports",
        `Daily: ${sortedDaily.length} records\nWeekly: ${sortedWeekly.length} records`,
        [
          {
            text: "📅 Daily Report",
            onPress: async () => {
              try {
                const filePath = await writeHTMLFile(dailyHTML, "daily_collection");
                await Share.open({
                  title: "Daily Collection Report",
                  url: `file://${filePath}`,
                  type: "text/html",
                  subject: `Daily Collection Report - ${todayStr}`,
                });
              } catch (e: any) {
                if (e?.message !== "User did not share") {
                  console.error("Daily export error:", e);
                  Alert.alert("Error", e?.message ?? "Failed to export daily report");
                }
              }
            },
          },
          {
            text: "📆 Weekly Report",
            onPress: async () => {
              try {
                const filePath = await writeHTMLFile(weeklyHTML, "weekly_collection");
                await Share.open({
                  title: "Weekly Collection Report",
                  url: `file://${filePath}`,
                  type: "text/html",
                  subject: `Weekly Collection Report - ${weekStart} to ${todayStr}`,
                });
              } catch (e: any) {
                if (e?.message !== "User did not share") {
                  console.error("Weekly export error:", e);
                  Alert.alert("Error", e?.message ?? "Failed to export weekly report");
                }
              }
            },
          },
          {
            text: "Cancel",
            style: "cancel",
          },
        ]
      );
    } catch (err: any) {
      console.error("Export error:", err);
      Alert.alert("Export Failed", err?.message ?? "Could not generate reports. Please try again.");
    } finally {
      setExportingPDF(false);
    }
  };

  // Create Loan
  const openCreateModal = () => {
    setSelectedConsumer(null);
    setNewLoanAmount("");
    setNewLoanType("daily");
    setConsumerSearch("");
    setCreateVisible(true);
  };

  const createLoan = async () => {
    if (!selectedConsumer) { alert("Please select a consumer"); return; }
    const amountNum = Number(newLoanAmount);
    if (!amountNum || amountNum <= 0) { alert("Enter a valid loan amount"); return; }

    setCreatingLoan(true);
    try {
      const db = getFirestore();
      const loanDocRef = await addDoc(collection(db, "loans"), {
        consumerId: selectedConsumer.id,
        consumerName: selectedConsumer.name,
        loanAmount: amountNum,
        principalAmount: amountNum,
        collectedAmount: 0,
        loanType: newLoanType,
        completed: false,
        createdBy: profile.name,
        createdAt: serverTimestamp(),
      });

      const parts = newLoanType === "daily" ? 100 : newLoanType === "weekly" ? 10 : 5;
      const eachDue = parseFloat((amountNum / parts).toFixed(2));

      const batchCreates: Promise<any>[] = [];
      for (let i = 1; i <= parts; i++) {
        const dueDate = new Date();
        if (newLoanType === "daily") dueDate.setDate(dueDate.getDate() + i);
        else if (newLoanType === "weekly") dueDate.setDate(dueDate.getDate() + i * 7);
        else dueDate.setMonth(dueDate.getMonth() + i);

        batchCreates.push(addDoc(collection(db, "loanDue"), {
          loanId: loanDocRef.id,
          consumerId: selectedConsumer.id,
          dueDate,
          amount: eachDue,
          collectedAmount: 0,
          paid: false,
          notGiven: false,
          createdAt: serverTimestamp(),
        }));
      }

      await Promise.all(batchCreates);
      alert("Loan created and dues generated successfully");
      setCreateVisible(false);
    } catch (err) {
      console.error(err);
      alert("Failed to create loan");
    } finally {
      setCreatingLoan(false);
    }
  };

  // ─── Create Existing Loan ─────────────────────────────────────────────────
  const createExistingLoan = async () => {
    try {
      if (!selectedConsumer) { alert("Select consumer"); return; }

      const amtNum = Number(existingAmount);
      const paidNum = Number(existingPaidDues);
      const enteredCollected = Number(existingCollectedAmount);

      if (!amtNum || amtNum <= 0) { alert("Enter valid amount"); return; }
      if (isNaN(paidNum) || paidNum < 0) { alert("Enter valid paid dues"); return; }
      if (isNaN(enteredCollected) || enteredCollected < 0) {
        alert("Enter a valid collected amount");
        return;
      }
      if (enteredCollected > amtNum) {
        alert("Collected amount cannot exceed loan amount");
        return;
      }

      const totalDues =
        existingLoanType === "daily" ? 100 :
        existingLoanType === "weekly" ? 10 : 5;

      const pendingDues = totalDues - paidNum;
      if (pendingDues <= 0) { alert("Paid dues exceeds allowed limit"); return; }

      setSubmittingExisting(true);

      const db = getFirestore();
      const eachAmount = parseFloat((amtNum / totalDues).toFixed(2));

      const ref = await addDoc(collection(db, "loans"), {
        consumerId: selectedConsumer.id,
        consumerName: selectedConsumer.name,
        loanAmount: amtNum,
        principalAmount: parseFloat((amtNum - enteredCollected).toFixed(2)),
        collectedAmount: parseFloat(enteredCollected.toFixed(2)),
        loanType: existingLoanType,
        completed: false,
        createdBy: profile.name,
        createdAt: serverTimestamp(),
        paidDues: paidNum,
        pendingDues: pendingDues,
      });

      const dueCreates: Promise<any>[] = [];
      let currentDate = new Date();

      for (let i = 1; i <= pendingDues; i++) {
        let dueDate = new Date(currentDate);

        if (existingLoanType === "daily") {
          dueDate.setDate(currentDate.getDate() + i);
        }
        if (existingLoanType === "weekly") {
          let nextMonday = new Date(currentDate);
          nextMonday.setDate(currentDate.getDate() + ((8 - currentDate.getDay()) % 7 || 7));
          currentDate = new Date(nextMonday);
          dueDate = nextMonday;
        }
        if (existingLoanType === "monthly") {
          dueDate.setMonth(currentDate.getMonth() + i);
        }

        dueCreates.push(addDoc(collection(db, "loanDue"), {
          loanId: ref.id,
          consumerId: selectedConsumer.id,
          dueDate,
          amount: eachAmount,
          collectedAmount: 0,
          paid: false,
          notGiven: false,
          createdAt: serverTimestamp(),
        }));
      }

      await Promise.all(dueCreates);
      alert("Existing loan created successfully");
      setExistingVisible(false);
    } catch (e) {
      console.error(e);
      alert("Failed to create existing loan");
    } finally {
      setSubmittingExisting(false);
    }
  };

  // Filtered consumers in modal
  const filteredConsumers = useMemo(() => {
    if (!consumerSearch.trim()) return consumers;
    return consumers.filter((c) =>
      (c.name ?? "").toLowerCase().includes(consumerSearch.toLowerCase())
    );
  }, [consumers, consumerSearch]);

  const getLoanTypeColor = (type: string) => {
    if (type === "daily") return { bg: "#e8f5e9", text: "#2e7d32", border: "#a5d6a7" };
    if (type === "weekly") return { bg: "#e3f2fd", text: "#1565c0", border: "#90caf9" };
    return { bg: "#fff3e0", text: "#e65100", border: "#ffcc80" };
  };

  const getLoanTypeIcon = (type: string) => {
    if (type === "daily") return "📅";
    if (type === "weekly") return "📆";
    return "🗓️";
  };

  const TABS: { key: TabType; label: string }[] = [
    { key: "all", label: "All" },
    { key: "daily", label: "Daily" },
    { key: "weekly", label: "Weekly" },
    { key: "monthly", label: "Monthly" },
  ];

  const ConsumerPicker = ({
    onSelect,
    selectedId,
  }: {
    onSelect: (c: any) => void;
    selectedId?: string;
  }) => (
    <View>
      <View style={styles.searchRow}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          value={consumerSearch}
          onChangeText={setConsumerSearch}
          placeholder="Search consumer..."
          placeholderTextColor="#aaa"
          style={styles.consumerSearchInput}
        />
      </View>
      <ScrollView style={{ maxHeight: 130, marginBottom: 8 }}>
        {filteredConsumers.map((c) => (
          <TouchableOpacity
            key={c.id}
            onPress={() => onSelect(c)}
            style={[
              styles.consumerItem,
              selectedId === c.id && styles.consumerItemSelected,
            ]}
          >
            <View style={styles.consumerAvatar}>
              <Text style={styles.consumerAvatarText}>
                {(c.name ?? "?")[0].toUpperCase()}
              </Text>
            </View>
            <View>
              <Text style={[styles.consumerName, selectedId === c.id && { color: "#fff" }]}>
                {c.name}
              </Text>
              {(c.mobile || c.phone) && (
                <Text style={[styles.consumerPhone, selectedId === c.id && { color: "#cce0ff" }]}>
                  {c.mobile ?? c.phone}
                </Text>
              )}
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#001f5b" />

      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Loan Manager</Text>
          <Text style={styles.headerSub}>{loans.length} active loans</Text>
        </View>
        <View style={styles.headerButtons}>
          <TouchableOpacity style={styles.newBtn} onPress={openCreateModal}>
            <Text style={styles.newBtnText}>+ N</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.newBtn, { backgroundColor: "#1a4db5" }]}
            onPress={() => {
              setSelectedConsumer(null);
              setConsumerSearch("");
              setExistingAmount("");
              setExistingLoanType("daily");
              setExistingPaidDues("");
              setExistingCollectedAmount("");
              setExistingVisible(true);
            }}
          >
            <Text style={styles.newBtnText}>+ E</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.newBtn, { backgroundColor: "#0b6623" }]}
            onPress={exportCollectionPDFs}
            disabled={exportingPDF}
          >
            {exportingPDF ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.newBtnText}>📄 </Text>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Search Bar */}
      <View style={styles.searchBarContainer}>
        <Text style={styles.searchBarIcon}>🔍</Text>
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search by customer name..."
          placeholderTextColor="#8fa3c8"
          style={styles.searchBar}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery("")}>
            <Text style={{ color: "#8fa3c8", fontSize: 18, paddingRight: 8 }}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabsContainer}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8, alignItems: "center" }}
      >
        {TABS.map((tab) => (
          <TouchableOpacity
            key={tab.key}
            onPress={() => setActiveTab(tab.key)}
            style={[styles.tab, activeTab === tab.key && styles.tabActive]}
          >
            <Text style={[styles.tabText, activeTab === tab.key && styles.tabTextActive]}>
              {tab.label}
            </Text>
            <View style={[styles.tabBadge, activeTab === tab.key && styles.tabBadgeActive]}>
              <Text style={[styles.tabBadgeText, activeTab === tab.key && styles.tabBadgeTextActive]}>
                {tabCounts[tab.key]}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Loans List */}
      <ScrollView style={styles.scrollArea} contentContainerStyle={{ paddingBottom: 32, paddingHorizontal: 16 }}>
        {filteredLoans.length === 0 && (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>📋</Text>
            <Text style={styles.emptyText}>No loans found</Text>
            <Text style={styles.emptySubText}>
              {searchQuery ? `No results for "${searchQuery}"` : "No active loans in this category"}
            </Text>
          </View>
        )}

        {filteredLoans.map((loan) => {
          const typeColor = getLoanTypeColor(loan.loanType);
          const progress = loan.totalCount > 0 ? loan.paidCount / loan.totalCount : 0;

          return (
            <View key={loan.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.cardAvatar}>
                  <Text style={styles.cardAvatarText}>
                    {(loan.consumerName ?? "?")[0].toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardName}>{loan.consumerName}</Text>
                  <View style={styles.cardMobileRow}>
                    <Text style={styles.cardMobileIcon}>📞</Text>
                    <TouchableOpacity onPress={() => openDialer(loan.mobile ?? "")}>
                      <Text style={[styles.cardMobile, loan.mobile && loan.mobile !== "N/A" && styles.cardMobileTappable]}>
                        {loan.mobile ?? "N/A"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  {loan.location && loan.location !== "N/A" && (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 3, marginTop: 2 }}>
                      <Text style={{ fontSize: 10 }}>📍</Text>
                      <Text style={{ color: "#8fa3c8", fontSize: 11 }}>{loan.location}</Text>
                    </View>
                  )}
                </View>
                <View style={[styles.loanTypeBadge, { backgroundColor: typeColor.bg, borderColor: typeColor.border }]}>
                  <Text style={{ fontSize: 12 }}>{getLoanTypeIcon(loan.loanType)}</Text>
                  <Text style={[styles.loanTypeText, { color: typeColor.text }]}>
                    {loan.loanType.charAt(0).toUpperCase() + loan.loanType.slice(1)}
                  </Text>
                </View>
              </View>

              <View style={styles.cardDivider} />

              <View style={styles.amountRow}>
                <View style={styles.amountBlock}>
                  <Text style={styles.amountLabel}>Loan Amount</Text>
                  <Text style={styles.amountValue}>₹{Number(loan.loanAmount || 0).toLocaleString()}</Text>
                </View>
                <View style={[styles.amountBlock, styles.amountBlockMid]}>
                  <Text style={styles.amountLabel}>Collected</Text>
                  <Text style={[styles.amountValue, { color: "#0b6623" }]}>
                    ₹{Number(loan.collectedAmount || loan.paidAmount || 0).toLocaleString()}
                  </Text>
                </View>
                <View style={[styles.amountBlock, styles.amountBlockMid]}>
                  <Text style={styles.amountLabel}>Principal</Text>
                  <Text style={[styles.amountValue, { color: "#b22222" }]}>
                    ₹{Number((loan.loanAmount ?? 0) - (loan.collectedAmount ?? 0)).toLocaleString()}
                  </Text>
                </View>
              </View>

              <View style={styles.progressContainer}>
                <View style={[styles.progressBar, { width: `${Math.round(progress * 100)}%` as any }]} />
              </View>

              <View style={styles.countRow}>
                <View style={styles.countChip}>
                  <View style={[styles.countDot, { backgroundColor: "#0b6623" }]} />
                  <Text style={styles.countText}>{loan.paidCount} Paid</Text>
                </View>
                <Text style={styles.countSlash}>/</Text>
                <View style={styles.countChip}>
                  <View style={[styles.countDot, { backgroundColor: "#b22222" }]} />
                  <Text style={styles.countText}>{loan.pendingCount} Remaining</Text>
                </View>
                <Text style={styles.countTotal}>of {loan.totalCount}</Text>
              </View>

              <TouchableOpacity style={styles.viewButton} onPress={() => handleViewDues(loan)}>
                <Text style={styles.viewButtonText}>View Dues →</Text>
              </TouchableOpacity>
            </View>
          );
        })}
      </ScrollView>

      {/* ─── View Dues Modal ─── */}
      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalHeader}>Loan Dues</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.modalCloseX}>
                <Text style={{ color: "#001f5b", fontWeight: "700", fontSize: 16 }}>✕</Text>
              </TouchableOpacity>
            </View>

            {selectedLoan && (
              <View style={styles.modalLoanInfo}>
                <View style={styles.modalLoanInfoRow}>
                  <View style={styles.modalAvatar}>
                    <Text style={styles.modalAvatarText}>
                      {(selectedLoan.consumerName ?? "?")[0].toUpperCase()}
                    </Text>
                  </View>
                  <View>
                    <Text style={styles.modalLoanName}>{selectedLoan.consumerName}</Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
                      <Text style={{ fontSize: 11 }}>📞</Text>
                      <TouchableOpacity onPress={() => openDialer(selectedLoan.mobile ?? "")}>
                        <Text style={[
                          { color: "#5a73a8", fontSize: 12 },
                          selectedLoan.mobile && selectedLoan.mobile !== "N/A" && { color: "#1a4db5", textDecorationLine: "underline" }
                        ]}>
                          {selectedLoan.mobile ?? "N/A"}
                        </Text>
                      </TouchableOpacity>
                      <Text style={{ color: "#ccc", fontSize: 12 }}>·</Text>
                      <Text style={{ color: "#5a73a8", fontSize: 12 }}>
                        {selectedLoan.loanType} · ₹{Number(selectedLoan.loanAmount || 0).toLocaleString()}
                      </Text>
                    </View>
                  </View>
                </View>
                <View style={styles.modalCountRow}>
                  <View style={[styles.modalCountChip, { backgroundColor: "#e8f5e9" }]}>
                    <Text style={{ color: "#0b6623", fontWeight: "700" }}>✓ {selectedLoan.paidCount} Paid</Text>
                  </View>
                  <View style={[styles.modalCountChip, { backgroundColor: "#fdecea" }]}>
                    <Text style={{ color: "#b22222", fontWeight: "700" }}>○ {selectedLoan.pendingCount} Pending</Text>
                  </View>
                </View>
              </View>
            )}

            {loadingDues ? (
              <ActivityIndicator size="large" color="#001f5b" style={{ marginVertical: 20 }} />
            ) : (
              <ScrollView style={styles.modalScroll} contentContainerStyle={{ paddingBottom: 12 }}>
                {dues.length === 0 ? (
                  <Text style={{ color: "#666", textAlign: "center", padding: 16 }}>No dues available.</Text>
                ) : (
                  dues.map((due, index) => (
                    <View
                      key={due.id}
                      style={[
                        styles.dueRow,
                        {
                          backgroundColor: due.paid ? "#f0fdf4" : due.notGiven ? "#fffbeb" : "#fff8f8",
                          borderColor: due.notGiven ? "#fcd34d" : "#f0f0f0",
                        },
                      ]}
                    >
                      <View style={styles.dueRowHeader}>
                        <View style={[
                          styles.dueIndexBadge,
                          { backgroundColor: due.paid ? "#0b6623" : due.notGiven ? "#b45309" : "#001f5b" }
                        ]}>
                          <Text style={{ color: "#fff", fontSize: 11, fontWeight: "700" }}>{index + 1}</Text>
                        </View>
                        <View style={styles.dueDateBlock}>
                          <Text style={styles.dueDateLabel}>Due Date</Text>
                          <Text style={styles.dueDateValue}>{due.dueDate}</Text>
                        </View>
                        <View style={{ alignItems: "flex-end" }}>
                          <Text style={styles.dueAmountValue}>₹{Number(due.amount).toLocaleString()}</Text>
                          {due.paid && due.collectedAmount > 0 && (
                            <Text style={{ color: "#0b6623", fontSize: 11, marginTop: 1 }}>
                              Collected: ₹{Number(due.collectedAmount).toLocaleString()}
                            </Text>
                          )}
                          <View style={[
                            styles.dueStatusChip,
                            { backgroundColor: due.paid ? "#d9fcd9" : due.notGiven ? "#fef3c7" : "#ffeaea" }
                          ]}>
                            <Text style={{
                              color: due.paid ? "#0b6623" : due.notGiven ? "#b45309" : "#b22222",
                              fontSize: 11,
                              fontWeight: "700"
                            }}>
                              {due.paid ? "✓ Paid" : due.notGiven ? "⚠ Not Given" : "⏳ Pending"}
                            </Text>
                          </View>
                        </View>
                      </View>

                      <View style={styles.dueActionsRow}>
                        <TouchableOpacity
                          style={[
                            styles.toggleBtn,
                            { flex: 1, backgroundColor: due.paid ? "#fdecea" : "#e8f5e9", marginRight: 6 }
                          ]}
                          onPress={() => due.paid ? revertPaidStatus(due) : openCollectModal(due)}
                        >
                          <Text style={{ color: due.paid ? "#b22222" : "#0b6623", fontWeight: "700", fontSize: 12 }}>
                            {due.paid ? "✕ Mark Unpaid" : "✓ Mark Paid"}
                          </Text>
                        </TouchableOpacity>

                        {!due.paid && (
                          <TouchableOpacity
                            style={[
                              styles.toggleBtn,
                              {
                                flex: 1,
                                backgroundColor: due.notGiven ? "#fef3c7" : "#fff7e6",
                                borderWidth: 1.5,
                                borderColor: due.notGiven ? "#f59e0b" : "#fde68a",
                              }
                            ]}
                            onPress={() => markNotGiven(due.id, due.notGiven)}
                          >
                            <Text style={{ color: due.notGiven ? "#b45309" : "#92400e", fontWeight: "700", fontSize: 12 }}>
                              {due.notGiven ? "↩ Revert" : "⚠ Not Given"}
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>
            )}

            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.closeButton}>
              <Text style={styles.closeButtonText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── Create Loan Modal ─── */}
      <Modal visible={createVisible} transparent animationType="slide" onRequestClose={() => setCreateVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalHeader}>Create New Loan</Text>
              <TouchableOpacity onPress={() => setCreateVisible(false)} style={styles.modalCloseX}>
                <Text style={{ color: "#001f5b", fontWeight: "700", fontSize: 16 }}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Select Consumer</Text>
            <ConsumerPicker onSelect={(c) => setSelectedConsumer(c)} selectedId={selectedConsumer?.id} />

            <Text style={styles.fieldLabel}>Loan Amount</Text>
            <TextInput
              value={newLoanAmount}
              onChangeText={setNewLoanAmount}
              placeholder="Enter loan amount"
              placeholderTextColor="#aaa"
              keyboardType="numeric"
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Loan Type</Text>
            <View style={styles.typeRow}>
              {(["daily", "weekly", "monthly"] as const).map((t) => (
                <TouchableOpacity
                  key={t}
                  onPress={() => setNewLoanType(t)}
                  style={[styles.typeChip, newLoanType === t && styles.typeChipActive]}
                >
                  <Text style={styles.typeChipIcon}>{getLoanTypeIcon(t)}</Text>
                  <Text style={[styles.typeChipText, newLoanType === t && { color: "#fff" }]}>
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity onPress={createLoan} style={styles.submitButton} disabled={creatingLoan}>
              {creatingLoan ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitButtonText}>Create Loan</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── Existing Loan Modal ─── */}
      <Modal
        visible={existingVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setExistingVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { maxHeight: '90%' }]}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 20 }}
            >
              <View style={styles.modalHeaderRow}>
                <Text style={styles.modalHeader}>Add Existing Loan</Text>
                <TouchableOpacity
                  onPress={() => setExistingVisible(false)}
                  style={styles.modalCloseX}
                >
                  <Text style={{ color: "#001f5b", fontWeight: "700", fontSize: 16 }}>✕</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel}>Select Consumer</Text>
              <ConsumerPicker
                onSelect={(c) => setSelectedConsumer(c)}
                selectedId={selectedConsumer?.id}
              />

              <Text style={styles.fieldLabel}>Loan Amount</Text>
              <TextInput
                value={existingAmount}
                onChangeText={setExistingAmount}
                placeholder="Enter loan amount"
                placeholderTextColor="#aaa"
                keyboardType="numeric"
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>Loan Type</Text>
              <View style={styles.typeRow}>
                {(["daily", "weekly", "monthly"] as const).map((t) => (
                  <TouchableOpacity
                    key={t}
                    onPress={() => setExistingLoanType(t)}
                    style={[
                      styles.typeChip,
                      existingLoanType === t && styles.typeChipActive
                    ]}
                  >
                    <Text style={styles.typeChipIcon}>{getLoanTypeIcon(t)}</Text>
                    <Text
                      style={[
                        styles.typeChipText,
                        existingLoanType === t && { color: "#fff" }
                      ]}
                    >
                      {t.charAt(0).toUpperCase() + t.slice(1)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>Already Paid Dues</Text>
              <TextInput
                value={existingPaidDues}
                onChangeText={setExistingPaidDues}
                placeholder="Enter number of paid dues"
                placeholderTextColor="#aaa"
                keyboardType="numeric"
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>
                Already Collected Amount{" "}
                <Text style={{ color: "#b22222" }}>*</Text>
              </Text>
              <View style={styles.collectInputWrapper}>
                <Text style={styles.collectRupeeSymbol}>₹</Text>
                <TextInput
                  value={existingCollectedAmount}
                  onChangeText={setExistingCollectedAmount}
                  placeholder="0"
                  placeholderTextColor="#bbb"
                  keyboardType="decimal-pad"
                  style={[styles.collectInput, { fontSize: 18, paddingVertical: 10 }]}
                />
              </View>

              <Text style={styles.existingCollectedHint}>
                💡 Amount already collected from this loan before entry into the system.
              </Text>

              <TouchableOpacity
                onPress={createExistingLoan}
                style={[styles.submitButton, { marginTop: 14 }]}
                disabled={submittingExisting}
              >
                {submittingExisting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.submitButtonText}>Submit Loan</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ─── Collect Amount Modal ─── */}
      <Modal
        visible={collectModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => { if (!savingCollect) setCollectModalVisible(false); }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalHeader}>Collect Payment</Text>
                <Text style={{ color: "#5a73a8", fontSize: 12, marginTop: 2 }}>
                  Enter the amount collected from customer
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => { if (!savingCollect) setCollectModalVisible(false); }}
                style={styles.modalCloseX}
              >
                <Text style={{ color: "#001f5b", fontWeight: "700", fontSize: 16 }}>✕</Text>
              </TouchableOpacity>
            </View>

            {collectingDue && (
              <View style={styles.collectSummaryCard}>
                <View style={styles.collectSummaryRow}>
                  <View style={styles.collectSummaryItem}>
                    <Text style={styles.collectSummaryLabel}>Due Date</Text>
                    <Text style={styles.collectSummaryValue}>{collectingDue.dueDate}</Text>
                  </View>
                  <View style={[styles.collectSummaryItem, { alignItems: "center" }]}>
                    <Text style={styles.collectSummaryLabel}>Instalment Amt</Text>
                    <Text style={[styles.collectSummaryValue, { color: "#001f5b" }]}>
                      ₹{Number(collectingDue.amount).toLocaleString()}
                    </Text>
                  </View>
                  <View style={[styles.collectSummaryItem, { alignItems: "flex-end" }]}>
                    <Text style={styles.collectSummaryLabel}>Loan Balance</Text>
                    <Text style={[styles.collectSummaryValue, { color: "#b22222" }]}>
                      ₹{Number(selectedLoan?.loanAmount ?? 0).toLocaleString()}
                    </Text>
                  </View>
                </View>
                <Text style={styles.collectNote}>
                  💡 Collected amount will be deducted from the loan balance.
                  The instalment will stay pending for loan closing settlement.
                </Text>
              </View>
            )}

            <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
              Collected Amount <Text style={{ color: "#b22222" }}>*</Text>
            </Text>
            <View style={styles.collectInputWrapper}>
              <Text style={styles.collectRupeeSymbol}>₹</Text>
              <TextInput
                value={collectAmountInput}
                onChangeText={(v) => {
                  setCollectAmountInput(v);
                  if (collectAmountError) setCollectAmountError("");
                }}
                placeholder="0"
                placeholderTextColor="#bbb"
                keyboardType="decimal-pad"
                style={styles.collectInput}
                autoFocus
                selectTextOnFocus
              />
            </View>
            {collectAmountError ? (
              <Text style={styles.collectError}>⚠ {collectAmountError}</Text>
            ) : null}

            {collectingDue && (
              <View style={styles.collectChipsRow}>
                <Text style={{ color: "#8fa3c8", fontSize: 11, marginRight: 6 }}>Quick fill:</Text>
                {[collectingDue.amount, Math.round(collectingDue.amount / 2)].map((val) => (
                  <TouchableOpacity
                    key={val}
                    style={styles.collectChip}
                    onPress={() => {
                      setCollectAmountInput(String(val));
                      setCollectAmountError("");
                    }}
                  >
                    <Text style={styles.collectChipText}>₹{Number(val).toLocaleString()}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <View style={{ flexDirection: "row", gap: 10, marginTop: 18 }}>
              <TouchableOpacity
                style={styles.collectCancelBtn}
                onPress={() => setCollectModalVisible(false)}
                disabled={savingCollect}
              >
                <Text style={{ color: "#5a73a8", fontWeight: "700", fontSize: 14 }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.collectConfirmBtn, savingCollect && { opacity: 0.7 }]}
                onPress={confirmCollectPayment}
                disabled={savingCollect}
              >
                {savingCollect ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={{ color: "#fff", fontWeight: "800", fontSize: 15 }}>
                    ✓ Confirm Collection
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const BRAND = "#001f5b";
const BRAND_LIGHT = "#1a4db5";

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
  headerTitle: { color: "#fff", fontSize: 22, fontWeight: "800", letterSpacing: 0.3 },
  headerSub: { color: "#8fa9e0", fontSize: 13, marginTop: 2 },
  headerButtons: { flexDirection: "row", gap: 8 },
  newBtn: {
    backgroundColor: "rgba(255,255,255,0.18)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
  newBtnText: { color: "#fff", fontWeight: "700", fontSize: 13 },

  searchBarContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 4,
    borderRadius: 12,
    paddingHorizontal: 12,
    elevation: 2,
    shadowColor: "#001f5b",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
  },
  searchBarIcon: { fontSize: 16, marginRight: 8 },
  searchBar: { flex: 1, paddingVertical: 12, fontSize: 15, color: BRAND },

  tabsContainer: { marginVertical: 10, maxHeight: 48 },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "#e4eaff",
  },
  tabActive: { backgroundColor: BRAND },
  tabText: { color: BRAND, fontWeight: "600", fontSize: 13 },
  tabTextActive: { color: "#fff" },
  tabBadge: { backgroundColor: "#c5d0f0", borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1 },
  tabBadgeActive: { backgroundColor: "rgba(255,255,255,0.25)" },
  tabBadgeText: { color: BRAND, fontSize: 11, fontWeight: "700" },
  tabBadgeTextActive: { color: "#fff" },

  scrollArea: { flex: 1 },

  emptyState: { alignItems: "center", paddingTop: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { color: BRAND, fontSize: 18, fontWeight: "700" },
  emptySubText: { color: "#8fa3c8", fontSize: 14, marginTop: 4 },

  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 14,
    marginTop: 12,
    elevation: 3,
    shadowColor: "#001f5b",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 8,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  cardAvatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: "#dce7ff", alignItems: "center", justifyContent: "center",
  },
  cardAvatarText: { color: BRAND, fontWeight: "800", fontSize: 18 },
  cardName: { color: BRAND, fontWeight: "700", fontSize: 16 },
  cardMobileRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  cardMobileIcon: { fontSize: 11 },
  cardMobile: { color: "#5a73a8", fontSize: 12 },
  cardMobileTappable: { color: "#1a4db5", textDecorationLine: "underline" },
  loanTypeBadge: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, borderWidth: 1,
  },
  loanTypeText: { fontSize: 12, fontWeight: "700" },
  cardDivider: { height: 1, backgroundColor: "#eef2ff", marginVertical: 12 },

  amountRow: { flexDirection: "row", marginBottom: 12 },
  amountBlock: { flex: 1, alignItems: "center" },
  amountBlockMid: { borderLeftWidth: 1, borderRightWidth: 1, borderColor: "#eef2ff" },
  amountLabel: { color: "#8fa3c8", fontSize: 11, fontWeight: "600", marginBottom: 3 },
  amountValue: { color: BRAND, fontSize: 15, fontWeight: "700" },

  progressContainer: {
    height: 6, backgroundColor: "#eef2ff", borderRadius: 3, marginBottom: 8, overflow: "hidden",
  },
  progressBar: { height: 6, backgroundColor: "#0b6623", borderRadius: 3 },

  countRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12 },
  countChip: { flexDirection: "row", alignItems: "center", gap: 4 },
  countDot: { width: 8, height: 8, borderRadius: 4 },
  countText: { color: "#4a5980", fontSize: 12, fontWeight: "600" },
  countSlash: { color: "#ccc", fontSize: 12 },
  countTotal: { color: "#8fa3c8", fontSize: 12, marginLeft: 2 },

  viewButton: { backgroundColor: BRAND, borderRadius: 10, paddingVertical: 10, alignItems: "center" },
  viewButtonText: { color: "#fff", fontWeight: "700", fontSize: 14 },

  modalOverlay: { flex: 1, backgroundColor: "rgba(0,10,30,0.5)", justifyContent: "flex-end" },
  modalBox: {
    backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: 20, maxHeight: "100%",
  },
  modalHeaderRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14,
  },
  modalHeader: { fontSize: 18, fontWeight: "800", color: BRAND },
  modalCloseX: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: "#eef2ff", alignItems: "center", justifyContent: "center",
  },

  modalLoanInfo: { backgroundColor: "#f4f7ff", borderRadius: 12, padding: 12, marginBottom: 12 },
  modalLoanInfoRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  modalAvatar: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: "#dce7ff", alignItems: "center", justifyContent: "center",
  },
  modalAvatarText: { color: BRAND, fontWeight: "800", fontSize: 16 },
  modalLoanName: { color: BRAND, fontWeight: "700", fontSize: 15 },
  modalLoanSub: { color: "#5a73a8", fontSize: 12, marginTop: 1 },
  modalCountRow: { flexDirection: "row", gap: 8 },
  modalCountChip: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 8 },

  modalScroll: { maxHeight: 320 },

  dueRow: { borderRadius: 12, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: "#f0f0f0" },
  dueRowHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  dueIndexBadge: {
    width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center",
  },
  dueDateBlock: { flex: 1 },
  dueDateLabel: { color: "#8fa3c8", fontSize: 11 },
  dueDateValue: { color: BRAND, fontWeight: "600", fontSize: 14 },
  dueAmountValue: { color: BRAND, fontWeight: "700", fontSize: 14 },
  dueStatusChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginTop: 2 },

  dueActionsRow: { flexDirection: "row", gap: 6 },
  toggleBtn: { borderRadius: 8, paddingVertical: 7, alignItems: "center" },

  closeButton: { backgroundColor: "#eef2ff", padding: 12, borderRadius: 12, marginTop: 10 },
  closeButtonText: { color: BRAND, fontWeight: "700", textAlign: "center" },

  fieldLabel: { color: BRAND, fontSize: 13, fontWeight: "700", marginBottom: 6, marginTop: 4 },
  input: {
    borderWidth: 1.5, borderColor: "#dce7ff", padding: 11, borderRadius: 10,
    marginBottom: 10, color: BRAND, fontSize: 15, backgroundColor: "#f8faff",
  },
  typeRow: { flexDirection: "row", gap: 8, marginBottom: 10 },
  typeChip: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 4, paddingVertical: 9, borderRadius: 10,
    backgroundColor: "#eef2ff", borderWidth: 1.5, borderColor: "#dce7ff",
  },
  typeChipActive: { backgroundColor: BRAND, borderColor: BRAND },
  typeChipIcon: { fontSize: 14 },
  typeChipText: { color: BRAND, fontWeight: "700", fontSize: 13 },
  submitButton: {
    backgroundColor: BRAND, borderRadius: 12, paddingVertical: 14, alignItems: "center", marginTop: 6,
  },
  submitButtonText: { color: "#fff", fontWeight: "800", fontSize: 15 },

  searchRow: {
    flexDirection: "row", alignItems: "center", backgroundColor: "#f4f7ff",
    borderRadius: 10, paddingHorizontal: 10, marginBottom: 6,
    borderWidth: 1, borderColor: "#dce7ff",
  },
  searchIcon: { fontSize: 14, marginRight: 6 },
  consumerSearchInput: { flex: 1, paddingVertical: 9, color: BRAND, fontSize: 14 },
  consumerItem: {
    flexDirection: "row", alignItems: "center", gap: 8, padding: 9,
    backgroundColor: "#f4f7ff", borderRadius: 10, marginBottom: 5,
    borderWidth: 1, borderColor: "#e4eaff",
  },
  consumerItemSelected: { backgroundColor: BRAND, borderColor: BRAND },
  consumerAvatar: {
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: "#dce7ff", alignItems: "center", justifyContent: "center",
  },
  consumerAvatarText: { color: BRAND, fontWeight: "700", fontSize: 13 },
  consumerName: { color: BRAND, fontWeight: "600", fontSize: 14 },
  consumerPhone: { color: "#5a73a8", fontSize: 11, marginTop: 1 },

  // ─── Collect Amount Modal ────────────────────────────────────────────────
  collectSummaryCard: {
    backgroundColor: "#f4f7ff", borderRadius: 12, padding: 12, marginTop: 4,
    borderWidth: 1, borderColor: "#dce7ff",
  },
  collectSummaryRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 10 },
  collectSummaryItem: { flex: 1 },
  collectSummaryLabel: { color: "#8fa3c8", fontSize: 10, fontWeight: "600", marginBottom: 2 },
  collectSummaryValue: { color: BRAND, fontSize: 14, fontWeight: "700" },
  collectNote: {
    color: "#5a73a8", fontSize: 11, lineHeight: 16,
    backgroundColor: "#eef2ff", borderRadius: 8, padding: 8,
  },
  collectInputWrapper: {
    flexDirection: "row", alignItems: "center",
    borderWidth: 2, borderColor: BRAND, borderRadius: 12,
    backgroundColor: "#f8faff", paddingHorizontal: 14, marginBottom: 4,
  },
  collectRupeeSymbol: { color: BRAND, fontSize: 22, fontWeight: "800", marginRight: 6 },
  collectInput: { flex: 1, fontSize: 28, fontWeight: "800", color: BRAND, paddingVertical: 14 },
  collectError: { color: "#b22222", fontSize: 12, marginBottom: 4, marginLeft: 2 },
  collectChipsRow: {
    flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8, marginTop: 6,
  },
  collectChip: { backgroundColor: "#dce7ff", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 5 },
  collectChipText: { color: BRAND, fontWeight: "700", fontSize: 13 },
  collectCancelBtn: {
    flex: 1, backgroundColor: "#eef2ff", borderRadius: 12, paddingVertical: 14, alignItems: "center",
  },
  collectConfirmBtn: {
    flex: 2, backgroundColor: "#0b6623", borderRadius: 12, paddingVertical: 14, alignItems: "center",
  },

  existingCollectedHint: {
    color: "#5a73a8",
    fontSize: 11,
    lineHeight: 16,
    backgroundColor: "#eef2ff",
    borderRadius: 8,
    padding: 8,
    marginTop: 4,
    marginBottom: 4,
  },
});
