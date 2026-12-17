"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

/**
 * 3D human body (male / female) built from smooth shapes, with skin shading.
 * Click anywhere: the exact region is worked out from the 3D hit point
 * (front/back, left/right, height). The model faces the viewer, so the
 * patient's LEFT side is on the viewer's right (+x).
 */
export default function Body3D({ sex = "Female", selected, onSelect, view = "front" }) {
  const mountRef = useRef(null);
  const tipRef = useRef(null);
  const api = useRef({});
  const live = useRef({ onSelect, sex });
  live.current = { onSelect, sex };

  useEffect(() => {
    const mount = mountRef.current;
    const female = sex === "Female";
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, mount.clientWidth / mount.clientHeight, 0.1, 50);
    camera.position.set(0, 0.9, 4.6);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      mount.innerHTML = "<div style='padding:40px;color:#888;text-align:center'>3D is not available in this browser.</div>";
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    mount.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.88, 0);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.minDistance = 2.2;
    controls.maxDistance = 6;
    controls.minPolarAngle = Math.PI * 0.3;
    controls.maxPolarAngle = Math.PI * 0.62;

    // lights: soft key + cool fill + warm coral rim
    scene.add(new THREE.HemisphereLight(0xfff4ec, 0x1a1a1a, 1.2));
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(1.6, 2.6, 2.4);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x9fb6ff, 0.5);
    fill.position.set(-2, 1.2, 1.5);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xff5c39, 1.4);
    rim.position.set(-1.5, 1.8, -2.5);
    scene.add(rim);

    const skin = new THREE.MeshStandardMaterial({ color: 0xd29a7e, roughness: 0.62, metalness: 0.0 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x241914, roughness: 0.85 });
    const body = new THREE.Group();
    scene.add(body);
    const pickables = [];
    const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);

    const add = (mesh, zone, mat = skin) => {
      mesh.material = mat;
      mesh.userData.zone = zone;
      body.add(mesh);
      if (zone) pickables.push(mesh);
      return mesh;
    };
    const capsule = (a, b, r, zone) => {
      const len = a.distanceTo(b);
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, len - r * 0.4), 10, 24));
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
      return add(m, zone);
    };
    const blob = (p, r, s, zone, mat) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 28));
      m.position.copy(p);
      m.scale.set(...s);
      return add(m, zone, mat);
    };

    // ---------- torso (lathe profile, flattened front-to-back) ----------
    const profile = female
      ? [[0, 0.91], [0.165, 0.92], [0.178, 0.98], [0.15, 1.05], [0.126, 1.1], [0.138, 1.2], [0.152, 1.3], [0.146, 1.38], [0.1, 1.45], [0, 1.46]]
      : [[0, 0.91], [0.15, 0.92], [0.158, 0.98], [0.148, 1.05], [0.142, 1.1], [0.166, 1.22], [0.186, 1.32], [0.176, 1.4], [0.11, 1.46], [0, 1.47]];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 64));
    torso.scale.z = 0.64;
    add(torso, "torso");
    // pelvis / glutes
    blob(V(0, 0.9, -0.005), 0.165, female ? [1.12, 0.62, 0.74] : [1.0, 0.6, 0.7], "pelvis");
    if (female) {
      for (const s of [1, -1]) blob(V(0.075 * s, 1.255, 0.075), 0.066, [1, 0.92, 0.85], s > 0 ? "breastL" : "breastR");
    } else {
      for (const s of [1, -1]) blob(V(0.08 * s, 1.27, 0.06), 0.075, [1.15, 0.6, 0.55], "torso"); // pectorals
    }

    // ---------- head, neck, hair ----------
    capsule(V(0, 1.44), V(0, 1.55), female ? 0.042 : 0.05, "neck");
    const head = blob(V(0, 1.64), 0.1, [0.95, 1.18, 1.06], "head");
    blob(V(0, 1.625, 0.1), 0.017, [1, 1.3, 1.2], "head"); // nose
    for (const s of [1, -1]) blob(V(0.098 * s, 1.635), 0.02, [0.6, 1, 1], "head"); // ears
    if (female) {
      blob(V(0, 1.68, -0.012), 0.108, [1.0, 1.08, 1.08], null, hairMat);
      blob(V(0, 1.55, -0.06), 0.09, [1.15, 1.35, 0.7], null, hairMat); // hair at the back
    } else {
      blob(V(0, 1.705, -0.01), 0.1, [0.98, 0.62, 1.05], null, hairMat);
    }

    // ---------- arms ----------
    const sx = female ? 0.165 : 0.19;
    for (const s of [1, -1]) {
      const side = s > 0 ? "L" : "R";
      blob(V(sx * s, 1.38), female ? 0.048 : 0.058, [1, 1, 1], `shoulder${side}`);
      capsule(V((sx + 0.01) * s, 1.36), V((sx + 0.045) * s, 1.11), female ? 0.038 : 0.046, `arm${side}`);
      capsule(V((sx + 0.045) * s, 1.1), V((sx + 0.07) * s, 0.86), female ? 0.031 : 0.037, `arm${side}`);
      const hand = capsule(V((sx + 0.072) * s, 0.845), V((sx + 0.08) * s, 0.73), 0.03, `arm${side}`);
      hand.scale.z = 0.55;
    }

    // ---------- legs ----------
    const lx = female ? 0.092 : 0.088;
    for (const s of [1, -1]) {
      const side = s > 0 ? "L" : "R";
      capsule(V(lx * s, 0.88), V((lx + 0.01) * s, 0.5), female ? 0.078 : 0.074, `leg${side}`);
      blob(V((lx + 0.01) * s, 0.48, 0.012), 0.052, [1, 1, 1], `leg${side}`);
      capsule(V((lx + 0.01) * s, 0.46), V((lx + 0.012) * s, 0.09), female ? 0.047 : 0.052, `leg${side}`);
      const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.13, 8, 16));
      foot.rotation.x = Math.PI / 2;
      foot.position.set((lx + 0.012) * s, 0.04, 0.045);
      add(foot, `leg${side}`);
    }

    // ---------- markers ----------
    const hoverDot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false }));
    hoverDot.renderOrder = 10;
    hoverDot.visible = false;
    scene.add(hoverDot);
    const selDot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 20, 14), new THREE.MeshBasicMaterial({ color: 0xff5c39, depthTest: false }));
    const selHalo = new THREE.Mesh(new THREE.SphereGeometry(0.06, 24, 16), new THREE.MeshBasicMaterial({ color: 0xff5c39, transparent: true, opacity: 0.28, depthTest: false }));
    selDot.renderOrder = selHalo.renderOrder = 11;
    selDot.visible = selHalo.visible = false;
    scene.add(selDot, selHalo);

    // ---------- region from hit point ----------
    function regionFor(zone, p) {
      const side = p.x > 0 ? "Left" : "Right";
      const back = p.z < -0.01;
      switch (zone) {
        case "head": return back ? "Back of head" : p.y > 1.69 ? "Head (forehead)" : "Face / head";
        case "neck": return back ? "Back of neck" : "Neck / throat";
        case "breastL": return "Left breast";
        case "breastR": return "Right breast";
        case "shoulderL": return "Left shoulder";
        case "shoulderR": return "Right shoulder";
        case "torso":
          if (Math.abs(p.x) > 0.14 && p.y > 1.3) return `${side} shoulder`;
          if (back) return p.y > 1.16 ? "Upper back" : "Lower back";
          if (p.y > 1.17) return "Chest";
          if (p.y > 1.04) return "Upper abdomen (stomach)";
          return female ? "Lower abdomen (uterus / ovaries)" : "Lower abdomen";
        case "pelvis":
          if (back) return "Buttocks";
          if (Math.abs(p.x) < 0.075 && p.y < 0.9) return female ? "Pelvic / vaginal area" : "Groin / genitals";
          return Math.abs(p.x) > 0.1 ? `${side} hip` : female ? "Lower abdomen (uterus / ovaries)" : "Lower abdomen";
        case "armL": case "armR": {
          const s = zone === "armL" ? "Left" : "Right";
          if (p.y > 1.13) return `${s} upper arm`;
          if (p.y > 1.06) return `${s} elbow`;
          if (p.y > 0.86) return `${s} forearm`;
          return `${s} hand / wrist`;
        }
        case "legL": case "legR": {
          const s = zone === "legL" ? "Left" : "Right";
          if (p.y > 0.55) return back ? `Back of ${s.toLowerCase()} thigh` : `${s} thigh`;
          if (p.y > 0.42) return `${s} knee`;
          if (p.y > 0.11) return back ? `${s} calf` : `${s} shin`;
          return `${s} foot / ankle`;
        }
        default: return null;
      }
    }

    const ray = new THREE.Raycaster();
    const ptr = new THREE.Vector2();
    let downAt = null;
    const pick = (ev) => {
      const r = renderer.domElement.getBoundingClientRect();
      ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, camera);
      const hit = ray.intersectObjects(pickables, false)[0];
      if (!hit) return null;
      const local = body.worldToLocal(hit.point.clone());
      return { point: hit.point, label: regionFor(hit.object.userData.zone, local) };
    };
    const el = renderer.domElement;
    const onMove = (ev) => {
      const h = pick(ev);
      el.style.cursor = h ? "pointer" : "grab";
      hoverDot.visible = !!h;
      if (h) hoverDot.position.copy(h.point);
      const tip = tipRef.current;
      if (tip) {
        tip.style.display = h ? "block" : "none";
        if (h) {
          tip.textContent = h.label;
          const r = mount.getBoundingClientRect();
          tip.style.left = `${ev.clientX - r.left + 14}px`;
          tip.style.top = `${ev.clientY - r.top + 10}px`;
        }
      }
    };
    const onDown = (ev) => (downAt = { x: ev.clientX, y: ev.clientY });
    const onUp = (ev) => {
      if (!downAt || Math.hypot(ev.clientX - downAt.x, ev.clientY - downAt.y) > 6) return;
      const h = pick(ev);
      if (!h?.label) return;
      selDot.position.copy(h.point);
      selHalo.position.copy(h.point);
      selDot.visible = selHalo.visible = true;
      live.current.onSelect?.(h.label);
    };
    const onLeave = () => { hoverDot.visible = false; if (tipRef.current) tipRef.current.style.display = "none"; };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointerleave", onLeave);

    const ro = new ResizeObserver(() => {
      const w = mount.clientWidth, h = mount.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(mount);

    // rotate to front / back
    let targetAngle = 0;
    api.current.face = (v) => { targetAngle = v === "back" ? Math.PI : 0; };
    api.current.clear = () => { selDot.visible = selHalo.visible = false; };
    api.current.face(view);

    let raf, t0 = performance.now();
    const tick = (t) => {
      const az = controls.getAzimuthalAngle();
      if (targetAngle !== null) {
        const want = targetAngle;
        let diff = want - az;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        if (Math.abs(diff) > 0.002) {
          const off = camera.position.clone().sub(controls.target);
          off.applyAxisAngle(V(0, 1, 0), diff * 0.12);
          camera.position.copy(controls.target).add(off);
        } else targetAngle = null;
      }
      selHalo.scale.setScalar(1 + 0.25 * Math.sin((t - t0) / 220));
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    controls.addEventListener("start", () => { targetAngle = null; });
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointerleave", onLeave);
      controls.dispose();
      scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
      renderer.dispose();
      el.remove();
    };
  }, [sex]); // rebuild when switching male / female

  useEffect(() => { api.current.face?.(view); }, [view]);
  useEffect(() => { if (!selected) api.current.clear?.(); }, [selected]);

  return (
    <div ref={mountRef} className="relative h-full w-full">
      <div ref={tipRef} className="pointer-events-none absolute z-10 hidden whitespace-nowrap rounded-md bg-white px-2.5 py-1 text-xs font-medium text-black shadow-lg" />
    </div>
  );
}
