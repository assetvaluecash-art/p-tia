import React, { useEffect, useState } from "react";
import {
  Box,
  Typography,
  TextField,
  Button,
  Checkbox,
  FormControlLabel,
  Link,
  Paper,
} from "@mui/material";
import { useNavigate, useLocation } from "react-router-dom";
import { useDispatch } from "react-redux";
import mavericLogo from "../assets/mavericLogo.png";
import microsoftLogo from "../assets/Microsoft_Logo.png";
import Container from "react-bootstrap/Container";
import Row from "react-bootstrap/Row";
import Col from "react-bootstrap/Col";
import { syncToReddis } from "./Chat AI/ChatService";
import pulseLogo from "../../src/assets/pulse/pulseLogo.svg";
// import pulseSvg from '../../src/assets/pulse/pulseSvg.svg'
import bkgSvg from "../../src/assets/pulse/bkgSvg.svg";
import qibaGear from "../../src/assets/pulse/qibaGear.svg";
import qibaLeftSearch from "../../src/assets/pulse/qibaLeftSearch.svg";
import qibaMsg from "../../src/assets/pulse/qibaMsg.svg";
import qibaRightSearch from "../../src/assets/pulse/qibaRightSearch.svg";
import pulseSvg from "../../src/assets/pulse/pulseSvgg.svg";
import Pulse from "../../src/assets/pulse/Pulse Blue.svg";
import { setMenus } from "../store/menuSlice";

