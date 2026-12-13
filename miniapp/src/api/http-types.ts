export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

export interface RequestOptions {
  url: string;
  method?: HttpMethod;
  data?: unknown;
  auth?: boolean;
  header?: Record<string, string>;
}
