// src/api/firebase.ts
import { initializeApp, getApps, getApp, FirebaseApp } from "firebase/app";
import { initializeAuth, getReactNativePersistence } from "firebase/auth";
import ReactNativeAsyncStorage from "@react-native-async-storage/async-storage";
import { getFirestore } from "firebase/firestore";
import { getFunctions } from "firebase/functions";


const firebaseConfig = {
  apiKey: "AIzaSyAdZiElqgz4x7sdBhRFWq7q-SCsVWJOMlM",
  authDomain: "vasanthabhavan-267ef.firebaseapp.com",
  projectId: "vasanthabhavan-267ef",
  storageBucket: "vasanthabhavan-267ef.firebasestorage.app",
  messagingSenderId: "805261251695",
  appId: "1:805261251695:web:7a58a9dc746df134c0699a",
};

// init app only once
const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);

// initialize auth robustly for RN
let auth: Auth;
try {
  // first try initializeAuth (gives control over persistence)
  auth = initializeAuth(app, { persistence: getReactNativePersistence(ReactNativeAsyncStorage) });
} catch (e) {
  // fallback if already initialized or if initializeAuth throws
  // this uses the default getAuth() behaviour
  // import getAuth dynamically to avoid duplicate initialization errors
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { getAuth } = require("firebase/auth");
  auth = getAuth(app);
}

export { app, auth };
export const firestore = getFirestore(app);
export const functions = getFunctions(app, "asia-south1");