import { getUserAccess } from "../common/navBarService";
import { getTokenUsage } from "../common/tokenUsageService.js";
import {
  setTokenUsage,
  setTokenUsageError,
} from "../common/tokenUsageSlice.js";

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const location = useLocation();
  const dispatch = useDispatch();
  const [rememberMe, setRememberMe] = useState(() => {
    const storedValue = localStorage.getItem("rememberMe");
    return storedValue === "true";
  });
  const searchParams = new URLSearchParams(location.search);
  const queryError =
    searchParams.get("message") ||
    searchParams.get("errorMsg") ||
    searchParams.get("error_description") ||
    searchParams.get("error");
  let errorMsg = location.state?.errorMsg || queryError || "";
  const tokenErrorMsg = [
    "Invalid token payload",
    "Invalid or expired token",
    "Token has been revoked",
    "User logged out and token revoked",
  ];

  const errorChecks = [
    "Please Login Again",
    "Please enter a valid email address",
  ];

  useEffect(() => {
    const autoLogin = async () => {
      const token =
        localStorage.getItem("authToken") ||
        sessionStorage.getItem("authToken");

      if (!token) return;

      if (errorMsg && tokenErrorMsg.includes(errorMsg)) {
        sessionStorage.removeItem("authToken");
        localStorage.removeItem("authToken");
        return;
      }

      // Don't auto-login when we arrived with an SSO / access error
      if (errorMsg) return;

      const storedMenus = sessionStorage.getItem("userMenus");
      if (storedMenus) {
        const menus = JSON.parse(storedMenus);
        dispatch(setMenus(menus));

        if (!menus.length) {
          navigate("/restricted");
          return;
        }

        navigate(menus[0].path);
        return;
      }

      try {
        const menus = await getUserAccess();

        dispatch(setMenus(menus || []));
        sessionStorage.setItem("userMenus", JSON.stringify(menus || []));

        if (!menus || menus.length === 0) {
          navigate("/restricted");
          return;
        }

        const sortedMenus = [...menus].sort(
          (a, b) => a.displayOrder - b.displayOrder,
        );

        dispatch(setMenus(sortedMenus));
        sessionStorage.setItem("userMenus", JSON.stringify(sortedMenus));

        navigate(sortedMenus[0].path);
      } catch (err) {
        localStorage.removeItem("authToken");
        sessionStorage.removeItem("authToken");

        navigate("/login", {
          state: { errorMsg: err.message || "Invalid token payload" },
        });
      }
    };

    autoLogin();
  }, []);

  const MS_LOGIN_URL = `${import.meta.env.VITE_STREAM_V2_API_BASE_URL}/auth/microsoft/login`;

  useEffect(() => {
    if (!errorMsg?.trim()) return;

    const lower = errorMsg.toLowerCase();
    const isNotRegistered =
      lower.includes("not_registered") ||
      lower.includes("user_not_found") ||
      lower.includes("user_not_registered") ||
      lower.includes("not registered") ||
      lower.includes("not a pulse user") ||
      lower.includes("user does not exist") ||
      lower.includes("no pulse access");

    if (isNotRegistered) {
      setError(
        "You are not registered as a Pulse user. Please contact your administrator.",
      );
      return;
    }

    const isSsoMessage =
      lower.includes("sso") ||
      lower.includes("microsoft") ||
      lower.includes("access_denied") ||
      lower.includes("sign-in was cancelled") ||
      lower.includes("please contact your administrator");

    setError(isSsoMessage ? errorMsg : `${errorMsg}, Please Login Again`);
  }, [errorMsg]);

  useEffect(() => {
    if (
      !errorChecks.some((msg) => error.includes(msg)) &&
      email.trim() &&
      password.trim()
    ) {
      setError("");
    }
  }, [email, password, error]);

  const handleLogin = async () => {
    if (!email.trim() && !password.trim()) {
      setError("Email and Password are required");
      return;
    } else if (!email.trim()) {
      setError("Email is required");
      return;
    } else if (!password.trim()) {
      setError("Password is required");
      return;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address");
      return;
    }

    try {
      const BASE_URL = import.meta.env.VITE_STREAM_V2_API_BASE_URL;
      console.log(
        import.meta.env.VITE_STREAM_V2_API_BASE_URL,
        `${BASE_URL}/identity/signin`,
      );

      const response = await fetch(`${BASE_URL}/identity/signin`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (response.ok && data.token) {
        rememberMe
          ? localStorage.setItem("authToken", data.token)
          : sessionStorage.setItem("authToken", data.token);
        localStorage.setItem("userFName", data.userFName);
        localStorage.setItem("userLName", data.userLName);
        localStorage.setItem("emailId", email);
        localStorage.setItem("rememberMe", rememberMe);

        syncDataToReddis(email);
        try {
          const usage = await getTokenUsage();
          dispatch(setTokenUsage(usage));
        } catch (err) {
          dispatch(setTokenUsageError(true));
        }
        let menus = [];

        try {
          menus = await getUserAccess();
        } catch (err) {
          if (err.message === "INVALID_TOKEN" || err.message === "NO_TOKEN") {
            localStorage.removeItem("authToken");
            sessionStorage.removeItem("authToken");

            setError("Session expired. Please login again.");
            navigate("/login");
            return;
          }
          setError("Failed to fetch user access");
          return;
        }

        sessionStorage.setItem("userMenus", JSON.stringify(menus || []));
        dispatch(setMenus(menus || []));

        if (!menus || menus.length === 0) {
          navigate("/restricted");
          return;
        }

        const sortedMenus = [...menus].sort(
          (a, b) => a.displayOrder - b.displayOrder,
        );

        sessionStorage.setItem("userMenus", JSON.stringify(sortedMenus));
        dispatch(setMenus(sortedMenus));

        navigate(sortedMenus[0].path);
      } else {
        setError(data.message || "Login failed");
      }
    } catch (err) {
      setError("Network error");
    }
  };

  const syncDataToReddis = (email) => {
    syncToReddis(JSON.stringify({ user_email: email, session_id: "" }));
  };

  return (
    <Container style={{ maxWidth: "100%", margin: 0, padding: 0 }}>
      <Row>
        {/* <Grid  sx={{ minHeight: '100vh', width: '100vw', margin: 0, padding: 0 }}> */}
        {/* Left Section */}
        <Col
          item
          xs={12}
          md={6}
          lg={7}
          xl={7}
          size={6}
          sx={{
            backgroundSize: "cover",
            backgroundPosition: "center",
            backgroundRepeat: "no-repeat",
            color: "white",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            position: "relative",
          }}
        >
          <div style={{ position: "relative", width: "100%" }}>
            {/* BLUE BACKGROUND CONTAINER */}
            <div
              style={{
                backgroundColor: "#003072",
                height: "100vh",
                position: "relative",
                overflow: "hidden",
              }}
            >
              {/* CENTER CONTENT */}
              <div
                style={{
                  position: "absolute",
                  top: "38%",
                  left: "1%",
                  right: 0,
                  textAlign: "center",
                  zIndex: 2,
                }}
              >
                <img
                  src={pulseSvg}
                  alt="Pulse Logo"
                  style={{ width: "385px", height: "89px", marginBottom: 9 }}
                />

                <div>
                  <Typography
                    variant="h5"
                    align="center"
                    style={{ color: "#FFFFFF", fontSize: "16px" }}
                  >
                    Quality you can measure and Velocity you can trust
                  </Typography>
                </div>

                {/* <div style={{ display: 'flex', width: '50%', marginLeft: '25%' }}>
                                    <img
                                        src={qibaGear}
                                        alt="Pulse Logo"
                                        style={{ width: '385px', height: '89px', marginBottom: 9 }}
                                    />

                                    <img
                                        src={qibaLeftSearch}
                                        alt="Pulse Logo"
                                        style={{ width: '385px', height: '89px', marginBottom: 9 }}
                                    />
                                    <img
                                        src={qibaMsg}
                                        alt="Pulse Logo"
                                        style={{ width: '385px', height: '89px', marginBottom: 9 }}
                                    />
                                    <img
                                        src={qibaRightSearch}
                                        alt="Pulse Logo"
                                        style={{ width: '385px', height: '89px', marginBottom: 9 }}
                                    />

                                </div> */}
              </div>

              {/* LEFT-ALIGNED BACKGROUND IMAGE */}
              <img
                src={bkgSvg}
                alt="Pulse Background"
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  height: "100%",
                  width: "auto",
                  zIndex: 1,
                }}
              />
            </div>
          </div>
        </Col>

        {/* Right Section */}

        <Col
          item
          xs={12}
          md={6}
          lg={5}
          xl={5}
          size={6}
          component={Paper}
          elevation={3}
          // sx={{
          //     display: 'flex',
          //     flexDirection: 'column',
          //     justifyContent: 'center',
          //     padding: '0px 170px'
          // }}
        >
          <div
            style={{
              position: "relative",
              height: "100vh",
              width: "400px",
              margin: "0 auto",
              display: "flex",
              alignItems: "center",
            }}
          >
            <div>
              <img
                className="toolsIcon cursor-pointer me-2"
                src={Pulse}
                style={{ height: "48px", width: "160px" }}
              />

              <h4
                gutterBottom
                align="left"
                style={{
                  fontSize: "23px",
                  font: "Avenir LT Std",
                  color: "#000000",
                  marginBottom: "20px",
                  marginTop: "10px",
                }}
              >
                Welcome Back!
              </h4>

              <Button
  variant="outlined"
  onClick={() => {
    window.location.href = MS_LOGIN_URL;
  }}
  sx={{
    mb: 3,
    textTransform: "none",
    color: "#0E1013",
    backgroundColor: "#E8EBF9",
    borderColor: "#E8EBF9",
    width: "100%",
    height: "40px",
  }}
