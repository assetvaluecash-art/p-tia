import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  domains: {},
  selectedDomain: null,
  currentView: "atlas",
  domainMeta: {
  }
};

const atlasSlice = createSlice({
  name: "atlas",
  initialState,
  reducers: {
    setDomains: (state, action) => {
      state.domains = action.payload;
    },

    selectDomain: (state, action) => {
      state.selectedDomain = action.payload;
      state.currentView = "summary";
    },

    setView: (state, action) => {
      state.currentView = action.payload;
    },

    setDomainMeta: (state, action) => {
      const { domain, spineList, graphStats } = action.payload;

      state.domainMeta[domain] = {
        spineList,
        graphStats
      };
    }
  }
});

export const { setDomains, selectDomain, setView, setDomainMeta } = atlasSlice.actions;
export default atlasSlice.reducer;