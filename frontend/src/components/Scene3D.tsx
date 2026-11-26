import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Decorative WebGL scene: a glossy medical cross, orbit rings, satellites and a particle field.
 * Purely decorative (aria-hidden). Degrades to nothing when WebGL is unavailable and renders a
 * single still frame when the user prefers reduced motion.
 */
export default function Scene3D() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = host.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return; // no WebGL: the CSS gradient behind stays visible
    }
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    camera.position.set(0, 0, 11);

    const world = buildWorld(scene);
    const pointer = { x: 0, y: 0 };

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = container;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();

    const onMove = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onMove);

    const clock = new THREE.Clock();
    let frame = 0;
    const render = () => {
      world.animate(clock.getElapsedTime(), pointer);
      renderer.render(scene, camera);
      if (!reducedMotion) frame = requestAnimationFrame(render);
    };
    render();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('pointermove', onMove);
      world.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={host} className="scene3d" aria-hidden="true" />;
}

function buildWorld(scene: THREE.Scene) {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T) => (disposables.push(item), item);

  // Lights: cool key light, teal and violet rim lights for a premium "studio" look.
  scene.add(new THREE.AmbientLight(0xbfd4ff, 0.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(4, 6, 8);
  scene.add(key);
  const teal = new THREE.PointLight(0x2dd4bf, 40, 30);
  teal.position.set(-5, -2, 4);
  scene.add(teal);
  const violet = new THREE.PointLight(0x818cf8, 40, 30);
  violet.position.set(5, 3, -2);
  scene.add(violet);

  // The composition floats in the upper-right; the headline sits bottom-left of the hero.
  const anchor = new THREE.Group();
  anchor.position.set(0.6, 1.55, 0);
  anchor.scale.setScalar(0.72);
  scene.add(anchor);
  const group = new THREE.Group();
  anchor.add(group);

  // Medical cross: two rounded bars, glossy clear-coat with a teal sheen and a faint inner glow.
  const crossMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xecfeff, emissive: 0x0e7490, emissiveIntensity: 0.18, roughness: 0.14, metalness: 0.1,
      clearcoat: 1, clearcoatRoughness: 0.05, sheen: 0.8, sheenColor: new THREE.Color(0x5eead4), iridescence: 0.35,
    }),
  );
  const bar = track(new RoundedBoxGeometry(1.1, 3.4, 1.1, 6, 0.32));
  const vertical = new THREE.Mesh(bar, crossMaterial);
  const horizontal = new THREE.Mesh(bar, crossMaterial);
  horizontal.rotation.z = Math.PI / 2;
  const cross = new THREE.Group();
  cross.add(vertical, horizontal);
  group.add(cross);

  // Orbit rings
  const ringMaterial = track(new THREE.MeshStandardMaterial({ color: 0x5eead4, emissive: 0x0d9488, emissiveIntensity: 0.6, roughness: 0.3 }));
  const rings = [3.2, 4.1].map((radius, i) => {
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(radius, 0.025, 16, 160)), ringMaterial);
    ring.rotation.set(Math.PI / 2.4 + i * 0.5, i * 0.6, 0);
    group.add(ring);
    return ring;
  });

  // Satellites travelling on the rings
  const satMaterial = track(new THREE.MeshPhysicalMaterial({ color: 0x818cf8, emissive: 0x4338ca, emissiveIntensity: 0.5, roughness: 0.2, clearcoat: 1 }));
  const satGeometry = track(new THREE.SphereGeometry(0.17, 32, 32));
  const satellites = rings.map((ring) => {
    const sat = new THREE.Mesh(satGeometry, satMaterial);
    ring.add(sat);
    return sat;
  });

  // Particle field
  const count = 420;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const r = 5 + Math.random() * 6;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions.set([r * Math.sin(phi) * Math.cos(theta), r * Math.sin(phi) * Math.sin(theta), r * Math.cos(phi) - 3], i * 3);
  }
  const particlesGeometry = track(new THREE.BufferGeometry());
  particlesGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const particles = new THREE.Points(
    particlesGeometry,
    track(new THREE.PointsMaterial({ color: 0x99f6e4, size: 0.045, transparent: true, opacity: 0.75 })),
  );
  scene.add(particles);

  return {
    animate(t: number, pointer: { x: number; y: number }) {
      cross.rotation.y = t * 0.45;
      cross.rotation.x = Math.sin(t * 0.6) * 0.18;
      cross.position.y = Math.sin(t * 1.1) * 0.12;
      rings[0]!.rotation.z = t * 0.25;
      rings[1]!.rotation.z = -t * 0.18;
      satellites.forEach((sat, i) => {
        const radius = i === 0 ? 3.2 : 4.1;
        const a = t * (0.9 - i * 0.3) + i * 2;
        sat.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
      });
      particles.rotation.y = t * 0.03;
      // Gentle parallax towards the pointer
      group.rotation.y += (pointer.x * 0.35 - group.rotation.y) * 0.04;
      group.rotation.x += (pointer.y * 0.25 - group.rotation.x) * 0.04;
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
