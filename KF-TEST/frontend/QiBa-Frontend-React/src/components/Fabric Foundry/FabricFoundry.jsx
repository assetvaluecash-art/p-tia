import React, { useCallback, useEffect, useRef, useState } from "react";
import "./FabricFoundry.css";
import CustomerOverviewTab from "./tabs/CustomerOverviewTab";
import CustomerContextualizationTab from "./tabs/CustomerContextualizationTab";
import IngestStudioTab from "./tabs/IngestStudioTab";
import {
  clearFabricCustomer,
  FF_EVENTS,
  FF_SESSION_KEYS,
  readFabricCustomer,
  saveFabricCustomer,
} from "./fabricFoundryService";
import { showAlert } from "../../common/AlertMessage";
import { eventBus } from "../../common/mitt";

const TABS = [
  { id: "overview", label: "Customer Overview" },
  { id: "contextualization", label: "Customer Contextualization" },
  { id: "ingest", label: "Ingest Studio" },
];

function readSessionCustomer() {
  return {
    id: sessionStorage.getItem(FF_SESSION_KEYS.customerId) || "",
    name: sessionStorage.getItem(FF_SESSION_KEYS.customerName) || "",
  };
}

export default function FabricFoundry() {
  const initial = readSessionCustomer();
  const [activeTab, setActiveTab] = useState(initial.id ? "contextualization" : "overview");
  const [customerId, setCustomerId] = useState(initial.id);
  const [customerName, setCustomerName] = useState(initial.name);
  const [customerRecord, setCustomerRecord] = useState(() => readFabricCustomer());
  const ctxLeaveGuardRef = useRef(null);

  const navigateToTab = useCallback((tabId) => {
    if (!tabId || tabId === activeTab) return;
    const mapped = tabId === "onboarding" ? "overview" : tabId;
    if (
      mapped === "ingest" &&
      !sessionStorage.getItem(FF_SESSION_KEYS.customerId)
    ) {
      showAlert("Select a customer in Customer Contextualization first.", "error");
      return;
    }
    if (
      activeTab === "contextualization" &&
      mapped !== "contextualization" &&
      ctxLeaveGuardRef.current?.requestLeave
    ) {
      ctxLeaveGuardRef.current.requestLeave(() => setActiveTab(mapped));
      return;
    }
    setActiveTab(mapped);
  }, [activeTab]);

  useEffect(() => {
    const onSetTab = (tabId) => navigateToTab(tabId);
    eventBus.on(FF_EVENTS.setTab, onSetTab);
    return () => eventBus.off(FF_EVENTS.setTab, onSetTab);
  }, [navigateToTab]);

  useEffect(() => {
    eventBus.emit(FF_EVENTS.customerChanged, {
      customerId,
      customerName,
      customer: customerRecord,
      activeTab,
    });
  }, [customerId, customerName, customerRecord, activeTab]);

  const handleContextualizationCustomer = useCallback((customer) => {
    if (!customer?.customer_id) {
      clearFabricCustomer();
      setCustomerRecord(null);
      setCustomerId("");
      setCustomerName("");
      return;
    }
    saveFabricCustomer(customer);
    setCustomerRecord(customer);
    setCustomerId(customer.customer_id);
    setCustomerName(customer.customer_name || "");
  }, []);

  const handleOverviewSuccess = useCallback((customer) => {
    saveFabricCustomer(customer);
    setCustomerRecord(customer);
    setCustomerId(customer.customer_id);
    setCustomerName(customer.customer_name || "");
    setActiveTab("contextualization");
  }, []);

  const tabDisabled = (tabId) => {
    if (tabId === "overview" || tabId === "contextualization") return false;
    return !customerId;
  };

  return (
    <div className="wrapper fabric-foundry-page">
      <h1 className="ff-page-title">Fabric Foundry</h1>

      <nav className="ff-tabs" aria-label="Fabric Foundry workflow">
        {TABS.map((tab) => {
          const disabled = tabDisabled(tab.id);
          return (
            <button
              key={tab.id}
              type="button"
              className={`ff-tab ${activeTab === tab.id ? "active" : ""}`}
              disabled={disabled}
              onClick={() => !disabled && navigateToTab(tab.id)}
              title={
                disabled ? "Select a customer in Customer Contextualization first" : undefined
              }
            >
              {tab.label}
            </button>
          );
        })}
        <span className="ff-lock-note">
          {customerId
            ? `Active: ${customerName || customerId}`
            : "Workflow: Overview → Contextualize → Ingest"}
        </span>
      </nav>

      {activeTab === "overview" ? (
        <CustomerOverviewTab
          onWorkspaceCreated={handleContextualizationCustomer}
          onSuccess={handleOverviewSuccess}
        />
      ) : null}
      {activeTab === "contextualization" ? (
        <CustomerContextualizationTab
          customerId={customerId}
          customerName={customerName}
          onCustomerSelect={handleContextualizationCustomer}
          onContinueToIngest={() => setActiveTab("ingest")}
          leaveGuardRef={ctxLeaveGuardRef}
        />
      ) : null}
      {activeTab === "ingest" ? (
        <IngestStudioTab customerId={customerId} customerName={customerName} />
      ) : null}
    </div>
  );
}
