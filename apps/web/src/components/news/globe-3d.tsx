'use client';

import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Line, OrbitControls, Stars, useTexture } from '@react-three/drei';
import {
  AdditiveBlending,
  BackSide,
  DoubleSide,
  Euler,
  Group,
  Mesh,
  MeshBasicMaterial,
  QuadraticBezierCurve3,
  Quaternion,
  Vector3,
} from 'three';

export interface GlobeMarker {
  country: string;
  impact: string;
}

/** Negara yang sedang difokuskan (null = kembali ke tampilan awal). */
export type GlobeFocus = { country: string; impact?: string } | null;

export interface Globe3DProps {
  markers?: GlobeMarker[];
  focus?: GlobeFocus;
  /** Dipanggil sekali saat animasi fokus (rotasi + zoom) selesai. */
  onFocusReached?: () => void;
}

type Impact = 'High' | 'Medium' | 'Low' | 'Holiday' | 'Unknown';

const IMPACT_RANK: Record<Impact, number> = {
  High: 4,
  Medium: 3,
  Low: 2,
  Holiday: 1,
  Unknown: 0,
};

const IMPACT_STYLE: Record<Impact, { color: string; size: number }> = {
  High: { color: '#FF6B4A', size: 0.055 },
  Medium: { color: '#E8C87A', size: 0.044 },
  Low: { color: '#87CEEB', size: 0.034 },
  Holiday: { color: '#F4EDE0', size: 0.03 },
  Unknown: { color: '#94A3B8', size: 0.028 },
};

/** Kota/ibukota bank sentral yang dipakai sebagai lokasi perkiraan tiap kode mata uang. */
const COUNTRY_COORDS: Record<string, { lat: number; lon: number }> = {
  USD: { lat: 38.9, lon: -77.0 },
  EUR: { lat: 50.1, lon: 8.7 },
  GBP: { lat: 51.5, lon: -0.13 },
  JPY: { lat: 35.7, lon: 139.7 },
  AUD: { lat: -33.9, lon: 151.2 },
  CAD: { lat: 45.4, lon: -75.7 },
  CHF: { lat: 47.4, lon: 8.5 },
  NZD: { lat: -41.3, lon: 174.8 },
  CNY: { lat: 39.9, lon: 116.4 },
  INR: { lat: 28.6, lon: 77.2 },
  SGD: { lat: 1.35, lon: 103.8 },
  KRW: { lat: 37.6, lon: 127.0 },
  ZAR: { lat: -25.7, lon: 28.2 },
  BRL: { lat: -15.8, lon: -47.9 },
  MXN: { lat: 19.4, lon: -99.1 },
  TRY: { lat: 39.9, lon: 32.9 },
};

const MAX_MARKERS = 12;
const MAX_ARCS = 6;
const MAX_PULSES = 4;
const DOT_COUNT = 800;
const GLOBE_RADIUS = 1;

// Kemiringan grup induk globe; dipakai juga untuk menghitung arah "menghadap kamera".
const GLOBE_TILT: [number, number, number] = [0.18, 0, 0.06];
const INVERSE_TILT_QUATERNION = new Quaternion()
  .setFromEuler(new Euler(GLOBE_TILT[0], GLOBE_TILT[1], GLOBE_TILT[2]))
  .invert();
// Arah "depan" (kamera di +Z) setelah kemiringan induk dibatalkan.
const FRONT_LOCAL_DIRECTION = new Vector3(0, 0, 1).applyQuaternion(INVERSE_TILT_QUATERNION);
const FRONT_LOCAL_ANGLE = Math.atan2(FRONT_LOCAL_DIRECTION.x, FRONT_LOCAL_DIRECTION.z);
const DEFAULT_CAMERA_Z = 3.7;
const FOCUS_CAMERA_Z = 2.55;
const FOCUS_DAMPING = 3.5;
const FOCUS_THRESHOLD = 0.012;

function normalizeImpact(value: string): Impact {
  switch (value) {
    case 'High': return 'High';
    case 'Medium': return 'Medium';
    case 'Low': return 'Low';
    case 'Holiday': return 'Holiday';
    case 'Unknown': return 'Unknown';
    default: return 'Unknown';
  }
}

interface ResolvedMarker {
  country: string;
  impact: Impact;
  position: Vector3;
}

