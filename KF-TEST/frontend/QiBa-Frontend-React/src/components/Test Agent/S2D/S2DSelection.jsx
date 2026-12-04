import React, { useState, useMemo, useEffect } from "react";
import {
  Box,
  TextField,
  Button,
  Paper,
  Typography,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
} from "@mui/material";

import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import getUserDataFromLocalStorage from "../../LocalStorage/localStorageService";
import {
  getJiraDetails,
  getAllJiraTableDetails,
  transformJiraRows,
  getPlatformDetails,
  getPlatformId,
} from "./s2dService";
import { useDispatch, useSelector } from "react-redux";
import {
  setDefaultPlatformValue,
  setJiraRows,
  setPlatformDropdown,
} from "./s2dSlice";
import CircularProgress from "@mui/material/CircularProgress";

export default function S2DSelection() {
  const { platformDropdown, defaultPlatformValue } = useSelector(
    (state) => state.s2d,
  );
  const [platform, setPlatform] = useState("");
  const [itemType, setItemType] = useState("");
  const [inputValue, setInputValue] = useState("");
  const [loading, setLoading] = useState(false);
  const dispatch = useDispatch();
  const emailId = useMemo(() => {
    return getUserDataFromLocalStorage()?.emailId;
  }, []);
  const [platformMap, setPlatformMap] = useState();

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);

      try {
        await Promise.allSettled([
          getAllJiraDetails(),
          getPlatformDropdownDetails(),
        ]);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  useEffect(() => setPlatform(defaultPlatformValue), [defaultPlatformValue]);

  const PLATFORM_NAME_OVERRIDES = {
    azure_devops: "azuredevops",
  };

  const getPayloadPlatformName = (platformValue) => {
    const key = platformValue?.toLowerCase().replace(/\s+/g, "_");
    return PLATFORM_NAME_OVERRIDES[key] || platformValue;
  };

  const handleProceed = async () => {
    const formattedType = itemType.split(" ")[0].toLowerCase();
    setLoading(true);
    const id = getPlatformId(platform, platformMap);
    const payloadPlatform = getPayloadPlatformName(platform);

    try {
      await handleCall({
        platform: payloadPlatform,
        id,
        formattedType,
        inputValue,
        emailId,
      });
    } finally {
      setLoading(false);
    }
  };

  // const handleProceed = async () => {
  //   const formattedType = itemType.split(" ")[0].toLowerCase();
  //   setLoading(true);
  //   const id = getPlatformId(platform, platformMap);

  //   try {
  //     await handleCall({ platform, id, formattedType, inputValue, emailId });
  //   } finally {
  //     setLoading(false);
  //   }
  // };

  const handleCall = async ({
    platform,
    id,
    formattedType,
    inputValue,
    emailId,
  }) => {
    try {
      await getJiraDetails({
        emailId: emailId,
        itemType: formattedType,
        itemId: inputValue,
        platformName: platform,
        toolId: id,
      });
      setInputValue("");
      setPlatform("");
      setItemType("");
      getAllJiraDetails();
    } catch (err) { }
  };

  const getAllJiraDetails = async () => {
    dispatch(setJiraRows(null));

    try {
      const allData = await getAllJiraTableDetails(emailId);
      const formattedData = transformJiraRows(allData);

      dispatch(setJiraRows(formattedData));
    } catch (error) {
      console.error("Error fetching Jira table details:", error);

      dispatch(setJiraRows([]));
    }
  };

  const getPlatformDropdownDetails = async () => {
    try {
      const allData = await getPlatformDetails(emailId);
      console.log(allData);
      setPlatformMap(allData?.platformMappings);
      dispatch(setPlatformDropdown(allData?.platforms || []));
      dispatch(setDefaultPlatformValue(allData?.defaultValue || ""));
    } catch (error) {
      console.error("Error fetching Jira table details:", error);

      dispatch(setPlatformDropdown([]));
      dispatch(setDefaultPlatformValue(null));
    }
  };

  return (
    <Paper
      elevation={0}
      sx={{
        pl: 1,
        pr: 1,
        pt: 0.5,
        pb: 0.5,
        backgroundColor: "background.paper",
        border: "1px solid #e5e7eb",
        borderRadius: 0,
      }}
    >
      <Typography
        variant="h5"
        sx={{
          mb: 0.5,
          fontWeight: 600,
          fontSize: "1rem",
          color: "text.primary",
        }}
      >
        Select Actions
      </Typography>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "0.8fr 1fr 2fr" },
          gap: 3,
          transform: "scaleY(0.9)",
          // transformOrigin: "bottom",
          alignItems: "end",
        }}
      >
        <Box>
          <Typography
            variant="caption"
            sx={{
              display: "block",
              mb: 1,
              color: "text.secondary",
              textTransform: "uppercase",
              fontWeight: 600,
              letterSpacing: 0.5,
            }}
          >
            Step 1
          </Typography>
          <FormControl fullWidth size="medium" required>
            <InputLabel id="platform-label">Tool Selection</InputLabel>
            <Select
              labelId="platform-label"
              id="platform-select"
              value={platform}
              label="Test Management Tool *"
              onChange={(e) => setPlatform(e.target.value)}
              sx={{
                backgroundColor: "#ffffff",
                "& .MuiOutlinedInput-notchedOutline": {
                  borderColor: "#e5e7eb",
                },
              }}
            >
              {platformDropdown && platformDropdown.length > 0 ? (
                platformDropdown.map((item) => (
                  <MenuItem key={item} value={item}>
                    {item}
                  </MenuItem>
                ))
              ) : (
                <MenuItem disabled>No options available</MenuItem>
              )}
            </Select>
          </FormControl>
        </Box>

        <Box>
          <Typography
            variant="caption"
            sx={{
              display: "block",
              mb: 1,
              color: "text.secondary",
              textTransform: "uppercase",
              fontWeight: 600,
              letterSpacing: 0.5,
            }}
          >
            Step 2
          </Typography>
          <FormControl fullWidth size="medium" required>
            <InputLabel id="item-type-label">Work Item Type</InputLabel>
            <Select
              labelId="item-type-label"
              id="item-type-select"
              value={itemType}
              label="Work Item Type *"
              onChange={(e) => setItemType(e.target.value)}
              sx={{
                backgroundColor: "#ffffff",
                "& .MuiOutlinedInput-notchedOutline": {
                  borderColor: "#e5e7eb",
                },
              }}
            >
              <MenuItem value="Epic">Epic</MenuItem>
              <MenuItem value="Feature">Feature</MenuItem>
              <MenuItem value="Story">Story</MenuItem>
            </Select>
          </FormControl>
        </Box>

        <Box>
          <Typography
            variant="caption"
            sx={{
              display: "block",
              mb: 1,
              color: "text.secondary",
              textTransform: "uppercase",
              fontWeight: 600,
              letterSpacing: 0.5,
            }}
          >
            Step 3
          </Typography>
          <Box sx={{ display: "flex", gap: 2 }}>
            <TextField
              required
              fullWidth
              label="Work Item ID "
              variant="outlined"
              size="medium"
              value={inputValue}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !loading &&
                  platform &&
                  itemType &&
                  inputValue?.trim()
                ) {
                  e.preventDefault();
                  handleProceed();
                }
              }}
              onChange={(e) => setInputValue(e.target.value)}
              sx={{
                backgroundColor: "#ffffff",
                "& .MuiOutlinedInput-root": {
                  "& fieldset": {
                    borderColor: "#e5e7eb",
                  },
                },
              }}
            />
            <Button
              variant="contained"
              size="large"
              disabled={
                loading || !platform || !itemType || !inputValue?.trim()
              }
              onClick={handleProceed}
              endIcon={!loading && <PlayArrowIcon />}
              sx={{
                minWidth: "140px",
                backgroundColor: "#7c3aed",
                textTransform: "none",
                fontSize: "1.1rem",
                fontWeight: 600,
                px: 3,
                boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
                "&:hover": {
                  backgroundColor: "#6b2bda",
                  boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
                },
              }}
            >
              {loading ? (
                <CircularProgress size={16} sx={{ color: "#fff" }} />
              ) : (
                "Proceed"
              )}
            </Button>
          </Box>
        </Box>
      </Box>
    </Paper>
  );
}
