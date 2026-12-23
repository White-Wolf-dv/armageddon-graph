import {
  forceLink,
  forceManyBody,
  forceSimulation,
  Force3D,
  ForceLink3D,
  ForceManyBody3D,
  ForceSimulation3D,
} from "d3-force-3d";
import { ClusterInfo, GalaxyNode, PhysicsConfig, VaultGraphData } from "../types";

interface SimLink {
  source: number;
  target: number;
  weight: number;
}

/**
 * Hybrid Core-Halo & Organic 3D Cluster Physics Engine with live manual force controls.
 */
export class GalaxySimulation {
  private simulation: ForceSimulation3D<GalaxyNode> | null = null;
  private linkForce: ForceLink3D<GalaxyNode, SimLink> | null = null;
  private chargeForce: ForceManyBody3D<GalaxyNode> | null = null;
  private data: VaultGraphData;
  private config: PhysicsConfig;

  constructor(data: VaultGraphData, config: PhysicsConfig) {
    this.data = data;
    this.config = { ...config };
    this.seedInitialPositions();
    this.buildSimulation();
  }

  private seedInitialPositions(): void {
    const { nodes, clusters } = this.data;
    const scale = Math.max(180, Math.sqrt(Math.max(1, nodes.length)) * 18);

    for (const node of nodes) {
      const cluster = clusters[node.groupIndex];
      const baseAngle = cluster ? cluster.angle : node.phase * Math.PI * 2;
      const spreadAngle = baseAngle + (node.phase - 0.5) * 1.15;

      if (node.isOrphan) {
        const r = scale * (1.28 + node.phase * 0.35);
        const theta = node.phase * Math.PI * 2 * 7.31;
        const ySpread = Math.sin(node.phase * 47.0) * 0.5 * scale * 0.35;
        node.x = Math.cos(theta) * r;
        node.y = ySpread;
        node.z = Math.sin(theta) * r;
      } else {
        const radialNorm = Math.pow(1.0 - node.importance * 0.85, 1.35);
        const r = radialNorm * scale * (0.35 + node.phase * 0.65);
        const spiralTwist = (r / scale) * 1.15;
        const theta = spreadAngle + spiralTwist;
        const diskThickness = (1.0 - this.config.diskFlattening * 0.7) * scale * 0.32;
        const bulgeBoost = 1.0 + node.importance * 0.6;
        const y = Math.sin(node.phase * 91.7) * 0.5 * diskThickness * bulgeBoost;

        node.x = Math.cos(theta) * r;
        node.y = y;
        node.z = Math.sin(theta) * r;
      }
    }
  }

  private buildSimulation(): void {
    const { nodes, links, clusters } = this.data;
    const simLinks: SimLink[] = links.map((l) => ({
      source: l.sourceIndex,
      target: l.targetIndex,
      weight: l.weight,
    }));

    const scale = Math.max(180, Math.sqrt(Math.max(1, nodes.length)) * 17);

    const coreHaloForce: Force3D<GalaxyNode> = (alpha: number) => {
      const isHybrid = this.config.layoutMode === "hybrid";
      const gravityScale = this.config.centerGravity / 0.16;
      const flatten = this.config.diskFlattening;

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const rx = n.x;
        const rz = n.z;
        const radialDist = Math.sqrt(rx * rx + rz * rz) + 0.001;

        if (n.isOrphan) {
          const targetR = scale * 1.38;
          const k = alpha * (isHybrid ? 0.16 : 0.08) * gravityScale;
          const pull = (targetR - radialDist) * k;
          n.vx = (n.vx ?? 0) + (rx / radialDist) * pull;
          n.vz = (n.vz ?? 0) + (rz / radialDist) * pull;
          n.vy = (n.vy ?? 0) - n.y * alpha * (isHybrid ? 0.09 : 0.03);
          continue;
        }

        if (isHybrid) {
          const targetR = Math.pow(1.0 - n.importance * 0.88, 1.35) * scale * 0.92;
          const radialPull =
            (targetR - radialDist) *
            alpha *
            (0.14 + n.importance * 0.22) *
            gravityScale;
          n.vx = (n.vx ?? 0) + (rx / radialDist) * radialPull;
          n.vz = (n.vz ?? 0) + (rz / radialDist) * radialPull;

          const centerFactor = Math.exp(-(radialDist * radialDist) / (scale * scale * 0.18));
          const maxThickness =
            scale * (0.06 + (1.0 - flatten) * 0.28 + centerFactor * 0.12);
          const yPull = Math.abs(n.y) > maxThickness ? 0.22 : 0.09 * flatten;
          n.vy = (n.vy ?? 0) - n.y * alpha * yPull;
        } else {
          const k = alpha * (0.03 + n.importance * 0.05) * gravityScale;
          n.vx = (n.vx ?? 0) - n.x * k;
          n.vy = (n.vy ?? 0) - n.y * k;
          n.vz = (n.vz ?? 0) - n.z * k;
        }
      }
    };

