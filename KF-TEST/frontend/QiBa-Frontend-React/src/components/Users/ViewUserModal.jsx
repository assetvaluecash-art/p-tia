import React from "react";
import {
  displayValue,
  formatCreatedOn,
  formatTokenLimit,
} from "./usersHelper";

function formatPhone(user) {
  const code = user?.phoneCountryCode;
  const number = user?.phoneNumber;
  if ((code == null || code === "") && (number == null || number === "")) {
    return "—";
  }
  return [code, number].filter((part) => part != null && part !== "").join(" ");
}

function formatProjects(user) {
  const projects = user?.projects;
  if (!Array.isArray(projects) || !projects.length) return "—";
  const names = projects
    .map((project) => {
      if (project == null) return "";
      if (typeof project === "string" || typeof project === "number") {
        return String(project);
      }
      return project.projectName || project.name || project.title || "";
    })
    .filter(Boolean);
  return names.length ? names.join(", ") : "—";
}

const DETAIL_SECTIONS = [
  {
    id: "user_information",
    title: "User Information",
    fields: [
      { key: "fname", label: "First Name" },
      { key: "lname", label: "Last Name" },
      { key: "email", label: "Email Address" },
      { key: "phone", label: "Phone Number" },
      { key: "jobTitle", label: "Role title" },
      { key: "status", label: "Status" },
      { key: "createdOn", label: "Created On" },
    ],
  },
  {
    id: "customer_assignment",
    title: "Customer Assignment",
    fields: [{ key: "customerName", label: "Customer" }],
  },
  {
    id: "project_assignment",
    title: "Project Assignment",
    fields: [{ key: "projects", label: "Projects" }],
  },
  {
    id: "role_access",
    title: "Role & Access",
    fields: [{ key: "roleName", label: "Role" }],
  },
  {
    id: "token_details",
    title: "Token Details",
    fields: [{ key: "tokenLimit", label: "Token Limit" }],
  },
];

export default function ViewUserModal({ open, onClose, user = null }) {
  if (!open || !user) return null;

  const values = {
    ...user,
    phone: formatPhone(user),
    projects: formatProjects(user),
    tokenLimit: formatTokenLimit(user.tokenLimit),
    createdOn: formatCreatedOn(user.createdOn),
  };

  return (
    <div className="users-modal-backdrop" onClick={onClose}>
      <div
        className="users-modal users-modal--add"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="view-user-title"
      >
        <div className="users-add-header">
          <div className="cliagent-min-w-0">
            <h2 id="view-user-title" className="users-modal-title">
              User Details
            </h2>
            <p className="users-add-subtitle">
              View user details and access within PULSE.
            </p>
          </div>
        </div>

        {DETAIL_SECTIONS.map((section) => (
          <section key={section.id} className="users-add-section">
            <div className="users-add-section-header">
              <h3 className="users-add-section-title">{section.title}</h3>
            </div>
            <div className="users-add-section-body">
              <div className="users-view-grid">
                {section.fields.map((field) => (
                  <div key={field.key} className="users-view-item">
                    <span className="users-view-label">{field.label}</span>
                    <span className="users-view-value">
                      {displayValue(values[field.key])}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ))}

        <div className="users-add-footer-actions">
          <button type="button" className="users-modal-cancel" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
