import React, { useEffect, useState } from "react";
import {
  Building2,
  FolderKanban,
  Layers,
  Save,
  Shield,
  ToggleLeft,
  User,
  X,
} from "lucide-react";
import { showAlert } from "../../common/AlertMessage";
import { getCustomerDetails } from "../Customers/customerService";
import { addUserPage, editUserPage } from "./usersContent";
import {
  manageUser,
  getDomains,
  getProductLines,
  getProjects,
  getRoles,
  getRoleTitles,
} from "./userService";
import {
  formFromUser,
  mapCustomerOptions,
  mapDomainOptions,
  mapProductLineOptions,
  mapProjectOptions,
  mapRoleOptions,
  mapRoleTitleOptions,
  toPayloadId,
} from "./usersHelper";

function fieldErrors(form) {
  const errors = {};
  if (!String(form.fname || "").trim()) errors.fname = "Enter the first name.";
  if (!String(form.lname || "").trim()) errors.lname = "Enter the last name.";
  if (!String(form.email || "").trim()) {
    errors.email = "Enter the email address.";
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    errors.email = "Enter a valid email address.";
  }
  if (!String(form.customerId || "").trim()) {
    errors.customerId = "Select a customer.";
  }
  if (!String(form.roleId || "").trim()) {
    errors.roleId = "Select a role.";
  }
  if (!String(form.password || "").trim()) {
    errors.password = "Enter a password.";
  }
  if (
    form.tokenLimit === "" ||
    form.tokenLimit === null ||
    form.tokenLimit === undefined
  ) {
    errors.tokenLimit = "Enter a token limit.";
  } else if (!/^\d+$/.test(String(form.tokenLimit).trim())) {
    errors.tokenLimit = "Token limit must be a number.";
  }
  return errors;
}

function FormField({ label, required = false, error, hint, children }) {
  return (
    <div className={`users-modal-field${error ? " has-error" : ""}`}>
      <span>
        {label}
        {required ? (
          <span className="users-modal-required" aria-hidden="true">
            {" "}
            *
          </span>
        ) : null}
      </span>
      {children}
      {error ? <span className="users-modal-error">{error}</span> : null}
      {!error && hint ? <span className="users-modal-hint">{hint}</span> : null}
    </div>
  );
}

function SectionCard({ icon: Icon, title, children }) {
  return (
    <section className="users-add-section">
      <div className="users-add-section-header">
        <span className="users-add-section-icon" aria-hidden="true">
          <Icon size={16} />
        </span>
        <h3 className="users-add-section-title">{title}</h3>
      </div>
      <div className="users-add-section-body">{children}</div>
    </section>
  );
}

