import React, { useState, useRef, useEffect } from "react";
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  TextField,
  IconButton,
  Chip,
  Divider,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  CircularProgress,
} from "@mui/material";

import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import CloseIcon from "@mui/icons-material/Close";
import PlayArrowOutlinedIcon from "@mui/icons-material/PlayArrowOutlined";
import HourglassTopIcon from "@mui/icons-material/HourglassTop";
import BoltOutlinedIcon from "@mui/icons-material/BoltOutlined";
import PersonOutlineOutlinedIcon from "@mui/icons-material/PersonOutlineOutlined";
import LayersOutlinedIcon from "@mui/icons-material/LayersOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import { showAlert } from "../../../../common/AlertMessage";
import { uploadSaveTCReference, deleteCentralizedFile } from "../s2dService";

const MAX_SCREENSHOTS = 5;
const PURPLE = "#7c3aed";
const LIGHT_PURPLE = "#F5F3FF";
const BORDER = "#e2e8f0";
const MUTED = "#94a3b8";
const FONT_SX = {
  fontFamily: "'DM Sans', system-ui, sans-serif !important",
  "&, & *": {
    fontFamily: "'DM Sans', system-ui, sans-serif !important",
  },
};

const SCREENSHOT_EXTS = [
  ".jpg",
  ".jpeg",
  ".png",
  ".bmp",
  ".webp",
  ".tiff",
  ".tif",
  ".heic",
  ".heif",
];
const REFERENCE_EXTS = [".xlsx", ".xls", ".csv"];

const getExt = (filename) => "." + filename.split(".").pop().toLowerCase();
const isValidScreenshot = (file) => SCREENSHOT_EXTS.includes(getExt(file.name));
const isValidReferenceFile = (file) =>
  REFERENCE_EXTS.includes(getExt(file.name));

const STATUS_IDLE = { state: "idle", message: "" };
const STATUS_PENDING = (msg) => ({ state: "pending", message: msg });
const STATUS_SUCCESS = (msg) => ({ state: "success", message: msg });
const STATUS_ERROR = (msg) => ({ state: "error", message: msg });

const buildScreenshotEntriesFromApi = (screenshotsData) => {
  if (!Array.isArray(screenshotsData) || !screenshotsData.length) return [];
  return screenshotsData.map((f) => ({
    id: `server_${f.file_id}`,
    file: {
      name: f.file_name,
      size: Number(f.file_size ?? 0),
      type: f.mime_type ?? "",
    },
    status: STATUS_SUCCESS("Saved"),
    serverFileId: f.file_id,
    isPreloaded: true,
  }));
};

const buildReferenceFileFromApi = (referenceFileData) => {
  if (!Array.isArray(referenceFileData) || !referenceFileData.length)
    return null;
  const f = referenceFileData[0];
  return {
    file: {
      name: f.file_name,
      size: Number(f.file_size ?? 0),
      type: f.mime_type ?? "",
    },
    serverFileId: f.file_id,
    isPreloaded: true,
  };
};

const CardHeader = ({ icon, title, subtitle }) => (
  <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1.5, mb: 2 }}>
    <Box
      sx={{
        width: "2.25rem",
        height: "2.25rem",
        borderRadius: "0.5rem",
        bgcolor: "#f5f5f5",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "#7c3aed",
        flexShrink: 0,
      }}
    >
      {icon}
    </Box>
    <Box>
      <Typography variant="subtitle2" fontWeight={700} fontSize="1rem">
        {title}
      </Typography>
      <Typography
        variant="caption"
        color="text.secondary"
        lineHeight={1.4}
        fontSize="0.9125rem"
      >
        {subtitle}
      </Typography>
    </Box>
  </Box>
);

const TabSwitcher = ({ tabs, active, onSwitch, disabledTabs = [] }) => (
  <Box
    sx={{
      display: "flex",
      gap: 0.5,
      bgcolor: "#F3F4F6",
      borderRadius: "0.5rem",
      p: 0.5,
      mb: 2,
      width: "fit-content",
    }}
  >
    {tabs.map((t) => {
      const isDisabled = disabledTabs.includes(t.value);
      return (
        <Button
          key={t.value}
          size="small"
          disabled={isDisabled}
          onClick={() => !isDisabled && onSwitch(t.value)}
          sx={{
            borderRadius: "0.375rem",
            px: 2,
            py: 0.5,
            fontSize: "0.85rem",
            fontWeight: active === t.value ? 700 : 500,
            color: isDisabled
              ? "text.disabled"
              : active === t.value
                ? "#7c3aed"
                : "text.secondary",
            bgcolor: active === t.value ? "#fff" : "transparent",
            boxShadow: active === t.value ? 1 : "none",
            textTransform: "none",
            minWidth: 0,
            "&:hover": {
              bgcolor: active === t.value ? "#fff" : "#E9EAF0",
            },
            "&.Mui-disabled": {
              bgcolor: "transparent",
            },
          }}
        >
          {t.label}
        </Button>
      );
    })}
  </Box>
);

