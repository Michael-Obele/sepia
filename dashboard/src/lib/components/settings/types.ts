import type { getDataPage } from '$lib/remote/index.js';

export type DataPage = Awaited<ReturnType<typeof getDataPage>>;
