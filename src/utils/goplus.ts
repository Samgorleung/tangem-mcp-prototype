/**
 * GoPlus Security Public REST API client (zero-cost, no API key required).
 *
 * Endpoints:
 * - Address scan: GET https://api.gopluslabs.io/api/v1/address_security/{address}?chain_id={chainId}
 * - Token scan:   GET https://api.gopluslabs.io/api/v1/token_security/{chainId}?contract_addresses={contractAddress}
 *
 * Guardrails:
 * - Always verify response.code === 1 before trusting result payload.
 * - Handle code 4029 (rate limit), HTTP 429, and network failures gracefully as AMBER Caution.
 * - Cache verified responses in memory per session to avoid hitting public rate limits.
 * - Non-EVM chains (e.g. Bitcoin) honestly return status "unsupported_chain" (AMBER), never a fake green pass.
 */

export type GoPlusRiskLevel = 'green' | 'amber' | 'red';

export type GoPlusScanStatus =
  | 'clear'
  | 'flagged'
  | 'unsupported_chain'
  | 'rate_limited'
  | 'api_error'
  | 'unindexed_contract';

export interface GoPlusTriggeredFlag {
  scope: 'address' | 'token';
  key: string;
  label: string;
}

export interface GoPlusScanResult {
  id: string;
  checkedAtIso: string;
  networkId: string;
  chainId: string | null;
  address: string;
  contractAddress?: string;
  riskLevel: GoPlusRiskLevel;
  status: GoPlusScanStatus;
  summary: string;
  triggeredFlags: GoPlusTriggeredFlag[];
  cautionNotes: string[];
  fromCache: boolean;
  isMockFallback: boolean;
  rawCodes: {
    addressCode?: number;
    tokenCode?: number;
  };
}

interface GoPlusEnvelope<T> {
  code?: number;
  message?: string;
  result?: T;
}

type GoPlusStringRecord = Record<string, string | number | boolean | null | undefined | unknown>;

/**
 * Supports both short EVM names and Tangem MCP external networkIds.
 */
export const GOPLUS_EVM_CHAIN_IDS: Record<string, string> = {
  ethereum: '1',
  bsc: '56',
  'binance-smart-chain': '56',
  polygon: '137',
  'polygon-pos': '137',
  arbitrum: '42161',
  'arbitrum-one': '42161',
  optimism: '10',
  'optimistic-ethereum': '10',
  avalanche: '43114',
  base: '8453',
};

/**
 * Well-known public Ronin Bridge Exploiter address (OFAC-sanctioned / Lazarus)
 * used for 1-click Dry-Run RED risk-gate demos.
 */
export const SAMPLE_RISKY_EVM_ADDRESS = '0x098B716B8Aaf21512996dC57EB0615e2383E2f96';

export const ADDRESS_RED_FLAG_LABELS: Record<string, string> = {
  phishing_activities: 'Phishing Activities',
  stealing_attack: 'Stealing Attack',
  cybercrime: 'Cybercrime',
  money_laundering: 'Money Laundering',
  financial_crime: 'Financial Crime',
  darkweb_transactions: 'Darkweb Transactions',
  honeypot_related_address: 'Honeypot Related Address',
  blacklist_doubt: 'Blacklist Doubt',
  sanctioned: 'OFAC / Sanctioned Address',
  malicious_mining_activities: 'Malicious Mining',
  blackmail_activities: 'Blackmail Activities',
  fake_kyc: 'Fake KYC',
  fake_standard_interface: 'Fake Standard Interface',
};

export const TOKEN_RED_FLAG_LABELS: Record<string, string> = {
  is_honeypot: 'Token Honeypot',
  honeypot_with_same_creator: 'Creator Linked to Honeypot',
  is_airdrop_scam: 'Airdrop Scam Token',
  fake_token: 'Fake Token',
  is_fake_token: 'Fake Token',
  cannot_sell_all: 'Cannot Sell All (Sell Restriction)',
  cannot_buy: 'Cannot Buy',
  selfdestruct: 'Self-Destruct Contract',
};

const TOKEN_TRUST_SENSITIVE_RED_FLAGS: Record<string, string> = {
  hidden_owner: 'Hidden Contract Owner',
  can_take_back_ownership: 'Can Reclaim Ownership',
  owner_change_balance: 'Owner Can Mutate Balances',
};