export default function AddUserModal({ open, onClose, onCreated, user = null }) {
  const isEdit = Boolean(user?.userId ?? user?.id);
  const pageCopy = isEdit ? editUserPage : addUserPage;
  const [form, setForm] = useState(formFromUser(null));
  const [customers, setCustomers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [domains, setDomains] = useState([]);
  const [productLines, setProductLines] = useState([]);
  const [roles, setRoles] = useState([]);
  const [roleTitles, setRoleTitles] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [loadingDomains, setLoadingDomains] = useState(false);
  const [loadingProductLines, setLoadingProductLines] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setForm(formFromUser(user));
    setErrors({});
    setProjects([]);
    setDomains([]);
    setProductLines([]);
    setLoadingOptions(true);

    Promise.allSettled([
      getCustomerDetails({ status: "ACTIVE" }),
      getRoles(),
      getRoleTitles(),
    ]).then(([customersResult, rolesResult, roleTitlesResult]) => {
      if (!active) return;

      if (customersResult.status === "fulfilled") {
        setCustomers(mapCustomerOptions(customersResult.value));
      }
      if (rolesResult.status === "fulfilled") {
        setRoles(mapRoleOptions(rolesResult.value));
      }
      if (roleTitlesResult.status === "fulfilled") {
        setRoleTitles(mapRoleTitleOptions(roleTitlesResult.value));
      }
      setLoadingOptions(false);
    });

    return () => {
      active = false;
    };
  }, [open, user]);

  useEffect(() => {
    if (!open) return undefined;

    const customerId = form.customerId;
    if (!customerId) {
      setProjects([]);
      setDomains([]);
      setProductLines([]);
      setLoadingProjects(false);
      setLoadingDomains(false);
      return undefined;
    }

    let active = true;
    setLoadingProjects(true);
    setLoadingDomains(true);

    getProjects(customerId)
      .then((payload) => {
        if (!active) return;
        setProjects(mapProjectOptions(payload));
      })
      .catch((error) => {
        console.error("Projects fetch failed:", error);
        if (!active) return;
        setProjects([]);
      })
      .finally(() => {
        if (active) setLoadingProjects(false);
      });

    getDomains(customerId)
      .then((payload) => {
        if (!active) return;
        setDomains(mapDomainOptions(payload));
      })
      .catch((error) => {
        console.error("Domains fetch failed:", error);
        if (!active) return;
        setDomains([]);
      })
      .finally(() => {
        if (active) setLoadingDomains(false);
      });

    return () => {
      active = false;
    };
  }, [open, form.customerId]);

  useEffect(() => {
    if (!open) return undefined;

    const customerId = form.customerId;
    const domainId = form.domainId;
    if (!customerId || !domainId) {
      setProductLines([]);
      setLoadingProductLines(false);
      return undefined;
    }

    let active = true;
    setLoadingProductLines(true);

    getProductLines(customerId, domainId)
      .then((payload) => {
        if (!active) return;
        setProductLines(mapProductLineOptions(payload));
      })
      .catch((error) => {
        console.error("Product lines fetch failed:", error);
        if (!active) return;
        setProductLines([]);
      })
      .finally(() => {
        if (active) setLoadingProductLines(false);
      });

    return () => {
      active = false;
    };
  }, [open, form.customerId, form.domainId]);

  if (!open) return null;

  const roleTitleOptions =
    form.jobTitle &&
    !roleTitles.some((title) => String(title.name) === String(form.jobTitle))
      ? [...roleTitles, { id: form.jobTitle, name: form.jobTitle }]
      : roleTitles;

  const updateField = (key, value) => {
    setForm((current) => {
      if (key === "customerId" && String(current.customerId) !== String(value)) {
        return {
          ...current,
          customerId: value,
          projectIds: [],
          domainId: "",
          productLineId: "",
        };
      }
      if (key === "domainId" && String(current.domainId) !== String(value)) {
        return { ...current, domainId: value, productLineId: "" };
      }
      return { ...current, [key]: value };
    });
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const addProject = (projectId) => {
    if (!projectId) return;
    setForm((current) => {
      if (current.projectIds.some((id) => String(id) === String(projectId))) {
        return current;
      }
      return {
        ...current,
        projectIds: [...current.projectIds, projectId],
      };
    });
  };

  const removeProject = (projectId) => {
    setForm((current) => ({
      ...current,
      projectIds: current.projectIds.filter(
        (id) => String(id) !== String(projectId),
      ),
    }));
  };

  const selectedProjects = projects.filter((project) =>
    form.projectIds.some((id) => String(id) === String(project.id)),
  );

  const availableProjects = projects.filter(
    (project) =>
      !form.projectIds.some((id) => String(id) === String(project.id)),
  );

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;

    const nextErrors = fieldErrors(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const payload = {
      fname: form.fname.trim(),
      lname: form.lname.trim(),
      email: form.email.trim(),
      roleId: toPayloadId(form.roleId),
      customerId: toPayloadId(form.customerId),
      projectIds: form.projectIds.map(toPayloadId),
      productLine: form.productLineId
        ? toPayloadId(form.productLineId)
        : undefined,
      domain: form.domainId ? toPayloadId(form.domainId) : undefined,
      phoneCountryCode: form.phoneCountryCode.trim() || "+91",
      phoneNumber: form.phoneNumber.trim(),
      jobTitle: form.jobTitle.trim(),
      status: String(user?.status || "ACTIVE").toUpperCase(),
      password: form.password.trim(),
      tokenLimit: Number(form.tokenLimit),
    };

    if (isEdit) {
      payload.userId = toPayloadId(user.userId ?? user.id);
    }

    Object.keys(payload).forEach((key) => {
      if (payload[key] === undefined) delete payload[key];
    });

    setSaving(true);
    try {
      await manageUser(payload);
      showAlert(isEdit ? "User updated" : "User created", "success");
      onCreated?.();
      onClose();
    } catch (error) {
      showAlert(error?.message || (isEdit ? "Failed to update user" : "Failed to create user"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="users-modal-backdrop" onClick={onClose}>
      <form
        className="users-modal users-modal--add"
        onClick={(event) => event.stopPropagation()}
        onSubmit={handleSubmit}
        noValidate
      >
        <div className="users-add-header">
          <div className="cliagent-min-w-0">
            <h2 className="users-modal-title">{pageCopy.title}</h2>
            <p className="users-add-subtitle">{pageCopy.subtitle}</p>
          </div>
        </div>

        <SectionCard icon={User} title="User Information">
          <div className="users-add-grid">
            <FormField label="First Name" required error={errors.fname}>
              <input
                value={form.fname}
                placeholder="Enter first name"
                onChange={(event) => updateField("fname", event.target.value)}
                aria-invalid={Boolean(errors.fname)}
              />
            </FormField>
            <FormField label="Last Name" required error={errors.lname}>
              <input
                value={form.lname}
                placeholder="Enter last name"
                onChange={(event) => updateField("lname", event.target.value)}
                aria-invalid={Boolean(errors.lname)}
              />
            </FormField>
            <FormField label="Email Address" required error={errors.email}>
              <input
                type="email"
                value={form.email}
                placeholder="name@company.com"
                onChange={(event) => updateField("email", event.target.value)}
                aria-invalid={Boolean(errors.email)}
              />
            </FormField>
            <FormField label="Phone Number" error={errors.phoneNumber}>
              <div className="users-phone-row">
                <input
                  className="users-phone-code"
                  value={form.phoneCountryCode}
                  placeholder="+91"
                  onChange={(event) =>
                    updateField("phoneCountryCode", event.target.value)
                  }
                />
                <input
                  value={form.phoneNumber}
                  placeholder="Phone number"
                  onChange={(event) =>
                    updateField("phoneNumber", event.target.value)
                  }
                />
              </div>
            </FormField>
            <FormField label="Role title" error={errors.jobTitle}>
              <select
                value={form.jobTitle}
                onChange={(event) => updateField("jobTitle", event.target.value)}
                disabled={loadingOptions}
                aria-invalid={Boolean(errors.jobTitle)}
              >
                <option value="">
                  {loadingOptions
                    ? "Loading role titles..."
                    : roleTitleOptions.length
                      ? "Select role title"
                      : "No role titles available"}
                </option>
                {roleTitleOptions.map((title) => (
                  <option key={title.id} value={title.name}>
                    {title.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Password" required error={errors.password}>
              <input
                type="password"
                value={form.password}
                placeholder="Enter password"
                autoComplete="new-password"
                onChange={(event) => updateField("password", event.target.value)}
                aria-invalid={Boolean(errors.password)}
              />
            </FormField>
          </div>
        </SectionCard>

        <SectionCard icon={Building2} title="Customer Assignment">
          <FormField label="Customer" required error={errors.customerId}>
            <select
              value={form.customerId}
              onChange={(event) => updateField("customerId", event.target.value)}
              disabled={loadingOptions}
              aria-invalid={Boolean(errors.customerId)}
            >
              <option value="">Select customer</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                </option>
              ))}
            </select>
          </FormField>
          <div className="users-info-banner">
            <span aria-hidden="true">i</span>
            <p>
              A user is associated with one customer. The user will only be able
              to access projects and data within the selected customer.
            </p>
          </div>
        </SectionCard>

        <SectionCard icon={Layers} title="Domain and ProductLine">
          <div className="users-add-grid">
            <FormField label="Domain" error={errors.domainId}>
              <select
                value={form.domainId}
                onChange={(event) => updateField("domainId", event.target.value)}
                disabled={!form.customerId || loadingDomains}
                aria-invalid={Boolean(errors.domainId)}
              >
                <option value="">
                  {!form.customerId
                    ? "Select a customer first"
                    : loadingDomains
                      ? "Loading domains..."
                      : domains.length
                        ? "Select domain"
                        : "No domains available"}
                </option>
                {domains.map((domain) => (
                  <option key={domain.id} value={domain.id}>
                    {domain.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Product Line" error={errors.productLineId}>
              <select
                value={form.productLineId}
                onChange={(event) =>
                  updateField("productLineId", event.target.value)
                }
                disabled={
                  !form.customerId || !form.domainId || loadingProductLines
                }
                aria-invalid={Boolean(errors.productLineId)}
              >
                <option value="">
                  {!form.customerId
                    ? "Select a customer first"
                    : !form.domainId
                      ? "Select a domain first"
                      : loadingProductLines
                        ? "Loading product lines..."
                        : productLines.length
                          ? "Select product line"
                          : "No product lines available"}
                </option>
                {productLines.map((productLine) => (
                  <option key={productLine.id} value={productLine.id}>
                    {productLine.name}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
        </SectionCard>

        <SectionCard icon={FolderKanban} title="Project Assignment">
          <FormField
            label="Projects (Optional)"
            hint="Assign one or more projects to define the user's access scope."
          >
            <select
              value=""
              onChange={(event) => {
                addProject(event.target.value);
                event.target.value = "";
              }}
              disabled={
                !form.customerId ||
                loadingProjects ||
                availableProjects.length === 0
              }
            >
              <option value="">
                {!form.customerId
                  ? "Select a customer first"
                  : loadingProjects
                    ? "Loading projects..."
                    : availableProjects.length
                      ? "Select projects"
                      : projects.length
                        ? "All projects selected"
                        : "No projects available"}
              </option>
              {availableProjects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </FormField>
          {selectedProjects.length ? (
            <div className="users-project-chips">
              {selectedProjects.map((project) => (
                <span key={project.id} className="users-project-chip">
                  {project.name}
                  <button
                    type="button"
                    aria-label={`Remove ${project.name}`}
                    onClick={() => removeProject(project.id)}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          ) : null}
        </SectionCard>

        <SectionCard icon={Shield} title="Role & Access">
          <FormField
            label="Role"
            required
            error={errors.roleId}
            hint="The role determines the user's menu and feature access."
          >
            <select
              value={form.roleId}
              onChange={(event) => updateField("roleId", event.target.value)}
              disabled={loadingOptions}
              aria-invalid={Boolean(errors.roleId)}
            >
              <option value="">Select role</option>
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
          </FormField>
        </SectionCard>

        <SectionCard icon={ToggleLeft} title="Token Details">
          <FormField label="Token Limit" required error={errors.tokenLimit}>
            <input
              type="number"
              min="0"
              step="1"
              value={form.tokenLimit}
              placeholder="Enter token limit"
              onChange={(event) => updateField("tokenLimit", event.target.value)}
              aria-invalid={Boolean(errors.tokenLimit)}
            />
          </FormField>
        </SectionCard>

        <div className="users-add-footer-actions">
          <button
            type="button"
            className="users-modal-cancel"
            onClick={onClose}
            disabled={saving}
          >
            {pageCopy.cancel}
          </button>
          <button
            type="submit"
            className="btn cliagent-btn-primary"
            disabled={saving || loadingOptions}
          >
            <Save size={16} aria-hidden="true" />
            {saving ? "Saving..." : pageCopy.save}
          </button>
        </div>
      </form>
    </div>
  );
}
