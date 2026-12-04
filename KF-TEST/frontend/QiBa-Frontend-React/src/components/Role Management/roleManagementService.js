import getUserDataFromLocalStorage from "../LocalStorage/localStorageService";

const BASE_URL = import.meta.env.VITE_STREAM_V2_API_BASE_URL;

const formatDescription = (text) => {
    if (!text) return "-";

    const formatted =
        text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();

    return formatted;
};
const getHeaders = () => {
  const { authToken } = getUserDataFromLocalStorage();
  return {
    Authorization: `Bearer ${authToken}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
};

export const getAllRoles = async () => {
    try {
        const response = await fetch(`${BASE_URL}/access/roles`, {
            method: "GET",
            headers: getHeaders(),
        });

        if (!response.ok) {
            throw new Error("Failed to fetch roles");
        }

        const data = await response.json();

        const formattedRows = data.map((role) => ({
            id: role.id,
            roleId: role.id,
            name: role.name,
            description: formatDescription(role.description),
            createdBy: "Admin",
            status: role.status,      
            menus: role.menus || [],   
        }));

        return formattedRows;
    } catch (error) {
        console.error("Error fetching roles:", error);
        return [];
    }
};

export const getMenus = async () => {
  try {
    const response = await fetch(`${BASE_URL}/navigation/items`, {
      method: "GET",
      headers: getHeaders(),
    });

    if (!response.ok) throw new Error("Failed to fetch menus");

    const data = await response.json();

    return data.sort((a, b) => a.displayOrder - b.displayOrder);
  } catch (error) {
    console.error("Error fetching menus:", error);
    return [];
  }
};

export const createRole = async (payload) => {
  try {
    const response = await fetch(`${BASE_URL}/access/roles/manage`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok) {
      throw {
        status: response.status,
        message: data?.message || "Failed to create role",
      };
    }

    return data;
  } catch (error) {
    console.error("Create role error:", error);
    throw error;
  }
};

export const updateRole = async (payload) => {
  try {
    const response = await fetch(`${BASE_URL}/access/roles/status`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });

    if (!response.ok) throw new Error("Update role failed");

    return await response.json();
  } catch (error) {
    console.error("Update role error:", error);
    throw error;
  }
};

export const deleteRole = async (roleId) => {
  try {
    const response = await fetch(`${BASE_URL}/access/roles/remove/${roleId}`, {
      method: "DELETE",
      headers: getHeaders(),
    });

    if (!response.ok) {
      const data = await response.json().catch(() => null);
      throw {
        status: response.status,
        message: data?.message || "Failed to delete role",
      };
    }

    return true;
  } catch (error) {
    console.error("Delete role error:", error);
    throw error;
  }
};

export const updateRoleStatus = async (roleId, status) => {
  try {
    const response = await fetch(`${BASE_URL}/access/roles/status/${roleId}`, {
      method: "PUT",
      headers: getHeaders(),
      body: JSON.stringify({ status }),
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw {
        status: response.status,
        message: data?.message || "Failed to update status",
      };
    }

    return data;
  } catch (error) {
    console.error("Update role status error:", error);
    throw error;
  }
};