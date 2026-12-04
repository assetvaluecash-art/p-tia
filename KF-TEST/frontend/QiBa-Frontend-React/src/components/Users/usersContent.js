export const usersPage = {
  title: "Users",
  subtitle: "Manage platform users and workspace members.",
  addUser: "Add User",
};

export const addUserPage = {
  title: "Add User",
  subtitle: "Create a new user and assign access within PULSE.",
  save: "Create",
  cancel: "Cancel",
};

export const editUserPage = {
  title: "Update User",
  subtitle: "Update user details and access within PULSE.",
  save: "Update",
  cancel: "Cancel",
};

export const userCards = [
  {
    id: "total_users",
    label: "Total Users",
    desc: "All Users",
    value: 0,
  },
  {
    id: "active_users",
    label: "Active",
    desc: "Active Users",
    value: 0,
  },
  {
    id: "inactive_users",
    label: "Inactive",
    desc: "Inactive Users",
    value: 0,
  },
];

export const userColumns = [
  { id: "fullName", label: "Name" },
  { id: "email", label: "Email" },
  { id: "customerName", label: "Customer" },
  { id: "projectCount", label: "Projects" },
  { id: "roleName", label: "Role" },
  { id: "status", label: "Status" },
  { id: "tokenLimit", label: "Token Limit" },
  { id: "createdOn", label: "Created On" },
  { id: "actions", label: "Actions" },
];

export const userRowMenu = [
  { id: "view", label: "View User" },
  { id: "edit", label: "Edit" },
  { id: "activate", label: "Activate" },
  { id: "deactivate", label: "Deactivate" },
];

export const userEmptyMessage = "No records found";
