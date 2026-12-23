declare module "d3-force-3d" {
  export interface SimulationNodeDatum3D {
    index?: number;
    x?: number;
    y?: number;
    z?: number;
    vx?: number;
    vy?: number;
    vz?: number;
    fx?: number | null;
    fy?: number | null;
    fz?: number | null;
  }

  export interface SimulationLinkDatum3D<NodeDatum extends SimulationNodeDatum3D> {
    source: NodeDatum | string | number;
    target: NodeDatum | string | number;
    index?: number;
  }

  export interface Force3D<NodeDatum extends SimulationNodeDatum3D> {
    (alpha: number): void;
    initialize?: (nodes: NodeDatum[], random?: () => number) => void;
  }

  export interface ForceSimulation3D<NodeDatum extends SimulationNodeDatum3D> {
    nodes(): NodeDatum[];
    nodes(nodes: NodeDatum[]): this;
    alpha(): number;
    alpha(alpha: number): this;
    alphaMin(): number;
    alphaMin(min: number): this;
    alphaDecay(): number;
    alphaDecay(decay: number): this;
    alphaTarget(): number;
    alphaTarget(target: number): this;
    velocityDecay(): number;
    velocityDecay(decay: number): this;
    force(name: string): Force3D<NodeDatum> | undefined;
    force(name: string, force: Force3D<NodeDatum> | null): this;
    tick(iterations?: number): this;
    stop(): this;
    restart(): this;
    numDimensions(numDimensions: number): this;
  }

  export interface ForceLink3D<
    NodeDatum extends SimulationNodeDatum3D,
    LinkDatum extends SimulationLinkDatum3D<NodeDatum>
  > extends Force3D<NodeDatum> {
    id(accessor: (d: NodeDatum, i: number) => string | number): this;
    distance(distance: number | ((link: LinkDatum, i: number) => number)): this;
    strength(strength: number | ((link: LinkDatum, i: number) => number)): this;
    links(links: LinkDatum[]): this;
  }

  export interface ForceManyBody3D<NodeDatum extends SimulationNodeDatum3D> extends Force3D<NodeDatum> {
    strength(strength: number | ((d: NodeDatum, i: number) => number)): this;
    distanceMin(distance: number): this;
    distanceMax(distance: number): this;
    theta(theta: number): this;
  }

  export interface ForceCollide3D<NodeDatum extends SimulationNodeDatum3D> extends Force3D<NodeDatum> {
    radius(radius: number | ((d: NodeDatum, i: number) => number)): this;
    strength(strength: number): this;
    iterations(iterations: number): this;
  }

  export function forceSimulation<NodeDatum extends SimulationNodeDatum3D>(
    nodes?: NodeDatum[],
    numDimensions?: number
  ): ForceSimulation3D<NodeDatum>;

  export function forceLink<
    NodeDatum extends SimulationNodeDatum3D,
    LinkDatum extends SimulationLinkDatum3D<NodeDatum>
  >(links?: LinkDatum[]): ForceLink3D<NodeDatum, LinkDatum>;

  export function forceManyBody<NodeDatum extends SimulationNodeDatum3D>(): ForceManyBody3D<NodeDatum>;

  export function forceCollide<NodeDatum extends SimulationNodeDatum3D>(
    radius?: number | ((d: NodeDatum, i: number) => number)
  ): ForceCollide3D<NodeDatum>;

  export function forceCenter<NodeDatum extends SimulationNodeDatum3D>(
    x?: number,
    y?: number,
    z?: number
  ): Force3D<NodeDatum>;
}