const UploadZone = ({ onClick, hint }) => (
  <Box
    onClick={onClick}
    sx={{
      border: "0.09375rem dashed",
      borderColor: "#D1D5DB",
      borderRadius: "0.5rem",
      p: 3,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: 0.75,
      cursor: "pointer",
      bgcolor: "#FAFAFA",
      transition: "0.2s",
      flex: 1,
      "&:hover": {
        borderColor: "#7c3aed",
        bgcolor: "#F5F3FF",
      },
    }}
  >
    <CloudUploadOutlinedIcon sx={{ color: "#9CA3AF", fontSize: "1.85rem" }} />
    <Typography fontSize="0.88125rem" fontWeight={600} color="text.secondary">
      Drag & drop or click to browse
    </Typography>
    <Typography fontSize="0.85rem" color="text.disabled">
      {hint}
    </Typography>
  </Box>
);

const FileRow = ({ name, onRemove, statusBadge }) => (
  <Box
    sx={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      px: 1.5,
      py: 0.75,
      borderRadius: "0.375rem",
      bgcolor: "#F5F3FF",
      border: "0.0625rem solid #EDE9FE",
      mb: 0.75,
    }}
  >
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1,
        overflow: "hidden",
        flex: 1,
      }}
    >
      <InsertDriveFileOutlinedIcon
        sx={{ fontSize: "0.975rem", color: "#7c3aed", flexShrink: 0 }}
      />
      <Typography
        fontSize="0.85rem"
        noWrap
        color="text.primary"
        fontWeight={500}
        sx={{ flex: 1 }}
      >
        {name}
      </Typography>
      {statusBadge}
    </Box>
    <IconButton
      size="small"
      onClick={onRemove}
      sx={{
        p: 0.25,
        color: "#9CA3AF",
        "&:hover": { color: "#EF4444" },
        ml: 0.5,
      }}
    >
      <CloseIcon sx={{ fontSize: "0.975rem" }} />
    </IconButton>
  </Box>
);

const StatusBadge = ({ status }) => {
  if (!status || status.state === "idle") return null;

  if (status.state === "pending") {
    return (
      <Box
        sx={{ display: "flex", alignItems: "center", gap: 0.5, flexShrink: 0 }}
      >
        <CircularProgress size={11} thickness={5} sx={{ color: "#7c3aed" }} />
        <Typography
          fontSize="0.7875rem"
          color="#7c3aed"
          fontWeight={500}
          noWrap
        >
          {status.message}
        </Typography>
      </Box>
    );
  }
  if (status.state === "success") {
    return (
      <Box
        sx={{ display: "flex", alignItems: "center", gap: 0.5, flexShrink: 0 }}
      >
        <CheckCircleOutlineIcon
          sx={{ fontSize: "0.9125rem", color: "#16a34a" }}
        />
        <Typography
          fontSize="0.7875rem"
          color="#16a34a"
          fontWeight={500}
          noWrap
        >
          {status.message}
        </Typography>
      </Box>
    );
  }
  if (status.state === "error") {
    return (
      <Box
        sx={{ display: "flex", alignItems: "center", gap: 0.5, flexShrink: 0 }}
      >
        <ErrorOutlineIcon sx={{ fontSize: "0.9125rem", color: "#DC2626" }} />
        <Typography
          fontSize="0.7875rem"
          color="#DC2626"
          fontWeight={500}
          noWrap
        >
          {status.message}
        </Typography>
      </Box>
    );
  }
  return null;
};

const StatusRow = ({ status }) => {
  if (!status || status.state === "idle") return null;

  const isPending = status.state === "pending";
  const isSuccess = status.state === "success";
  const isError = status.state === "error";

  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1,
        mt: 1,
        px: 1.5,
        py: 0.75,
        borderRadius: "0.375rem",
        bgcolor: isError ? "#FEF2F2" : "#F5F3FF",
        border: `0.0625rem solid ${isError ? "#FECACA" : "#EDE9FE"}`,
      }}
    >
      {isPending && (
        <CircularProgress
          size={13}
          thickness={5}
          sx={{ color: "#7c3aed", flexShrink: 0 }}
        />
      )}
      {isSuccess && (
        <CheckCircleOutlineIcon
          sx={{ fontSize: "0.975rem", color: "#16a34a", flexShrink: 0 }}
        />
      )}
      {isError && (
        <ErrorOutlineIcon
          sx={{ fontSize: "0.975rem", color: "#DC2626", flexShrink: 0 }}
        />
      )}
      <Typography
        fontSize="0.85rem"
        fontWeight={500}
        color={isError ? "#DC2626" : isSuccess ? "#16a34a" : "#7c3aed"}
      >
        {status.message}
      </Typography>
    </Box>
  );
};

