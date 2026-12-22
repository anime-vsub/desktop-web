interface RequestResponse {
    headers: Record<string, any>;
    data: string | ArrayBuffer;
    url: string;
    status: number;
}
type PlayerCaptureSegKey = {
    url: string;
    /** `X-Seg-Proof` value computed by the caller from the live `_avsKw`. */
    proof?: string;
    /** `X-Client-Env` fingerprint bound to the rendered session. */
    env?: string;
};
type PlayerCaptureRequest = {
    action: "playlist" | "segKeys" | "close";
    /** Reject seg-key fetches when the frame's `_avsKw` rotated. */
    expectedKw?: string;
    segKeys?: PlayerCaptureSegKey[];
    timeoutMs?: number;
};
type RequestOption = Pick<RequestInit, "method" | "cache" | "integrity" | "keepalive" | "redirect" | "referrerPolicy" | "window"> & {
    url: string;
    headers?: Record<string, string>;
    responseType?: "arraybuffer" | "json" | "text";
    signalId?: string | true;
    data?: Record<string, number | string | boolean> | string;
    /**
     * Force the request to be sent from inside a background tab on the
     * target origin (opened, loaded and waited on first), skipping the
     * plain background fetch entirely.
     */
    forceTab?: boolean;
    /**
     * Run a live player-session capture instead of a plain HTTP request.
     * The request URL is the player page to embed; playlist and seg-key
     * fetches execute inside that rendered frame.
     */
    playerCapture?: PlayerCaptureRequest;
};

interface ClientRequestOption extends Omit<RequestOption, "signalId"> {
    signal?: AbortSignal;
}
interface DetailCustomEvent_sendToIndex {
    id: string;
    req: RequestOption;
}
interface GetOption extends ClientRequestOption {
}
interface PostOption extends ClientRequestOption {
    data?: RequestOption["data"];
}
interface HttpType {
    version: string;
    versionClient: string;
    allowedRoot: boolean;
    get: (options: GetOption) => Promise<RequestResponse>;
    post: (options: PostOption) => Promise<RequestResponse>;
}
declare const Http: HttpType;
declare const customReferer: boolean;
declare function setReferrers(referrers: Record<string, string>): Promise<void>;

export { ClientRequestOption, DetailCustomEvent_sendToIndex, GetOption, Http, HttpType, PostOption, customReferer, setReferrers };
