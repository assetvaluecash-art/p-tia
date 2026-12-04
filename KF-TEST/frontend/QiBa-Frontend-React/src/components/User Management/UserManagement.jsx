import React, { useEffect, useState } from "react";
import TableStep from "../Test Agent/ImpactAnalyserAgent/TableStep";
import {
  getAllUsers,
  getRoles,
  createUser,
  updateUser,
  deleteUser,
  updateUserStatus,
} from "./userManagementService";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import { showAlert } from "../../common/AlertMessage";
import DeleteUserModal from "./DeleteUserModal";
import {
  Button,
  Modal,
  Box,
  TextField,
  Typography,
  Switch,
  IconButton,
  Tooltip,
  MenuItem,
  Avatar,
} from "@mui/material";
import LoaderOverlay from "../../common/LoaderOverlay";

export default function UserManagement() {
  const [users, setUsers] = useState(null);
  const [openModal, setOpenModal] = useState(false);

  const [roles, setRoles] = useState([]);

  const [formData, setFormData] = useState({
    fname: "",
    lname: "",
    email: "",
    password: "",
    roleId: "",
    tokenLimit: "",
  });

  const [errors, setErrors] = useState({});

  const [isEditMode, setIsEditMode] = useState(false);
  const [editingUserId, setEditingUserId] = useState(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);

  const [loading, setLoading] = useState(false);

  const stringToColor = (string) => {
    let hash = 0;
    for (let i = 0; i < string.length; i++) {
      hash = string.charCodeAt(i) + ((hash << 5) - hash);
    }
    return `hsl(${hash % 360}, 60%, 50%)`;
  };

  const columns = [
    // { field: "id", headerName: "User ID", flex: 0.5, align: 'center', headerAlign: 'center' },
    {
      field: "name",
      headerName: "Name",
      flex: 1.5,
      align: "left",
      headerAlign: "left",
      renderCell: (params) => {
        const { fname, lname } = params.row;

        const initials = `${fname?.[0] || ""}${lname?.[0] || ""}`.toUpperCase();

        return (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Avatar
              sx={{
                width: 32,
                height: 32,
                fontSize: 14,
                bgcolor: stringToColor(fname + lname),
              }}
            >
              {initials}
            </Avatar>

            <Typography variant="body2">
              {fname || "-"} {lname || ""}
            </Typography>
          </Box>
        );
      },
    },
    {
      field: "email",
      headerName: "Email",
      flex: 1.5,
      align: "left",
      headerAlign: "left",
    },
    {
      field: "role",
      headerName: "Role",
      flex: 1.2,
      align: "left",
      headerAlign: "left",
    },
    {
      field: "tokenLimit",
      headerName: "Token Limit",
      flex: 1,
      align: "left",
      headerAlign: "left",
      renderCell: (params) => {
        const val = params.row.tokenLimit;
        return val === "" || val === null || val === undefined ? "-" : val;
      },
    },
    {
      field: "createdBy",
      headerName: "Created By",
      flex: 1.2,
      align: "left",
      headerAlign: "left",
    },
    // { field: "modifiedBy", headerName: "Modified By", flex: 1.2, align: 'left', headerAlign: 'left' },
    {
      field: "status",
      headerName: "Status",
      flex: 1,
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
              onClick={() => handleDelete(params.row)}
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

  const validateForm = () => {
    const newErrors = {};

    if (!formData.fname.trim()) {
      newErrors.fname = "First Name is required";
    }

    if (!formData.lname.trim()) {
      newErrors.lname = "Last Name is required";
    }

    if (!formData.email.trim()) {
      newErrors.email = "Email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Invalid email format";
    }

    if (!formData.password.trim()) {
      newErrors.password = "Password is required";
    } else if (formData.password.length < 6) {
      newErrors.password = "Password must be at least 6 characters";
    }

    if (!formData.roleId) {
      newErrors.roleId = "Role is required";
    }

    if (
      formData.tokenLimit === "" ||
      formData.tokenLimit === null ||
      formData.tokenLimit === undefined
    ) {
      newErrors.tokenLimit = "Token limit is required";
    } else if (!/^\d+$/.test(String(formData.tokenLimit))) {
      newErrors.tokenLimit = "Token limit must be an integer";
    }

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  const validateField = (name, value) => {
    let errorMsg = "";

    switch (name) {
      case "fname":
        if (!value.trim()) errorMsg = "First Name is required";
        break;

      case "lname":
        if (!value.trim()) errorMsg = "Last Name is required";
        break;

      case "email":
        if (!value.trim()) {
          errorMsg = "Email is required";
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
          errorMsg = "Invalid email format";
        }
        break;

      case "password":
        if (!value.trim()) {
          errorMsg = "Password is required";
        } else if (value.length < 6) {
          errorMsg = "Password must be at least 6 characters";
        }
        break;

      case "roleId":
        if (!value) errorMsg = "Role is required";
        break;

      case "tokenLimit":
        if (value === "" || value === null || value === undefined) {
          errorMsg = "Token limit is required";
        } else if (!/^\d+$/.test(String(value))) {
          errorMsg = "Token limit must be an integer";
        }
        break;

      default:
        break;
    }

    setErrors((prev) => ({
      ...prev,
      [name]: errorMsg,
    }));
  };

  useEffect(() => {
    loadUsers();
    loadRoles();
  }, []);

  const loadUsers = async () => {
    const data = await getAllUsers();
    setUsers(data);
  };

  const loadRoles = async () => {
    const data = await getRoles();
    setRoles(data);
  };

  const toggleStatus = async (row) => {
    const newStatus = row.status === "active" ? "inactive" : "active";

    try {
      const res = await updateUserStatus(row.userId, newStatus);

      showAlert(res?.message || "Status updated", "success");

      await loadUsers();
    } catch (error) {
      console.error(error);
      showAlert("Failed to update status", "error");
    }
  };

  const handleEdit = (row) => {
    setFormData({
      fname: row.fname,
      lname: row.lname,
      email: row.email,
      password: row.password,
      roleId: row.roleId,
      tokenLimit:
        row.tokenLimit === null || row.tokenLimit === undefined
          ? ""
          : String(row.tokenLimit),
    });

    setEditingUserId(row.userId);
    setIsEditMode(true);
    setOpenModal(true);
  };

  const handleDelete = (row) => {
    setSelectedUser(row);
    setDeleteModalOpen(true);
  };

  const confirmDeleteUser = async () => {
    try {
      const res = await deleteUser(selectedUser.userId);
      showAlert(res?.message || "User deleted successfully", "success");

      await loadUsers();
    } catch (error) {
      console.error(error);
      showAlert("Delete failed", "error");
      throw error;
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === "tokenLimit" && value !== "" && !/^\d*$/.test(value)) {
      return;
    }

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
    validateField(name, value);
  };

  const openCreateModal = () => {
    setFormData({
      fname: "",
      lname: "",
      email: "",
      password: "",
      roleId: "",
      tokenLimit: "",
    });

    setOpenModal(true);
  };

  const handleSubmitUser = async () => {
    if (!validateForm()) return;
    setLoading(true);
    try {
      const payload = {
        fname: formData.fname,
        lname: formData.lname,
        email: formData.email,
        password: formData.password,
        roleId: Number(formData.roleId),
        tokenLimit: Number(formData.tokenLimit),
      };

      if (isEditMode) {
        payload.userid = editingUserId;
        await updateUser(payload);
        showAlert("User Updated successfully", "success");
      } else {
        await createUser(payload);
        showAlert("User Created successfully", "success");
      }

      resetForm();
      setOpenModal(false);
      setIsEditMode(false);
      await loadUsers();
      setLoading(false);
    } catch (error) {
      console.error("Submit failed:", error);
      showAlert(
        isEditMode ? " Update  Failed" : "Failed to create user",
        "error",
      );
      setLoading(false);
    }
  };
  const isFormValid =
    formData.fname &&
    formData.lname &&
    formData.email &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email) &&
    (isEditMode || formData.password.length >= 6) &&
    formData.roleId &&
    /^\d+$/.test(String(formData.tokenLimit));

  const resetForm = () => {
    setFormData({
      fname: "",
      lname: "",
      email: "",
      password: "",
      roleId: "",
      tokenLimit: "",
    });
    setErrors({});
    setIsEditMode(false);
    setEditingUserId(null);
  };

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
          Add User
        </Button>
      </div>
      <TableStep
        columns={columns}
        rows={users}
        showCheck={false}
        hideButton={true}
        containerStyle={{ marginTop: "4rem", padding: "1rem" }}
        boxSx={{ backgroundColor: "transparent", boxShadow: "none", mt: 0 }}
      />
      <Modal
        open={openModal}
        onClose={() => {
          resetForm();
          setOpenModal(false);
        }}
      >
        <Box
          component="form"
          autoComplete="off"
          sx={{
            width: 400,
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
            {isEditMode ? "Edit User" : "Create User"}
          </Typography>

          <TextField
            label="First Name"
            name="fname"
            required
            value={formData.fname}
            onChange={handleChange}
            error={!!errors.fname}
            helperText={errors.fname}
            fullWidth
            InputLabelProps={{
              sx: {
                "& .MuiFormLabel-asterisk": {
                  color: "red",
                },
              },
            }}
          />

          <TextField
            label="Last Name"
            name="lname"
            required
            value={formData.lname}
            onChange={handleChange}
            error={!!errors.lname}
            helperText={errors.lname}
            fullWidth
            InputLabelProps={{
              sx: {
                "& .MuiFormLabel-asterisk": {
                  color: "red",
                },
              },
            }}
          />

          <TextField
            select
            label="Role"
            name="roleId"
            required
            value={formData.roleId}
            onChange={handleChange}
            error={!!errors.roleId}
            helperText={errors.roleId}
            fullWidth
            InputLabelProps={{
              sx: {
                "& .MuiFormLabel-asterisk": {
                  color: "red",
                },
              },
            }}
          >
            {roles.map((role) => (
              <MenuItem key={role.id} value={role.id}>
                {role.name}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            label="Email"
            name="email"
            required
            value={formData.email}
            onChange={handleChange}
            autoComplete="off"
            error={!!errors.email}
            helperText={errors.email}
            fullWidth
            disabled={isEditMode}
            InputLabelProps={{
              sx: {
                "& .MuiFormLabel-asterisk": {
                  color: "red",
                },
              },
            }}
          />

          <TextField
            label="Password"
            name="password"
            type="password"
            required
            value={formData.password}
            onChange={handleChange}
            autoComplete="new-password"
            error={!!errors.password}
            helperText={errors.password}
            fullWidth
            disabled={isEditMode}
            InputLabelProps={{
              sx: {
                "& .MuiFormLabel-asterisk": {
                  color: "red",
                },
              },
            }}
          />

          <TextField
            label="Token limit for current month"
            name="tokenLimit"
            required
            value={formData.tokenLimit}
            onChange={handleChange}
            error={!!errors.tokenLimit}
            helperText={errors.tokenLimit}
            fullWidth
            inputProps={{ inputMode: "numeric", pattern: "[0-9]*" }}
            InputLabelProps={{
              sx: {
                "& .MuiFormLabel-asterisk": {
                  color: "red",
                },
              },
            }}
          />

          {/* Buttons */}
          <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 2 }}>
            <Button
              variant="outlined"
              onClick={() => {
                resetForm();
                setOpenModal(false);
              }}
            >
              Cancel
            </Button>

            <Button
              variant="contained"
              onClick={handleSubmitUser}
              disabled={!isFormValid}
            >
              {isEditMode ? "Update" : "Create"}
            </Button>
          </Box>
        </Box>
      </Modal>
      <DeleteUserModal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        user={selectedUser}
        onConfirm={confirmDeleteUser}
      />
    </div>
  );
}
