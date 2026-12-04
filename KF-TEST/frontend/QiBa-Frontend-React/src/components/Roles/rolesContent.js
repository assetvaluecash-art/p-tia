export const rolesPage = {
  title: "Roles",
  subtitle: "Manage platform roles and access levels.",
  addRole: "Add Role",
};

export const configureRolePage = {
  title: "Configure Role Permissions",
  subtitle:
    "Define which functions are accessible for this role. Select the permissions for each menu or function.",
  cancel: "Cancel",
  close: "Close",
  save: "Save Role Permissions",
  searchPlaceholder: "Search menus or functions...",
  expandAll: "Expand All",
  collapseAll: "Collapse All",
  menuHeader: "Menu / Function",
  roleName: "Role Name",
  description: "Description",
  status: "Status",
  statusActive: "Active",
  statusInactive: "Inactive",
};

export const roleCards = [
  {
    id: "total_roles",
    label: "Total Roles",
    desc: "All Roles",
    value: 0,
  },
  {
    id: "active_roles",
    label: "Active",
    desc: "Active Roles",
    value: 0,
  },
  {
    id: "inactive_roles",
    label: "Inactive",
    desc: "Inactive Roles",
    value: 0,
  },
];

export const roleColumns = [
  { id: "roleName", label: "Role Name" },
  { id: "description", label: "Description" },
  { id: "createdBy", label: "Created By" },
  { id: "status", label: "Status" },
  { id: "actions", label: "Action" },
];

export const roleRowMenu = [
  { id: "view", label: "View" },
  { id: "edit", label: "Edit" },
  { id: "activate", label: "Activate" },
  { id: "deactivate", label: "Deactivate" },
];

export const permissionColumns = [
  { id: "create", label: "Create" },
  { id: "edit", label: "Edit" },
  { id: "delete", label: "Delete" },
  { id: "execute", label: "Execute" },
  { id: "view", label: "View" },
  { id: "download", label: "Download" },
];

export const roleEmptyMessage = "No records found";
