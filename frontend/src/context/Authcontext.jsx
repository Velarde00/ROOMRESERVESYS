import { createContext, useEffect, useState } from "react";
import { getCurrentUser, logoutUser } from "@/services/authService.js";

const AuthContext = createContext(null);

function normalizeUser(user) {
  if (!user) return null;

  // The backend session exposes college fields in camelCase (collegeId,
  // collegeName, collegeCode). Several admin screens read the snake_case
  // equivalents, so expose both to keep college scoping and the sidebar
  // header consistent without inventing any authorization logic.
  const collegeId = user.collegeId ?? user.college_id ?? null;
  const collegeName = user.collegeName ?? user.college_name ?? null;
  const collegeCode = user.collegeCode ?? user.college_code ?? null;

  return {
    ...user,
    firstName: user.first_name ?? user.firstName ?? "",
    lastName: user.last_name ?? user.lastName ?? "",
    role: String(user.role ?? user.role_name ?? "").toLowerCase(),
    collegeId,
    college_id: collegeId,
    collegeName,
    college_name: collegeName,
    collegeCode,
    college_code: collegeCode,
  };
}

export function AuthProvider({ children }) {
  const [user, setUserState] = useState(null);
  const [loading, setLoading] = useState(true);

  const setUser = (nextUser) => {
    setUserState((currentUser) => normalizeUser(
      typeof nextUser === "function" ? nextUser(currentUser) : nextUser,
    ));
  };

  useEffect(() => {
    const handleSessionExpired = () => setUserState(null);
    window.addEventListener("session-expired", handleSessionExpired);

    const loadSession = async () => {
      try {
        const data = await getCurrentUser();
        setUserState(normalizeUser(data?.user ?? data));
      } catch (error) {
        if (error.status !== 401) console.error("Unable to load session:", error);
        setUserState(null);
      } finally {
        setLoading(false);
      }
    };

    void loadSession();
    return () => window.removeEventListener("session-expired", handleSessionExpired);
  }, []);

  // LOGIN: Save the authenticated user's information
  const login = (userData) => {
    if (!userData) {
      throw new Error("User information is missing.");
    }

    setUser(userData);
  };

  // LOGOUT: End the backend session and clear the local user
  const logout = async () => {
    setLoading(true);

    try {
      await logoutUser();
    } catch (error) {
      console.error("Error contacting the logout endpoint:", error);
    } finally {
      setUserState(null);
      setLoading(false);
    }
  };

  // UPDATE: Update user information in the current session
  const updateUser = (updatedData) => {
    setUser((currentUser) => {
      if (!currentUser) return null;

      return { ...currentUser, ...updatedData };
    });
  };

  const role = user?.role || null;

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

export default AuthContext;
