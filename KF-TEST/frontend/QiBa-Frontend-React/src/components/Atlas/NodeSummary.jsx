import React, { useState, useEffect } from "react";
import "../../css/NodeSummary.css";
import { atlasService } from "./atlasService";

import { DataGrid } from "@mui/x-data-grid";
import { Box, Chip, Tabs, Tab, } from "@mui/material";
import LoaderOverlay from "../../common/LoaderOverlay";
import { sortByLabelPriority } from "./sortLabels";

const groupRelationships = (data = []) => {
  return data.reduce((acc, item) => {
    const type = item.relationshipType || "UNKNOWN";

    if (!acc[type]) {
      acc[type] = [];
    }

    acc[type].push(item);
    return acc;
  }, {});
};

const RELATION_CONFIG = {
  IMPACTS: {
    label: "→ IMPACTS",
    gradient: "linear-gradient(135deg, #ecfdf5, #d1fae5)",
    border: "#10b981",
    text: "#065f46",
  },
  PART_OF: {
    label: "← PART_OF",
    gradient: "linear-gradient(135deg, #eff6ff, #dbeafe)",
    border: "#3b82f6",
    text: "#1e3a8a",
  },
  GOVERNED_BY: {
    label: "← GOVERNED BY",
    gradient: "linear-gradient(135deg, #eef2ff, #e0e7ff)",
    border: "#9e9ff4",
    text: "#3730a3",
  },
  NODE_IN_DOMAIN: {
    label: "← DOMAIN",
    gradient: "linear-gradient(135deg, #fffbeb, #fef3c7)",
    border: "#f59e0b",
    text: "#92400e",
  },
};

