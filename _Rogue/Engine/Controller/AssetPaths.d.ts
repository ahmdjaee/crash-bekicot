/** Matching an asset path against a file path: the same file from two roots. */
/** Whether an asset path and a file path name the same file, compared as suffixes with case folded. */
export declare function sameAssetFile(assetPath: string, filePath: string): boolean;
/** Where the `draco` or `basis` decoder files are read from, asked once and remembered.
  The editor reads them from `node_modules`, a build from its own copy. */
export declare function decoderPath(folder: 'draco' | 'basis'): Promise<string>;
