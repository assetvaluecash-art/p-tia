import { createSlice } from '@reduxjs/toolkit';

const initialState = {
    startPrompt: false,
    promptValue: '',
    sessionPrompts: {},

};

const chatAiSliceV2 = createSlice({
    name: 'chatAiV2',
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
    if (action.payload) {
        delete state.sessionPrompts[action.payload];
    } else {
        state.sessionPrompts = {};
    }
}
    },
});

export const { setPromptDetails, setSessionPrompt, clearSessionPrompt } = chatAiSliceV2.actions;

export default chatAiSliceV2.reducer;
