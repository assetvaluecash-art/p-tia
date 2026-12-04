import getUserDataFromLocalStorage from "../LocalStorage/localStorageService";

const BASE_URL = import.meta.env.VITE_STREAM_V2_API_BASE_URL;
// const BASE_URL = "http://192.168.68.17:3000"

const getAuthHeaders = () => ({
  accept: "application/json",
  Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
});

function actionErrorMessage(data, fallback) {
  if (typeof data === "string" && data.trim()) return data;
  if (data && typeof data === "object") {
    return data.message || data.error || data.detail || data.details || data.title || fallback;
  }
  return fallback;
}

async function parseResponse(response) {
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!response.ok) {
    throw new Error(actionErrorMessage(data, `Error: ${response.status}`));
  }
  return data;
}

function toApiRolePayload(payload = {}) {
  const body = {
    name: payload.name ?? payload.roleName ?? "",
    description: payload.description ?? "",
  };

  const id = payload.id ?? payload.roleId;
  if (id != null && id !== "") {
    body.id = Number.isFinite(Number(id)) ? Number(id) : id;
  }

  if (Array.isArray(payload.permissions)) {
    body.permissions = payload.permissions.map((item) => ({
      menuId: item.menuId ?? item.id,
      canView: Boolean(item.canView ?? item.view),
      canCreate: Boolean(item.canCreate ?? item.create),
      canEdit: Boolean(item.canEdit ?? item.edit),
      canDelete: Boolean(item.canDelete ?? item.delete),
      canExecute: Boolean(item.canExecute ?? item.execute),
      canDownload: Boolean(item.canDownload ?? item.download),
    }));
  }

  return body;
}

export const getRoles = async () => {
  const response = await fetch(`${BASE_URL}/access/roles`, {
    method: "GET",
    headers: getAuthHeaders(),
  });
  return parseResponse(response);
};

export const getRoleById = async (roleId) => {
  const response = await fetch(
    `${BASE_URL}/qiba/roles/${encodeURIComponent(roleId)}`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    },
  );
  return parseResponse(response);
};

export const getMenuTree = async () => {
  const response = await fetch(`${BASE_URL}/navigation/tree`, {
    method: "GET",
    headers: getAuthHeaders(),
  });
  return parseResponse(response);
};

/** @deprecated Prefer getRolePermissions. */
export const getRoleMenuTree = async (roleId) => getRolePermissions(roleId);

export const getRolePermissions = async (roleId) => {
  const response = await fetch(
    `${BASE_URL}/access/roles/${encodeURIComponent(roleId)}/permissions`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    },
  );
  return parseResponse(response);
};

export const manageRole = async (payload) => {
  const response = await fetch(`${BASE_URL}/access/roles/manage`, {
    method: "POST",
    headers: {
      ...getAuthHeaders(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(toApiRolePayload(payload)),
  });
  return parseResponse(response);
};

export const createRole = manageRole;
export const updateRole = manageRole;

export const saveRoleMenuPermissions = async (roleId, permissions) => {
  const response = await fetch(`${BASE_URL}/access/navigation-permissions`, {
    method: "POST",
    headers: {
      ...getAuthHeaders(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      roleId: Number.isFinite(Number(roleId)) ? Number(roleId) : roleId,
      permissions: (Array.isArray(permissions) ? permissions : []).map((item) => ({
        menuId: item.menuId ?? item.id,
        canView: Boolean(item.canView ?? item.view),
        canCreate: Boolean(item.canCreate ?? item.create),
        canEdit: Boolean(item.canEdit ?? item.edit),
        canDelete: Boolean(item.canDelete ?? item.delete),
        canExecute: Boolean(item.canExecute ?? item.execute),
        canDownload: Boolean(item.canDownload ?? item.download),
      })),
    }),
  });
  return parseResponse(response);
};

export const updateRoleStatus = async (roleId, status) => {
  const response = await fetch(
    `${BASE_URL}/access/roles/${encodeURIComponent(roleId)}/status`,
    {
      method: "PUT",
      headers: {
        ...getAuthHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        status: String(status || "").toLowerCase(),
      }),
    },
  );
  return parseResponse(response);
};
