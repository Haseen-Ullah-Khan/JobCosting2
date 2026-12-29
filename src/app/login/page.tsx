import Link from "next/link";
import { signIn } from "@/app/actions";
import { isSupabaseConfigured } from "@/lib/supabase/server";

type Props = { searchParams: Promise<{ error?: string; notice?: string; setup?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const query = await searchParams;
  const authAvailable = isSupabaseConfigured();
  const errorText = query.error === "invalid" ? "That email and password don’t match. Try again." : query.error === "missing" ? "Enter your email and password." : null;
  return <main className="login-wrap">
    <section className="login-story">
      <Link className="brand" href="/" aria-label="JobTrack home"><span className="brand-mark">J<b>+</b></span><span><span className="brand-name">Job<span>Track</span></span><span className="brand-tag">JOBS &amp; COSTS</span></span></Link>
      <div><h1>Spend less time chasing costs.</h1><p>Keep job details, costs, and crew hours in one easy place. Know how the work is going before the day is done.</p></div>
      <p className="desktop-only">Made for the office, the truck, and the job site.</p>
    </section>
    <section className="login-aside"><div className="login-card">
      <h2>Welcome back</h2><p>Sign in to see your jobs and keep things moving.</p>
      {query.notice === "signed-up" && <div className="check-email">Your account is ready. Sign in to continue.</div>}
      {query.notice === "check-email" && <div className="check-email">Check your email for a confirmation link. Then come back here to sign in.</div>}
      {(query.setup || !authAvailable) && <div className="notice">Add your Supabase settings to <code>.env.local</code> to turn on sign in.</div>}
      {errorText && <div className="notice notice-error" role="alert">{errorText}</div>}
      <form action={signIn} className="login-form">
        <label className="field">Email<input name="email" type="email" autoComplete="email" required disabled={!authAvailable} placeholder="you@yourbusiness.com" /></label>
        <label className="field">Password<input name="password" type="password" autoComplete="current-password" required disabled={!authAvailable} placeholder="Your password" /></label>
        <button className="button button-primary" type="submit" disabled={!authAvailable}>Sign in</button>
      </form>
      <Link className="login-link" href="/calculator/index.html">Try the free job cost calculator</Link>
      <Link className="login-link" href="/signup">Set up your business</Link>
    </div></section>
  </main>;
}
