import React, { useState } from "react";
import {
    Box,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Button,
    Typography,
} from "@mui/material";

const T = {
    bg: "#F4F5F7",
    surface: "#FFFFFF",
    border: "#E5E7EB",
    border2: "#D1D5DB",
    text: "#111827",
    muted: "#6B7280",
    subtle: "#9CA3AF",
    accent: "#7C3AED",
    accentBg: "#F5F3FF",
    green: "#059669",
    greenBg: "#ECFDF5",
    red: "#DC2626",
    redBg: "#FEF2F2",
    amber: "#D97706",
    amberBg: "#FFFBEB",
    blue: "#2563EB",
    blueBg: "#EFF6FF",
    navy: "#1E1B4B",
};


export default function StoryChip({
    storyId,
    storyDesc,
    formatText,

}) {
    const [open, setOpen] = useState(false);

    return (
        <>
            <Box
                sx={{
                    display: "flex",
                    width: "100%",
                    fontSize: "0.9125rem",
                    fontFamily: "'DM Sans', system-ui, sans-serif",
                }}
            >
                {storyId && (
                    <Box
                        component="span"
                        onClick={() => setOpen(true)}
                        sx={{
                            marginLeft: "auto",
                            padding: "0.1875rem 0.75rem",
                            border: `0.0625rem solid ${T.border2}`,
                            borderRadius: "1.25rem",
                            color: T.accent,
                            fontWeight: 600,
                            cursor: "pointer",
                            background: "#fff",
                            userSelect: "none",
                            fontFamily: "'DM Sans', system-ui, sans-serif",
                            fontSize: "0.9125rem",
                        }}
                    >
                        🔗 {formatText(storyId)}
                    </Box>
                )}
            </Box>

            <Dialog
                open={open}
                onClose={() => setOpen(false)}
                fullWidth
                maxWidth="sm"
            >
                <DialogTitle
                    sx={{
                        fontFamily: "'DM Sans', system-ui, sans-serif",
                        fontSize: "1rem",
                    }}
                >
                    🔗 {formatText(storyId)}
                </DialogTitle>

                <DialogContent dividers sx={{
                    scrollbarWidth: "none",       // Firefox
                    msOverflowStyle: "none",      // IE/Edge

                    "&::-webkit-scrollbar": {
                        display: "none",          // Chrome/Safari
                    },
                }}>
                    <Typography
                        sx={{
                            fontSize: "0.975rem",
                            whiteSpace: "pre-wrap",
                            lineHeight: 1.7,
                            fontFamily: "'DM Sans', system-ui, sans-serif",

                        }}
                    >
                        {storyDesc || "No description available."}
                    </Typography>
                </DialogContent>


            </Dialog>
        </>
    );
}
