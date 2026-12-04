import React, { useEffect, useState } from "react";

import {
    Box,
    Button,
    Chip,
    IconButton,
    Menu,
    MenuItem,
    Paper,
    Select,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Typography,
    InputAdornment,
} from "@mui/material";

import SearchIcon from "@mui/icons-material/Search";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import Tooltip from "@mui/material/Tooltip";
import AddIcon from "@mui/icons-material/Add";
import DeleteUserModal from "../User Management/DeleteUserModal";

import AddCredentialDialog from "./AddCredentialsDialog";

import { getIntegrations, deleteIntegrationCredentials } from "./integrationService";

export default function Integration() {
    const [integrations, setIntegrations] = useState([]);
    const [filteredData, setFilteredData] = useState([]);
    const [searchText, setSearchText] = useState("");
    const [platformFilter, setPlatformFilter] = useState("all");

    const [anchorEl, setAnchorEl] = useState(null);
    const [selectedRow, setSelectedRow] = useState(null);

    const [openCredentialDialog, setOpenCredentialDialog] = useState(false);

    const [editData, setEditData] = useState(null);
    const [deleteModalOpen, setDeleteModalOpen] =
        useState(false);

    const [selectedIntegration, setSelectedIntegration] =
        useState(null);

    useEffect(() => {
        fetchIntegrations();
    }, []);

    useEffect(() => {
        filterData();
    }, [searchText, platformFilter, integrations]);

    const integrationsList = integrations?.integrations || [];

    const hasJira = integrationsList.some(
        (item) =>
            item.integrationTool?.toLowerCase() === "jira"
    );

    const hasAzureDevops = integrationsList.some(
        (item) =>
            item.integrationTool?.toLowerCase() ===
            "azure_devops"
    );

    const hasSharepoint = integrationsList.some(
    (item) =>
        item.integrationTool?.toLowerCase() === "sharepoint"
);

    const canAddMoreIntegrations =
        !(hasJira && hasAzureDevops && hasSharepoint);

    const fetchIntegrations = async () => {
        try {
            const response = await getIntegrations();

            const data = response?.data || response || [];

            setIntegrations(data);
            setFilteredData(data);
        } catch (error) {
            console.error(error);
        }
    };

    const filterData = () => {
        let data = [...(integrations?.integrations || [])];

        if (searchText) {
            data = data.filter(
                (item) =>
                    item.integrationTool
                        ?.toLowerCase()
                        .includes(searchText.toLowerCase()) ||
                    item.userEmail
                        ?.toLowerCase()
                        .includes(searchText.toLowerCase()) ||
                    item.baseUrl
                        ?.toLowerCase()
                        .includes(searchText.toLowerCase())
            );
        }

        if (platformFilter !== "all") {
            data = data.filter(
                (item) =>
                    item.integrationTool?.toLowerCase() ===
                    platformFilter.toLowerCase()
            );
        }

        setFilteredData(data);
    };

    const handleEdit = (row) => {
        setEditData(row);

        setOpenCredentialDialog(true);
    };

    const handleMenuOpen = (event, row) => {
        setAnchorEl(event.currentTarget);
        setSelectedRow(row);
    };

    const handleMenuClose = () => {
        setAnchorEl(null);
        setSelectedRow(null);
    };

    const handleDeleteIntegration = async () => {
        const response =
            await deleteIntegrationCredentials(
                selectedIntegration.integrationCredentialId
            );

        setDeleteModalOpen(false);
        setSelectedIntegration(null);

        await fetchIntegrations();

        return response;
    };

    return (
        <Box p={3}>
            {/* Header */}

            <Box
                display="flex"
                justifyContent="space-between"
                alignItems="center"
                mb={3}
            >
                <Box>
                    <Typography
                        variant="h5"
                        fontWeight={600}
                    >
                        Integrations
                    </Typography>

                    <Typography
                        variant="body2"
                        color="text.secondary"
                    >
                        Manage your credentials and
                        connections.
                    </Typography>
                </Box>

                {canAddMoreIntegrations && (
                    <Button
                        variant="contained"
                        startIcon={<AddIcon />}
                        onClick={() => {
                            setEditData(null);
                            setOpenCredentialDialog(true);
                        }}
                        sx={{
                            textTransform: "none",
                            borderRadius: "8px",
                        }}
                    >
                        Add Credentials
                    </Button>
                )}
            </Box>


            <Box
                display="flex"
                justifyContent="space-between"
                alignItems="center"
                mb={2}
            >
                <TextField
                    placeholder="Search integrations..."
                    size="small"
                    value={searchText}
                    onChange={(e) =>
                        setSearchText(e.target.value)
                    }
                    sx={{
                        width: 320,
                    }}
                    InputProps={{
                        startAdornment: (
                            <InputAdornment position="start">
                                <SearchIcon fontSize="small" />
                            </InputAdornment>
                        ),
                    }}
                />

                <Select
                    native
                    value={platformFilter}
                    onChange={(e) =>
                        setPlatformFilter(e.target.value)
                    }
                    size="small"
                    sx={{
                        width: 180,
                    }}
                >
                    <option value="all">
                        All Integrations
                    </option>
                    <option value="jira">Jira</option>
                    <option value="azure_devops">
                        Azure DevOps
                    </option>
                    <option value="sharepoint">Sharepoint</option>
                </Select>
            </Box>

            {/* Table */}

            <TableContainer
                component={Paper}
                elevation={0}
                sx={{
                    border: "1px solid #E5E7EB",
                    borderRadius: "10px",
                }}
            >
                <Table>
                    <TableHead>
                        <TableRow>
                            {/* <TableCell>
                                <strong>
                                    Integration Name
                                </strong>
                            </TableCell> */}
                            <TableCell>
                                <strong>Platform</strong>
                            </TableCell>
                            <TableCell>
                                <strong>Base URL</strong>
                            </TableCell>
                            <TableCell>
                                <strong>Default</strong>
                            </TableCell>
                            <TableCell>
                                <strong>Created At</strong>
                            </TableCell>
                            <TableCell>
                                <strong>Status</strong>
                            </TableCell>
                            <TableCell>
                                <strong>Actions</strong>
                            </TableCell>
                        </TableRow>
                    </TableHead>

                    <TableBody>
                        {filteredData?.length > 0 ? (
                            filteredData.map((row) => (
                                <TableRow
                                    key={row.integrationCredentialId}
                                >
                                    {/* <TableCell>
                                        <Typography fontWeight={500}>
                        {row.integrationTool === "jira"
                            ? "Jira I"
                            : "Azure DevOps Integration"}
                    </Typography>

                                        <Typography
                                            variant="body2"
                                            color="text.secondary"
                                        >
                                            {row.userEmail || "-"}
                                        </Typography>
                                    </TableCell> */}

                                    <TableCell>
                                        {row.integrationTool
                                            ?.replace("_", " ")
                                            ?.replace(/\b\w/g, (char) =>
                                                char.toUpperCase()
                                            )}
                                    </TableCell>

                                    <TableCell>
                                        {row.baseUrl}
                                    </TableCell>

                                    <TableCell>
                                        {row.isDefault ? (
                                            <Chip
                                                label="Default"
                                                size="small"
                                                color="success"
                                            />
                                        ) : (
                                            "-"
                                        )}
                                    </TableCell>

                                    <TableCell>
                                        {row.createdOn
                                            ? new Date(
                                                row.createdOn
                                            ).toLocaleString()
                                            : "-"}
                                    </TableCell>

                                    <TableCell>
                                        <Chip
                                            label="Connected"
                                            size="small"
                                            color="success"
                                            variant="outlined"
                                        />
                                    </TableCell>

                                    <TableCell>
                                        <Box
                                            sx={{
                                                display: "flex",
                                                gap: 1,
                                            }}
                                        >
                                            <Tooltip title="Edit">
                                                <IconButton
                                                    onClick={() =>
                                                        handleEdit(row)
                                                    }
                                                    sx={{
                                                        backgroundColor: "#f5f5f5",
                                                        "&:hover": {
                                                            backgroundColor: "#e0e0e0",
                                                        },
                                                    }}
                                                >
                                                    <EditIcon fontSize="small" />
                                                </IconButton>
                                            </Tooltip>

                                            <Tooltip title="Delete">
                                                <IconButton
                                                    onClick={() => {
                                                        setSelectedIntegration(row);
                                                        setDeleteModalOpen(true);
                                                    }}
                                                    sx={{
                                                        backgroundColor: "#f5f5f5",
                                                        "&:hover": {
                                                            backgroundColor: "#e0e0e0",
                                                        },
                                                    }}
                                                >
                                                    <DeleteIcon fontSize="small" />
                                                </IconButton>
                                            </Tooltip>
                                        </Box>
                                    </TableCell>
                                </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell
                                    colSpan={7}
                                    align="center"
                                >
                                    No Integrations Found
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </TableContainer>

            {/* Actions Menu */}

            <Menu
                anchorEl={anchorEl}
                open={Boolean(anchorEl)}
                onClose={handleMenuClose}
            >
                <MenuItem onClick={handleMenuClose}>
                    Edit
                </MenuItem>

                <MenuItem onClick={handleMenuClose}>
                    Set Default
                </MenuItem>

                <MenuItem
                    onClick={handleMenuClose}
                    sx={{ color: "error.main" }}
                >
                    Delete
                </MenuItem>
            </Menu>
            <AddCredentialDialog
                open={openCredentialDialog}
                onClose={() => {
                    setOpenCredentialDialog(false);
                    setEditData(null);
                    fetchIntegrations();
                }}
                editData={editData}
                isFirstIntegration={
                    !editData &&
                    (integrations?.integrations?.length || 0) === 0
                }
            />
            <DeleteUserModal
                open={deleteModalOpen}
                onClose={() => {
                    setDeleteModalOpen(false);
                    setSelectedIntegration(null);
                }}
                heading="Integration"
                // user={{
                //     fname:
                //         selectedIntegration?.integrationTool ===
                //             "jira"
                //             ? "Jira"
                //             : "Azure DevOps",
                //     lname: "",
                // }}
                onConfirm={handleDeleteIntegration}
            />
        </Box>
    );
}