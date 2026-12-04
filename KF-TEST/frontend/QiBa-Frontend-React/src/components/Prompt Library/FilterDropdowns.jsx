import React from "react";
import {
  Box,
  FormControl,
  Select,
  MenuItem,
  Checkbox,
  ListItemText,
  OutlinedInput,
  Typography,
  Button,
} from "@mui/material";
import { useSelector, useDispatch } from "react-redux";
import { setFilterDetails as setFilterDetailsPlaybook } from "../QE Playbook/qeplaybookSlice";
import { setFilterDetails as setFilterDetailsPrompts } from "./promptsLibrarySlice";

import { setFilterDetails as setFilterDetailsTestAgent } from "../Test Agent/testAgentSlice";

import ExpandMoreIcon from "@mui/icons-material/ExpandMore";

const ITEM_HEIGHT = 2.25; // rem (was 48*0.75 px)
const ITEM_PADDING_TOP = 0.375; // rem (was 8*0.75 px)

const MenuProps = {
  PaperProps: {
    style: {
      maxHeight: `calc(${ITEM_HEIGHT}rem * 6 + ${ITEM_PADDING_TOP}rem)`,
      width: "13.125rem", // 280 * 0.75 = 210px
    },
  },
  anchorOrigin: {
    vertical: "bottom",
    horizontal: "left", // Align to left
  },
  transformOrigin: {
    vertical: "top",
    horizontal: "left", // Align to left
  },
  disableAutoFocusItem: true,
};

const wrappingMenuProps = {
  ...MenuProps,
  PaperProps: {
    style: {
      maxHeight: `calc(${ITEM_HEIGHT}rem * 6 + ${ITEM_PADDING_TOP}rem)`,
      minWidth: "14rem",
      width: "auto",
      maxWidth: "20rem",
    },
  },
};

const wrapTextSx = {
  whiteSpace: "normal",
  wordBreak: "break-word",
  overflowWrap: "anywhere",
};

const wrappingInputSx = {
  minHeight: "1.6rem",
  height: "auto",
  fontSize: "0.975rem",
  borderRadius: "0.475rem",
  "& .MuiOutlinedInput-input": {
    ...wrapTextSx,
    py: "0.28125rem",
  },
};

const wrappingMenuItemSx = {
  py: 0.5,
  fontSize: "0.975rem",
  alignItems: "flex-start",
  whiteSpace: "normal",
};

const wrappingFormControlSx = { minWidth: "10rem", maxWidth: "14rem" };

const fieldLabelSx = {
  mb: 0.375,
  fontWeight: 700,
  fontSize: "0.7875rem",
  lineHeight: 1.2,
};

