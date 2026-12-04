import React from "react";
import {
  TableContainer,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Paper,
  Typography
} from "@mui/material";


const InvestTooltipContent = ({ col1, col2, rows = [], disclaimer }) => (



  <TableContainer
    component={Paper}
    sx={{
      maxHeight: 400,
      overflowY: "auto",
      overflowX: "hidden",
      boxShadow: "none",
      border: "none",
      backgroundColor: "transparent",


      fontFamily: "Inter, sans-serif",
      fontSize: "1rem",
      color: "#212529",

      "&::-webkit-scrollbar": { display: "none" },
      scrollbarWidth: "none",
      msOverflowStyle: "none",
    }}
  >
    <Table
      size="small"
      stickyHeader
      sx={{
        width: "100%",
        tableLayout: "fixed",
      }}
    >
      <TableHead>
        <TableRow>
          <TableCell
            sx={{
              fontWeight: 600,
              color: "#fff",
              width: "40%",
              backgroundColor: "rgba(17, 84, 182, 0.95)",
              position: "sticky",
              top: 0,
              zIndex: 2,
              fontFamily: "inherit",
              fontSize: "1rem",
            }}
          >
            {col1}
          </TableCell>

          <TableCell
            sx={{
              fontWeight: 600,
              color: "#fff",
              width: "60%",
              backgroundColor: "rgba(17, 84, 182, 0.95)",
              position: "sticky",
              top: 0,
              zIndex: 2,

              fontFamily: "inherit",
              fontSize: "1rem",
            }}
          >
            {col2}
          </TableCell>
        </TableRow>
      </TableHead>

      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.dim}>
            <TableCell
              sx={{
                fontWeight: 500,
                wordBreak: "break-word",
                fontFamily: "inherit",
                fontSize: "1rem",
              }}
            >
              {row.dim}
            </TableCell>

            <TableCell
              sx={{
                wordBreak: "break-word",
                whiteSpace: "normal",
                fontFamily: "inherit",
                fontSize: "1rem",
              }}
            >
              {row?.extraDetails && (
                <div>
                  <div>{row.extraDetails}</div>
                </div>
              )}

              {row?.compliant && (
                <div>
                  <strong>Compliant:</strong>
                  <div>{row.compliant}</div>
                </div>
              )}

              {row?.gaps && (
                <div style={{ marginTop: 6 }}>
                  <strong>Gaps:</strong>
                  <div>{row.gaps}</div>
                </div>
              )}

              {row?.desc && (
                <div>
                  <div>{row.desc}</div>
                </div>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>

    {disclaimer && (
      <Typography
        variant="caption"
        sx={{
          fontStyle: "italic",
          color: "text.secondary",
          display: "block",
          mt: 1,
          ml: 2,

          fontFamily: "Inter, sans-serif",
        }}
      >
        {disclaimer}
      </Typography>
    )}
  </TableContainer>
);
export default InvestTooltipContent;