const ValidationError = ({ message, onDismiss }) =>
  message ? (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        mt: 1,
        px: 1.5,
        py: 0.75,
        borderRadius: "0.375rem",
        bgcolor: "#FEF2F2",
        border: "0.0625rem solid #FECACA",
      }}
    >
      <Typography fontSize="0.85rem" fontWeight={500} color="#DC2626">
        {message}
      </Typography>
      <IconButton
        size="small"
        onClick={onDismiss}
        sx={{ p: 0.25, color: "#DC2626", ml: 1 }}
      >
        <CloseIcon sx={{ fontSize: "0.9125rem" }} />
      </IconButton>
    </Box>
  ) : null;

const StatPill = ({
  icon,
  label,
  selected,
  total,
  color,
  bgColor,
  borderColor,
}) => (
  <Box
    sx={{
      display: "flex",
      alignItems: "center",
      gap: 1,
      px: 1.5,
      py: 0.75,
      borderRadius: "0.5rem",
      bgcolor: bgColor,
      border: `0.0625rem solid ${borderColor}`,
      minWidth: 0,
    }}
  >
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color,
        flexShrink: 0,
      }}
    >
      {icon}
    </Box>
    <Box sx={{ minWidth: 0 }}>
      <Typography fontSize="0.9125rem" fontWeight={500} noWrap>
        {label}
      </Typography>
      <Box sx={{ display: "flex", alignItems: "baseline", gap: 0.5 }}>
        <Typography
          fontSize="0.9125rem"
          fontWeight={700}
          color={color}
          lineHeight={1.2}
        >
          {selected}
        </Typography>
        <Typography fontSize="0.85rem" color="text.disabled" lineHeight={1.2}>
          / {total}
        </Typography>
      </Box>
    </Box>
  </Box>
);

