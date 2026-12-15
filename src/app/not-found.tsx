import Link from "next/link";

export default function NotFound() {
  return (
    <section className="km-zone">
      <div className="km-shell">
        <div className="km-empty visible">
          <strong>Not found</strong>
          That page does not exist, or the loan it points at is not on the recorded deployment.
          <div style={{ marginTop: 22 }}>
            <Link className="km-secondary" href="/loans">
              Back to the board
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
