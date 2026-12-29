import { redirect } from "next/navigation";
import Link from "next/link";
import { archiveJob, addJobCost, addTimeEntry, assignWorker, createJob, inviteWorker, reviewSubmission, setWorkerRate, signOut, updateJob } from "@/app/actions";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import CalculatorWorkspace from "./calculator-workspace";

type Props = { searchParams: Promise<{ error?: string; notice?: string; view?: string }> };
const money = (amount: number, currency: string) => new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(amount || 0);
const date = (value: string | null) => value ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(`${value}T12:00:00`)) : "No finish date";
const statusName: Record<string, string> = { active: "In progress", quoted: "Quote sent", completed: "Finished", archived: "Archived" };
const noticeNames: Record<string, string> = {
  "job-added": "Job added.", "job-updated": "Job updated.", "worker-invited": "Invite sent.", "worker-assigned": "Worker assigned.",
  "rate-saved": "Hourly cost saved.", "cost-submitted": "Cost saved.", "time-submitted": "Hours sent for review.", reviewed: "Review saved.",
};
const errorNames: Record<string, string> = {
  "owner-only": "Only the owner can do that.", "worker-only": "Only workers can submit hours.", "job-details": "Check the job name, customer, price, and cost limit.",
  "save-job": "The job could not be saved. Check your connection and try again.", "invite-email": "Enter a valid email address.", invite: "The invite could not be sent. Check the email and try again.",
  assignment: "Choose a job and a worker from your business.", rate: "Enter a valid hourly cost.", "cost-details": "Enter a job, cost type, description, and amount greater than zero.",
  "save-cost": "The cost could not be saved. Make sure you are assigned to this job.", "time-details": "Enter a job and hours between 0 and 24.", "save-time": "Hours could not be saved. Check that you are assigned to this job.", review: "That item could not be reviewed.", "job-update": "The job could not be updated.",
};