interface ConnectionArc {
  curve: QuadraticBezierCurve3;
  points: Vector3[];
}

/** Konversi lintang/bujur ke posisi 3D di permukaan bola. */
function latLonToVector3(lat: number, lon: number, radius: number): Vector3 {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  return new Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

function resolveMarkers(markers: GlobeMarker[]): ResolvedMarker[] {
  // Satu titik per negara: pakai dampak tertinggi yang sedang aktif di filter.
  const byCountry = new Map<string, Impact>();
  for (const marker of markers) {
    const country = marker.country?.trim().toUpperCase() ?? '';
    if (!COUNTRY_COORDS[country]) continue;
    const impact = normalizeImpact(marker.impact);
    const previous = byCountry.get(country);
    if (!previous || IMPACT_RANK[impact] > IMPACT_RANK[previous]) {
      byCountry.set(country, impact);
    }
  }
  return [...byCountry.entries()]
    .sort((a, b) => IMPACT_RANK[b[1]] - IMPACT_RANK[a[1]] || a[0].localeCompare(b[0]))
    .slice(0, MAX_MARKERS)
    .map(([country, impact]) => {
      const coords = COUNTRY_COORDS[country];
      return {
        country,
        impact,
        position: latLonToVector3(coords.lat, coords.lon, GLOBE_RADIUS * 1.03),
      };
    });
}

/** Distribusi titik merata di bola (Fibonacci sphere) untuk efek "particle earth". */
function fibonacciSphere(count: number, radius: number): Float32Array {
  const positions = new Float32Array(count * 3);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i += 1) {
    const y = 1 - (i / (count - 1)) * 2;
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    positions[i * 3] = Math.cos(theta) * ring * radius;
    positions[i * 3 + 1] = y * radius;
    positions[i * 3 + 2] = Math.sin(theta) * ring * radius;
  }
  return positions;
}

const PARTICLE_POSITIONS = fibonacciSphere(DOT_COUNT, GLOBE_RADIUS * 1.012);
const OUTWARD = new Vector3(0, 0, 1);

function ParticleSurface() {
  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[PARTICLE_POSITIONS, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color="#F4EDE0"
        size={0.025}
        sizeAttenuation
        transparent
        opacity={0.3}
        depthWrite={false}
        blending={AdditiveBlending}
        toneMapped={false}
      />
    </points>
  );
}

/** Jalur antarnegara: lengkungan dengan titik tengah diangkat dari permukaan. */
function buildArcs(markers: ResolvedMarker[]): ConnectionArc[] {
  const selected = markers.slice(0, MAX_ARCS + 1);
  const arcs: ConnectionArc[] = [];
  for (let i = 0; i < selected.length - 1 && arcs.length < MAX_ARCS; i += 1) {
    const start = selected[i].position;
    const end = selected[i + 1].position;
    if (start.distanceTo(end) < 0.25) continue;

    // Bisektor arah busur; untuk titik hampir berseberangan pakai arah tegak lurus.
    const bisector = start.clone().add(end);
    if (bisector.lengthSq() < 1e-6) {
      bisector.set(0, 1, 0).cross(start).normalize();
    } else {
      bisector.normalize();
    }

    // Makin jauh jaraknya, makin tinggi titik tengah agar busur tidak tenggelam ke Bumi.
    const angle = start.angleTo(end);
    const midRadius = GLOBE_RADIUS * (1.16 + 1.35 * (1 - Math.cos(angle / 2)));
    const curve = new QuadraticBezierCurve3(start, bisector.multiplyScalar(midRadius), end);
    arcs.push({ curve, points: curve.getPoints(48) });
  }
  return arcs;
}

function ConnectionLines({ arcs }: { arcs: ConnectionArc[] }) {
  return (
    <>
      {arcs.map((arc, index) => (
        <Line
          key={`arc-${index}`}
          points={arc.points}
          color="#87CEEB"
          lineWidth={1.1}
          transparent
          opacity={0.42}
          depthWrite={false}
          blending={AdditiveBlending}
        />
      ))}
    </>
  );
}

