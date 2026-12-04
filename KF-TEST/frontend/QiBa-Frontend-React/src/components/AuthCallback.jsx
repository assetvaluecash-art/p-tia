import { useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useDispatch } from "react-redux";
import { setMenus } from "../store/menuSlice";
import { getUserAccess } from "../common/navBarService";
import { getTokenUsage } from "../common/tokenUsageService.js";
import { setTokenUsage, setTokenUsageError } from "../common/tokenUsageSlice.js";

const NOT_REGISTERED_PATTERNS = [
  "not_registered",
  "user_not_found",
  "user_not_registered",
  "not registered",
  "not a pulse user",
  "user does not exist",
  "no pulse access",
];

function resolveSsoErrorMessage(params) {
  const raw =
    params.get("message") ||
    params.get("errorMsg") ||
    params.get("error_description") ||
    params.get("error") ||
    params.get("code") ||
    "";

  if (!raw.trim()) return null;

  const lower = raw.toLowerCase();
  const isNotRegistered = NOT_REGISTERED_PATTERNS.some((p) =>
    lower.includes(p),
  );

  if (isNotRegistered) {
    return "You are not registered as a Pulse user. Please contact your administrator.";
  }

  if (
    lower.includes("access_denied") ||
    lower.includes("cancelled") ||
    lower.includes("canceled")
  ) {
    return "Microsoft sign-in was cancelled or denied. Please try again.";
  }

  return raw;
}

function clearAuthStorage() {
  localStorage.removeItem("authToken");
  sessionStorage.removeItem("authToken");
  sessionStorage.removeItem("userMenus");
}

export default function AuthCallback() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const completeSsoLogin = async () => {
      const ssoError = resolveSsoErrorMessage(params);
      if (ssoError) {
        clearAuthStorage();
        navigate("/login", {
          replace: true,
          state: { errorMsg: ssoError },
        });
        return;
      }

      const token = params.get("token");
      const userFName = params.get("userFName") || params.get("userName");
      const userLName = params.get("userLName");
      const email =
        params.get("email") ||
        params.get("emailId") ||
        params.get("userEmail");

      if (!token) {
        clearAuthStorage();
        navigate("/login", {
          replace: true,
          state: { errorMsg: "SSO login failed. Please try again." },
        });
        return;
      }

      localStorage.setItem("authToken", token);
      localStorage.setItem("userFName", userFName ?? "");
      localStorage.setItem("userLName", userLName ?? "");
      localStorage.setItem("rememberMe", "true");
      if (email) localStorage.setItem("emailId", email);

      try {
        const usage = await getTokenUsage();
        dispatch(setTokenUsage(usage));
      } catch (err) {
        dispatch(setTokenUsageError(true));
      }

      try {
        const menus = await getUserAccess();

        if (!menus || menus.length === 0) {
          sessionStorage.setItem("userMenus", JSON.stringify([]));
          dispatch(setMenus([]));
          navigate("/restricted", { replace: true });
          return;
        }

        const sortedMenus = [...menus].sort(
          (a, b) => a.displayOrder - b.displayOrder,
        );

        sessionStorage.setItem("userMenus", JSON.stringify(sortedMenus));
        dispatch(setMenus(sortedMenus));

        navigate(sortedMenus[0].path, { replace: true });
      } catch (err) {
        clearAuthStorage();

        const msg = (err.message || "").toLowerCase();
        const isNotRegistered = NOT_REGISTERED_PATTERNS.some((p) =>
          msg.includes(p),
        );

        navigate("/login", {
          replace: true,
          state: {
            errorMsg: isNotRegistered
              ? "You are not registered as a Pulse user. Please contact your administrator."
              : err.message || "SSO login failed. Please try again.",
          },
        });
      }
    };

    completeSsoLogin();
  }, [params, navigate, dispatch]);

  return <p>Signing you in...</p>;
}
