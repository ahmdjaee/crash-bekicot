import { Audio, PositionalAudio } from "three";
/** An audio asset. Its buffer feeds a three.js `Audio` or `PositionalAudio` object. */
export declare class AudioAsset {
    private _uuid;
    private _buffer;
    userData: {
        __ASSET__: string;
    };
    constructor(params: {
        uuid: string;
        buffer?: AudioBuffer;
    });
    /** The asset uuid. */
    get uuid(): string;
    /** The decoded buffer.
      Rebinding it is how a live `Audio` follows a replaced file. */
    get buffer(): AudioBuffer;
    /** The resolved asset file path (or an empty string). */
    get path(): string;
    /** The file name derived from the asset path (without extension). */
    get name(): string;
    /** Creates a three.js `Audio` bound to this asset's buffer. */
    getAudio(): Audio<GainNode>;
    /** Creates a three.js `PositionalAudio` bound to this asset's buffer. */
    getPositionalAudio(): PositionalAudio;
    /** Loads an audio asset from a file path (with its `.meta` file). */
    static fromFile(filePath: string, onProgress?: () => void, onError?: () => void): Promise<AudioAsset>;
}
