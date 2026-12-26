import { Component, useEffect, useRef, type ReactNode } from "react";
import * as THREE from "three";

// A floodlit night pitch with a spinning red leather ball and a ball-tracking style trajectory.
// Move the mouse (or finger) over the banner to tilt the view.
// It is only decoration: if WebGL is missing it draws nothing and the CSS background shows instead.

function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,246,216,1)");
  grad.addColorStop(0.25, "rgba(255,240,200,.55)");
  grad.addColorStop(1, "rgba(255,240,200,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function grassTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#0d4a24";
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = "#115a2b";
  g.fillRect(0, 128, 256, 128);
  for (let i = 0; i < 2500; i++) {
    g.fillStyle = `rgba(255,255,255,${Math.random() * 0.03})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 1, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 10);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function pitchTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#b99f66";
  g.fillRect(0, 0, 128, 512);
  // darker, worn patches at both ends (where bowlers land)
  for (const y of [90, 420]) {
    const grad = g.createRadialGradient(64, y, 0, 64, y, 110);
    grad.addColorStop(0, "rgba(90,70,35,.45)");
    grad.addColorStop(1, "rgba(90,70,35,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 512);
  }
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = `rgba(60,40,10,${Math.random() * 0.06})`;
    g.fillRect(Math.random() * 128, Math.random() * 512, 1, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function leatherBump(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#808080";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const v = 90 + Math.random() * 90;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function makeBall(radius: number): THREE.Group {
  const ball = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 64, 48),
    new THREE.MeshStandardMaterial({ color: 0xd0161e, emissive: 0x3a0306, roughness: 0.38, metalness: 0.05, bumpMap: leatherBump(), bumpScale: 0.6 })
  );
  ball.add(body);
  const seamMat = new THREE.MeshStandardMaterial({ color: 0xf1e6c8, roughness: 0.7 });
  // the raised seam round the middle
  const seam = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.002, radius * 0.022, 12, 128), seamMat);
  seam.rotation.x = Math.PI / 2;
  ball.add(seam);
  // two rows of stitches either side of the seam
  const stitchGeo = new THREE.BoxGeometry(radius * 0.03, radius * 0.1, radius * 0.01);
  for (const side of [-1, 1]) {
    const n = 72;
    const rows = new THREE.InstancedMesh(stitchGeo, seamMat, n);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const yOff = side * radius * 0.09;
      const rr = Math.sqrt(radius * radius - yOff * yOff) * 1.003;
      e.set(0, -a, side * 0.35);
      q.setFromEuler(e);
      m.compose(new THREE.Vector3(Math.cos(a) * rr, yOff, Math.sin(a) * rr), q, new THREE.Vector3(1, 1, 1));
      rows.setMatrixAt(i, m);
    }
    ball.add(rows);
  }
  return ball;
}

function floodlight(scene: THREE.Scene, x: number, z: number, glow: THREE.Texture, target: THREE.Vector3, disposables: { dispose(): void }[]) {
  const h = 24;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.4, h, 10), new THREE.MeshStandardMaterial({ color: 0x1a2236, roughness: 0.8 }));
  pole.position.set(x, h / 2, z);
  scene.add(pole);
  const head = new THREE.Group();
  head.position.set(x, h + 1, z);
  head.lookAt(target);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.2, 0.4), new THREE.MeshStandardMaterial({ color: 0x121a2c, roughness: 0.6 }));
  head.add(panel);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff6d8 });
  const bulbGeo = new THREE.SphereGeometry(0.2, 10, 8);
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 3; j++) {
      const b = new THREE.Mesh(bulbGeo, bulbMat);
      b.position.set(-2 + i, -1 + j, 0.25);
      head.add(b);
    }
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.95 }));
  halo.scale.set(20, 20, 1);
  halo.position.z = 0.6;
  head.add(halo);
  scene.add(head);
  // a faint cone of light falling on the pitch
  const from = new THREE.Vector3(x, h + 1, z);
  const dir = target.clone().sub(from);
  const len = dir.length();
  const coneGeo = new THREE.ConeGeometry(11, len, 32, 1, true);
  coneGeo.translate(0, -len / 2, 0);
  const coneMat = new THREE.MeshBasicMaterial({ color: 0xfff1cf, transparent: true, opacity: 0.035, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.position.copy(from);
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
  scene.add(cone);
  disposables.push(pole.geometry, panel.geometry, bulbGeo, bulbMat, coneGeo, coneMat);
}

// the ball-tracking path: release -> bounce -> stumps (1 unit = 1 metre; the batter's stumps are at z = 0)
const RELEASE = new THREE.Vector3(0.28, 2.15, -17.5);
const BOUNCE = new THREE.Vector3(0.06, 0.03, -7.2);
const STUMPS = new THREE.Vector3(-0.02, 0.55, -0.2);

function pathPoints(): { pre: THREE.Vector3[]; post: THREE.Vector3[] } {
  const pre: THREE.Vector3[] = [];
  const post: THREE.Vector3[] = [];
  for (let i = 0; i <= 50; i++) {
    const t = i / 50;
    pre.push(new THREE.Vector3(THREE.MathUtils.lerp(RELEASE.x, BOUNCE.x, t), BOUNCE.y + (RELEASE.y - BOUNCE.y) * (1 - t) * (1 - t), THREE.MathUtils.lerp(RELEASE.z, BOUNCE.z, t)));
  }
  for (let i = 0; i <= 40; i++) {
    const s = i / 40;
    post.push(new THREE.Vector3(THREE.MathUtils.lerp(BOUNCE.x, STUMPS.x, s), BOUNCE.y + (STUMPS.y - BOUNCE.y) * (1 - (1 - s) * (1 - s)), THREE.MathUtils.lerp(BOUNCE.z, STUMPS.z, s)));
  }
  return { pre, post };
}

function Scene() {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      return; // no WebGL: the CSS background is shown instead
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(0x000000, 0);

    const disposables: { dispose(): void }[] = [];
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x070f24, 22, 70);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    const baseCam = new THREE.Vector3(0, 3.0, 6.5);
    const baseLook = new THREE.Vector3(0, 0.3, -12);

    // lights
    scene.add(new THREE.HemisphereLight(0x9db8ff, 0x0b2a14, 0.7));
    const key = new THREE.DirectionalLight(0xfff0d0, 1.7);
    key.position.set(-8, 16, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x6aa0ff, 0.8);
    rim.position.set(10, 6, -10);
    scene.add(rim);

    // ground and pitch
    const grass = grassTexture();
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ map: grass, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.z = -20;
    scene.add(ground);
    const pitchTex = pitchTexture();
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(3.05, 24), new THREE.MeshStandardMaterial({ map: pitchTex, roughness: 0.95 }));
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.set(0, 0.004, -10.06);
    scene.add(pitch);
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf4f1e6 });
    const lineGeo = new THREE.PlaneGeometry(3.4, 0.06);
    for (const z of [-1.22, -18.9]) {
      const l = new THREE.Mesh(lineGeo, lineMat);
      l.rotation.x = -Math.PI / 2;
      l.position.set(0, 0.012, z);
      scene.add(l);
    }

    // stumps at both ends (drawn a little bigger than life so they read from far away)
    const stumpMat = new THREE.MeshStandardMaterial({ color: 0xf2e3b5, roughness: 0.5 });
    const stumpGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.07, 10);
    for (const z of [0, -20.12]) {
      for (const dx of [-0.17, 0, 0.17]) {
        const s = new THREE.Mesh(stumpGeo, stumpMat);
        s.position.set(dx, 0.535, z);
        scene.add(s);
      }
      for (const dx of [-0.085, 0.085]) {
        const bail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.17, 6), stumpMat);
        bail.rotation.z = Math.PI / 2;
        bail.position.set(dx, 1.09, z);
        scene.add(bail);
        disposables.push(bail.geometry);
      }
    }

    // stars
    const starGeo = new THREE.BufferGeometry();
    const sp: number[] = [];
    for (let i = 0; i < 350; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 60 + Math.random() * 30;
      sp.push(Math.cos(a) * r, 20 + Math.random() * 50, -30 - Math.abs(Math.sin(a)) * r);
    }
    starGeo.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xcfe0ff, size: 0.35, sizeAttenuation: true, transparent: true, opacity: 0.85, fog: false });
    scene.add(new THREE.Points(starGeo, starMat));

    // floodlights
    const glow = glowTexture();
    const lookAt = new THREE.Vector3(0, 0, -10);
    floodlight(scene, -28, -4, glow, lookAt, disposables);
    floodlight(scene, 28, -4, glow, lookAt, disposables);
    floodlight(scene, -30, -34, glow, lookAt, disposables);
    floodlight(scene, 30, -34, glow, lookAt, disposables);

    // the big spinning ball
    const hero = new THREE.Group();
    const ball = makeBall(0.62);
    hero.add(ball);
    hero.position.set(1.3, 2.6, 1.6);
    scene.add(hero);
    const heroGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.35, color: 0xff6a4a }));
    heroGlow.scale.set(3.6, 3.6, 1);
    hero.add(heroGlow);

    // ball-tracking path
    const { pre, post } = pathPoints();
    const preCurve = new THREE.CatmullRomCurve3(pre);
    const postCurve = new THREE.CatmullRomCurve3(post);
    const PRE_SEG = 90;
    const POST_SEG = 70;
    const RAD = 6;
    const preGeo = new THREE.TubeGeometry(preCurve, PRE_SEG, 0.035, RAD, false);
    const postGeo = new THREE.TubeGeometry(postCurve, POST_SEG, 0.035, RAD, false);
    const preMat = new THREE.MeshBasicMaterial({ color: 0x3be3ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, fog: false });
    const postMat = new THREE.MeshBasicMaterial({ color: 0xffa23b, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, fog: false });
    scene.add(new THREE.Mesh(preGeo, preMat), new THREE.Mesh(postGeo, postMat));
    const tracer = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
    const tracerGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: 0x7fe9ff, fog: false }));
    tracerGlow.scale.set(1.1, 1.1, 1);
    tracer.add(tracerGlow);
    scene.add(tracer);
    const bounceRing = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 40), new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
    bounceRing.rotation.x = -Math.PI / 2;
    bounceRing.position.set(BOUNCE.x, 0.03, BOUNCE.z);
    scene.add(bounceRing);
    const impact = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.27, 40), new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
    impact.position.set(STUMPS.x, STUMPS.y, 0.05);
    scene.add(impact);
    disposables.push(preGeo, postGeo, preMat, postMat, tracer.geometry, bounceRing.geometry, impact.geometry, starGeo, starMat, glow, grass, pitchTex, ground.geometry, pitch.geometry, lineGeo, lineMat, stumpGeo, stumpMat);

    // size
    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = camera.aspect < 1 ? 62 : camera.aspect < 1.5 ? 52 : 42;
      // on a narrow screen keep the ball inside the picture
      hero.position.x = camera.aspect < 1 ? 0.9 : camera.aspect < 1.5 ? 1.3 : 1.5;
      hero.position.y = camera.aspect < 1 ? 3.4 : 2.6;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    // mouse / finger tilt
    const target = { x: 0, y: 0 };
    const cur = { x: 0, y: 0 };
    const area = host.parentElement ?? host;
    const onMove = (e: PointerEvent) => {
      const r = area.getBoundingClientRect();
      target.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
      target.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
    };
    const onLeave = () => {
      target.x = 0;
      target.y = 0;
    };
    area.addEventListener("pointermove", onMove);
    area.addEventListener("pointerleave", onLeave);

    // animation
    let visible = true;
    const io = new IntersectionObserver((en) => (visible = en[0]?.isIntersecting ?? true));
    io.observe(host);
    const timer = new THREE.Timer();
    let raf = 0;
    const CYCLE = 5.2;
    const FLIGHT = 1.7;
    const tmp = new THREE.Vector3();

    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!visible) return;
      timer.update();
      const dt = Math.min(timer.getDelta(), 0.05);
      const t = timer.getElapsed();
      const auto = reduce ? 0 : Math.sin(t * 0.35) * 0.25; // a slow sway when nobody is moving the mouse
      cur.x += (target.x + auto - cur.x) * Math.min(1, dt * 3.2);
      cur.y += (target.y - cur.y) * Math.min(1, dt * 3.2);
      camera.position.set(baseCam.x + cur.x * 1.3, baseCam.y - cur.y * 0.45, baseCam.z);
      camera.lookAt(baseLook.x - cur.x * 1.6, baseLook.y + cur.y * 0.6, baseLook.z);

      if (!reduce) {
        ball.rotation.y += dt * 1.1;
        ball.rotation.x = 0.45 + Math.sin(t * 0.6) * 0.08;
        hero.position.y += Math.sin(t * 1.4) * dt * 0.08;
      }
      heroGlow.material.opacity = 0.3 + Math.sin(t * 2) * 0.05;

      // tracking loop: draw the path, run the ball along it, hold, fade, repeat
      const ph = reduce ? FLIGHT + 0.4 : t % CYCLE;
      const p = Math.min(1, ph / FLIGHT);
      const preP = Math.min(1, p / 0.62);
      const postP = Math.max(0, (p - 0.62) / 0.38);
      preGeo.setDrawRange(0, Math.floor(preP * PRE_SEG) * RAD * 6);
      postGeo.setDrawRange(0, Math.floor(postP * POST_SEG) * RAD * 6);
      const fade = ph < FLIGHT + 2.2 ? 1 : Math.max(0, 1 - (ph - (FLIGHT + 2.2)) / 0.8);
      preMat.opacity = postMat.opacity = 0.95 * fade;
      if (p < 1) {
        (preP < 1 ? preCurve : postCurve).getPoint(preP < 1 ? preP : postP, tmp);
        tracer.position.copy(tmp);
        tracer.visible = true;
      } else {
        tracer.visible = false;
      }
      (bounceRing.material as THREE.MeshBasicMaterial).opacity = preP >= 1 ? fade * (0.6 + 0.4 * Math.sin(t * 6)) : 0;
      bounceRing.scale.setScalar(1 + (preP >= 1 ? (ph - FLIGHT * 0.62) * 0.35 % 1.2 : 0));
      const hit = p >= 1;
      (impact.material as THREE.MeshBasicMaterial).opacity = hit ? fade * (0.6 + 0.4 * Math.sin(t * 8)) : 0;

      try {
        renderer.render(scene, camera);
      } catch (err) {
        console.warn("3D banner stopped:", err);
        cancelAnimationFrame(raf);
      }
    };
    frame();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      area.removeEventListener("pointermove", onMove);
      area.removeEventListener("pointerleave", onLeave);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, []);

  // The position is set here (not only in the CSS file) so the banner can never spill over the rest of the page.
  return (
    <div
      className="hero-3d"
      ref={hostRef}
      aria-hidden="true"
      style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, zIndex: 0, overflow: "hidden", pointerEvents: "none", contain: "strict" }}
    >
      <canvas ref={canvasRef} style={{ display: "block", width: "100%", height: "100%" }} aria-hidden="true" />
    </div>
  );
}

// If anything in the 3D banner fails, show nothing (the plain blue banner stays) instead of breaking the page.
class Safe extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    console.warn("3D banner disabled:", err);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function Hero3D() {
  return (
    <Safe>
      <Scene />
    </Safe>
  );
}
