import { redirect } from "next/navigation";
import Link from "next/link";
import { createBusiness } from "@/app/actions";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

type Props = { searchParams: Promise<{ error?: string }> };

export default async function SetupPage({ searchParams }: Props) {
  const query = await searchParams;
  if (!isSupabaseConfigured()) redirect("/login?setup=1");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("business_memberships").select("business_id").eq("user_id", user.id).limit(1).maybeSingle();
  if (membership) redirect("/jobs");
  const name = String(user.user_metadata?.business_name || "");
  return <main className="login-wrap">
    <section className="login-story"><Link className="brand" href="/" aria-label="JobTrack home"><span className="brand-mark">J<b>+</b></span><span><span className="brand-name">Job<span>Track</span></span><span className="brand-tag">JOBS &amp; COSTS</span></span></Link><div><h1>One quick setup.</h1><p>Confirm your business details and choose the currency you use for job prices and costs.</p></div></section>
    <section className="login-aside"><div className="login-card"><h2>Your business</h2><p>This creates your private workspace. Invite workers after setup.</p>
      {query.error && <div className="notice notice-error">Couldn’t finish setup. Check the details and try again.</div>}
      <form action={createBusiness} className="login-form">
        <label className="field">Business name<input name="businessName" defaultValue={name} required maxLength={100} /></label>
        <label className="field">Currency<select name="currency" defaultValue="PKR"><option value="PKR">Pakistani rupee (PKR)</option><option value="USD">US dollar (USD)</option><option value="GBP">Pound sterling (GBP)</option><option value="EUR">Euro (EUR)</option><option value="CAD">Canadian dollar (CAD)</option><option value="AUD">Australian dollar (AUD)</option></select></label>
        <button className="button button-primary" type="submit">Create my workspace</button>
      </form>
    </div></section>
  </main>;
}
