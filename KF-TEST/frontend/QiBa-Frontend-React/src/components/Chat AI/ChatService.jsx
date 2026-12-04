const BASE_URL = import.meta.env.VITE_STREAM_V2_API_BASE_URL;
const STREAM_URL = import.meta.env.VITE_STREAM_API_URL;
import getUserDataFromLocalStorage from '../LocalStorage/localStorageService';

// Fetch all spaces
export const fetchChatSpace = async () => {
  const response = await fetch(BASE_URL + '/conversations/spaces', {
    method: 'GET',
    headers: {
      'Authorization': 'Bearer ' + getUserDataFromLocalStorage().authToken,
    }
  });
  if (!response.ok) throw new Error('Failed to fetch space');
  return response.json();
};

// Create spaces
export const createChatSpace = async (value) => {
  const response = await fetch(BASE_URL + '/conversations/spaces/manage', {
    method: 'POST',
    body: JSON.stringify(value),
    headers: {
      'Authorization': 'Bearer ' + getUserDataFromLocalStorage().authToken,
      'Content-Type': 'application/json'
    },
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    const errorMessage = JSON.stringify({
      status: response.status,
      statusText: errorData.message,
    });
    throw (errorMessage);
  }
  return response.json();
};

// Delete Space
export const deleteChatSpace = async (id) => {
  console.log(id)
  const response = await fetch(BASE_URL + '/conversations/space/remove?id=' + id, {
    method: 'DELETE',
    headers: {
      'Authorization': 'Bearer ' + getUserDataFromLocalStorage().authToken,
      'Content-Type': 'application/json'
    },
  });
  if (!response.ok) throw new Error('Failed to create space');
  return response.json();
};

// Fetch all chat list
export const fetchChatList = async () => {
  const response = await fetch(BASE_URL + '/conversations/history', {
    method: 'GET',
    headers: {
      'Authorization': 'Bearer ' + getUserDataFromLocalStorage().authToken,
    }
  });
  if (!response.ok) throw new Error('Failed to fetch chat list');
  return response.json();
};

// Fetch chat based on Id
export const fetchChatById = async (id) => {
  const response = await fetch(BASE_URL + '/conversations/session/details?id=' + id, {
    method: 'GET',
    headers: {
      'Authorization': 'Bearer ' + getUserDataFromLocalStorage().authToken,
    }
  });
  if (!response.ok) throw new Error('Failed to chats');
  return response.json();
};

// Reactions
export const storeReactions = async (value) => {
  const response = await fetch(BASE_URL + '/feedback/chat-response', {
    method: 'POST',
    body: JSON.stringify(value),
    headers: {
      'Authorization': 'Bearer ' + getUserDataFromLocalStorage().authToken,
      'Content-Type': 'application/json'
    },
  });
  if (!response.ok) throw new Error('Failed to create space');
  return response.json();
};

// Move to Space
export const moveToSpaceAPI = async (spaceId, chatId) => {
  const response = await fetch(BASE_URL + '/conversations/space/assign-session?spaceId=' + spaceId + '&chatId=' + chatId, {
    method: 'PUT',
    headers: {
      'Authorization': 'Bearer ' + getUserDataFromLocalStorage().authToken,
    }
  });
  if (!response.ok) throw new Error('Failed to chats');
  return response.json();
};

// Delete recentChat
export const deleteRecentChat = async (id) => {
  const response = await fetch(BASE_URL + '/conversations/session/remove?id=' + id, {
    method: 'DELETE',
    headers: {
      'Authorization': 'Bearer ' + getUserDataFromLocalStorage().authToken,
      'Content-Type': 'application/json'
    },
  });
  if (!response.ok) throw new Error('Failed to create space');
  return response.json();
};

// Edit Recent Chat
export const editChatName = async (obj) => {
  const response = await fetch(BASE_URL + '/conversations/session/rename', {
    method: 'PUT',
    body: obj,
    headers: {
      'Authorization': 'Bearer ' + getUserDataFromLocalStorage().authToken,
      'Content-Type': 'application/json'
    }
  });
  if (!response.ok) throw new Error('Failed to chats');
  return response.json();
};

// Sync to Reddis
export const syncToReddis = async (obj) => {
  const response = await fetch(STREAM_URL + '/sync_em_to_stm_api', {
    method: 'POST',
    body: obj,
    headers: {
      'Content-Type': 'application/json'
    }
  });
  if (!response.ok) throw new Error('Failed to chats');
  return response.json();
};

// Remove from space
export const removeFromSpaceAPI = async (spaceId, chatId) => {
  const response = await fetch(BASE_URL + '/conversations/space/unassign-session?spaceId=' + spaceId + '&chatId=' + chatId, {
    method: 'PUT',
    headers: {
      'Authorization': 'Bearer ' + getUserDataFromLocalStorage().authToken,
    }
  });
  if (!response.ok) throw new Error('Failed to chats');
  return response.json();
};


export async function evaluateResponse({
  chatId,
}) {
  STREAM_URL
  const url = `${STREAM_URL}/eval/eval/evaluate-v2`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      chat_id: chatId
    }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Evaluate API failed: ${errorText}`);
  }

  return res.json();
}

