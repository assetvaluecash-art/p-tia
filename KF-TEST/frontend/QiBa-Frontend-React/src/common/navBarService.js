import getUserDataFromLocalStorage from "../components/LocalStorage/localStorageService";

const BASE_URL = import.meta.env.VITE_STREAM_V2_API_BASE_URL;

const tokenErrorMsg = [
  "Invalid token payload",
  "Invalid or expired token",
  "Token has been revoked",
  "User logged out and token revoked"
];

export const getUserAccess = async () => {
  try {
    const { authToken } = getUserDataFromLocalStorage();

    const response = await fetch(`${BASE_URL}/workspace/access-control`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${authToken}`,
        "Content-Type": "application/json",
      },
    });

    const data = await response.json();

    if (tokenErrorMsg.includes(data?.message)) {
      throw new Error(data.message);
    }

    if (!response.ok) {
      throw new Error(data?.message || "Failed to fetch user access");
    }

    if (data?.userId) {
  localStorage.setItem("userId", data.userId);
}

    return data.menus || [];

  } catch (error) {
    console.error("Error fetching user access:", error);
    throw error;
  }
};