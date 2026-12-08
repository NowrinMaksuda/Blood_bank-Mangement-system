import { api } from "../api.js";
import { Link } from "../router.jsx";
import { Act, Async, Badge, Empty, fmtD, fmtDt, Head, Icon, StockTile, useApp, useQuery } from "../ui.jsx";

const Stat = ({ n, label, icon = "activity", tone = "red" }) => (
  <div className={"card stat " + tone}><span className="stat-icon"><Icon name={icon} size={20} /></span><div><b>{n}</b><span>{label}</span></div></div>
);

function RequestsTable({ rows, showHospital }) {
  return (
    <div className="tablewrap"><table>
      <thead><tr><th>#</th>{showHospital && <th>Hospital</th>}<th>Group</th><th>Units</th><th>Allocated</th><th>Urgency</th>{!showHospital && <th>Status</th>}<th>Required by</th><th></th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.request_id}>
            <td>{r.request_id}</td>{showHospital && <td>{r.hospital}</td>}<td>{r.group_name}</td><td>{r.units_needed}</td><td>{r.units_allocated}</td>
            <td><Badge v={r.urgency} /></td>{!showHospital && <td><Badge v={r.status} /></td>}<td>{fmtDt(r.required_by)}</td>
            <td><Link to={`/requests/${r.request_id}`}>Open</Link></td>
          </tr>
        ))}
        {!rows.length && <Empty cols={8}>{showHospital ? "No open requests." : "No requests yet."}</Empty>}
      </tbody>
    </table></div>
  );
}

export function AdminDashboard() {
  const q = useQuery("/dashboard/admin");
  return (
    <Async q={q}>{(d) => (
      <>
        <h1>Admin dashboard</h1><p className="sub">Overview of donors, stock and requests</p>
        <div className="grid">
          <Stat n={d.stats.donors} label="registered donors" icon="users" />
          <Stat n={d.stats.eligible} label="eligible to donate today" icon="check" tone="green" />
          <Stat n={d.stats.units} label="usable blood units" icon="box" />
          <Stat n={d.stats.open_requests} label="open requests" icon="clock" tone="amber" />
          <Stat n={d.stats.alerts} label="open stock alerts" icon="bell" tone="amber" />
          <Stat n={d.stats.hospitals} label="hospitals" icon="building" tone="blue" />
        </div>

        <h2>Stock by blood group</h2>
        <div className="tiles">{d.stock.map((s) => <StockTile key={s.group_name} s={s} />)}</div>

        <div className="grid two">
          <div><h2>Requests by status</h2><div className="tablewrap"><table>
            <thead><tr><th>Status</th><th>Requests</th><th>Units requested</th><th>Units allocated</th></tr></thead>
            <tbody>{d.by_status.map((r) => <tr key={r.status}><td><Badge v={r.status} /></td><td>{r.n}</td><td>{r.units_requested}</td><td>{r.units_allocated}</td></tr>)}</tbody>
          </table></div>
            <p className="sub">Pending = still waiting for units. Fulfilled = all requested units allocated. Cancelled requests hold no units.</p></div>
          <div><h2>Completed donations per month</h2><div className="tablewrap"><table>
            <thead><tr><th>Month</th><th>Donations</th><th>Blood (ml)</th></tr></thead>
            <tbody>{d.monthly.map((m) => <tr key={m.month}><td>{m.month}</td><td>{m.n}</td><td>{m.ml}</td></tr>)}</tbody>
          </table></div></div>
          <div><h2>Donors by city</h2><div className="tablewrap"><table>
            <thead><tr><th>City</th><th>Donors</th></tr></thead>
            <tbody>{d.cities.map((c) => <tr key={c.city}><td>{c.city}</td><td>{c.n}</td></tr>)}</tbody>
          </table></div></div>
          <div><h2>Open alerts</h2><div className="tablewrap"><table>
            <thead><tr><th>Group</th><th>Type</th><th>Units</th></tr></thead>
            <tbody>
              {d.alerts.map((a) => <tr key={a.alert_id}><td>{a.group_name}</td><td><Badge v={a.alert_type} /></td><td>{a.units_available}</td></tr>)}
              {!d.alerts.length && <Empty cols={3}>No open alerts.</Empty>}
            </tbody>
          </table></div>
            <p><Link to="/alerts">All alerts</Link></p></div>
        </div>

        <h2>Most urgent open requests</h2>
        <RequestsTable rows={d.urgent} showHospital />
      </>
    )}</Async>
  );
}

