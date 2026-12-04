import React, { useEffect, useState } from "react";
import {
  getIndustries,
  getRegions,
  resolveIndustryName,
  resolveRegionName,
} from "./customerService";

const DETAIL_SECTIONS = [
  {
    id: "user_info",
    title: "User Info",
    fields: [
      { key: "contactName", label: "Contact Name" },
      { key: "designation", label: "Designation" },
      { key: "businessEmail", label: "Business Email" },
      { key: "phone", label: "Phone" },
    ],
  },
  {
    id: "customer_details",
    title: "Customer Details",
    fields: [
      { key: "customerName", label: "Customer Name" },
      { key: "customerCode", label: "Customer ID" },
      { key: "industry", label: "Industry" },
      { key: "region", label: "Region" },
      { key: "status", label: "Status" },
      { key: "description", label: "Description" },
      { key: "website", label: "Website" },
    ],
  },
  {
    id: "address",
    title: "Address",
    fields: [
      { key: "addressLine1", label: "Address Line 1" },
      { key: "addressLine2", label: "Address Line 2" },
      { key: "city", label: "City" },
      { key: "stateProvince", label: "State / Province" },
      { key: "country", label: "Country" },
      { key: "postalCode", label: "Postal Code" },
    ],
  },
  {
    id: "additional",
    title: "Additional Details",
    fields: [
      { key: "notes", label: "Notes" },
      { key: "createdBy", label: "Created By" },
      { key: "createdOn", label: "Created On" },
    ],
  },
];

function displayValue(value) {
  if (value == null || value === "") return "—";
  return String(value);
}

function formatDateTime(value) {
  if (value == null || value === "") return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString();
}

function formatPhone(customer) {
  const code = customer?.phoneCountryCode;
  const number = customer?.phoneNumber;
  if ((code == null || code === "") && (number == null || number === "")) {
    return "—";
  }
  return [code, number].filter((part) => part != null && part !== "").join(" ");
}

export default function ViewCustomerModal({ open, onClose, customer = null }) {
  const [industryName, setIndustryName] = useState("");
  const [regionName, setRegionName] = useState("");

  useEffect(() => {
    if (!open || !customer) return undefined;
    let active = true;
    setIndustryName("");
    setRegionName("");

    Promise.allSettled([getIndustries(), getRegions()]).then(
      ([industryResult, regionResult]) => {
        if (!active) return;

        if (industryResult.status === "fulfilled") {
          setIndustryName(
            resolveIndustryName(customer.industryId, industryResult.value),
          );
        }

        if (regionResult.status === "fulfilled") {
          setRegionName(
            resolveRegionName(
              customer.regionId,
              regionResult.value?.data ?? regionResult.value,
            ),
          );
        }
      },
    );

    return () => {
      active = false;
    };
  }, [open, customer]);

  if (!open || !customer) return null;

  const values = {
    ...customer,
    industry: industryName,
    region: regionName,
    phone: formatPhone(customer),
    createdOn: formatDateTime(customer.createdOn),
  };

  return (
    <div className="customers-modal-backdrop" onClick={onClose}>
      <div
        className="customers-modal customers-modal--view"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="view-customer-title"
      >
        <h2 id="view-customer-title" className="customers-modal-title">
          Customer Details
        </h2>

        <div className="customers-view-sections">
          {DETAIL_SECTIONS.map((section) => (
            <section key={section.id} className="customers-view-section">
              <h3 className="customers-view-section-title">{section.title}</h3>
              <div className="customers-view-grid">
                {section.fields.map((field) => (
                  <div key={field.key} className="customers-view-item">
                    <span className="customers-view-label">{field.label}</span>
                    <span className="customers-view-value">
                      {displayValue(values[field.key])}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        <div className="customers-modal-actions">
          <button
            type="button"
            className="customers-modal-cancel"
            onClick={onClose}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
