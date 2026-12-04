const BASE_URL = import.meta.env.VITE_STREAM_V2_API_BASE_URL;
const STREAM_URL = import.meta.env.VITE_STREAM_API_URL;
const PORT_URL = import.meta.env.VITE_API_PORT;

const DEEP_AGENT_API_BASE_URL = import.meta.env.VITE_DEEP_AGENT_API_BASE_URL;
const DEEP_AGENT_API_BASE_URL_FILE = import.meta.env.VITE_TEMP_URL;
import getUserDataFromLocalStorage from '../LocalStorage/localStorageService';

// Fetch all spaces
export const fetchChatSpace = async () => {
    const response = await fetch(BASE_URL + '/v2/conversations/spaces', {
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
    const response = await fetch(BASE_URL + '/v2/conversations/spaces/manage', {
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
    const response = await fetch(BASE_URL + '/v2/conversations/space/remove?id=' + id, {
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
    const response = await fetch(BASE_URL + '/v2/conversations/history', {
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
    const response = await fetch(BASE_URL + '/v2/conversations/session/details?id=' + id, {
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
    const response = await fetch(BASE_URL + '/api/v1/messages/reaction', {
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
    const response = await fetch(BASE_URL + '/v2/conversations/space/assign-session?spaceId=' + spaceId + '&chatId=' + chatId, {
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
    const response = await fetch(BASE_URL + '/v2/conversations/session/remove?id=' + id, {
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
    const response = await fetch(BASE_URL + '/v2/conversations/session/rename', {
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
    const response = await fetch(BASE_URL + '/v2/conversations/space/unassign-session?spaceId=' + spaceId + '&chatId=' + chatId, {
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
    deepAgentflag = false,
}) {
    const url = deepAgentflag
        ? `${STREAM_URL}/conversations/v3/eval`
        : `${PORT_URL}/eval/sync-v2-chat`;

    const res = await fetch(url, {  
        method: "POST",
        headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            message_id: chatId,
        }),
    });

    if (!res.ok) {
        const errorText = await res.text();
        throw new Error(`Evaluate API failed: ${errorText}`);
    }

    return res.json();
}

// Fetch prompts
export const fetchPromptsAPI = async () => {
    const { authToken } = getUserDataFromLocalStorage();

    const response = await fetch(`${BASE_URL}/ai-library/prompts`, {
        method: 'GET',
        headers: {
            'Authorization': `Bearer ${authToken}`
        }
    });

    if (!response.ok) {
        throw new Error('Failed to fetch prompts');
    }

    return response.json();
};

// Download file API
export const downloadChatFile = async ({ sessionId, fileName }) => {
    const { authToken } = getUserDataFromLocalStorage();

    const normalizedFileName = fileName
        .replace(/\n+/g, '') 
        .trim();

    const encodedFileName = encodeURIComponent(normalizedFileName);

    const url = `${STREAM_URL}/v2/rag/files/${sessionId}/${encodedFileName}`;

    console.log({original: fileName,normalized: normalizedFileName,url});

    const response = await fetch(url, {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${authToken}`,
        }
    });

    if (!response.ok) {
        throw new Error(`Failed to download file: ${response.status}`);
    }

    return response.blob();
};

export const downloadDeepAgentFile = async ({ fileId, filePath }) => {
    const url = filePath
        ? `${DEEP_AGENT_API_BASE_URL_FILE}${filePath}`
        : `${DEEP_AGENT_API_BASE_URL_FILE}/api/v1/files/${fileId}`;

    const response = await fetch(url, { method: 'GET' });

    if (!response.ok) {
        throw new Error(`Failed to download file: ${response.status}`);
    }

    return response.blob();
};

export const fetchDeepAgentSessions = async (userId, includeInactive = false) => {
    const url = `${DEEP_AGENT_API_BASE_URL}/conversations/v3/sessions?user_id=${userId}&include_inactive=${includeInactive}`;

    const response = await fetch(url, {
        method: 'GET',
        headers: { accept: 'application/json' }
    });

    if (!response.ok) throw new Error('Failed to fetch deep agent sessions');
    return response.json();
};

export const fetchDeepAgentSessionDetails = async (sessionId) => {
    const url = `${DEEP_AGENT_API_BASE_URL}/conversations/v3/sessions/${sessionId}`;

    const response = await fetch(url, {
        method: 'GET',
        headers: { accept: 'application/json' }
    });

    if (!response.ok) throw new Error('Failed to fetch deep agent session details');
    return response.json();
};

export const fetchMessageE2ETraces = async (messageId) => {
    const url = `${DEEP_AGENT_API_BASE_URL}/conversations/v3/messages/${messageId}/e2e-traces`;

    const response = await fetch(url, {
        method: 'GET',
        headers: { accept: 'application/json' }
    });

    if (!response.ok) throw new Error('Failed to fetch message trace');
    return response.json();
};
