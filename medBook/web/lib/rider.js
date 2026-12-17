/** Simulated rider position from the job status and when that status started (no GPS in the demo). */
export function riderPosition(job, now = Date.now()) {
  const P = job?.pickup, D = job?.drop;
  if (!P?.lat || !D?.lat) return null;
  const lerp = (a, b, t) => ({ lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t });
  const since = (now - new Date(job.updatedAt || job.createdAt).getTime()) / 1000;
  const start = { lat: P.lat + 0.006, lng: P.lng - 0.009 }; // rider starts a few streets away
  switch (job.status) {
    case "ASSIGNED": return lerp(start, P, Math.min(1, since / 25));
    case "PICKED_UP": return P;
    case "ON_THE_WAY": return lerp(P, D, Math.min(0.96, since / 45));
    case "DELIVERED": return D;
    default: return null;
  }
}
