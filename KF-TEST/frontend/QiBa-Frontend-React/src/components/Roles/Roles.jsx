import React, { useEffect, useMemo, useState } from "react";
import { IconButton, Menu, MenuItem, Tooltip } from "@mui/material";
import { DataGrid } from "@mui/x-data-grid";
import { MoreVertical, Plus } from "lucide-react";
import CliMatrix from "../Test Agent/CLI/CliMatrix";
import "../Test Agent/CLI/CliAgent.css";
import "./Roles.css";
import {
  roleCards,
  roleColumns,
  roleEmptyMessage,
  roleRowMenu,
  rolesPage,
} from "./rolesContent";
import { getRoles, updateRoleStatus } from "./roleService";
import {
  displayValue,
  mapRolesResponse,
  uniqueValues,
} from "./rolesHelper";
import ConfigureRolePermissions from "./ConfigureRolePermissions";
import { showAlert } from "../../common/AlertMessage";

const STATUS_CLASS = {
  ACTIVE: "cliagent-status--success",
  INACTIVE: "cliagent-status--danger",
};

const SUMMARY_FIELDS = {
  total_roles: "totalRoles",
  active_roles: "activeRoles",
  inactive_roles: "inactive",
};

const SELECT_FIELDS = new Set(["createdBy", "status"]);

const DATA_COLUMN_ORDER = [
  "roleName",
  "description",
  "createdBy",
  "status",
];

function columnLabel(id) {
  return roleColumns.find((column) => column.id === id)?.label || id;
}

function rowRoleId(row) {
  return row?.roleId ?? row?.id;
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

function CellWithTooltip({ title, children, className = "roles-cell-ellipsis" }) {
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

export default function Roles() {
  const [rows, setRows] = useState([]);
  const [metrics, setMetrics] = useState(roleCards);
  const [loading, setLoading] = useState(true);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [menuRow, setMenuRow] = useState(null);
  const [configureOpen, setConfigureOpen] = useState(false);
  const [configureMode, setConfigureMode] = useState("create");
  const [configureRoleId, setConfigureRoleId] = useState(null);

  const refreshRoles = () =>
    getRoles().then((payload) => {
      const mapped = mapRolesResponse(payload);
      const summary = mapped.summary ?? {};
      setMetrics(
        roleCards.map((card) => ({
          ...card,
          value: summary[SUMMARY_FIELDS[card.id]] ?? 0,
        })),
      );
      setRows(mapped.roles ?? []);
    });

  useEffect(() => {
    let active = true;

    refreshRoles()
      .catch((error) => {
        console.error("Roles fetch failed:", error);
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
        column.minWidth = 150;
        column.renderCell = (params) => {
          const label = displayValue(params.value);
          return (
            <CellWithTooltip title={label}>
              <StatusPill value={params.value} />
            </CellWithTooltip>
          );
        };
      } else if (field === "roleName") {
        column.renderCell = (params) => {
          const label = displayValue(params.value);
          return (
            <CellWithTooltip
              title={label}
              className="roles-cell-ellipsis cliagent-table-primary"
            >
              {label}
            </CellWithTooltip>
          );
        };
      } else if (field === "description") {
        column.minWidth = 220;
        column.flex = 1.4;
        column.renderCell = (params) => {
          const label = displayValue(params.value);
          return <CellWithTooltip title={label}>{label}</CellWithTooltip>;
        };
      } else {
        column.renderCell = (params) => {
          const label = displayValue(params.value);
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
            className="roles-kebab"
            size="small"
            aria-label={`Actions for ${params.row.roleName || "role"}`}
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

  const openConfigureModal = (mode, roleId = null) => {
    setConfigureMode(mode);
    setConfigureRoleId(roleId);
    setConfigureOpen(true);
  };

  const closeConfigureModal = () => {
    setConfigureOpen(false);
    setConfigureMode("create");
    setConfigureRoleId(null);
  };

  const handleRowAction = (actionId) => {
    const row = menuRow;
    setMenuAnchor(null);
    if (!row) return;

    if (actionId === "view" || actionId === "edit") {
      const roleId = rowRoleId(row);
      if (roleId == null) {
        showAlert("Failed to open role details");
        return;
      }
      openConfigureModal(actionId, roleId);
      return;
    }

    if (actionId !== "activate" && actionId !== "deactivate") return;

    const nextStatus = actionId === "activate" ? "ACTIVE" : "INACTIVE";
    const roleId = rowRoleId(row);
    if (roleId == null) {
      showAlert(`Failed to ${actionId} role`);
      return;
    }

    updateRoleStatus(roleId, nextStatus)
      .then(() => refreshRoles())
      .then(() => {
        showAlert(
          actionId === "activate" ? "Role activated" : "Role deactivated",
          "success",
        );
      })
      .catch((error) => {
        console.error(`${actionId} role failed:`, error);
        showAlert(error?.message || `Failed to ${actionId} role`);
      });
  };

  return (
    <div className="cliagent-root roles-page">
      <div className="cliagent-container">
        <div className="cliagent-header roles-header d-flex flex-wrap justify-content-between gap-4">
          <div className="cliagent-min-w-0">
            <h1 className="cliagent-title">{rolesPage.title}</h1>
            <p className="cliagent-description">{rolesPage.subtitle}</p>
          </div>
          <button
            type="button"
            className="btn cliagent-btn-primary"
            onClick={() => openConfigureModal("create")}
          >
            <Plus size={16} aria-hidden="true" />
            {rolesPage.addRole}
          </button>
        </div>

        <CliMatrix metrics={metrics} maxPerRow={3} />

        <DataGrid
          className="roles-grid"
          rows={rows}
          columns={columns}
          loading={loading}
          getRowId={(row) => row.id ?? row.roleId}
          disableRowSelectionOnClick
          autoHeight
          pageSizeOptions={[5, 10, 25]}
          initialState={{
            pagination: { paginationModel: { pageSize: 5, page: 0 } },
          }}
          localeText={{
            noRowsLabel: roleEmptyMessage,
            paginationRowsPerPage: "Rows",
          }}
          slotProps={{
            basePagination: {
              slotProps: {
                select: {
                  MenuProps: {
                    className: "roles-grid-select-menu",
                    PaperProps: { className: "roles-grid-select-menu" },
                    slotProps: {
                      paper: { className: "roles-grid-select-menu" },
                    },
                  },
                },
                menuItem: {
                  className: "roles-grid-select-menu",
                },
              },
            },
            pagination: {
              labelRowsPerPage: "Rows",
              labelDisplayedRows: ({ from, to, count }) =>
                count === 0 ? "0 records" : `${from}–${to} of ${count}`,
            },
            columnMenu: {
              className: "roles-grid-menu",
            },
            panel: {
              className: "roles-grid-panel",
            },
            baseSelect: {
              material: {
                MenuProps: {
                  className: "roles-grid-select-menu",
                  PaperProps: { className: "roles-grid-select-menu" },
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
              className: "roles-grid-menu",
              sx: { borderRadius: "10px", minWidth: 160 },
            },
            transition: {
              onExited: () => setMenuRow(null),
            },
          }}
        >
          {roleRowMenu
            .filter((item) => !isRowActionHidden(item.id, menuRow?.status))
            .map((item) => (
              <MenuItem key={item.id} onClick={() => handleRowAction(item.id)}>
                {item.label}
              </MenuItem>
            ))}
        </Menu>
      </div>

      <ConfigureRolePermissions
        open={configureOpen}
        mode={configureMode}
        roleId={configureRoleId}
        onClose={closeConfigureModal}
        onSaved={refreshRoles}
      />
    </div>
  );
}
