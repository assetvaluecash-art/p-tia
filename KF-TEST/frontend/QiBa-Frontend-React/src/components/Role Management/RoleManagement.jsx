import React, { useEffect, useState, useMemo} from "react";
import TableStep from "../Test Agent/ImpactAnalyserAgent/TableStep";
import { getAllRoles, createRole, updateRole, getMenus, updateRoleStatus, deleteRole } from "./roleManagementService";
import { showAlert } from "../../common/AlertMessage";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import LoaderOverlay from "../../common/LoaderOverlay";
import DeleteUserModal from "../User Management/DeleteUserModal";
import {
    Button,
    Modal,
    Box,
    TextField,
    Typography,
    Checkbox,
    Switch,
    Tooltip,
    IconButton,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    TableContainer,
    Paper,
    CircularProgress
} from "@mui/material";

export default function RoleManagement() {
    const [roles, setRoles] = useState(null);
    const [openModal, setOpenModal] = useState(false);

    const [formData, setFormData] = useState({
        name: "",
        description: "",
    });

    const [errors, setErrors] = useState({});
    const [editRoleId, setEditRoleId] = useState(null);

    const [roleRights, setRoleRights] = useState({});
    const [menus, setMenus] = useState([]);
    const [menusLoading, setMenusLoading] = useState(false);
    const [loading, setLoading] = useState(false)

    const [openDeleteModal, setOpenDeleteModal] = useState(false);
    const [selectedRole, setSelectedRole] = useState(null);

    const [originalData, setOriginalData] = useState(null);

    const columns = [
        {
            field: "name",
            headerName: "Role Name",
            flex: 1.2,
            align: "left",
            headerAlign: "left",
        },
        {
            field: "description",
            headerName: "Description",
            flex: 2,
            align: "left",
            headerAlign: "left",
        },
        {
            field: "createdBy",
            headerName: "Created By",
            flex: 1,
            align: "left",
            headerAlign: "left",
        },
        {
            field: "status",
            headerName: "Status",
            flex: 0.8,
            align: "left",
            headerAlign: "left",
            renderCell: (params) => (
                <Switch
                    checked={params.row.status === "active"}
                    onChange={() => toggleStatus(params.row)}
                />
            ),
        },
        {
            field: "actions",
            headerName: "Actions",
            flex: 0.7,
            sortable: false,
            align: "left",
            headerAlign: "left",
            renderCell: (params) => (
                <Box sx={{ display: "flex", gap: 1 }}>
                    <Tooltip title="Edit">
                        <IconButton
                            onClick={() => handleEdit(params.row)}
                            sx={{
                                backgroundColor: "#f5f5f5",
                                "&:hover": { backgroundColor: "#e0e0e0" },
                            }}
                        >
                            <EditIcon fontSize="small" />
                        </IconButton>
                    </Tooltip>

                    <Tooltip title="Delete">
                        <IconButton
                            onClick={() => handleDeleteClick(params.row)}
                            sx={{
                                backgroundColor: "#f5f5f5",
                                "&:hover": { backgroundColor: "#e0e0e0" },
                            }}
                        >
                            <DeleteIcon fontSize="small" />
                        </IconButton>
                    </Tooltip>
                </Box>
            ),
        },
    ];

    useEffect(() => {
        loadRoles();
        loadMenus();
    }, []);

    const loadRoles = async () => {
        const data = await getAllRoles();
        setRoles(data);
    };

    const loadMenus = async () => {
        if (menus.length > 0) return;
        try {
            setMenusLoading(true);
            const data = await getMenus();
            setMenus(data);
        } catch (error) {
            console.error("Failed to load menus", error);
            setMenus([]);
        } finally {
            setMenusLoading(false);
        }
    };

    const validateForm = () => {
        const newErrors = {};

        if (!formData.name.trim()) {
            newErrors.name = "Role Name is required";
        }

        if (!formData.description.trim()) {
            newErrors.description = "Description is required";
        }

        setErrors(newErrors);

        return Object.keys(newErrors).length === 0;
    };

    const validateField = (name, value) => {
        let errorMsg = "";

        if (name === "name" && !value.trim()) {
            errorMsg = "Role Name is required";
        }

        if (name === "description" && !value.trim()) {
            errorMsg = "Description is required";
        }

        setErrors((prev) => ({
            ...prev,
            [name]: errorMsg,
        }));
    };

    const handleChange = (e) => {
        const { name, value } = e.target;

        setFormData((prev) => ({
            ...prev,
            [name]: value,
        }));

        validateField(name, value);
    };

    const toggleStatus = async (row) => {
        const newStatus = row.status === "active" ? "inactive" : "active";
        setLoading(true)

        try {
            await updateRoleStatus(row.id, newStatus);

            setRoles((prev) =>
                prev.map((r) =>
                    r.id === row.id ? { ...r, status: newStatus } : r
                )
            );

            showAlert(`Role ${newStatus} successfully`, "success");
            setLoading(false)
        } catch (error) {
            console.error(error);
            showAlert(error.message || "Status update failed", "error");
            setLoading(false)
        }
    };

    const handleDeleteClick = (row) => {
        setSelectedRole(row);
        setOpenDeleteModal(true);
    };

    const confirmDeleteRole = async () => {
        if (!selectedRole) return;

        setLoading(true);
        try {
            await deleteRole(selectedRole.id);

            setRoles((prev) => prev.filter((r) => r.id !== selectedRole.id));

            showAlert("Role deleted successfully", "success");
        } catch (error) {
            console.error(error);
            showAlert(error.message || "Delete failed", "error");
        } finally {
            setLoading(false);
        }
    };

const handleMenuChange = (menuId, permission) => {
    setRoleRights(prev => {
        const updated = { ...prev };

        const isParent = parentChildMap[menuId];

        // ✅ 1. IF PARENT CLICKED
        if (isParent) {
            const newValue = !prev[menuId]?.[permission];

            // update parent
            updated[menuId] = {
                ...updated[menuId],
                [permission]: newValue
            };

            // update all children
            parentChildMap[menuId].forEach(childId => {
                updated[childId] = {
                    ...updated[childId],
                    [permission]: newValue
                };
            });

            return updated;
        }

        // ✅ 2. CHILD CLICKED
        const parent = menus.find(m => m.id === menuId)?.parentId;

        const newValue = !prev[menuId]?.[permission];

        updated[menuId] = {
            ...updated[menuId],
            [permission]: newValue
        };

        // only apply for menus having parent (KF / Access Mgmt)
        if (parent && parentChildMap[parent]) {

            const siblings = parentChildMap[parent];

            const isAnyChecked = siblings.some(id =>
                id === menuId
                    ? newValue
                    : prev[id]?.[permission]
            );

            // update parent
            updated[parent] = {
                ...updated[parent],
                [permission]: isAnyChecked
            };
        }

        return updated;
    });
};

    const handleEdit = (row) => {
        setEditRoleId(row.id);

        const rights = {};

        if (row.menus && row.menus.length > 0) {
            row.menus.forEach((menu) => {
                rights[menu.id] = {
                    view: menu.permissions?.canView || false,
                    create: menu.permissions?.canCreate || false,
                    edit: menu.permissions?.canEdit || false,
                    delete: menu.permissions?.canDelete || false,
                };
            });
        }

        setFormData({
            name: row.name,
            description: row.description,
        });

        setRoleRights(rights);

        // ✅ store original snapshot
        setOriginalData({
            description: row.description,
            rights: JSON.stringify(rights),
        });

        setOpenModal(true);
    };

    const buildPermissionsPayload = () => {
        return Object.entries(roleRights).map(([menuId, rights]) => ({
            menuId: Number(menuId),
            canView: rights.view || false,
            canCreate: rights.create || false,
            canEdit: rights.edit || false,
            canDelete: rights.delete || false,
        }));
    };


    const openCreateModal = () => {
        setEditRoleId(null);
        setFormData({
            name: "",
            description: "",
        });
        setRoleRights({});
        setErrors({});
        setOpenModal(true);
    };

    const handleSubmitRole = async () => {
        if (!validateForm()) return;
        if (!hasAtLeastOnePermission()) {
            showAlert("Need to select atleast one role rights", "error");
            return;
        }
        setLoading(true)


        try {
            const permissions = buildPermissionsPayload();
            const payload = {
                name: formData.name,
                description: formData.description,
                permissions
            };

            if (editRoleId) {
                await updateRole({
                    id: editRoleId,
                    name: formData.name,
                    description: formData.description,
                    permissions,
                });

                showAlert("Role updated successfully", "success");
                setLoading(false)
            } else {
                await createRole(payload);
                showAlert("Role created successfully", "success");
                setLoading(false)
            }

            setOpenModal(false);
            loadRoles();
        } catch (error) {
            console.log(error?.response?.data?.message);
            const defaultError = "Something went wrong"
            setLoading(false)

            if (error?.response?.status >= 400) {
                setErrors((prev) => ({
                    ...prev,
                    name: error?.response?.data?.message || defaultError,
                }));

                showAlert(error?.response?.data?.message || defaultError, "error");
                return;
            }

            showAlert(defaultError, "error");
        } finally {
            setLoading(false);
        }
    };

    const parentChildMap = useMemo(() => {
    const map = {};

    menus.forEach(menu => {
        if (menu.parentId) {
            if (!map[menu.parentId]) {
                map[menu.parentId] = [];
            }
            map[menu.parentId].push(menu.id);
        }
    });

    return map;
}, [menus]);

    const hasAtLeastOnePermission = () => {
        return Object.values(roleRights).some((rights) =>
            Object.values(rights || {}).some(Boolean)
        );
    };
    const isPermissionSelected = hasAtLeastOnePermission()

    const isRoleChanged = () => {
        if (!originalData) return true;

        const currentRights = JSON.stringify(roleRights);

        return (
            formData.description !== originalData.description ||
            currentRights !== originalData.rights
        );
    };

    const isFormValid =
        formData.name &&
        formData.description &&
        isPermissionSelected &&
        (editRoleId ? isRoleChanged() : true);

    return (
        <div className="wrapper">
            <div
                style={{
                    marginRight: "4rem",
                    display: "flex",
                    justifyContent: "flex-end",
                    marginTop: "2rem",
                }}
            >
                <Button variant="contained" onClick={openCreateModal}>
                    Add Role
                </Button>
            </div>

            <TableStep
                columns={columns}
                rows={roles}
                showCheck={false}
                hideButton={true}
                containerStyle={{ marginTop: "4rem", padding: "1rem" }}
                boxSx={{ backgroundColor: "transparent", boxShadow: "none", mt: 0 }}
            />
            <LoaderOverlay loading={loading} />

            <Modal
                open={openModal}
                onClose={() => setOpenModal(false)}
            >
                <Box
                    component="form"
                    autoComplete="off"
                    sx={{
                        width: 500,
                        bgcolor: "white",
                        p: 4,
                        borderRadius: "8px",
                        position: "absolute",
                        top: "50%",
                        left: "50%",
                        transform: "translate(-50%, -50%)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 2,
                    }}
                >
                    <LoaderOverlay loading={loading} />
                    <Typography variant="h6">
                        {editRoleId ? "Edit Role" : "Create Role"}
                    </Typography>

                    <TextField
                        label="Role Name"
                        name="name"
                        required
                        value={formData.name}
                        onChange={handleChange}
                        error={!!errors.name}
                        helperText={errors.name}
                        fullWidth
                        disabled={!!editRoleId}
                        InputLabelProps={{
                            sx: {
                                "& .MuiFormLabel-asterisk": {
                                    color: "red",
                                },
                            },
                        }}
                    />

                    <TextField
                        label="Description"
                        name="description"
                        required
                        value={formData.description}
                        onChange={handleChange}
                        error={!!errors.description}
                        helperText={errors.description}
                        fullWidth
                        InputLabelProps={{
                            sx: {
                                "& .MuiFormLabel-asterisk": {
                                    color: "red",
                                },
                            },
                        }}
                    />

                    <Box sx={{ mt: 2 }}>
                        <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 600 }}>
                            Role Rights
                        </Typography>
                        <TableContainer
                            component={Paper}
                            sx={{
                                boxShadow: "none",
                                border: "2px solid #e5e7eb",
                                borderRadius: "8px",
                                maxHeight: 250,
                                overflowY: "auto",
                                "&::-webkit-scrollbar": {
                                    display: "none",
                                },
                                scrollbarWidth: "none",
                                msOverflowStyle: "none",
                            }}
                        >
                            <Table size="small">
                                <TableHead>
                                    <TableRow
                                        sx={{
                                            background: "linear-gradient(90deg, #f8fafc 0%, #e2e8f0 100%)"
                                        }}
                                    >
                                        <TableCell />

                                        <TableCell align="center" sx={{ fontWeight: 600 }}>
                                            View
                                        </TableCell>
                                    </TableRow>
                                </TableHead>

                                <TableBody>
                                    {menusLoading ? (
                                        <TableRow>
                                            <TableCell colSpan={5} align="center">
                                                <CircularProgress size={28} />
                                            </TableCell>
                                        </TableRow>
                                    ) : menus.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={5} align="center">
                                                No Data available
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        menus.map((menu) => (
                                            <TableRow key={menu.id}>
                                                <TableCell sx={{ pl: menu.parentId ? 4 : 1 }}>
                                                    {menu.name}
                                                </TableCell>

                                                <TableCell align="center">
                                                    <Checkbox
                                                        checked={
    menu.parentId
        ? roleRights[menu.id]?.view || false
        : parentChildMap[menu.id]
            ? parentChildMap[menu.id].some(childId => roleRights[childId]?.view)
            : roleRights[menu.id]?.view || false
}
                                                        onChange={() => handleMenuChange(menu.id, "view")}
                                                    />
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </Box>

                    <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 2 }}>
                        <Button
                            variant="outlined"
                            onClick={() => setOpenModal(false)}
                        >
                            Cancel
                        </Button>

                        <Button
                            variant="contained"
                            onClick={handleSubmitRole}
                            disabled={!isFormValid}
                        >
                            {editRoleId ? "Update" : "Create"}
                        </Button>
                    </Box>
                </Box>
            </Modal>
            <DeleteUserModal
                heading="Role"
                open={openDeleteModal}
                onClose={() => setOpenDeleteModal(false)}
                user={{
                    fname: selectedRole?.name,
                    lname: ""   // optional
                }}
                onConfirm={confirmDeleteRole}
            />
        </div>
    );
}