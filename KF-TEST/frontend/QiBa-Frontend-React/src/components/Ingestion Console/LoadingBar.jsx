import { Box, LinearProgress, Typography } from "@mui/material";

const LoadingBar = ({
    value = 0,
    color = "primary",
    height = 9,
}) => {
    return (
        <Box sx={{ width: "100%", position: "relative" }}>
            <LinearProgress
                variant="determinate"
                value={value}
                color={color}
                sx={{
                    height,
                    borderRadius: height,
                    backgroundColor: (theme) => theme.palette.grey[200],
                    "& .MuiLinearProgress-bar": {
                        borderRadius: height,
                    },
                }}
            />

            <Typography
                variant="caption"
                sx={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    height,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: value > 50 ? "#fff" : "text.primary",
                    fontWeight: 600,
                    pointerEvents: "none",
                }}
            >
                {value}%
            </Typography>
        </Box>

    );
};

export default LoadingBar;
