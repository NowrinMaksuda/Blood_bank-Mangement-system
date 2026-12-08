import { api } from "../api.js";
import { Act, Async, Badge, Empty, fmtD, fmtDt, FilterBar, Head, LinkBtn, Pick, StockTile, Th, Txt, useApp, useFilters, useQuery, useSort } from "../ui.jsx";

const opt = (list) => list.map((x) => [x, x]);

export function Donors() {
  const { user } = useApp();
  const opts = useQuery("/options");
  const o = opts.data || { groups: [], donor_cities: [] };
  const f = useFilters({ q: "", group: "", city: "", eligible: "" });
  const [sort, onSort] = useSort("name");
  const q = useQuery("/donors", { ...f.applied, sort: sort.key, dir: sort.dir });
  return (
    <>
      <h1>Donors</h1>
      <p className="sub">Search, filter and sort donors. Staff can use this to find eligible donors quickly.</p>
      <FilterBar f={f}>
        <Txt label="Name or phone" f={f} k="q" />
        <Pick label="Blood group" f={f} k="group" options={o.groups.map((g) => [g.blood_group_id, g.group_name])} />
        <Pick label="City" f={f} k="city" options={opt(o.donor_cities)} />
        <Pick label="Eligible" f={f} k="eligible" all="any" options={opt(["yes", "no"])} />
      </FilterBar>
      <Async q={q}>{(rows) => (
        <div className="tablewrap"><table>
          <thead><tr><Th label="Name" k="name" sort={sort} onSort={onSort} /><Th label="Group" k="group" sort={sort} onSort={onSort} /><Th label="City" k="city" sort={sort} onSort={onSort} /><th>Phone</th><Th label="Last donation" k="last" sort={sort} onSort={onSort} /><Th label="Donations" k="donations" sort={sort} onSort={onSort} /><th>Eligible</th><th></th></tr></thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.donor_id}>
                <td>{d.full_name}{d.status === "inactive" && <> <Badge v="inactive" /></>}</td><td><b>{d.group_name}</b></td><td>{d.city}</td><td>{d.phone}</td>
                <td>{fmtD(d.last_donation_date) || "-"}</td><td>{d.donations}</td><td><Badge v={d.is_eligible ? "ok" : "no"} /></td>
                <td className="actions">
                  <LinkBtn to={`/donations/new?donor_id=${d.donor_id}`}>+ Donation</LinkBtn>
                  {user.role === "admin" && (
                    <>
                      <LinkBtn to={`/donors/${d.donor_id}/edit`}>Edit</LinkBtn>
                      <Act className="small danger" confirm="Delete this donor and their login?" run={() => api.del(`/donors/${d.donor_id}`)} done={q.reload}>Delete</Act>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {!rows.length && <Empty cols={8}>No donors match.</Empty>}
          </tbody>
        </table></div>
      )}</Async>
    </>
  );
}

export function Donations() {
  const { user } = useApp();
  const f = useFilters({ q: "", status: "", from: "", to: "" });
  const [sort, onSort] = useSort("date", "desc");
  const q = useQuery("/donations", { ...f.applied, sort: sort.key, dir: sort.dir });
  const setStatus = (id, status) => () => api.put(`/donations/${id}/status`, { status });
  return (
    <>
      <Head title="Donations"><LinkBtn to="/donations/new" className="btn">+ Record donation</LinkBtn></Head>
      <FilterBar f={f}>
        <Txt label="Donor name" f={f} k="q" />
        <Pick label="Status" f={f} k="status" options={opt(["completed", "pending", "rejected"])} />
        <Txt label="From" f={f} k="from" type="date" />
        <Txt label="To" f={f} k="to" type="date" />
      </FilterBar>
      <Async q={q}>{(rows) => (
        <div className="tablewrap"><table>
          <thead><tr><Th label="Date" k="date" sort={sort} onSort={onSort} /><Th label="Donor" k="donor" sort={sort} onSort={onSort} /><Th label="Group" k="group" sort={sort} onSort={onSort} /><Th label="ml" k="ml" sort={sort} onSort={onSort} /><Th label="Hb" k="hb" sort={sort} onSort={onSort} /><th>Status</th><th></th></tr></thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.donation_id}>
                <td>{fmtD(d.donation_date)}</td><td>{d.full_name}</td><td><b>{d.group_name}</b></td><td>{d.volume_ml}</td><td>{d.hemoglobin}</td><td><Badge v={d.status} /></td>
                <td className="actions">
                  {d.status === "pending" && (
                    <>
                      <Act className="small" run={setStatus(d.donation_id, "completed")} done={q.reload}>Complete</Act>
                      <Act run={setStatus(d.donation_id, "rejected")} done={q.reload}>Reject</Act>
                    </>
                  )}
                  {user.role === "admin" && <Act className="small danger" confirm="Delete this donation and its blood unit?" run={() => api.del(`/donations/${d.donation_id}`)} done={q.reload}>Delete</Act>}
                </td>
              </tr>
            ))}
            {!rows.length && <Empty cols={7}>No donations match.</Empty>}
          </tbody>
        </table></div>
      )}</Async>
    </>
  );
}

