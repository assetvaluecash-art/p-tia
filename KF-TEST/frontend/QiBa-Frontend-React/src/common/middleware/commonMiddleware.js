import { goToLogin } from "./NavigationService";
import { showAlert } from '../AlertMessage';

const tokenErrorMsg = ["Invalid token payload", "Invalid or expired token", "Token has been revoked", "User logged out and token revoked"]

const baseURL = import.meta.env.VITE_STREAM_V2_API_BASE_URL
let lastActivityTime = Date.now();
let inactivityInterval = null;

export const authMiddleware = async (ctx, next) => {
  const token = localStorage.getItem("rememberMe") === "true" ? localStorage.getItem("authToken") : sessionStorage.getItem("authToken");
  const phase = ctx?.phase;


  if (phase === "request") {
    if (!token) {
      goToLogin();
      return;
    }
    return next();
  }


  if (phase === "response") {
    const msg =
      ctx?.response?.error?.message ||
      ctx?.response?.detail ||
      ctx?.response?.message;

    console.log(msg);
    if (tokenErrorMsg.includes(msg) || !token) {
      console.log("jjij");
      goToLogin(msg);
      return;
    }
  }

  return next();
};


export const errorMiddleware = async (ctx, next) => {

  if (ctx?.phase === "request") {
    return next();
  }

  const status = ctx?.status;

  const message =
    ctx?.response?.error?.message ||
    ctx?.response?.detail ||
    'Something went wrong';

  if (status && status >= 400) {
    showAlert(`Error ${status}: ${message}`, 'error');
    return;
  }
  return next();
};










export const inactivityMiddleware = () => {
  if (inactivityInterval) return;
  const LIMIT = 60 * 60 * 1000;
  const email = localStorage.getItem('emailId')

  inactivityInterval = setInterval(async () => {
    const pathname = window.location.pathname;


    if (pathname === "/login" || pathname === "/") {
      clearInactivityWatcher();
      return;
    }

    if (Date.now() - lastActivityTime > LIMIT && email !== 'memtest2@gmail.com') {
      clearInactivityWatcher();
      const token = localStorage.getItem("rememberMe") === "true" ? localStorage.getItem("authToken") : sessionStorage.getItem("authToken");;


      await callLogoutClearSTM(token);

      window.location.href = "/login";
      localStorage.removeItem("authToken");
      sessionStorage.removeItem("authToken")
    }
  }, 1 * 60 * 1000);
};

export const updateActivity = () => {

  lastActivityTime = Date.now();

};

export const clearInactivityWatcher = () => {
  if (inactivityInterval) {
    clearInterval(inactivityInterval);
    inactivityInterval = null;
  }
};


export const callLogoutClearSTM = async (token) => {
  try {
    const response = await fetch(`${baseURL}/identity/signout`, {
      method: "POST",
      headers: {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      const errData = await response.json();
      throw new Error(errData.message || "Logout API failed");
    }

    return await response.json();
  } catch (error) {
    console.error("Logout API Error:", error.message);
    return null;
  }
};






