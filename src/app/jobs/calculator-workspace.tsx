"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { addCostsToJob, createCalculatorJob, signOut } from "@/app/actions";

type Job = { id: string; name: string; customer: string; status: string; price: number; budget: number; startDate: string | null; dueDate: string | null; notes: string };
type Cost = { id: string; jobId: string; category: string; amount: number; description: string; date: string; reference: string };
type Draft = { category: string; amount: string; description: string; date: string; reference: string };
type ExportApi = { pdf: (jobs: Job[], costs: Cost[], currency: string, jobId?: string) => boolean; csv: (jobs: Job[], costs: Cost[], currency: string, jobId?: string) => boolean };
declare global { interface Window { JobTrackExports?: ExportApi } }

const categories = ["labor", "materials", "subcontractor", "equipment", "travel", "other"];
const categoryLabel: Record<string, string> = { labor: "Labor", materials: "Materials", subcontractor: "Subcontractor", equipment: "Equipment", travel: "Travel", other: "Other" };
const blankDraft = (today: string): Draft => ({ category: "labor", amount: "", description: "", date: today, reference: "" });

export default function CalculatorWorkspace({
  businessName, currency, displayName, email, jobs, costs, notice, error,
}: { businessName: string; currency: string; displayName: string; email: string; jobs: Job[]; costs: Cost[]; notice?: string; error?: string }) {
  const [dialog, setDialog] = useState<"job" | "cost" | null>(null);
  const [costJob, setCostJob] = useState("");
  const [rows, setRows] = useState<Draft[]>([]);
  const [jobPrice, setJobPrice] = useState("0");
  const [filter, setFilter] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (!window.JobTrackExports) {
      const script = document.createElement("script");
      script.src = "/calculator/exports.js";
      script.async = true;
      document.body.append(script);
    }
  }, []);
  useEffect(() => {
    const element = dialogRef.current;
    if (!element) return;
    if (dialog && !element.open) element.showModal();
    if (!dialog && element.open) element.close();
  }, [dialog]);

  const costTotals = useMemo(() => {
    const totals = new Map<string, number>();
    for (const cost of costs) totals.set(cost.jobId, (totals.get(cost.jobId) || 0) + Number(cost.amount));
    return totals;
  }, [costs]);
  const activeJobs = jobs.filter((job) => job.status === "active");
  const totalPrice = activeJobs.reduce((sum, job) => sum + job.price, 0);
  const totalCost = activeJobs.reduce((sum, job) => sum + (costTotals.get(job.id) || 0), 0);
  const totalBudget = activeJobs.reduce((sum, job) => sum + job.budget, 0);
  const filteredJobs = jobs.filter((job) => `${job.name} ${job.customer}`.toLowerCase().includes(filter.toLowerCase()));
  const money = (value: number) => new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(value || 0);
  const asExport = (jobList: Job[], costList: Cost[]) => ({
    jobs: jobList,
    costs: costList,
    currency,
  });
  const download = (format: "pdf" | "csv", jobId?: string) => {
    if (!window.JobTrackExports) return;
    const data = asExport(jobs, costs);
    window.JobTrackExports[format](data.jobs, data.costs, data.currency, jobId);
  };
  const openJob = () => { setRows([blankDraft(today)]); setJobPrice("0"); setDialog("job"); };
  const openCost = (jobId: string) => { setCostJob(jobId); setRows([blankDraft(today)]); setDialog("cost"); };
  const estimate = () => rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  const currentJob = jobs.find((job) => job.id === costJob);
  const currentPrice = dialog === "job" ? Number(jobPrice) || 0 : currentJob?.price || 0;
  const enteredCost = estimate();
  const currentCosts = dialog === "cost" && costJob ? costTotals.get(costJob) || 0 : 0;
  const projectedProfit = currentPrice - currentCosts - enteredCost;
  const closeDialog = () => setDialog(null);

  return <div className="calc-dashboard">
    <aside className="calc-sidebar">
      <Link className="calc-brand" href="/jobs" aria-label="JobTrack home"><span className="calc-logo">J<span>+</span></span><span><strong>Job<span>Track</span></strong><small>JOBS &amp; COSTS</small></span></Link>
      <div className="calc-business"><small>YOUR BUSINESS</small><strong>{businessName || "Your business"}</strong><span>Owner workspace</span></div>
      <nav className="calc-nav" aria-label="Main navigation"><a className="selected" href="#overview">⌂ <span>Home</span></a><a href="#jobs">▤ <span>Jobs</span><b>{jobs.filter((job) => job.status !== "archived").length}</b></a><a href="#reports">▥ <span>Reports</span></a><Link href="/jobs?view=team#crew">♙ <span>Crew &amp; reviews</span></Link></nav>
      <div className="calc-sidebar-bottom"><div className="calc-tip"><span>✳</span><strong>Keep it up to date.</strong><p>Add a job and its costs together, then see your profit update as you go.</p><button type="button" onClick={openJob}>＋ Add job or cost</button></div><div className="calc-profile"><span>{(displayName || email || "Y").slice(0, 1).toUpperCase()}</span><div><strong>{displayName || "Business owner"}</strong><small>Business owner</small></div></div></div>
    </aside>
    <main className="calc-main" id="overview">
      <header className="calc-topbar"><div className="calc-crumb"><span>JobTrack</span><b>/</b><strong>Home</strong></div><div className="calc-top-actions"><span>{new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" }).format(new Date())}</span><Link href="/jobs?view=team#crew">Manage crew</Link><form action={signOut}><button type="submit">Sign out</button></form></div></header>
      <div className="calc-content">
        {notice && <div className="calc-notice" role="status">{notice === "job-added" ? "Your job and costs are saved." : notice === "cost-submitted" ? "Your costs are saved." : notice === "rate-saved" ? "Worker hourly cost saved." : notice}</div>}
        {error && <div className="calc-notice calc-error" role="alert">{error === "save-job" ? "We couldn’t save the job. Apply the calculator workspace database update, then try again." : error === "save-cost" ? "We couldn’t save those costs. Check the job and try again." : error === "cost-details" ? "Complete at least one cost type, description, and amount." : error === "owner-only" ? "Only the owner can change jobs and costs." : "Please check the details and try again."}</div>}
        <section className="calc-page-heading"><div><span>YOUR WORKSPACE</span><h1>Good to see you, {displayName.split(" ")[0] || "there"}</h1><p>Keep every job and cost together. Your records save to {businessName || "your business"}.</p></div><button className="calc-primary" type="button" onClick={openJob}>＋ Add job or cost</button></section>
        <section className="calc-stats" aria-label="Active job summary">
          <article><span>Jobs in progress</span><strong>{activeJobs.length}</strong><small>Work happening now</small></article>
          <article><span>Job prices</span><strong>{money(totalPrice)}</strong><small>Agreed prices for active jobs</small></article>
          <article><span>Costs so far</span><strong>{money(totalCost)}</strong><small>{money(totalBudget - totalCost)} left in cost limits</small></article>
          <article><span>Estimated profit</span><strong className={totalPrice - totalCost < 0 ? "calc-negative" : "calc-positive"}>{money(totalPrice - totalCost)}</strong><small>Before overhead and tax</small></article>
        </section>
        <div className="calc-content-grid">
          <section className="calc-panel" id="jobs"><div className="calc-panel-head"><div><h2>Jobs in progress</h2><p>A live view of the work you’re tracking</p></div><a href="#all-jobs">See all jobs →</a></div>
            {activeJobs.length ? <div className="calc-table-scroll"><table><thead><tr><th>JOB / CUSTOMER</th><th>STATUS</th><th>BUDGET</th><th>COSTS SO FAR</th><th>PROFIT</th><th></th></tr></thead><tbody>{activeJobs.slice(0, 6).map((job) => { const spent = costTotals.get(job.id) || 0; const profit = job.price - spent; return <tr key={job.id}><td><Link href={`/jobs/${job.id}`}>{job.name}</Link><small>{job.customer}</small></td><td><span className="calc-pill">In progress</span></td><td>{money(job.budget)}</td><td>{money(spent)}</td><td className={profit < 0 ? "calc-negative" : "calc-positive"}>{money(profit)}</td><td><button className="calc-small-button" type="button" onClick={() => openCost(job.id)}>＋ Cost</button></td></tr>; })}</tbody></table></div> : <div className="calc-empty"><strong>No active jobs yet</strong><span>Add a job to see your work here.</span><button className="calc-primary" type="button" onClick={openJob}>＋ Add job or cost</button></div>}
          </section>
          <section className="calc-panel calc-recent"><div className="calc-panel-head"><div><h2>Recent costs</h2><p>Latest costs saved across your jobs</p></div></div>{costs.length ? <div className="calc-cost-list">{costs.slice(0, 6).map((cost) => <div key={cost.id}><span className="calc-cost-icon">{categoryLabel[cost.category]?.slice(0, 1) || "C"}</span><span className="calc-cost-desc"><strong>{cost.description}</strong><small>{categoryLabel[cost.category] || cost.category} · {jobs.find((job) => job.id === cost.jobId)?.name || "Job"}</small></span><b>{money(cost.amount)}</b></div>)}</div> : <div className="calc-empty calc-empty-small">No costs recorded yet.</div>}</section>
        </div>
        <section className="calc-panel calc-all-jobs" id="all-jobs"><div className="calc-panel-head"><div><h2>All jobs</h2><p>{jobs.length} {jobs.length === 1 ? "job" : "jobs"} saved in your account</p></div><label className="calc-search">⌕ <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Find a job" aria-label="Find a job" /></label></div>
          {filteredJobs.length ? <div className="calc-job-list">{filteredJobs.map((job) => { const spent = costTotals.get(job.id) || 0; const profit = job.price - spent; const status = ({ active: "In progress", quoted: "Quote sent", completed: "Finished", archived: "Archived" } as Record<string, string>)[job.status] || job.status; return <article key={job.id}><div className="calc-job-title"><Link href={`/jobs/${job.id}`}>{job.name}</Link><span>{job.customer} · {status}</span></div><div><small>JOB PRICE</small><strong>{money(job.price)}</strong></div><div><small>COSTS SO FAR</small><strong>{money(spent)}</strong></div><div><small>{profit < 0 ? "EST. LOSS" : "EST. PROFIT"}</small><strong className={profit < 0 ? "calc-negative" : "calc-positive"}>{money(profit)}</strong></div><div className="calc-job-actions"><button type="button" onClick={() => openCost(job.id)}>＋ Add cost</button><button type="button" onClick={() => download("pdf", job.id)}>↓ PDF</button><button type="button" onClick={() => download("csv", job.id)}>↓ CSV</button><Link href={`/jobs/${job.id}`}>Details</Link></div></article>; })}</div> : <div className="calc-empty">No jobs match that search.</div>}
        </section>
        <section className="calc-panel calc-receipts" id="reports"><div><h2>Job receipts</h2><p>Download a professional receipt for one job, or all jobs in one PDF with one job per page.</p></div><div><button type="button" onClick={() => download("pdf")}>↓ All jobs PDF</button><button type="button" onClick={() => download("csv")}>↓ All jobs CSV</button></div></section>
        <footer className="calc-foot" id="account">Signed in as {email || displayName} · Your account jobs and costs are stored in Supabase.</footer>
      </div>
    </main>

    <dialog className="calc-dialog" ref={dialogRef} onClose={closeDialog} onCancel={closeDialog}>
      {dialog === "job" && <form id="calculator-job-form" action={createCalculatorJob}>
        <div className="calc-dialog-head"><span><small>ONE SIMPLE ENTRY</small><strong>Add a job &amp; cost</strong><em>Keep the details and spending together.</em></span><button type="button" aria-label="Close" onClick={closeDialog}>×</button></div>
        <div className="calc-form-section"><div className="calc-section-title"><b>1</b><span><strong>Job details</strong><small>The basics to keep this work organized.</small></span></div><div className="calc-form-grid"><label className="wide">Job name<input name="name" required maxLength={120} placeholder="e.g. Smith bathroom remodel" /></label><label>Customer<input name="customerName" required maxLength={120} placeholder="Who is the job for?" /></label><label>Job stage<select name="status"><option value="active">In progress</option><option value="quoted">Quote sent</option><option value="completed">Finished</option></select></label><label>Price for the job<input name="price" type="number" min="0" step="0.01" value={jobPrice} onChange={(event) => setJobPrice(event.target.value)} /></label><label>Planned cost limit<input name="costLimit" type="number" min="0" step="0.01" defaultValue="0" /></label><label>Start date<input name="startDate" type="date" defaultValue={today} /></label><label>Expected finish<input name="dueDate" type="date" /></label><label className="wide">Job notes<textarea name="notes" rows={2} maxLength={500} placeholder="What work is included?" /></label></div></div>
        <div className="calc-form-section"><div className="calc-section-title"><b>2</b><span><strong>Add costs now <i>(optional)</i></strong><small>Profit updates as you enter an amount.</small></span></div><CostRows rows={rows} setRows={setRows} today={today} /><button className="calc-add-row" type="button" onClick={() => setRows((current) => [...current, blankDraft(today)])}>＋ Add another cost</button></div>
        <LiveEstimate currency={currency} costs={enteredCost} currentCosts={0} profit={currentPrice - enteredCost} />
        <div className="calc-dialog-actions"><button type="button" onClick={closeDialog}>Cancel</button><button className="calc-primary" type="submit">Save job &amp; cost</button></div>
      </form>}
      {dialog === "cost" && <form action={addCostsToJob}>
        <div className="calc-dialog-head"><span><small>ONE SIMPLE ENTRY</small><strong>Add a cost</strong><em>Save one or more costs to this job.</em></span><button type="button" aria-label="Close" onClick={closeDialog}>×</button></div><input type="hidden" name="jobId" value={costJob} />
        <p className="calc-current-job">{currentJob?.name} · Job price {money(currentJob?.price || 0)}</p><CostRows rows={rows} setRows={setRows} today={today} /><button className="calc-add-row" type="button" onClick={() => setRows((current) => [...current, blankDraft(today)])}>＋ Add another cost</button>
        <LiveEstimate currency={currency} costs={enteredCost} currentCosts={currentCosts} profit={projectedProfit} />
        <div className="calc-dialog-actions"><button type="button" onClick={closeDialog}>Cancel</button><button className="calc-primary" type="submit">Save costs</button></div>
      </form>}
    </dialog>
  </div>;
}

