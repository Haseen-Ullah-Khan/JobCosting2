"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

async function currentUser() {
  if (!isSupabaseConfigured()) redirect("/login?setup=1");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

async function currentMembership() {
  const { supabase, user } = await currentUser();
  const { data: membership } = await supabase
    .from("business_memberships")
    .select("business_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!membership) redirect("/setup");
  return { supabase, user, membership };
}

export async function signIn(formData: FormData) {
  if (!isSupabaseConfigured()) redirect("/login?setup=1");
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  if (!email || !password) redirect("/login?error=missing");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect("/login?error=invalid");
  redirect("/jobs");
}

export async function signUp(formData: FormData) {
  if (!isSupabaseConfigured()) redirect("/signup?setup=1");
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  const businessName = String(formData.get("businessName") || "").trim();
  if (!email || password.length < 10 || !businessName || businessName.length > 100) redirect("/signup?error=details");
  const supabase = await createClient();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { business_name: businessName },
      emailRedirectTo: `${siteUrl}/auth/callback?next=/setup`,
    },
  });
  if (error) redirect("/signup?error=signup");
  if (data.session) redirect("/setup");
  redirect("/login?check-email=1");
}

export async function signOut() {
  if (!isSupabaseConfigured()) redirect("/login?setup=1");
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function createBusiness(formData: FormData) {
  const { supabase, user } = await currentUser();
  const businessName = String(formData.get("businessName") || "").trim();
  const currency = String(formData.get("currency") || "USD");
  if (!businessName || businessName.length > 100) redirect("/setup?error=name");
  if (!["USD", "PKR", "GBP", "EUR", "CAD", "AUD"].includes(currency)) redirect("/setup?error=currency");
  const { data: existing } = await supabase.from("business_memberships").select("business_id").eq("user_id", user.id).limit(1).maybeSingle();
  if (existing) redirect("/jobs");

  const admin = createAdminClient();
  const { data: business, error: businessError } = await admin.from("businesses").insert({
    name: businessName,
    currency,
  }).select("id").single();
  if (businessError || !business) redirect("/setup?error=create");

  const { error: membershipError } = await admin.from("business_memberships").insert({
    business_id: business.id,
    user_id: user.id,
    email: user.email || "",
    display_name: String(user.user_metadata?.full_name || user.email?.split("@")[0] || "Owner"),
    role: "owner",
  });
  if (membershipError) {
    await admin.from("businesses").delete().eq("id", business.id);
    redirect("/setup?error=create");
  }
  redirect("/jobs");
}

export async function createJob(formData: FormData) {
  const { supabase, user, membership } = await currentMembership();
  if (membership.role !== "owner") redirect("/jobs?error=owner-only");
  const name = String(formData.get("name") || "").trim();
  const customerName = String(formData.get("customerName") || "").trim();
  const status = String(formData.get("status") || "active");
  const notes = String(formData.get("notes") || "").trim();
  const price = Number(formData.get("price") || 0);
  const costLimit = Number(formData.get("costLimit") || 0);
  if (!name || !customerName || name.length > 120 || customerName.length > 120 || !["active", "quoted", "completed"].includes(status) || !Number.isFinite(price) || price < 0 || !Number.isFinite(costLimit) || costLimit < 0) redirect("/jobs?error=job-details");
  const { error } = await supabase.rpc("create_job", {
    _business_id: membership.business_id,
    _name: name,
    _customer_name: customerName,
    _status: status,
    _price: price,
    _cost_limit: costLimit,
    _notes: notes,
    _start_date: String(formData.get("startDate") || "") || null,
    _due_date: String(formData.get("dueDate") || "") || null,
    _created_by: user.id,
  });
  if (error) redirect("/jobs?error=save-job");
  revalidatePath("/jobs");
  redirect("/jobs?notice=job-added");
}

type CalculatorCostInput = {
  category: string;
  amount: number;
  description: string;
  date: string | null;
  reference: string;
};

function calculatorCosts(formData: FormData): CalculatorCostInput[] | null {
  const categories = new Set(["labor", "materials", "subcontractor", "equipment", "travel", "other"]);
  const amounts = formData.getAll("costAmount");
  const descriptions = formData.getAll("costDescription");
  const types = formData.getAll("costCategory");
  const dates = formData.getAll("costDate");
  const references = formData.getAll("costReference");
  if (amounts.length > 30 || descriptions.length !== amounts.length || types.length !== amounts.length) return null;
  const costs: CalculatorCostInput[] = [];
  for (let index = 0; index < amounts.length; index += 1) {
    const amountText = String(amounts[index] || "").trim();
    const description = String(descriptions[index] || "").trim();
    if (!amountText && !description) continue;
    const amount = Number(amountText);
    const category = String(types[index] || "");
    if (!categories.has(category) || !description || description.length > 180 || !Number.isFinite(amount) || amount <= 0) return null;
    const dateValue = String(dates[index] || "").trim();
    const reference = String(references[index] || "").trim();
    if (reference.length > 120 || (dateValue && !/^\d{4}-\d{2}-\d{2}$/.test(dateValue))) return null;
    costs.push({ category, amount, description, date: dateValue || null, reference });
  }
  return costs;
}

export async function createCalculatorJob(formData: FormData) {
  const { supabase, membership } = await currentMembership();
  if (membership.role !== "owner") redirect("/jobs?error=owner-only");
  const name = String(formData.get("name") || "").trim();
  const customerName = String(formData.get("customerName") || "").trim();
  const status = String(formData.get("status") || "active");
  const notes = String(formData.get("notes") || "").trim();
  const price = Number(formData.get("price") || 0);
  const costLimit = Number(formData.get("costLimit") || 0);
  const costs = calculatorCosts(formData);
  if (!name || !customerName || name.length > 120 || customerName.length > 120 || notes.length > 500 || !["active", "quoted", "completed"].includes(status) || !Number.isFinite(price) || price < 0 || !Number.isFinite(costLimit) || costLimit < 0 || !costs) redirect("/jobs?error=job-details");
  const { error } = await supabase.rpc("create_job_with_costs", {
    _business_id: membership.business_id,
    _name: name,
    _customer_name: customerName,
    _status: status,
    _price: price,
    _cost_limit: costLimit,
    _notes: notes,
    _start_date: String(formData.get("startDate") || "") || null,
    _due_date: String(formData.get("dueDate") || "") || null,
    _costs: costs,
  });
  if (error) redirect("/jobs?error=save-job");
  revalidatePath("/jobs");
  redirect("/jobs?notice=job-added");
}

export async function addCostsToJob(formData: FormData) {
  const { supabase, user, membership } = await currentMembership();
  if (membership.role !== "owner") redirect("/jobs?error=owner-only");
  const jobId = String(formData.get("jobId") || "");
  const costs = calculatorCosts(formData);
  if (!jobId || !costs?.length) redirect("/jobs?error=cost-details");
  const { error } = await supabase.from("job_costs").insert(costs.map((cost) => ({
    business_id: membership.business_id,
    job_id: jobId,
    created_by: user.id,
    category: cost.category,
    amount: cost.amount,
    description: cost.description,
    occurred_on: cost.date || undefined,
    reference: cost.reference,
    review_status: "approved",
    reviewed_by: user.id,
    reviewed_at: new Date().toISOString(),
  })));
  if (error) redirect("/jobs?error=save-cost");
  revalidatePath("/jobs");
  redirect("/jobs?notice=cost-submitted");
}

export async function inviteWorker(formData: FormData) {
  const { membership } = await currentMembership();
  if (membership.role !== "owner") redirect("/jobs?error=owner-only");
  const email = String(formData.get("email") || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect("/jobs?error=invite-email");
  const admin = createAdminClient();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${siteUrl}/auth/callback?next=/jobs` });
  if (error || !data.user) redirect("/jobs?error=invite");
  const { error: memberError } = await admin.from("business_memberships").insert({
    business_id: membership.business_id,
    user_id: data.user.id,
    email,
    display_name: email.split("@")[0],
    role: "worker",
  });
  if (memberError) redirect("/jobs?error=invite");
  revalidatePath("/jobs");
  redirect("/jobs?notice=worker-invited");
}

export async function updateJob(formData: FormData) {
  const { supabase, membership } = await currentMembership();
  if (membership.role !== "owner") redirect("/jobs?error=owner-only");
  const jobId = String(formData.get("jobId") || "");
  const name = String(formData.get("name") || "").trim();
  const customerName = String(formData.get("customerName") || "").trim();
  const status = String(formData.get("status") || "active");
  const notes = String(formData.get("notes") || "").trim();
  const price = Number(formData.get("price") || 0);
  const costLimit = Number(formData.get("costLimit") || 0);
  if (!jobId || !name || !customerName || name.length > 120 || customerName.length > 120 || !["active", "quoted", "completed", "archived"].includes(status) || !Number.isFinite(price) || price < 0 || !Number.isFinite(costLimit) || costLimit < 0) redirect("/jobs?error=job-details");
  const { error } = await supabase.rpc("update_job", {
    _business_id: membership.business_id,
    _job_id: jobId,
    _name: name,
    _customer_name: customerName,
    _status: status,
    _price: price,
    _cost_limit: costLimit,
    _notes: notes,
    _start_date: String(formData.get("startDate") || "") || null,
    _due_date: String(formData.get("dueDate") || "") || null,
  });
  if (error) redirect("/jobs?error=save-job");
  revalidatePath("/jobs");
  redirect("/jobs?notice=job-updated");
}

export async function assignWorker(formData: FormData) {
  const { supabase, user, membership } = await currentMembership();
  if (membership.role !== "owner") redirect("/jobs?error=owner-only");
  const jobId = String(formData.get("jobId") || "");
  const workerId = String(formData.get("workerId") || "");
  if (!jobId || !workerId) redirect("/jobs?error=assignment");
  const { error } = await supabase.from("job_assignments").upsert({
    business_id: membership.business_id,
    job_id: jobId,
    worker_id: workerId,
    assigned_by: user.id,
  });
  if (error) redirect("/jobs?error=assignment");
  revalidatePath("/jobs");
  redirect("/jobs?notice=worker-assigned");
}

export async function addJobCost(formData: FormData) {
  const { supabase, user, membership } = await currentMembership();
  const jobId = String(formData.get("jobId") || "");
  const category = String(formData.get("category") || "other");
  const description = String(formData.get("description") || "").trim();
  const reference = String(formData.get("reference") || "").trim();
  const amount = Number(formData.get("amount"));
  if (!jobId || !description || description.length > 180 || !Number.isFinite(amount) || amount <= 0 || !["materials", "subcontractor", "equipment", "travel", "other"].includes(category)) redirect("/jobs?error=cost-details");
  const { error } = await supabase.from("job_costs").insert({
    business_id: membership.business_id,
    job_id: jobId,
    created_by: user.id,
    category,
    amount,
    description,
    reference,
    occurred_on: String(formData.get("occurredOn") || "") || undefined,
    review_status: membership.role === "owner" ? "approved" : "pending",
    reviewed_by: membership.role === "owner" ? user.id : null,
    reviewed_at: membership.role === "owner" ? new Date().toISOString() : null,
  });
  if (error) redirect("/jobs?error=save-cost");
  revalidatePath("/jobs");
  redirect("/jobs?notice=cost-submitted");
}

export async function addTimeEntry(formData: FormData) {
  const { supabase, user, membership } = await currentMembership();
  if (membership.role !== "worker") redirect("/jobs?error=worker-only");
  const jobId = String(formData.get("jobId") || "");
  const notes = String(formData.get("notes") || "").trim();
  const hours = Number(formData.get("hours"));
  if (!jobId || !Number.isFinite(hours) || hours <= 0 || hours > 24) redirect("/jobs?error=time-details");
  const { error } = await supabase.from("time_entries").insert({
    business_id: membership.business_id,
    job_id: jobId,
    worker_id: user.id,
    work_date: String(formData.get("workDate") || "") || undefined,
    hours,
    notes,
    review_status: "pending",
  });
  if (error) redirect("/jobs?error=save-time");
  revalidatePath("/jobs");
  redirect("/jobs?notice=time-submitted");
}

export async function reviewSubmission(formData: FormData) {
  const { supabase, user, membership } = await currentMembership();
  if (membership.role !== "owner") redirect("/jobs?error=owner-only");
  const id = String(formData.get("id") || "");
  const table = formData.get("kind") === "time" ? "time_entries" : "job_costs";
  const status = formData.get("status") === "rejected" ? "rejected" : "approved";
  const { error } = await supabase.from(table).update({ review_status: status, reviewed_by: user.id, reviewed_at: new Date().toISOString() }).eq("id", id).eq("business_id", membership.business_id);
  if (error) redirect("/jobs?error=review");
  revalidatePath("/jobs");
  redirect("/jobs?notice=reviewed");
}

export async function setWorkerRate(formData: FormData) {
  const { supabase, user, membership } = await currentMembership();
  if (membership.role !== "owner") redirect("/jobs?error=owner-only");
  const workerId = String(formData.get("workerId") || "");
  const hourlyCost = Number(formData.get("hourlyCost"));
  if (!workerId || !Number.isFinite(hourlyCost) || hourlyCost < 0) redirect("/jobs?error=rate");
  const { error } = await supabase.from("worker_rates").upsert({
    business_id: membership.business_id,
    worker_id: workerId,
    hourly_cost: hourlyCost,
    updated_by: user.id,
  });
  if (error) redirect("/jobs?error=rate");
  revalidatePath("/jobs");
  redirect("/jobs?notice=rate-saved");
}

export async function archiveJob(formData: FormData) {
  const { supabase, membership } = await currentMembership();
  if (membership.role !== "owner") redirect("/jobs?error=owner-only");
  const id = String(formData.get("id") || "");
  const status = formData.get("status") === "active" ? "active" : "archived";
  const { error } = await supabase.from("jobs").update({ status }).eq("id", id).eq("business_id", membership.business_id);
  if (error) redirect("/jobs?error=job-update");
  revalidatePath("/jobs");
  redirect("/jobs?notice=job-updated");
}
