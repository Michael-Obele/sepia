import type { SimulationLinkDatum, SimulationNodeDatum } from 'd3-force';
import type { Prettify } from '@layerstack/utils';

export type GraphNode = { id: string; label: string; type: string; importance: number };
export type GraphEdge = {
	id: string;
	source: string;
	target: string;
	label: string;
	weight: number;
};

export type SimNode = Prettify<GraphNode & SimulationNodeDatum>;
// Omit source/target so SimulationLinkDatum's union is not collapsed to string.
export type SimLink = Prettify<Omit<GraphEdge, 'source' | 'target'> & SimulationLinkDatum<SimNode>>;
