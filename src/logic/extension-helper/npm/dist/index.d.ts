interface RequestResponse {
    headers: Record<string, any>;
    data: string | ArrayBuffer;
    url: string;
    status: number;
}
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
