import "../css/Navbar.css";
import React, { useEffect, useState, useMemo } from "react";
import {
  Box,
  Typography,
  IconButton,
  Menu,
  MenuItem,
  Avatar,
} from "@mui/material";
import NotificationsNoneIcon from "@mui/icons-material/NotificationsNone";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";
import HomeIcon from "@mui/icons-material/Home";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import { useNavigate, useLocation } from "react-router-dom";
import getNameInitials from "./common";
import Notifications from "./Notifications";
import { callLogoutClearSTM } from "./middleware/commonMiddleware";
import ManageAccountsIcon from "@mui/icons-material/ManageAccounts";
import MiscellaneousServicesIcon from "@mui/icons-material/MiscellaneousServices";
import WidgetsIcon from "@mui/icons-material/Widgets";
import RouteToIQE from "../components/Test Agent/TCGenerationAgentV2/RouteToIQE";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ManageHistoryIcon from "@mui/icons-material/ManageHistory";
import IntegrationInstructionsIcon from "@mui/icons-material/IntegrationInstructions";
import SmartToyOutlinedIcon from "@mui/icons-material/SmartToyOutlined";
import BubbleChartOutlinedIcon from "@mui/icons-material/BubbleChart";
import LayersOutlinedIcon from "@mui/icons-material/LayersOutlined";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import HubOutlinedIcon from "@mui/icons-material/HubOutlined";
import HowToRegOutlinedIcon from "@mui/icons-material/HowToRegOutlined";
import BusinessOutlinedIcon from "@mui/icons-material/BusinessOutlined";

import { getUserAccess } from "./navBarService";
import { useSelector, useDispatch } from "react-redux";
import { clearMenus, setMenus } from "../store/menuSlice";
import TokenUsage from "./TokenUsage";

const ONBOARDING_PATHS = ["/customer-onboarding"];

const ONBOARDING_MOCK_MENUS = [
  {
    menuName: "Customer Onboarding",
    parentName: "Onboarding",
    path: "/customer-onboarding",
    displayOrder: 1,
  },
];

