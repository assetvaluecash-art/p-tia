const API_BASE_URL = import.meta.env.VITE_STREAM_V2_API_BASE_URL;

import getUserDataFromLocalStorage from "../LocalStorage/localStorageService";

const getHeaders = () => {
    const { authToken } = getUserDataFromLocalStorage();

    return {
        Authorization: `Bearer ${authToken}`,
        "Content-Type": "application/json",
    };
};

export const getIntegrations = async () => {
    const response = await fetch(
        `${API_BASE_URL}/integrations/credentials`,
        {
            method: "GET",
            headers: getHeaders(),
        }
    );

    if (!response.ok) {
        throw new Error("Failed to fetch integrations");
    }

    return response.json();
};

export const testIntegrationConnection = async (payload) => {
    const response = await fetch(
        `${API_BASE_URL}/integrations/credentials/test`,
        {
            method: "POST",
            headers: getHeaders(),
            body: JSON.stringify(payload),
        }
    );

    const data = await response.json();

    if (!response.ok) {
        throw new Error(
            data?.message || "Connection test failed"
        );
    }

    return data;
};

export const saveIntegrationCredentials = async (payload) => {
    const response = await fetch(
        `${API_BASE_URL}/integrations/credentials`,
        {
            method: "POST",
            headers: getHeaders(),
            body: JSON.stringify(payload),
        }
    );

    const data = await response.json();

    if (!response.ok) {
        throw new Error(
            data?.message || "Failed to save credentials"
        );
    }

    return data;
};

export const updateIntegrationCredentials = async (
    id,
    payload
) => {
    const { authToken } =
        getUserDataFromLocalStorage();

    const response = await fetch(
        `${API_BASE_URL}/integrations/credentials/updateCredentials/${id}`,
        {
            method: "POST",
            headers: {
                Authorization: `Bearer ${authToken}`,
                "Content-Type":
                    "application/json",
            },
            body: JSON.stringify(payload),
        }
    );

    const data = await response.json();

    if (!response.ok) {
        throw new Error(
            data?.message ||
                "Failed to update integration"
        );
    }

    return data;
};

export const deleteIntegrationCredentials =
    async (id) => {
        const { authToken } =
            getUserDataFromLocalStorage();

        const response = await fetch(
            `${API_BASE_URL}/integrations/credentials/${id}`,
            {
                method: "DELETE",
                headers: {
                    Authorization: `Bearer ${authToken}`,
                },
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data?.message ||
                    "Failed to delete integration"
            );
        }

        return data;
    };

export const getIntegrationCredentialById = async (id) => {
    const response = await fetch(
        `${API_BASE_URL}/integrations/credentials/${id}`,
        {
            method: "GET",
            headers: getHeaders(),
        }
    );

    const data = await response.json();

    if (!response.ok) {
        throw new Error(
            data?.message ||
            "Failed to fetch integration details"
        );
    }

    return data;
};

