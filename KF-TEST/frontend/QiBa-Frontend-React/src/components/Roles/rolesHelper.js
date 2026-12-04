import { permissionColumns } from "./rolesContent";

/**
 * Menu tree API item (GET /qiba/menus/tree):
 * {
 *   id, name, path, displayOrder, status, cardMenu,
 *   actions: { view, create, edit, delete, execute, download }, // true=checkbox, false=N/A
 *   selection?: { ...same keys }, // edit/view only — checked state
 *   subMenu: MenuTreeItem[]
 * }
 *
 * Role permissions API item (GET /qiba/roles/{id}/permissions):
 * {
 *   id, name, path, parentId, displayOrder, status,
 *   permissions: { canView, canCreate, ... } // null = N/A, boolean = grant
 * }
 */

export const PERMISSION_IDS = permissionColumns.map((column) => column.id);

const CAN_KEY_BY_ID = Object.fromEntries(
  PERMISSION_IDS.map((id) => [
    id,
    `can${id.charAt(0).toUpperCase()}${id.slice(1)}`,
  ]),
);

const EMPTY_RIGHTS = Object.fromEntries(PERMISSION_IDS.map((id) => [id, false]));

export function displayValue(value) {
  if (value == null || value === "") return "—";
  return String(value);
}

export function formatCreatedOn(value) {
  if (value == null || value === "") return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString();
}

export function uniqueValues(rows, key) {
  return [
    ...new Set(
      rows
        .map((row) => row[key])
        .filter((value) => value != null && String(value).trim() !== ""),
    ),
  ].sort((a, b) => String(a).localeCompare(String(b)));
}

function asList(data) {
  if (Array.isArray(data)) return data;
  const containers = [data, data?.data, data?.result, data?.payload];
  for (const container of containers) {
    if (Array.isArray(container)) return container;
    if (container && typeof container === "object") {
      const nested = Object.values(container).find(Array.isArray);
      if (nested) return nested;
    }
  }
  return [];
}

function normalizeStatus(status) {
  const key = String(status || "").trim().toUpperCase();
  if (key === "ACTIVE" || key === "INACTIVE") return key;
  return key || "INACTIVE";
}

function mapActionFlags(raw = {}) {
  return Object.fromEntries(
    PERMISSION_IDS.map((id) => [id, Boolean(raw?.[id])]),
  );
}

export function mapRole(role = {}) {
  const roleId = role.roleId ?? role.id ?? null;
  const roleName = role.roleName ?? role.name ?? "";

  return {
    id: roleId,
    roleId,
    roleName,
    description: role.description ?? "",
    createdBy: role.createdBy ?? role.created_by ?? "—",
    status: normalizeStatus(role.status),
    createdOn: role.createdOn ?? role.created_on ?? role.createdAt ?? null,
  };
}

export function mapRoleDetail(payload) {
  const role =
    payload?.data?.role ??
    payload?.data ??
    payload?.role ??
    (payload?.roleId != null || payload?.id != null || payload?.name != null
      ? payload
      : null) ??
    {};

  return mapRole(role);
}

/** Map can* permission object → actions (available) + selection (checked). null = N/A. */
export function mapCanPermissions(permissions = {}) {
  const actions = { ...EMPTY_RIGHTS };
  const selection = { ...EMPTY_RIGHTS };

  PERMISSION_IDS.forEach((id) => {
    const canKey = CAN_KEY_BY_ID[id];
    const value =
      permissions?.[canKey] !== undefined ? permissions[canKey] : permissions?.[id];

    if (value === null || value === undefined) {
      actions[id] = false;
      selection[id] = false;
      return;
    }

    actions[id] = true;
    selection[id] = Boolean(value);
  });

  return { actions, selection };
}

function sortMenuNodes(nodes = []) {
  return [...nodes]
    .map((node) => ({
      ...node,
      children: sortMenuNodes(node.children || []),
    }))
    .sort(
      (a, b) =>
        a.displayOrder - b.displayOrder ||
        String(a.name).localeCompare(String(b.name)),
    );
}

/** Flat menus with parentId → nested tree used by the permission matrix. */
export function buildMenuTreeFromFlat(menus = []) {
  const nodesById = new Map();

  (Array.isArray(menus) ? menus : []).forEach((item) => {
    const menuId = item?.id ?? item?.menuId ?? null;
    if (menuId == null) return;

    const { actions, selection } = mapCanPermissions(item.permissions || {});
    const availablePermissions = PERMISSION_IDS.filter((id) => actions[id]);

    nodesById.set(String(menuId), {
      menuId,
      id: menuId,
      name: item.name ?? item.menuName ?? "",
      path: item.path ?? "",
      parentId: item.parentId ?? item.parent_id ?? null,
      displayOrder: item.displayOrder ?? item.display_order ?? 0,
      status: item.status ?? "",
      cardMenu: Boolean(item.cardMenu),
      actions,
      availablePermissions,
      selection,
      children: [],
    });
  });

  const roots = [];
  nodesById.forEach((node) => {
    const parentKey =
      node.parentId != null && node.parentId !== ""
        ? String(node.parentId)
        : null;

    if (parentKey && nodesById.has(parentKey)) {
      nodesById.get(parentKey).children.push(node);
    } else {
      roots.push(node);
    }
  });

  return sortMenuNodes(roots).filter((node) => node.menuId != null && node.name);
}