interface CachedPayload {
  code: number;
  message?: string;
  result: GoPlusStringRecord;
}

const addressScanCache = new Map<string, CachedPayload>();
const tokenScanCache = new Map<string, CachedPayload>();

export function clearGoPlusCache(): void {
  addressScanCache.clear();
  tokenScanCache.clear();
}

export function resolveGoPlusChainId(networkId: string): string | null {
  return GOPLUS_EVM_CHAIN_IDS[networkId.toLowerCase()] ?? null;
}

export function extractAddressRedFlags(data: GoPlusStringRecord): GoPlusTriggeredFlag[] {
  const flags: GoPlusTriggeredFlag[] = [];
  for (const [key, label] of Object.entries(ADDRESS_RED_FLAG_LABELS)) {
    if (String(data[key] ?? '') === '1') {
      flags.push({ scope: 'address', key, label });
    }
  }
  return flags;
}

export function extractTokenSecurityFindings(data: GoPlusStringRecord): {
  redFlags: GoPlusTriggeredFlag[];
  cautionNotes: string[];
} {
  const redFlags: GoPlusTriggeredFlag[] = [];
  const cautionNotes: string[] = [];
  const isTrustListed = String(data.trust_list ?? '') === '1';

  for (const [key, label] of Object.entries(TOKEN_RED_FLAG_LABELS)) {
    if (String(data[key] ?? '') === '1') {
      redFlags.push({ scope: 'token', key, label });
    }
  }

  if (String(data.is_true_token ?? '') === '0') {
    redFlags.push({ scope: 'token', key: 'is_true_token', label: 'Counterfeit / Non-Authentic Token' });
  }

  if (!isTrustListed) {
    for (const [key, label] of Object.entries(TOKEN_TRUST_SENSITIVE_RED_FLAGS)) {
      if (String(data[key] ?? '') === '1') {
        redFlags.push({ scope: 'token', key, label });
      }
    }
    if (String(data.is_open_source ?? '') === '0') {
      cautionNotes.push('Token contract source code is not verified/open-source on GoPlus.');
    }
  }

  return { redFlags, cautionNotes };
}

class GoPlusRateLimitError extends Error {
  readonly code: number;
  constructor(message: string, code = 4029) {
    super(message);
    this.name = 'GoPlusRateLimitError';
    this.code = code;
  }
}

class GoPlusApiError extends Error {
  readonly code?: number;
  constructor(message: string, code?: number) {
    super(message);
    this.name = 'GoPlusApiError';
    this.code = code;
  }
}

async function fetchAddressSecurityRaw(
  chainId: string,
  address: string,
  signal?: AbortSignal
): Promise<{ data: CachedPayload; fromCache: boolean }> {
  const cacheKey = `${chainId}:${address.toLowerCase()}`;
  const cached = addressScanCache.get(cacheKey);
  if (cached) {
    return { data: cached, fromCache: true };
  }

  const url = `https://api.gopluslabs.io/api/v1/address_security/${encodeURIComponent(
    address
  )}?chain_id=${encodeURIComponent(chainId)}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (response.status === 429) {
    throw new GoPlusRateLimitError('GoPlus API HTTP 429 rate limit reached. Try again shortly.', 4029);
  }
  if (!response.ok) {
    throw new GoPlusApiError(`GoPlus address scan failed (HTTP ${response.status}).`, response.status);
  }

  const json = (await response.json()) as GoPlusEnvelope<GoPlusStringRecord>;
  if (json.code === 4029) {
    throw new GoPlusRateLimitError(
      json.message || 'GoPlus API rate limit reached (code 4029).',
      4029
    );
  }
  if (json.code !== 1 || !json.result || typeof json.result !== 'object') {
    throw new GoPlusApiError(
      `GoPlus address scan returned unexpected code ${String(json.code ?? 'unknown')}${
        json.message ? `: ${json.message}` : ''
      }.`,
      json.code
    );
  }

  const payload: CachedPayload = {
    code: json.code,
    message: json.message,
    result: json.result,
  };
  addressScanCache.set(cacheKey, payload);
  return { data: payload, fromCache: false };
}

async function fetchTokenSecurityRaw(
  chainId: string,
  contractAddress: string,
  signal?: AbortSignal
): Promise<{ data: CachedPayload; fromCache: boolean }> {
  const normalized = contractAddress.toLowerCase();
  const cacheKey = `${chainId}:${normalized}`;
  const cached = tokenScanCache.get(cacheKey);
  if (cached) {
    return { data: cached, fromCache: true };
  }

  const url = `https://api.gopluslabs.io/api/v1/token_security/${encodeURIComponent(
    chainId
  )}?contract_addresses=${encodeURIComponent(normalized)}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (response.status === 429) {
    throw new GoPlusRateLimitError('GoPlus token scan HTTP 429 rate limit reached.', 4029);
  }
  if (!response.ok) {
    throw new GoPlusApiError(`GoPlus token scan failed (HTTP ${response.status}).`, response.status);
  }

  const json = (await response.json()) as GoPlusEnvelope<Record<string, GoPlusStringRecord>>;
  if (json.code === 4029) {
    throw new GoPlusRateLimitError(
      json.message || 'GoPlus token scan rate limit reached (code 4029).',
      4029
    );
  }
  if (json.code !== 1 || !json.result || typeof json.result !== 'object') {
    throw new GoPlusApiError(
      `GoPlus token scan returned unexpected code ${String(json.code ?? 'unknown')}${
        json.message ? `: ${json.message}` : ''
      }.`,
      json.code
    );
  }

  const contractRecord = json.result[normalized] ?? {};
  const payload: CachedPayload = {
    code: json.code,
    message: json.message,
    result: contractRecord,
  };
  tokenScanCache.set(cacheKey, payload);
  return { data: payload, fromCache: false };
}

