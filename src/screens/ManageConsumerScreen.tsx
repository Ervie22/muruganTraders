
import React, { useState } from "react";
import { View, Text, TextInput, Alert } from "react-native";
import { httpsCallable } from "firebase/functions";
import { functions } from "../api/firebase";
import { Button } from "../components/Button";

export default function ManageConsumerScreen() {

  const [loading, setLoading] = useState(false);


  return (
    <View style={{ flex: 1, padding: 16 }}>
      <Text style={{ fontSize: 18 }}>Manage Consumer</Text>
      
    </View>
  );
}
