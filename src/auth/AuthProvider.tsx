// src/auth/AuthProvider.tsx
import React, { createContext, useEffect, useState, ReactNode } from "react";
import { firestore } from "../api/firebase";
import { collection, query, where, getDocs } from "firebase/firestore";

type UserProfile = {
  uid: string;
  username: string;
  name: string;
  mobile: string;
  location: string;
  role: "admin" | "executive";
  password: string; // stored password in Firestore
};

type AuthContextType = {
  user: UserProfile | null; // we’ll use UserProfile as the logged-in user
  profile: UserProfile | null;
  loading: boolean;
  signInWithName: (name: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(false);

  // ✅ Simulate session restore (in-memory)
  useEffect(() => {
    // You can later replace this with AsyncStorage persistence
    // to persist login between app restarts.
    if (user) {
      setProfile(user);
    } else {
      setProfile(null);
    }
  }, [user]);

  // ✅ Sign-in logic
  async function signInWithName(name: string, password: string) {
    setLoading(true);
    try {
      const q = query(collection(firestore, "users"), where("name", "==", name));
      const snap = await getDocs(q);

      if (snap.empty) {
        alert("❌ User not found");
        return;
      }

      const docData = snap.docs[0].data() as UserProfile;

      if (docData.password !== password) {
        alert("❌ Invalid password");
        return;
      }

      // ✅ Successful login
      setUser(docData);
      setProfile(docData);
      console.log("✅ Login success:", docData.name);
    } catch (err) {
      console.error("Login error:", err);
      alert("⚠️ Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  // ✅ Sign-out logic
  async function signOut() {
    setUser(null);
    setProfile(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        signInWithName,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
