import { createSlice } from "@reduxjs/toolkit";

const initialState = {
    rows: null,
    platformDropdown: null,
    defaultPlatformValue: null,
    selectedPlatformName:"",
    storyId: null,
    storyDesc: null,
    open:true,
    expandStepper:true
};

const s2dSlice = createSlice({
    name: "s2d",
    initialState,
    reducers: {

        setJiraRows: (state, action) => {
            state.rows = action.payload;
        },

        setPlatformDropdown: (state, action) => {
            state.platformDropdown = action.payload;
        },

        setDefaultPlatformValue: (state, action) => {
            state.defaultPlatformValue = action.payload;
        },

        setStoryDetails: (state, action) => {
            state.storyId = action.payload.storyId;
            state.storyDesc = action.payload.storyDesc;
            state.storySumm = action.payload.storySumm;
        },

        setSelectedPlatformName:(state,action)=>{
            state.selectedPlatformName=action.payload.selectedPlatformName
        },
        setPlatformOpen:(state,action)=>{
            state.open=action.payload
        },
         setExpandStepper:(state,action)=>{
            state.expandStepper=action.payload
        }





    },
});

export const { setJiraRows, setPlatformDropdown, setDefaultPlatformValue, setStoryDetails ,setSelectedPlatformName,setPlatformOpen,setExpandStepper} = s2dSlice.actions;

export default s2dSlice.reducer;