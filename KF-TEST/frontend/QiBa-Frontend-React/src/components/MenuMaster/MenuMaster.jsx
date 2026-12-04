import React, { useEffect, useState } from "react";
import TableStep from "../Test Agent/ImpactAnalyserAgent/TableStep"
import { getAllMenus, createMenu, deleteMenu, getActiveMenus, updateStatus } from "../MenuMaster/menuMaster";
import {
  Box,
  Button,
  Modal,
  TextField,
  Typography,
  Switch, Tooltip, IconButton, FormControl,
  InputLabel,
  Select,
  MenuItem,
  FormControlLabel,
  FormGroup
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import DeleteUserModal from "../User Management/DeleteUserModal";

const MenuMaster = () => {
  const [menus, setMenus] = useState(null);
  const [activeMenu, setActiveMenu] = useState([])
  const [openModal, setOpenModal] = useState(false);
  const [modalName, setModalName] = useState({ heading: "", buttonName: "" })

  const [formData, setFormData] = useState({
    id: '',
    name: "",
    path: "",
    parentId: "",
    parentName: "",
    displayOrder: "",
    status: ""
  });
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)

  const loadMenus = async () => {
    const data = await getAllMenus();
    setMenus(data);
  };

  useEffect(() => {
    loadMenus();
    handleActiveMenu();
  }, []);

  const columns = [
    // { field: "id", headerName: "Menu ID", flex: 1 },
    { field: "displayOrder", headerName: "Order", flex: 1 },
    { field: "name", headerName: "Menu Name", flex: 2 },
    { field: "path", headerName: "Path", flex: 2 },
    { field: "parentName", headerName: "Parent Menu", flex: 1 },
    {
      field: "status",
      headerName: "Status",
      flex: 1,
      align: 'left', headerAlign: 'left',
      renderCell: (params) => (
        <Switch
          checked={params.row.status === "active"}
          onChange={() => handleStatus(params?.row?.id, params?.row?.status)}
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
              onClick={() => {
                setFormData({
                  id: params?.row?.id || '',
                  name: params?.row?.name || '',
                  path: params?.row?.path || '',
                  parentId: params?.row?.parentId !== '-' ? params?.row?.parentId : '',
                  displayOrder: params?.row?.displayOrder || '',
                  status: params?.row?.status || 'inactive',
                  parentName: params?.row?.parentName !== '-' ? params?.row?.parentName : ''
                })
                setModalName({ heading: "Update Details", buttonName: "Update" })

                setOpenModal(true)
              }}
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
              onClick={() => {
                setFormData({
                  id: params?.row?.id || '',
                  name: params?.row?.name || '',
                  path: params?.row?.path || '',
                  parentId: params?.row?.parentId !== '-' ? params?.row?.parentId : '',
                  parentName: params?.row?.parentName !== '-' ? params?.row?.parentName : '',
                  displayOrder: params?.row?.displayOrder || '',

                  status: params?.row?.status || 'inactive'
                })
                setDeleteModalOpen(true)
              }}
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
    }
  ];

  const handleSubmitMenu = async (update = false) => {
    try {
      const payload = {
        name: formData?.name,
        path: formData?.path,
        parentId: formData?.parentId || null,
        // parentName: formData?.parentName || null,
        displayOrder: Number(formData?.displayOrder),
        status: formData?.status || 'inactive'
      };
      if (update)
        payload.id = formData?.id

      await createMenu(payload);

      setOpenModal(false);
      setFormData({
        id: "",
        name: "",
        path: "",
        parentId: "",
        parentName: '',
        displayOrder: "",
      });
      setMenus(null)

      loadMenus();
      handleActiveMenu()
    } catch (error) {
      console.error(error);
    }
  };

  const handleDeleteMenu = async () => {

    try {


      await deleteMenu(formData?.id);

      setDeleteModalOpen(false);

      setMenus(null)
      loadMenus();

      handleActiveMenu()
    } catch (error) {
      console.error(error);
    }

  }

  const handleActiveMenu = async () => {

    try {


      const data = await getActiveMenus();
      setActiveMenu(data || [])


    } catch (error) {
      console.error(error);
    }

  }

  const handleStatus = async (id, status) => {



    try {


      await updateStatus(id, status === 'inactive' ? 'active' : 'inactive');
      loadMenus()
      handleActiveMenu()


    } catch (error) {
      console.error(error);
    }

  }


  return (
    <>
      {/* Header */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "end",
          alignItems: "center",
          margin: "1rem 1rem 0 1rem",
        }}
      >
        <Button
          variant="contained"
          onClick={() => {

            setFormData({})
            setModalName({ heading: "Add Menu", buttonName: "Create Menu" })
            setOpenModal(true)
          }}
        >
          Add Menu
        </Button>
      </Box>

      {/* Table */}
      <TableStep
        columns={columns}
        rows={menus}
        showCheck={false}
        hideButton={true}
        containerStyle={{ marginTop: "2rem", padding: "1rem" }}
        boxSx={{ backgroundColor: "transparent", boxShadow: "none", mt: 0 }}
      />

      {/* Modal */}
      <Modal open={openModal} onClose={() => setOpenModal(false)}>
        <Box
          sx={{
            width: 400,
            backgroundColor: "white",
            padding: "2rem",
            margin: "10% auto",
            borderRadius: "8px",
          }}
        >
          <Typography variant="h6" sx={{ marginBottom: "1rem" }}>
            {modalName?.heading}
          </Typography>

          <TextField
            label="Menu Name"
            fullWidth
            margin="normal"
            value={formData.name}
            onChange={(e) =>
              setFormData({ ...formData, name: e.target.value })
            }
          />

          <TextField
            label="Path"
            fullWidth
            margin="normal"
            value={formData.path}
            onChange={(e) =>
              setFormData({ ...formData, path: e.target.value })
            }
          />
          {/* <FormControlLabel
            label="Status"
            labelPlacement="start"
            sx={{
              mt: 0.5,
              mb: 0.5,
              ml: "2%",
              "& .MuiFormControlLabel-label": {
                color: "rgba(0, 0, 0, 0.6)",
                fontSize: "1rem",
              },
            }}
            control={
              <Switch
                checked={formData.status === "active"}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    status: e.target.checked ? "active" : "inactive",
                  })
                }
              />
            }
          /> */}
          {/* <TextField
            label="Parent Menu ID"
            fullWidth
            margin="normal"
            value={formData.parentId}
            onChange={(e) =>
              setFormData({ ...formData, parentId: e.target.value })
            }
          /> */}



          <FormControl fullWidth margin="normal">
            <InputLabel id="parent-menu-label">Parent Menu</InputLabel>
            <Select
              labelId="parent-menu-label"
              label="Parent Menu"
              value={formData.parentId || ""}
              onChange={(e) =>
                setFormData({ ...formData, parentId: e.target.value })
              }
            >
              <MenuItem value="">
                <em>None</em>
              </MenuItem>

              {activeMenu.map((menu) => (
                <MenuItem key={menu.id} value={menu.id}>
                  {menu.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <TextField
            label="Display Order"
            fullWidth
            margin="normal"
            type="number"
            value={formData.displayOrder}
            onChange={(e) =>
              setFormData({
                ...formData,
                displayOrder: e.target.value,
              })
            }
          />

          <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 2 }}>
            <Button
              variant="outlined"
              sx={{ marginTop: "1rem" }}
              onClick={() => setOpenModal(false)}
            >
              Cancel
            </Button>

            <Button
              variant="contained"
              sx={{ marginTop: "1rem" }}
              onClick={() => handleSubmitMenu(modalName?.buttonName == "Update")}
            >
              {modalName?.buttonName}
            </Button>

          </Box>
        </Box>
      </Modal>
      <DeleteUserModal
        heading="Menu"
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        user={{ fname: formData.name }}
        onConfirm={handleDeleteMenu}
      />
    </>
  );
};

export default MenuMaster;