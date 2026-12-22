export type Target = {
	id: string;
	name: string;
	auth: 'OAuth' | 'Bearer';
	steps: string[];
	/** Where to paste the memory instructions in this AI's settings. */
	instructionsLocation?: string;
	popular?: boolean;
};
