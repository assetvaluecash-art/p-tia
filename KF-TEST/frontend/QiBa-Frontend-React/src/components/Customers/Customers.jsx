import React, { useEffect, useMemo, useState } from "react";
import { IconButton, Menu, MenuItem } from "@mui/material";
import { DataGrid } from "@mui/x-data-grid";
import { MoreVertical, Plus } from "lucide-react";
import CliMatrix from "../Test Agent/CLI/CliMatrix";
import "../Test Agent/CLI/CliAgent.css";
import "./Customers.css";
import {
  customerCards,
  customerColumns,
  customerEmptyMessage,
  customerRowMenu,
  customersPage,
} from "./customersContent";
import {
  activateCustomer,
  deactivateCustomer,
  getCustomerById,
  getCustomerDetails,
  getIndustries,
  getRegions,
  mapCustomer,
  mapCustomerDetails,
} from "./customerService";
import AddCustomerModal from "./AddCustomerModal";
import ViewCustomerModal from "./ViewCustomerModal";
import { showAlert } from "../../common/AlertMessage";

const STATUS_CLASS = {
  ACTIVE: "cliagent-status--success",
  DRAFT: "cliagent-status--warning",
  SUSPENDED: "cliagent-status--danger",
  INACTIVE: "cliagent-status--danger",
};

function rowCustomerId(row) {
  return row?.customerId ?? row?.id;
}

function isRowActionDisabled(actionId, status) {
  const current = String(status || "").toUpperCase();
  if (actionId === "activate") return current === "ACTIVE";
  if (actionId === "deactivate") return current !== "ACTIVE";
  return false;
}

function isRowActionHidden(actionId, status) {
  const current = String(status || "").toUpperCase();

  if (actionId === "activate") return current === "ACTIVE";
  if (actionId === "deactivate") return current !== "ACTIVE";

  return false;
}

const SUMMARY_FIELDS = {
  total_customers: "totalCustomers",
  active_customers: "active",
  inactive_customers: "inactive",
};

const SELECT_FIELDS = new Set(["industry", "region", "status"]);

function columnLabel(id) {
  return customerColumns.find((column) => column.id === id)?.label || id;
}

function uniqueValues(rows, key) {
  return [
    ...new Set(
      rows
        .map((row) => row[key])
        .filter((value) => value != null && String(value).trim() !== ""),
    ),
  ].sort((a, b) => String(a).localeCompare(String(b)));
}

function StatusPill({ value }) {
  const key = String(value || "").trim().toUpperCase();
  const label = key ? key.charAt(0) + key.slice(1).toLowerCase() : "—";
  return (
    <span className={`cliagent-status ${STATUS_CLASS[key] || ""}`.trim()}>
      <span className="cliagent-status-dot" aria-hidden="true" />
      {label}
    </span>
  );
}

function displayValue(value) {
  if (value == null || value === "") return "—";
  return String(value);
}

function formatCreatedOn(value) {
  if (value == null || value === "") return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString();
}

