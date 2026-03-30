// src/screens/ManageParkingScreen.tsx
//
// 🖨️  RECEIPT PRINTING — 58mm Bluetooth Thermal Printer
// -------------------------------------------------------
// Library : react-native-bluetooth-escpos-printer
// Install : npm install react-native-bluetooth-escpos-printer
//           cd ios && pod install   (iOS)
// Android : add BLUETOOTH permissions to AndroidManifest.xml (see bottom of file)
// -------------------------------------------------------

import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  Modal,
  ScrollView,
  TouchableOpacity,
  Alert,
  StyleSheet,
  Image,
  ActivityIndicator,
  Platform,
  PermissionsAndroid,
} from "react-native";
import {
  getFirestore,
  collection,
  doc,
  addDoc,
  getDoc,
  orderBy,
  limit,
  where,
  query,
  setDoc,
  onSnapshot,
  serverTimestamp,
} from "@react-native-firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { functions } from "../api/firebase";
import { Button } from "../components/Button";
import {
  BluetoothManager,
  BluetoothEscposPrinter,
  BluetoothTscPrinter,
} from "react-native-bluetooth-escpos-printer";
import { useAuth } from "../auth/useAuth";
import QRCode from "react-native-qrcode-svg";

// ─── Types ────────────────────────────────────────────────────────────────────
interface BTPrinter {
  name: string;
  address: string;
}

interface ParkingBill {
  id?: string;
  vehicleType: string;
  vehicleNo: string;
  mobileNo: string;
  charge: number;
  createdBy: string;
  paymentType: "cash" | "qr";
  createdAt?: any;
}

// ─── Constants ────────────────────────────────────────────────────────────────
const VEHICLE_TYPES = ["bike", "car", "auto", "van", "bus", "truck", "mini lorry"];
const BRAND_COLOR   = "#002B5B";

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Left-pad / right-pad a string to fixed width for monospace receipt rows */
const padEnd   = (s: string, n: number) => s.toString().padEnd(n).slice(0, n);
const padStart = (s: string, n: number) => s.toString().padStart(n).slice(0, n);

/** Format Firestore timestamp or Date to readable string */
const formatDate = (ts?: any): string => {
  const d = ts?.toDate ? ts.toDate() : ts instanceof Date ? ts : new Date();
  return d.toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: true,
  });
};

/** 58mm paper = ~32 chars per line at font size A */
const RECEIPT_WIDTH = 32;
const divider       = "--------------------------------";

