import React from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { permissionColumns } from "./rolesContent";
import {
  getNodePermissionState,
  toggleLeafPermission,
} from "./rolesHelper";

function PermissionCheckbox({
  checked,
  indeterminate = false,
  disabled = false,
  ariaLabel,
  onChange,
}) {
  return (
    <label className="roles-perm-check">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        ref={(element) => {
          if (element) element.indeterminate = Boolean(indeterminate);
        }}
        onChange={onChange}
      />
      <span className="roles-perm-check-box" aria-hidden="true" />
    </label>
  );
}

function PermissionCell({
  applicable,
  checked,
  indeterminate = false,
  readOnly,
  ariaLabel,
  onToggle,
}) {
  if (!applicable) {
    return <span className="roles-perm-na">N/A</span>;
  }

  if (readOnly) {
    return checked ? (
      <span className="roles-perm-readonly is-checked" aria-label={ariaLabel}>
        ✓
      </span>
    ) : (
      <span className="roles-perm-readonly" aria-label={ariaLabel}>
        —
      </span>
    );
  }

  return (
    <PermissionCheckbox
      checked={checked}
      indeterminate={indeterminate}
      ariaLabel={ariaLabel}
      onChange={onToggle}
    />
  );
}

function MenuRow({
  node,
  depth,
  expandedIds,
  rights,
  readOnly,
  onToggleExpand,
  onChangeRights,
}) {
  const isParent = Boolean(node.children?.length);
  const isExpanded = expandedIds.has(String(node.menuId));

  const toggleExpand = () => {
    if (!isParent) return;
    onToggleExpand(String(node.menuId));
  };

  return (
    <>
      <tr className={isParent ? "roles-perm-row is-parent" : "roles-perm-row"}>
        <td>
          <div
            className="roles-perm-name"
            style={{ paddingLeft: `${depth * 1.25}rem` }}
          >
            {isParent ? (
              <button
                type="button"
                className="roles-perm-expand"
                onClick={toggleExpand}
                aria-label={isExpanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
              >
                {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
              </button>
            ) : (
              <span className="roles-perm-expand-spacer" />
            )}

            <button
              type="button"
              className={`roles-perm-label${isParent ? " is-parent" : ""}`}
              onClick={isParent ? toggleExpand : undefined}
              disabled={!isParent}
            >
              {node.name}
            </button>
          </div>
        </td>

        {permissionColumns.map((column) => {
          if (isParent) {
            return <td key={column.id} className="roles-perm-cell" />;
          }

          const state = getNodePermissionState(node, rights, column.id);

          return (
            <td key={column.id} className="roles-perm-cell">
              <PermissionCell
                applicable={state.applicable}
                checked={state.checked}
                readOnly={readOnly}
                ariaLabel={`${column.label} for ${node.name}`}
                onToggle={() =>
                  onChangeRights(
                    toggleLeafPermission(rights, node.menuId, column.id),
                  )
                }
              />
            </td>
          );
        })}
      </tr>

      {isParent && isExpanded
        ? node.children.map((child) => (
            <MenuRow
              key={child.menuId}
              node={child}
              depth={depth + 1}
              expandedIds={expandedIds}
              rights={rights}
              readOnly={readOnly}
              onToggleExpand={onToggleExpand}
              onChangeRights={onChangeRights}
            />
          ))
        : null}
    </>
  );
}

export default function RolePermissionMatrix({
  tree,
  rights,
  expandedIds,
  readOnly = false,
  loading = false,
  onToggleExpand,
  onChangeRights,
}) {
  return (
    <div className="roles-perm-table-wrap">
      <table className="roles-perm-table">
        <thead>
          <tr>
            <th>Menu / Function</th>
            {permissionColumns.map((column) => (
              <th key={column.id}>{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td colSpan={permissionColumns.length + 1} className="roles-perm-empty">
                Loading menus...
              </td>
            </tr>
          ) : tree.length === 0 ? (
            <tr>
              <td colSpan={permissionColumns.length + 1} className="roles-perm-empty">
                No menus found
              </td>
            </tr>
          ) : (
            tree.map((node) => (
              <MenuRow
                key={node.menuId}
                node={node}
                depth={0}
                expandedIds={expandedIds}
                rights={rights}
                readOnly={readOnly}
                onToggleExpand={onToggleExpand}
                onChangeRights={onChangeRights}
              />
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