const RelationshipCards = ({ process, relationships = [], loading }) => {
  const title = process?.name || "—";
  const code = process?.id || "—";

  const grouped = groupRelationships(relationships);
  const groupKeys = Object.keys(grouped);

  const [activeGroups, setActiveGroups] = useState([]);

  useEffect(() => {
    if (groupKeys.length) {
      setActiveGroups(groupKeys);
    } else {
      setActiveGroups([]);
    }
  }, [relationships]);

  const toggleGroup = (type) => {
    setActiveGroups((prev = []) =>
      prev.includes(type)
        ? prev.filter((t) => t !== type)
        : [...prev, type]
    );
  };

  return (
    <div className="pi-right">
      <div className="header-node">RELATIONSHIP INSPECTOR</div>

      <div className="pi-right-body">
        <div className="pi-right-title">{title}</div>
        <div className="pi-right-subtitle">{code}</div>

        {loading ? (
          <div style={{ padding: 20 }}>Loading...</div>
        ) : (
          groupKeys.map((type) => {
            const config = RELATION_CONFIG[type] || {
              label: type.replaceAll("_", " "),
              color: "blue",
            };

            const isOpen = activeGroups.includes(type);

            return (
              <div
                key={type}
                className="pi-group"
                style={{
                  background: config.gradient,
                  borderLeft: `4px solid ${config.border}`,
                }}
              >
                <div
                  className="pi-group-header"
                  style={{ color: config.text }}
                  onClick={() => toggleGroup(type)}
                >
                  <span>{config.label}</span>
                  <span className="pi-group-arrow">
                    {isOpen ? "▾" : "▸"}
                  </span>
                </div>
                {isOpen && (
                  <div className="pi-group-body">
                    {grouped[type].map((item, i) => (
                      <div key={i} className="pi-card">
                        <div className="pi-card-title">
                          {item.name || "Domain"}
                        </div>
                        <div className="pi-card-sub">
                          {item.label}
                        </div>
                        {item.description ? (
                          <div className="pi-card-desc">
                            {item.description}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}

              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

const columns = [
  {
    field: "id",
    headerName: "ID",
    flex: 1,
    renderCell: (params) => (
      <span
        style={{
          color: "#1976d2",
          fontWeight: 600,
        }}
      >
        {params.value}
      </span>
    ),
  },
  {
    field: "name",
    headerName: "Name",
    flex: 2,
  },
  {
    field: "domainPath",
    headerName: "Domain Path",
    flex: 3,
  },
  {
    field: "edges",
    headerName: "Relationships",
    flex: 1,
    renderCell: (params) => (
      <span>
        <span
          style={{
            color: "#1976d2",
            fontWeight: 600,
            fontSize: "1.225rem"
          }}
        >
          {params.value}
        </span>{" "}
        edges
      </span>
    ),
  },
  {
    field: "status",
    headerName: "Status",
    flex: 1,
    renderCell: (params) => {
      const status = params.value || "UNKNOWN";

      let color = "default";
      if (status === "ACTIVE") color = "success";
      else if (status === "INACTIVE") color = "default";
      else if (status === "ERROR") color = "error";

      return (
        <Chip
          label={status}
          size="small"
          color={color}
          variant="filled"
          sx={{
            backgroundColor: "#b8ecc6",
            color: "#1b5e20",
            fontWeight: 500
          }}
        />
      );
    },
  },
];

const TopNavigation = React.memo(({ domainData, activeLabel, onChange, activeColor }) => {
  const handleChange = (event, newValue) => {
    onChange(newValue);
  };

  return (
    <Box sx={{ borderBottom: "1px solid #e5e7eb" }}>
      <Tabs
        value={activeLabel}
        onChange={handleChange}
        variant="scrollable"
        scrollButtons="auto"
        allowScrollButtonsMobile
        TabIndicatorProps={{
          style: {
            height: 3,
            borderRadius: 2,
            backgroundColor: activeColor
          },
        }}
        sx={{
          minHeight: 48,

          "& .MuiTabs-scrollButtons": {
            color: "#6b7280",
          },
        }}
      >
        {domainData.map((item, index) => {
          const isActive = activeLabel === item.label;

          return (
            <Tab
              key={index}
              value={item.label}
              label={
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span>{item.label.replace(/_/g, " ")}</span>

                  <span
                    style={{
                      background: item.color,
                      color: "#fff",
                      borderRadius: "999px",
                      padding: "2px 8px",
                      fontSize: "0.85rem",
                      fontWeight: 600,
                    }}
                  >
                    {item.domain_label_count}
                  </span>
                </div>
              }
              sx={{
                textTransform: "none",
                minHeight: 48,
                fontSize: "0.975rem",
                fontWeight: isActive ? 600 : 500,
                color: isActive ? item.color : "#6b7280",

                "&.Mui-selected": {
                  color: item.color,
                },
              }}
            />
          );
        })}
      </Tabs>
    </Box>
  );
});

const NodeSummary = ({ payload }) => {
  const [nodes, setNodes] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [relationships, setRelationships] = useState([]);
  const [relLoading, setRelLoading] = useState(false);

  const domainData = payload?.domainData || [];

  const [activeLabel, setActiveLabel] = useState(payload?.label);

  useEffect(() => {
    if (payload?.domain && activeLabel) {
      fetchNodes(activeLabel);
    }
  }, [activeLabel, payload?.domain]);

  const fetchNodes = async (labelParam) => {
    try {
      setLoading(true);
      setSelected(null);
      setRelationships([]);

      const data = await atlasService.getGroupedNodeInfo(
        payload.domain,
        labelParam
      );

      const uniqueMap = new Map();

      data.forEach((item, index) => {
        if (!uniqueMap.has(item.id)) {
          uniqueMap.set(item.id, {
            id: item.id || `NODE-${index}`,
            name: item.name,
            domainPath: item.domainPath || "-",
            edges: item.relationships,
            status: item.status || "ACTIVE",
          });
        }
      });

      const getPrefix = (label = "") => {
        const map = {
          ProductLine: "PL",
          Function: "FUN",
          SubFunction: "SUBFUN",
          Process: "PROC",
          Requirement: "REQ",
        };
        return map[label] || label?.substring(0, 2)?.toUpperCase() || "ND";
      };

      const prefix = getPrefix(labelParam);

      const formatted = Array.from(uniqueMap.values()).map((item) => ({
        ...item,
        id: `${prefix}-${item.id}`,
      }));

      setNodes(formatted);

      if (formatted.length > 0) {
        const firstNode = formatted[0];
        setSelected(firstNode);
        fetchRelationships(firstNode.name);
      }
    } catch (error) {
      console.error("Node API failed:", error);
      setNodes([]);
      setSelected(null);
      setRelationships([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchRelationships = async (name) => {
    try {
      setRelLoading(true);

      const data = await atlasService.getRelatedNodesByNameDomainV3(
        payload.domain,
        name
      );

      const filtered = data.filter(
        (item) => item.label !== "DomainRoot"
      );

      setRelationships(filtered);
    } catch (error) {
      console.error("Relationships API failed:", error);
    } finally {
      setRelLoading(false);
    }
  };

  const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#8b5cf6', '#f59e0b'];

  const domainDataWithColors = React.useMemo(() => {
    const sorted = sortByLabelPriority(domainData);

    return sorted.map((item, index) => ({
      ...item,
      color: COLORS[index % COLORS.length]
    }));
  }, [domainData]);

  const activeColor = React.useMemo(() => {
    const active = domainDataWithColors.find(d => d.label === activeLabel);
    return active?.color || "#1976d2";
  }, [domainDataWithColors, activeLabel]);

  return (
    <>
      <TopNavigation
        domainData={domainDataWithColors}
        activeLabel={activeLabel}
        onChange={setActiveLabel}
        activeColor={activeColor}
      />

      <div className="pi-root">
        <LoaderOverlay loading={loading} />

        <div className="pi-left">
          <div className="header-node">
            <div className="pi-left-title">{activeLabel || "Nodes"}</div>

            <Chip
              variant="outlined"
              sx={{
                background: "#e0f2fe",
                borderRadius: "18px",
                fontWeight: 600,
              }}
              label={`${nodes.length} nodes in ${payload?.domain}`}
            />
          </div>

          <Box
            sx={{
              flex: 1,
              width: "100%",
              background: "#fff",
              height: "calc(100vh - 220px)",
              overflow: "hidden",
            }}
          >
            <DataGrid
              rows={nodes}
              columns={columns}
              loading={loading}
              pageSize={8}
              hideFooter
              disableSelectionOnClick
              autoHeight={false}
              sx={{
                height: "100%",
                border: "none",
                "& .MuiDataGrid-virtualScroller": {
                  overflowY: "auto",
                },
              }}
              onRowClick={(params) => {
                setSelected(params.row);
                fetchRelationships(params.row.name);
              }}
              getRowClassName={(params) =>
                selected?.id === params.row.id ? "selected-row" : ""
              }
            />
          </Box>
        </div>

        <RelationshipCards
          process={selected}
          relationships={relationships}
          loading={relLoading}
        />
      </div>
    </>
  );
};

export default NodeSummary;