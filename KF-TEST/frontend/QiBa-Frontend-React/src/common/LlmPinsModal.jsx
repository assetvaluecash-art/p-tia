import React, { useMemo, useState } from "react";
import {
  Box,
  Typography,
  Tabs,
  Tab,
  CircularProgress,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
} from "@mui/material";
import { DataGrid } from "@mui/x-data-grid";
import { getLlmGovernance } from "./llmPinsService";

const FONT = '"DM Sans", system-ui, sans-serif';

const DAY_OPTIONS = [
  { value: 7, label: "Last 7 days" },
  { value: 15, label: "Last 15 days" },
  { value: 30, label: "Last 30 days" },
  { value: 60, label: "Last 60 days" },
  { value: 90, label: "Last 90 days" },
];

function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return (
    d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }) +
    ", " +
    d.toLocaleTimeString("en-GB", { hour12: false })
  );
}

// Outlined, borderless-background pill — matches the reference screenshots
// (colored border + colored text on a white/transparent background, no icon).
function Pill({ label, color }) {
  if (!label) return <span style={{ color: "#9ca3af" }}>—</span>;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "3px 12px",
        borderRadius: "999px",
        fontSize: "0.8125rem",
        fontWeight: 500,
        color,
        background: "transparent",
        border: `1px solid ${color}`,
        fontFamily: FONT,
        lineHeight: 1.4,
      }}
    >
      {label}
    </span>
  );
}

function HealthChip({ value }) {
  if (!value) return <span style={{ color: "#9ca3af" }}>—</span>;
  const colors = {
    healthy: "#16a34a",
    unhealthy: "#dc2626",
    unchecked: "#6b7280",
  };
  return <Pill label={value} color={colors[value] || colors.unchecked} />;
}

function ConfidenceChip({ value }) {
  if (!value) return <span style={{ color: "#9ca3af" }}>—</span>;
  const isDb = value === "db";
  return <Pill label={value} color={isDb ? "#16a34a" : "#ea580c"} />;
}

function SourceBadge({ source }) {
  if (!source) return <span style={{ color: "#9ca3af" }}>—</span>;
  const isDb = source.toLowerCase() === "db";
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "3px 12px",
        borderRadius: "999px",
        fontSize: "0.8125rem",
        fontWeight: 500,
        color: isDb ? "#fff" : "#374151",
        background: isDb ? "#2563eb" : "transparent",
        border: isDb ? "none" : "1px solid #d1d5db",
        fontFamily: FONT,
        lineHeight: 1.4,
      }}
    >
      {isDb ? "DB pin" : "YAML"}
    </span>
  );
}

// Flat, borderless-feeling DataGrid styling to match the reference screenshots:
// white header, thin single row-separator lines, no vertical grid lines,
// no bold header underline, comfortable row height.
const gridSx = {
  border: "1px solid #e5e7eb",
  borderRadius: "12px",
  background: "#fff",
  fontFamily: FONT,
  "& .MuiDataGrid-columnHeaders": {
    background: "#fff",
    borderBottom: "1px solid #eef0f2",
  },
  "& .MuiDataGrid-columnHeader": {
    outline: "none",
  },
  "& .MuiDataGrid-columnHeaderTitle": {
    fontFamily: FONT,
    fontSize: "0.8125rem",
    fontWeight: 600,
    color: "#6b7280",
  },
  "& .MuiDataGrid-columnSeparator": {
    display: "none",
  },
  "& .MuiDataGrid-cell": {
    fontFamily: FONT,
    fontSize: "0.875rem",
    color: "#111827",
    borderBottom: "1px solid #f1f2f4",
    outline: "none",
  },
  "& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within": {
    outline: "none",
  },
  "& .MuiDataGrid-row": {
    background: "#fff",
  },
  "& .MuiDataGrid-row:hover": {
    background: "#fafafa",
  },
  "& .MuiDataGrid-row:last-of-type .MuiDataGrid-cell": {
    borderBottom: "none",
  },
  "& .MuiDataGrid-footerContainer": {
    borderTop: "1px solid #eef0f2",
    minHeight: 52,
  },
  "& .MuiDataGrid-virtualScroller": {
    background: "#fff",
  },
  "& .MuiTablePagination-root": {
    fontFamily: FONT,
    color: "#374151",
    width: "100%",
  },
  "& .MuiTablePagination-toolbar": {
    display: "flex",
    alignItems: "center",
    minHeight: 52,
    px: 1,
  },
  "& .MuiTablePagination-selectLabel": {
    fontFamily: FONT,
    fontSize: "0.8125rem",
    color: "#6b7280",
    margin: 0,
  },
  "& .MuiTablePagination-displayedRows": {
    fontFamily: FONT,
    fontSize: "0.8125rem",
    color: "#374151",
    margin: 0,
  },
  "& .MuiTablePagination-select": {
    fontFamily: FONT,
    fontSize: "0.8125rem",
    color: "#374151",
    display: "flex",
    alignItems: "center",
  },
  "& .MuiTablePagination-selectIcon": {
    color: "#6b7280",
  },
  "& .MuiTablePagination-actions": {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    marginLeft: "16px",
  },
  "& .MuiTablePagination-actions .MuiIconButton-root": {
    color: "#374151",
    padding: "6px",
  },
  "& .MuiTablePagination-actions .Mui-disabled": {
    color: "#d1d5db",
  },
};

