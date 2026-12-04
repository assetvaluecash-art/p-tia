import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  menus: JSON.parse(sessionStorage.getItem("userMenus")) || []
};

const menuSlice = createSlice({
  name: "menuSlice",
  initialState,
  reducers: {
    setMenus: (state, action) => {
      state.menus = action.payload;
    },
    clearMenus: (state) => {
      state.menus = [];
    }
  }
});

export const { setMenus, clearMenus } = menuSlice.actions;
export default menuSlice.reducer;