export function Stock() {
  const { user } = useApp();
  const opts = useQuery("/options");
  const groups = (opts.data && opts.data.groups) || [];
  const f = useFilters({ q: "", group: "", status: "", days: "" });
  const [sort, onSort] = useSort("expiry");
  const q = useQuery("/stock", { ...f.applied, sort: sort.key, dir: sort.dir });
  return (
    <>
      <h1>Blood stock</h1>
      <p className="sub">Every blood bag with its expiry date. Each unit comes from exactly one donation.</p>
      <Async q={q}>{(d) => (
        <>
          <div className="tiles">{d.summary.map((s) => <StockTile key={s.group_name} s={s} />)}</div>
          <FilterBar f={f}>
            <Txt label="Search donor / location" f={f} k="q" />
            <Pick label="Group" f={f} k="group" options={groups.map((g) => [g.blood_group_id, g.group_name])} />
            <Pick label="Status" f={f} k="status" options={opt(["available", "reserved", "used", "expired"])} />
            <Pick label="Expires within" f={f} k="days" all="any" options={[3, 7, 14, 30].map((n) => [n, `${n} days`])} />
          </FilterBar>
          <div className="tablewrap"><table>
            <thead><tr><Th label="Group" k="group" sort={sort} onSort={onSort} /><th>Donor</th><Th label="Collected" k="collected" sort={sort} onSort={onSort} /><Th label="Expiry" k="expiry" sort={sort} onSort={onSort} /><th>Days left</th><Th label="Status" k="status" sort={sort} onSort={onSort} /><th>Location</th>{user.role === "admin" && <th></th>}</tr></thead>
            <tbody>
              {d.rows.map((u) => (
                <tr key={u.unit_id}>
                  <td><b>{u.group_name}</b></td><td>{u.donor}</td><td>{fmtD(u.collected_date)}</td><td>{fmtD(u.expiry_date)}</td>
                  <td>{u.days_left >= 0 ? u.days_left : "-"}</td><td><Badge v={u.status} /></td><td>{u.storage_location}</td>
                  {user.role === "admin" && (
                    <td className="actions">
                      <LinkBtn to={`/units/${u.unit_id}/edit`}>Edit</LinkBtn>
                      <Act className="small danger" confirm="Delete this unit?" run={() => api.del(`/units/${u.unit_id}`)} done={q.reload}>Delete</Act>
                    </td>
                  )}
                </tr>
              ))}
              {!d.rows.length && <Empty cols={8}>No units match.</Empty>}
            </tbody>
          </table></div>
        </>
      )}</Async>
    </>
  );
}

export function Requests() {
  const { user } = useApp();
  const opts = useQuery("/options");
  const o = opts.data || { groups: [], hospitals: [] };
  const f = useFilters({ hospital: "", group: "", status: "", urgency: "" });
  const [sort, onSort] = useSort("required");
  const q = useQuery("/requests", { ...f.applied, sort: sort.key, dir: sort.dir });
  return (
    <>
      <Head title={user.role === "admin" ? "Blood requests" : "My hospital's requests"}>
        {user.role === "staff" && <LinkBtn to="/requests/new" className="btn">+ New request</LinkBtn>}
      </Head>
      <FilterBar f={f}>
        {user.role === "admin" && <Pick label="Hospital" f={f} k="hospital" options={o.hospitals.map((h) => [h.hospital_id, h.name])} />}
        <Pick label="Group" f={f} k="group" options={o.groups.map((g) => [g.group_name, g.group_name])} />
        <Pick label="Status" f={f} k="status" options={opt(["pending", "fulfilled", "cancelled"])} />
        <Pick label="Urgency" f={f} k="urgency" options={opt(["normal", "urgent", "critical"])} />
      </FilterBar>
      <Async q={q}>{(rows) => (
        <div className="tablewrap"><table>
          <thead><tr><Th label="Hospital" k="hospital" sort={sort} onSort={onSort} /><Th label="Group" k="group" sort={sort} onSort={onSort} /><Th label="Units" k="units" sort={sort} onSort={onSort} /><th>Allocated</th><Th label="Urgency" k="urgency" sort={sort} onSort={onSort} /><Th label="Status" k="status" sort={sort} onSort={onSort} /><Th label="Required by" k="required" sort={sort} onSort={onSort} /><th></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.request_id}>
                <td>{r.hospital}</td><td><b>{r.group_name}</b></td><td>{r.units_needed}</td><td>{r.units_allocated}</td>
                <td><Badge v={r.urgency} /></td><td><Badge v={r.status} /></td><td>{fmtDt(r.required_by)}</td>
                <td><LinkBtn to={`/requests/${r.request_id}`}>Open</LinkBtn></td>
              </tr>
            ))}
            {!rows.length && <Empty cols={8}>No requests match.</Empty>}
          </tbody>
        </table></div>
      )}</Async>
    </>
  );
}
