import getUserDataFromLocalStorage from "../LocalStorage/localStorageService";
const BASE_URL = import.meta.env.VITE_STREAM_V2_API_BASE_URL;

export const getAllUsers = async () => {
    try {
        const { authToken } = getUserDataFromLocalStorage();

        const response = await fetch(`${BASE_URL}/workspace/members`,
            {
                method: "GET",
                headers: {
                    Authorization: `Bearer ${authToken}`,
                    "Content-Type": "application/json",
                },
            }
        );

        if (!response.ok) {
            throw new Error("Failed to fetch users");
        }

        const data = await response.json();

        const formattedRows = data.map((user, index) => ({
            id: index + 1, // serial number for grid
            userId: user.userid, // real backend id
            fname: user.fname ?? "-",
            lname: user.lname ?? "-",
            email: user.email ?? "-",
            role: user.roleName ?? "-",
            roleId: user.roleId,
            password: user.password ?? "-",
            status: user.status ?? "-",
            createdBy: user.createdby ?? "-",
            modifiedBy: user.modifiedby ?? "-",
            tokenLimit: user.tokenLimit ?? "",
            createdon: user.createdon
                ? new Date(user.createdon).toLocaleDateString()
                : "-",
        }));

        return formattedRows;

    } catch (error) {
        console.error("Error fetching users:", error);
        return []
    }
};

export const getRoles = async () => {
    try {
        const { authToken } = getUserDataFromLocalStorage();

        const response = await fetch(`${BASE_URL}/access/roles`, {
            method: "GET",
            headers: {
                Authorization: `Bearer ${authToken}`,
                Accept: "application/json",
            },
        });

        if (!response.ok) {
            throw new Error("Failed to fetch roles");
        }

        const data = await response.json();

        return data.map((role) => ({
            id: role.id,
            name: role.name,
        }));

    } catch (error) {
        console.error("Roles API error:", error);
        return [];
    }
};

export const createUser = async (payload) => {
    try {
        const { authToken } = getUserDataFromLocalStorage();

        const response = await fetch(`${BASE_URL}/workspace/members/manage`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${authToken}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
        });

        if (!response.ok) {
            throw new Error("Failed to create user");
        }

        return await response.json();

    } catch (error) {
        console.error("Create user API error:", error);
        throw error;
    }
};

export const updateUser = async (payload) => {
    try {
        const { authToken } = getUserDataFromLocalStorage();

        const response = await fetch(`${BASE_URL}/workspace/members/manage`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${authToken}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
        });

        if (!response.ok) {
            throw new Error("Failed to update user");
        }

        return await response.json();

    } catch (error) {
        console.error("Update user API error:", error);
        throw error;
    }
};

export const updateUserStatus = async (userId, status) => {
    try {
        const { authToken } = getUserDataFromLocalStorage();

        const response = await fetch(
            `${BASE_URL}/workspace/members/status/${userId}`,
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${authToken}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ status }),
            }
        );

        if (!response.ok) {
            throw new Error("Failed to update status");
        }

        return await response.json();

    } catch (error) {
        console.error("Status update API error:", error);
        throw error;
    }
};

export const deleteUser = async (userId) => {
    try {
        const { authToken } = getUserDataFromLocalStorage();

        const response = await fetch(
            `${BASE_URL}/workspace/members/remove/${userId}`,
            {
                method: "DELETE",
                headers: {
                    Authorization: `Bearer ${authToken}`,
                },
            }
        );

        if (!response.ok) {
            throw new Error("Failed to delete user");
        }

        return await response.json();

    } catch (error) {
        console.error("Delete user API error:", error);
        throw error;
    }
};