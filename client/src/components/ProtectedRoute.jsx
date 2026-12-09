import { useAuth } from "../context/AuthContext";
import { useNavigate, useLocation } from "react-router-dom";
import { useEffect } from "react";

export default function ProtectedRoute({ children, requiredRole }) {
  const { currentUser, authLoading } = useAuth();
  const nav = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!authLoading && !currentUser) {
      // Come back here after signing in (e.g. a shopper sent to sign in from checkout).
      nav(`/login?next=${encodeURIComponent(location.pathname + location.search)}`, { replace: true });
    } else if (!authLoading && requiredRole && currentUser.role !== requiredRole) {
      nav("/");
    }
  }, [authLoading, currentUser, requiredRole, nav, location]);

  if (authLoading) return <div className="p-8 text-center text-gray-500">Loading...</div>;
  if (!currentUser || (requiredRole && currentUser.role !== requiredRole)) return null;

  return children;
}