function PinsTab({ pins }) {
  const rows = useMemo(
    () => pins.map((pin, i) => ({ id: pin.model_id || pin.alias || i, ...pin })),
    [pins]
  );

  const columns = useMemo(
    () => [
      {
        field: "alias",
        headerName: "Alias",
        flex: 1,
        minWidth: 160,
        renderCell: (params) => (
          <Box>
            <Typography sx={{ fontFamily: FONT, fontSize: "0.875rem", fontWeight: 600, color: "#111827" }}>
              {params.value}
            </Typography>
            {params.row.info_key_stale && (
              <Typography sx={{ fontFamily: FONT, fontSize: "0.725rem", color: "#f59e0b" }}>
                model_info.key is stale
              </Typography>
            )}
          </Box>
        ),
      },
      {
        field: "source",
        headerName: "Source",
        width: 110,
        renderCell: (params) => <SourceBadge source={params.value} />,
      },
      {
        field: "pinned_backend",
        headerName: "Pinned to",
        flex: 1,
        minWidth: 200,
        valueFormatter: (value) => value || "—",
      },
      {
        field: "health",
        headerName: "Health",
        width: 130,
        renderCell: (params) => <HealthChip value={params.value} />,
      },
      {
        field: "calls",
        headerName: "Calls",
        type: "number",
        width: 110,
        valueFormatter: (value) => (value != null ? value.toLocaleString() : "—"),
      },
      {
        field: "tokens",
        headerName: "Tokens",
        type: "number",
        width: 130,
        valueFormatter: (value) => (value != null ? value.toLocaleString() : "—"),
      },
      {
        field: "last_used",
        headerName: "Last used",
        width: 180,
        valueFormatter: (value) => formatDate(value),
      },
    ],
    []
  );

  return (
    <Box sx={{ mt: 2 }}>
      <DataGrid
        rows={rows}
        columns={columns}
        autoHeight
        disableRowSelectionOnClick
        rowHeight={56}
        columnHeaderHeight={48}
        pageSizeOptions={[10, 25, 50]}
        initialState={{
          pagination: { paginationModel: { pageSize: 10 } },
        }}
        sx={gridSx}
        slotProps={{
          filterPanel: { sx: { fontFamily: FONT } },
        }}
      />
    </Box>
  );
}