>
  <img src={microsoftLogo} alt="microsoft Logo" style={{ marginRight: "12px" }} />
  Continue with Microsoft Account
</Button>
              <div
                class="separator"
                style={{ color: "#6876D5", width: "100%", border: "none" }}
              >
                Or
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleLogin();
                }}
              >
                <TextField
                  label="Email"
                  variant="outlined"
                  fullWidth
                  sx={{
                    width: "100%",
                    height: "40px",
                    "& .MuiInputBase-input": { padding: "12px 14px" },
                    marginBottom: "16px",
                    borderColor: "#8F939F",
                    border: "1px",
                  }}
                  margin="normal"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <TextField
                  label="Password"
                  type="password"
                  variant="outlined"
                  fullWidth
                  sx={{
                    width: "100%",
                    height: "40px",
                    "& .MuiInputBase-input": { padding: "12px 14px" },
                    marginBottom: "28px",
                    borderColor: "#8F939F",
                    border: "1px",
                  }}
                  margin="normal"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />

                {error && (
                  <Typography color="error" variant="body2" sx={{ mb: 2 }}>
                    {error}
                  </Typography>
                )}

                <Button
                  type="submit"
                  variant="contained"
                  fullWidth
                  sx={{
                    padding: 1.5,
                    textTransform: "none",
                    color: "#FFFFFF",
                    backgroundColor: "#214E8F",
                    width: "30%",
                    height: "40px",
                    marginBottom: "22px",
                    borderRadius: "22px !important",
                  }}
                >
                  Login
                </Button>
              </form>

              <FormControlLabel
                control={
                  <Checkbox
                    checked={rememberMe}
                    onClick={(e) => setRememberMe((prev) => !prev)}
                  />
                }
                label={
                  <span
                    style={{
                      color: "#80868B",
                      fontSize: "12px",
                      borderRadius: "8px",
                      display: "inline-block",
                    }}
                  >
                    Remember Me
                  </span>
                }
              />
            </div>
            {/* Maveric Logo and Copyright */}
            <Box
              sx={{
                mt: 4,
                textAlign: "center",
                position: "absolute",
                bottom: "40px",
              }}
            >
              <img src={mavericLogo} style={{ width: 120, marginBottom: 8 }} />
              <Typography variant="body2" sx={{ color: "#888" }}>
                Copyright © 2025. Maveric Systems Limited | Privacy Policy
              </Typography>
            </Box>
          </div>
        </Col>
        {/* </Grid> */}
      </Row>
    </Container>
  );
}
