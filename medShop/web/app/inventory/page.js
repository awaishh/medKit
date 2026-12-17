"use client";
import { useEffect, useMemo, useState } from "react";
import { Search, Minus, Plus, Pill, History, LogIn, LogOut, CheckCircle2, XCircle, Boxes } from "lucide-react";
import RxHeader from "@/components/RxHeader";
import { api, getSession, getSocket } from "@/lib/api";
import { useOwner } from "@/lib/useOwner";
import { CHIPS, chipOf, stockState, sku, medName, rupees } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const STOCK_FILTERS = [["all", "All stock"], ["low", "Low stock"], ["out", "Out of stock"]];

export default function Inventory() {
  const { shop, setShop, signOut, end, email } = useOwner();
  const [catalog, setCatalog] = useState([]);
  const [query, setQuery] = useState("");
  const [chip, setChip] = useState("All");
  const [level, setLevel] = useState("all");
  const [error, setError] = useState("");
  const [draft, setDraft] = useState({}); // id -> typed value

  useEffect(() => {
    if (!getSession()) return;
    api("/api/catalog").then(setCatalog).catch((e) => setError(e.message));
    const s = getSocket();
    const onShop = (x) => setShop((cur) => (cur && x.shopId === cur.shopId ? x : cur));
    s.on("shop:update", onShop);
    return () => s.off("shop:update", onShop);
  }, [setShop]);

  const stock = (id) => shop?.inventory?.[id] ?? 0;
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog
      .map((c, i) => ({ ...c, sku: sku(i) }))
      .filter((c) => (chip === "All" || chipOf(c.category) === chip)
        && (level === "all" || stockState(shop?.inventory?.[c.id] ?? 0).key === level)
        && (!q || [c.brand, c.generic, c.category, c.strength].join(" ").toLowerCase().includes(q)));
  }, [catalog, query, chip, level, shop]);

  const totals = useMemo(() => {
    const vals = catalog.map((c) => stock(c.id));
    return { units: vals.reduce((a, b) => a + b, 0), low: vals.filter((v) => v > 0 && v <= 5).length, out: vals.filter((v) => v === 0).length };
  }, [catalog, shop]); // eslint-disable-line react-hooks/exhaustive-deps

  async function setStock(id, qty) {
    setError("");
    try {
      setShop(await api("/api/owner/stock", { method: "PATCH", body: JSON.stringify({ catalogId: id, qty }) }));
    } catch (e) {
      if (e.status === 401) return end("expired");
      setError(e.message);
    }
  }
  function commit(id) {
    const v = draft[id];
    setDraft((d) => { const n = { ...d }; delete n[id]; return n; });
    if (v !== undefined && v !== "" && Number(v) !== stock(id)) setStock(id, Number(v));
  }

  return (
    <div className="flex min-h-screen flex-col">
      <RxHeader shop={shop} email={email} active="inventory" onSignOut={signOut} />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-12">
        <section className="flex flex-col items-center gap-4 text-center">
          <div className="flex max-w-2xl flex-col gap-2">
            <h1 className="text-balance text-[40px] font-bold leading-[48px] tracking-[-0.5px]">Medicine catalog &amp; stock</h1>
            <p className="text-pretty text-base text-rx-muted">
              Keep {shop?.name || "your pharmacy"}&apos;s stock up to date. medKit orders are checked against these numbers, and accepted orders reduce them automatically.
            </p>
          </div>
          <form role="search" onSubmit={(e) => e.preventDefault()} className="flex w-full max-w-2xl items-center rounded-md border border-rx-line bg-rx-card p-1.5 transition-colors focus-within:border-rx-primary focus-within:ring-2 focus-within:ring-rx-primary/20">
            <Search className="ml-3 mr-2 size-4 text-rx-muted" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} type="search" aria-label="Search medicines" placeholder="Search medicines (e.g., Dolo, Metformin, Azithromycin)..."
              className="flex-1 bg-transparent px-2 py-2 text-sm outline-none placeholder:text-rx-muted" />
            <button type="submit" className="rounded-md bg-rx-primary px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-rx-primary-2">Search</button>
          </form>
          <div role="group" aria-label="Filter by category" className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {CHIPS.map((c) => (
              <button key={c.key} onClick={() => setChip(c.key)} className={cn("rounded-full px-4 py-1.5 text-xs font-medium transition-colors", chip === c.key ? "bg-rx-primary text-white" : "border border-rx-line bg-rx-card text-rx-muted hover:bg-rx-low")}>{c.label}</button>
            ))}
          </div>
        </section>

        <div className="flex flex-col justify-between gap-3 border-b border-rx-line pb-3 md:flex-row md:items-center">
          <div className="flex items-center gap-2">
            {STOCK_FILTERS.map(([k, l]) => (
              <button key={k} onClick={() => setLevel(k)} className={cn("rounded-md px-3 py-1.5 text-xs font-medium", level === k ? "bg-rx-variant text-rx-primary" : "text-rx-muted hover:bg-rx-low")}>
                {l}{k === "low" ? ` (${totals.low})` : k === "out" ? ` (${totals.out})` : ""}
              </button>
            ))}
          </div>
          <p className="text-sm font-medium text-rx-muted tabular-nums" data-testid="results-count">Showing {items.length} of {catalog.length} medicines · {totals.units} units in stock</p>
        </div>

        {error && <p role="alert" className="rounded-md bg-rx-error-bg px-4 py-2.5 text-sm text-rx-error-ink">{error}</p>}

        <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
          <section aria-label="Medicine list">
            {!shop || !catalog.length ? (
              <p className="py-16 text-center text-sm text-rx-muted">Loading stock…</p>
            ) : items.length ? (
              <div className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-2">
                {items.map((c) => {
                  const q = stock(c.id);
                  const st = stockState(q);
                  return (
                    <article key={c.id} data-testid="med-card" data-id={c.id} className="flex h-full flex-col justify-between gap-4 rounded-md border border-rx-line bg-rx-card p-5">
                      <header className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 gap-3">
                          {c.imageUrl ? <img src={c.imageUrl} alt="" className="size-11 shrink-0 rounded border border-rx-container object-contain" /> : <span className="flex size-11 items-center justify-center rounded bg-rx-low"><Pill className="size-4 text-rx-muted" /></span>}
                          <div className="flex min-w-0 flex-col gap-1">
                            <h2 className="text-base font-medium">{medName(c)}</h2>
                            <p className="text-xs text-rx-muted">{c.generic} • {c.pack}</p>
                          </div>
                        </div>
                        <span role="status" className={cn("inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium", st.cls)}>{st.label}</span>
                      </header>
                      <div className="flex items-baseline justify-between border-t border-rx-container pt-3">
                        <span className="font-mono text-[13px] font-medium text-rx-muted tabular-nums">{c.sku}</span>
                        <span className="text-lg font-semibold tabular-nums">{rupees(c.price)}</span>
                      </div>
                      <footer className="flex items-center justify-between rounded-md bg-rx-low px-3 py-1.5">
                        <span className="text-sm font-medium text-rx-muted">Units in stock</span>
                        <div className="flex items-center gap-1">
                          <button onClick={() => setStock(c.id, q - 1)} disabled={q <= 0} aria-label={`One less ${medName(c)}`} className="flex size-8 items-center justify-center rounded border border-rx-line bg-rx-card disabled:opacity-40"><Minus className="size-3.5" /></button>
                          <input value={draft[c.id] ?? q} inputMode="numeric" aria-label={`Stock of ${medName(c)}`} data-testid="stock-qty"
                            onChange={(e) => setDraft((d) => ({ ...d, [c.id]: e.target.value.replace(/\D/g, "").slice(0, 3) }))}
                            onBlur={() => commit(c.id)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                            className="h-8 w-12 rounded border border-transparent bg-transparent text-center font-mono text-sm font-medium tabular-nums outline-none focus:border-rx-primary focus:bg-white" />
                          <button onClick={() => setStock(c.id, q + 1)} disabled={q >= 999} aria-label={`One more ${medName(c)}`} className="flex size-8 items-center justify-center rounded border border-rx-line bg-rx-card disabled:opacity-40"><Plus className="size-3.5" /></button>
                        </div>
                      </footer>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-4 rounded-md border border-rx-line bg-rx-card p-12 text-center">
                <Pill className="size-10 text-rx-muted" />
                <div>
                  <h2 className="text-lg font-semibold">No medicines match</h2>
                  <p className="text-sm text-rx-muted">Try another spelling or clear the filters.</p>
                </div>
                <button onClick={() => { setQuery(""); setChip("All"); setLevel("all"); }} className="rounded-md bg-rx-primary px-5 py-2.5 text-sm font-medium text-white hover:bg-rx-primary-2">Clear Search &amp; Filters</button>
              </div>
            )}
          </section>

          <aside className="h-fit rounded-md border border-rx-line bg-rx-card p-5 lg:sticky lg:top-24" aria-label="Activity log" data-testid="activity">
            <h2 className="flex items-center gap-2 text-sm font-semibold"><History className="size-4 text-rx-primary" /> Activity log</h2>
            <p className="mt-1 text-xs text-rx-muted">Every sign-in, order decision and stock change on this pharmacy&apos;s account.</p>
            <ol className="mt-4 flex flex-col gap-3">
              {(shop?.activity || []).slice(0, 15).map((a, i) => <ActivityLine key={i} a={a} />)}
              {!shop?.activity?.length && <li className="text-xs text-rx-muted">Nothing yet.</li>}
            </ol>
          </aside>
        </div>
      </main>
    </div>
  );
}

function ActivityLine({ a }) {
  const t = new Date(a.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const [Icon, text, cls] = {
    signin: [LogIn, "Signed in", "text-rx-muted"],
    signout: [LogOut, "Signed out", "text-rx-muted"],
    accepted: [CheckCircle2, `Accepted ${a.code}`, "text-rx-success"],
    declined: [XCircle, `Declined ${a.code}`, "text-rx-error"],
    stock: [Boxes, `${a.name}: ${a.from} → ${a.to}`, "text-rx-primary"],
  }[a.action] || [History, a.action, "text-rx-muted"];
  return (
    <li className="flex gap-2.5 text-xs">
      <Icon className={cn("mt-0.5 size-3.5 shrink-0", cls)} />
      <div className="min-w-0">
        <p className="text-rx-ink">{text}</p>
        <p className="truncate text-rx-muted">{a.by} · {t}</p>
      </div>
    </li>
  );
}
