"use client";

import { useRef, useMemo, useCallback, useEffect } from "react";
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
} from "./shaders";

/* ─── Depth-displaced Robot Mesh ─── */

interface RobotMeshProps {
  mouse: React.MutableRefObject<{ x: number; y: number }>;
  dissolve: number;
  isDark: boolean;
}

export function RobotMesh({ mouse, dissolve, isDark }: RobotMeshProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);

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
      uMouse: { value: new THREE.Vector2(0, 0) },
      uTime: { value: 0 },
      uFloatPhase: { value: 0 },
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

  // Smooth mouse following
  const smoothMouse = useRef({ x: 0, y: 0 });

  useFrame((state) => {
    if (!matRef.current) return;
    const t = state.clock.getElapsedTime();

    // Smooth mouse interpolation
    smoothMouse.current.x += (mouse.current.x - smoothMouse.current.x) * 0.05;
    smoothMouse.current.y += (mouse.current.y - smoothMouse.current.y) * 0.05;

    matRef.current.uniforms.uMouse.value.set(
      smoothMouse.current.x,
      smoothMouse.current.y
    );
    matRef.current.uniforms.uTime.value = t;
    matRef.current.uniforms.uFloatPhase.value = t * 0.6;
    matRef.current.uniforms.uDissolve.value = dissolve;
  });

  // Subdivided plane for depth displacement
  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1, 128, 128);
    return geo;
  }, []);

  return (
    <mesh ref={meshRef} geometry={geometry}>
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
  );
}

/* ─── Dissolve Particles ─── */

interface DissolveParticlesProps {
  mouse: React.MutableRefObject<{ x: number; y: number }>;
  dissolve: number;
}

export function DissolveParticles({ mouse, dissolve }: DissolveParticlesProps) {
  const pointsRef = useRef<THREE.Points>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const smoothMouse = useRef({ x: 0, y: 0 });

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
      uMouse: { value: new THREE.Vector2(0, 0) },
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

    smoothMouse.current.x += (mouse.current.x - smoothMouse.current.x) * 0.05;
    smoothMouse.current.y += (mouse.current.y - smoothMouse.current.y) * 0.05;

    matRef.current.uniforms.uTime.value = t;
    matRef.current.uniforms.uDissolve.value = dissolve;
    matRef.current.uniforms.uMouse.value.set(
      smoothMouse.current.x,
      smoothMouse.current.y
    );
  });

  if (dissolve < 0.001) return null;

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={PARTICLE_COUNT}
          array={positions}
          itemSize={3}
        />
        <bufferAttribute
          attach="attributes-aOriginalPos"
          count={PARTICLE_COUNT}
          array={originals}
          itemSize={3}
        />
        <bufferAttribute
          attach="attributes-aRandom"
          count={PARTICLE_COUNT}
          array={randoms}
          itemSize={1}
        />
        <bufferAttribute
          attach="attributes-aSize"
          count={PARTICLE_COUNT}
          array={sizes}
          itemSize={1}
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

interface AmbientParticlesProps {
  mouse: React.MutableRefObject<{ x: number; y: number }>;
}

export function AmbientParticles({ mouse }: AmbientParticlesProps) {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const smoothMouse = useRef({ x: 0, y: 0 });

  const AMBIENT_COUNT = 200;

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
      uMouse: { value: new THREE.Vector2(0, 0) },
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

    smoothMouse.current.x += (mouse.current.x - smoothMouse.current.x) * 0.04;
    smoothMouse.current.y += (mouse.current.y - smoothMouse.current.y) * 0.04;

    matRef.current.uniforms.uTime.value = t;
    matRef.current.uniforms.uMouse.value.set(
      smoothMouse.current.x,
      smoothMouse.current.y
    );
  });

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={AMBIENT_COUNT}
          array={positions}
          itemSize={3}
        />
        <bufferAttribute
          attach="attributes-aRandom"
          count={AMBIENT_COUNT}
          array={randoms}
          itemSize={1}
        />
        <bufferAttribute
          attach="attributes-aSize"
          count={AMBIENT_COUNT}
          array={sizes}
          itemSize={1}
        />
        <bufferAttribute
          attach="attributes-aVelocity"
          count={AMBIENT_COUNT}
          array={velocities}
          itemSize={3}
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