export default function Customers() {
  const [rows, setRows] = useState([]);
  const [metrics, setMetrics] = useState(customerCards);
  const [loading, setLoading] = useState(true);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [menuRow, setMenuRow] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [viewCustomer, setViewCustomer] = useState(null);

  const refreshCustomers = () =>
    getCustomerDetails()
      .then((customerPayload) =>
        Promise.all([
          getIndustries().catch(() => []),
          getRegions().catch(() => ({ data: [] })),
        ]).then(([industries, regions]) => {
          const payload = mapCustomerDetails(
            customerPayload,
            industries,
            regions?.data,
          );
          const summary = payload.summary ?? {};
          setMetrics(
            customerCards.map((card) => ({
              ...card,
              value: summary[SUMMARY_FIELDS[card.id]] ?? 0,
            })),
          );
          setRows(payload.customers ?? []);
        }),
      )
      .catch((error) => {
        console.error("Customer details failed:", error);
      });

  useEffect(() => {
    let active = true;

    refreshCustomers()
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const columns = useMemo(() => {
    const dataColumns = ["customerCode", "customerName", "industry", "region", "primaryContact", "status", "createdOn"].map(
      (field) => {
        const column = {
          field,
          headerName: columnLabel(field),
          flex: 1,
          minWidth: 140,
        };

        if (SELECT_FIELDS.has(field)) {
          column.type = "singleSelect";
          column.valueOptions = uniqueValues(rows, field);
        }

        if (field === "status") {
          column.renderCell = (params) => <StatusPill value={params.value} />;
          column.minWidth = 150;
        } else if (field === "createdOn") {
          column.valueFormatter = (value) => formatCreatedOn(value);
        } else if (field === "customerCode" || field === "customerName") {
          column.renderCell = (params) => (
            <span className="cliagent-table-primary">{displayValue(params.value)}</span>
          );
        } else {
          column.valueFormatter = (value) => displayValue(value);
        }

        return column;
      },
    );

    return [
      ...dataColumns,
      {
        field: "actions",
        headerName: columnLabel("actions"),
        width: 96,
        sortable: false,
        filterable: false,
        disableColumnMenu: true,
        renderCell: (params) => (
          <IconButton
            className="customers-kebab"
            size="small"
            aria-label={`Actions for ${params.row.customerName || "customer"}`}
            onClick={(event) => {
              event.stopPropagation();
              setMenuAnchor(event.currentTarget);
              setMenuRow(params.row);
            }}
          >
            <MoreVertical size={16} />
          </IconButton>
        ),
      },
    ];
  }, [rows]);

  const openAddModal = () => {
    setEditingCustomer(null);
    setAddOpen(true);
  };

  const closeCustomerModal = () => {
    setAddOpen(false);
    setEditingCustomer(null);
  };

  const closeViewModal = () => {
    setViewOpen(false);
    setViewCustomer(null);
  };

  const handleRowAction = (actionId) => {
    const row = menuRow;
    setMenuAnchor(null);
    if (!row || isRowActionDisabled(actionId, row.status)) return;

    if (actionId === "edit") {
      setEditingCustomer(row);
      setAddOpen(true);
      return;
    }

    if (actionId === "view") {
      const customerId = rowCustomerId(row);
      if (customerId == null) {
        showAlert("Failed to load customer details");
        return;
      }

      getCustomerById(customerId)
        .then((payload) => {
          setViewCustomer(mapCustomer(payload));
          setViewOpen(true);
        })
        .catch((error) => {
          console.error("View customer failed:", error);
          showAlert(error?.message || "Failed to load customer details");
        });
      return;
    }

    const request =
      actionId === "activate"
        ? activateCustomer
        : actionId === "deactivate"
          ? deactivateCustomer
          : null;
    if (!request) return;

    const customerId = rowCustomerId(row);
    if (customerId == null) {
      showAlert(`Failed to ${actionId} customer`);
      return;
    }

    request(customerId)
      .then(() => refreshCustomers())
      .catch((error) => {
        console.error(`${actionId} customer failed:`, error);
        showAlert(error?.message || `Failed to ${actionId} customer`);
      });
  };

  return (
    <div className="cliagent-root customers-page">
      <div className="cliagent-container">
        <div className="cliagent-header customers-header d-flex flex-wrap justify-content-between gap-4">
          <div className="cliagent-min-w-0">
            <h1 className="cliagent-title">{customersPage.title}</h1>
            <p className="cliagent-description">{customersPage.subtitle}</p>
          </div>
          <button
            type="button"
            className="btn cliagent-btn-primary"
            onClick={openAddModal}
          >
            <Plus size={16} aria-hidden="true" />
            {customersPage.addCustomer}
          </button>
        </div>

        <CliMatrix metrics={metrics} maxPerRow={3} />

        <DataGrid
          className="customers-grid"
          rows={rows}
          columns={columns}
          loading={loading}
          getRowId={(row) => row.id ?? row.customerCode}
          // checkboxSelection
          disableRowSelectionOnClick
          autoHeight
          pageSizeOptions={[5, 10, 25]}
          initialState={{
            pagination: { paginationModel: { pageSize: 5, page: 0 } },
          }}
          localeText={{
            noRowsLabel: customerEmptyMessage,
            paginationRowsPerPage: "Rows",
          }}
          slotProps={{
            basePagination: {
              slotProps: {
                select: {
                  MenuProps: {
                    className: "customers-grid-select-menu",
                    PaperProps: { className: "customers-grid-select-menu" },
                    slotProps: {
                      paper: { className: "customers-grid-select-menu" },
                    },
                  },
                },
                menuItem: {
                  className: "customers-grid-select-menu",
                },
              },
            },
            pagination: {
              labelRowsPerPage: "Rows",
              labelDisplayedRows: ({ from, to, count }) =>
                count === 0 ? "0 records" : `${from}–${to} of ${count}`,
            },
            columnMenu: {
              className: "customers-grid-menu",
            },
            panel: {
              className: "customers-grid-panel",
            },
            baseSelect: {
              material: {
                MenuProps: {
                  className: "customers-grid-select-menu",
                  PaperProps: { className: "customers-grid-select-menu" },
                },
              },
            },
          }}
        />

        <Menu
          anchorEl={menuAnchor}
          open={Boolean(menuAnchor)}
          onClose={() => setMenuAnchor(null)}
          slotProps={{
            paper: {
              className: "customers-grid-menu",
              sx: { borderRadius: "10px", minWidth: 160 },
            },
            transition: {
              onExited: () => setMenuRow(null),
            },
          }}
        >
                {customerRowMenu
                  .filter((item) => !isRowActionHidden(item.id, menuRow?.status))
                  .map((item) => (
                    <MenuItem
                      key={item.id}
                      onClick={() => handleRowAction(item.id)}
                    >
                      {item.label}
                    </MenuItem>
        ))}
        </Menu>
       
      </div>
       <AddCustomerModal
          open={addOpen}
          customer={editingCustomer}
          onClose={closeCustomerModal}
          onCreated={refreshCustomers}
        />
       <ViewCustomerModal
          open={viewOpen}
          customer={viewCustomer}
          onClose={closeViewModal}
        />
    </div>
  );
}