function makeScanId(): string {
  return `gp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface RunGoPlusCheckParams {
  networkId: string;
  address: string;
  contractAddress?: string;
  /** Only allows dry-run mock RED fallback when scanning SAMPLE_RISKY_EVM_ADDRESS offline/throttled. */
  allowDryRunFallback?: boolean;
  signal?: AbortSignal;
}

export async function runGoPlusSecurityCheck({
  networkId,
  address,
  contractAddress,
  allowDryRunFallback = false,
  signal,
}: RunGoPlusCheckParams): Promise<GoPlusScanResult> {
  const checkedAtIso = new Date().toISOString();
  const trimmedAddress = address.trim();
  const normalizedContract =
    contractAddress && contractAddress !== '0' ? contractAddress.trim() : undefined;
  const chainId = resolveGoPlusChainId(networkId);

  // Honest non-EVM handling: never fake a green pass for Bitcoin or unsupported chains
  if (!chainId) {
    return {
      id: makeScanId(),
      checkedAtIso,
      networkId,
      chainId: null,
      address: trimmedAddress,
      contractAddress: normalizedContract,
      riskLevel: 'amber',
      status: 'unsupported_chain',
      summary: `Network "${networkId}" is not covered by GoPlus EVM security endpoints. Verify the address manually before signing.`,
      triggeredFlags: [],
      cautionNotes: ['Non-EVM / unsupported chain — GoPlus EVM address & token scans do not apply.'],
      fromCache: false,
      isMockFallback: false,
      rawCodes: {},
    };
  }

  try {
    const addrRes = await fetchAddressSecurityRaw(chainId, trimmedAddress, signal);
    const triggeredFlags: GoPlusTriggeredFlag[] = extractAddressRedFlags(addrRes.data.result);
    const cautionNotes: string[] = [];
    let allFromCache = addrRes.fromCache;
    let tokenCode: number | undefined;
    let unindexedContract = false;

    if (normalizedContract) {
      const tokenRes = await fetchTokenSecurityRaw(chainId, normalizedContract, signal);
      tokenCode = tokenRes.data.code;
      allFromCache = allFromCache && tokenRes.fromCache;

      if (Object.keys(tokenRes.data.result).length === 0) {
        unindexedContract = true;
        cautionNotes.push(
          `ERC-20 contract ${normalizedContract} is not indexed by GoPlus on chain ${chainId}.`
        );
      } else {
        const tokenFindings = extractTokenSecurityFindings(tokenRes.data.result);
        triggeredFlags.push(...tokenFindings.redFlags);
        cautionNotes.push(...tokenFindings.cautionNotes);
      }
    }

    if (triggeredFlags.length > 0) {
      return {
        id: makeScanId(),
        checkedAtIso,
        networkId,
        chainId,
        address: trimmedAddress,
        contractAddress: normalizedContract,
        riskLevel: 'red',
        status: 'flagged',
        summary: `BLOCKED: GoPlus detected ${triggeredFlags.length} high-risk security flag(s) on chain ${chainId}.`,
        triggeredFlags,
        cautionNotes,
        fromCache: allFromCache,
        isMockFallback: false,
        rawCodes: { addressCode: addrRes.data.code, tokenCode },
      };
    }

    if (unindexedContract || cautionNotes.length > 0) {
      return {
        id: makeScanId(),
        checkedAtIso,
        networkId,
        chainId,
        address: trimmedAddress,
        contractAddress: normalizedContract,
        riskLevel: 'amber',
        status: unindexedContract ? 'unindexed_contract' : 'clear',
        summary: unindexedContract
          ? 'Destination address has no malicious flags, but the ERC-20 token contract is unindexed on GoPlus.'
          : 'No malicious flags detected, with caution note(s) on the ERC-20 token contract.',
        triggeredFlags: [],
        cautionNotes,
        fromCache: allFromCache,
        isMockFallback: false,
        rawCodes: { addressCode: addrRes.data.code, tokenCode },
      };
    }

    return {
      id: makeScanId(),
      checkedAtIso,
      networkId,
      chainId,
      address: trimmedAddress,
      contractAddress: normalizedContract,
      riskLevel: 'green',
      status: 'clear',
      summary: normalizedContract
        ? `Clear: No malicious flags detected on address or ERC-20 contract (GoPlus chain ${chainId}).`
        : `Clear: No malicious address flags detected on GoPlus (chain ${chainId}).`,
      triggeredFlags: [],
      cautionNotes: [],
      fromCache: allFromCache,
      isMockFallback: false,
      rawCodes: { addressCode: addrRes.data.code, tokenCode },
    };
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }

    // Dry-run fallback ONLY for the sample risky demo address if GoPlus is throttled/unreachable
    if (
      allowDryRunFallback &&
      trimmedAddress.toLowerCase() === SAMPLE_RISKY_EVM_ADDRESS.toLowerCase()
    ) {
      return {
        id: makeScanId(),
        checkedAtIso,
        networkId,
        chainId,
        address: trimmedAddress,
        contractAddress: normalizedContract,
        riskLevel: 'red',
        status: 'flagged',
        summary:
          'BLOCKED (Dry-Run Fallback): Live GoPlus API unavailable; using known Ronin Bridge Exploiter risk profile.',
        triggeredFlags: [
          { scope: 'address', key: 'stealing_attack', label: 'Stealing Attack' },
          { scope: 'address', key: 'cybercrime', label: 'Cybercrime' },
          { scope: 'address', key: 'money_laundering', label: 'Money Laundering' },
          { scope: 'address', key: 'sanctioned', label: 'OFAC / Sanctioned Address' },
        ],
        cautionNotes: [
          `Fallback triggered because live GoPlus request failed: ${
            err instanceof Error ? err.message : 'Network error'
          }`,
        ],
        fromCache: false,
        isMockFallback: true,
        rawCodes: {
          addressCode: err instanceof GoPlusRateLimitError ? err.code : undefined,
        },
      };
    }

    if (err instanceof GoPlusRateLimitError) {
      return {
        id: makeScanId(),
        checkedAtIso,
        networkId,
        chainId,
        address: trimmedAddress,
        contractAddress: normalizedContract,
        riskLevel: 'amber',
        status: 'rate_limited',
        summary: 'GoPlus public rate limit reached (code 4029). Address remains unverified.',
        triggeredFlags: [],
        cautionNotes: [err.message],
        fromCache: false,
        isMockFallback: false,
        rawCodes: { addressCode: err.code },
      };
    }

    return {
      id: makeScanId(),
      checkedAtIso,
      networkId,
      chainId,
      address: trimmedAddress,
      contractAddress: normalizedContract,
      riskLevel: 'amber',
      status: 'api_error',
      summary: 'GoPlus Security check could not be completed. Address remains unverified.',
      triggeredFlags: [],
      cautionNotes: [err instanceof Error ? err.message : 'Unknown network or API error.'],
      fromCache: false,
      isMockFallback: false,
      rawCodes: { addressCode: err instanceof GoPlusApiError ? err.code : undefined },
    };
  }
}
