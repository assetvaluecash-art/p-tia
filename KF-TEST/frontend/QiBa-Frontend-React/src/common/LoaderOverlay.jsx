import React from "react";
import { Backdrop, CircularProgress } from "@mui/material";

const LoaderOverlay = ({ loading }) => {
  return (
    <Backdrop
      open={loading}
      sx={{
        color: "#fff",
        zIndex: (theme) => theme.zIndex.drawer + 1,
        backgroundColor: "rgba(255, 255, 255, 0.6)",
      }}
    >
      <CircularProgress color="primary" />

    </Backdrop>
  );
};

export default LoaderOverlay;