import {
  Canvas,
  useFrame,
  useThree,
  type ThreeEvent,
} from '@react-three/fiber';
import {
  ContactShadows,
  Environment,
  Lightformer,
  OrbitControls,
  useGLTF,
} from '@react-three/drei';
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import {
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import type { Category } from '../../types/catalog';
import { useInView } from 'motion/react';
import './explorer.css';

type Select = (category: Category) => void;
// Model coordinates in metres. Mirror the visible wheel and lamp anchors as the camera orbits.
const parts: { category: Category; x: number; y: number; z: number }[] = [
  { category: 'Lighting', x: 0.72, y: 0.62, z: -1.84 },
  { category: 'Batteries', x: 0.16, y: 0.71, z: -1.14 },
  { category: 'Engine', x: 0.18, y: 1, z: 1.19 },
  { category: 'Brakes', x: 0.96, y: 0.36, z: -1.15 },
  { category: 'Suspension', x: 0.9, y: 0.78, z: 1.12 },
  { category: 'Wheels', x: 0.97, y: 0.33, z: 1.57 },
];

function categoryAt({
  object,
  point,
}: ThreeEvent<MouseEvent>): Category | null {
  const { name } = object;
  const { z, y } = point;
  if (/lights|leds|brakes/.test(name)) return 'Lighting';
  if (object.parent?.name.startsWith('wheel_')) {
    if (name.startsWith('brake')) return 'Brakes';
    return 'Wheels';
  }
  if (Math.abs(point.x) > 0.62 && (z < -1.58 || z > 1.9) && y > 0.48)
    return 'Lighting';
  if (
    Math.abs(point.x) > 0.77 &&
    y > 0.58 &&
    y < 0.94 &&
    (Math.abs(z + 1.15) < 0.46 || Math.abs(z - 1.49) < 0.46)
  )
    return 'Suspension';
  if (z < -0.58) return 'Batteries';
  if (z > 0.55) return 'Engine';
  return null;
}

function Car({ onSelect }: { onSelect?: Select }) {
  const { scene } = useGLTF('/models/ferrari.glb', '/models/');
  const model = useMemo(() => {
    const car = scene.clone(true);
    const paint = new MeshPhysicalMaterial({
      color: '#485668',
      metalness: 0.73,
      roughness: 0.26,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    });
    car.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      if (node.name === 'body') {
        node.material = paint;
        return;
      }
      const mat: MeshStandardMaterial = node.material.clone();
      node.material = mat;
      if (/Interior|Leather|Carbon|Carpet/.test(mat.name)) {
        mat.color.set('#171a20');
        mat.roughness = 0.68;
      }
      if (mat.name === 'metal_gray' || mat.name === 'metal_chrome') {
        mat.color.set('#474c55');
        mat.metalness = 0.82;
      }
      if (node.name === 'glass') {
        mat.color.set('#253044');
        mat.transparent = true;
        mat.opacity = 0.72;
        mat.roughness = 0.1;
        mat.metalness = 0.42;
      }
      if (node.name.startsWith('rim') || node.name === 'trim') {
        mat.color.set('#525969');
        mat.metalness = 0.85;
        mat.roughness = 0.28;
      }
      if (node.name.startsWith('brake')) mat.color.set('#cc410b');
      if (['lights', 'leds'].includes(node.name))
        mat.emissive.set('#d8f4ff').multiplyScalar(2);
      if (['brakes', 'lights_red'].includes(node.name))
        mat.emissive.set('#fb2405');
    });
    return car;
  }, [scene]);
  return (
    <primitive
      object={model}
      onClick={
        onSelect &&
        ((e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          if (e.delta > 4) return;
          const category = categoryAt(e);
          if (category) onSelect(category);
        })
      }
    />
  );
}

function Framing({ showcase }: { showcase: boolean }) {
  const size = useThree((s) => s.size);
  const camera = useThree((s) => s.camera);
  useLayoutEffect(() => {
    camera.zoom = showcase
      ? Math.min(size.width / 5.15, size.height / 2.65)
      : Math.min(size.width / 5.25, (size.height - 84) / 2.35);
    camera.updateProjectionMatrix();
  }, [camera, size, showcase]);
  return null;
}

