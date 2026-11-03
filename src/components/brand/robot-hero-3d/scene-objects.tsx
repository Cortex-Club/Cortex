"use client";

import { useRef, useMemo, useEffect } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import {
  robotVertexShader,
  robotFragmentShader,
  particleVertexShader,
  particleFragmentShader,
  ambientParticleVertexShader,
  ambientParticleFragmentShader,
  atmosphereVertexShader,
  atmosphereFragmentShader,
} from "./shaders";

/* ─── Scroll-driven scene light behind the robot ─── */

export function HeroAtmosphere({ scrollProgress, isDark }: { scrollProgress: React.MutableRefObject<number>; isDark: boolean }) {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const { viewport, size } = useThree();
  const compact = size.width <= 860;
  const focusX = compact ? 0.5 : 0.68;
  const focusY = size.width <= 640 ? 0.67 : compact ? 0.56 : 0.53;
  const uniforms = useMemo(() => ({
    uTime: { value: 0 },
    uProgress: { value: 0 },
    uDark: { value: isDark ? 1 : 0 },
    uFocus: { value: new THREE.Vector2(focusX, focusY) },
  }), [isDark, focusX, focusY]);

  useEffect(() => {
    if (!matRef.current) return;
    matRef.current.uniforms.uDark.value = isDark ? 1 : 0;
    matRef.current.uniforms.uFocus.value.set(focusX, focusY);
  }, [isDark, focusX, focusY]);

  useFrame((state) => {
    const progress = scrollProgress.current;
    if (matRef.current) {
      matRef.current.uniforms.uTime.value = state.clock.getElapsedTime();
      matRef.current.uniforms.uProgress.value = progress;
    }
  });

  return (
    <mesh position={[0, 0, -0.16]} scale={[viewport.width * 1.2, viewport.height * 1.2, 1]} renderOrder={-1}>
      <planeGeometry args={[1, 1]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={atmosphereVertexShader}
        fragmentShader={atmosphereFragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

/* ─── Depth-displaced Robot Mesh ─── */

interface RobotMeshProps {
  scrollProgress: React.MutableRefObject<number>;
  dissolve: number;
  isDark: boolean;
}

export function RobotMesh({ scrollProgress, dissolve, isDark }: RobotMeshProps) {
  const groupRef = useRef<THREE.Group>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const { viewport, size } = useThree();
  const compact = size.width <= 860;
  const mobile = size.width <= 640;
  const robotScale = compact ? Math.min(mobile ? 0.52 : 0.58, viewport.width * 0.96) : Math.min(0.95, viewport.width * 0.58);
  const originX = mobile ? 0 : viewport.width * (compact ? 0.1 : 0.18);
  const originY = mobile ? 0.18 : compact ? 0.11 : 0;

  const colorPath = isDark
    ? "/cortex-robot-dark.png"
    : "/cortex-robot-light.png";

  const [colorMap, maskMap, depthMap] = useTexture([
    colorPath,
    "/assets/robot/robot-mask.png",
    "/assets/robot/robot-depth-1.png",
  ]);

  // Ensure proper filtering
  useMemo(() => {
    [colorMap, maskMap, depthMap].forEach((tex) => {
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
    });
  }, [colorMap, maskMap, depthMap]);

  const uniforms = useMemo(
    () => ({
      uColorMap: { value: colorMap },
      uMaskMap: { value: maskMap },
      uDepthMap: { value: depthMap },
      uDepthScale: { value: 0.12 },
      uTime: { value: 0 },
      uDissolve: { value: 0 },
      uRimColor: { value: new THREE.Vector3(1.0, 0.2, 0.05) },
      uRimIntensity: { value: 0.35 },
    }),
    [colorMap, maskMap, depthMap]
  );

  // Update color map when theme changes
  useEffect(() => {
    if (matRef.current) {
      matRef.current.uniforms.uColorMap.value = colorMap;
    }
  }, [colorMap]);

  useFrame((state) => {
    if (!matRef.current || !groupRef.current) return;
    const t = state.clock.getElapsedTime();

    // Scroll alone turns and lowers the robot, then reverses on upward scroll.
    const progress = scrollProgress.current;
    const targetTurn = progress * 0.58;
    groupRef.current.rotation.y += (targetTurn - groupRef.current.rotation.y) * 0.045;
    groupRef.current.position.y = originY - progress * 0.12;
    matRef.current.uniforms.uTime.value = t;
    matRef.current.uniforms.uDissolve.value = dissolve;
  });

  // Subdivided plane for depth displacement
  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1, 128, 128);
    return geo;
  }, []);

  return (
    <group ref={groupRef} position={[originX, originY, 0]} scale={robotScale}>
      <mesh geometry={geometry}>
        <shaderMaterial
          ref={matRef}
          vertexShader={robotVertexShader}
          fragmentShader={robotFragmentShader}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

/* ─── Dissolve Particles ─── */

interface DissolveParticlesProps {
  dissolve: number;
}

export function DissolveParticles({ dissolve }: DissolveParticlesProps) {
  const pointsRef = useRef<THREE.Points>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const PARTICLE_COUNT = 15000;

  const { positions, originals, randoms, sizes } = useMemo(() => {
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const originals = new Float32Array(PARTICLE_COUNT * 3);
    const randoms = new Float32Array(PARTICLE_COUNT);
    const sizes = new Float32Array(PARTICLE_COUNT);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      // Distribute particles within the robot silhouette area
      // Robot occupies roughly the right half of the plane
      const x = (Math.random() - 0.5) * 0.9;
      const y = (Math.random() - 0.5) * 0.9;
      const z = Math.random() * 0.1;

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      originals[i * 3] = x;
      originals[i * 3 + 1] = y;
      originals[i * 3 + 2] = z;

      randoms[i] = Math.random();
      sizes[i] = 1.0 + Math.random() * 3.0;
    }

    return { positions, originals, randoms, sizes };
  }, []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uDissolve: { value: 0 },
      uPixelRatio: { value: 1 },
    }),
    []
  );

  const { gl } = useThree();

  useEffect(() => {
    if (matRef.current) {
      matRef.current.uniforms.uPixelRatio.value = gl.getPixelRatio();
    }
  }, [gl]);

  useFrame((state) => {
    if (!matRef.current) return;
    const t = state.clock.getElapsedTime();

    matRef.current.uniforms.uTime.value = t;
    matRef.current.uniforms.uDissolve.value = dissolve;
  });

  if (dissolve < 0.001) return null;

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute
          attach="attributes-aOriginalPos"
          args={[originals, 3]}
        />
        <bufferAttribute
          attach="attributes-aRandom"
          args={[randoms, 1]}
        />
        <bufferAttribute
          attach="attributes-aSize"
          args={[sizes, 1]}
        />
      </bufferGeometry>
      <shaderMaterial
        ref={matRef}
        vertexShader={particleVertexShader}
        fragmentShader={particleFragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

/* ─── Ambient Particles ─── */

export function AmbientParticles() {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const AMBIENT_COUNT = 96;

  const { positions, randoms, sizes, velocities } = useMemo(() => {
    const positions = new Float32Array(AMBIENT_COUNT * 3);
    const randoms = new Float32Array(AMBIENT_COUNT);
    const sizes = new Float32Array(AMBIENT_COUNT);
    const velocities = new Float32Array(AMBIENT_COUNT * 3);

    for (let i = 0; i < AMBIENT_COUNT; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 3.0;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 3.0;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.8;

      randoms[i] = Math.random();
      sizes[i] = 0.5 + Math.random() * 2.0;

      velocities[i * 3] = (Math.random() - 0.5) * 0.04;
      velocities[i * 3 + 1] = Math.random() * 0.02 + 0.005;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.01;
    }

    return { positions, randoms, sizes, velocities };
  }, []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
    }),
    []
  );

  const { gl } = useThree();

  useEffect(() => {
    if (matRef.current) {
      matRef.current.uniforms.uPixelRatio.value = gl.getPixelRatio();
    }
  }, [gl]);

  useFrame((state) => {
    if (!matRef.current) return;
    matRef.current.uniforms.uTime.value = state.clock.getElapsedTime();
  });

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
        />
        <bufferAttribute
          attach="attributes-aRandom"
          args={[randoms, 1]}
        />
        <bufferAttribute
          attach="attributes-aSize"
          args={[sizes, 1]}
        />
        <bufferAttribute
          attach="attributes-aVelocity"
          args={[velocities, 3]}
        />
      </bufferGeometry>
      <shaderMaterial
        ref={matRef}
        vertexShader={ambientParticleVertexShader}
        fragmentShader={ambientParticleFragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}