const TestCaseInput = ({
  storyId = "",
  storySerNo = "",
  response,
  run,
  reuseTcVal = true,
  selectedPlatformName = "",
  emailId,
}) => {
  const {
    pulseTotal = 0,
    pulseSelected = 0,
    userTotal = 0,
    userSelected = 0,
    screenshots: screenshotsData = [],
    testCaseReferenceFile = [],
  } = response;

  const hasPreloadedRefFile =
    Array.isArray(testCaseReferenceFile) && testCaseReferenceFile.length > 0;
  const initialReferenceType = hasPreloadedRefFile ? "file" : "story";

  const initialScreenshots = buildScreenshotEntriesFromApi(screenshotsData);

  const initialRefFileEntry = hasPreloadedRefFile
    ? buildReferenceFileFromApi(testCaseReferenceFile)
    : null;

  const [screenshots, setScreenshots] = useState(initialScreenshots);
  const [screenshotError, setScreenshotError] = useState("");
  const screenshotInputRef = useRef(null);

  const [reuseTc, setReuseTc] = useState(true);

  useEffect(() => {
    setReuseTc(reuseTcVal);
  }, [reuseTcVal]);

  const toggleReuseTc = () => setReuseTc((v) => !v);

  const [referenceType, setReferenceType] = useState(initialReferenceType);

  const [referenceStoryId, setReferenceStoryId] = useState("");

  const [referenceFileEntry, setReferenceFileEntry] =
    useState(initialRefFileEntry);

  const [referenceFileError, setReferenceFileError] = useState("");
  const referenceFileInputRef = useRef(null);

  const referenceFile = referenceFileEntry?.file ?? null;

  useEffect(() => {
    const nextHasRefFile =
      Array.isArray(testCaseReferenceFile) && testCaseReferenceFile.length > 0;
    setReferenceType(nextHasRefFile ? "file" : "story");
    setReferenceFileEntry(
      nextHasRefFile ? buildReferenceFileFromApi(testCaseReferenceFile) : null,
    );
    setScreenshots(buildScreenshotEntriesFromApi(screenshotsData));
  }, [screenshotsData, testCaseReferenceFile]);

  const [uploadStatus, setUploadStatus] = useState(
    initialRefFileEntry ? STATUS_SUCCESS("Uploaded") : STATUS_IDLE,
  );
  const [validateStatus, setValidateStatus] = useState(
    initialRefFileEntry ? STATUS_SUCCESS("Validated") : STATUS_IDLE,
  );
  const [deleteStatus, setDeleteStatus] = useState(STATUS_IDLE);

  const refFileApiPending =
    uploadStatus.state === "pending" || validateStatus.state === "pending";

  const refFileApiReady =
    uploadStatus.state === "success" && validateStatus.state === "success";

  const refFileApiError =
    (uploadStatus.state === "error" || validateStatus.state === "error") &&
    !refFileApiPending;

  const refFileCombinedStatus = (() => {
    if (
      uploadStatus.state === "pending" &&
      validateStatus.state === "pending"
    ) {
      return STATUS_PENDING("Uploading & validating…");
    }
    if (uploadStatus.state === "pending") {
      return STATUS_PENDING("Uploading…");
    }
    if (validateStatus.state === "pending") {
      return STATUS_PENDING("Validating…");
    }
    if (refFileApiError) {
      const errMsg =
        uploadStatus.state === "error"
          ? uploadStatus.message
          : validateStatus.message;
      return STATUS_ERROR(errMsg);
    }
    if (refFileApiReady) {
      return STATUS_SUCCESS("Upload & validation complete");
    }
    return STATUS_IDLE;
  })();

  const anyScreenshotPending = screenshots.some(
    (s) => s.status.state === "pending",
  );
  const anyScreenshotError = screenshots.some(
    (s) => s.status.state === "error",
  );

  const [switchDialogOpen, setSwitchDialogOpen] = useState(false);
  const pendingTabRef = useRef(null);

  const handleReferenceTypeSwitch = (type) => {
    if (type === referenceType) return;

    const hasStoryData =
      referenceType === "story" && referenceStoryId.trim().length > 0;
    const hasFileData = referenceType === "file" && referenceFile !== null;

    if (hasStoryData || hasFileData) {
      pendingTabRef.current = type;
      setSwitchDialogOpen(true);
    } else {
      commitTabSwitch(type);
    }
  };

  const commitTabSwitch = (type) => {
    setReferenceType(type);
    setReferenceFileError("");
    setUploadStatus(STATUS_IDLE);
    setValidateStatus(STATUS_IDLE);
    if (type === "story") {
      setReferenceFileEntry(null);
    }
    if (type === "file") {
      setReferenceStoryId("");
    }
  };

  const handleSwitchConfirm = async () => {
    setSwitchDialogOpen(false);
    const targetTab = pendingTabRef.current;
    if (!targetTab) return;

    const entryToDelete =
      referenceType === "file" && targetTab === "story"
        ? referenceFileEntry
        : null;

    const wasOnFileSideWithData =
      referenceType === "file" && entryToDelete !== null;

    pendingTabRef.current = null;

    if (wasOnFileSideWithData) {
      const uploadHadFailed = refFileApiError;

      // Local-only file (upload already failed) — safe to clear without API
      if (uploadHadFailed || !entryToDelete.serverFileId) {
        commitTabSwitch(targetTab);
        return;
      }

      setDeleteStatus(STATUS_PENDING("Deleting…"));
      try {
        const success = await deleteCentralizedFile(
          entryToDelete.serverFileId ?? null,
        );
        setDeleteStatus(STATUS_IDLE);
        if (success) {
          commitTabSwitch(targetTab);
          showAlert("File deleted", "success");
        } else {
          showAlert("Delete failed");
        }
      } catch {
        setDeleteStatus(STATUS_IDLE);
        showAlert("Delete failed");
      }
      return;
    }

    commitTabSwitch(targetTab);
  };

  const handleSwitchCancel = () => {
    setSwitchDialogOpen(false);
    pendingTabRef.current = null;
  };

  const handleReferenceFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!isValidReferenceFile(file)) {
      setReferenceFileError(
        `Invalid file type: ${file.name}. Allowed: ${REFERENCE_EXTS.join(", ")}`,
      );
      e.target.value = "";
      return;
    }

    setReferenceFileError("");
    e.target.value = "";

    // Don't show the file in UI until upload API succeeds
    setUploadStatus(STATUS_PENDING("Uploading…"));
    setValidateStatus(STATUS_PENDING("Validating…"));

    try {
      const data = await uploadSaveTCReference({
        file,
        file_foreign_id: storySerNo,
        file_foreign_type: "s2d_v2_test_case_reference_file",
        created_by: emailId,
      });

      if (data?.success) {
        setReferenceFileEntry({
          file,
          isPreloaded: false,
          serverFileId: data?.file_id ?? null,
        });
        setUploadStatus(STATUS_SUCCESS("Uploaded"));
        setValidateStatus(STATUS_SUCCESS("Validated"));
      } else {
        const errorMsg =
          data?.details || "Reference file upload failed. Please try again.";

        setReferenceFileEntry(null);
        setUploadStatus(STATUS_IDLE);
        setValidateStatus(STATUS_IDLE);
        setReferenceFileError(errorMsg);
        showAlert(errorMsg);
      }
    } catch (error) {
      const serverMsg = error?.response?.data?.error;

      setReferenceFileEntry(null);
      setUploadStatus(STATUS_IDLE);
      setValidateStatus(STATUS_IDLE);

      const errorMsg =
        serverMsg || "Reference file upload failed. Please try again.";
      setReferenceFileError(errorMsg);
      showAlert(errorMsg);
    }
  };
  const removeReferenceFile = async () => {
    const entry = referenceFileEntry;
    if (!entry) return;

    // Never persisted on server — clear locally only
    if (!entry.serverFileId || refFileApiError) {
      setReferenceFileEntry(null);
      setReferenceFileError("");
      setUploadStatus(STATUS_IDLE);
      setValidateStatus(STATUS_IDLE);
      return;
    }

    setDeleteStatus(STATUS_PENDING("Deleting…"));
    try {
      const success = await deleteCentralizedFile(entry.serverFileId);
      setDeleteStatus(STATUS_IDLE);
      if (success) {
        setReferenceFileEntry(null);
        setReferenceFileError("");
        setUploadStatus(STATUS_IDLE);
        setValidateStatus(STATUS_IDLE);
        showAlert("File deleted", "success");
      } else {
        showAlert("Delete failed");
      }
    } catch {
      setDeleteStatus(STATUS_IDLE);
      showAlert("Delete failed");
    }
  };

  const handleScreenshotUpload = async (e) => {
    const files = Array.from(e.target.files || []);

    const invalid = files.filter((f) => !isValidScreenshot(f));
    if (invalid.length > 0) {
      setScreenshotError(
        `Invalid file type${invalid.length > 1 ? "s" : ""}: ${invalid.map((f) => f.name).join(", ")}. Allowed: ${SCREENSHOT_EXTS.join(", ")}`,
      );
      e.target.value = "";
      return;
    }

    const existingNames = new Set(screenshots.map((s) => s.file.name));
    const duplicates = files.filter((f) => existingNames.has(f.name));
    if (duplicates.length > 0) {
      setScreenshotError(
        `Already added: ${duplicates.map((f) => f.name).join(", ")}`,
      );
      e.target.value = "";
      return;
    }

    setScreenshotError("");
    e.target.value = "";

    const remaining = MAX_SCREENSHOTS - screenshots.length;
    const toAdd = files.slice(0, remaining);

    const pendingEntries = toAdd.map((f) => ({
      id: `${Date.now()}_${Math.random()}`,
      file: f,
      status: STATUS_PENDING("Saving…"),
      isPreloaded: false,
    }));

    // Show pending rows while uploading; remove any that fail
    setScreenshots((prev) => [...prev, ...pendingEntries]);

    const failedNames = [];

    await Promise.allSettled(
      pendingEntries.map(async ({ id, file }) => {
        try {
          const data = await uploadSaveTCReference({
            file,
            file_foreign_id: storySerNo,
            file_foreign_type: "s2d_v2_test_case_screenshot_file",
            created_by: emailId,
          });

          if (data?.success) {
            setScreenshots((prev) =>
              prev.map((entry) =>
                entry.id === id
                  ? {
                      ...entry,
                      status: STATUS_SUCCESS("Saved"),
                      serverFileId: data?.file_id ?? null,
                    }
                  : entry,
              ),
            );
          } else {
            const detailMsg = data?.details || null;
            failedNames.push(file.name);
            // Upload failed — do not keep file in UI
            setScreenshots((prev) => prev.filter((entry) => entry.id !== id));
            if (detailMsg) showAlert(detailMsg);
          }
        } catch (error) {
          failedNames.push(file.name);
          setScreenshots((prev) => prev.filter((entry) => entry.id !== id));
        }
      }),
    );

    if (failedNames.length > 0) {
      const errorMsg =
        failedNames.length === 1
          ? `Failed to save "${failedNames[0]}". Please try again.`
          : `Failed to save: ${failedNames.join(", ")}. Please try again.`;
      setScreenshotError(errorMsg);
      showAlert(errorMsg);
    }
  };

  const removeScreenshot = async (index) => {
    const entry = screenshots[index];
    if (!entry) return;

    // Never persisted on server — clear locally only
    if (!entry.serverFileId || entry.status.state === "error") {
      setScreenshots((prev) => prev.filter((e) => e.id !== entry.id));
      return;
    }

    setDeleteStatus(STATUS_PENDING("Deleting…"));
    try {
      const success = await deleteCentralizedFile(entry.serverFileId);
      setDeleteStatus(STATUS_IDLE);
      if (success) {
        setScreenshots((prev) => prev.filter((e) => e.id !== entry.id));
        showAlert("Deleted", "success");
      } else {
        showAlert("Delete failed");
      }
    } catch {
      setDeleteStatus(STATUS_IDLE);
      showAlert("Delete failed");
    }
  };

  const [generating, setGenerating] = useState(false);

  const handleGenerate = () => {
    const payload = {
      storyId,
      screenshots: screenshots.map((s) => s.file),
      referenceType,
      referenceStoryId: referenceType === "story" ? referenceStoryId : null,
      referenceFile: referenceType === "file" ? referenceFile : null,
      reuseTc,
    };

    run("initiate", 3, {
      reuse_test_case_flag: reuseTc,
      ref_test_case_id: referenceStoryId,
    });
  };

  const totalSelected = pulseSelected + userSelected;
  const totalAll = pulseTotal + userTotal;
  const noSelection = totalSelected === 0;

  const generateDisabled =
    noSelection ||
    generating ||
    refFileApiPending ||
    anyScreenshotPending ||
    deleteStatus.state === "pending" ||
    refFileApiError ||
    anyScreenshotError;

  const switchingFromLabel =
    referenceType === "story" ? "Test Case ID" : "Reference File";
  const switchingToLabel =
    referenceType === "story" ? "Reference File" : "Test Case ID";

  return (
    <Box sx={{ ...FONT_SX, pb: 0 }}>
      <Dialog
        open={switchDialogOpen}
        onClose={handleSwitchCancel}
        PaperProps={{
          sx: {
            borderRadius: "0.75rem",
            minWidth: 360,
            fontFamily: "'DM Sans', system-ui, sans-serif",
          },
        }}
      >
        <DialogTitle sx={{ fontWeight: 700, fontSize: "1.1rem", pb: 1 }}>
          Discard {switchingFromLabel} data?
        </DialogTitle>
        <DialogContent sx={{ pt: 0 }}>
          <DialogContentText
            sx={{ fontSize: "0.9125rem", color: "text.secondary" }}
          >
            Switching to <strong>{switchingToLabel}</strong> will erase the data
            you've entered in <strong>{switchingFromLabel}</strong>. Do you want
            to proceed?
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
          <Button
            onClick={handleSwitchCancel}
            size="small"
            sx={{
              textTransform: "none",
              fontSize: "0.9125rem",
              fontWeight: 600,
              color: "text.secondary",
              borderRadius: "0.375rem",
            }}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSwitchConfirm}
            size="small"
            variant="contained"
            sx={{
              textTransform: "none",
              fontSize: "0.9125rem",
              fontWeight: 700,
              borderRadius: "0.375rem",
              bgcolor: "#7c3aed",
              "&:hover": { bgcolor: "#6b2bda" },
            }}
          >
            Yes, Switch
          </Button>
        </DialogActions>
      </Dialog>

      <Card
        sx={{
          borderRadius: "0.75rem",
          boxShadow: 1,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          flex: 1,
          mb: 1,
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1.5,
            px: 0.5,
            pb: 1.5,
            flexWrap: "wrap",
            mt: 1.5,
            ml: 1.5,
          }}
        >
          <StatPill
            icon={<BoltOutlinedIcon sx={{ fontSize: "1.1rem" }} />}
            label="Pulse Test Ideas"
            selected={pulseSelected}
            total={pulseTotal}
            color="#7c3aed"
            bgColor="#F5F3FF"
            borderColor="#EDE9FE"
          />
          <Divider
            orientation="vertical"
            flexItem
            sx={{ borderColor: "divider", my: 0.5 }}
          />
          <StatPill
            icon={<PersonOutlineOutlinedIcon sx={{ fontSize: "1.1rem" }} />}
            label="User Test Ideas"
            selected={userSelected}
            total={userTotal}
            color="#7c3aed"
            bgColor="#F5F3FF"
            borderColor="#EDE9FE"
          />
          <Divider
            orientation="vertical"
            flexItem
            sx={{ borderColor: "divider", my: 0.5 }}
          />
          <StatPill
            icon={<LayersOutlinedIcon sx={{ fontSize: "1.1rem" }} />}
            label="Total Test Ideas"
            selected={totalSelected}
            total={totalAll}
            color="#7c3aed"
            bgColor="#F5F3FF"
            borderColor="#EDE9FE"
          />
        </Box>

        <CardContent
          sx={{
            p: 2.5,
            "&:last-child": { pb: 2.5 },
            display: "flex",
            flexDirection: "column",
            gap: 0,
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            scrollbarWidth: "none",
            msOverflowStyle: "none",
            "&::-webkit-scrollbar": { display: "none" },
          }}
        >
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "1fr auto 1fr",
              gap: 0,
              alignItems: "stretch",
            }}
          >
            <Box sx={{ pr: 2.5, display: "flex", flexDirection: "column" }}>
              <CardHeader
                icon={<ImageOutlinedIcon sx={{ fontSize: "1.35rem" }} />}
                title="Screenshots / Figma URL"
                subtitle="Upload screenshots or provide a Figma design URL"
              />

              <TabSwitcher
                tabs={[
                  { value: "screenshots", label: "Screenshots" },
                  { value: "figma", label: "Figma URL" },
                ]}
                active="screenshots"
                onSwitch={() => {}}
                disabledTabs={["figma"]}
              />

              <Box sx={{ flex: 1, display: "flex", flexDirection: "column" }}>
                <input
                  ref={screenshotInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.bmp,.webp,.tiff,.tif,.heic,.heif"
                  multiple
                  hidden
                  onChange={handleScreenshotUpload}
                />

                {screenshots.length === 0 ? (
                  <UploadZone
                    onClick={() => screenshotInputRef.current?.click()}
                    hint="Supports .jpg, .jpeg, .png, .bmp, .webp, .tiff, .heic, .heif · Max 5 files"
                  />
                ) : (
                  <Box sx={{ display: "flex", flexDirection: "column" }}>
                    {screenshots.length < MAX_SCREENSHOTS && (
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => screenshotInputRef.current?.click()}
                        sx={{
                          mb: 1.5,
                          alignSelf: "flex-start",
                          borderRadius: "0.375rem",
                          borderColor: "#7c3aed",
                          color: "#7c3aed",
                          fontSize: "0.85rem",
                          fontWeight: 600,
                          textTransform: "none",
                          "&:hover": {
                            borderColor: "#6b2bda",
                            bgcolor: "#F5F3FF",
                          },
                        }}
                      >
                        + Add More
                      </Button>
                    )}

                    {screenshots.map((item, index) => (
                      <FileRow
                        key={item.id}
                        name={item.file.name}
                        onRemove={() => removeScreenshot(index)}
                        statusBadge={<StatusBadge status={item.status} />}
                      />
                    ))}

                    <Box
                      sx={{
                        mt: 1.5,
                        display: "flex",
                        justifyContent: "flex-end",
                      }}
                    >
                      <Chip
                        label={`${screenshots.length} / ${MAX_SCREENSHOTS} uploaded`}
                        size="small"
                        sx={{
                          fontSize: "0.85rem",
                          bgcolor: "#F5F3FF",
                          color: "#7c3aed",
                          fontWeight: 600,
                          border: "0.0625rem solid #EDE9FE",
                        }}
                      />
                    </Box>
                  </Box>
                )}

                <ValidationError
                  message={screenshotError}
                  onDismiss={() => setScreenshotError("")}
                />
              </Box>

              <Box sx={{ mt: 1.5 }}>
                <Typography
                  fontSize="0.85rem"
                  color="text.disabled"
                  sx={{
                    bgcolor: "#F9FAFB",
                    border: "0.0625rem solid #E5E7EB",
                    borderRadius: "0.375rem",
                    px: 1.5,
                    py: 0.5,
                    display: "inline-block",
                  }}
                >
                  Figma integration is coming soon
                </Typography>
              </Box>
            </Box>

            <Divider
              orientation="vertical"
              flexItem
              sx={{ mx: 1.5, borderColor: "divider", alignSelf: "stretch" }}
            />

            <Box sx={{ pl: 2.5, display: "flex", flexDirection: "column" }}>
              <CardHeader
                icon={<DescriptionOutlinedIcon sx={{ fontSize: "1.35rem" }} />}
                title="Reference Content"
                subtitle={`Provide a ${selectedPlatformName == "JiraAtlassian" ? "Jira" : selectedPlatformName == "AzureDevOps" ? "Azure" : selectedPlatformName} Test Case ID or upload a reference document`}
              />

              <TabSwitcher
                tabs={[
                  {
                    value: "story",
                    label: `${
                      selectedPlatformName === "JiraAtlassian"
                        ? "Jira"
                        : selectedPlatformName === "AzureDevOps"
                          ? "Azure"
                          : selectedPlatformName
                    } Test Case ID`,
                  },
                  { value: "file", label: "Reference File" },
                ]}
                active={referenceType}
                onSwitch={handleReferenceTypeSwitch}
              />

              <Box sx={{ flex: 1, display: "flex", flexDirection: "column" }}>
                {referenceType === "story" && (
                  <Box
                    sx={{ display: "flex", flexDirection: "column", gap: 1 }}
                  >
                    <TextField
                      fullWidth
                      size="small"
                      placeholder="e.g. SPECT-399"
                      value={referenceStoryId}
                      onChange={(e) => setReferenceStoryId(e.target.value)}
                      sx={{
                        "& .MuiOutlinedInput-root": {
                          borderRadius: "0.5rem",
                          fontSize: "0.9125rem",
                          "&.Mui-focused fieldset": { borderColor: "#7c3aed" },
                        },
                      }}
                    />
                    <Typography fontSize="0.85rem" color="text.disabled">
                      Switching to "Reference File" will clear this field.
                    </Typography>
                  </Box>
                )}

                {referenceType === "file" && (
                  <>
                    <input
                      ref={referenceFileInputRef}
                      type="file"
                      accept=".xlsx,.xls,.xlsm,.xlsb,.csv,.docs,.txt,.feature"
                      hidden
                      onChange={handleReferenceFileUpload}
                    />

                    {!referenceFile ? (
                      <Box>
                        <UploadZone
                          onClick={() =>
                            !refFileApiPending &&
                            referenceFileInputRef.current?.click()
                          }
                          hint="Supports .xlsx, .xls, .csv "
                        />
                        {refFileApiPending && (
                          <StatusRow status={refFileCombinedStatus} />
                        )}
                      </Box>
                    ) : (
                      <Box>
                        <Box
                          sx={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            p: 1.5,
                            borderRadius: "0.5rem",
                            border: "0.0625rem solid #EDE9FE",
                            bgcolor: "#F5F3FF",
                          }}
                        >
                          <Box
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 1.5,
                              overflow: "hidden",
                            }}
                          >
                            <InsertDriveFileOutlinedIcon
                              sx={{
                                color: "#7c3aed",
                                fontSize: "1.475rem",
                                flexShrink: 0,
                              }}
                            />
                            <Box sx={{ overflow: "hidden" }}>
                              <Typography
                                fontSize="0.9125rem"
                                fontWeight={600}
                                noWrap
                              >
                                {referenceFile.name}
                              </Typography>
                              {referenceFile.size > 0 && (
                                <Typography
                                  fontSize="0.85rem"
                                  color="text.secondary"
                                >
                                  {(referenceFile.size / 1024 / 1024).toFixed(
                                    2,
                                  )}{" "}
                                  MB
                                </Typography>
                              )}
                            </Box>
                          </Box>
                          <IconButton
                            size="small"
                            onClick={removeReferenceFile}
                            sx={{
                              color: "#9CA3AF",
                              "&:hover": { color: "#EF4444" },
                            }}
                          >
                            <CloseIcon sx={{ fontSize: "1.35rem" }} />
                          </IconButton>
                        </Box>

                        <StatusRow status={refFileCombinedStatus} />
                      </Box>
                    )}

                    <ValidationError
                      message={referenceFileError}
                      onDismiss={() => setReferenceFileError("")}
                    />

                    <Typography
                      fontSize="0.85rem"
                      color="text.disabled"
                      sx={{ mt: 1 }}
                    >
                      Switching to{" "}
                      {selectedPlatformName === "JiraAtlassian"
                        ? " JIRA "
                        : selectedPlatformName === "AzureDevOps"
                          ? " Azure "
                          : ` ${selectedPlatformName} `}
                      Test Case ID will remove this file.
                    </Typography>
                  </>
                )}
              </Box>
            </Box>
          </Box>
        </CardContent>

        <Box
          sx={{
            gap: 1.5,
            px: 0.5,
            pb: 1.5,
            flexWrap: "wrap",
            mt: 0.5,
            ml: 2,
          }}
        >
          <Box display="flex" gap={2} flexWrap="wrap">
            {[
              {
                label: "Reuse Test Cases",
                value: reuseTc,
                onToggle: toggleReuseTc,
              },
            ].map(({ label, value, onToggle }) => (
              <Box
                key={label}
                onClick={onToggle}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1,
                  px: 2.5,
                  py: 1.5,
                  borderRadius: "0.5rem",
                  cursor: "pointer",
                  border: "0.09375rem solid",
                  borderColor: value ? PURPLE : BORDER,
                  bgcolor: value ? LIGHT_PURPLE : "background.paper",
                  transition: "all 0.18s",
                  "&:hover": { borderColor: PURPLE },
                }}
              >
                <Typography
                  fontSize="0.85rem"
                  fontWeight={600}
                  color={value ? PURPLE : "text.primary"}
                >
                  {label}
                </Typography>
                <Chip
                  label="✓"
                  size="small"
                  sx={{
                    ml: "auto",
                    height: "1.25rem",
                    fontSize: "0.6rem",
                    visibility: value ? "visible" : "hidden",
                  }}
                />
              </Box>
            ))}
          </Box>
        </Box>
      </Card>

      <Box
        sx={{
          position: "sticky",
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 10,
          px: 2,
          py: 1.5,
          bgcolor: "background.paper",
          boxShadow: "0 -0.25rem 1rem rgba(124,58,237,0.08)",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          gap: 0.5,
        }}
      >
        <Button
          variant="contained"
          disabled={generateDisabled}
          onClick={handleGenerate}
          sx={{
            backgroundColor: "#7c3aed",
            borderRadius: "0.5rem",
            px: 3,
            py: 1,
            fontWeight: 700,
            fontSize: "0.94375rem",
            textTransform: "none",
            boxShadow: noSelection
              ? "none"
              : "0 0.125rem 0.5rem rgba(124,58,237,0.25)",
            "&:hover": { backgroundColor: "#6b2bda" },
            "&.Mui-disabled": {
              bgcolor: noSelection ? "#d1d5db" : "#C4B5FD",
              color: noSelection ? "#6b7280" : "#fff",
            },
          }}
        >
          <Box display="flex" alignItems="center" gap={1}>
            {generating ? (
              <>
                <HourglassTopIcon sx={{ fontSize: "1.1rem" }} />
                Generating…
              </>
            ) : refFileApiPending || anyScreenshotPending ? (
              <>
                <CircularProgress
                  size={14}
                  thickness={5}
                  sx={{ color: noSelection ? "#6b7280" : "#fff" }}
                />
                Processing…
              </>
            ) : deleteStatus.state === "pending" ? (
              <>
                <CircularProgress
                  size={14}
                  thickness={5}
                  sx={{ color: noSelection ? "#6b7280" : "#fff" }}
                />
                Deleting…
              </>
            ) : (
              <>
                <PlayArrowOutlinedIcon sx={{ fontSize: "1.1rem" }} />
                Generate Test Cases
              </>
            )}
          </Box>
        </Button>
        {noSelection && (
          <Typography
            sx={{
              fontSize: "0.75rem",
              color: "#6b7280",
              fontFamily: "'DM Sans', system-ui, sans-serif",
            }}
          >
            Please select test ideas to proceed
          </Typography>
        )}
      </Box>
    </Box>
  );
};

export default TestCaseInput;
