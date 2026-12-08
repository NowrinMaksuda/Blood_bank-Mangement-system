import { useState } from "react";
import { api } from "../api.js";
import { navigate } from "../router.jsx";
import { Act, Async, Badge, Empty, fmtD, fmtDt, Head, LinkBtn, useQuery } from "../ui.jsx";

export default function RequestDetail({ params }) {
  const id = params.id;
  const [allCities, setAllCities] = useState(false);
  const q = useQuery("/requests/" + id, { all_cities: allCities ? 1 : "" });
  const respond = (cid, response) => () => api.put(`/contacts/${cid}/response`, { response });

  return (
    <Async q={q}>{(d) => {
      const r = d.request;
      return (
        <>
          <Head title={`${r.group_name} blood request · ${r.units_needed} unit(s)`}
            sub={<>{r.hospital}, {r.city} · needed by {fmtDt(r.required_by)} · <Badge v={r.urgency} /> <Badge v={r.status} /> · {r.units_allocated}/{r.units_needed} allocated</>}>
            <LinkBtn to="/requests" className="btn ghost">Back</LinkBtn>
            {d.is_open && (
              <>
                <LinkBtn to={`/requests/${id}/edit`} className="btn ghost">Edit</LinkBtn>
                <Act className="btn" run={() => api.post(`/requests/${id}/allocate`)} done={q.reload}>Allocate stock</Act>
                <Act className="danger" confirm="Cancel this request and release its units?" run={() => api.post(`/requests/${id}/cancel`)} done={q.reload}>Cancel request</Act>
              </>
            )}
            {["pending", "cancelled"].includes(r.status) && (
              <Act className="danger" confirm="Delete this request?" run={() => api.del(`/requests/${id}`)} done={() => navigate("/requests")}>Delete</Act>
            )}
          </Head>

          <h2>Allocated units</h2>
          <div className="tablewrap"><table>
            <thead><tr><th>Group</th><th>Donor</th><th>Expiry</th><th>Allocated at</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {d.allocations.map((a) => (
                <tr key={a.allocation_id}>
                  <td>{a.group_name}</td><td>{a.donor}</td><td>{fmtD(a.expiry_date)}</td><td>{fmtDt(a.allocated_at)}</td><td><Badge v={a.status} /></td>
                  <td className="actions">
                    {a.status === "reserved" && (
                      <>
                        <Act className="small" run={() => api.post(`/allocations/${a.allocation_id}/issued`)} done={q.reload}>Issue to hospital</Act>
                        <Act run={() => api.post(`/allocations/${a.allocation_id}/released`)} done={q.reload}>Release</Act>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {!d.allocations.length && <Empty cols={6}>No units allocated yet. "Allocate stock" picks the oldest-expiry matching units first.</Empty>}
            </tbody>
          </table></div>

          <h2>Donors contacted</h2>
          <div className="tablewrap"><table>
            <thead><tr><th>Donor</th><th>Phone</th><th>City</th><th>Contacted</th><th>Response</th><th></th></tr></thead>
            <tbody>
              {d.contacts.map((c) => (
                <tr key={c.contact_id}>
                  <td>{c.full_name}</td><td>{c.phone}</td><td>{c.city}</td><td>{fmtDt(c.contacted_at)}</td><td><Badge v={c.response} /></td>
                  <td className="actions">
                    {["accepted", "declined", "no_response"].filter((s) => s !== c.response).map((s) => (
                      <Act key={s} run={respond(c.contact_id, s)} done={q.reload}>{s.replace("_", " ")}</Act>
                    ))}
                  </td>
                </tr>
              ))}
              {!d.contacts.length && <Empty cols={6}>Nobody contacted yet.</Empty>}
            </tbody>
          </table></div>

          {d.is_open && (
            <>
              <h2>Emergency matching: eligible donors ({r.group_name}, {d.same_city ? "in " + r.city : "all cities"})</h2>
              <p className="note">Same blood group, active account, 90 days since last donation, not yet contacted.{" "}
                <a role="button" style={{ cursor: "pointer" }} onClick={() => setAllCities(d.same_city)}>
                  {d.same_city ? "Search all cities" : `Only ${r.city}`}
                </a></p>
              <div className="tablewrap"><table>
                <thead><tr><th>Donor</th><th>Phone</th><th>City</th><th>Last donation</th><th>Days since</th><th></th></tr></thead>
                <tbody>
                  {d.matches.map((m) => (
                    <tr key={m.donor_id}>
                      <td>{m.full_name}</td><td>{m.phone}</td><td>{m.city}</td><td>{fmtD(m.last_donation_date) || "never"}</td>
                      <td>{m.days_since_donation ?? "-"}</td>
                      <td><Act className="small" run={() => api.post(`/requests/${id}/contact/${m.donor_id}`)} done={q.reload}>Contact</Act></td>
                    </tr>
                  ))}
                  {!d.matches.length && <Empty cols={6}>No eligible donors found.</Empty>}
                </tbody>
              </table></div>
            </>
          )}
        </>
      );
    }}</Async>
  );
}
