export const customersPage = {
  title: "Customers",
  subtitle: "Create and Manage Customers",
  addCustomer: "Add Customer",
};

export const customerCards = [
  {
    id: "total_customers",
    label: "Total Customers",
    desc: "All Customers",
    value: 0,
  },
  {
    id: "active_customers",
    label: "Active",
    desc: "Active Customers",
    value: 0,
  },
  {
    id: "inactive_customers",
    label: "Inactive",
    desc: "Inactive Customers",
    value: 0,
  },
];

export const customerColumns = [
  { id: "select", label: "" },
  { id: "customerCode", label: "Customer Code" },
  { id: "customerName", label: "Customer Name" },
  { id: "industry", label: "Industry" },
  { id: "region", label: "Region" },
  { id: "primaryContact", label: "Primary Contact" },
  { id: "status", label: "Status" },
  { id: "createdOn", label: "Created On" },
  { id: "actions", label: "Actions" },
];

export const customerRowMenu = [
  { id: "view", label: "View Details" },
  { id: "edit", label: "Edit" },
  { id: "activate", label: "Activate" },
  { id: "deactivate", label: "Deactivate" },
];

export const customerEmptyMessage = "No records found";
