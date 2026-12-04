import { createSlice } from '@reduxjs/toolkit';

const initialState = {
    isCollapsed: false

}

const sidebarSlice = createSlice({
    name: 'sidebar',
    initialState,
    reducers: {
        setCollapseDetails: (state) => {
            state.isCollapsed = !state.isCollapsed;
        },
        setCollapsed: (state, action) => {
            state.isCollapsed = action.payload; 
        }

    },
});

export const { setCollapseDetails,setCollapsed } = sidebarSlice.actions;

export default sidebarSlice.reducer;
