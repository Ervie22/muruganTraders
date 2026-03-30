import React, { createContext, useContext } from "react";
import { useColorScheme } from "react-native";

const lightTheme = {
  background: "#FFFFFF",
  text: "#000000",
  card: "#F5F5F5",
  primary: "#007AFF",
  danger: "#D9534F",
};

const darkTheme = {
  background: "#000000",
  text: "#FFFFFF",
  card: "#1E1E1E",
  primary: "#0A84FF",
  danger: "#FF453A",
};

const ThemeContext = createContext(lightTheme);

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const scheme = useColorScheme();
  const theme = scheme === "dark" ? darkTheme : lightTheme;
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => useContext(ThemeContext);
