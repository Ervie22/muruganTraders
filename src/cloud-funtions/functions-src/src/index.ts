import * as functions from "firebase-functions";
import * as admin from "firebase-admin";

admin.initializeApp();
const firestore = admin.firestore();

export const createUser = functions
  .region("asia-south1")
  .https.onCall(async (data, context) => {
    // 🔒 Optional: restrict to authenticated admins
    if (!context.auth) {
      throw new functions.https.HttpsError(
        "unauthenticated",
        "Only authenticated users can call this function."
      );
    }

    const claims = context.auth.token;
    if (claims.role !== "admin") {
      throw new functions.https.HttpsError(
        "permission-denied",
        "Only admins can create users."
      );
    }

    const { name, mobile, password, location, role } = data;

    if (!name || !password) {
      throw new functions.https.HttpsError(
        "invalid-argument",
        "Name and Password are required."
      );
    }

    try {
      // ✅ Create user document directly in Firestore
      const userRef = await firestore.collection("users").add({
        name,
        mobile: mobile || "",
        password, // ❗ Normally should hash it (for security)
        location: location || "",
        role: role || "executive",
        deleted: false,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      return {
        success: true,
        id: userRef.id,
        message: "User created successfully",
      };
    } catch (err: any) {
      console.error("❌ createUser error", err);
      throw new functions.https.HttpsError(
        "internal",
        err.message || "Failed to create user"
      );
    }
  });
