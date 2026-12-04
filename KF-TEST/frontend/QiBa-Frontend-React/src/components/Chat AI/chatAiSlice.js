import { createSlice } from '@reduxjs/toolkit';

const initialState = {
    startPrompt: false,
    promptValue: '',
    sessionPrompts: {},

};

const chatAiSlice = createSlice({
    name: 'chatAi',
    initialState,
    reducers: {
        setPromptDetails: (state, action) => {
            const { startPrompt, promptValue } = action.payload;
            state.startPrompt = startPrompt;
            state.promptValue = promptValue;
        },
        setSessionPrompt: (state, action) => {
            const { sessionId, value } = action.payload;
            if (!value || value.trim() === '') {
                delete state.sessionPrompts[sessionId];
            } else {
                state.sessionPrompts[sessionId] = value;
            }
        },
        clearSessionPrompt: (state, action) => {
            delete state.sessionPrompts[action.payload];
        }
    },
});

export const { setPromptDetails, setSessionPrompt, clearSessionPrompt } = chatAiSlice.actions;

export default chatAiSlice.reducer;
