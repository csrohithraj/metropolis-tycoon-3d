import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getRoadProfile } from '../data/roadProfiles';
import { OverlayMode } from '../types/game';
import { RoadNetwork, RoadSegment, Vec3 } from '../types/construction';
import {
  buildJunctionGeometries,
  buildRoadSegmentGeometries,
  JunctionGeometries,
  RoadSegmentGeometries,
} from '../construction/roadMeshBuilder';
import { isTunnelSegment } from '../construction/roadNetwork';
import { getSharedTextures } from './textures';

interface FreeformRoadsProps {
  network: RoadNetwork;
  nightFactor: number;
  selectedSegmentId: string | null;
  overlayMode: OverlayMode;
  roadCongestion: Record<string, number>;
  wetness?: number;
  undergroundView?: boolean;
}

function getTrafficOverlayColor(congestion: number, fallback: string): string {
  if (congestion > 0.72) return '#ef4444';
  if (congestion > 0.42) return '#f59e0b';
  if (congestion > 0.15) return '#22c55e';
  return fallback;
}

const BuiltSegmentMeshes: React.FC<{
  seg: RoadSegment;
  geo: RoadSegmentGeometries;
  selected: boolean;
  overlayMode: OverlayMode;
  congestion: number;
  asphaltMap: THREE.CanvasTexture;
  wetness: number;
  undergroundView: boolean;
}> = React.memo(({ seg, geo, selected, overlayMode, congestion, asphaltMap, wetness, undergroundView }) => {
  const profile = getRoadProfile(seg.type);
  const isRail = seg.type === 'rail_track';
  const undergroundDepth = Math.max(
    Math.abs(seg.elevationHeight),
    Math.abs(seg.elevationStart),
    Math.abs(seg.elevationEnd)
  );
  const undergroundColor = undergroundDepth >= 4 ? '#c084fc' : undergroundDepth >= 2 ? '#38bdf8' : '#2dd4bf';
  const baseAsphalt = selected
    ? '#38bdf8'
    : undergroundView
      ? undergroundColor
      : overlayMode === 'traffic' && !isRail
        ? getTrafficOverlayColor(congestion, '#22c55e')
        : profile.asphaltColor;
  const asphaltRough = isRail ? 0.92 : profile.isPedestrian ? Math.max(0.45, 0.86 - wetness * 0.35) : Math.max(0.24, 0.88 - wetness * 0.62);
  const asphaltMetal = isRail ? 0.18 : 0.04 + wetness * 0.22;

  return (
    <group>
      {/* Continuous Asphalt / Promenade / Rail Bed Ribbon (darkens & shines when wet!) */}
      <mesh geometry={geo.asphaltGeo} receiveShadow>
        <meshStandardMaterial
          color={baseAsphalt}
          map={overlayMode === 'traffic' || selected || profile.isPedestrian || undergroundView ? undefined : asphaltMap}
          roughness={asphaltRough}
          metalness={asphaltMetal}
          emissive={selected ? '#0ea5e9' : '#000000'}
          emissiveIntensity={selected ? 0.35 : 0}
        />
      </mesh>

      {/* Raised Sidewalks */}
      <mesh geometry={geo.sidewalkGeo} receiveShadow>
        <meshStandardMaterial
          color={selected ? '#bae6fd' : profile.sidewalkColor}
          roughness={0.86}
          metalness={0.02}
        />
      </mesh>

      {/* Curb faces & outer terrain-hugging skirts */}
      <mesh geometry={geo.curbGeo} receiveShadow>
        <meshStandardMaterial color={selected ? '#7dd3fc' : '#8590a0'} roughness={0.9} />
      </mesh>

      {/* Raised Median (green boulevard strip or highway concrete barrier) */}
      {geo.medianGeo && (
        <mesh geometry={geo.medianGeo} receiveShadow>
          <meshStandardMaterial
            color={profile.hasMedianBarrier ? '#94a3b8' : '#4f7f50'}
            roughness={profile.hasMedianBarrier ? 0.85 : 0.95}
          />
        </mesh>
      )}

      {/* White dashed lanes, shoulders, and rails */}
      {geo.markingGeo && (
        <mesh geometry={geo.markingGeo}>
          <meshStandardMaterial color="#f1f5f9" roughness={0.58} metalness={isRail ? 0.72 : 0.0} />
        </mesh>
      )}

      {/* Double/Dashed yellow centerlines */}
      {geo.centerYellowGeo && (
        <mesh geometry={geo.centerYellowGeo}>
          <meshStandardMaterial color="#facc15" roughness={0.58} />
        </mesh>
      )}

      {/* Bridge Under-Deck Slab & Side Guardrails */}
      {geo.bridgeDeckGeo && (
        <mesh geometry={geo.bridgeDeckGeo} castShadow receiveShadow>
          <meshStandardMaterial color="#64748b" roughness={0.88} />
        </mesh>
      )}
      {geo.bridgeGuardrailGeo && (
        <mesh geometry={geo.bridgeGuardrailGeo} castShadow receiveShadow>
          <meshStandardMaterial color="#cbd5e1" roughness={0.82} />
        </mesh>
      )}
    </group>
  );
});

