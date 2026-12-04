import { useState } from "react";
import { Popover, Typography } from "@mui/material";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";

const FONT_FAMILY = `"DM Sans", system-ui, sans-serif`;

const InfoModalIcon = ({
  title,
  text,
  fontSize = "1.35rem",
  maxWidth = "20rem",
  textFontSize = "0.9125rem",
}) => {
  const [anchorEl, setAnchorEl] = useState(null);

  const handlePopoverOpen = (event) => setAnchorEl(event.currentTarget);
  const handlePopoverClose = () => setAnchorEl(null);

  const open = Boolean(anchorEl);

  return (
    <>
      <InfoOutlinedIcon
        onMouseEnter={handlePopoverOpen}
        onMouseLeave={handlePopoverClose}
        sx={{ color: "text.secondary", cursor: "pointer", fontSize }}
      />
      <Popover
        sx={{ pointerEvents: "none" }}
        open={open}
        anchorEl={anchorEl}
        anchorOrigin={{
          vertical: "center",
          horizontal: "right",
        }}
        transformOrigin={{
          vertical: "center",
          horizontal: "left",
        }}
        PaperProps={{
          sx: {
            fontFamily: FONT_FAMILY,
            maxWidth,
            p: 1.5,
            ml: 1,
            borderRadius: "0.5rem",
          },
        }}
        onClose={handlePopoverClose}
        disableRestoreFocus
      >
        {title && (
          <Typography
            sx={{
              fontWeight: 700,
              fontSize: "0.975rem",
              fontFamily: FONT_FAMILY,
              mb: 0.5,
            }}
          >
            {title}
          </Typography>
        )}
        <Typography sx={{ fontSize: textFontSize, fontFamily: FONT_FAMILY }}>
          {text}
        </Typography>
      </Popover>
    </>
  );
};

export default InfoModalIcon;
