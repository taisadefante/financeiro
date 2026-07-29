"use client";

import Menu from "./Menu";
import { Protected } from "./AuthProvider";

export default function LayoutApp({ children }: { children: React.ReactNode }) {
  return (
    <Protected>
      <div className="container-fluid p-0">
        <div className="row g-0">
          <div className="col-12 col-lg-3 col-xl-2"><Menu /></div>
          <main className="col-12 col-lg-9 col-xl-10" style={{ background: "#f5f7fb", minHeight: "100vh", padding: "28px 5%" }}>{children}</main>
        </div>
      </div>
    </Protected>
  );
}
