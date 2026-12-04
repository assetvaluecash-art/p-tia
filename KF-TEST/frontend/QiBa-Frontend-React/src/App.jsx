import React from "react";
import "./App.css";
import ChatLayout from "./components/Chat AI/ChatLayout";
import ChatSideBar from "./components/Chat AI/ChatSideBar";
import NavBar from "./common/Navbar";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import Login from "./components/Login";
import PromptSideBar from "./components/Prompt Library/PromptSideBar";
import PromptLibrary from "./components/Prompt Library/PromptLibrary";
import theme from "./theme";
import { ThemeProvider } from "@mui/material/styles";
import KnowledgeTraining from "./components/Knowledge Training/KnowledgeTraining";
import QEPlaybook from "./components/QE Playbook/Qeplaybook";
import KnowledgeTrainingSideBar from "./components/Knowledge Training/KnowledgeTrainingSideBar";
import QEPlaybookSidebar from "./components/QE Playbook/QEPlaybookSideBar";
import TestAgentSideBar from "./components/Test Agent/TestAgentSideBar";
import TestAgentWrapper from "./components/Test Agent/TestAgentWrapper";
import GrapanaDashboard from "./components/Grafana Dashboard/GrapanaDashboard";
import GrapanaDashboardSideBar from "./components/Grafana Dashboard/GraphanaDashboardSideBar";
import RootLayout from "./common/middleware/RootLayout.jsx";
import { updateActivity } from "./common/middleware/commonMiddleware.js";
import AgentticWorkflowSidebar from "./components/Agentic Workflow/AgentticWorkflowSidebar.jsx";
import AgenticWorkflow from "./components/Agentic Workflow/AgenticWorkflow.jsx";
import IngestionConsole from "./components/Ingestion Console/ingestion_console_ui.jsx";
import ChatSideBarV2 from "./components/Chat AI V2/ChatSideBarV2.jsx";
import ChatLayoutV2 from "./components/Chat AI V2/ChatLayoutV2.jsx";
import Atlas from "./components/Atlas/Atlas.jsx";
import AtlasSidebar from "./components/Atlas/AtlasSidebar.jsx";
import AtlasSummary from "./components/Atlas/AtlasSummary.jsx";
import Users from "./components/Users/Users.jsx";
import Customers from "./components/Customers/Customers.jsx";
import UserManagementSideBar from "./components/User Management/UserManementSideBar.jsx";
import S2d from "./components/Test Agent/S2D/S2d.jsx";
import Roles from "./components/Roles/Roles.jsx";
import MenuMaster from "./components/MenuMaster/MenuMaster.jsx";
import Integration from "./components/Integration/Integration.jsx";
import Restricted from "./components/Restricted/Restricted.jsx";
import ProtectedRoute from "./ProtectedRoute.jsx";

import { useDispatch } from "react-redux";
import { setMenus } from "./store/menuSlice";
import { useEffect } from "react";
import ChatSideBarV3 from "./components/Chat AI V3/ChatSideBarV3.jsx";
import ChatLayoutV3 from "./components/Chat AI V3/ChatLayoutV3.jsx";
import LlmPinsModal from "./common/LlmPinsModal.jsx";
import KnowledgeFabricSidebarV3 from "./components/KnowledgeFabricV3/KnowledgeFabricSidebarV3.jsx";
import KnowledgeFabricIngest from "./components/KnowledgeFabricV3/KnowledgeFabricIngest.jsx";
import AuthCallback from "./components/AuthCallback.jsx";
import FabricFoundry from "./components/Fabric Foundry/FabricFoundry.jsx";
import FabricFoundrySidebar from "./components/Fabric Foundry/FabricFoundrySidebar.jsx";

const LoginWrapper = () => (
  <div className="main-wrapper">
    <ThemeProvider theme={theme}>
      <Login />
    </ThemeProvider>
  </div>
);

const AppLayout = ({ Sidebar, Content }) => {
  return (
    <div className="main-wrapper">
      <ThemeProvider theme={theme}>
        <div className="app-layout">
          <Sidebar />

          <div className="right-section">
            <NavBar />
            <Content />
          </div>
        </div>
      </ThemeProvider>
    </div>
  );
};

