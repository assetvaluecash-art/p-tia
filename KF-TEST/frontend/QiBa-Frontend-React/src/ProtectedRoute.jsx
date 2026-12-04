import { useSelector } from "react-redux";
import { Navigate, useLocation } from "react-router-dom";

export default function ProtectedRoute({ children }) {
    const menus = useSelector(state => state.menu.menus);
    const location = useLocation();

    const token =
        localStorage.getItem("authToken") ||
        sessionStorage.getItem("authToken");

    if (!token) {
        return <Navigate to="/login" />;
    }

    if (location.pathname === "/restricted") {
        return children;
    }

    if (!menus) {
        return <div>Loading...</div>;
    }

    if (menus.length === 0) {
        return <Navigate to="/restricted" />;
    }

    const onboardingPaths = ["/customer-onboarding"];
    const hasAccessManagementChild = menus.some(
        (menu) => menu.parentName === "Access Management",
    );
    const hasAccess =
        menus.some((m) => m.path === location.pathname) ||
        (onboardingPaths.includes(location.pathname) && hasAccessManagementChild);

    if (!hasAccess) {
        return <Navigate to="/restricted" />;
    }

    return children;
}