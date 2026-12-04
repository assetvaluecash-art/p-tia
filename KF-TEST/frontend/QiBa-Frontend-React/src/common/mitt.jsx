import mitt from 'mitt';

export const eventBus = mitt();
export const splitView = mitt();
export const chatHistory = mitt();
export const recentChat = mitt();