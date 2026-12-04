import { createSlice } from '@reduxjs/toolkit';

const initialState = {
    tokenCount: null,
    calls: null,
    spendUsd: null,
    models: [],
    loading: false,
    error: false,
    user_monthly_token_limit: null,
};

const tokenUsageSlice = createSlice({
    name: 'tokenUsage',
    initialState,
    reducers: {
        setTokenUsage: (state, action) => {
            state.tokenCount = action.payload?.token_count ?? null;
            state.calls = action.payload?.calls ?? null;
            state.spendUsd = action.payload?.spend_usd ?? null;
            state.models = action.payload?.models ?? [];
            state.user_monthly_token_limit = action.payload?.user_monthly_token_limit ?? null;
            state.error = false;
        },
        setTokenUsageLoading: (state, action) => {
            state.loading = action.payload;
        },
        setTokenUsageError: (state, action) => {
            state.error = action.payload;
        },
    },
});

export const { setTokenUsage, setTokenUsageLoading, setTokenUsageError } = tokenUsageSlice.actions;

export default tokenUsageSlice.reducer;