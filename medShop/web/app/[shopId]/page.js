"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Search, ShoppingCart, X, Minus, Plus, CheckCircle2, Pill, Trash2, Loader2 } from "lucide-react";
import RxHeader from "@/components/RxHeader";
import { api, getToken, clearToken, getSocket, joinRoom } from "@/lib/api";
import { CHIPS, chipOf, stockState, sku, medName, rupees } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export default function CatalogPage() {
  const { shopId } = useParams();
  const router = useRouter();
  const [shop, setShop] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [chip, setChip] = useState("All");
  const [cart, setCart] = useState([]); // [{catalogId, quantity}]
  const [drawer, setDrawer] = useState(false);
  const [token, setTok] = useState("");

  useEffect(() => {
    setTok(getToken(shopId));
    try { setCart(JSON.parse(localStorage.getItem(`medshop_cart_${shopId}`) || "[]")); } catch {}
    api(`/api/shops/${shopId}`).then(setShop).catch((e) => setError(e.message));
    api("/api/catalog").then(setCatalog).catch((e) => setError(e.message));
    // live stock
    const s = getSocket();
    joinRoom(`catalog:${shopId}`);
    const onShop = (x) => { if (x.shopId === shopId) setShop(x); };
    s.on("shop:update", onShop);
    return () => s.off("shop:update", onShop);
  }, [shopId]);

  const saveCart = (c) => { setCart(c); localStorage.setItem(`medshop_cart_${shopId}`, JSON.stringify(c)); };
  const owner = !!token;
  const stock = (id) => shop?.inventory?.[id] ?? 0;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog
      .map((c, i) => ({ ...c, sku: sku(i) }))
      .filter((c) => (chip === "All" || chipOf(c.category) === chip) && (!q || [c.brand, c.generic, c.category, c.strength].join(" ").toLowerCase().includes(q)));
  }, [catalog, query, chip]);

  function add(c) {
    const have = cart.find((x) => x.catalogId === c.id);
    saveCart(have ? cart.map((x) => (x.catalogId === c.id ? { ...x, quantity: Math.min(10, x.quantity + 1) } : x)) : [...cart, { catalogId: c.id, quantity: 1 }]);
    setDrawer(true);
  }

  async function setStock(id, qty) {
    try {
      setShop(await api("/api/owner/stock", { method: "PATCH", token, body: JSON.stringify({ catalogId: id, qty }) }));
    } catch (e) {
      if (e.status === 401) { clearToken(shopId); setTok(""); }
    }
  }

  if (error) return <div className="mx-auto max-w-xl p-10"><p className="rounded-md bg-rx-error-bg px-4 py-3 text-rx-error-ink">{error}</p></div>;

  const cartCount = cart.reduce((s, x) => s + x.quantity, 0);
  return (
    <div className="flex min-h-screen flex-col">
      {owner ? (
        <RxHeader shop={shop} shopId={shopId} variant="owner" active="catalog" onSignOut={() => { clearToken(shopId); router.push(`/${shopId}/login`); }} />
      ) : (
        <RxHeader shop={shop} shopId={shopId} variant="public" active="catalog" cartCount={cartCount} onOpenCart={() => setDrawer(true)} />
      )}

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-12">
        <section aria-labelledby="catalog-heading" className="flex flex-col items-center gap-4 text-center">
          <div className="flex max-w-2xl flex-col gap-2">
            <h1 id="catalog-heading" className="text-balance text-[40px] font-bold leading-[48px] tracking-[-0.5px]">
              {owner ? "Medicine stock" : "Find medicines and check availability"}
            </h1>
            <p className="text-pretty text-base text-rx-muted">
              {owner
                ? "Keep stock up to date. Orders from medKit are checked against these numbers."
                : "Search our pharmacy stock by medicine name, generic salt, or category, then submit an order request for counter pickup."}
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
              <button key={c.key} onClick={() => setChip(c.key)}
                className={cn("rounded-full px-4 py-1.5 text-xs font-medium transition-colors", chip === c.key ? "bg-rx-primary text-white" : "border border-rx-line bg-rx-card text-rx-muted hover:bg-rx-low")}>
                {c.label}
              </button>
            ))}
          </div>
        </section>

        <div className="flex items-center justify-between border-b border-rx-line pb-3">
          <p className="text-sm font-medium text-rx-muted tabular-nums" data-testid="results-count">Showing {visible.length} of {catalog.length} medicines</p>
          <p className="text-xs text-rx-muted">{owner ? "Changes are live for customers and medKit" : "Same-day counter pickup • Verified by pharmacist"}</p>
        </div>

        <section aria-label="Medicine list">
          {!shop || !catalog.length ? (
            <div className="flex justify-center py-16"><Loader2 className="size-6 animate-spin text-rx-muted" /></div>
          ) : visible.length ? (
            <div className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-2 lg:grid-cols-3">
              {visible.map((c) => {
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
                    <footer>
                      {owner ? (
                        <div className="flex items-center justify-between rounded-md bg-rx-low px-3 py-1.5">
                          <span className="text-sm font-medium text-rx-muted">In stock</span>
                          <div className="flex items-center gap-1">
                            <button onClick={() => setStock(c.id, q - 1)} disabled={q <= 0} aria-label={`Less ${medName(c)}`} className="flex size-8 items-center justify-center rounded border border-rx-line bg-rx-card disabled:opacity-40"><Minus className="size-3.5" /></button>
                            <span className="w-10 text-center font-mono text-sm font-medium tabular-nums" data-testid="stock-qty">{q}</span>
                            <button onClick={() => setStock(c.id, q + 1)} aria-label={`More ${medName(c)}`} className="flex size-8 items-center justify-center rounded border border-rx-line bg-rx-card"><Plus className="size-3.5" /></button>
                          </div>
                        </div>
                      ) : q > 0 ? (
                        <button onClick={() => add(c)} data-testid="request-order" className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-rx-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-rx-primary-2">
                          <ShoppingCart className="size-4" /> Request Order
                        </button>
                      ) : (
                        <button disabled className="inline-flex w-full cursor-not-allowed items-center justify-center rounded-md bg-rx-high px-4 py-2 text-sm font-medium text-rx-muted opacity-70">Currently Unavailable</button>
                      )}
                    </footer>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4 rounded-md border border-rx-line bg-rx-card p-12 text-center">
              <Pill className="size-10 text-rx-muted" />
              <div>
                <h2 className="text-lg font-semibold">No medicines match your search</h2>
                <p className="text-sm text-rx-muted">Try checking the spelling or clearing your active category filter.</p>
              </div>
              <button onClick={() => { setQuery(""); setChip("All"); }} className="rounded-md bg-rx-primary px-5 py-2.5 text-sm font-medium text-white hover:bg-rx-primary-2">Clear Search &amp; Filters</button>
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-rx-line bg-rx-low py-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 text-rx-muted">
          <p className="text-xs">{shop?.name} • {shop?.address} • Open Daily 8:00 AM – 9:00 PM</p>
          <Link href={owner ? `/${shopId}/orders` : `/${shopId}/login`} className="text-xs font-medium text-rx-primary hover:underline">{owner ? "Order Checklist" : "Owner Sign In"}</Link>
        </div>
      </footer>

      {drawer && !owner && <OrderDrawer shopId={shopId} catalog={catalog} cart={cart} saveCart={saveCart} stock={stock} onClose={() => setDrawer(false)} />}
    </div>
  );
}

function OrderDrawer({ shopId, catalog, cart, saveCart, stock, onClose }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(null);
  const lines = cart.map((x) => ({ ...x, c: catalog.find((c) => c.id === x.catalogId) })).filter((x) => x.c);
  const total = lines.reduce((s, x) => s + x.c.price * x.quantity, 0);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const setQty = (id, q) => saveCart(q <= 0 ? cart.filter((x) => x.catalogId !== id) : cart.map((x) => (x.catalogId === id ? { ...x, quantity: Math.min(10, q) } : x)));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api(`/api/shops/${shopId}/counter-orders`, { method: "POST", body: JSON.stringify({ customerName: name, phone, items: cart }) });
      setSent(r.code);
      saveCart([]);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <>
      <div className="rx-fade fixed inset-0 z-40 bg-black/25" onClick={onClose} />
      <aside aria-label="Customer order request" data-testid="drawer" className="rx-drawer fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col gap-6 border-l border-rx-line bg-rx-card p-6">
        <div className="flex items-center justify-between border-b border-rx-line pb-4">
          <div>
            <h2 className="text-lg font-semibold">Order Request</h2>
            <p className="text-xs text-rx-muted">Owner will confirm medicine availability</p>
          </div>
          <button onClick={onClose} aria-label="Close order drawer" className="flex size-9 items-center justify-center rounded-md border border-rx-line hover:bg-rx-low"><X className="size-4" /></button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto">
          {sent ? (
            <div className="flex items-start gap-2.5 rounded-md bg-rx-success-bg p-4 text-rx-success-ink" data-testid="order-sent">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
              <p className="text-sm">Order request <b className="font-mono">{sent}</b> sent! The shop owner will tick your medicines as available shortly. Show this number at the counter.</p>
            </div>
          ) : null}

          {lines.length ? (
            <ul className="flex flex-col gap-3">
              {lines.map(({ c, quantity }) => (
                <li key={c.id} className="flex items-center justify-between gap-3 rounded-md border border-rx-line bg-rx-low p-3">
                  <div className="min-w-0">
                    <p className="text-base font-medium">{medName(c)}</p>
                    <p className="text-xs text-rx-muted tabular-nums">Qty: {quantity} • {rupees(c.price)} each</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center rounded-md border border-rx-line bg-rx-card">
                      <button onClick={() => setQty(c.id, quantity - 1)} aria-label="Less" className="flex size-7 items-center justify-center">{quantity === 1 ? <Trash2 className="size-3.5" /> : <Minus className="size-3.5" />}</button>
                      <span className="w-6 text-center text-sm tabular-nums">{quantity}</span>
                      <button onClick={() => setQty(c.id, quantity + 1)} disabled={quantity >= Math.min(10, stock(c.id))} aria-label="More" className="flex size-7 items-center justify-center disabled:opacity-40"><Plus className="size-3.5" /></button>
                    </div>
                    <span className="w-20 text-right font-mono text-[13px] font-medium text-rx-primary tabular-nums">{rupees(c.price * quantity)}</span>
                  </div>
                </li>
              ))}
              <li className="flex justify-between px-1 pt-1 text-sm font-semibold"><span>Total (pay at counter)</span><span className="tabular-nums">{rupees(total)}</span></li>
            </ul>
          ) : !sent ? (
            <p className="rounded-md bg-rx-low p-6 text-center text-sm text-rx-muted">No medicines yet. Use “Request Order” on a medicine to add it here.</p>
          ) : null}

          {lines.length > 0 && (
            <form onSubmit={submit} className="flex flex-col gap-4 border-t border-rx-line pt-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium">Customer name</span>
                <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g., Priya Nair" className="w-full rounded-md border border-rx-line px-3.5 py-2.5 text-sm outline-none focus:border-rx-primary focus:ring-2 focus:ring-rx-primary/20" />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium">Phone number</span>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} required type="tel" placeholder="e.g., 98100 23456" className="w-full rounded-md border border-rx-line px-3.5 py-2.5 text-sm outline-none focus:border-rx-primary focus:ring-2 focus:ring-rx-primary/20" />
              </label>
              {error && <p role="alert" className="rounded-md bg-rx-error-bg px-3 py-2 text-xs text-rx-error">{error}</p>}
              <button type="submit" disabled={busy} data-testid="submit-order" className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-rx-primary px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-rx-primary-2 disabled:opacity-60">
                {busy ? <Loader2 className="size-4 animate-spin" /> : "Submit Order Request"}
              </button>
            </form>
          )}
        </div>
      </aside>
    </>
  );
}