/** Titik cahaya yang bergerak mengikuti salah satu jalur koneksi. */
function TravelingPulse({
  curve,
  offset,
  speed,
}: {
  curve: QuadraticBezierCurve3;
  offset: number;
  speed: number;
}) {
  const ref = useRef<Mesh>(null);
  const progress = useRef(offset);

  useFrame((_, delta) => {
    progress.current = (progress.current + delta * speed) % 1;
    ref.current?.position.copy(curve.getPoint(progress.current));
  });

  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.024, 10, 10]} />
      <meshBasicMaterial
        color="#F4EDE0"
        transparent
        opacity={0.95}
        blending={AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

function Marker({ position, color, size }: { position: Vector3; color: string; size: number }) {
  const quaternion = useMemo(
    () => new Quaternion().setFromUnitVectors(OUTWARD, position.clone().normalize()),
    [position],
  );

  return (
    <group position={position}>
      <mesh>
        <sphereGeometry args={[size, 12, 12]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[size * 2.2, 12, 12]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.2}
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {/* Cincin tipis menghadap keluar permukaan Bumi. */}
      <mesh quaternion={quaternion}>
        <ringGeometry args={[size * 2.4, size * 2.6, 24]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.35}
          side={DoubleSide}
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

/** Halo berdenyut di sekitar marker berdampak High. */
function PulseRing({ position, offset }: { position: Vector3; offset: number }) {
  const groupRef = useRef<Group>(null);
  const materialRef = useRef<MeshBasicMaterial>(null);
  const quaternion = useMemo(
    () => new Quaternion().setFromUnitVectors(OUTWARD, position.clone().normalize()),
    [position],
  );

  useFrame(({ clock }) => {
    const t = (clock.getElapsedTime() * 0.65 + offset) % 1;
    groupRef.current?.scale.setScalar(0.45 + t * 1.35);
    if (materialRef.current) materialRef.current.opacity = 0.55 * (1 - t);
  });

  return (
    <group ref={groupRef} position={position} quaternion={quaternion}>
      <mesh>
        <ringGeometry args={[0.1, 0.125, 32]} />
        <meshBasicMaterial
          ref={materialRef}
          color="#FF6B4A"
          transparent
          opacity={0.55}
          side={DoubleSide}
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

/** Cincin sorotan berdenyut pada negara yang sedang difokuskan. */
function FocusHighlight({ position }: { position: Vector3 }) {
  const ringRefs = useRef<(Mesh | null)[]>([]);
  const materialRefs = useRef<(MeshBasicMaterial | null)[]>([]);
  const quaternion = useMemo(
    () => new Quaternion().setFromUnitVectors(OUTWARD, position.clone().normalize()),
    [position],
  );

  useFrame(({ clock }) => {
    const elapsed = clock.getElapsedTime();
    for (let i = 0; i < 2; i += 1) {
      const phase = (elapsed * 0.55 + i * 0.5) % 1;
      ringRefs.current[i]?.scale.setScalar(0.6 + phase * 1.9);
      const material = materialRefs.current[i];
      if (material) material.opacity = 0.85 * (1 - phase);
    }
  });

  return (
    <group position={position} quaternion={quaternion}>
      <mesh>
        <sphereGeometry args={[0.04, 12, 12]} />
        <meshBasicMaterial color="#FFF3DC" toneMapped={false} />
      </mesh>
      {[0, 1].map((index) => (
        <mesh
          key={index}
          ref={(node) => { ringRefs.current[index] = node; }}
        >
          <ringGeometry args={[0.085, 0.105, 40]} />
          <meshBasicMaterial
            ref={(node) => { materialRefs.current[index] = node; }}
            color="#E8C87A"
            transparent
            opacity={0.85}
            side={DoubleSide}
            blending={AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

function GlobeScene({
  markers,
  focus,
  onFocusReached,
}: {
  markers: GlobeMarker[];
  focus: GlobeFocus;
  onFocusReached?: () => void;
}) {
  // Tekstur Bumi nyata (NASA Blue Marble, disimpan lokal di /public/textures).
  const earthMap = useTexture('/textures/earth.jpg');

  const spinRef = useRef<Group>(null);
  const targetSpinRef = useRef<number | null>(null);
  const focusReachedRef = useRef(false);
  const onFocusReachedRef = useRef(onFocusReached);
  onFocusReachedRef.current = onFocusReached;

  const resolved = useMemo(() => resolveMarkers(markers), [markers]);
  const arcs = useMemo(() => buildArcs(resolved), [resolved]);
  const highMarkers = useMemo(
    () => resolved.filter((marker) => marker.impact === 'High').slice(0, MAX_PULSES),
    [resolved],
  );

  const focusCountry = focus?.country?.trim().toUpperCase() ?? '';
  const focusCoords = focusCountry ? COUNTRY_COORDS[focusCountry] : undefined;
  const focusPosition = useMemo(
    () => (focusCoords ? latLonToVector3(focusCoords.lat, focusCoords.lon, GLOBE_RADIUS * 1.03) : null),
    [focusCoords],
  );

  // Sudut putaran Y yang membuat marker menghadap kamera (dalam ruang grup berputar).
  useEffect(() => {
    focusReachedRef.current = false;
    const spin = spinRef.current;
    if (!focusPosition || !spin) {
      targetSpinRef.current = null;
      return;
    }
    const desired = FRONT_LOCAL_ANGLE - Math.atan2(focusPosition.x, focusPosition.z);
    const current = spin.rotation.y;
    // Lintasan terpendek supaya tidak berputar hampir satu putaran penuh.
    const shortest = Math.atan2(Math.sin(desired - current), Math.cos(desired - current));
    targetSpinRef.current = current + shortest;
  }, [focusPosition]);

  useFrame((state, delta) => {
    const spin = spinRef.current;
    if (!spin) return;
    const damping = 1 - Math.exp(-FOCUS_DAMPING * Math.min(delta, 0.1));

    if (focusPosition && targetSpinRef.current !== null) {
      const target = targetSpinRef.current;
      spin.rotation.y += (target - spin.rotation.y) * damping;
      state.camera.position.z += (FOCUS_CAMERA_Z - state.camera.position.z) * damping;

      if (
        !focusReachedRef.current
        && Math.abs(target - spin.rotation.y) < FOCUS_THRESHOLD
        && Math.abs(state.camera.position.z - FOCUS_CAMERA_Z) < FOCUS_THRESHOLD
      ) {
        focusReachedRef.current = true;
        onFocusReachedRef.current?.();
      }
      return;
    }

    // Tanpa fokus: lanjut rotasi lambat dan kembalikan zoom ke posisi awal.
    spin.rotation.y += delta * 0.07;
    state.camera.position.z += (DEFAULT_CAMERA_Z - state.camera.position.z) * damping;
  });

  return (
    <>
      <ambientLight intensity={0.65} />
      <pointLight position={[3, 2, 4]} intensity={1.5} color="#FFF3DC" />
      <pointLight position={[-3, -1, -3]} intensity={0.55} color="#87CEEB" />

      <Stars radius={60} depth={30} count={900} factor={2.4} saturation={0} fade speed={0.5} />

      <Float speed={1.3} rotationIntensity={0.1} floatIntensity={0.3}>
        <group rotation={GLOBE_TILT}>
          <group ref={spinRef}>
            {/* Bumi dengan daratan samudera dari tekstur nyata. */}
            <mesh>
              <sphereGeometry args={[GLOBE_RADIUS, 64, 64]} />
              <meshStandardMaterial
                map={earthMap}
                color="#FFFFFF"
                emissive="#87CEEB"
                emissiveIntensity={0.045}
                roughness={0.92}
                metalness={0.04}
              />
            </mesh>

            {/* Grid lintang/bujur sangat halus supaya daratan tetap terbaca. */}
            <mesh>
              <sphereGeometry args={[GLOBE_RADIUS * 1.004, 24, 16]} />
              <meshBasicMaterial color="#87CEEB" wireframe transparent opacity={0.07} depthWrite={false} />
            </mesh>

            {/* Permukaan partikulat ala "particle earth". */}
            <ParticleSurface />

            {/* Jalur koneksi antarnegara + titik yang bergerak. */}
            <ConnectionLines arcs={arcs} />
            {arcs[0] ? <TravelingPulse curve={arcs[0].curve} offset={0.15} speed={0.13} /> : null}
            {arcs[1] ? <TravelingPulse curve={arcs[1].curve} offset={0.62} speed={0.1} /> : null}

            {/* Atmosfer: bola sedikit lebih besar, sisi belakang saja -> halo di tepi. */}
            <mesh scale={1.12}>
              <sphereGeometry args={[GLOBE_RADIUS, 32, 32]} />
              <meshBasicMaterial
                color="#87CEEB"
                transparent
                opacity={0.075}
                side={BackSide}
                blending={AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>

            {resolved.map((marker) => {
              const style = IMPACT_STYLE[marker.impact];
              return (
                <Marker
                  key={marker.country}
                  position={marker.position}
                  color={style.color}
                  size={style.size}
                />
              );
            })}

            {highMarkers.map((marker) => (
              <PulseRing key={`pulse-${marker.country}`} position={marker.position} offset={0} />
            ))}

            {focusPosition ? <FocusHighlight position={focusPosition} /> : null}
          </group>

          {/* Cincin miring yang melingkari Bumi (tidak ikut berputar). */}
          <mesh rotation={[Math.PI / 2.5, 0.35, 0]}>
            <torusGeometry args={[1.34, 0.01, 8, 96]} />
            <meshBasicMaterial color="#87CEEB" transparent opacity={0.72} toneMapped={false} />
          </mesh>
          <mesh rotation={[Math.PI / 2.5, 0.35, 0]}>
            <torusGeometry args={[1.42, 0.004, 8, 96]} />
            <meshBasicMaterial color="#F4EDE0" transparent opacity={0.32} toneMapped={false} />
          </mesh>
        </group>
      </Float>

      <OrbitControls
        enablePan={false}
        enableZoom={false}
        rotateSpeed={0.45}
        minPolarAngle={Math.PI / 3}
        maxPolarAngle={(2 * Math.PI) / 3}
      />
    </>
  );
}

/** Menangkap kegagalan render WebGL (mis. konteks tidak tersedia) agar halaman tetap dipakai. */
class GlobeErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Gambar Bumi statis selalu tersedia, bahkan ketika WebGL tidak aktif. */
function GlobeImage({ dimmed = false }: { dimmed?: boolean }) {
  return (
    <div className="absolute inset-0 overflow-hidden rounded-xl bg-[#14213D]" aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/textures/earth.jpg"
        alt=""
        className={cn(
          'absolute inset-0 h-full w-full object-cover transition-opacity duration-500',
          dimmed ? 'opacity-0' : 'opacity-90',
        )}
      />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,transparent_38%,rgba(20,33,61,0.85)_100%)]" />
    </div>
  );
}

function UnsupportedMessage() {
  return (
    <div className="relative h-[300px] w-full overflow-hidden rounded-xl sm:h-[320px]">
      <GlobeImage />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#14213D] to-transparent px-4 py-3 text-center text-[11px] text-[#F4EDE0]">
        Tampilan 3D tidak tersedia di browser ini — gambar Bumi tetap ditampilkan. Filter dan kalender berfungsi normal.
      </div>
    </div>
  );
}

export default function Globe3D({ markers = [], focus = null, onFocusReached }: Globe3DProps) {
  const [webglAvailable, setWebglAvailable] = useState<boolean | null>(null);
  const [canvasReady, setCanvasReady] = useState(false);

  useEffect(() => {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
      const supported = Boolean(gl);
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      setWebglAvailable(supported);
    } catch {
      setWebglAvailable(false);
    }
  }, []);

  if (webglAvailable === null) {
    return (
      <div className="relative h-[300px] w-full sm:h-[320px]">
        <GlobeImage />
      </div>
    );
  }
  if (!webglAvailable) {
    return <UnsupportedMessage />;
  }

  return (
    <GlobeErrorBoundary fallback={<UnsupportedMessage />}>
      <div className="relative h-[300px] w-full overflow-hidden rounded-xl bg-[#14213D] sm:h-[320px]">
        <GlobeImage dimmed={canvasReady} />
        <div className="absolute inset-0 z-10">
        <Canvas
          camera={{ position: [0, 0, 3.7], fov: 42 }}
          dpr={[1, 1.75]}
          gl={{ antialias: true, alpha: true }}
          onCreated={() => setCanvasReady(true)}
          aria-label="3D globe showing countries in the current economic calendar"
        >
          <Suspense fallback={null}>
            <GlobeScene markers={markers} focus={focus} onFocusReached={onFocusReached} />
          </Suspense>
        </Canvas>
        </div>
      </div>
    </GlobeErrorBoundary>
  );
}
