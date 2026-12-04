import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

export default function Disclosure({ title, className, children }) {
  const [open, setOpen] = useState(false);
  return (
    <details className={className} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>{title}<ChevronDown size={18} aria-hidden="true" /></summary>
      {open && children}
    </details>
  );
}
