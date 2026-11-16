import { useContext } from "react";
import AuthContext from "@/context/Authcontext.jsx";

export function useAuth() {
  const context = useContext(AuthContext);

  if (context === null) {
    throw new Error("useAuth must be used inside an AuthProvider.");
  }

  return context;
}
