export type TunnelRequest = {
  type: "http";
  id: string;
  method: string;
  path: string;
  headers: Record<string, string>;
  body: string;
};

export type TunnelResponse = {
  type: "http-result";
  id: string;
  status: number;
  headers: Record<string, string>;
  body: string;
};

export function logShare(scope: string, message: string) {
  console.log(`${new Date().toISOString()} ${scope} ${message}`);
}
