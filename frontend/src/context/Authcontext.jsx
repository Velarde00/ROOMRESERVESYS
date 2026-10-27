import { createContext, useContext, useState } from "react";
import API_URL from "@/config/api.js";

const AuthContext = createContext(null);

const AUTH_API_URL = `${API_URL}/auth`;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const savedUser = sessionStorage.getItem("user");
      return savedUser ? JSON.parse(savedUser) : null;
    } catch (error) {
      console.error("Error loading saved user:", error);
      return null;
    }
  });

  const [loading, setLoading] = useState(false);

  // LOGIN: Save the authenticated user's information
  const login = (userData) => {
    if (!userData) {
      throw new Error("User information is missing.");
    }

    sessionStorage.setItem("user", JSON.stringify(userData));
    setUser(userData);
  };

  // LOGOUT: End the backend session and clear the local user
  const logout = async () => {
    setLoading(true);

    try {
      const response = await fetch(`${AUTH_API_URL}/logout`, {
        method: "POST",
        credentials: "include",
      });

      if (!response.ok) {
        console.warn("The backend logout request was not successful.");
      }
    } catch (error) {
      console.error("Error contacting the logout endpoint:", error);
    } finally {
      sessionStorage.removeItem("user");
      setUser(null);
      setLoading(false);
    }
  };

  // UPDATE: Update user information in the current session
  const updateUser = (updatedData) => {
    setUser((currentUser) => {
      if (!currentUser) return null;

      const updatedUser = { ...currentUser, ...updatedData };
      sessionStorage.setItem("user", JSON.stringify(updatedUser));

      return updatedUser;
    });
  };

  const role =
    user?.role_name ||
    user?.role ||
    null;

  const value = {
    user,
    setUser,
    login,
    logout,
    updateUser,
    loading,
    isAuthenticated: Boolean(user),
    role,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// CUSTOM HOOK: Access authentication anywhere in the application
export function useAuth() {
  const context = useContext(AuthContext);

  if (context === null) {
    throw new Error(
      "useAuth must be used inside an AuthProvider."
    );
  }

  return context;
}

export default AuthContext;