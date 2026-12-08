import { useState } from "react";
import { api } from "../api.js";
import { Act, Async, Badge, Empty, fmtD, fmtDt, FilterBar, Head, LinkBtn, Pick, Th, Txt, useApp, useFilters, useQuery, useSort } from "../ui.jsx";

export function Users() {
  const f = useFilters({ q: "", role: "", status: "" });
  const [sort, onSort] = useSort("email");
  const q = useQuery("/users", { ...f.applied, sort: sort.key, dir: sort.dir });
  return (
    <>
      <Head title="Users" sub="Admin and staff accounts are created here; donors register themselves.">
        <LinkBtn to="/users/new" className="btn">+ Create staff account</LinkBtn>
      </Head>
      <FilterBar f={f}>
        <Txt label="Search email" f={f} k="q" />
        <Pick label="Role" f={f} k="role" options={["admin", "staff", "donor"].map((x) => [x, x])} />
        <Pick label="Status" f={f} k="status" options={["active", "inactive"].map((x) => [x, x])} />
      </FilterBar>
      <Async q={q}>{(rows) => (
        <div className="tablewrap"><table>
          <thead><tr><Th label="Email" k="email" sort={sort} onSort={onSort} /><Th label="Role" k="role" sort={sort} onSort={onSort} /><th>Hospital</th><Th label="Status" k="status" sort={sort} onSort={onSort} /><Th label="Created" k="created" sort={sort} onSort={onSort} /><th></th></tr></thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.user_id}>
                <td>{u.email}</td><td>{u.role}</td><td>{u.hospital || ""}</td><td><Badge v={u.status} /></td><td>{fmtD(u.created_at)}</td>
                <td className="actions">
                  <LinkBtn to={`/users/${u.user_id}/edit`}>Edit</LinkBtn>
                  <Act className="small danger" confirm="Delete this user?" run={() => api.del(`/users/${u.user_id}`)} done={q.reload}>Delete</Act>
                </td>
              </tr>
            ))}
            {!rows.length && <Empty cols={6}>No users match.</Empty>}
          </tbody>
        </table></div>
      )}</Async>
    </>
  );
}

export function Hospitals() {
  const opts = useQuery("/options");
  const f = useFilters({ q: "", city: "" });
  const [sort, onSort] = useSort("name");
  const q = useQuery("/hospitals", { ...f.applied, sort: sort.key, dir: sort.dir });
  return (
    <>
      <Head title="Hospitals"><LinkBtn to="/hospitals/new" className="btn">+ New hospital</LinkBtn></Head>
      <FilterBar f={f}>
        <Txt label="Search" f={f} k="q" />
        <Pick label="City" f={f} k="city" options={((opts.data && opts.data.hospital_cities) || []).map((c) => [c, c])} />
      </FilterBar>
      <Async q={q}>{(rows) => (
        <div className="tablewrap"><table>
          <thead><tr><Th label="Name" k="name" sort={sort} onSort={onSort} /><Th label="City" k="city" sort={sort} onSort={onSort} /><th>Phone</th><Th label="Requests" k="requests" sort={sort} onSort={onSort} /><th></th></tr></thead>
          <tbody>
            {rows.map((h) => (
              <tr key={h.hospital_id}>
                <td>{h.name}<br /><span className="muted">{h.address}</span></td><td>{h.city}</td><td>{h.phone}</td><td>{h.requests}</td>
                <td className="actions">
                  <LinkBtn to={`/hospitals/${h.hospital_id}/edit`}>Edit</LinkBtn>
                  <Act className="small danger" confirm="Delete this hospital?" run={() => api.del(`/hospitals/${h.hospital_id}`)} done={q.reload}>Delete</Act>
                </td>
              </tr>
            ))}
            {!rows.length && <Empty cols={5}>No hospitals found.</Empty>}
          </tbody>
        </table></div>
      )}</Async>
    </>
  );
}

function GroupRow({ g, reload }) {
  const [min, setMin] = useState(g.min_stock_level);
  return (
    <tr>
      <td><b>{g.group_name}</b></td><td>{g.available_units}</td><td>{g.reserved_units}</td>
      <td className="actions">
        <input type="number" min="0" value={min} onChange={(e) => setMin(e.target.value)} style={{ width: 80 }} />
        <Act className="small" run={() => api.put(`/blood-groups/${g.blood_group_id}`, { min_stock_level: min })} done={reload}>Save</Act>
      </td>
    </tr>
  );
}

export function BloodGroups() {
  const q = useQuery("/blood-groups");
  return (
    <>
      <h1>Blood groups</h1>
      <p className="sub">Set the minimum stock level. When available units drop below it, a trigger raises a low-stock alert.</p>
      <Async q={q}>{(rows) => (
        <div className="tablewrap"><table>
          <thead><tr><th>Group</th><th>Available now</th><th>Reserved</th><th>Minimum level</th></tr></thead>
          <tbody>{rows.map((g) => <GroupRow key={g.blood_group_id} g={g} reload={q.reload} />)}</tbody>
        </table></div>
      )}</Async>
    </>
  );
}

export function Alerts() {
  const { user } = useApp();
  const [showAll, setShowAll] = useState(false);
  const q = useQuery("/alerts", { show: showAll ? "all" : "open" });
  return (
    <>
      <Head title="Stock alerts" sub="Low-stock alerts are created and closed by a database trigger. Expiry alerts come from the daily refresh procedure.">
        <button className="ghost" onClick={() => setShowAll(!showAll)}>{showAll ? "Only open" : "Show all"}</button>
        {user.role === "admin" && <Act className="btn" run={() => api.post("/alerts/refresh")} done={q.reload}>Run daily refresh</Act>}
      </Head>
      <Async q={q}>{(rows) => (
        <div className="tablewrap"><table>
          <thead><tr><th>Group</th><th>Type</th><th>Units available</th><th>Raised</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.alert_id}>
                <td><b>{a.group_name}</b></td><td><Badge v={a.alert_type} /></td><td>{a.units_available}</td><td>{fmtDt(a.created_at)}</td>
                <td><Badge v={a.is_resolved ? "resolved" : "open"} /></td>
                <td>{user.role === "admin" && !a.is_resolved && <Act run={() => api.post(`/alerts/${a.alert_id}/resolve`)} done={q.reload}>Resolve</Act>}</td>
              </tr>
            ))}
            {!rows.length && <Empty cols={6}>No alerts.</Empty>}
          </tbody>
        </table></div>
      )}</Async>
    </>
  );
}