/**
 * Parse GET /qiba/roles/{id}/permissions into role + menu tree + rights.
 */
export function mapRolePermissionsResponse(payload) {
  const data = payload?.data ?? payload ?? {};
  const menus = Array.isArray(data.menus)
    ? data.menus
    : Array.isArray(payload?.menus)
      ? payload.menus
      : [];

  const tree = buildMenuTreeFromFlat(menus);
  const role = mapRole({
    id: data.roleId ?? data.id,
    roleId: data.roleId ?? data.id,
    name: data.name ?? data.roleName,
    roleName: data.roleName ?? data.name,
    description: data.description,
    status: data.status,
    createdBy: data.createdBy,
    createdAt: data.createdAt ?? data.createdOn,
  });

  return {
    role,
    tree,
    rights: rightsFromMenuTree(tree),
    summary: data.summary ?? {},
  };
}

export function formFromRole(role) {
  if (!role) {
    return {
      roleName: "",
      description: "",
      status: "ACTIVE",
    };
  }

  return {
    roleName: role.roleName ?? "",
    description: role.description ?? "",
    status: normalizeStatus(role.status) || "ACTIVE",
  };
}

/** Map one API menu node → UI node (recursive). */
export function mapMenuTreeNode(item = {}) {
  const menuId = item.id ?? item.menuId ?? null;
  const actions = mapActionFlags(item.actions || {});
  const availablePermissions = PERMISSION_IDS.filter((id) => actions[id]);
  const children = (item.subMenu || item.children || [])
    .map(mapMenuTreeNode)
    .filter((node) => node.menuId != null && node.name);

  return {
    menuId,
    id: menuId,
    name: item.name ?? item.menuName ?? "",
    path: item.path ?? "",
    displayOrder: item.displayOrder ?? item.display_order ?? 0,
    status: item.status ?? "",
    cardMenu: Boolean(item.cardMenu),
    actions,
    availablePermissions,
    selection: item.selection ? mapActionFlags(item.selection) : null,
    children: children.sort(
      (a, b) =>
        a.displayOrder - b.displayOrder ||
        String(a.name).localeCompare(String(b.name)),
    ),
  };
}

/** Parse menus/tree API payload (array or wrapped) into UI tree. */
export function mapMenuTreeResponse(payload) {
  const raw = Array.isArray(payload)
    ? payload
    : payload?.data?.menus ??
      payload?.data ??
      payload?.menus ??
      asList(payload);

  return (Array.isArray(raw) ? raw : [])
    .map(mapMenuTreeNode)
    .filter((node) => node.menuId != null && node.name)
    .sort(
      (a, b) =>
        a.displayOrder - b.displayOrder ||
        String(a.name).localeCompare(String(b.name)),
    );
}

/** Build rights map from submenu selection only (parents have no checkboxes). */
export function rightsFromMenuTree(nodes = []) {
  const rights = {};

  const walk = (list) => {
    list.forEach((node) => {
      const hasChildren = Boolean(node.children?.length);

      if (!hasChildren) {
        const key = String(node.menuId);
        const selected = node.selection || {};
        rights[key] = {
          ...EMPTY_RIGHTS,
          ...Object.fromEntries(
            (node.availablePermissions || []).map((id) => [
              id,
              Boolean(selected[id]),
            ]),
          ),
        };
      }

      if (hasChildren) walk(node.children);
    });
  };

  walk(nodes);
  return rights;
}

/** Convert UI rights → POST /qiba/roles | /qiba/roleMenuPermissions permissions list. */
export function permissionsFromRights(rights = {}) {
  return Object.entries(rights).map(([menuId, flags]) => ({
    menuId: Number.isFinite(Number(menuId)) ? Number(menuId) : menuId,
    canView: Boolean(flags?.view),
    canCreate: Boolean(flags?.create),
    canEdit: Boolean(flags?.edit),
    canDelete: Boolean(flags?.delete),
    canExecute: Boolean(flags?.execute),
    canDownload: Boolean(flags?.download),
  }));
}

/** Only menus with at least one granted action (keeps create/update payloads lean). */
export function grantedPermissionsFromRights(rights = {}) {
  return permissionsFromRights(rights).filter(
    (item) =>
      item.canView ||
      item.canCreate ||
      item.canEdit ||
      item.canDelete ||
      item.canExecute ||
      item.canDownload,
  );
}

