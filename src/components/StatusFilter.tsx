"use client";

import { useEffect, useState } from "react";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "offered", label: "Offered" },
  { key: "active", label: "Active" },
  { key: "claimed", label: "Claimed" },
  { key: "settled", label: "Settled" },
  { key: "cancelled", label: "Cancelled" },
];

export default function StatusFilter({ total }: { total: number }) {
  const [active, setActive] = useState("all");
  const [visible, setVisible] = useState(total);

  useEffect(() => {
    const cards = Array.from(document.querySelectorAll<HTMLElement>("[data-loan-status]"));
    let shown = 0;
    cards.forEach((card) => {
      const match = active === "all" || card.dataset.loanStatus === active;
      card.hidden = !match;
      if (match) shown += 1;
    });
    setVisible(shown);
  }, [active]);

  return (
    <div className="km-controls">
      <div className="km-filters" role="group" aria-label="Filter loans by status">
        {FILTERS.map((filter) => (
          <button
            key={filter.key}
            type="button"
            className={`km-filter${active === filter.key ? " active" : ""}`}
            aria-pressed={active === filter.key}
            onClick={() => setActive(filter.key)}
          >
            {filter.label}
          </button>
        ))}
      </div>
      <span className="km-controls-note">
        {visible} of {total} shown
      </span>
    </div>
  );
}