const clearButtonSx = {
  color: "black",
  minHeight: "1.6rem",
  height: "1.6rem",
  textTransform: "none",
  minWidth: "2.5rem",
  fontSize: "0.7875rem",
  fontWeight: 700,
  fontFamily: "inherit",
  letterSpacing: "normal",
  lineHeight: 1.2,
  px: 1,
  py: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

const isAllSelected = (selected, options) => selected.length === options.length;

const getDropdownDisplayText = (selected, options) => {
  if (isAllSelected(selected, options)) return "All";
  if (selected.length === 1) return selected[0];
  if (selected.length > 1) return `${selected.length} Selected`;
  return "None";
};

const getDropdownHeaderText = (selected, options) =>
  `${selected.length} Selected of ${options.length}`;

export default function FilterDropdowns({ comp }) {
  const dispatch = useDispatch();

  const { filterDetails, filterDetailsOptions } = useSelector((state) => {
    switch (comp) {
      case "promptLibrary":
        return state.promptsManager;
      case "playbook":
        return state.qeplaybook;
      case "testAgent":
        return state.testAgent;
      default:
        return {};
    }
  });
  const { testingPhaseOptions, testingTypeOptions, sortByOptions } =
    filterDetailsOptions;

  const { testingType = [], testingPhase = [], sortBy = [] } = filterDetails;

  const handleMultiChangeWithAll = (event, selected, fieldKey, options) => {
    const {
      target: { value },
    } = event;

    const isAll = value.includes("All");
    const updated = isAll
      ? isAllSelected(selected, options)
        ? []
        : [...options]
      : typeof value === "string"
        ? value.split(",")
        : value;

    if (comp === "promptLibrary") {
      dispatch(
        setFilterDetailsPrompts({
          testingType: fieldKey === "testingType" ? updated : testingType,
          testingPhase: fieldKey === "testingPhase" ? updated : testingPhase,
          sortBy,
        }),
      );
    } else if (comp === "playbook") {
      dispatch(
        setFilterDetailsPlaybook({
          testingType: fieldKey === "testingType" ? updated : testingType,
          testingPhase: fieldKey === "testingPhase" ? updated : testingPhase,
          sortBy,
        }),
      );
    } else if (comp === "testAgent") {
      dispatch(
        setFilterDetailsTestAgent({
          testingType: fieldKey === "testingType" ? updated : testingType,
          testingPhase: fieldKey === "testingPhase" ? updated : testingPhase,
          sortBy,
        }),
      );
    }
  };

  const handleClear = () => {
    if (comp === "promptLibrary") {
      dispatch(
        setFilterDetailsPrompts({
          testingType: [...testingTypeOptions],
          testingPhase: [...testingPhaseOptions],
          sortBy: sortByOptions?.[0] || "Most Recent",
        }),
      );
    } else if (comp === "playbook") {
      dispatch(
        setFilterDetailsPlaybook({
          testingPhase: [...testingPhaseOptions],
          sortBy: sortByOptions?.[0] || "Most Recent",
        }),
      );
    } else if (comp === "testAgent") {
      dispatch(
        setFilterDetailsTestAgent({
          testingPhase: [...testingPhaseOptions],
          sortBy: sortByOptions?.[0] || "Most Recent",
        }),
      );
    }
  };

  const renderDropdownHeader = (selected, options) => (
    <MenuItem disabled sx={{ minHeight: "1.6rem" }}>
      <Typography sx={{ fontWeight: "bold", fontSize: "0.7875rem" }}>
        {getDropdownHeaderText(selected, options)}
      </Typography>
    </MenuItem>
  );

  return (
    <Box sx={{ display: "flex", alignItems: "flex-end", gap: "0.234375rem", p: 1.5 }}>
      {comp === "promptLibrary" && (
        <FormControl sx={wrappingFormControlSx}>
          <Typography
            variant="body2"
            sx={fieldLabelSx}
          >
            Testing Type
          </Typography>
          <Select
            multiple
            value={testingType}
            onChange={(e) =>
              handleMultiChangeWithAll(
                e,
                testingType,
                "testingType",
                testingTypeOptions,
              )
            }
            input={<OutlinedInput sx={wrappingInputSx} />}
            renderValue={(selected) =>
              getDropdownDisplayText(selected, testingTypeOptions)
            }
            MenuProps={wrappingMenuProps}
            IconComponent={ExpandMoreIcon}
          >
            {renderDropdownHeader(testingType, testingTypeOptions)}

            <MenuItem
              key="All"
              value="All"
              sx={{ paddingY: 0, fontSize: "0.975rem" }}
            >
              <Checkbox
                checked={isAllSelected(testingType, testingTypeOptions)}
                size="small"
              />
              <ListItemText
                primary="All"
                primaryTypographyProps={{ fontSize: "0.975rem" }}
              />
            </MenuItem>

            {testingTypeOptions.map((name) => (
              <MenuItem key={name} value={name} sx={wrappingMenuItemSx}>
                <Checkbox
                  checked={testingType.includes(name)}
                  size="small"
                  sx={{ pt: 0.25 }}
                />
                <ListItemText
                  primary={name}
                  primaryTypographyProps={{
                    fontSize: "0.975rem",
                    ...wrapTextSx,
                  }}
                />
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      )}

      <FormControl sx={wrappingFormControlSx}>
        <Typography
          variant="body2"
          sx={fieldLabelSx}
        >
          Testing Phase
        </Typography>
        <Select
          multiple
          value={testingPhase}
          onChange={(e) =>
            handleMultiChangeWithAll(
              e,
              testingPhase,
              "testingPhase",
              testingPhaseOptions,
            )
          }
          input={<OutlinedInput sx={wrappingInputSx} />}
          renderValue={(selected) =>
            getDropdownDisplayText(selected, testingPhaseOptions)
          }
          MenuProps={wrappingMenuProps}
          IconComponent={ExpandMoreIcon}
        >
          {renderDropdownHeader(testingPhase, testingPhaseOptions)}

          <MenuItem
            key="All"
            value="All"
            sx={{ paddingY: 0, fontSize: "0.975rem" }}
          >
            <Checkbox
              checked={isAllSelected(testingPhase, testingPhaseOptions)}
              size="small"
            />
            <ListItemText
              primary="All"
              primaryTypographyProps={{ fontSize: "0.975rem" }}
            />
          </MenuItem>

          {testingPhaseOptions.map((name) => (
            <MenuItem key={name} value={name} sx={wrappingMenuItemSx}>
              <Checkbox
                checked={testingPhase.includes(name)}
                size="small"
                sx={{ pt: 0.25 }}
              />
              <ListItemText
                primary={name}
                primaryTypographyProps={{
                  fontSize: "0.975rem",
                  ...wrapTextSx,
                }}
              />
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      <FormControl sx={wrappingFormControlSx}>
        <Typography
          variant="body2"
          sx={fieldLabelSx}
        >
          Sort By
        </Typography>
        <Select
          value={sortBy}
          onChange={(e) => {
            if (comp === "promptLibrary") {
              dispatch(
                setFilterDetailsPrompts({
                  ...filterDetails,
                  sortBy: e.target.value,
                }),
              );
            } else if (comp === "playbook") {
              dispatch(
                setFilterDetailsPlaybook({
                  ...filterDetails,
                  sortBy: e.target.value,
                }),
              );
            } else if (comp === "testAgent") {
              dispatch(
                setFilterDetailsTestAgent({
                  ...filterDetails,
                  sortBy: e.target.value,
                }),
              );
            }
          }}
          input={<OutlinedInput sx={wrappingInputSx} />}
          MenuProps={wrappingMenuProps}
          IconComponent={ExpandMoreIcon}
        >
          {sortByOptions.map((option) => (
            <MenuItem key={option} value={option} sx={wrappingMenuItemSx}>
              {option}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      <Box sx={{ display: "flex", flexDirection: "column" }}>
        <Typography variant="body2" sx={{ ...fieldLabelSx, visibility: "hidden" }} aria-hidden>
          Clear
        </Typography>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            minHeight: "1.6rem",
          }}
        >
          <Button variant="text" onClick={handleClear} sx={clearButtonSx}>
            Clear
          </Button>
        </Box>
      </Box>
    </Box>
  );
}
