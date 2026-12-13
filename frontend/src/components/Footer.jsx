import React from "react";
import { ArrowUp } from "lucide-react";

export default function Footer() {
  return <footer className="folio-footer folio-wrap">
    <span>© {new Date().getFullYear()} Gunvanth Madabattula</span>
    <div>
      <button onClick={() => window.scrollTo({ top: 0 })}>Back to top <ArrowUp size={14} /></button>
    </div>
  </footer>;
}
