import React, { useEffect, useMemo, useState } from "react";
import { IconButton, Menu, MenuItem, Tooltip } from "@mui/material";
import { DataGrid } from "@mui/x-data-grid";
import { MoreVertical, Plus } from "lucide-react";
import CliMatrix from "../Test Agent/CLI/CliMatrix";
import "../Test Agent/CLI/CliAgent.css";
import "./Users.css";
import {
  userCards,
  userColumns,
  userEmptyMessage,
  userRowMenu,
  usersPage,
} from "./usersContent";
import { getCustomerDetails } from "../Customers/customerService";
import { getUserById, getUsers, updateUserStatus } from "./userService";
import {
  buildCustomerNameMap,
  displayValue,
  formatCreatedOn,
  formatProjectCount,
  formatTokenLimit,
  mapUserDetail,
  mapUsersResponse,
  uniqueValues,
} from "./usersHelper";
import AddUserModal from "./AddUserModal";
import ViewUserModal from "./ViewUserModal";
import { showAlert } from "../../common/AlertMessage";

const STATUS_CLASS = {
  ACTIVE: "cliagent-status--success",
  DRAFT: "cliagent-status--warning",
  SUSPENDED: "cliagent-status--danger",
  INACTIVE: "cliagent-status--danger",
};

const SUMMARY_FIELDS = {
  total_users: "totalUsers",
  active_users: "activeUsers",
  inactive_users: "inactive",
};

const SELECT_FIELDS = new Set(["roleName", "customerName", "status"]);

const DATA_COLUMN_ORDER = [
  "fullName",
  "email",
  "customerName",
  "projectCount",
  "roleName",
  "status",
  "tokenLimit",
  "createdOn",
];

function columnLabel(id) {
  return userColumns.find((column) => column.id === id)?.label || id;
}

