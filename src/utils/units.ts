/**
 * Decimal-safe formatting and conversion utilities for Tangem MCP minor-unit strings.
 * Handles fractional minor-unit strings (e.g. ChangeHero toAmount "52113.861")
 * without crashing BigInt.
 */

export function getTokenKey(networkId: string, contractAddress?: string | null): string {
  const normalized = contractAddress ? contractAddress.toLowerCase() : '0';
  return `${networkId}:${normalized}`;
}

export function getBalanceKey(networkId: string, walletAddress: string): string {
  return `${networkId}:${walletAddress}`;
}

/**
 * Converts a minor-unit decimal string (integer or fractional like "52113.861")
 * into a human-readable major-unit string divided by 10^decimals.
 */
export function minorToMajorString(
  rawMinor: string,
  decimals: number,
  maxDisplayDecimals = 8
): string {
  const trimmed = rawMinor.trim();
  if (!trimmed || !/^-?\d+(\.\d+)?$/.test(trimmed)) {
    return '0';
  }

  const negative = trimmed.startsWith('-');
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [intPartRaw, fracPartRaw = ''] = unsigned.split('.');

  const combinedDigits = `${intPartRaw}${fracPartRaw}`;
  const totalFracDigits = fracPartRaw.length + decimals;

  let majorInt: string;
  let majorFrac: string;

  if (totalFracDigits === 0) {
    majorInt = combinedDigits;
    majorFrac = '';
  } else if (combinedDigits.length <= totalFracDigits) {
    majorInt = '0';
    majorFrac = combinedDigits.padStart(totalFracDigits, '0');
  } else {
    const splitIndex = combinedDigits.length - totalFracDigits;
    majorInt = combinedDigits.slice(0, splitIndex);
    majorFrac = combinedDigits.slice(splitIndex);
  }

  // Strip leading zeros from integer part
  majorInt = majorInt.replace(/^0+(?=\d)/, '') || '0';

  // Truncate and strip trailing zeros from fractional part
  if (majorFrac.length > maxDisplayDecimals) {
    majorFrac = majorFrac.slice(0, maxDisplayDecimals);
  }
  majorFrac = majorFrac.replace(/0+$/, '');

  const sign = negative && (majorInt !== '0' || majorFrac.length > 0) ? '-' : '';
  return majorFrac ? `${sign}${majorInt}.${majorFrac}` : `${sign}${majorInt}`;
}

/**
 * Converts minor units to a JS number solely for sorting, spread comparison,
 * and optional CoinGecko USD display estimates — never for transaction payloads.
 */
export function minorToApproxNumber(rawMinor: string, decimals: number): number {
  const majorStr = minorToMajorString(rawMinor, decimals, Math.min(decimals, 12));
  const parsed = Number.parseFloat(majorStr);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Converts a human-readable amount string (e.g. "0.02") into a digits-only
 * minor-unit string suitable for express__exchange_quote / express__exchange_intent_create.
 * Returns null if invalid or exceeds allowed decimal precision.
 */
export function majorToMinorDigits(amountHuman: string, decimals: number): string | null {
  const trimmed = amountHuman.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    return null;
  }

  const [intPart, fracPart = ''] = trimmed.split('.');
  if (fracPart.length > decimals) {
    return null;
  }

  const paddedFrac = fracPart.padEnd(decimals, '0');
  const combined = `${intPart}${paddedFrac}`.replace(/^0+(?=\d)/, '');
  return combined || '0';
}

/**
 * Compares two non-negative decimal minor-unit strings (supports fractional minor units).
 * Returns -1 if a < b, 0 if a == b, 1 if a > b.
 */
export function compareDecimalStrings(a: string, b: string): -1 | 0 | 1 {
  const [aIntRaw, aFracRaw = ''] = a.trim().split('.');
  const [bIntRaw, bFracRaw = ''] = b.trim().split('.');

  const aInt = (aIntRaw || '0').replace(/^0+(?=\d)/, '');
  const bInt = (bIntRaw || '0').replace(/^0+(?=\d)/, '');

  if (aInt.length !== bInt.length) {
    return aInt.length > bInt.length ? 1 : -1;
  }
  if (aInt !== bInt) {
    return aInt > bInt ? 1 : -1;
  }

  const maxFrac = Math.max(aFracRaw.length, bFracRaw.length);
  const aFrac = aFracRaw.padEnd(maxFrac, '0');
  const bFrac = bFracRaw.padEnd(maxFrac, '0');

  if (aFrac === bFrac) return 0;
  return aFrac > bFrac ? 1 : -1;
}

export function truncateAddress(address: string, head = 8, tail = 6): string {
  if (address.length <= head + tail + 3) return address;
  return `${address.slice(0, head)}...${address.slice(-tail)}`;
}

export function formatDurationSeconds(seconds?: number): string {
  if (seconds === undefined || seconds === null || !Number.isFinite(seconds)) {
    return '—';
  }
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const rem = Math.round(seconds % 60);
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: amount >= 100 ? 2 : 2,
    maximumFractionDigits: amount < 1 && amount > 0 ? 4 : 2,
  }).format(amount);
}

export function describeAddressFormat(networkId: string, address: string): string {
  if (networkId === 'bitcoin') {
    if (address.startsWith('bc1q')) return 'Native SegWit (Bech32)';
    if (address.startsWith('bc1p')) return 'Taproot (Bech32m)';
    if (address.startsWith('3')) return 'SegWit P2SH';
    if (address.startsWith('1')) return 'Legacy (P2PKH)';
  }
  if (address.startsWith('0x') && address.length === 42) {
    return 'EVM Address';
  }
  return networkId;
}

export function isValidRecipientAddress(networkId: string, address: string): boolean {
  const trimmed = address.trim();
  if (!trimmed) return false;

  const evmNetworks = new Set([
    'ethereum',
    'polygon-pos',
    'arbitrum-one',
    'optimistic-ethereum',
    'base',
    'binance-smart-chain',
    'avalanche',
    'xdai',
    'fantom',
    'linea',
    'scroll',
  ]);

  if (evmNetworks.has(networkId)) {
    return /^0x[a-fA-F0-9]{40}$/.test(trimmed);
  }

  if (networkId === 'bitcoin') {
    // Legacy P2PKH (1...), P2SH (3...), or Bech32/Bech32m (bc1...)
    return (
      /^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(trimmed) ||
      /^bc1[ac-hj-np-z02-9]{25,87}$/i.test(trimmed)
    );
  }

  return trimmed.length >= 16;
}
