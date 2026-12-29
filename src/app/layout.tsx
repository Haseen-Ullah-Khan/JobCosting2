import type { Metadata } from "next";
import "./globals.css";
import "./calculator-workspace.css";

export const metadata: Metadata = {
  title: "JobTrack — Keep your jobs on track",
  description: "Simple job costs and time tracking for contractors and small crews.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