function CostRows({ rows, setRows, today }: { rows: Draft[]; setRows: (update: (current: Draft[]) => Draft[]) => void; today: string }) {
  return <div className="calc-cost-rows">{rows.map((row, index) => <div className="calc-cost-row" key={index}><div className="calc-form-grid"><label>Cost type<select name="costCategory" value={row.category} onChange={(event) => setRows((current) => current.map((item, i) => i === index ? { ...item, category: event.target.value } : item))}>{categories.map((category) => <option key={category} value={category}>{categoryLabel[category]}</option>)}</select></label><label>Amount<input name="costAmount" type="number" min="0.01" step="0.01" placeholder="0.00" value={row.amount} onChange={(event) => setRows((current) => current.map((item, i) => i === index ? { ...item, amount: event.target.value } : item))} /></label><label className="wide">What was it for?<input name="costDescription" maxLength={180} placeholder="e.g. Timber for framing" value={row.description} onChange={(event) => setRows((current) => current.map((item, i) => i === index ? { ...item, description: event.target.value } : item))} /></label><details className="wide"><summary>Optional date and receipt details</summary><div className="calc-form-grid"><label>Date<input name="costDate" type="date" value={row.date || today} onChange={(event) => setRows((current) => current.map((item, i) => i === index ? { ...item, date: event.target.value } : item))} /></label><label>Receipt or reference<input name="costReference" maxLength={120} placeholder="Supplier or receipt number" value={row.reference} onChange={(event) => setRows((current) => current.map((item, i) => i === index ? { ...item, reference: event.target.value } : item))} /></label></div></details></div>{rows.length > 1 && <button className="calc-remove-row" type="button" onClick={() => setRows((current) => current.filter((_, i) => i !== index))} aria-label="Remove cost row">Remove</button>}</div>)}</div>;
}

function LiveEstimate({ currency, costs, currentCosts, profit }: { currency: string; costs: number; currentCosts: number; profit: number }) {
  const format = new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 });
  return <div className={`calc-live-estimate ${profit < 0 ? "negative" : "positive"}`} aria-live="polite"><div><span>Costs after this entry</span><strong>{format.format(currentCosts + costs)}</strong></div><i /><div><span>{profit < 0 ? "Estimated loss" : "Estimated profit"}</span><strong>{format.format(profit)}</strong><small>Before overhead and tax</small></div></div>;
}
