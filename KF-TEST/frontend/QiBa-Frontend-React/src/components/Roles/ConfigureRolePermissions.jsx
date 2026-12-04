import React, { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { configureRolePage } from "./rolesContent";
import {
  collectParentMenuIds,
  filterMenuTree,
  formFromRole,
  hasAnyPermission,
  mapMenuTreeResponse,
  mapRolePermissionsResponse,
  permissionsFromRights,
  rightsFromMenuTree,
} from "./rolesHelper";
import {
  getMenuTree,
  getRolePermissions,
  manageRole,
} from "./roleService";
import RolePermissionMatrix from "./RolePermissionMatrix";
import { showAlert } from "../../common/AlertMessage";

const EMPTY_ERRORS = {
  roleName: "",
  description: "",
  permissions: "",
};

export default function ConfigureRolePermissions({
  open,
  mode = "create",
  roleId = null,
  onClose,
  onSaved,
}) {
  const readOnly = mode === "view";

  const [form, setForm] = useState(() => formFromRole(null));
  const [rights, setRights] = useState({});
  const [menuTree, setMenuTree] = useState([]);
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [search, setSearch] = useState("");
  const [errors, setErrors] = useState(EMPTY_ERRORS);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const allParentIds = useMemo(
    () => collectParentMenuIds(menuTree),
    [menuTree],
  );

  const filteredTree = useMemo(
    () => filterMenuTree(menuTree, search),
    [menuTree, search],
  );

  const visibleExpandedIds = useMemo(() => {
    if (!String(search || "").trim()) return expandedIds;
    return new Set([...expandedIds, ...collectParentMenuIds(filteredTree)]);
  }, [expandedIds, filteredTree, search]);

  useEffect(() => {
    if (!open) return undefined;

    let active = true;

    const load = async () => {
      setLoading(true);
      setSearch("");
      setErrors(EMPTY_ERRORS);
      setSaving(false);

      try {
        if ((mode === "edit" || mode === "view") && roleId != null) {
          const permissionsPayload = await getRolePermissions(roleId);
          if (!active) return;

          const mapped = mapRolePermissionsResponse(permissionsPayload);
          setMenuTree(mapped.tree);
          setExpandedIds(new Set(collectParentMenuIds(mapped.tree)));
          setForm(formFromRole(mapped.role));
          setRights(mapped.rights);
        } else {
          const menusPayload = await getMenuTree();
          if (!active) return;

          const tree = mapMenuTreeResponse(menusPayload);
          setMenuTree(tree);
          setExpandedIds(new Set(collectParentMenuIds(tree)));
          setForm(formFromRole(null));
          setRights(rightsFromMenuTree(tree));
        }
      } catch (error) {
        console.error("Configure role load failed:", error);
        showAlert(error?.message || "Failed to load role configuration");
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [open, mode, roleId]);

  if (!open) return null;

  const updateField = (field) => (event) => {
    if (readOnly) return;
    const value = event.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const toggleStatus = () => {
    if (readOnly) return;
    setForm((prev) => ({
      ...prev,
      status: prev.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
    }));
  };

  const toggleExpand = (menuId) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(menuId)) next.delete(menuId);
      else next.add(menuId);
      return next;
    });
  };

  const expandAll = () => setExpandedIds(new Set(allParentIds));
  const collapseAll = () => setExpandedIds(new Set());

  const validate = () => {
    const nextErrors = { ...EMPTY_ERRORS };
    if (!String(form.roleName || "").trim()) {
      nextErrors.roleName = "Role name is required";
    }
    if (!String(form.description || "").trim()) {
      nextErrors.description = "Description is required";
    }
    if (!hasAnyPermission(rights)) {
      nextErrors.permissions = "Select at least one permission";
    }
    setErrors(nextErrors);
    return !nextErrors.roleName && !nextErrors.description && !nextErrors.permissions;
  };

  const handleSave = () => {
    if (readOnly || saving) return;
    if (!validate()) {
      if (!hasAnyPermission(rights)) {
        showAlert("Select at least one permission");
      }
      return;
    }

    // POST /qiba/roles — omit id to create, include id to update
    const payload = {
      name: form.roleName.trim(),
      description: form.description.trim(),
      status: form.status,
      permissions: permissionsFromRights(rights),
    };

    if (mode === "edit" && roleId != null) {
      payload.id = roleId;
    }

    setSaving(true);
    manageRole(payload)
      .then(() => {
        showAlert(
          mode === "edit" ? "Role updated successfully" : "Role created successfully",
          "success",
        );
        onSaved?.();
        onClose?.();
      })
      .catch((error) => {
        console.error("Save role failed:", error);
        showAlert(error?.message || "Failed to save role");
      })
      .finally(() => setSaving(false));
  };

  const statusLabel =
    form.status === "ACTIVE"
      ? configureRolePage.statusActive
      : configureRolePage.statusInactive;

  return (
    <div className="roles-modal-backdrop" onClick={onClose}>
      <div
        className="roles-modal roles-modal--configure"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="configure-role-title"
      >
        <div className="roles-modal-header roles-configure-header">
          <div className="cliagent-min-w-0">
            <h2 id="configure-role-title" className="roles-modal-title">
              {configureRolePage.title}
            </h2>
            <p className="roles-modal-subtitle">{configureRolePage.subtitle}</p>
          </div>
        </div>

        <section className="roles-configure-card">
          <div className="roles-configure-details">
            <label
              className={`roles-modal-field${errors.roleName ? " has-error" : ""}`}
            >
              <span>
                {configureRolePage.roleName}
                <span className="roles-modal-required" aria-hidden="true">
                  {" "}
                  *
                </span>
              </span>
              <input
                type="text"
                value={form.roleName}
                onChange={updateField("roleName")}
                placeholder="Enter role name"
                disabled={readOnly || loading}
                readOnly={readOnly}
              />
              {errors.roleName ? (
                <span className="roles-modal-error">{errors.roleName}</span>
              ) : null}
            </label>

            <label
              className={`roles-modal-field roles-configure-description${errors.description ? " has-error" : ""}`}
            >
              <span>{configureRolePage.description}</span>
              <textarea
                value={form.description}
                onChange={updateField("description")}
                placeholder="Enter role description"
                disabled={readOnly || loading}
                readOnly={readOnly}
              />
              {errors.description ? (
                <span className="roles-modal-error">{errors.description}</span>
              ) : null}
            </label>

            <div className="roles-status-field">
              <span className="roles-view-label">{configureRolePage.status}</span>
              <label className={`roles-status-toggle${readOnly ? " is-readonly" : ""}`}>
                <input
                  type="checkbox"
                  checked={form.status === "ACTIVE"}
                  onChange={toggleStatus}
                  disabled={readOnly || loading}
                />
                <span className="roles-status-switch" aria-hidden="true" />
                <span className="roles-status-text">{statusLabel}</span>
              </label>
            </div>
          </div>
        </section>

        <section className="roles-configure-card roles-configure-permissions">
          <div className="roles-perm-toolbar">
            <label className="roles-perm-search">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={configureRolePage.searchPlaceholder}
                disabled={loading}
              />
            </label>

            <div className="roles-perm-toolbar-actions">
              <button
                type="button"
                className="roles-ghost-btn"
                onClick={expandAll}
                disabled={loading}
              >
                {configureRolePage.expandAll}
              </button>
              <button
                type="button"
                className="roles-ghost-btn"
                onClick={collapseAll}
                disabled={loading}
              >
                {configureRolePage.collapseAll}
              </button>
            </div>
          </div>

          {errors.permissions ? (
            <p className="roles-modal-error roles-perm-error">{errors.permissions}</p>
          ) : null}

          <RolePermissionMatrix
            tree={filteredTree}
            rights={rights}
            expandedIds={visibleExpandedIds}
            readOnly={readOnly}
            loading={loading}
            onToggleExpand={toggleExpand}
            onChangeRights={(next) => {
              setRights(next);
              if (errors.permissions) {
                setErrors((prev) => ({ ...prev, permissions: "" }));
              }
            }}
          />
        </section>

        <div className="roles-modal-actions roles-configure-actions">
          <button
            type="button"
            className="roles-modal-cancel"
            onClick={onClose}
            disabled={saving}
          >
            {readOnly ? configureRolePage.close : configureRolePage.cancel}
          </button>

          {!readOnly ? (
            <button
              type="button"
              className="btn cliagent-btn-primary"
              onClick={handleSave}
              disabled={saving || loading}
            >
              {saving ? "Saving..." : configureRolePage.save}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