function Guides({ overlay }: { overlay: RefObject<HTMLDivElement | null> }) {
  const point = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    const root = overlay.current;
    if (!root) return;
    const side = Math.sign(camera.position.x) || 1;
    const front = camera.position.z < 0;
    const mirror = side > 0;
    parts.forEach(({ x, y, z, category }, i) => {
      if (category === 'Lighting' && !front) {
        z = 2;
        y = 0.86;
      }
      point.set(side * x, y, z).project(camera);
      const px = ((point.x + 1) * size.width) / 2,
        py = ((1 - point.y) * size.height) / 2;
      const button = root.children[i] as HTMLButtonElement;
      // Tail lights move to the rear when viewing the car from behind.
      const index = !front && i < 3 ? [2, 0, 1][i] : i % 3;
      const col = mirror ? 2 - index : index;
      const left = ((col + 0.5) * size.width) / 3,
        top = i < 3 ? 22 : size.height - 22;
      button.style.transform =
        'translate(' + left + 'px,' + top + 'px) translate(-50%,-50%)';
      const line = button.children[0] as HTMLElement;
      line.style.width = Math.hypot(px - left, py - top) + 'px';
      line.style.transform =
        'rotate(' + Math.atan2(py - top, px - left) + 'rad)';
    });
  });
  return null;
}

export default function VehicleScene({
  onSelect,
  playing,
  stop,
}: {
  onSelect?: Select;
  playing: boolean;
  stop: () => void;
}) {
  const overlay = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const inView = useInView(stage);
  const [ready, setReady] = useState(false);
  return (
    <div className="car-stage" ref={stage}>
      <Canvas
        frameloop={playing && inView ? 'always' : 'demand'}
        orthographic
        camera={{ position: [-6, 2.65, -5], near: 0.1, far: 60, zoom: 90 }}
        dpr={[1, 1.5]}
        gl={{ antialias: true }}
        onCreated={() => setReady(true)}
        fallback={
          <div className="scene-fallback">
            {onSelect
              ? '3D unavailable. Choose a category below.'
              : 'Ferrari 458 Italia'}
          </div>
        }
      >
        <ambientLight intensity={0.4} />
        {!onSelect && (
          <pointLight position={[1, 1.5, 2.8]} color="#ff7224" intensity={12} />
        )}
        <directionalLight position={[-3, 5, -4]} intensity={1.5} />
        <Environment resolution={256} frames={1}>
          <Lightformer
            intensity={4}
            position={[0, 4, 0]}
            rotation-x={Math.PI / 2}
            scale={[8, 5, 1]}
          />
          {[-1, 1].map((s) => (
            <Lightformer
              key={s}
              intensity={3}
              color="#d5e5ff"
              position={[4 * s, 1.8, 0]}
              rotation-y={Math.PI / 2}
              scale={[10, 0.65, 1]}
            />
          ))}
          <Lightformer
            position={[0, 1, 4]}
            color="#ff8344"
            intensity={5}
            scale={[8, 1, 1]}
          />
          <Lightformer position={[0, 2, -4]} intensity={2} scale={[7, 2, 1]} />
        </Environment>
        <Car onSelect={onSelect} />
        <ContactShadows
          position={[0, -0.012, 0]}
          frames={1}
          opacity={0.92}
          scale={7}
          blur={2.2}
          far={2}
          resolution={512}
        />
        <OrbitControls
          target={[0, 0.58, 0]}
          enableZoom={false}
          enablePan={false}
          minPolarAngle={1.04}
          maxPolarAngle={1.5}
          autoRotate={playing && inView}
          autoRotateSpeed={onSelect ? 0.65 : 0.38}
          onStart={stop}
        />
        <Framing showcase={!onSelect} />
        {onSelect && <Guides overlay={overlay} />}
      </Canvas>
      {ready && onSelect && (
        <div className="car-guides" ref={overlay}>
          {parts.map(({ category }) => (
            <button
              key={category}
              type="button"
              onClick={() => onSelect(category)}
              onFocus={stop}
              onPointerEnter={stop}
            >
              <span aria-hidden="true">
                <i />
              </span>
              <b>{category}</b>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