export default function Navbar() {
  const [anchorEl, setAnchorEl] = useState(null);
  const [anchorElNoti, setAnchorElNoti] = useState(null);
  const [anchorElLogout, setAnchorElLogout] = useState(null);
  const [anchorElSubMenu, setAnchorElSubMenu] = useState(null);
  // const [anchorElBubble, setAnchorElBubble] = useState(null);

  const [selected, setSelected] = useState("");
  const [initials, setInitials] = useState("");
  const [selectedParent, setSelectedParent] = useState("");

  const [userMenus, setUserMenus] = useState([]);
  const [allowedMenus, setAllowedMenus] = useState([]);

  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state;

  const defaultIconOptions = {
    "Pulse Chat": "src/assets/chatnavbar.svg",
    "Pulse Chat V2": "src/assets/chatnavbar.svg",
    "Chat Deep Research": "src/assets/chatnavbar.svg",
    Presets: "src/assets/prompt.svg",
    Agents: "src/assets/test agent.svg",
    Playbook: "src/assets/QE.svg",
    Observability: "src/assets/knowledge.svg",
    "Knowledge Fabric": "src/assets/navbarIcon/Knowledge Fabric.svg",
    "Knowledge Fabric Ingestion": "src/assets/navbarIcon/Knowledge Fabric.svg",
    "Agentic Workflow": "src/assets/navbarIcon/Agentic Workflow.svg",
    "KG Viewer": "src/assets/navbarIcon/Knowledge Fabric.svg",
  };

  const iconSx = { fontSize: "1.475rem" };

  const settingsIconOptions = {
    "Access Management": <ManageHistoryIcon sx={iconSx} />,
    "User Management": <MiscellaneousServicesIcon sx={iconSx} />,
    "Role Management": <ManageAccountsIcon sx={iconSx} />,
    "Menu Management": <WidgetsIcon sx={iconSx} />,
    Integrations: <IntegrationInstructionsIcon sx={iconSx} />,
    "LLM Pins": <SmartToyOutlinedIcon sx={iconSx} />,
    Onboarding: <HowToRegOutlinedIcon sx={{ fontSize: "1.475rem" }} />,
    "Customer Onboarding": (
      <BusinessOutlinedIcon sx={{ fontSize: "1.475rem" }} />
    ),
  };

  const productIconOptions = {
    "Fabric Foundry": <LayersOutlinedIcon sx={iconSx} />,
    "Knowledge Fabric Ingestion": <CloudUploadOutlinedIcon sx={iconSx} />,
    Ingestion: <CloudUploadOutlinedIcon sx={iconSx} />,
    "Ingest Studio": <CloudUploadOutlinedIcon sx={iconSx} />,
    "KG Viewer": <HubOutlinedIcon sx={iconSx} />,
    "Knowledge Graph Viewer": <HubOutlinedIcon sx={iconSx} />,
  };

  const renderMenuIcon = (name) => {
    if (settingsIconOptions[name]) return settingsIconOptions[name];
    if (productIconOptions[name]) return productIconOptions[name];
    if (defaultIconOptions[name]) {
      return <img src={defaultIconOptions[name]} height={24} width={24} alt="" />;
    }
    return null;
  };

  const [previousRoute, setPreviousRoute] = useState("/chatUI");

  const SETTINGS_PARENTS = ["Access Management", "Integrations", "Onboarding"];

  const settingsParents = ["Access Management", "Integrations", "Onboarding"];

  // Menus that appear as top-level items in settings mode and navigate directly (no submenu)
  const SETTINGS_DIRECT = ["LLM Pins"];

  const isSettingsMenu =
    ONBOARDING_PATHS.includes(location.pathname) ||
    userMenus.some(
      (m) =>
        SETTINGS_DIRECT.includes(m.menuName) && m.path === location.pathname,
    ) ||
    userMenus.some(
      (menu) =>
        settingsParents.includes(menu.parentName) &&
        menu.path === location.pathname,
    );

  const reduxMenus = useSelector((state) => state.menu.menus);

  const dispatch = useDispatch();

  const displayName = selected || selectedParent;

  const displayIcon =
    renderMenuIcon(selected) || renderMenuIcon(selectedParent);

  useEffect(() => {
    if (reduxMenus.length) {
      const hasAccessManagement = reduxMenus.some(
        (menu) => menu.parentName === "Access Management",
      );
      const sourceMenus = hasAccessManagement
        ? [...reduxMenus, ...ONBOARDING_MOCK_MENUS]
        : reduxMenus;
      const normalizedMenus = sourceMenus.map((m) => ({
        ...m,
        label: m.menuName,
        isSettingParent: SETTINGS_PARENTS.includes(m.menuName),
        isSettingChild: SETTINGS_PARENTS.includes(m.parentName),
        isRoot: !m.parentName,
      }));

      setUserMenus(normalizedMenus);
      setAllowedMenus(normalizedMenus.map((m) => m.menuName));

      if (!selected) {
        setSelected(normalizedMenus[0]?.menuName);
      }
    }
  }, [reduxMenus]);

  const groupedMenus = useMemo(() => {
    const map = {};

    userMenus.forEach((menu) => {
      // SETTINGS_DIRECT items are shown as top-level entries in settings mode,
      // not nested inside their parent's submenu
      if (menu.parentName && !SETTINGS_DIRECT.includes(menu.menuName)) {
        if (!map[menu.parentName]) {
          map[menu.parentName] = [];
        }
        map[menu.parentName].push(menu);
      }
    });

    return map;
  }, [userMenus]);

  useEffect(() => {
    if (!userMenus.length) return;

    const currentPath = location.pathname;

    const directMatch = userMenus.find(
      (m) => SETTINGS_DIRECT.includes(m.menuName) && m.path === currentPath,
    );
    if (directMatch) {
      setSelected(directMatch.menuName);
      setSelectedParent(directMatch.menuName);
      return;
    }

    const matchedMenu = userMenus.find((m) => m.path === currentPath);

    if (matchedMenu) {
      setSelected(matchedMenu.menuName);
      if (SETTINGS_PARENTS.includes(matchedMenu.parentName)) {
        setSelectedParent(matchedMenu.parentName);
      } else {
        setSelectedParent("");
      }
    }
  }, [location.pathname, userMenus]);

  const options = useMemo(() => {
    if (isSettingsMenu) {
      const parentOptions = SETTINGS_PARENTS.filter((parent) =>
        userMenus.some((menu) => menu.parentName === parent),
      );
      const directOptions = SETTINGS_DIRECT.filter((name) =>
        userMenus.some((menu) => menu.menuName === name),
      );
      return [...parentOptions, ...directOptions];
    }
    const rootMenus = userMenus
      .filter((m) => !m.parentName && !SETTINGS_PARENTS.includes(m.menuName))
      .map((m) => m.menuName);

    const parentMenus = [
      ...new Set(
        userMenus
          .filter(
            (m) => m.parentName && !SETTINGS_PARENTS.includes(m.parentName),
          )
          .map((m) => m.parentName),
      ),
    ];

    return [...new Set([...rootMenus, ...parentMenus])];
  }, [isSettingsMenu, userMenus]);

  const hasSettingsAccess = useMemo(() => {
    return (
      userMenus.some((m) => m.parentName === "Access Management") ||
      userMenus.some((m) => SETTINGS_DIRECT.includes(m.menuName))
    );
  }, [userMenus]);

  // const handleBubbleChartClick = (event) => {
  //   setAnchorElBubble(event.currentTarget);
  // };

  const handleDropdownClick = (event) => {
    setAnchorEl(event.currentTarget);
  };

  const handleNotificationClick = (event) => {
    setAnchorElNoti(event.currentTarget);
  };

  const handleLogoutClick = (event) => {
    setAnchorElLogout(event.currentTarget);
  };

  const handleMenuClose = (menu) => {
    setSelected(menu.menuName);
    setAnchorEl(null);
    navigate(menu.path);
  };

  const isAccessManagement = selectedParent === "Access Management";
  const isKnowledgeFabric = selectedParent === "Knowledge Fabric";

  const handleSettingsClick = async () => {
    const settingMenus = userMenus.filter((m) =>
      SETTINGS_PARENTS.includes(m.parentName),
    );

    if (!isSettingsMenu) {
      setPreviousRoute(location.pathname);

      if (settingMenus.length > 0) {
        const firstMenu = settingMenus[0];

        setSelected(firstMenu.menuName);
        setSelectedParent(firstMenu.parentName);

        navigate(firstMenu.path);
      }
    } else {
      try {
        const menus = await getUserAccess();

        const sortedMenus = [...menus].sort(
          (a, b) => a.displayOrder - b.displayOrder,
        );

        dispatch(setMenus(sortedMenus));
        sessionStorage.setItem("userMenus", JSON.stringify(sortedMenus));

        if (sortedMenus.length > 0) {
          navigate(sortedMenus[0].path);
        } else {
          navigate("/restricted");
        }
      } catch (err) {
        console.error("Menu refresh failed:", err);
        localStorage.removeItem("authToken");
        sessionStorage.removeItem("authToken");

        navigate("/login", {
          state: { errorMsg: err.message || "Invalid token payload" },
        });
      }
    }
  };

  const callLogout = async () => {
    const token =
      localStorage.getItem("rememberMe") === "true"
        ? localStorage.getItem("authToken")
        : sessionStorage.getItem("authToken");

    try {
      const res = await callLogoutClearSTM(token);

      if (res?.message == "User logged out and token revoked") {
        sessionStorage.removeItem("userMenus");
        localStorage.removeItem("userId");
        dispatch(clearMenus());

        window.location.href = "/login";
        localStorage.removeItem("authToken");
        sessionStorage.removeItem("authToken");
      } else {
        console.error("Logout failed");
      }
    } catch (err) {
      console.error("Logout error:", err);
    }
  };

  useEffect(() => {
    const initials = getNameInitials();
    setInitials(initials);
  }, []);

  return (
    <Box className="navBar border-bottom">
      <div
        className="d-flex justify-content-between"
        style={{ height: "100%" }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            minWidth: "180px",
          }}
        >
          {allowedMenus.length > 0 && (
            <Box
              sx={{ display: "flex", alignItems: "center", cursor: "pointer" }}
              onClick={handleDropdownClick}
            >
              <Typography
                variant="h6"
                sx={{ fontWeight: 700, fontSize: "0.85rem", color: "#111827" }}
              >
                {displayIcon}

                <span style={{ paddingLeft: "0.375rem" }}>
                  {settingsIconOptions[selected]
                    ? selected
                    : selectedParent || selected}
                </span>
              </Typography>
              <ArrowDropDownIcon
                sx={{ color: "#111827", paddingLeft: "0.75%" }}
              />
            </Box>
          )}
        </Box>
        <Menu
          anchorEl={anchorEl}
          open={Boolean(anchorEl)}
          onClose={() => {
            setAnchorEl(null);
            setAnchorElSubMenu(null);
          }}
          PaperProps={{ sx: { borderRadius: "10px" } }}
        >
          {options.map((option) => {
            const matchedMenu = userMenus.find((m) => m.menuName === option);
            const isDirect = SETTINGS_DIRECT.includes(option);

            return (
              <MenuItem
                key={option}
                onClick={(e) => {
                  if (isDirect && matchedMenu) {
                    setAnchorEl(null);
                    setAnchorElSubMenu(null);
                    setSelected(option);
                    setSelectedParent(option);
                    navigate(matchedMenu.path);
                  } else if (groupedMenus[option]) {
                    setSelectedParent(option);
                    setAnchorElSubMenu(e.currentTarget);
                  } else if (matchedMenu) {
                    handleMenuClose(matchedMenu);
                  }
                }}
              >
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    width: "100%",
                    justifyContent: "space-between",
                    gap: "10px",
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "center" }}>
                    {renderMenuIcon(option)}
                    <span style={{ paddingLeft: "0.375rem" }}>{option}</span>
                  </Box>
                  {groupedMenus[option] && (
                    <ChevronRightIcon fontSize="small" />
                  )}
                </Box>
              </MenuItem>
            );
          })}
        </Menu>

        <Menu
          anchorEl={anchorElSubMenu}
          open={Boolean(anchorElSubMenu)}
          onClose={() => setAnchorElSubMenu(null)}
          anchorOrigin={{ vertical: "top", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "left" }}
          PaperProps={{
            sx: {
              borderRadius: "10px",
              minWidth: 180,
              mt: "-8px",
            },
          }}
        >
          {/* SETTINGS MODE */}
          {isSettingsMenu &&
            userMenus

              .filter(
                (m) =>
                  m.parentName === selectedParent &&
                  !SETTINGS_DIRECT.includes(m.menuName),
              )
              .sort((a, b) => a.displayOrder - b.displayOrder)
              .map((menu) => (
                <MenuItem
                  key={menu.label}
                  onClick={() => {
                    setAnchorElSubMenu(null);
                    setAnchorEl(null);
                    setSelected(menu.menuName);
                    setSelectedParent(menu.parentName);
                    if (menu.path) navigate(menu.path);
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "center" }}>
                    {settingsIconOptions[menu.label]}
                    <span style={{ paddingLeft: "0.375rem" }}>
                      {menu.label}
                    </span>
                  </Box>
                </MenuItem>
              ))}

          {/* NORMAL MODE */}
          {!isSettingsMenu &&
            groupedMenus[selectedParent]?.map((menu) => (
              <MenuItem
                key={menu.menuName}
                onClick={() => {
                  setAnchorElSubMenu(null);
                  setAnchorEl(null);
                  setSelected(menu.menuName);
                  setSelectedParent(menu.parentName || "");
                  navigate(menu.path);
                }}
              >
                <Box sx={{ display: "flex", alignItems: "center" }}>
                  {renderMenuIcon(menu.menuName)}
                  <span style={{ paddingLeft: "0.375rem" }}>
                    {menu.menuName}
                  </span>
                </Box>
              </MenuItem>
            ))}
        </Menu>

        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <TokenUsage />
          <IconButton
            aria-label="notifications"
            onClick={handleNotificationClick}
          >
            <NotificationsNoneIcon sx={{ color: "#6B7280" }} />
          </IconButton>

          {/* <IconButton
            aria-label="bubble-chart"
            onClick={handleBubbleChartClick}
          >
            <BubbleChartOutlinedIcon sx={{ color: "#6B7280" }} />
          </IconButton> */}
          {hasSettingsAccess && (
            <IconButton
              aria-label="settings"
              onClick={handleSettingsClick}
              sx={{
                color: isSettingsMenu ? "#3568FF" : "#6B7280",
              }}
            >
              {isSettingsMenu ? <HomeIcon /> : <SettingsOutlinedIcon />}
            </IconButton>
          )}

          <RouteToIQE variant="icon" />

          <Menu
            anchorEl={anchorElNoti}
            open={Boolean(anchorElNoti)}
            onClose={() => setAnchorElNoti(null)}
            PaperProps={{ sx: { borderRadius: "10px" } }}
          >
            <Notifications />
          </Menu>
          {/* <Menu
            anchorEl={anchorElBubble}
            open={Boolean(anchorElBubble)}
            onClose={() => setAnchorElBubble(null)}
            PaperProps={{ sx: { borderRadius: "10px" } }}
          >
            <TokenUsage />
          </Menu> */}
          <Avatar
            className="cursor-pointer"
            sx={{
              bgcolor: "#3568FF",
              width: 24,
              height: 24,
              fontSize: "0.75625rem",
            }}
            onClick={handleLogoutClick}
          >
            {initials}
          </Avatar>
          <Menu
            anchorEl={anchorElLogout}
            open={anchorElLogout}
            onClose={() => setAnchorElLogout(null)}
            slotProps={{
              paper: {
                elevation: 0,
                sx: {
                  borderRadius: "5px",
                  overflow: "visible",
                  filter: "drop-shadow(0px 2px 8px rgba(0,0,0,0.32))",
                  mt: 1.5,
                  "& .MuiAvatar-root": {
                    width: 32,
                    height: 32,
                    ml: -0.5,
                    mr: 1,
                  },
                  "&::before": {
                    content: '""',
                    display: "block",
                    position: "absolute",
                    top: 0,
                    right: 10,
                    width: 10,
                    height: 10,
                    bgcolor: "background.paper",
                    transform: "translateY(-50%) rotate(45deg)",
                    zIndex: 0,
                  },
                },
              },
            }}
            transformOrigin={{ horizontal: "right", vertical: "top" }}
            anchorOrigin={{ horizontal: "right", vertical: "bottom" }}
          >
            <MenuItem onClick={callLogout}>Logout</MenuItem>
          </Menu>
        </Box>
      </div>
    </Box>
  );
}