function HistoryTab({ history }) {
  const rows = useMemo(
    () => history.map((h, i) => ({ id: `${h.alias}-${h.at}-${i}`, ...h })),
    [history]
  );

  const columns = useMemo(
    () => [
      {
        field: "at",
        headerName: "When",
        width: 180,
        valueFormatter: (value) => formatDate(value),
      },
      {
        field: "alias",
        headerName: "Alias",
        flex: 1,
        minWidth: 150,
        renderCell: (params) => (
          <Typography sx={{ fontFamily: FONT, fontSize: "0.875rem", fontWeight: 600 }}>
            {params.value}
          </Typography>
        ),
      },
      {
        field: "event",
        headerName: "Event",
        width: 130,
      },
      {
        field: "from_backend",
        headerName: "From",
        flex: 1,
        minWidth: 160,
        valueFormatter: (value) => value || "—",
      },
      {
        field: "to_backend",
        headerName: "To",
        flex: 1,
        minWidth: 160,
        valueFormatter: (value) => value || "—",
      },
      {
        field: "actor",
        headerName: "Actor",
        width: 150,
        valueFormatter: (value) => value || "—",
      },
      {
        field: "confidence",
        headerName: "Confidence",
        width: 130,
        renderCell: (params) => <ConfidenceChip value={params.value} />,
      },
    ],
    []
  );

  return (
    <Box sx={{ mt: 2 }}>
      <DataGrid
        rows={rows}
        columns={columns}
        autoHeight
        disableRowSelectionOnClick
        rowHeight={56}
        columnHeaderHeight={48}
        pageSizeOptions={[10, 25, 50]}
        initialState={{
          pagination: { paginationModel: { pageSize: 10 } },
        }}
        sx={gridSx}
        slotProps={{
          filterPanel: { sx: { fontFamily: FONT } },
        }}
      />
    </Box>
  );
}

export default function LlmPinsModal() {
  const [tab, setTab] = useState(0);
  const [days, setDays] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchData = (selectedDays) => {
    setLoading(true);
    setError(null);
    getLlmGovernance(selectedDays)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  const handleDaysChange = (e) => {
    const value = e.target.value;
    setDays(value);
    fetchData(value);
  };

  return (
    <Box
      sx={{
        height: "100%",
        overflowY: "auto",
        px: 3,
        py: 2.5,
        fontFamily: FONT,
        background: "#f9fafb",
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          mb: 2,
        }}
      >
        <Typography
          sx={{
            fontFamily: FONT,
            fontSize: "1.1rem",
            fontWeight: 700,
            color: "#111827",
          }}
        >
          LLM Pins
        </Typography>

        <FormControl
          size="small"
          sx={{
            minWidth: 180,
            "& .MuiOutlinedInput-root": { fontFamily: FONT, fontSize: "0.85rem" },
            "& .MuiInputLabel-root": { fontFamily: FONT, fontSize: "0.85rem" },
          }}
        >
          <InputLabel id="days-filter-label">No. of Days</InputLabel>
          <Select
            labelId="days-filter-label"
            label="No. of Days"
            value={days}
            onChange={handleDaysChange}
          >
            {DAY_OPTIONS.map((opt) => (
              <MenuItem key={opt.value} value={opt.value} sx={{ fontFamily: FONT, fontSize: "0.85rem" }}>
                {opt.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>

      <Box
        sx={{
          background: "#fff",
          borderRadius: "12px",
          border: "1px solid #e5e7eb",
          p: 2,
          minHeight: "calc(100vh - 140px)",
        }}
      >
        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v)}
          sx={{
            borderBottom: "1px solid #e5e7eb",
            "& .MuiTab-root": {
              fontFamily: FONT,
              fontSize: "0.9125rem",
              fontWeight: 500,
              textTransform: "none",
              minHeight: 44,
              color: "#6b7280",
            },
            "& .Mui-selected": { color: "#2563eb !important", fontWeight: 600 },
            "& .MuiTabs-indicator": { backgroundColor: "#2563eb" },
          }}
        >
          <Tab label="PINS" />
          <Tab label="HISTORY" />
        </Tabs>

        {!days && !loading && (
          <Box sx={{ mt: 6, textAlign: "center", color: "#9ca3af", fontFamily: FONT, fontSize: "0.9125rem" }}>
            Select a "No. of Days" filter above to load data.
          </Box>
        )}

        {loading && (
          <Box sx={{ display: "flex", justifyContent: "center", mt: 6 }}>
            <CircularProgress size={32} />
          </Box>
        )}

        {!loading && error && (
          <Box sx={{ mt: 4, textAlign: "center", color: "#b91c1c", fontFamily: FONT, fontSize: "0.9125rem" }}>
            Failed to load data: {error}
          </Box>
        )}

        {!loading && !error && days && data && (
          <>
            {tab === 0 && <PinsTab pins={data.pins || []} />}
            {tab === 1 && <HistoryTab history={data.history || []} />}
          </>
        )}
      </Box>
    </Box>
  );
}