// ─────────────────────────────────────────────────────────────────────────────
//  RECEIPT PRINTER UTIL
//  Builds ESC/POS commands and sends to the paired Bluetooth printer.
// ─────────────────────────────────────────────────────────────────────────────
async function printParkingReceipt(bill: ParkingBill, billId: string) {
  try {
    // ── 1. Column config for 58mm (32 chars) ─────────────────────────────────
    const COL_OPTIONS = [
      { width: 16, marginLeft: 0, marginRight: 2 },
      { width: 14, marginLeft: 2, marginRight: 0 },
    ];

    // ── 2. Header ─────────────────────────────────────────────────────────────
    await BluetoothEscposPrinter.printerAlign(
      BluetoothEscposPrinter.ALIGN.CENTER
    );
    await BluetoothEscposPrinter.printText("PARKING RECEIPT\n", {
      encoding: "GBK",
      codepage: 0,
      widthtimes: 1,
      heigthtimes: 1,
      fonttype: 1, // bold
    });
    await BluetoothEscposPrinter.printText("Your Parking Services\n", {
      encoding: "GBK", codepage: 0, widthtimes: 0, heigthtimes: 0, fonttype: 0,
    });
    await BluetoothEscposPrinter.printText(divider + "\n", {
      encoding: "GBK", codepage: 0, widthtimes: 0, heigthtimes: 0, fonttype: 0,
    });

    // ── 3. Bill meta ──────────────────────────────────────────────────────────
    await BluetoothEscposPrinter.printerAlign(
      BluetoothEscposPrinter.ALIGN.LEFT
    );
    await BluetoothEscposPrinter.printColumn(
      COL_OPTIONS,
      [BluetoothEscposPrinter.ALIGN.LEFT, BluetoothEscposPrinter.ALIGN.LEFT],
      ["Bill No:", `#${billId.slice(-6).toUpperCase()}`],
      { encoding: "GBK", codepage: 0, widthtimes: 0, heigthtimes: 0, fonttype: 0 }
    );
    await BluetoothEscposPrinter.printColumn(
      COL_OPTIONS,
      [BluetoothEscposPrinter.ALIGN.LEFT, BluetoothEscposPrinter.ALIGN.LEFT],
      ["Date:", formatDate(bill.createdAt)],
      { encoding: "GBK", codepage: 0, widthtimes: 0, heigthtimes: 0, fonttype: 0 }
    );

    await BluetoothEscposPrinter.printText(divider + "\n", {
      encoding: "GBK", codepage: 0, widthtimes: 0, heigthtimes: 0, fonttype: 0,
    });

    // ── 4. Vehicle details ────────────────────────────────────────────────────
    await BluetoothEscposPrinter.printColumn(
      COL_OPTIONS,
      [BluetoothEscposPrinter.ALIGN.LEFT, BluetoothEscposPrinter.ALIGN.LEFT],
      ["Vehicle Type:", bill.vehicleType.toUpperCase()],
      { encoding: "GBK", codepage: 0, widthtimes: 0, heigthtimes: 0, fonttype: 0 }
    );
    await BluetoothEscposPrinter.printColumn(
      COL_OPTIONS,
      [BluetoothEscposPrinter.ALIGN.LEFT, BluetoothEscposPrinter.ALIGN.LEFT],
      ["Vehicle No:", bill.vehicleNo],
      { encoding: "GBK", codepage: 0, widthtimes: 0, heigthtimes: 0, fonttype: 0 }
    );
    await BluetoothEscposPrinter.printColumn(
      COL_OPTIONS,
      [BluetoothEscposPrinter.ALIGN.LEFT, BluetoothEscposPrinter.ALIGN.LEFT],
      ["Mobile:", bill.mobileNo],
      { encoding: "GBK", codepage: 0, widthtimes: 0, heigthtimes: 0, fonttype: 0 }
    );
    await BluetoothEscposPrinter.printColumn(
      COL_OPTIONS,
      [BluetoothEscposPrinter.ALIGN.LEFT, BluetoothEscposPrinter.ALIGN.LEFT],
      ["Payment:", bill.paymentType.toUpperCase()],
      { encoding: "GBK", codepage: 0, widthtimes: 0, heigthtimes: 0, fonttype: 0 }
    );

    await BluetoothEscposPrinter.printText(divider + "\n", {
      encoding: "GBK", codepage: 0, widthtimes: 0, heigthtimes: 0, fonttype: 0,
    });

    // ── 5. Charge (big bold) ──────────────────────────────────────────────────
    await BluetoothEscposPrinter.printerAlign(
      BluetoothEscposPrinter.ALIGN.CENTER
    );
    await BluetoothEscposPrinter.printText(`AMOUNT: Rs.${bill.charge}\n`, {
      encoding: "GBK",
      codepage: 0,
      widthtimes: 1,   // double width
      heigthtimes: 1,  // double height
      fonttype: 1,     // bold
    });

    await BluetoothEscposPrinter.printText(divider + "\n", {
      encoding: "GBK", codepage: 0, widthtimes: 0, heigthtimes: 0, fonttype: 0,
    });

    // ── 6. Footer ─────────────────────────────────────────────────────────────
    await BluetoothEscposPrinter.printText("Thank you for parking!\n", {
      encoding: "GBK", codepage: 0, widthtimes: 0, heigthtimes: 0, fonttype: 0,
    });
    await BluetoothEscposPrinter.printText("Please keep this receipt.\n", {
      encoding: "GBK", codepage: 0, widthtimes: 0, heigthtimes: 0, fonttype: 0,
    });

    // ── 7. Feed & cut ─────────────────────────────────────────────────────────
    await BluetoothEscposPrinter.printText("\n\n\n", {
      encoding: "GBK", codepage: 0, widthtimes: 0, heigthtimes: 0, fonttype: 0,
    });

    return true;
  } catch (err) {
    console.error("Print error:", err);
    throw err;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  MAIN SCREEN
// ─────────────────────────────────────────────────────────────────────────────
export default function ManageParkingScreen() {
  // ── State ──────────────────────────────────────────────────────────────────
  const { profile} = useAuth();
  // console.log("profile:", profile);
  const [loading,         setLoading]         = useState(false);
  const [generateModal,   setGenerateModal]   = useState(false);
  const [updateModal,     setUpdateModal]     = useState(false);
  const [printerModal,    setPrinterModal]    = useState(false);

  const [vehicleType,  setVehicleType]  = useState("");
  const [vehicleNo,    setVehicleNo]    = useState("");
  const [mobileNo,     setMobileNo]     = useState("");
  const [paymentType,  setPaymentType]  = useState<"cash" | "qr">("cash");
  const [charge,       setCharge]       = useState(0);
  const [qrImage,      setQrImage]      = useState("");

  const [lastBills,    setLastBills]    = useState<any[]>([]);
  const [search,       setSearch]       = useState("");

  // Bluetooth printer state
  const [pairedPrinters,   setPairedPrinters]   = useState<BTPrinter[]>([]);
  const [connectedPrinter, setConnectedPrinter] = useState<BTPrinter | null>(null);
  const [scanningBT,       setScanningBT]       = useState(false);
  const [billsLoading, setBillsLoading] = useState(true);

  // ── Fetch last 10 bills ────────────────────────────────────────────────────
  // Update the effect
  useEffect(() => {
    if (!profile?.name) return;

    const db = getFirestore();
    const unsub = onSnapshot(
      query(
        collection(db, "parkingBill"),
        where("createdBy", "==", profile.name),
        orderBy("createdAt", "desc"),
        limit(10)
      ),
      (snap) => {
        const list = snap?.docs?.map((d) => ({ id: d.id, ...d.data() })) ?? [];
        setLastBills(list);
        setBillsLoading(false); // ← done loading
      },
      (error) => {
        console.error("Snapshot error:", error);
        setBillsLoading(false);
      }
    );

    return () => unsub();
  }, [profile?.name]);
  // ── Fetch charge for vehicle type ──────────────────────────────────────────
  const loadCharge = async (type: string) => {
    const db = getFirestore();
    const snap = await getDoc(doc(db, "parkingCharges", type));
    if (snap.exists()) {
      const data = snap.data();
      setCharge(data?.charge || 0);
    } else {
      setCharge(0);
    }
  };
  /** Build a UPI deep-link string for QR generation */
const buildUpiString = (charge: number): string => {
  const upiId = "9176066556-2@axl";           // reads from .env
  return `upi://pay?pa=${upiId}&pn=Parking&am=${charge}&cu=INR&tn=ParkingFee`;
};
  // ── Request Bluetooth permissions (Android 12+) ────────────────────────────
  const requestBTPermissions = async (): Promise<boolean> => {
    if (Platform.OS !== "android") return true;
    try {
      if (Platform.Version >= 31) {
        const results = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        ]);
        return (
          results[PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN]  === "granted" &&
          results[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT] === "granted"
        );
      } else {
        const result = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
        );
        return result === "granted";
      }
    } catch {
      return false;
    }
  };

  // ── Scan for paired Bluetooth printers ────────────────────────────────────
  const scanPrinters = async () => {
    setScanningBT(true);
    try {
      const granted = await requestBTPermissions();
      if (!granted) {
        Alert.alert("Permission Denied", "Bluetooth permission is required to scan printers.");
        return;
      }

      await BluetoothManager.enableBluetooth();
      const paired: string = await BluetoothManager.scanDevices();
      const devices: BTPrinter[] = JSON.parse(paired)?.paired ?? [];
      setPairedPrinters(devices);
      if (devices.length === 0) {
        Alert.alert("No Printers Found", "No paired Bluetooth devices found. Please pair your printer first in Android Bluetooth settings.");
      }
    } catch (err) {
      console.error("BT scan error:", err);
      Alert.alert("Error", "Failed to scan Bluetooth devices.");
    } finally {
      setScanningBT(false);
    }
  };

  // ── Connect to a printer ───────────────────────────────────────────────────
  const connectPrinter = async (printer: BTPrinter) => {
    try {
      await BluetoothManager.connect(printer.address);
      setConnectedPrinter(printer);
      setPrinterModal(false);
      Alert.alert("✅ Connected", `Connected to ${printer.name}`);
    } catch (err) {
      console.error("Connect error:", err);
      Alert.alert("Connection Failed", `Could not connect to ${printer.name}. Make sure the printer is on and in range.`);
    }
  };

  // ── Submit bill + auto-print ───────────────────────────────────────────────
  const submitBill = async () => {
    // Validation
    if (!vehicleType) return Alert.alert("Error", "Select vehicle type");

    const regExp = /^[A-Z]{2}\d{1,2}[A-Z]{1,2}\d{4}$/;
    // if (!regExp.test(vehicleNo.toUpperCase()))
    //   return Alert.alert("Error", "Enter valid Indian vehicle number (e.g. TN10AB1234)");

    // if (!/^\d{10}$/.test(mobileNo))
    //   return Alert.alert("Error", "Mobile number must be 10 digits");

    setLoading(true);
    try {
      const billData: ParkingBill = {
        vehicleType,
        vehicleNo:   vehicleNo.toUpperCase(),
        mobileNo,
        charge,
        createdBy: profile.name ?? "",
        paymentType,
        createdAt: serverTimestamp(),
      };

      // ── Save to Firestore ──────────────────────────────────────────────────
      const db = getFirestore();
      const docRef = await addDoc(collection(db, "parkingBill"), billData);
      const billId = docRef.id;

      // ── Send SMS ───────────────────────────────────────────────────────────
      // try {
      //   const sendSMS = httpsCallable(functions, "sendParkingSMS");
      //   await sendSMS({ mobile: mobileNo, amount: charge, vehicle: vehicleNo });
      // } catch (smsErr) {
      //   console.warn("SMS failed (non-blocking):", smsErr);
      //   // SMS failure should not block receipt printing
      // }

      // ── Auto-print receipt ─────────────────────────────────────────────────
      if (connectedPrinter) {
        try {
          await printParkingReceipt(
            { ...billData, createdAt: new Date() },
            billId
          );
          Alert.alert("✅ Success", "Bill saved and receipt printed!");
        } catch (printErr) {
          Alert.alert(
            "Bill Saved",
            "Bill was saved but printing failed. Make sure the printer is connected and try again.\n\nYou can reconnect using the 🖨️ button."
          );
        }
      } else {
        Alert.alert(
          "✅ Bill Saved",
          "Bill saved successfully.\n\nNo printer connected — tap the 🖨️ Printer button to connect and print."
        );
      }

      // ── Reset form ─────────────────────────────────────────────────────────
      setGenerateModal(false);
      setVehicleType("");
      setVehicleNo("");
      setMobileNo("");
      setPaymentType("cash");
      setCharge(0);
      setQrImage("");
    } catch (err) {
      console.error(err);
      Alert.alert("Error", "Failed to generate bill. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ── Reprint last bill ──────────────────────────────────────────────────────
  const reprintBill = async (bill: any) => {
    if (!connectedPrinter) {
      Alert.alert("No Printer", "Connect a printer first using the 🖨️ button.");
      return;
    }
    try {
      await printParkingReceipt(bill, bill.id);
      Alert.alert("✅ Reprinted", "Receipt reprinted successfully.");
    } catch {
      Alert.alert("Print Failed", "Could not print. Check printer connection.");
    }
  };

  // ── Update charges ─────────────────────────────────────────────────────────
  const updateCharges = async () => {
    if (!vehicleType) return Alert.alert("Error", "Select vehicle type");
    if (!charge)      return Alert.alert("Error", "Enter charge amount");
    try {
      const db = getFirestore();
      await setDoc(doc(db, "parkingCharges", vehicleType), {
        charge, qr: qrImage,
      });
      Alert.alert("✅ Success", "Charges updated");
      setUpdateModal(false);
    } catch {
      Alert.alert("Error", "Failed to update charges");
    }
  };

  // ── Search filter ──────────────────────────────────────────────────────────
  const filteredBills = lastBills.filter((bill) => {
    if (!search.trim()) return true;
    const s = search.toLowerCase();
    return (
      bill.vehicleNo?.toLowerCase().includes(s) ||
      bill.mobileNo?.toString().includes(s)
    );
  });

  // ─────────────────────────────────────────────────────────────────────────
  //  RENDER
  // ─────────────────────────────────────────────────────────────────────────
  return (
    <View style={styles.container}>

      {/* ── Top bar ── */}
      <View style={styles.topBar}>
        <Text style={styles.heading}>Manage Parking</Text>
        {/* Printer connect button */}
        <TouchableOpacity
          style={[
            styles.printerBtn,
            connectedPrinter ? styles.printerBtnConnected : styles.printerBtnDisconnected,
          ]}
          onPress={() => {
            scanPrinters();
            setPrinterModal(true);
          }}
        >
          <Text style={styles.printerBtnText}>
            🖨️ {connectedPrinter ? connectedPrinter.name : "No Printer"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* ── Action buttons ── */}
      <Button title="+ Generate Bill" onPress={() => setGenerateModal(true)} />
      <View style={{ marginTop: 10 }}>
        <Button title="Update Vehicle Charges" onPress={() => setUpdateModal(true)} />
      </View>

      {/* ── Search ── */}
      <TextInput
        placeholder="Search by vehicle no or mobile"
        value={search}
        onChangeText={setSearch}
        style={styles.searchBox}
        placeholderTextColor="#999"
      />

      {/* ── Bills list ── */}
      <Text style={styles.subHeading}>Last 10 Bills</Text>
      <ScrollView>
        {billsLoading ? (
        <ActivityIndicator
            size="large"
            color={BRAND_COLOR}
            style={{ marginTop: 30 }}
          />
        ) : filteredBills.length === 0 ? (
          <Text style={{ color: "#999", textAlign: "center", marginTop: 20 }}>
            No bills found
          </Text>
        ) : (
          filteredBills.map((b) => (
            <View key={b.id} style={styles.billCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.billText}>
                  {b.vehicleNo}  •  {b.vehicleType?.toUpperCase()}
                </Text>
                <Text style={styles.billSub}>📞 {b.mobileNo}</Text>
                <Text style={styles.billSub}>
                  💳 {b.paymentType?.toUpperCase()}   🕐 {formatDate(b.createdAt)}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end", gap: 4 }}>
                <Text style={styles.billAmount}>₹{b.charge}</Text>
                <TouchableOpacity
                  style={styles.reprintBtn}
                  onPress={() => reprintBill(b)}
                >
                  <Text style={styles.reprintBtnText}>🖨️ Reprint</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
        
      </ScrollView>

      {/* ════════════════════════════════════════════════════════════════════
          PRINTER SELECTION MODAL
      ════════════════════════════════════════════════════════════════════ */}
      <Modal visible={printerModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>🖨️ Select Printer</Text>
            <Text style={styles.modalSub}>
              Pair your 58mm Bluetooth printer in Android Settings first, then tap Scan.
            </Text>

            {scanningBT ? (
              <ActivityIndicator size="large" color={BRAND_COLOR} style={{ marginVertical: 20 }} />
            ) : (
              <>
                <Button title="🔍 Scan for Printers" onPress={scanPrinters} />
                <View style={{ marginTop: 12 }}>
                  {pairedPrinters.length === 0 ? (
                    <Text style={{ color: "#999", textAlign: "center", marginTop: 8 }}>
                      No paired devices found. Scan to refresh.
                    </Text>
                  ) : (
                    pairedPrinters.map((p) => (
                      <TouchableOpacity
                        key={p.address}
                        style={[
                          styles.printerRow,
                          connectedPrinter?.address === p.address && styles.printerRowActive,
                        ]}
                        onPress={() => connectPrinter(p)}
                      >
                        <Text style={styles.printerRowIcon}>🖨️</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.printerRowName}>{p.name}</Text>
                          <Text style={styles.printerRowAddr}>{p.address}</Text>
                        </View>
                        {connectedPrinter?.address === p.address && (
                          <Text style={{ color: "#0b6623", fontWeight: "700" }}>✓</Text>
                        )}
                      </TouchableOpacity>
                    ))
                  )}
                </View>
              </>
            )}

            <Button
              title="Close"
              onPress={() => setPrinterModal(false)}
              style={{ marginTop: 14 }}
            />
          </View>
        </View>
      </Modal>

      {/* ════════════════════════════════════════════════════════════════════
          GENERATE BILL MODAL
      ════════════════════════════════════════════════════════════════════ */}
      <Modal visible={generateModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}>
            <View style={styles.modalBox}>
              <Text style={styles.modalTitle}>Generate Parking Bill</Text>

              {/* Printer status strip */}
              <View style={[
                styles.printerStatusStrip,
                connectedPrinter ? styles.printerStripOk : styles.printerStripWarn,
              ]}>
                <Text style={styles.printerStatusText}>
                  {connectedPrinter
                    ? `🖨️ Will print to: ${connectedPrinter.name}`
                    : "⚠️ No printer connected — bill will be saved but not printed"}
                </Text>
              </View>

              {/* VEHICLE TYPE */}
              <Text style={styles.label}>Vehicle Type</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: "row", paddingVertical: 4 }}>
                  {VEHICLE_TYPES.map((t) => (
                    <TouchableOpacity
                      key={t}
                      onPress={() => { setVehicleType(t); loadCharge(t); }}
                      style={[
                        styles.typeChip,
                        vehicleType === t && styles.typeChipSelected,
                      ]}
                    >
                      <Text style={[
                        styles.typeChipText,
                        vehicleType === t && styles.typeChipTextSelected,
                      ]}>
                        {t.toUpperCase()}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>

              {/* VEHICLE NO */}
              <Text style={styles.label}>Vehicle Number</Text>
              <TextInput
                value={vehicleNo}
                onChangeText={setVehicleNo}
                placeholder="TN10AB1234"
                autoCapitalize="characters"
                style={styles.input}
                placeholderTextColor="#aaa"
              />

              {/* MOBILE */}
              <Text style={styles.label}>Mobile Number</Text>
              <TextInput
                value={mobileNo}
                onChangeText={setMobileNo}
                maxLength={10}
                keyboardType="numeric"
                placeholder="10 digit mobile number"
                style={styles.input}
                placeholderTextColor="#aaa"
              />

              {/* PAYMENT TYPE */}
              <Text style={styles.label}>Payment Type</Text>
              <View style={styles.payRow}>
                {(["cash", "qr"] as const).map((pt) => (
                  <TouchableOpacity
                    key={pt}
                    onPress={() => setPaymentType(pt)}
                    style={[
                      styles.payChip,
                      paymentType === pt && styles.payChipSelected,
                    ]}
                  >
                    <Text style={[
                      styles.payChipText,
                      paymentType === pt && styles.payChipTextSelected,
                    ]}>
                      {pt === "cash" ? "💵 CASH" : "📲 QR"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* QR IMAGE */}
              {/* QR IMAGE — shown when payment type is QR */}
              {paymentType === "qr" && (
                <View style={styles.qrContainer}>
                  <Text style={styles.qrTitle}>Scan & Pay</Text>
                  <Text style={styles.qrUpiId}>
                    UPI: {"9176066556-2@axl"}
                  </Text>
                  <Text style={styles.qrAmount}>₹{charge}</Text>

                  {charge > 0 ? (
                    <View style={styles.qrBox}>
                      <QRCode
                        value={buildUpiString(charge)}
                        size={180}
                        color="#002B5B"
                        backgroundColor="#fff"
                      />
                    </View>
                  ) : (
                    <View style={styles.qrPlaceholder}>
                      <Text style={styles.qrPlaceholderText}>
                        ⚠️ Select a vehicle type first{"\n"}to load the charge amount
                      </Text>
                    </View>
                  )}

                  <Text style={styles.qrHint}>
                    Open any UPI app and scan to pay ₹{charge}
                  </Text>
                </View>
              )}

              {/* CHARGE */}
              <Text style={styles.label}>Charge (Auto Fetched)</Text>
              <View style={styles.chargeDisplay}>
                <Text style={styles.chargeAmount}>₹{charge}</Text>
              </View>

              <Button
                title={loading ? "Saving..." : "✅ Submit & Print Bill"}
                loading={loading}
                onPress={submitBill}
              />
              <Button
                title="Cancel"
                onPress={() => setGenerateModal(false)}
                style={{ marginTop: 10 }}
              />
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* ════════════════════════════════════════════════════════════════════
          UPDATE VEHICLE CHARGES MODAL
      ════════════════════════════════════════════════════════════════════ */}
      <Modal visible={updateModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Update Vehicle Charges</Text>

            <Text style={styles.label}>Vehicle Type</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: "row", paddingVertical: 4 }}>
                {VEHICLE_TYPES.map((t) => (
                  <TouchableOpacity
                    key={t}
                    onPress={() => { setVehicleType(t); loadCharge(t); }}
                    style={[
                      styles.typeChip,
                      vehicleType === t && styles.typeChipSelected,
                    ]}
                  >
                    <Text style={[
                      styles.typeChipText,
                      vehicleType === t && styles.typeChipTextSelected,
                    ]}>
                      {t.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <Text style={styles.label}>Charge (₹)</Text>
            <TextInput
              value={String(charge)}
              onChangeText={(v) => setCharge(Number(v))}
              keyboardType="numeric"
              style={styles.input}
              placeholderTextColor="#aaa"
            />

            <Button title="Update Charges" onPress={updateCharges} />
            <Button
              title="Close"
              onPress={() => setUpdateModal(false)}
              style={{ marginTop: 10 }}
            />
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
  container: { flex: 1, padding: 16, backgroundColor: "#f5f7ff" },

  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  heading:    { fontSize: 22, fontWeight: "bold", color: BRAND_COLOR },
  subHeading: { fontSize: 16, marginBottom: 6, fontWeight: "bold", color: BRAND_COLOR, marginTop: 8 },

  // Printer button in top bar
  printerBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  printerBtnConnected:    { backgroundColor: "#e8f5e9", borderColor: "#0b6623" },
  printerBtnDisconnected: { backgroundColor: "#fdecea", borderColor: "#b22222" },
  printerBtnText: { fontSize: 12, fontWeight: "700", color: BRAND_COLOR },

  searchBox: {
    borderWidth: 1,
    borderColor: "#ccc",
    padding: 10,
    borderRadius: 8,
    marginVertical: 12,
    backgroundColor: "#fff",
    color: "#333",
  },

  // Bill card
  billCard: {
    padding: 12,
    backgroundColor: "#fff",
    marginBottom: 10,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    elevation: 2,
    shadowColor: "#001f5b",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
  },
  billText:   { fontSize: 15, fontWeight: "bold", color: BRAND_COLOR },
  billSub:    { fontSize: 12, color: "#666", marginTop: 2 },
  billAmount: { fontSize: 18, fontWeight: "800", color: "#0b6623" },
  reprintBtn: {
    backgroundColor: "#e8f0ff",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    marginTop: 4,
  },
  reprintBtnText: { color: BRAND_COLOR, fontSize: 12, fontWeight: "700" },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: 16,
  },
  modalBox: {
    backgroundColor: "#fff",
    padding: 18,
    borderRadius: 14,
  },
  modalTitle: { fontSize: 18, fontWeight: "bold", marginBottom: 4, color: BRAND_COLOR },
  modalSub:   { fontSize: 12, color: "#666", marginBottom: 12 },

  // Printer status strip inside generate modal
  printerStatusStrip: {
    padding: 8,
    borderRadius: 8,
    marginBottom: 10,
  },
  printerStripOk:   { backgroundColor: "#e8f5e9" },
  printerStripWarn: { backgroundColor: "#fff8e1" },
  printerStatusText: { fontSize: 12, fontWeight: "600", color: "#333" },

  // Printer selection list
  printerRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 10,
    backgroundColor: "#f4f7ff",
    marginBottom: 8,
    borderWidth: 1.5,
    borderColor: "#dce7ff",
    gap: 10,
  },
  printerRowActive: { borderColor: "#0b6623", backgroundColor: "#e8f5e9" },
  printerRowIcon:   { fontSize: 22 },
  printerRowName:   { fontWeight: "700", color: BRAND_COLOR, fontSize: 14 },
  printerRowAddr:   { color: "#8fa3c8", fontSize: 11 },

  // Form fields
  label: { fontWeight: "600", marginTop: 12, marginBottom: 4, color: "#333" },
  input: {
    borderWidth: 1.5,
    borderColor: "#dce7ff",
    padding: 10,
    borderRadius: 8,
    backgroundColor: "#f8faff",
    color: "#333",
    fontSize: 15,
  },

  // Vehicle type chips
  typeChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: "#eef2ff",
    marginRight: 8,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#dce7ff",
  },
  typeChipSelected:     { backgroundColor: BRAND_COLOR, borderColor: BRAND_COLOR },
  typeChipText:         { color: BRAND_COLOR, fontWeight: "700", fontSize: 12 },
  typeChipTextSelected: { color: "#fff" },

  // Payment chips
  payRow: { flexDirection: "row", gap: 10, marginBottom: 10 },
  payChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: "#eef2ff",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "#dce7ff",
  },
  payChipSelected:     { backgroundColor: BRAND_COLOR, borderColor: BRAND_COLOR },
  payChipText:         { color: BRAND_COLOR, fontWeight: "700" },
  payChipTextSelected: { color: "#fff" },

  // Charge display
  chargeDisplay: {
    backgroundColor: "#e8f5e9",
    borderRadius: 10,
    padding: 12,
    alignItems: "center",
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: "#a5d6a7",
  },
  chargeAmount: { fontSize: 28, fontWeight: "800", color: "#0b6623" },
  qrContainer: {
    alignItems: "center",
    backgroundColor: "#f0f4ff",
    borderRadius: 12,
    padding: 16,
    marginVertical: 10,
    borderWidth: 1.5,
    borderColor: "#dce7ff",
  },
  qrTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: BRAND_COLOR,
    marginBottom: 2,
  },
  qrUpiId: {
    fontSize: 12,
    color: "#5a73a8",
    marginBottom: 4,
  },
  qrAmount: {
    fontSize: 26,
    fontWeight: "800",
    color: "#0b6623",
    marginBottom: 12,
  },
  qrBox: {
    padding: 12,
    backgroundColor: "#fff",
    borderRadius: 10,
    elevation: 3,
    shadowColor: "#001f5b",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
  },
  qrPlaceholder: {
    width: 180,
    height: 180,
    backgroundColor: "#eef2ff",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#dce7ff",
    borderStyle: "dashed",
  },
  qrPlaceholderText: {
    color: "#8fa3c8",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 20,
  },
  qrHint: {
    fontSize: 11,
    color: "#8fa3c8",
    marginTop: 10,
    textAlign: "center",
  },
});

/*
══════════════════════════════════════════════════════════════════
  SETUP INSTRUCTIONS
══════════════════════════════════════════════════════════════════

1. INSTALL:
   npm install react-native-bluetooth-escpos-printer
   cd ios && pod install

2. ANDROID — add to AndroidManifest.xml:

   <!-- For Android 11 and below -->
   <uses-permission android:name="android.permission.BLUETOOTH"/>
   <uses-permission android:name="android.permission.BLUETOOTH_ADMIN"/>
   <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/>

   <!-- For Android 12+ -->
   <uses-permission android:name="android.permission.BLUETOOTH_SCAN"/>
   <uses-permission android:name="android.permission.BLUETOOTH_CONNECT"/>
   <uses-permission android:name="android.permission.BLUETOOTH_ADVERTISE"/>

3. iOS — add to Info.plist:
   <key>NSBluetoothAlwaysUsageDescription</key>
   <string>This app uses Bluetooth to connect to the receipt printer.</string>
   <key>NSBluetoothPeripheralUsageDescription</key>
   <string>This app uses Bluetooth to connect to the receipt printer.</string>

4. HOW TO USE:
   - Pair the 58mm printer in Android Bluetooth Settings first
   - Open the app → tap 🖨️ button in top right
   - Tap "Scan for Printers" → select your printer
   - Generate a bill → it prints automatically on submit
   - Tap "🖨️ Reprint" on any past bill to reprint

══════════════════════════════════════════════════════════════════
  RECEIPT PREVIEW (58mm / 32 chars wide)
══════════════════════════════════════════════════════════════════

    ================================
         PARKING RECEIPT
       Your Parking Services
    --------------------------------
    Bill No:        #A1B2C3
    Date:     27 Mar 2025 10:30 AM
    --------------------------------
    Vehicle Type:   CAR
    Vehicle No:     TN10AB1234
    Mobile:         9876543210
    Payment:        CASH
    --------------------------------
         AMOUNT: Rs.50
    --------------------------------
       Thank you for parking!
      Please keep this receipt.

══════════════════════════════════════════════════════════════════
*/
