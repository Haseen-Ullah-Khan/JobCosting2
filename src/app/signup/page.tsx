import Link from "next/link";
import { signUp } from "@/app/actions";
import { isSupabaseConfigured } from "@/lib/supabase/server";

type Props = { searchParams: Promise<{ error?: string; setup?: string }> };

export default async function SignUpPage({ searchParams }: Props) {
  const query = await searchParams;
  const authAvailable = isSupabaseConfigured();
  return <main className="login-wrap">
    <section className="login-story">
      <Link className="brand" href="/" aria-label="JobTrack home"><span className="brand-mark">J<b>+</b></span><span><span className="brand-name">Job<span>Track</span></span><span className="brand-tag">JOBS &amp; COSTS</span></span></Link>
      <div><h1>Start with one job.</h1><p>Add your business, enter a job, and keep costs in view. Invite workers when you’re ready.</p></div>
      <p className="desktop-only">Simple enough to use between jobs.</p>
    </section>
    <section className="login-aside"><div className="login-card">
      <h2>Set up your business</h2><p>Create the owner login. Workers can be invited from inside your account.</p>
      {(query.setup || !authAvailable) && <div className="notice">Add your Supabase settings to <code>.env.local</code> to turn on account creation.</div>}
      {query.error && <div className="notice notice-error" role="alert">Use a business name and a password with at least 10 characters.</div>}
      <form action={signUp} className="login-form">
        <label className="field">Business name<input name="businessName" required maxLength={100} disabled={!authAvailable} placeholder="e.g. Morgan Home Repairs" /></label>
        <label className="field">Your email<input name="email" type="email" autoComplete="email" required disabled={!authAvailable} placeholder="you@yourbusiness.com" /></label>
        <label className="field">Create a password<input name="password" type="password" autoComplete="new-password" minLength={10} required disabled={!authAvailable} placeholder="At least 10 characters" /></label>
        <button className="button button-primary" type="submit" disabled={!authAvailable}>Create owner account</button>
      </form>
      <Link className="login-link" href="/calculator/index.html">Use the calculator without an account</Link>
      <Link className="login-link" href="/login">I already have an account</Link>
    </div></section>
  </main>;
}
