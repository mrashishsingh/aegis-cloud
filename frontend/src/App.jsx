import Admin from "./pages/Admin";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useEffect, useState, useCallback } from "react";
import Home from "./pages/Home";
import Demo from "./pages/Dashboard";
import Account from "./pages/Account";
import Login from "./pages/Login";
import Register from "./pages/Register";
import { auth } from "./services/auth";
import { Session } from "./services/session";

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    try {
      const current = await auth("me");
      setUser(current);
      setError("");
      return current;
    } catch (e) {
      setError(e.message);
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);
  const account = loading ? (
    <p className="p-10">Opening wallet…</p>
  ) : error ? (
    <div className="p-10" role="alert">
      {error}{" "}
      <button className="underline" onClick={refresh}>
        Retry
      </button>
    </div>
  ) : user ? (
    user.isAdmin ? (
      <Admin key={user.id} />
    ) : (
      <Account key={user.id} />
    )
  ) : (
    <Navigate to="/login" replace />
  );
  return (
    <Session.Provider value={{ user, refresh, setUser }}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/demo" element={<Demo />} />
          <Route path="/dashboard" element={account} />
          <Route
            path="/login"
            element={user ? <Navigate to="/dashboard" replace /> : <Login />}
          />
          <Route
            path="/register"
            element={user ? <Navigate to="/dashboard" replace /> : <Register />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </Session.Provider>
  );
}
