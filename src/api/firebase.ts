// src/api/firebase.ts
import { initializeApp, getApps, getApp, FirebaseApp } from "firebase/app";
import { initializeAuth, getReactNativePersistence } from "firebase/auth";
import ReactNativeAsyncStorage from "@react-native-async-storage/async-storage";
import { getFirestore } from "firebase/firestore";
import { getFunctions } from "firebase/functions";


const firebaseConfig = {
  apiKey: "AIzaSyDAecss9gxRGNNEtJj_n4uhSWV_y4qX2NQ",
  authDomain: "eapp-88d43.firebaseapp.com",
  projectId: "eapp-88d43",
  storageBucket: "eapp-88d43.firebasestorage.app",
  messagingSenderId: "123596412371",
  appId: "1:123596412371:android:f523a8b1fcfdb3e68ccb26",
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