const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      {
        path: "/dashboard",
        element: (
          <ProtectedRoute>
            <AppLayout
              Sidebar={GrapanaDashboardSideBar}
              Content={GrapanaDashboard}
            />
          </ProtectedRoute>
        ),
      },
      {
        path: "/promptLibrary",
        element: (
          <ProtectedRoute>
            <AppLayout Sidebar={PromptSideBar} Content={PromptLibrary} />
          </ProtectedRoute>
        ),
      },
      {
        path: "/chatUI",
        element: (
          <ProtectedRoute>
            <AppLayout Sidebar={ChatSideBar} Content={ChatLayout} />
          </ProtectedRoute>
        ),
      },
      {
        path: "/chat",
        element: (
          <ProtectedRoute>
            <AppLayout Sidebar={ChatSideBarV2} Content={ChatLayoutV2} />
          </ProtectedRoute>
        ),
      },
      {
        path: "/chatDeepResearch",
        element: (
          <ProtectedRoute>
            <AppLayout Sidebar={ChatSideBarV3} Content={ChatLayoutV3} />
          </ProtectedRoute>
        ),
      },
      {
        path: "/test-agent",
        element: (
          <ProtectedRoute>
            <AppLayout Sidebar={TestAgentSideBar} Content={TestAgentWrapper} />
          </ProtectedRoute>
        ),
      },
      {
        path: "/knowledge-training",
        element: (
          <ProtectedRoute>
            <AppLayout
              Sidebar={KnowledgeTrainingSideBar}
              Content={KnowledgeTraining}
            />
          </ProtectedRoute>
        ),
      },
      {
        path: "/qe-playbook",
        element: (
          <ProtectedRoute>
            <AppLayout Sidebar={QEPlaybookSidebar} Content={QEPlaybook} />
          </ProtectedRoute>
        ),
      },
      {
        path: "/agent-workflow",
        element: (
          <ProtectedRoute>
            <AppLayout
              Sidebar={AgentticWorkflowSidebar}
              Content={AgenticWorkflow}
            />
          </ProtectedRoute>
        ),
      },
      {
        path: "/ingestion-console",
        element: (
          <ProtectedRoute>
            <AppLayout
              Sidebar={GrapanaDashboardSideBar}
              Content={IngestionConsole}
            />
          </ProtectedRoute>
        ),
      },
      {
        path: "/atlas",
        element: (
          <ProtectedRoute>
            <AppLayout Sidebar={AtlasSidebar} Content={Atlas} />
          </ProtectedRoute>
        ),
      },
      {
        path: "/user-management",
        element: (
          <ProtectedRoute>
            <AppLayout
              Sidebar={UserManagementSideBar}
              Content={Users}
            />
          </ProtectedRoute>
        ),
      },
      {
        path: "/customer-onboarding",
        element: (
          <ProtectedRoute>
            <AppLayout Sidebar={UserManagementSideBar} Content={Customers} />
          </ProtectedRoute>
        ),
      },
      {
        path: "/s2d",
        element: (
          <ProtectedRoute>
            <AppLayout Sidebar={GrapanaDashboardSideBar} Content={S2d} />
          </ProtectedRoute>
        ),
      },
      {
        path: "/role-management",
        element: (
          <ProtectedRoute>
            <AppLayout
              Sidebar={UserManagementSideBar}
              Content={Roles}
            />
          </ProtectedRoute>
        ),
      },
      {
        path: "/menu-management",
        element: (
          <ProtectedRoute>
            <AppLayout Sidebar={UserManagementSideBar} Content={MenuMaster} />
          </ProtectedRoute>
        ),
      },
      {
        path: "/integrations",
        element: (
          <ProtectedRoute>
            <AppLayout
              Sidebar={GrapanaDashboardSideBar}
              Content={Integration}
            />
          </ProtectedRoute>
        ),
      },
      {
        path: "/llm-pins",
        element: (
          <ProtectedRoute>
            <AppLayout
              Sidebar={GrapanaDashboardSideBar}
              Content={LlmPinsModal}
            />
          </ProtectedRoute>
        ),
      },
      {
        path: "/knowledgeFabric-v3",
        element: (
          <ProtectedRoute>
            <AppLayout
              Sidebar={KnowledgeFabricSidebarV3}
              Content={KnowledgeFabricIngest}
            />
          </ProtectedRoute>
        ),
      },
      {
        path: "/fabricFoundry",
        element: (
          <ProtectedRoute>
            <AppLayout
              Sidebar={FabricFoundrySidebar}
              Content={FabricFoundry}
            />
          </ProtectedRoute>
        ),
      },
      {
        path: "/restricted",
        element: (
          <ProtectedRoute>
            <AppLayout Sidebar={UserManagementSideBar} Content={Restricted} />
          </ProtectedRoute>
        ),
      },
      { path: "/login", element: <LoginWrapper /> },
      { path: "/auth/ms-callback", element: <AuthCallback /> },
      { path: "/", element: <LoginWrapper /> },
    ],
  },
]);

function App() {
  const dispatch = useDispatch();
  useEffect(() => {
    const updateScale = () => {
      const width = window.innerWidth;

      if (width >= 3840) {
        document.documentElement.style.fontSize = "4rem";
      } else if (width >= 2560) {
        document.documentElement.style.fontSize = "1.4rem";
      } else if (width >= 1920) {
        document.documentElement.style.fontSize = "1rem";
      } else {
        document.documentElement.style.fontSize = "0.9rem";
      }
    };

    updateScale();

    window.addEventListener("resize", updateScale);

    return () => window.removeEventListener("resize", updateScale);
  }, []);

  useEffect(() => {
    // ✅ restore menus from sessionStorage
    const storedMenus = sessionStorage.getItem("userMenus");

    if (storedMenus) {
      dispatch(setMenus(JSON.parse(storedMenus)));
    }

    // ✅ activity listeners (moved inside useEffect)
    const events = ["click", "mousemove", "keydown", "touchstart"];

    events.forEach((evt) => {
      window.addEventListener(evt, updateActivity);
    });

    return () => {
      events.forEach((evt) => {
        window.removeEventListener(evt, updateActivity);
      });
    };
  }, [dispatch]);

  return <RouterProvider router={router} />;
}

export default App;
