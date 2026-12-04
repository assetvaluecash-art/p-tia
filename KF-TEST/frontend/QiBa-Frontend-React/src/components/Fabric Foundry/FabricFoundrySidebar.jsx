import React, { useEffect, useState } from "react";
import { Box } from "@mui/material";
import Sidebar from "../../common/Sidebar";
import { eventBus } from "../../common/mitt";
import { FF_EVENTS, FF_SESSION_KEYS } from "./fabricFoundryService";

const ACTIONS = [
  "Customer Overview",
  "Customer Contextualization",
  "Ingest Studio",
];

export default function FabricFoundrySidebar() {
  const [, setTick] = useState(0);

  useEffect(() => {
    const refresh = () => setTick((t) => t + 1);
    eventBus.on(FF_EVENTS.customerChanged, refresh);
    return () => eventBus.off(FF_EVENTS.customerChanged, refresh);
  }, []);

  const hasCustomer = !!sessionStorage.getItem(FF_SESSION_KEYS.customerId);

  const actionMap = {
    "Customer Overview": () => eventBus.emit(FF_EVENTS.setTab, "overview"),
    "Customer Contextualization": () =>
      eventBus.emit(FF_EVENTS.setTab, "contextualization"),
    "Ingest Studio": () => {
      if (!hasCustomer) return;
      eventBus.emit(FF_EVENTS.setTab, "ingest");
    },
  };

  return (
    <Box
      sx={{
        height: "100%",
        fontSize: "0.975rem",
        fontFamily: "'Montserrat', system-ui, sans-serif !important",
        "& *": { fontFamily: "'Montserrat', system-ui, sans-serif !important" },
      }}
    >
      <Sidebar
        actionMap={actionMap}
        title="Pulse"
        onNewChat={() => eventBus.emit(FF_EVENTS.setTab, "overview")}
        onSearch={() => {}}
        recentChats={{}}
        // actionDetails={ACTIONS}
        actionDetailsIconMap={{}}
        compName="fabricFoundry"
      />
    </Box>
  );
}