const InstancedMatrixMesh: React.FC<{
  matrices: THREE.Matrix4[];
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  castShadow?: boolean;
  receiveShadow?: boolean;
}> = ({ matrices, geometry, material, castShadow = false, receiveShadow = false }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const inst = meshRef.current;
    if (!inst) return;
    for (let i = 0; i < matrices.length; i++) {
      inst.setMatrixAt(i, matrices[i]);
    }
    inst.count = matrices.length;
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }, [matrices]);

  if (matrices.length === 0) return null;
  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, matrices.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      frustumCulled={false}
    />
  );
};

export const FreeformRoads: React.FC<FreeformRoadsProps> = ({
  network,
  nightFactor,
  selectedSegmentId,
  overlayMode,
  roadCongestion,
  wetness = 0,
  undergroundView = false,
}) => {
  const textures = useMemo(() => getSharedTextures(), []);

  const visibleNetwork = useMemo<RoadNetwork>(() => {
    if (!undergroundView) return network;
    const segments: RoadNetwork['segments'] = {};
    for (const segment of Object.values(network.segments)) {
      if (isTunnelSegment(segment)) segments[segment.id] = segment;
    }
    const tunnelSegmentIds = new Set(Object.keys(segments));
    const nodes: RoadNetwork['nodes'] = {};
    for (const node of Object.values(network.nodes)) {
      const segmentIds = node.segmentIds.filter((id) => tunnelSegmentIds.has(id));
      if (segmentIds.length > 0) nodes[node.id] = { ...node, segmentIds };
    }
    return { nodes, segments };
  }, [network, undergroundView]);

  const built = useMemo(() => {
    const segEntries: Array<{ seg: RoadSegment; geo: RoadSegmentGeometries }> = [];
    const juncEntries: Array<{ id: string; geo: JunctionGeometries }> = [];

    const allLampPoles: THREE.Matrix4[] = [];
    const allLampBulbs: THREE.Matrix4[] = [];
    const allTreeTrunks: THREE.Matrix4[] = [];
    const allTreeCrowns: THREE.Matrix4[] = [];
    const allPiers: THREE.Matrix4[] = [];
    const allTunnelPortals: THREE.Matrix4[] = [];
    const allCrosswalks: THREE.Matrix4[] = [];
    const allStopLines: THREE.Matrix4[] = [];
    const allOneWayArrows: THREE.Matrix4[] = [];
    const allSignals: Array<{ pos: Vec3; rotY: number }> = [];

    const poleOffset = new THREE.Matrix4().makeTranslation(0, 0.72, 0);
    const bulbOffset = new THREE.Matrix4().makeTranslation(0, 1.42, 0.24);
    const trunkOffset = new THREE.Matrix4().makeTranslation(0, 0.28, 0);
    const crownOffset = new THREE.Matrix4().makeTranslation(0, 0.68, 0);

    for (const seg of Object.values(visibleNetwork.segments)) {
      const geo = buildRoadSegmentGeometries(seg, visibleNetwork);
      segEntries.push({ seg, geo });

      for (const m of geo.lamps) {
        allLampPoles.push(new THREE.Matrix4().multiplyMatrices(m, poleOffset));
        allLampBulbs.push(new THREE.Matrix4().multiplyMatrices(m, bulbOffset));
      }
      for (const m of geo.medianTrees) {
        allTreeTrunks.push(new THREE.Matrix4().multiplyMatrices(m, trunkOffset));
        allTreeCrowns.push(new THREE.Matrix4().multiplyMatrices(m, crownOffset));
      }
      allPiers.push(...geo.bridgePiers);
      allTunnelPortals.push(...geo.tunnelPortals);
      allCrosswalks.push(...geo.crosswalkMatrices);
      allStopLines.push(...geo.stopLineMatrices);
      allOneWayArrows.push(...geo.oneWayArrows);
    }

    for (const node of Object.values(visibleNetwork.nodes)) {
      const jgeo = buildJunctionGeometries(node, visibleNetwork);
      if (jgeo) {
        juncEntries.push({ id: node.id, geo: jgeo });
        allSignals.push(...jgeo.signalPositions);
      }
    }

    return {
      segEntries,
      juncEntries,
      allLampPoles,
      allLampBulbs,
      allTreeTrunks,
      allTreeCrowns,
      allPiers,
      allTunnelPortals,
      allCrosswalks,
      allStopLines,
      allOneWayArrows,
      allSignals,
    };
  }, [visibleNetwork]);

  useEffect(() => {
    return () => {
      for (const { geo } of built.segEntries) {
        geo.asphaltGeo.dispose();
        geo.sidewalkGeo.dispose();
        geo.curbGeo.dispose();
        geo.medianGeo?.dispose();
        geo.markingGeo?.dispose();
        geo.centerYellowGeo?.dispose();
        geo.bridgeDeckGeo?.dispose();
        geo.bridgeGuardrailGeo?.dispose();
      }
      for (const { geo } of built.juncEntries) {
        geo.asphaltGeo.dispose();
        geo.sidewalkGeo.dispose();
      }
    };
  }, [built]);

  const shared = useMemo(() => {
    const poleGeo = new THREE.CylinderGeometry(0.032, 0.044, 1.44, 6);
    const bulbGeo = new THREE.SphereGeometry(0.075, 7, 7);
    const trunkGeo = new THREE.CylinderGeometry(0.055, 0.08, 0.56, 6);
    const crownGeo = new THREE.IcosahedronGeometry(0.32, 0);
    const pierGeo = new THREE.BoxGeometry(0.55, 2.7, 0.48);
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);

    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 0.5);
    arrowShape.lineTo(-0.42, -0.35);
    arrowShape.lineTo(0, -0.14);
    arrowShape.lineTo(0.42, -0.35);
    arrowShape.closePath();
    const arrowGeo = new THREE.ShapeGeometry(arrowShape);

    const poleMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.65, roughness: 0.4 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#fde68a',
      emissiveIntensity: 0.1,
      roughness: 0.25,
    });
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.92 });
    const crownMat = new THREE.MeshStandardMaterial({ color: '#3b7d4c', roughness: 0.88 });
    const pierMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.9 });
    const tunnelPortalMat = new THREE.MeshStandardMaterial({ color: '#8993a1', roughness: 0.82 });
    const whiteMarkMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 });
    const arrowMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe', side: THREE.DoubleSide });

    return {
      poleGeo,
      bulbGeo,
      trunkGeo,
      crownGeo,
      pierGeo,
      boxGeo,
      arrowGeo,
      poleMat,
      bulbMat,
      trunkMat,
      crownMat,
      pierMat,
      tunnelPortalMat,
      whiteMarkMat,
      arrowMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      shared.poleGeo.dispose();
      shared.bulbGeo.dispose();
      shared.trunkGeo.dispose();
      shared.crownGeo.dispose();
      shared.pierGeo.dispose();
      shared.boxGeo.dispose();
      shared.arrowGeo.dispose();
      shared.poleMat.dispose();
      shared.bulbMat.dispose();
      shared.trunkMat.dispose();
      shared.crownMat.dispose();
      shared.pierMat.dispose();
      shared.tunnelPortalMat.dispose();
      shared.whiteMarkMat.dispose();
      shared.arrowMat.dispose();
    };
  }, [shared]);

  useEffect(() => {
    shared.bulbMat.emissiveIntensity = nightFactor > 0.15 ? 2.4 * nightFactor : 0.08;
  }, [nightFactor, shared.bulbMat]);

  return (
    <group>
      {/* Continuous Upward-Facing Spline Road Segments */}
      {built.segEntries.map(({ seg, geo }) => (
        <BuiltSegmentMeshes
          key={seg.id}
          seg={seg}
          geo={geo}
          selected={seg.id === selectedSegmentId}
          overlayMode={overlayMode}
          congestion={roadCongestion[seg.id] ?? 0}
          asphaltMap={textures.asphalt}
          wetness={wetness}
          undergroundView={undergroundView}
        />
      ))}

      {/* Smooth Flush Junction Hubs */}
      {built.juncEntries.map(({ id, geo }) => (
        <group key={id}>
          <mesh geometry={geo.sidewalkGeo} receiveShadow>
            <meshStandardMaterial color="#cfd6de" roughness={0.88} />
          </mesh>
          <mesh geometry={geo.asphaltGeo} receiveShadow>
            <meshStandardMaterial
              color={overlayMode === 'traffic' ? '#22c55e' : '#313946'}
              map={overlayMode === 'traffic' ? undefined : textures.asphalt}
              roughness={0.88}
            />
          </mesh>
        </group>
      ))}

      {/* Instanced Streetlights, Median Trees, Bridge Piers, Crosswalks, Stop Lines & One-Way Arrows */}
      <InstancedMatrixMesh matrices={built.allLampPoles} geometry={shared.poleGeo} material={shared.poleMat} castShadow />
      <InstancedMatrixMesh matrices={built.allLampBulbs} geometry={shared.bulbGeo} material={shared.bulbMat} />
      <InstancedMatrixMesh matrices={built.allTreeTrunks} geometry={shared.trunkGeo} material={shared.trunkMat} castShadow />
      <InstancedMatrixMesh matrices={built.allTreeCrowns} geometry={shared.crownGeo} material={shared.crownMat} castShadow />
      <InstancedMatrixMesh matrices={built.allPiers} geometry={shared.pierGeo} material={shared.pierMat} castShadow receiveShadow />
      <InstancedMatrixMesh matrices={built.allTunnelPortals} geometry={shared.boxGeo} material={shared.tunnelPortalMat} castShadow receiveShadow />
      <InstancedMatrixMesh matrices={built.allCrosswalks} geometry={shared.boxGeo} material={shared.whiteMarkMat} />
      <InstancedMatrixMesh matrices={built.allStopLines} geometry={shared.boxGeo} material={shared.whiteMarkMat} />
      <InstancedMatrixMesh matrices={built.allOneWayArrows} geometry={shared.arrowGeo} material={shared.arrowMat} />

      {/* Signalized Intersection Masts */}
      {built.allSignals.map((sig, i) => (
        <group key={i} position={[sig.pos.x, sig.pos.y, sig.pos.z]} rotation={[0, sig.rotY, 0]}>
          <mesh castShadow position={[0, 0.8, 0]}>
            <cylinderGeometry args={[0.036, 0.048, 1.6, 6]} />
            <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh castShadow position={[-0.36, 1.52, 0]}>
            <boxGeometry args={[0.78, 0.06, 0.06]} />
            <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.38} />
          </mesh>
          <mesh position={[-0.58, 1.44, 0.03]}>
            <boxGeometry args={[0.14, 0.34, 0.1]} />
            <meshStandardMaterial color="#0f172a" roughness={0.5} />
          </mesh>
          <mesh position={[-0.58, 1.52, 0.09]}>
            <sphereGeometry args={[0.035, 6, 6]} />
            <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.6} />
          </mesh>
          <mesh position={[-0.58, 1.36, 0.09]}>
            <sphereGeometry args={[0.035, 6, 6]} />
            <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={1.2} />
          </mesh>
        </group>
      ))}
    </group>
  );
};