    const clusterForce: Force3D<GalaxyNode> = (alpha: number) => {
      const isHybrid = this.config.layoutMode === "hybrid";
      const sectorRadius = scale * (isHybrid ? 0.52 : 0.65);

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.isOrphan || n.importance > 0.78) continue;

        const cluster = clusters[n.groupIndex];
        if (!cluster) continue;

        const targetX = Math.cos(cluster.angle) * sectorRadius;
        const targetZ = Math.sin(cluster.angle) * sectorRadius;
        const targetY = isHybrid
          ? Math.sin(cluster.index * 1.7) * scale * 0.04
          : Math.sin(cluster.index * 2.3) * scale * 0.42;

        const strength = alpha * (isHybrid ? 0.055 : 0.085) * (1.0 - n.importance * 0.65);
        n.vx = (n.vx ?? 0) + (targetX - n.x) * strength;
        n.vy = (n.vy ?? 0) + (targetY - n.y) * strength;
        n.vz = (n.vz ?? 0) + (targetZ - n.z) * strength;
      }
    };

    this.linkForce = forceLink<GalaxyNode, SimLink>(simLinks)
      .distance((l) => Math.max(8, this.config.linkDistance + Math.max(0, 12 - l.weight * 2)))
      .strength((l) => Math.min(0.85, this.config.linkStrength + l.weight * 0.04));

    this.chargeForce = forceManyBody<GalaxyNode>()
      .strength((n) =>
        n.isOrphan
          ? -this.config.repulsionStrength * 0.4
          : -this.config.repulsionStrength - n.importance * this.config.repulsionStrength * 1.4
      )
      .distanceMax(scale * 1.45)
      .theta(0.9);

    this.simulation = forceSimulation<GalaxyNode>(nodes, 3)
      .force("link", this.linkForce)
      .force("charge", this.chargeForce)
      .force("coreHalo", coreHaloForce)
      .force("cluster", clusterForce)
      .velocityDecay(0.42)
      .alphaDecay(0.028)
      .stop();
  }

  public prewarm(iterations = 135): void {
    if (!this.simulation) return;
    this.simulation.alpha(1.0);
    this.simulation.tick(iterations);
    this.recomputeClusterCentroids();
  }

  public updatePhysics(newConfig: PhysicsConfig, reheatAlpha = 0.65): void {
    this.config = { ...newConfig };
    // Re-bind force accessors so d3-force-3d recomputes cached strengths & distances
    if (this.linkForce) {
      this.linkForce
        .distance((l) => Math.max(8, this.config.linkDistance + Math.max(0, 12 - l.weight * 2)))
        .strength((l) => Math.min(0.85, this.config.linkStrength + l.weight * 0.04));
    }
    if (this.chargeForce) {
      this.chargeForce.strength((n) =>
        n.isOrphan
          ? -this.config.repulsionStrength * 0.4
          : -this.config.repulsionStrength - n.importance * this.config.repulsionStrength * 1.4
      );
    }
    if (this.simulation) {
      this.simulation.alpha(Math.max(this.simulation.alpha(), reheatAlpha));
    }
  }

  public reheat(alpha = 0.9): void {
    this.simulation?.alpha(alpha);
  }

  public step(): boolean {
    if (!this.simulation) return false;
    if (this.simulation.alpha() <= 0.008) return false;
    this.simulation.tick(1);
    this.recomputeClusterCentroids();
    return true;
  }

  public recomputeClusterCentroids(): void {
    const { nodes, clusters } = this.data;
    const count = clusters.length;
    const sumX = new Float64Array(count);
    const sumY = new Float64Array(count);
    const sumZ = new Float64Array(count);
    const members = new Int32Array(count);

    for (const n of nodes) {
      if (n.isOrphan) continue;
      const idx = n.groupIndex;
      if (idx < 0 || idx >= count) continue;
      sumX[idx] += n.x;
      sumY[idx] += n.y;
      sumZ[idx] += n.z;
      members[idx] += 1;
    }

    for (let i = 0; i < count; i++) {
      const c: ClusterInfo = clusters[i];
      if (members[i] > 0) {
        c.centerX = sumX[i] / members[i];
        c.centerY = sumY[i] / members[i];
        c.centerZ = sumZ[i] / members[i];
      }
    }

    const maxDistSq = new Float64Array(count);
    for (const n of nodes) {
      if (n.isOrphan) continue;
      const idx = n.groupIndex;
      if (idx < 0 || idx >= count) continue;
      const c = clusters[idx];
      const dx = n.x - c.centerX;
      const dy = n.y - c.centerY;
      const dz = n.z - c.centerZ;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq > maxDistSq[idx]) maxDistSq[idx] = dSq;
    }

    for (let i = 0; i < count; i++) {
      clusters[i].radius = Math.max(70, Math.min(240, Math.sqrt(maxDistSq[i]) * 1.15));
    }
  }

  public dispose(): void {
    this.simulation?.stop();
    this.simulation = null;
  }
}
