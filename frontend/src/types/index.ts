export interface Server {
  id: string;
  name: string;
  ip: string;
}

export interface DnsCheckRequest {
  domain: string;
  serverIds: string[];
}

export interface DnsCheckResult {
  serverName: string;
  expectedIP: string;
  actualIPs: string[];
  matches: boolean;
  error?: string;
}

export interface DnsCheckResponse {
  domain: string;
  results: DnsCheckResult[];
  timestamp: string;
}

// CSV Upload Types
export interface CSVUploadFile extends File {
  name: string;
  size: number;
}

export interface BulkServerResult {
  row: number;
  name: string;
  ip: string;
  success: boolean;
  error?: string;
  server?: Server;
}

export interface BulkServerResponse {
  summary: {
    total: number;
    successful: number;
    failed: number;
  };
  results: BulkServerResult[];
}

export interface BulkDomainResult {
  row: number;
  domain: string;
  expectedServer: string;
  success: boolean;
  error?: string;
  dnsResults?: DnsCheckResult[];
}

export interface BulkDomainResponse {
  summary: {
    total: number;
    successful: number;
    failed: number;
  };
  results: BulkDomainResult[];
}

export interface BulkDomainRequest {
  domain: string;
  expectedServer: string;
}