export default async function JobsPage({ searchParams }: Props) {
  const query = await searchParams;
  if (!isSupabaseConfigured()) redirect("/login?setup=1");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership } = await supabase.from("business_memberships").select("business_id,role,email,display_name").eq("user_id", user.id).limit(1).maybeSingle();
  if (!membership) redirect("/setup");
  const isOwner = membership.role === "owner";
  const [{ data: business }, { data: jobData }, { data: memberData }, { data: assignmentData }, { data: financialData }, { data: costData }, { data: timeData }, { data: rateData }] = await Promise.all([
    supabase.from("businesses").select("name,currency").eq("id", membership.business_id).single(),
    supabase.from("jobs").select("id,name,customer_name,notes,status,start_date,due_date").eq("business_id", membership.business_id).order("created_at", { ascending: false }),
    supabase.from("business_memberships").select("user_id,email,display_name,role").eq("business_id", membership.business_id),
    supabase.from("job_assignments").select("job_id,worker_id").eq("business_id", membership.business_id),
    isOwner ? supabase.from("job_financials").select("job_id,price,cost_limit").eq("business_id", membership.business_id) : Promise.resolve({ data: [] }),
    supabase.from("job_costs").select("id,job_id,created_by,category,amount,description,reference,occurred_on,review_status").eq("business_id", membership.business_id).order("occurred_on", { ascending: false }),
    supabase.from("time_entries").select("id,job_id,worker_id,work_date,hours,notes,review_status").eq("business_id", membership.business_id).order("work_date", { ascending: false }),
    isOwner ? supabase.from("worker_rates").select("worker_id,hourly_cost").eq("business_id", membership.business_id) : Promise.resolve({ data: [] }),
  ]);

  const jobs = jobData ?? [];
  const members = memberData ?? [];
  const assignments = assignmentData ?? [];
  const financials = financialData ?? [];
  const costs = costData ?? [];
  const times = timeData ?? [];
  const rates = rateData ?? [];
  const workers = members.filter((member) => member.role === "worker");
  const financialByJob = new Map(financials.map((item) => [item.job_id, { price: Number(item.price), costLimit: Number(item.cost_limit) }]));
  const rateByWorker = new Map(rates.map((item) => [item.worker_id, Number(item.hourly_cost)]));
  const jobById = new Map(jobs.map((job) => [job.id, job]));
  const approvedCosts = costs.filter((cost) => cost.review_status === "approved");
  const approvedTimes = times.filter((entry) => entry.review_status === "approved");
  const costForJob = (jobId: string) => approvedCosts.filter((cost) => cost.job_id === jobId).reduce((sum, cost) => sum + Number(cost.amount), 0);
  const hoursForJob = (jobId: string) => approvedTimes.filter((entry) => entry.job_id === jobId).reduce((sum, entry) => sum + Number(entry.hours) * (rateByWorker.get(entry.worker_id) || 0), 0);
  const totalForJob = (jobId: string) => costForJob(jobId) + hoursForJob(jobId);
  const activeJobs = jobs.filter((job) => job.status === "active");
  const activePrice = activeJobs.reduce((sum, job) => sum + (financialByJob.get(job.id)?.price || 0), 0);
  const activeCosts = activeJobs.reduce((sum, job) => sum + totalForJob(job.id), 0);
  const activePlan = activeJobs.reduce((sum, job) => sum + (financialByJob.get(job.id)?.costLimit || 0), 0);
  const pendingCosts = costs.filter((cost) => cost.review_status === "pending");
  const pendingTimes = times.filter((entry) => entry.review_status === "pending");
  const unpricedWorkers = [...new Set(approvedTimes.map((entry) => entry.worker_id))].filter((workerId) => !rateByWorker.has(workerId));
  const today = new Date().toISOString().slice(0, 10);

  if (isOwner && query.view !== "team") {
    const calculatorJobs = jobs.map((job) => ({
      id: job.id,
      name: job.name,
      customer: job.customer_name,
      status: job.status,
      price: financialByJob.get(job.id)?.price || 0,
      budget: financialByJob.get(job.id)?.costLimit || 0,
      startDate: job.start_date,
      dueDate: job.due_date,
      notes: job.notes,
    }));
    const calculatorCosts = [
      ...approvedCosts.map((cost) => ({
        id: cost.id,
        jobId: cost.job_id,
        category: cost.category,
        amount: Number(cost.amount),
        description: cost.description,
        date: cost.occurred_on,
        reference: cost.reference,
      })),
      ...approvedTimes.flatMap((entry) => {
        const rate = rateByWorker.get(entry.worker_id);
        return rate === undefined ? [] : [{
          id: `time-${entry.id}`,
          jobId: entry.job_id,
          category: "labor",
          amount: Number(entry.hours) * rate,
          description: entry.notes || `${entry.hours} hours of crew labor`,
          date: entry.work_date,
          reference: `${entry.hours} hours`,
        }];
      }),
    ].sort((a, b) => b.date.localeCompare(a.date));
    return <CalculatorWorkspace businessName={business?.name || "Your business"} currency={business?.currency || "USD"} displayName={membership.display_name || "Business owner"} email={membership.email || ""} jobs={calculatorJobs} costs={calculatorCosts} notice={query.notice} error={query.error} />;
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <Link className="brand" href="/jobs"><span className="brand-mark">J<b>+</b></span><span><span className="brand-name">Job<span>Track</span></span><span className="brand-tag">JOBS &amp; COSTS</span></span></Link>
      <div className="business-card">YOUR BUSINESS<strong>{business?.name || "Your business"}</strong>{isOwner ? "Owner account" : "Worker account"}</div>
      <nav className="nav"><a href="#jobs">▤ &nbsp; Jobs</a>{isOwner && <a href="#review">✓ &nbsp; Review work</a>}{isOwner && <a href="#crew">♙ &nbsp; Crew</a>}<a href="#account">⚙ &nbsp; Account</a></nav>
      <div className="sidebar-note"><strong>Simple job tracking</strong>Job price, costs so far, and hours from your crew. The owner controls what financial information is shared.</div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="crumb">{business?.name || "JobTrack"} &nbsp;/&nbsp; <strong>Jobs</strong></div><form action={signOut}><button className="button button-small" type="submit">Sign out</button></form></header>
      <div className="main-content">
        {query.notice && noticeNames[query.notice] && <div className="notice" role="status">{noticeNames[query.notice]}</div>}
        {query.error && errorNames[query.error] && <div className="notice notice-error" role="alert">{errorNames[query.error]}</div>}
        <div className="heading"><div><div className="eyebrow">{isOwner ? "OWNER VIEW" : "YOUR WORK"}</div><h1>{isOwner ? "Keep your jobs on track" : `Hi, ${membership.display_name || "there"}`}</h1><p>{isOwner ? "See what each job costs and what may be left after the work is done." : "See your assigned jobs and send in hours or costs as you go."}</p></div></div>

        {isOwner ? <section className="stats">
          <article className="stat"><div className="stat-label">Jobs in progress</div><div className="stat-value">{activeJobs.length}</div><div className="stat-help">Work happening now</div></article>
          <article className="stat"><div className="stat-label">Job prices</div><div className="stat-value">{money(activePrice, business?.currency || "USD")}</div><div className="stat-help">Total agreed price</div></article>
          <article className="stat"><div className="stat-label">Costs so far</div><div className="stat-value">{money(activeCosts, business?.currency || "USD")}</div><div className="stat-help">{money(activePlan - activeCosts, business?.currency || "USD")} left in cost limits</div></article>
          <article className="stat"><div className="stat-label">Estimated profit</div><div className={`stat-value ${activePrice - activeCosts < 0 ? "money-negative" : "money-positive"}`}>{money(activePrice - activeCosts, business?.currency || "USD")}</div><div className="stat-help">Before overhead and tax</div></article>
        </section> : <section className="stats">
          <article className="stat"><div className="stat-label">Your jobs</div><div className="stat-value">{jobs.filter((job) => job.status !== "archived").length}</div><div className="stat-help">Jobs assigned to you</div></article>
          <article className="stat"><div className="stat-label">Hours sent</div><div className="stat-value">{times.filter((entry) => entry.review_status === "approved").reduce((sum, entry) => sum + Number(entry.hours), 0)}</div><div className="stat-help">Approved work hours</div></article>
          <article className="stat"><div className="stat-label">Hours to review</div><div className="stat-value">{times.filter((entry) => entry.review_status === "pending").length}</div><div className="stat-help">Waiting for your owner</div></article>
          <article className="stat"><div className="stat-label">Costs sent</div><div className="stat-value">{costs.length}</div><div className="stat-help">Your cost entries</div></article>
        </section>}
        {isOwner && unpricedWorkers.length > 0 && <div className="notice">Set a private hourly cost for {unpricedWorkers.length === 1 ? "the worker" : `${unpricedWorkers.length} workers`} with approved hours so labor is included in estimated profit.</div>}

        <section id="jobs" className="card">
          <div className="card-head"><div><h2>{isOwner ? "All jobs" : "Your assigned jobs"}</h2><p>{jobs.length} {jobs.length === 1 ? "job" : "jobs"}</p></div></div>
          {jobs.length === 0 ? <div className="empty"><strong>{isOwner ? "Start with your first job" : "No jobs assigned yet"}</strong>{isOwner ? "Add a job, set a price and cost limit, then invite your crew." : "Ask your owner to assign a job to you."}</div> : <div className="table-scroll"><table className="table"><thead><tr><th>JOB / CUSTOMER</th><th>STAGE</th>{isOwner && <><th className="num">JOB PRICE</th><th className="num">COSTS SO FAR</th><th className="num">EST. PROFIT</th></>}<th>FINISH BY</th></tr></thead><tbody>
            {jobs.map((job) => {
              const financial = financialByJob.get(job.id);
              const jobSpend = totalForJob(job.id);
              const profit = (financial?.price || 0) - jobSpend;
              const assignedIds = assignments.filter((assignment) => assignment.job_id === job.id).map((assignment) => assignment.worker_id);
              const assigned = workers.filter((member) => assignedIds.includes(member.user_id));
              return <tr key={job.id}>
                <td><Link className="job-link" href={`/jobs/${job.id}`}>{job.name}</Link><small>{job.customer_name}</small>{isOwner && assigned.length > 0 && <small>Crew: {assigned.map((member) => member.display_name || member.email).join(", ")}</small>}</td>
                <td><span className={`badge badge-${job.status}`}>{statusName[job.status] || job.status}</span></td>
                {isOwner && <><td className="num">{money(financial?.price || 0, business?.currency || "USD")}</td><td className="num">{money(jobSpend, business?.currency || "USD")}</td><td className={`num ${profit < 0 ? "money-negative" : "money-positive"}`}>{money(profit, business?.currency || "USD")}</td></>}
                <td>{date(job.due_date)}</td>
                <td>{isOwner && <details><summary className="button button-small">Manage</summary><div className="manage-popover">
                  <form action={updateJob} className="form-grid">
                    <input type="hidden" name="jobId" value={job.id} />
                    <label className="field span-two">Job name<input name="name" defaultValue={job.name} required maxLength={120} /></label>
                    <label className="field">Customer<input name="customerName" defaultValue={job.customer_name} required maxLength={120} /></label>
                    <label className="field">Job stage<select name="status" defaultValue={job.status}><option value="quoted">Quote sent</option><option value="active">In progress</option><option value="completed">Finished</option><option value="archived">Archived</option></select></label>
                    <label className="field">Job price<input name="price" type="number" min="0" step="0.01" defaultValue={financial?.price || 0} /></label>
                    <label className="field">Cost limit<input name="costLimit" type="number" min="0" step="0.01" defaultValue={financial?.costLimit || 0} /></label>
                    <label className="field">Start date<input name="startDate" type="date" defaultValue={job.start_date || ""} /></label>
                    <label className="field">Finish by<input name="dueDate" type="date" defaultValue={job.due_date || ""} /></label>
                    <label className="field span-two">Notes<textarea name="notes" defaultValue={job.notes} maxLength={500} /></label>
                    <button className="button button-primary button-small" type="submit">Save job</button>
                  </form>
                  <form action={archiveJob}><input type="hidden" name="id" value={job.id} /><input type="hidden" name="status" value={job.status === "archived" ? "active" : "archived"} /><button className="button button-small" type="submit">{job.status === "archived" ? "Restore job" : "Archive job"}</button></form>
                  {workers.length > 0 && <form action={assignWorker} className="form-actions"><input type="hidden" name="jobId" value={job.id} /><select className="control" name="workerId" aria-label="Assign this job to a worker" required><option value="">Choose a worker</option>{workers.map((worker) => <option key={worker.user_id} value={worker.user_id}>{worker.display_name || worker.email}</option>)}</select><button className="button button-small" type="submit">Assign</button></form>}
                </div></details>}</td>
              </tr>;
            })}
          </tbody></table></div>}
        </section>

        {isOwner ? <section className="grid-two">
          <article className="form-card"><h2>Add a job</h2><form action={createJob} className="form-grid">
            <label className="field span-two">Job name<input name="name" required maxLength={120} placeholder="e.g. Smith bathroom remodel" /></label>
            <label className="field">Customer<input name="customerName" required maxLength={120} placeholder="Who is the job for?" /></label>
            <label className="field">Job stage<select name="status"><option value="active">In progress</option><option value="quoted">Quote sent</option></select></label>
            <label className="field">Job price<input name="price" type="number" min="0" step="0.01" defaultValue="0" /></label>
            <label className="field">Cost limit<input name="costLimit" type="number" min="0" step="0.01" defaultValue="0" /></label>
            <label className="field">Finish by<input name="dueDate" type="date" /></label>
            <label className="field span-two">Job notes<textarea name="notes" rows={2} maxLength={500} placeholder="What work is included?" /></label>
            <div className="form-actions span-two"><button className="button button-primary" type="submit">Add job</button></div>
          </form></article>
          <article id="crew" className="form-card"><h2>Invite a worker</h2><p className="muted">They’ll receive an email link. Workers see only jobs assigned to them.</p><form action={inviteWorker} className="form-actions"><label className="field" style={{ flex: 1 }}>Worker email<input name="email" type="email" required placeholder="worker@example.com" /></label><button className="button button-primary" type="submit">Send invite</button></form></article>
        </section> : <section className="form-card"><h2>Add a job cost</h2><p className="muted">Send a receipt or other cost to your owner for review.</p>{jobs.filter((job) => job.status !== "archived").length ? <form action={addJobCost} className="form-grid">
          <label className="field">Job<select name="jobId" required>{jobs.filter((job) => job.status !== "archived").map((job) => <option key={job.id} value={job.id}>{job.name}</option>)}</select></label>
          <label className="field">Cost type<select name="category"><option value="materials">Materials</option><option value="subcontractor">Subcontractor</option><option value="equipment">Equipment</option><option value="travel">Travel</option><option value="other">Other</option></select></label>
          <label className="field">Amount<input name="amount" type="number" min="0.01" step="0.01" required placeholder="0.00" /></label>
          <label className="field">Date<input name="occurredOn" type="date" defaultValue={today} /></label>
          <label className="field span-two">What was it for?<input name="description" required maxLength={180} placeholder="e.g. Timber for framing" /></label>
          <label className="field span-two">Receipt or reference<input name="reference" maxLength={120} placeholder="Receipt number or supplier" /></label>
          <div className="form-actions span-two"><button className="button button-primary" type="submit">Send cost</button></div>
        </form> : <div className="empty">Wait for a job to be assigned before sending a cost.</div>}</section>}

        {!isOwner && <section className="form-card"><h2>Send in work hours</h2><p className="muted">Your owner will review your hours. Your private hourly rate is not shown here.</p>{jobs.filter((job) => job.status !== "archived").length ? <form action={addTimeEntry} className="form-grid">
          <label className="field">Job<select name="jobId" required>{jobs.filter((job) => job.status !== "archived").map((job) => <option key={job.id} value={job.id}>{job.name}</option>)}</select></label>
          <label className="field">Hours worked<input name="hours" type="number" min="0.25" max="24" step="0.25" required placeholder="e.g. 7.5" /></label>
          <label className="field">Work date<input name="workDate" type="date" defaultValue={today} /></label>
          <label className="field span-two">What did you work on?<input name="notes" maxLength={300} placeholder="e.g. Installed kitchen cabinets" /></label>
          <div className="form-actions span-two"><button className="button button-primary" type="submit">Send hours</button></div>
        </form> : <div className="empty">Wait for a job to be assigned before sending hours.</div>}</section>}

        {isOwner && <section className="form-card"><h2>Set private hourly cost</h2><p className="muted">Used to include approved crew hours in estimated job costs. Workers cannot see these rates.</p>{workers.length ? <form action={setWorkerRate} className="form-actions"><label className="field">Worker<select name="workerId" required>{workers.map((worker) => <option key={worker.user_id} value={worker.user_id}>{worker.display_name || worker.email}</option>)}</select></label><label className="field">Hourly cost<input name="hourlyCost" type="number" min="0" step="0.01" placeholder="0.00" required /></label><button className="button button-primary" type="submit">Save hourly cost</button></form> : <div className="empty">Invite a worker first to set a private hourly cost.</div>}</section>}

        {isOwner && <section id="review" className="card"><div className="card-head"><div><h2>Waiting for your review</h2><p>Approve job costs and crew hours before they count in your totals.</p></div><span className="badge badge-pending">{pendingCosts.length + pendingTimes.length} waiting</span></div>
          {pendingCosts.length + pendingTimes.length === 0 ? <div className="empty">Nothing to review right now.</div> : <div>
            {pendingCosts.map((cost) => <div className="panel-row" key={`cost-${cost.id}`}><span><strong>{cost.description}</strong><br /><span className="muted">{jobById.get(cost.job_id)?.name} · {cost.category} · {money(Number(cost.amount), business?.currency || "USD")}</span></span><div className="button-row"><form action={reviewSubmission}><input type="hidden" name="id" value={cost.id} /><input type="hidden" name="kind" value="cost" /><input type="hidden" name="status" value="approved" /><button className="button button-primary button-small" type="submit">Approve</button></form><form action={reviewSubmission}><input type="hidden" name="id" value={cost.id} /><input type="hidden" name="kind" value="cost" /><input type="hidden" name="status" value="rejected" /><button className="button button-small" type="submit">Decline</button></form></div></div>)}
            {pendingTimes.map((entry) => <div className="panel-row" key={`time-${entry.id}`}><span><strong>{entry.hours} hours</strong><br /><span className="muted">{jobById.get(entry.job_id)?.name} · {date(entry.work_date)} · {entry.notes || "No note"}</span></span><div className="button-row"><form action={reviewSubmission}><input type="hidden" name="id" value={entry.id} /><input type="hidden" name="kind" value="time" /><input type="hidden" name="status" value="approved" /><button className="button button-primary button-small" type="submit">Approve</button></form><form action={reviewSubmission}><input type="hidden" name="id" value={entry.id} /><input type="hidden" name="kind" value="time" /><input type="hidden" name="status" value="rejected" /><button className="button button-small" type="submit">Decline</button></form></div></div>)}
          </div>}
        </section>}
        <footer id="account" className="muted" style={{ fontSize: 12, paddingTop: 8 }}>Signed in as {membership.display_name || membership.email} · Estimated profit is before overhead and tax.</footer>
      </div>
    </main>
  </div>;
}