function rowUserId(row) {
  return row?.userId ?? row?.id;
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

function CellWithTooltip({ title, children, className = "users-cell-ellipsis" }) {
  const tooltip = title == null || title === "" || title === "—" ? "" : String(title);
  if (!tooltip) {
    return <span className={className}>{children}</span>;
  }

  return (
    <Tooltip title={tooltip} arrow placement="top" enterDelay={300}>
      <span className={className}>{children}</span>
    </Tooltip>
  );
}

function formatCellValue(field, value) {
  if (field === "createdOn") return formatCreatedOn(value);
  if (field === "tokenLimit") return formatTokenLimit(value);
  if (field === "projectCount") return formatProjectCount(value);
  return displayValue(value);
}

export default function Users() {
  const [rows, setRows] = useState([]);
  const [metrics, setMetrics] = useState(userCards);
  const [loading, setLoading] = useState(true);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [menuRow, setMenuRow] = useState(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [viewUser, setViewUser] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);

  const refreshUsers = () =>
    Promise.all([
      getUsers(),
      getCustomerDetails().catch((error) => {
        console.error("Customers fetch failed:", error);
        return null;
      }),
    ]).then(([usersPayload, customersPayload]) => {
      const customerNameMap = buildCustomerNameMap(customersPayload);
      const mapped = mapUsersResponse(usersPayload, customerNameMap);
      const summary = mapped.summary ?? {};
      setMetrics(
        userCards.map((card) => ({
          ...card,
          value: summary[SUMMARY_FIELDS[card.id]] ?? 0,
        })),
      );
      setRows(mapped.users ?? []);
    });

  useEffect(() => {
    let active = true;

    refreshUsers()
      .catch((error) => {
        console.error("Users fetch failed:", error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const columns = useMemo(() => {
    const dataColumns = DATA_COLUMN_ORDER.map((field) => {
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
        column.renderCell = (params) => {
          const label = formatCellValue(field, params.value);
          return (
            <CellWithTooltip title={label}>
              <StatusPill value={params.value} />
            </CellWithTooltip>
          );
        };
        column.minWidth = 150;
      } else if (field === "fullName" || field === "email") {
        column.renderCell = (params) => {
          const label = formatCellValue(field, params.value);
          return (
            <CellWithTooltip title={label} className="users-cell-ellipsis cliagent-table-primary">
              {label}
            </CellWithTooltip>
          );
        };
        if (field === "email") column.minWidth = 220;
      } else {
        if (field === "projectCount") column.minWidth = 120;
        column.renderCell = (params) => {
          const label = formatCellValue(field, params.value);
          return <CellWithTooltip title={label}>{label}</CellWithTooltip>;
        };
      }

      return column;
    });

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
            className="users-kebab"
            size="small"
            aria-label={`Actions for ${params.row.fullName || "user"}`}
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

  const closeViewModal = () => {
    setViewOpen(false);
    setViewUser(null);
  };

  const openAddModal = () => {
    setEditingUser(null);
    setAddOpen(true);
  };

  const closeAddModal = () => {
    setAddOpen(false);
    setEditingUser(null);
  };

  const handleRowAction = (actionId) => {
    const row = menuRow;
    setMenuAnchor(null);
    if (!row || isRowActionDisabled(actionId, row.status)) return;

    if (actionId === "view") {
      const userId = rowUserId(row);
      if (userId == null) {
        showAlert("Failed to load user details");
        return;
      }

      getUserById(userId)
        .then((payload) => {
          setViewUser(mapUserDetail(payload));
          setViewOpen(true);
        })
        .catch((error) => {
          console.error("View user failed:", error);
          showAlert(error?.message || "Failed to load user details");
        });
      return;
    }

    if (actionId === "edit") {
      const userId = rowUserId(row);
      if (userId == null) {
        showAlert("Failed to load user details");
        return;
      }

      getUserById(userId)
        .then((payload) => {
          setEditingUser(mapUserDetail(payload));
          setAddOpen(true);
        })
        .catch((error) => {
          console.error("Edit user failed:", error);
          showAlert(error?.message || "Failed to load user details");
        });
      return;
    }

    if (actionId !== "activate" && actionId !== "deactivate") return;

    const nextStatus = actionId === "activate" ? "ACTIVE" : "INACTIVE";
    const userId = rowUserId(row);
    if (userId == null) {
      showAlert(`Failed to ${actionId} user`);
      return;
    }

    updateUserStatus(userId, nextStatus)
      .then(() => refreshUsers())
      .then(() => {
        showAlert(
          actionId === "activate" ? "User activated" : "User deactivated",
          "success",
        );
      })
      .catch((error) => {
        console.error(`${actionId} user failed:`, error);
        showAlert(error?.message || `Failed to ${actionId} user`);
      });
  };

  return (
    <div className="cliagent-root users-page">
      <div className="cliagent-container">
        <div className="cliagent-header users-header d-flex flex-wrap justify-content-between gap-4">
          <div className="cliagent-min-w-0">
            <h1 className="cliagent-title">{usersPage.title}</h1>
            <p className="cliagent-description">{usersPage.subtitle}</p>
          </div>
          <button
            type="button"
            className="btn cliagent-btn-primary"
            onClick={openAddModal}
          >
            <Plus size={16} aria-hidden="true" />
            {usersPage.addUser}
          </button>
        </div>

        <CliMatrix metrics={metrics} maxPerRow={3} />

        <DataGrid
          className="users-grid"
          rows={rows}
          columns={columns}
          loading={loading}
          getRowId={(row) => row.id ?? row.userId}
          disableRowSelectionOnClick
          autoHeight
          pageSizeOptions={[5, 10, 25]}
          initialState={{
            pagination: { paginationModel: { pageSize: 5, page: 0 } },
          }}
          localeText={{
            noRowsLabel: userEmptyMessage,
            paginationRowsPerPage: "Rows",
          }}
          slotProps={{
            basePagination: {
              slotProps: {
                select: {
                  MenuProps: {
                    className: "users-grid-select-menu",
                    PaperProps: { className: "users-grid-select-menu" },
                    slotProps: {
                      paper: { className: "users-grid-select-menu" },
                    },
                  },
                },
                menuItem: {
                  className: "users-grid-select-menu",
                },
              },
            },
            pagination: {
              labelRowsPerPage: "Rows",
              labelDisplayedRows: ({ from, to, count }) =>
                count === 0 ? "0 records" : `${from}–${to} of ${count}`,
            },
            columnMenu: {
              className: "users-grid-menu",
            },
            panel: {
              className: "users-grid-panel",
            },
            baseSelect: {
              material: {
                MenuProps: {
                  className: "users-grid-select-menu",
                  PaperProps: { className: "users-grid-select-menu" },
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
              className: "users-grid-menu",
              sx: { borderRadius: "10px", minWidth: 160 },
            },
            transition: {
              onExited: () => setMenuRow(null),
            },
          }}
        >
          {userRowMenu
            .filter((item) => !isRowActionHidden(item.id, menuRow?.status))
            .map((item) => (
              <MenuItem key={item.id} onClick={() => handleRowAction(item.id)}>
                {item.label}
              </MenuItem>
            ))}
        </Menu>
      </div>

      <ViewUserModal open={viewOpen} user={viewUser} onClose={closeViewModal} />
      <AddUserModal
        open={addOpen}
        user={editingUser}
        onClose={closeAddModal}
        onCreated={refreshUsers}
      />
    </div>
  );
}
