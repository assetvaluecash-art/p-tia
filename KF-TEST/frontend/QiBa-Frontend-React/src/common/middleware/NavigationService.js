
let navigate = null;

export const setNavigate = (navFunc) => {
  navigate = navFunc;
};

export const goToLogin = (msg) => {
  if (navigate) {
    navigate("/login", {
      state: { errorMsg: msg }
    });
  }
};
