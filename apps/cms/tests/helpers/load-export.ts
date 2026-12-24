import type { CompleteExportData } from '../../scripts/export-data';
import { readExport, validateExport, type ExportSource } from '../../scripts/lib/export-pipeline';

/** Read and validate a source without images or files. */
export async function loadExport(
	source: ExportSource,
	options: { warn?: (message: string) => void } = {},
): Promise<CompleteExportData> {
	const data = { mediaAssets: {}, mediaVariants: {}, ...(await readExport(source)) };
	validateExport(data, { source: source.kind, ...options });
	return data;
}
