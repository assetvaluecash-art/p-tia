import getUserDataFromLocalStorage from "../LocalStorage/localStorageService";

const BASE_URL = import.meta.env.VITE_STREAM_V2_API_BASE_URL;

const getHeaders = () => {
  const { authToken } = getUserDataFromLocalStorage();
  return {
    Authorization: `Bearer ${authToken}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
};

export const getAllMenus = async () => {
  try {
    const response = await fetch(`${BASE_URL}/navigation/items`, {
      method: "GET",
      headers: getHeaders(),
    });

    if (!response.ok) {
      throw new Error("Failed to fetch menus");
    }

    const data = await response.json();

    const formattedRows = (data || []).map((menu) => ({
      id: menu.id,
      name: menu.name,
      path: menu.path,
      parentId: menu.parentId ?? "-",
      parentName: menu.parentName ?? "-",
      displayOrder: menu.displayOrder,
      status: menu.status || 'inactive'
    }));

    return formattedRows;
  } catch (error) {
    console.error("Error fetching menus:", error);
    return [];
  }
};

export const createMenu = async (payload) => {


  try {
    const response = await fetch(`${BASE_URL}/navigation/items/manage`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw {
        status: response.status,
        message: data?.message || "Failed to create menu",
      };
    }

    return data;
  } catch (error) {
    console.error("Create menu error:", error);
    throw error;
  }
};
export const deleteMenu = async (menuId) => {
  try {
    const response = await fetch(`${BASE_URL}/navigation/item/remove${menuId}`, {
      method: "DELETE",
      headers: {
        ...getHeaders(),
        Accept: "application/json",
      },
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw {
        status: response.status,
        message: data?.message || "Failed to delete menu",
      };
    }

    return data;
  } catch (error) {
    console.error("Delete menu error:", error);

  }

};

export const getActiveMenus = async () => {
  try {
    const response = await fetch(`${BASE_URL}/navigation/active-items`, {
      method: "GET",
      headers: {
        ...getHeaders(),
        Accept: "application/json",
      },
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw {
        status: response.status,
        message: data?.message || "Failed to fetch active menus",
      };
    }

    return data;
  } catch (error) {
    console.error("Get active menus error:", error);
    throw error;
  }
};

export const updateStatus = async (id, status) => {
  try {
    const response = await fetch(`${BASE_URL}/navigation/item/status/${id}`, {
      method: "POST",
      headers: {
        ...getHeaders(),
        "Content-Type": "application/json",
      },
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
    console.error("Update status error:", error);
    throw error;
  }
};