export function hasAnyPermission(rights = {}) {
  return Object.values(rights).some((flags) =>
    Object.values(flags || {}).some(Boolean),
  );
}

export function collectMenuIds(nodes = []) {
  const ids = [];
  const walk = (list) => {
    list.forEach((node) => {
      ids.push(String(node.menuId));
      if (node.children?.length) walk(node.children);
    });
  };
  walk(nodes);
  return ids;
}

export function collectParentMenuIds(nodes = []) {
  const ids = [];
  const walk = (list) => {
    list.forEach((node) => {
      if (node.children?.length) {
        ids.push(String(node.menuId));
        walk(node.children);
      }
    });
  };
  walk(nodes);
  return ids;
}

export function filterMenuTree(nodes = [], query = "") {
  const needle = String(query || "").trim().toLowerCase();
  if (!needle) return nodes;

  const filterNode = (node) => {
    const childMatches = (node.children || [])
      .map(filterNode)
      .filter(Boolean);
    const selfMatch = String(node.name || "").toLowerCase().includes(needle);

    if (!selfMatch && !childMatches.length) return null;
    return { ...node, children: childMatches };
  };

  return nodes.map(filterNode).filter(Boolean);
}

function isPermissionAvailable(node, permissionId) {
  return Boolean(node?.actions?.[permissionId]);
}

export function getDescendantNodes(node) {
  if (!node) return [];
  const result = [];
  const walk = (list) => {
    list.forEach((child) => {
      result.push(child);
      if (child.children?.length) walk(child.children);
    });
  };
  if (node.children?.length) walk(node.children);
  return result;
}

/** Include self + all descendants for parent select-all. */
export function getSubtreeNodes(node) {
  if (!node) return [];
  return [node, ...getDescendantNodes(node)];
}

export function getNodePermissionState(node, rights, permissionId) {
  if (!isPermissionAvailable(node, permissionId)) {
    return { applicable: false, checked: false, indeterminate: false };
  }

  return {
    applicable: true,
    checked: Boolean(rights[String(node.menuId)]?.[permissionId]),
    indeterminate: false,
  };
}

export function getNodeSelectAllState(node, rights) {
  const targets = getSubtreeNodes(node);
  let total = 0;
  let checked = 0;

  targets.forEach((item) => {
    (item.availablePermissions || []).forEach((permissionId) => {
      total += 1;
      if (rights[String(item.menuId)]?.[permissionId]) checked += 1;
    });
  });

  if (!total) return { checked: false, indeterminate: false };
  return {
    checked: checked === total,
    indeterminate: checked > 0 && checked < total,
  };
}

export function toggleLeafPermission(rights, menuId, permissionId) {
  const key = String(menuId);
  const current = { ...EMPTY_RIGHTS, ...(rights[key] || {}) };
  return {
    ...rights,
    [key]: {
      ...current,
      [permissionId]: !current[permissionId],
    },
  };
}

export function setNodesPermission(rights, nodes, permissionId, value) {
  const next = { ...rights };

  nodes.forEach((node) => {
    if (!isPermissionAvailable(node, permissionId)) return;
    const key = String(node.menuId);
    next[key] = {
      ...EMPTY_RIGHTS,
      ...(next[key] || {}),
      [permissionId]: value,
    };
  });

  return next;
}

export function setNodesAllPermissions(rights, nodes, value) {
  const next = { ...rights };

  nodes.forEach((node) => {
    const key = String(node.menuId);
    const flags = { ...EMPTY_RIGHTS, ...(next[key] || {}) };
    (node.availablePermissions || []).forEach((permissionId) => {
      flags[permissionId] = value;
    });
    next[key] = flags;
  });

  return next;
}

function buildSummary(roles, summary = {}) {
  const activeCount = roles.filter((role) => role.status === "ACTIVE").length;
  const inactiveCount = roles.length - activeCount;

  return {
    totalRoles:
      summary.totalRole ??
      summary.totalRoles ??
      summary.total_roles ??
      roles.length,
    activeRoles:
      summary.activeRole ??
      summary.activeRoles ??
      summary.active_roles ??
      activeCount,
    inactive:
      summary.inactiveRole ??
      summary.inactive ??
      summary.inactive_roles ??
      inactiveCount,
  };
}

export function mapRolesResponse(payload) {
  const data = payload?.data ?? payload ?? {};
  const rawRoles = data.roles ?? asList(payload);
  const roles = rawRoles.map(mapRole);
  const pagination = data.pagination ?? {};

  return {
    summary: buildSummary(roles, data.summary ?? {}),
    pagination: {
      page: pagination.page ?? 1,
      pageSize: pagination.pageSize ?? 10,
      total: pagination.total ?? roles.length,
      from: pagination.from ?? (roles.length ? 1 : 0),
      to: pagination.to ?? roles.length,
    },
    roles,
  };
}
