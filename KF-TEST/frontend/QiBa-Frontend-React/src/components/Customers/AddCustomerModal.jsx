import React, { useEffect, useState } from "react";
import { showAlert } from "../../common/AlertMessage";
import {
  createCustomer,
  getIndustries,
  getRegions,
  mapIndustryOptions,
  mapRegionOptions,
  updateCustomer,
} from "./customerService";

const EMPTY_FORM = {
  customerName: "",
  customerCode: "",
  industryId: "",
  regionId: "",
  contactName: "",
  businessEmail: "",
};

const REQUIRED_FIELDS = {
  customerName: "Enter the customer name.",
  industryId: "Select an industry.",
  regionId: "Select a region.",
};

function formFromCustomer(customer) {
  if (!customer) return EMPTY_FORM;
  return {
    customerName: customer.customerName ?? "",
    customerCode: customer.customerCode ?? "",
    industryId:
      customer.industryId != null && customer.industryId !== ""
        ? String(customer.industryId)
        : "",
    regionId:
      customer.regionId != null && customer.regionId !== ""
        ? String(customer.regionId)
        : "",
    contactName: customer.contactName ?? customer.primaryContact ?? "",
    businessEmail: customer.businessEmail ?? "",
  };
}

function fieldErrors(form) {
  const errors = {};
  Object.entries(REQUIRED_FIELDS).forEach(([key, message]) => {
    if (!String(form[key] || "").trim()) errors[key] = message;
  });
  if (form.businessEmail.trim()) {
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.businessEmail.trim());
    if (!validEmail) errors.businessEmail = "Enter a valid business email.";
  }
  return errors;
}

function FormField({ label, required = false, error, children }) {
  return (
    <label className={`customers-modal-field${error ? " has-error" : ""}`}>
      <span>
        {label}
        {required ? <span className="customers-modal-required" aria-hidden="true"> *</span> : null}
      </span>
      {children}
      {error ? <span className="customers-modal-error">{error}</span> : null}
    </label>
  );
}

export default function AddCustomerModal({ open, onClose, onCreated, customer = null }) {
  const isEdit = Boolean(customer?.customerId ?? customer?.id);
  const [form, setForm] = useState(EMPTY_FORM);
  const [industries, setIndustries] = useState([]);
  const [regions, setRegions] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setForm(formFromCustomer(customer));
    setErrors({});
    setLoadingOptions(true);

    Promise.allSettled([getIndustries(), getRegions()]).then(
      ([industryResult, regionResult]) => {
        if (!active) return;
        if (industryResult.status === "fulfilled") {
          setIndustries(mapIndustryOptions(industryResult.value));
        }
        if (regionResult.status === "fulfilled") {
          setRegions(mapRegionOptions(regionResult.value?.data));
        }
        setLoadingOptions(false);
      },
    );

    return () => {
      active = false;
    };
  }, [open, customer]);

  if (!open) return null;

  const updateField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const convertFormIds = (currentForm) => {
    const industry = industries.find(
      (item) => item.id === currentForm.industryId || item.name === currentForm.industryId,
    );

    const region = regions.find(
      (item) =>
        String(item.id) === String(currentForm.regionId) ||
        item.name === currentForm.regionId,
    );

    return {
      ...currentForm,
      industryId: industry?.id ?? currentForm.industryId,
      regionId: region ? Number(region.id) : currentForm.regionId,
    };
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;

    const nextErrors = fieldErrors(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSaving(true);
    try {
      const formData = convertFormIds(form);
      if (isEdit) {
        const customerId = customer.customerId ?? customer.id;
        await updateCustomer(customerId, formData);
        showAlert("Customer updated", "success");
      } else {
        await createCustomer(formData);
        showAlert("Customer created", "success");
      }
      onCreated?.();
      onClose();
    } catch (error) {
      showAlert(
        error?.message ||
          (isEdit ? "Failed to update customer" : "Failed to create customer"),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="customers-modal-backdrop" onClick={onClose}>
      <form
        className="customers-modal"
        onClick={(event) => event.stopPropagation()}
        onSubmit={handleSubmit}
        noValidate
      >
        <h2 className="customers-modal-title">
          {isEdit ? "Update Customer" : "Add Customer"}
        </h2>
        <div className="customers-modal-fields">
          <FormField label="Customer Name" required error={errors.customerName}>
            <input
              value={form.customerName}
              onChange={(event) => updateField("customerName", event.target.value)}
              aria-invalid={Boolean(errors.customerName)}
            />
          </FormField>
          {isEdit ? (
            <FormField label="Customer ID">
              <input value={form.customerCode} disabled readOnly />
            </FormField>
          ) : null}
          <FormField label="Industry" required error={errors.industryId}>
            <select
              value={form.industryId}
              onChange={(event) => updateField("industryId", event.target.value)}
              disabled={loadingOptions}
              aria-invalid={Boolean(errors.industryId)}
            >
              <option value="">Select industry</option>
              {industries.map((industry) => (
                <option key={industry.id} value={industry.id}>
                  {industry.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Region" required error={errors.regionId}>
            <select
              value={form.regionId}
              onChange={(event) => updateField("regionId", event.target.value)}
              disabled={loadingOptions}
              aria-invalid={Boolean(errors.regionId)}
            >
              <option value="">Select region</option>
              {regions.map((region) => (
                <option key={region.id} value={region.id}>
                  {region.label || region.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Contact Name" error={errors.contactName}>
            <input
              value={form.contactName}
              onChange={(event) => updateField("contactName", event.target.value)}
              aria-invalid={Boolean(errors.contactName)}
            />
          </FormField>
          <FormField label="Business Email" error={errors.businessEmail}>
            <input
              type="email"
              value={form.businessEmail}
              onChange={(event) => updateField("businessEmail", event.target.value)}
              aria-invalid={Boolean(errors.businessEmail)}
            />
          </FormField>
        </div>
        <div className="customers-modal-actions">
          <button
            type="button"
            className="customers-modal-cancel"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn cliagent-btn-primary"
            disabled={saving || loadingOptions}
          >
            {saving ? "Saving..." : isEdit ? "Update Customer" : "Add Customer"}
          </button>
        </div>
      </form>
    </div>
  );
}
