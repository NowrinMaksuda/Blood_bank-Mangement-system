// All "new" and "edit" pages. Each one only describes its fields and the API call.
import { api } from "../api.js";
import FormPage from "../FormPage.jsx";
import { currentParams } from "../router.jsx";
import { fmtD, useApp } from "../ui.jsx";

const sel = (list) => list.map((x) => [x, x]);
const URGENCY = sel(["normal", "urgent", "critical"]);
const hospitalOptions = (hospitals) => [["", "-"], ...hospitals.map((h) => [String(h.hospital_id), h.name])];

// ---------------- users ----------------
const userFields = ({ options, record }, isNew) => [
  { name: "email", label: "Email", type: "email", value: record?.email },
  { name: "role", label: "Role", type: "select", value: record?.role || "staff", options: record?.role === "donor" ? [["donor", "donor"]] : sel(["admin", "staff"]) },
  { name: "hospital_id", label: "Hospital (required for staff)", type: "select", required: false, value: record?.hospital_id ? String(record.hospital_id) : "", options: hospitalOptions(options.hospitals) },
  { name: "status", label: "Status", type: "select", value: record?.status || "active", options: sel(["active", "inactive"]) },
  { name: "password", label: isNew ? "Password (min 6 characters)" : "New password (leave empty to keep)", type: "password", required: isNew },
];

export function UserNew() {
  return <FormPage title="Create staff / admin account" back="/users" note="Staff accounts need a hospital. The person can log in straight away with this email and password. Donors create their own account on the Register page."
    load={async () => ({ options: await api.get("/options") })} buildFields={(d) => userFields(d, true)}
    save={(v) => api.post("/users", v)} />;
}

export function UserEdit({ params }) {
  return <FormPage title={`Edit user #${params.id}`} back="/users"
    load={async () => ({ options: await api.get("/options"), record: await api.get("/users/" + params.id) })} buildFields={(d) => userFields(d, false)}
    save={(v) => api.put("/users/" + params.id, v)} />;
}

// ---------------- hospitals ----------------
const hospitalFields = (h) => [
  { name: "name", label: "Hospital name", value: h?.name },
  { name: "city", label: "City", value: h?.city },
  { name: "address", label: "Address", type: "textarea", required: false, value: h?.address },
  { name: "phone", label: "Phone", required: false, value: h?.phone },
];

export function HospitalNew() {
  return <FormPage title="New hospital" back="/hospitals" buildFields={() => hospitalFields()} save={(v) => api.post("/hospitals", v)} />;
}

export function HospitalEdit({ params }) {
  return <FormPage title={`Edit hospital #${params.id}`} back="/hospitals"
    load={() => api.get("/hospitals/" + params.id)} buildFields={hospitalFields} save={(v) => api.put("/hospitals/" + params.id, v)} />;
}

// ---------------- donor profile ----------------
export function DonorEdit({ params }) {
  const { user } = useApp();
  const back = user.role === "donor" ? "/donor" : "/donors";
  return <FormPage title="Edit donor profile" back={back}
    load={async () => ({ options: await api.get("/options"), record: await api.get("/donors/" + params.id) })}
    buildFields={({ options, record: d }) => [
      { name: "full_name", label: "Full name", value: d.full_name },
      { name: "gender", label: "Gender", type: "select", value: d.gender, options: sel(["male", "female", "other"]) },
      { name: "date_of_birth", label: "Date of birth", type: "date", value: fmtD(d.date_of_birth) },
      { name: "blood_group_id", label: "Blood group", type: "select", value: String(d.blood_group_id), options: options.groups.map((g) => [String(g.blood_group_id), g.group_name]) },
      { name: "phone", label: "Phone", required: false, value: d.phone },
      { name: "city", label: "City", value: d.city },
    ]}
    save={(v) => api.put("/donors/" + params.id, v)} />;
}

// ---------------- donation ----------------
export function DonationNew() {
  return <FormPage title="Record a donation" back="/donations"
    note="Rules enforced by the database: 90 days between completed donations, hemoglobin of at least 12.5 for a completed donation."
    load={async () => ({ donors: await api.get("/donor-options") })}
    buildFields={({ donors }) => [
      { name: "donor_id", label: "Donor", type: "select", value: currentParams().donor_id || String(donors[0]?.donor_id ?? ""), options: donors.map((x) => [String(x.donor_id), `${x.full_name} (${x.group_name}, ${x.city})`]) },
      { name: "donation_date", label: "Donation date", type: "date", value: new Date().toISOString().slice(0, 10) },
      { name: "volume_ml", label: "Volume (ml)", type: "number", value: 450, min: 300, max: 500 },
      { name: "hemoglobin", label: "Hemoglobin (g/dL)", type: "number", value: "13.5", step: "0.1", min: 5, max: 25 },
      { name: "status", label: "Status", type: "select", value: "completed", options: sel(["completed", "rejected", "pending"]) },
    ]}
    save={(v) => api.post("/donations", v)} />;
}

// ---------------- blood unit ----------------
export function UnitEdit({ params }) {
  return <FormPage title={`Edit blood unit #${params.id}`} back="/stock"
    load={() => api.get("/units/" + params.id)}
    buildFields={(u) => [
      { name: "status", label: "Status", type: "select", value: u.status, options: sel(["available", "reserved", "used", "expired"]) },
      { name: "storage_location", label: "Storage location", required: false, value: u.storage_location },
      { name: "expiry_date", label: "Expiry date", type: "date", value: fmtD(u.expiry_date) },
    ]}
    save={(v) => api.put("/units/" + params.id, v)} />;
}

// ---------------- blood requests ----------------
export function RequestNew() {
  return <FormPage title="New blood request" back="/requests"
    load={() => api.get("/options")}
    buildFields={(o) => [
      { name: "blood_group_id", label: "Blood group needed", type: "select", value: String(o.groups[0].blood_group_id), options: o.groups.map((g) => [String(g.blood_group_id), g.group_name]) },
      { name: "units_needed", label: "Units needed", type: "number", value: 1, min: 1, max: 50 },
      { name: "urgency", label: "Urgency", type: "select", value: "normal", options: URGENCY },
      { name: "required_by", label: "Required by", type: "datetime-local" },
    ]}
    save={(v) => api.post("/requests", v)} />;
}

export function RequestEdit({ params }) {
  return <FormPage title={`Edit request #${params.id}`} back={`/requests/${params.id}`}
    load={async () => (await api.get("/requests/" + params.id)).request}
    buildFields={(r) => [
      { name: "units_needed", label: "Units needed", type: "number", value: r.units_needed, min: 1, max: 50 },
      { name: "urgency", label: "Urgency", type: "select", value: r.urgency, options: URGENCY },
      { name: "required_by", label: "Required by", type: "datetime-local", value: String(r.required_by).slice(0, 16).replace(" ", "T") },
    ]}
    save={(v) => api.put("/requests/" + params.id, v)} />;
}
