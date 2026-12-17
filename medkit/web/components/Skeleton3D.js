"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

/**
 * Clickable 3D skeleton built from simple shapes (no external model).
 * Facing the viewer, the patient's LEFT side is on the viewer's right (+x).
 */
export default function Skeleton3D({ selected, marked = [], onSelect }) {
  const mountRef = useRef(null);
  const tipRef = useRef(null);
  const live = useRef({ selected, marked, onSelect });
  live.current = { selected, marked, onSelect };

  useEffect(() => {
    const mount = mountRef.current;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, mount.clientWidth / mount.clientHeight, 0.1, 50);
    camera.position.set(0, 1.0, 3.6);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      mount.innerHTML = "<div class='nogl'>3D is not available in this browser. Use the list of body parts instead.</div>";
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.92, 0);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.minDistance = 1.4;
    controls.maxDistance = 5;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.9;
    controls.addEventListener("start", () => (controls.autoRotate = false));

    scene.add(new THREE.HemisphereLight(0xffffff, 0x7a8aa0, 1.15));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(2, 3, 3);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x9ec5ff, 0.7);
    rim.position.set(-2, 1.5, -3);
    scene.add(rim);

    // ---------- build the skeleton ----------
    const BONE = 0xeee3cc;
    const parts = [];
    const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
    const side = (x) => (x > 0 ? "Left" : "Right");
    const add = (mesh, part, mat) => {
      mesh.material = mat || new THREE.MeshStandardMaterial({ color: BONE, roughness: 0.55, metalness: 0.05 });
      mesh.userData.part = part;
      mesh.userData.base = mesh.material.color.getHex();
      scene.add(mesh);
      parts.push(mesh);
      return mesh;
    };
    const limb = (a, b, r, part) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r, a.distanceTo(b), 14));
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
      return add(m, part);
    };
    const ball = (p, r, part, s) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18));
      m.position.copy(p);
      if (s) m.scale.set(...s);
      return add(m, part);
    };
    const box = (p, s, part) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(...s));
      m.position.copy(p);
      return add(m, part);
    };

    // head
    ball(V(0, 1.665, 0), 0.115, "Head", [1, 1.12, 1.08]);
    box(V(0, 1.535, 0.035), [0.11, 0.05, 0.1], "Head");
    const socket = new THREE.MeshStandardMaterial({ color: 0x2a2522 });
    for (const x of [-0.042, 0.042]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), socket);
      eye.position.set(x, 1.675, 0.1);
      scene.add(eye);
    }
    // neck + spine
    limb(V(0, 1.42, -0.02), V(0, 1.52, -0.01), 0.03, "Neck");
    for (let i = 0; i < 11; i++) {
      const y = 1.4 - i * 0.043;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 12));
      m.position.set(0, y, -0.045);
      add(m, y > 1.17 ? "Upper back" : "Lower back");
    }
    // ribcage + sternum
    for (let i = 0; i < 7; i++) {
      const r = 0.1 + 0.055 * Math.sin(((i + 1) / 8) * Math.PI);
      const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 8, 40));
      m.scale.set(1, 0.72, 1);
      m.rotation.x = Math.PI / 2;
      m.position.set(0, 1.36 - i * 0.042, -0.01);
      add(m, "Chest");
    }
    box(V(0, 1.24, 0.1), [0.035, 0.2, 0.02], "Chest");
    // belly (soft area, translucent)
    const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.06, 8, 16));
    belly.position.set(0, 1.06, 0.01);
    add(belly, "Stomach / belly", new THREE.MeshStandardMaterial({ color: 0xf2b8b0, transparent: true, opacity: 0.22, roughness: 0.8 }));
    // pelvis
    const pelvis = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.035, 12, 32));
    pelvis.rotation.x = Math.PI / 2 - 0.35;
    pelvis.scale.set(1.15, 0.8, 1);
    pelvis.position.set(0, 0.95, 0);
    add(pelvis, "Hips / pelvis");

    for (const s of [1, -1]) {
      const x = (v) => v * s;
      // shoulder + arm
      limb(V(x(0.02), 1.41, 0.06), V(x(0.19), 1.425, 0), 0.014, `${side(s)} shoulder`);
      ball(V(x(0.205), 1.4, 0), 0.042, `${side(s)} shoulder`);
      limb(V(x(0.215), 1.38, 0), V(x(0.25), 1.11, 0), 0.026, `${side(s)} upper arm`);
      ball(V(x(0.252), 1.09, 0), 0.033, `${side(s)} elbow`);
      limb(V(x(0.25), 1.07, 0.015), V(x(0.28), 0.82, 0.015), 0.015, `${side(s)} forearm`);
      limb(V(x(0.26), 1.07, -0.015), V(x(0.29), 0.82, -0.015), 0.013, `${side(s)} forearm`);
      box(V(x(0.29), 0.775, 0), [0.06, 0.07, 0.025], `${side(s)} hand`);
      for (let f = 0; f < 4; f++) limb(V(x(0.27 + f * 0.013), 0.74, 0), V(x(0.27 + f * 0.013), 0.67, 0), 0.006, `${side(s)} hand`);
      limb(V(x(0.262), 0.77, 0.01), V(x(0.245), 0.72, 0.03), 0.007, `${side(s)} hand`);
      // hip + leg
      ball(V(x(0.1), 0.9, 0), 0.04, `${side(s)} hip`);
      limb(V(x(0.1), 0.88, 0), V(x(0.11), 0.53, 0), 0.03, `${side(s)} thigh`);
      ball(V(x(0.11), 0.5, 0.03), 0.036, `${side(s)} knee`);
      limb(V(x(0.11), 0.47, 0), V(x(0.11), 0.1, 0), 0.024, `${side(s)} shin / calf`);
      limb(V(x(0.14), 0.46, -0.01), V(x(0.135), 0.11, -0.01), 0.01, `${side(s)} shin / calf`);
      ball(V(x(0.11), 0.085, 0), 0.028, `${side(s)} ankle`);
      box(V(x(0.115), 0.035, 0.05), [0.08, 0.04, 0.2], `${side(s)} foot`);
    }

    // ---------- interaction ----------
    const ray = new THREE.Raycaster();
    const ptr = new THREE.Vector2();
    let hovered = null;
    let downAt = null;
    const pick = (ev) => {
      const r = renderer.domElement.getBoundingClientRect();
      ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, camera);
      return ray.intersectObjects(parts, false)[0]?.object.userData.part || null;
    };
    const onMove = (ev) => {
      hovered = pick(ev);
      renderer.domElement.style.cursor = hovered ? "pointer" : "grab";
      const tip = tipRef.current;
      if (tip) {
        tip.style.display = hovered ? "block" : "none";
        tip.textContent = hovered || "";
        const r = mount.getBoundingClientRect();
        tip.style.left = `${ev.clientX - r.left + 14}px`;
        tip.style.top = `${ev.clientY - r.top + 10}px`;
      }
    };
    const onDown = (ev) => (downAt = { x: ev.clientX, y: ev.clientY });
    const onUp = (ev) => {
      if (!downAt || Math.hypot(ev.clientX - downAt.x, ev.clientY - downAt.y) > 6) return;
      const p = pick(ev);
      if (p) live.current.onSelect?.(p);
    };
    const onLeave = () => { hovered = null; if (tipRef.current) tipRef.current.style.display = "none"; };
    const el = renderer.domElement;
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

    // ---------- render loop ----------
    let raf;
    const tick = () => {
      const { selected: sel, marked: mk } = live.current;
      for (const m of parts) {
        const p = m.userData.part;
        const mat = m.material;
        if (p === sel) { mat.color.setHex(0xff5b5b); mat.emissive.setHex(0x5a0d0d); }
        else if (p === hovered) { mat.color.setHex(0xbfe0ff); mat.emissive.setHex(0x1d3a5c); }
        else if (mk.includes(p)) { mat.color.setHex(0xffb35c); mat.emissive.setHex(0x3a1f00); }
        else { mat.color.setHex(m.userData.base); mat.emissive.setHex(0x000000); }
      }
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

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
  }, []);

  return (
    <div className="skel" ref={mountRef}>
      <div className="skel-tip" ref={tipRef} />
    </div>
  );
}
