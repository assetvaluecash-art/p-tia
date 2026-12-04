import React from "react";

const GRAFANA_DASHBOARD_URL = import.meta.env.VITE_GRAPHANA_URL;

export default function GrafanaDashboard() {
  return (
    <div className="wrapper">
      <iframe
        src={GRAFANA_DASHBOARD_URL}
        style={{ width: "100%", height: "100%", border: "none" }}
        title="Grafana Dashboard"
      />
    </div>
  );
}
