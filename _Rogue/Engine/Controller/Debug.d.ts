/**
 * Captures runtime logs and lets you subscribe to log events.
 * Use {@link Debug.log}, {@link Debug.logError}, and {@link Debug.logWarning}
 * to emit messages that appear in the engine's debug panel.
 */
export declare class Debug {
    /** Maximum number of log entries kept in {@link Debug.logs}. */
    static maxLogs: number;
    /** The array of captured log entries. */
    static logs: Log[];
    private static _onAddLogCallbacks;
    private static _onClearLogsCallbacks;
    private static _captured;
    /** Clears all captured logs. */
    static clear(): void;
    /** Logs a message to the console and the log store. */
    static log(message: string): void;
    /** Logs an error to the console and the log store. */
    static logError(message: string): void;
    /** Logs a warning to the console and the log store. */
    static logWarning(message: string): void;
    /** Reports uncaught errors and unhandled promise rejections to the log store. */
    static captureUncaught(): void;
    private static addLog;
    /** Subscribes to log-added events. Returns a `{stop}` handle. */
    static onAddLog(callback: (log: Log) => void): {
        stop: () => void;
    };
    /** Subscribes to logs-cleared events. Returns a `{stop}` handle. */
    static onClearLogs(callback: () => void): {
        stop: () => void;
    };
    private static flushOnAddLogCallbacks;
    private static flushOnClearLogsCallbacks;
}
/** A single log entry. */
export declare class Log {
    /** The log message text. */
    message: string;
    protected _type: 'Log' | 'Error' | 'Warning';
    /** The log type: `"Log"`, `"Error"`, or `"Warning"`. */
    get type(): "Log" | "Error" | "Warning";
    constructor(message: string);
}
/** A log entry of type `"Error"`. */
export declare class Error extends Log {
    constructor(message: string);
}
/** A log entry of type `"Warning"`. */
export declare class Warning extends Log {
    constructor(message: string);
}
