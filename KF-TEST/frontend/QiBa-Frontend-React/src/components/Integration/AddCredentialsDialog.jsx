import React, { useState, useEffect } from "react";

import {
    Box,
    Button,
    Checkbox,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    FormControlLabel,
    Grid,
    MenuItem,
    Select,
    TextField,
    Typography,
    InputAdornment,
    IconButton,
    Alert
} from "@mui/material";

import { testIntegrationConnection, saveIntegrationCredentials, updateIntegrationCredentials, getIntegrationCredentialById } from "./integrationService";
import { showAlert } from "../../common/AlertMessage";

import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import SecurityOutlinedIcon from "@mui/icons-material/SecurityOutlined";
import CloseIcon from "@mui/icons-material/Close";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";
import WifiTetheringIcon from "@mui/icons-material/WifiTethering";

export default function AddCredentialDialog({ open, onClose, editData, isFirstIntegration = false, }) {
    const [showToken, setShowToken] = useState(false);
    const [connectionVerified, setConnectionVerified] =
        useState(false);

    const [loading, setLoading] = useState(false);

    const [testingConnection, setTestingConnection] =
        useState(false);

    const [loadingDetails, setLoadingDetails] =
        useState(false);

    const [formData, setFormData] = useState({
        platform: "",
        isDefault: false,
        email: "",
        token: "",
        baseUrl: ""
    });

    const rowStyle = {
        display: "flex",
        alignItems: "center",
        marginBottom: "12px",
    };

    const labelStyle = {
        width: "32%",
        paddingRight: "20px",
    };

    const fieldStyle = {
        width: "68%",
    };

    useEffect(() => {
        if (
            open &&
            !editData &&
            isFirstIntegration
        ) {
            setFormData((prev) => ({
                ...prev,
                isDefault: true,
            }));
        }
    }, [open, editData, isFirstIntegration]);

    useEffect(() => {
        if (open && !editData) {
            setConnectionVerified(false);

            setFormData({
                platform: "",
                isDefault: isFirstIntegration,
                email: "",
                token: "",
                baseUrl: "",
            });
            setConnectionVerified(false);
        }
    }, [open, editData, isFirstIntegration]);

    useEffect(() => {
        setConnectionVerified(false);
        const fetchIntegrationDetails = async () => {
            if (!editData?.integrationCredentialId) {
                return;
            }

            try {
                setLoadingDetails(true);

                const response =
                    await getIntegrationCredentialById(
                        editData.integrationCredentialId
                    );

                const integration =
                    response?.integration || {};

                setFormData({
                    platform:
                        integration.integrationTool || "",

                    isDefault:
                        integration.isDefault || false,

                    email:
                        integration.userEmail || "",

                    token:
                        integration.personalAccessToken || "",

                    baseUrl:
                        integration.baseUrl || "",
                });
            } catch (error) {
                showAlert(
                    error?.message ||
                    "Failed to load integration details"
                );
            } finally {
                setLoadingDetails(false);
            }
        };

        if (open && editData) {
            fetchIntegrationDetails();
        }
    }, [open, editData]);

    const handleChange = (field, value) => {
        setConnectionVerified(false);

        setFormData((prev) => {
            const updated = {
                ...prev,
                [field]: value,
            };

            if (
                field === "platform" &&
                updated.isDefault &&
                value
            ) {
                const toolName =
                    value === "jira"
                        ? "Jira"
                        : value === "sharepoint"
                            ? "Sharepoint"
                            : "Azure DevOps";

                showAlert(
                    `Use${toolName} will be selected as the default value`,
                    "success"
                );
            }

            return updated;
        });
    };

    const validateForm = () => {
        if (!formData.platform) {
            showAlert("Please select an integration tool");
            return false;
        }

        if (!formData.email?.trim()) {
            showAlert("User Email is required");
            return false;
        }

        if (formData.platform !== "sharepoint" && !formData.token?.trim()) {
            showAlert("Personal Access Token is required");
            return false;
        }

        if (!formData.baseUrl?.trim()) {
            showAlert("Base URL is required");
            return false;
        }

        return true;
    };

    const getIntegrationToolName = (platform) => {
        if (platform === "jira") return "Jira";
        if (platform === "sharepoint") return "sharepoint";
        return "AzureDevops";
    };

    const buildPayload = () => {
        const isJira =
            formData.platform === "jira";
        const isSharepoint =
            formData.platform === "sharepoint";

        return {
            integrationTool: getIntegrationToolName(formData.platform),

            ...(isJira && {
                userEmail: formData.email,
            }),

            isDefault: formData.isDefault,

            ...(!isSharepoint && {
                personalAccessToken: formData.token,
            }),

            baseUrl: formData.baseUrl,
        };
    };

    const handleTestConnection = async () => {

        if (!validateForm()) {
            return;
        }
        try {

            setTestingConnection(true);

            const payload = buildPayload();

            const response =
                await testIntegrationConnection(
                    payload
                );

            console.log(response);

            setConnectionVerified(true);
            showAlert(response?.message || "Connection successful", "success");

        } catch (error) {
            setConnectionVerified(false);
            showAlert(error.response.data.message || "Connection failed");

        } finally {
            setTestingConnection(false);
        }
    };

    const handleSave = async () => {
        if (!validateForm()) {
            return;
        }

        try {
            setLoading(true);

            const payload = buildPayload();

            let response;

            if (editData) {
                response =
                    await updateIntegrationCredentials(
                        editData.integrationCredentialId,
                        buildPayload()
                    );

                showAlert(
                    response?.message ||
                    "Integration updated successfully",
                    "success"
                );
            } else {
                response =
                    await saveIntegrationCredentials(
                        payload
                    );

                showAlert(
                    response?.message ||
                    "Credentials saved successfully",
                    "success"
                );
            }

            console.log(response);

            onClose();
        } catch (error) {
            showAlert(
                error?.message ||
                (editData
                    ? "Failed to update integration"
                    : "Failed to save credentials")
            );
        } finally {
            setLoading(false);
        }
    };
    return (
        <Dialog
            open={open}
            onClose={onClose}
            fullWidth
            maxWidth="lg"
            PaperProps={{
                sx: {
                    borderRadius: "16px",
                    width: "950px",
                    maxWidth: "95vw",
                    overflow: "hidden",
                }
            }}
        >
            <DialogTitle
                sx={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontWeight: 600
                }}
            >
                {editData ? "Edit Integration" : "Add Credentials"}

                <IconButton onClick={onClose}>
                    <CloseIcon />
                </IconButton>
            </DialogTitle>

            <DialogContent
            // sx={{
            //     px: 2,
            //     py: 2,
            // }}
            >
                <Typography
                    variant="body2"
                    color="text.secondary"
                >
                    Add your credentials to enable
                    integration.
                </Typography>

                <Box
                    sx={{
                        border: "1px solid #E5E7EB",
                        p: 2,
                        mt: 1,
                    }}
                >
                    <Typography
                        sx={{
                            fontSize: "16px",
                            fontWeight: 600,
                            mb: 0.5
                        }}
                    >
                        Credential Details
                    </Typography>

                    <Typography
                        sx={{
                            color: "#6B7280",
                            fontSize: "13px",
                            mb: 2
                        }}
                    >
                        Enter your account information.
                    </Typography>

                    {/* Integration Tool */}
                    <Box sx={rowStyle}>
                        <Box sx={labelStyle}>
                            <Typography fontWeight={600}>
                                Integration tool
                            </Typography>

                            <Typography
                                sx={{
                                    fontSize: "12px",
                                    color: "#6B7280",
                                }}
                            >
                                Choose the platform you want to connect.
                            </Typography>
                        </Box>

                        <Box sx={fieldStyle}>
                            <Select
                                fullWidth
                                size="small"
                                displayEmpty
                                value={formData.platform}
                                disabled={!!editData}
                                onChange={(e) =>
                                    handleChange("platform", e.target.value)
                                }
                            >
                                <MenuItem value="">
                                    <em>Select Integration Tool</em>
                                </MenuItem>

                                <MenuItem value="jira">
                                    Jira
                                </MenuItem>

                                <MenuItem value="azure_devops">
                                    Azure DevOps
                                </MenuItem>

                                <MenuItem value="sharepoint">
                                    Sharepoint
                                </MenuItem>
                            </Select>
                        </Box>
                    </Box>

                    {/* Default */}
                    <Box sx={rowStyle}>
                        <Box sx={labelStyle}>
                            <Typography fontWeight={600}>
                                Use as default
                            </Typography>

                            <Typography
                                sx={{
                                    fontSize: "12px",
                                    color: "#6B7280",
                                }}
                            >
                                Use this connection as the default.
                            </Typography>
                        </Box>

                        <Box sx={fieldStyle}>
                            <FormControlLabel
                                control={
                                    <Checkbox
                                        checked={formData.isDefault}
                                        onChange={(e) => {
                                            const checked = e.target.checked;

                                            handleChange(
                                                "isDefault",
                                                checked
                                            );

                                            if (
                                                checked &&
                                                formData.platform
                                            ) {
                                                const toolName =
                                                    formData.platform === "jira"
                                                        ? "Jira"
                                                        : formData.platform === "sharepoint"
                                                            ? "Sharepoint"
                                                            : "Azure DevOps";

                                                showAlert(
                                                    `${toolName} is selected as the default connection`,
                                                    "success"
                                                );
                                            }
                                        }}
                                    />
                                }
                                label="Set as default"
                            />
                        </Box>
                    </Box>

                    {/* Email */}
                    <Box sx={rowStyle}>
                        <Box sx={labelStyle}>
                            <Typography fontWeight={600}>
                                User Email
                            </Typography>

                            <Typography
                                sx={{
                                    fontSize: "12px",
                                    color: "#6B7280",
                                }}
                            >
                                Email address associated with your account
                            </Typography>
                        </Box>

                        <Box sx={fieldStyle}>
                            <TextField
                                fullWidth
                                size="small"
                                name="integration-email"
                                autoComplete="new-email"
                                value={formData.email}
                                onChange={(e) =>
                                    handleChange("email", e.target.value)
                                }
                                inputProps={{
                                    autoComplete: "new-email",
                                }}
                            />
                        </Box>
                    </Box>

                    {/* Token */}
                    <Box sx={rowStyle}>
                        <Box sx={labelStyle}>
                            <Typography fontWeight={600}>
                                Personal Access Token
                                {formData.platform === "sharepoint" && (
                                    <Typography
                                        component="span"
                                        sx={{ fontSize: "12px", color: "#6B7280", fontWeight: 400, ml: 0.5 }}
                                    >
                                        (optional)
                                    </Typography>
                                )}
                            </Typography>

                            <Typography
                                sx={{
                                    fontSize: "12px",
                                    color: "#6B7280",
                                }}
                            >
                                Your API token with required permissions
                            </Typography>
                        </Box>

                        <Box sx={fieldStyle}>
                            <TextField
                                fullWidth
                                size="small"
                                type={showToken ? "text" : "password"}
                                name="integration-token"
                                autoComplete="new-password"
                                value={formData.token}
                                onChange={(e) =>
                                    handleChange("token", e.target.value)
                                }
                                inputProps={{
                                    autoComplete: "new-password",
                                }}
                                InputProps={{
                                    endAdornment: (
                                        <InputAdornment position="end">
                                            <IconButton
                                                size="small"
                                                onClick={() =>
                                                    setShowToken(!showToken)
                                                }
                                            >
                                                {showToken ? (
                                                    <VisibilityOffOutlinedIcon />
                                                ) : (
                                                    <VisibilityOutlinedIcon />
                                                )}
                                            </IconButton>
                                        </InputAdornment>
                                    ),
                                }}
                            />
                        </Box>
                    </Box>

                    {/* Base URL */}
                    <Box sx={rowStyle}>
                        <Box sx={labelStyle}>
                            <Typography fontWeight={600}>
                                Base URL
                            </Typography>

                            <Typography
                                sx={{
                                    fontSize: "12px",
                                    color: "#6B7280",
                                }}
                            >
                                Your base URL
                            </Typography>
                        </Box>

                        <Box sx={fieldStyle}>
                            <TextField
                                fullWidth
                                size="small"
                                placeholder="https://your-domain.atlassian.net"
                                value={formData.baseUrl}
                                onChange={(e) =>
                                    handleChange(
                                        "baseUrl",
                                        e.target.value
                                    )
                                }
                            />

                            <Typography
                                sx={{
                                    fontSize: "12px",
                                    color: "#6B7280",
                                    mt: 1,
                                }}
                            >
                                https://your-domain.atlassian.net (Jira) or
                                https://dev.azure.com/your-org (Azure DevOps) or
                                https://your-org.sharepoint.com/ (SharePoint)
                            </Typography>
                        </Box>
                    </Box>

                    {/* Security Banner */}

                    <Box
                        sx={{
                            mt: 4,
                            p: 2,
                            display: "flex",
                            alignItems: "center",
                            gap: 2,
                            backgroundColor: "#F8FBFF",
                            border: "1px solid #D6E4FF",
                            borderRadius: "6px",
                        }}
                    >
                        <SecurityOutlinedIcon
                            sx={{
                                color: "#2563EB",
                            }}
                        />

                        <Box>
                            <Typography
                                sx={{
                                    fontWeight: 600,
                                    fontSize: "14px",
                                }}
                            >
                                Your credentials are secure
                            </Typography>

                            <Typography
                                sx={{
                                    fontSize: "12px",
                                    color: "#6B7280",
                                }}
                            >
                                Credentials are encrypted and stored securely.
                                We never store your token in plain text.
                            </Typography>
                        </Box>
                    </Box>
                </Box>
            </DialogContent>

            <DialogActions
                sx={{
                    px: 3,
                    py: 2,
                    justifyContent: "flex-end",
                    gap: 1.5
                }}
            >
                <Button
                    variant="outlined"
                    onClick={onClose}
                    sx={{
                        textTransform: "none"
                    }}
                >
                    Cancel
                </Button>

                <Button
                    variant="outlined"
                    startIcon={<WifiTetheringIcon />}
                    onClick={handleTestConnection}
                    disabled={testingConnection}
                    sx={{
                        textTransform: "none"
                    }}
                >
                    {testingConnection
                        ? "Testing..."
                        : "Test Connection"}
                </Button>

                <Button
                    variant="contained"
                    startIcon={<SaveOutlinedIcon />}
                    onClick={handleSave}
                    disabled={
                        !connectionVerified || loading
                    }
                    sx={{
                        textTransform: "none"
                    }}
                >
                    {loading
                        ? (editData ? "Updating..." : "Saving...")
                        : (editData ? "Update Integration" : "Save Credentials")}
                </Button>
            </DialogActions>
        </Dialog>
    );
}