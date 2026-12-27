import UIElement from './UIElement.re';
type TabPosition = 'top' | 'bottom' | 'left' | 'right';
/** Tabs that switch between child UI elements. */
export default class UITabs extends UIElement {
    static isInternalComponent: boolean;
    protected _capturePointer: boolean;
    /** Tab bar position (`top`/`bottom`/`left`/`right`). */
    get tabPosition(): TabPosition;
    set tabPosition(v: TabPosition);
    tabPositionOptions: {
        name: string;
        value: string;
    }[];
    protected _tabPosition: TabPosition;
    /** Active tab index. */
    get activeTab(): number;
    set activeTab(v: number);
    protected _activeTab: number;
    /** Show/hide the tab bar. */
    get showTabs(): boolean;
    set showTabs(v: boolean);
    protected _showTabs: boolean;
    /** Tab bar alignment (`start`/`center`/`end`). */
    get tabAlign(): string;
    set tabAlign(v: string);
    tabAlignOptions: {
        name: string;
        value: string;
    }[];
    protected _tabAlign: string;
    /** Tab text color. */
    get tabFontColor(): string;
    set tabFontColor(v: string);
    protected _tabFontColor: string;
    /** Individual tab background color. */
    get tabColor(): string;
    set tabColor(v: string);
    protected _tabColor: string;
    /** Tab bar background color. */
    get tabBarColor(): string;
    set tabBarColor(v: string);
    protected _tabBarColor: string;
    /** Tab label font size in rem. */
    get tabFontSize(): number;
    set tabFontSize(v: number);
    protected _tabFontSize: number;
    /** Cursor for tab buttons. */
    get buttonsCursor(): string;
    set buttonsCursor(v: string);
    buttonsCursorOptions: {
        name: string;
        value: string;
    }[];
    protected _buttonsCursor: string;
    private _buildButtonsCursorOptions;
    protected _widthMode: string;
    protected _heightMode: string;
    private _bar;
    private _content;
    private _buttons;
    private _observer;
    private _nameSnapshot;
    private _editorRafId;
    private _onPlayStop;
    private _onStopStop;
    /** Switch to a tab by index or child object name. */
    switchTab(target: number | string): void;
    /** Rebuild tabs after adding/removing children at runtime. */
    rebuild(): void;
    awake(): void;
    /** Editor: HTMLUIEditor calls this when parent hierarchy changes. */
    refreshDOM(): void;
    onBeforeRemoved(): void;
    onDisabled(): void;
    private _startEditorLoop;
    private _stopEditorLoop;
    private _nameChanged;
    private _rebuildTabs;
    private _fixBarContentOrder;
    private _selectTab;
    private _applyTabButtonCursor;
    private _applyLayout;
    /** Tabs manages its own child DOM placement. */
    protected attachChildren(): void;
}
export {};
