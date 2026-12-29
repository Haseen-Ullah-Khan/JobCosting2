import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { addJobCost, addTimeEntry, reviewSubmission } from "@/app/actions";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

type Props = { params: Promise<{ jobId: string }> };
const money = (amount: number, currency: string) => new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(amount || 0);
const date = (value: string | null) => value ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(`${value}T12:00:00`)) : "Not set";

export default async function JobDetailPage({ params }: Props) {
  const { jobId } = await params;
  if (!isSupabaseConfigured()) redirect("/login?setup=1");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("business_memberships").select("business_id,role").eq("user_id", user.id).limit(1).maybeSingle();
  if (!membership) redirect("/setup");
  const isOwner = membership.role === "owner";

  const [{ data: job }, { data: business }, { data: financial }, { data: costData }, { data: timeData }, { data: assignmentData }, { data: rateData }, { data: memberData }] = await Promise.all([
    supabase.from("jobs").select("id,business_id,name,customer_name,notes,status,start_date,due_date").eq("id", jobId).eq("business_id", membership.business_id).maybeSingle(),
    supabase.from("businesses").select("currency").eq("id", membership.business_id).single(),
    isOwner ? supabase.from("job_financials").select("price,cost_limit").eq("job_id", jobId).eq("business_id", membership.business_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("job_costs").select("id,created_by,category,amount,description,reference,occurred_on,review_status").eq("job_id", jobId).eq("business_id", membership.business_id).order("occurred_on", { ascending: false }),
    supabase.from("time_entries").select("id,worker_id,work_date,hours,notes,review_status").eq("job_id", jobId).eq("business_id", membership.business_id).order("work_date", { ascending: false }),
    supabase.from("job_assignments").select("worker_id").eq("job_id", jobId).eq("business_id", membership.business_id),
    isOwner ? supabase.from("worker_rates").select("worker_id,hourly_cost").eq("business_id", membership.business_id) : Promise.resolve({ data: [] }),
    isOwner ? supabase.from("business_memberships").select("user_id,email,display_name").eq("business_id", membership.business_id).eq("role", "worker") : Promise.resolve({ data: [] }),
  ]);
  if (!job) notFound();
  const costs = costData ?? [];
  const times = timeData ?? [];
  const assignments = assignmentData ?? [];
  const rates = rateData ?? [];
  const members = memberData ?? [];
  const currency = business?.currency || "USD";
  const rateByWorker = new Map(rates.map((row) => [row.worker_id, Number(row.hourly_cost)]));
  const memberById = new Map(members.map((row) => [row.user_id, row.display_name || row.email]));
  const approvedCosts = costs.filter((cost) => cost.review_status === "approved");
  const approvedTimes = times.filter((entry) => entry.review_status === "approved");
  const directCosts = approvedCosts.reduce((sum, cost) => sum + Number(cost.amount), 0);
  const laborCosts = isOwner ? approvedTimes.reduce((sum, entry) => sum + Number(entry.hours) * (rateByWorker.get(entry.worker_id) || 0), 0) : 0;
  const unpricedHours = approvedTimes.some((entry) => !rateByWorker.has(entry.worker_id));
  const spent = directCosts + laborCosts;

  return <div className="app-shell"><aside className="sidebar">
    <Link className="brand" href="/jobs"><span className="brand-mark">J<b>+</b></span><span><span className="brand-name">Job<span>Track</span></span><span className="brand-tag">JOBS &amp; COSTS</span></span></Link>
    <div className="business-card">YOUR BUSINESS<strong>Job detail</strong>{isOwner ? "Owner account" : "Worker account"}</div>
    <nav className="nav"><Link href="/jobs">← &nbsp; All jobs</Link><a href="#costs">＋ &nbsp; Costs</a>{!isOwner && <a href="#hours">◷ &nbsp; Hours</a>}</nav>
    <div className="sidebar-note"><strong>Keep costs up to date</strong>Record costs and hours as you go. The job picture gets clearer for everyone.</div>
  </aside><main className="main"><header className="topbar"><div className="crumb"><Link href="/jobs">Jobs</Link> &nbsp;/&nbsp; <strong>{job.name}</strong></div><span className="badge badge-active">{job.status === "active" ? "In progress" : job.status === "quoted" ? "Quote sent" : job.status === "completed" ? "Finished" : "Archived"}</span></header>
    <div className="main-content"><div className="heading"><div><div className="eyebrow">{job.customer_name}</div><h1>{job.name}</h1><p>{job.notes || "Job notes haven’t been added."}</p></div></div>
      {isOwner && <section className="stats"><article className="stat"><div className="stat-label">Job price</div><div className="stat-value">{money(Number(financial?.price || 0), currency)}</div></article><article className="stat"><div className="stat-label">Cost limit</div><div className="stat-value">{money(Number(financial?.cost_limit || 0), currency)}</div></article><article className="stat"><div className="stat-label">Approved costs</div><div className="stat-value">{money(spent, currency)}</div><div className="stat-help">Includes approved crew hours</div></article><article className="stat"><div className="stat-label">Estimated profit</div><div className={`stat-value ${Number(financial?.price || 0) - spent < 0 ? "money-negative" : "money-positive"}`}>{money(Number(financial?.price || 0) - spent, currency)}</div><div className="stat-help">Before overhead and tax</div></article></section>}
      {!isOwner && <section className="notice">You can see this job because it’s assigned to you. Job prices and profit are private to the owner.</section>}
      {isOwner && unpricedHours && <section className="notice">Some approved hours do not have a private hourly cost yet. Add one from the Jobs page so labor is included in estimated profit.</section>}

      <section id="costs" className="card"><div className="card-head"><div><h2>Costs</h2><p>{costs.length} submitted · only approved costs count in the owner’s totals</p></div></div>
        {costs.length ? <div className="table-scroll"><table className="table"><thead><tr><th>WHAT IT WAS FOR</th><th>TYPE</th><th>DATE</th><th className="num">AMOUNT</th><th>STATUS</th>{isOwner && <th>REVIEW</th>}</tr></thead><tbody>{costs.map((cost) => <tr key={cost.id}><td><strong>{cost.description}</strong>{cost.reference && <small>{cost.reference}</small>}</td><td>{cost.category}</td><td>{date(cost.occurred_on)}</td><td className="num">{money(Number(cost.amount), currency)}</td><td><span className={`badge badge-${cost.review_status}`}>{cost.review_status}</span></td>{isOwner && <td>{cost.review_status === "pending" ? <div className="button-row"><form action={reviewSubmission}><input type="hidden" name="id" value={cost.id} /><input type="hidden" name="kind" value="cost" /><input type="hidden" name="status" value="approved" /><button className="button button-primary button-small">Approve</button></form><form action={reviewSubmission}><input type="hidden" name="id" value={cost.id} /><input type="hidden" name="kind" value="cost" /><input type="hidden" name="status" value="rejected" /><button className="button button-small">Decline</button></form></div> : "—"}</td>}</tr>)}</tbody></table></div> : <div className="empty"><strong>No costs sent yet</strong>Costs will appear here as the owner or crew adds them.</div>}
        {isOwner ? <form action={addJobCost} className="form-grid inline-form"><input type="hidden" name="jobId" value={job.id} /><label className="field">Cost type<select name="category"><option value="materials">Materials</option><option value="subcontractor">Subcontractor</option><option value="equipment">Equipment</option><option value="travel">Travel</option><option value="other">Other</option></select></label><label className="field">Amount<input name="amount" type="number" min="0.01" step="0.01" required placeholder="0.00" /></label><label className="field">Date<input name="occurredOn" type="date" /></label><label className="field span-two">What was it for?<input name="description" required maxLength={180} placeholder="e.g. Timber for framing" /></label><label className="field span-two">Receipt or reference<input name="reference" maxLength={120} /></label><div className="form-actions span-two"><button className="button button-primary" type="submit">Add a cost</button></div></form> : <form action={addJobCost} className="form-grid inline-form"><input type="hidden" name="jobId" value={job.id} /><label className="field">Cost type<select name="category"><option value="materials">Materials</option><option value="subcontractor">Subcontractor</option><option value="equipment">Equipment</option><option value="travel">Travel</option><option value="other">Other</option></select></label><label className="field">Amount<input name="amount" type="number" min="0.01" step="0.01" required placeholder="0.00" /></label><label className="field">Date<input name="occurredOn" type="date" /></label><label className="field span-two">What was it for?<input name="description" required maxLength={180} placeholder="e.g. Timber for framing" /></label><label className="field span-two">Receipt or reference<input name="reference" maxLength={120} /></label><div className="form-actions span-two"><button className="button button-primary" type="submit">Send for review</button></div></form>}
      </section>

      <section id="hours" className="card"><div className="card-head"><div><h2>Work hours</h2><p>{times.length} entries · {isOwner ? "approved hours are costed at the private worker rate" : "your owner reviews these entries"}</p></div></div>
        {times.length ? <div className="table-scroll"><table className="table"><thead><tr><th>WORKER</th><th>DATE</th><th>HOURS</th><th>NOTES</th><th>STATUS</th>{isOwner && <th>REVIEW</th>}</tr></thead><tbody>{times.map((entry) => <tr key={entry.id}><td>{isOwner ? memberById.get(entry.worker_id) || "Worker" : "You"}</td><td>{date(entry.work_date)}</td><td>{entry.hours}</td><td>{entry.notes || "—"}</td><td><span className={`badge badge-${entry.review_status}`}>{entry.review_status}</span></td>{isOwner && <td>{entry.review_status === "pending" ? <div className="button-row"><form action={reviewSubmission}><input type="hidden" name="id" value={entry.id} /><input type="hidden" name="kind" value="time" /><input type="hidden" name="status" value="approved" /><button className="button button-primary button-small">Approve</button></form><form action={reviewSubmission}><input type="hidden" name="id" value={entry.id} /><input type="hidden" name="kind" value="time" /><input type="hidden" name="status" value="rejected" /><button className="button button-small">Decline</button></form></div> : "—"}</td>}</tr>)}</tbody></table></div> : <div className="empty"><strong>No hours sent yet</strong>Crew hours will appear here after they’re submitted.</div>}
        {!isOwner && <form action={addTimeEntry} className="form-grid inline-form"><input type="hidden" name="jobId" value={job.id} /><label className="field">Work date<input name="workDate" type="date" required /></label><label className="field">Hours worked<input name="hours" type="number" min="0.25" max="24" step="0.25" required placeholder="e.g. 7.5" /></label><label className="field span-two">What did you work on?<input name="notes" maxLength={300} placeholder="e.g. Installed kitchen cabinets" /></label><div className="form-actions span-two"><button className="button button-primary" type="submit">Send hours</button></div></form>}
      </section>
      {isOwner && <section className="card"><div className="card-head"><div><h2>Assigned crew</h2><p>Workers who can see and add hours or costs to this job.</p></div></div><div className="report-list">{assignments.length ? assignments.map((assignment) => <div className="panel-row" key={assignment.worker_id}>{memberById.get(assignment.worker_id) || "Worker"}</div>) : <div className="empty">No one assigned yet. Go back to Jobs and choose Manage on this job.</div>}</div></section>}
      <footer className="muted" style={{ fontSize: 12, padding: "10px 0" }}>{pendingCountText(costs, times)} · Estimated profit excludes overhead and tax.</footer>
    </div>
  </main></div>;
}

function pendingCountText(costs: Array<{ review_status: string }>, times: Array<{ review_status: string }>) {
  const count = costs.filter((row) => row.review_status === "pending").length + times.filter((row) => row.review_status === "pending").length;
  return count ? `${count} item${count === 1 ? "" : "s"} waiting for owner review` : "All submitted work is up to date";
}
