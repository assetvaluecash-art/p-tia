import React from "react";
import { Box, Tooltip, Typography } from "@mui/material";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";

const T = {
  surface: "#FFFFFF",
  border: "#E5E7EB",
  border2: "#D1D5DB",
  text: "#111827",
  muted: "#6B7280",
  green: "#059669",
  greenBg: "#ECFDF5",
};

const DEFINITIONS = {
  invest: [
    {
      label: "Independent",
      compliant:
        "The user story can be developed, tested, and delivered on its own without being tightly coupled to other stories or requiring their completion first.",
      gaps: "The story depends heavily on other stories, shared implementations, or sequencing assumptions, making it difficult to deliver independently.",
    },
    {
      label: "Negotiable",
      compliant:
        "The story expresses intent and value rather than fixed implementation details, leaving room for discussion, refinement, and alternative solutions.",
      gaps: "The story is overly prescriptive or reads like a technical specification, limiting collaboration and adaptability.",
    },
    {
      label: "Valuable",
      compliant:
        "The story clearly delivers value to a user, customer, or stakeholder, and that value is easy to understand and justify.",
      gaps: "The value is unclear, implicit, or framed only in technical terms without a clear beneficiary.",
    },
    {
      label: "Estimable",
      compliant:
        "The team can reasonably size or estimate the story because the scope, intent, and constraints are sufficiently understood.",
      gaps: "The story is too vague, too large, or too complex to estimate without significant assumptions or additional information.",
    },
    {
      label: "Small",
      note: "Classifying a user story as small also requires insight into sprint velocity and team capacity. The score below is an indicative assessment.",
      compliant:
        "The story is small enough to be completed within a single iteration or sprint while still delivering meaningful value.",
      gaps: "The story is too broad or complex and would likely require splitting before it can be delivered effectively.",
    },
    {
      label: "Testable",
      compliant:
        "Clear acceptance criteria exist, allowing objective verification that the story is complete and works as intended.",
      gaps: "Success conditions are ambiguous, subjective, or missing, making it difficult to confirm when the story is done.",
    },
  ],

  iso: [
    {
      label: "Ad hoc",
      definition:
        "The requirement is unclear or missing, with no usable structure, acceptance criteria, testability, or traceability.",
    },
    {
      label: "Emergent",
      definition:
        "The requirement has partial structure but remains ambiguous, with weak acceptance criteria and limited traceability or validation.",
    },
    {
      label: "Defined",
      definition:
        "The requirement is structured and understandable, but still contains ambiguity and lacks full measurability or traceability.",
    },
    {
      label: "Managed",
      definition:
        "The requirement is clear, specific, measurable, and testable, with strong consistency, traceability, and validation.",
    },
    {
      label: "Optimized",
      definition:
        "The requirement is fully clear, measurable, traceable, and validated, with no ambiguity or gaps.",
    },
  ],

  istqb: [
    {
      label: "Not acceptable",
      definition:
        "The requirement has significant quality gaps and is not ready for reliable testing.",
    },
    {
      label: "Needs Refinement",
      definition:
        "The requirement is partially defined but requires clarification before it can be fully tested.",
    },
    {
      label: "Acceptable",
      definition:
        "The requirement is clear, complete, and suitable for comprehensive testing.",
    },
  ],
};

const ScorecardDetails = ({
  rowsName,
  columns = ["Score", "Score Definition"],
}) => {
  const rows = DEFINITIONS[rowsName] || [];

  return (
    <Tooltip
      arrow
      placement="right"
      componentsProps={{
        tooltip: {
          sx: {
            maxWidth: 520,
            fontSize: "0.7875rem",
            bgcolor: T.surface,
            color: T.text,
            border: `1px solid ${T.border}`,
            boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
            borderRadius: "0.725rem",
            p: 0,
            fontFamily: "'DM Sans', system-ui, sans-serif !important",
            "& *": {
              fontFamily: "'DM Sans', system-ui, sans-serif !important",
            },
          },
        },
        arrow: {
          sx: {
            color: T.surface,
            "&::before": {
              border: `1px solid ${T.border}`,
            },
          },
        },
      }}
      title={
        <Box sx={{ p: 1.5 }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "0.7875rem",
            }}
          >
            <thead>
              <tr>
                <th
                  style={{
                    textAlign: "left",
                    padding: "4px 8px",
                    borderBottom: `1px solid ${T.border2}`,
                    fontSize: "0.7875rem",
                    fontWeight: 700,
                    letterSpacing: ".5px",
                    color: T.text,
                    whiteSpace: "nowrap",
                  }}
                >
                  {columns[0]}
                </th>
                <th
                  style={{
                    textAlign: "left",
                    padding: "4px 8px",
                    borderBottom: `1px solid ${T.border2}`,
                    fontSize: "0.7875rem",
                    fontWeight: 700,
                    letterSpacing: ".5px",
                    color: T.text,
                  }}
                >
                  {columns[1]}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i}>
                  <td
                    style={{
                      verticalAlign: "top",
                      padding: "6px 8px",
                      borderBottom:
                        i !== rows.length - 1
                          ? `1px solid ${T.border}`
                          : "none",
                      fontSize: "0.7875rem",
                      fontWeight: 700,
                      color: T.text,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {row.label}
                  </td>
                  <td
                    style={{
                      verticalAlign: "top",
                      padding: "6px 8px",
                      borderBottom:
                        i !== rows.length - 1
                          ? `1px solid ${T.border}`
                          : "none",
                      fontSize: "0.7875rem",
                      lineHeight: 1.5,
                      color: T.text,
                    }}
                  >
                    {row.note && (
                      <Typography
                        sx={{
                          fontSize: "0.7875rem",
                          fontStyle: "italic",
                          color: T.muted,
                          mb: 0.5,
                        }}
                      >
                        {row.note}
                      </Typography>
                    )}
                    {row.compliant !== undefined ? (
                      <>
                        <div
                          style={{ marginBottom: 4, fontSize: "0.7875rem" }}
                        >
                          <strong>Compliant:</strong> {row.compliant}
                        </div>
                        <div style={{ fontSize: "0.7875rem" }}>
                          <strong>Gaps:</strong> {row.gaps}
                        </div>
                      </>
                    ) : (
                      row.definition
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Box>
      }
    >
      <InfoOutlinedIcon
        sx={{ color: T.green, fontSize: "1.225rem" }}
        className="cursor-pointer"
      />
    </Tooltip>
  );
};

export default ScorecardDetails;