export function StaffDashboard() {
  const { user } = useApp();
  const q = useQuery("/dashboard/staff");
  return (
    <Async q={q}>{(d) => (
      <>
        <Head title={user.name} sub="Hospital staff dashboard"><Link to="/requests/new" className="btn">+ New blood request</Link></Head>
        <div className="grid">
          <Stat n={d.stats.total} label="requests raised" icon="list" tone="blue" />
          <Stat n={d.stats.open} label="still open" icon="clock" tone="amber" />
          <Stat n={d.stats.fulfilled} label="fulfilled" icon="check" tone="green" />
          <Stat n={d.stats.cancelled} label="cancelled" icon="close" tone="red" />
        </div>
        <h2>My recent requests</h2>
        <RequestsTable rows={d.recent} />
        <h2>Blood stock right now</h2>
        <div className="tiles">{d.stock.map((s) => <StockTile key={s.group_name} s={s} />)}</div>
      </>
    )}</Async>
  );
}

export function DonorDashboard() {
  const q = useQuery("/dashboard/donor");
  return (
    <Async q={q}>{(d) => {
      const p = d.profile;
      const answer = (cid, response) => () => api.put(`/contacts/${cid}/response`, { response });
      return (
        <>
          <div className="banner">
            <div><h2>Every donation can save up to three lives.</h2><p>Thank you for being part of the BloodBridge donor community. Hospitals contact you here when your blood group is urgently needed.</p></div>
            <img src="/img/awareness-banner.svg" alt="Blood bag with a heart" width="260" height="130" loading="lazy" />
          </div>
          <Head title={`Hello, ${p.full_name}`} sub={<>Blood group <b>{p.group_name}</b> · {p.city}</>}>
            <Link to={`/donors/${p.donor_id}/edit`} className="btn ghost">Edit my profile</Link>
          </Head>
          <div className="grid">
            <Stat n={d.stats.donations} label="completed donations" icon="heart" />
            <Stat n={d.stats.ml} label="ml of blood given" icon="activity" tone="blue" />
            <Stat icon="check" tone={p.can_donate_now ? "green" : "amber"} n={p.can_donate_now ? "Yes" : "Not yet"} label={p.can_donate_now ? "you can donate now" : `next eligible on ${fmtD(p.next_eligible)}`} />
          </div>

          <h2>Emergency calls for me</h2>
          <div className="tablewrap"><table>
            <thead><tr><th>Hospital</th><th>Urgency</th><th>Units</th><th>Needed by</th><th>Phone</th><th>My answer</th></tr></thead>
            <tbody>
              {d.calls.map((c) => (
                <tr key={c.contact_id}>
                  <td>{c.hospital}, {c.city}</td><td><Badge v={c.urgency} /></td><td>{c.units_needed}</td><td>{fmtDt(c.required_by)}</td><td>{c.phone}</td>
                  <td className="actions"><Badge v={c.response} />
                    {c.request_status === "pending" && (
                      <>
                        <Act className="small" run={answer(c.contact_id, "accepted")} done={q.reload}>I can donate</Act>
                        <Act run={answer(c.contact_id, "declined")} done={q.reload}>Cannot</Act>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {!d.calls.length && <Empty cols={6}>Nobody has contacted you yet.</Empty>}
            </tbody>
          </table></div>

          <h2>Open requests for {p.group_name}</h2>
          <div className="tablewrap"><table>
            <thead><tr><th>Hospital</th><th>City</th><th>Units</th><th>Urgency</th><th>Needed by</th></tr></thead>
            <tbody>
              {d.needed.map((n, i) => <tr key={i}><td>{n.hospital}</td><td>{n.city}</td><td>{n.units_needed}</td><td><Badge v={n.urgency} /></td><td>{fmtDt(n.required_by)}</td></tr>)}
              {!d.needed.length && <Empty cols={5}>No open requests for your blood group.</Empty>}
            </tbody>
          </table></div>

          <h2>My donation history</h2>
          <div className="tablewrap"><table>
            <thead><tr><th>Date</th><th>Volume (ml)</th><th>Hemoglobin</th><th>Status</th></tr></thead>
            <tbody>
              {d.history.map((h) => <tr key={h.donation_id}><td>{fmtD(h.donation_date)}</td><td>{h.volume_ml}</td><td>{h.hemoglobin}</td><td><Badge v={h.status} /></td></tr>)}
              {!d.history.length && <Empty cols={4}>No donations recorded yet.</Empty>}
            </tbody>
          </table></div>
        </>
      );
    }}</Async>
  );
}
