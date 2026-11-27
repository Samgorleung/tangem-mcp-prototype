import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  FlaskConical,
  History,
  Lock,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  ShieldQuestion,
  XCircle,
} from 'lucide-react';
import type {
  AutopilotCommand,
  BuilderPrefill,
  ExchangeIntentCreatePayload,
  ExpressRateType,
  PreparedIntentResult,
  SendTransactionRequestPayload,
  ToolTraceEntry,
  WalletToken,
  WorkspaceSnapshot,
} from '../types/tangem';
import {
  compareDecimalStrings,
  describeAddressFormat,
  getBalanceKey,
  getTokenKey,
  isValidRecipientAddress,
  majorToMinorDigits,
  minorToMajorString,
  truncateAddress,
} from '../utils/units';
import {
  resolveGoPlusChainId,
  runGoPlusSecurityCheck,
  SAMPLE_RISKY_EVM_ADDRESS,
  type GoPlusScanResult,
} from '../utils/goplus';
import { QrCodeCard } from './QrCodeCard';

interface SafeBuilderTabProps {
  snapshot: WorkspaceSnapshot;
  prefill: BuilderPrefill | null;
  onConsumePrefill: () => void;
  dryRunLocked?: boolean;
  autopilotCommand?: AutopilotCommand | null;
  autopilotActiveRunId?: number;
  onAutopilotStepSettled?: (runId: number, step: 4 | 5 | 6) => void;
  onLogTrace?: (entry: Omit<ToolTraceEntry, 'id' | 'timestampIso'>) => void;
}

interface ValidationItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  severity?: 'error' | 'warning';
}

function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const DEMO_RECIPIENT_BY_NETWORK: Record<string, string> = {
  ethereum: '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
  bitcoin: 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4',
};

export function SafeBuilderTab({
  snapshot,
  prefill,
  onConsumePrefill,
  dryRunLocked = false,
  autopilotCommand = null,
  autopilotActiveRunId = 0,
  onAutopilotStepSettled,
  onLogTrace,
}: SafeBuilderTabProps) {
  const tokens = snapshot.tokensResponse.tokens;

  // Dry-run mock toggle (ON by default for safe portfolio demos)
  const [dryRunMock, setDryRunMock] = useState(true);
  const [operationMode, setOperationMode] = useState<'send' | 'swap'>('send');

  // Shared / Send state
  const defaultFromToken =
    tokens.find((t) => t.symbol === 'ETH' && t.addresses.length > 0) ??
    tokens.find((t) => t.addresses.length > 0) ??
    tokens[0];
  const defaultToToken =
    tokens.find(
      (t) =>
        t.addresses.length > 0 &&
        getTokenKey(t.networkId, t.contractAddress) !==
          getTokenKey(defaultFromToken?.networkId ?? '', defaultFromToken?.contractAddress)
    ) ?? defaultFromToken;

  const [fromTokenKey, setFromTokenKey] = useState<string>(() =>
    defaultFromToken ? getTokenKey(defaultFromToken.networkId, defaultFromToken.contractAddress) : ''
  );
  const [fromAddress, setFromAddress] = useState<string>(
    () => defaultFromToken?.addresses[0] ?? ''
  );
  const [toAddress, setToAddress] = useState<string>('');
  const [amountHuman, setAmountHuman] = useState<string>('0.01');
  const [memo, setMemo] = useState<string>('');
  const [comment, setComment] = useState<string>('');

  // Swap-specific state
  const [toTokenKey, setToTokenKey] = useState<string>(() =>
    defaultToToken ? getTokenKey(defaultToToken.networkId, defaultToToken.contractAddress) : ''
  );
  const [payoutAddress, setPayoutAddress] = useState<string>(
    () => defaultToToken?.addresses[0] ?? ''
  );
  const [providerId, setProviderId] = useState<string>('changelly');
  const [rateType, setRateType] = useState<ExpressRateType>('fixed');
  const [fixedAmountSide, setFixedAmountSide] = useState<'from' | 'to'>('from');
  const [toExtraId, setToExtraId] = useState<string>('');

  // Mandatory explicit notification choice (never guessed)
  const [sendNotification, setSendNotification] = useState<boolean | null>(null);

  // Explicit confirmation checkboxes (auto-cleared on input change)
  const [confirmAddresses, setConfirmAddresses] = useState(false);
  const [confirmHardwareSign, setConfirmHardwareSign] = useState(false);
  const [confirmNoAutoRetry, setConfirmNoAutoRetry] = useState(false);

  // Live MCP response paste fields (when dryRunMock is OFF)
  const [liveIntentId, setLiveIntentId] = useState('');
  const [liveDeeplink, setLiveDeeplink] = useState('');

  // GoPlus Pre-Flight Risk Gate state
  const [riskLoading, setRiskLoading] = useState(false);
  const [latestRiskScan, setLatestRiskScan] = useState<GoPlusScanResult | null>(null);
  const [riskAuditLog, setRiskAuditLog] = useState<GoPlusScanResult[]>([]);
  const [overrideRiskWarning, setOverrideRiskWarning] = useState(false);
  const riskAbortRef = useRef<AbortController | null>(null);
  const skipNextResetRef = useRef(false);
  const lastAutopilotCmdKeyRef = useRef<string | null>(null);
  const activeRunIdRef = useRef(autopilotActiveRunId);
  const riskGateRef = useRef<HTMLDivElement | null>(null);
  const qrResultRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeRunIdRef.current = autopilotActiveRunId;
  }, [autopilotActiveRunId]);

  useEffect(() => {
    if (dryRunLocked && !dryRunMock) {
      setDryRunMock(true);
    }
  }, [dryRunLocked, dryRunMock]);

  // Output result
  const [preparedResult, setPreparedResult] = useState<PreparedIntentResult | null>(null);

  // Sync defaults if snapshot changes
  useEffect(() => {
    const validFrom = tokens.find(
      (t) => getTokenKey(t.networkId, t.contractAddress) === fromTokenKey
    );
    if (!validFrom && defaultFromToken) {
      setFromTokenKey(getTokenKey(defaultFromToken.networkId, defaultFromToken.contractAddress));
      setFromAddress(defaultFromToken.addresses[0] ?? '');
    } else if (validFrom && !validFrom.addresses.includes(fromAddress)) {
      setFromAddress(validFrom.addresses[0] ?? '');
    }

    const validTo = tokens.find(
      (t) => getTokenKey(t.networkId, t.contractAddress) === toTokenKey
    );
    if (!validTo && defaultToToken) {
      setToTokenKey(getTokenKey(defaultToToken.networkId, defaultToToken.contractAddress));
      setPayoutAddress(defaultToToken.addresses[0] ?? '');
    } else if (validTo && !validTo.addresses.includes(payoutAddress)) {
      setPayoutAddress(validTo.addresses[0] ?? '');
    }
  }, [snapshot, tokens, fromTokenKey, fromAddress, toTokenKey, payoutAddress, defaultFromToken, defaultToToken]);

  // Apply prefill from Tab 1 actions
  useEffect(() => {
    if (!prefill) return;
    setOperationMode(prefill.mode);
    if (prefill.fromTokenKey) setFromTokenKey(prefill.fromTokenKey);
    if (prefill.fromAddress) setFromAddress(prefill.fromAddress);
    if (prefill.toTokenKey) {
      setToTokenKey(prefill.toTokenKey);
      const target = tokens.find(
        (t) => getTokenKey(t.networkId, t.contractAddress) === prefill.toTokenKey
      );
      if (target?.addresses[0]) {
        // Prefer Native SegWit (bc1...) if available for Bitcoin payout
        const preferred =
          target.networkId === 'bitcoin'
            ? target.addresses.find((a) => a.startsWith('bc1')) ?? target.addresses[0]
            : target.addresses[0];
        setPayoutAddress(preferred);
      }
    }
    if (prefill.providerId) setProviderId(prefill.providerId);
    if (prefill.rateType) setRateType(prefill.rateType);
    if (prefill.amountHuman) setAmountHuman(prefill.amountHuman);
    setFixedAmountSide('from');
    setPreparedResult(null);
    setConfirmAddresses(false);
    setConfirmHardwareSign(false);
    setConfirmNoAutoRetry(false);
    onConsumePrefill();
  }, [prefill, tokens, onConsumePrefill]);

  // Reset confirmations whenever core inputs change
  useEffect(() => {
    if (skipNextResetRef.current) {
      skipNextResetRef.current = false;
      return;
    }
    setConfirmAddresses(false);
    setConfirmHardwareSign(false);
    setConfirmNoAutoRetry(false);
    setOverrideRiskWarning(false);
    setPreparedResult(null);
  }, [
    operationMode,
    fromTokenKey,
    fromAddress,
    toAddress,
    toTokenKey,
    payoutAddress,
    amountHuman,
    providerId,
    rateType,
    fixedAmountSide,
    memo,
    comment,
    toExtraId,
    sendNotification,
    dryRunMock,
  ]);

  useEffect(() => {
    return () => {
      riskAbortRef.current?.abort();
      lastAutopilotCmdKeyRef.current = null;
    };
  }, []);

  const selectedFromToken: WalletToken | undefined = useMemo(
    () => tokens.find((t) => getTokenKey(t.networkId, t.contractAddress) === fromTokenKey),
    [tokens, fromTokenKey]
  );

  const selectedToToken: WalletToken | undefined = useMemo(
    () => tokens.find((t) => getTokenKey(t.networkId, t.contractAddress) === toTokenKey),
    [tokens, toTokenKey]
  );

  const selectedFromBalance = useMemo(() => {
    if (!selectedFromToken || !fromAddress) return null;
    const resp = snapshot.balancesByAddress[getBalanceKey(selectedFromToken.networkId, fromAddress)];
    const entry = resp?.balances.find((b) =>
      selectedFromToken.contractAddress
        ? b.contractAddress?.toLowerCase() === selectedFromToken.contractAddress.toLowerCase()
        : b.contractAddress === null
    );
    return entry ?? null;
  }, [snapshot, selectedFromToken, fromAddress]);

  const matchingPair = useMemo(() => {
    if (!selectedFromToken || !selectedToToken) return undefined;
    const fromContract = (selectedFromToken.contractAddress ?? '0').toLowerCase();
    const toContract = (selectedToToken.contractAddress ?? '0').toLowerCase();
    return snapshot.pairsResponse.pairs.find(
      (p) =>
        p.from.network === selectedFromToken.networkId &&
        p.from.contractAddress.toLowerCase() === fromContract &&
        p.to.network === selectedToToken.networkId &&
        p.to.contractAddress.toLowerCase() === toContract
    );
  }, [snapshot.pairsResponse.pairs, selectedFromToken, selectedToToken]);

  const availableProviders = matchingPair?.providers ?? [];

  const activeProviderPair = availableProviders.find((p) => p.id === providerId);
  const availableRateTypes: ExpressRateType[] = activeProviderPair?.rateTypes ?? ['fixed', 'float'];

  // Keep provider & rateType synced to matching pair
  useEffect(() => {
    if (operationMode !== 'swap') return;
    if (availableProviders.length > 0 && !availableProviders.some((p) => p.id === providerId)) {
      const next = availableProviders[0];
      setProviderId(next.id);
      setRateType(next.rateTypes.includes('fixed') ? 'fixed' : next.rateTypes[0]);
    } else if (activeProviderPair && !activeProviderPair.rateTypes.includes(rateType)) {
      setRateType(activeProviderPair.rateTypes[0]);
    }
  }, [operationMode, availableProviders, activeProviderPair, providerId, rateType]);

  // Enforce float = fromAmount only
  useEffect(() => {
    if (rateType === 'float' && fixedAmountSide !== 'from') {
      setFixedAmountSide('from');
    }
  }, [rateType, fixedAmountSide]);

  const matchedQuoteRow = useMemo(() => {
    if (!selectedFromToken || !selectedToToken) return undefined;
    return snapshot.quoteRows.find(
      (q) =>
        q.providerId === providerId &&
        q.rateType === rateType &&
        q.fromAsset.network === selectedFromToken.networkId &&
        q.toAsset.network === selectedToToken.networkId
    );
  }, [snapshot.quoteRows, providerId, rateType, selectedFromToken, selectedToToken]);

  const activeAmountToken =
    operationMode === 'swap' && rateType === 'fixed' && fixedAmountSide === 'to'
      ? selectedToToken
      : selectedFromToken;

  const amountMinor = useMemo(() => {
    if (!activeAmountToken) return null;
    return majorToMinorDigits(amountHuman, activeAmountToken.decimals);
  }, [amountHuman, activeAmountToken]);

  const isChangellyFloatBug =
    operationMode === 'swap' && providerId === 'changelly' && rateType === 'float';

  // Build comprehensive live validation checklist
  const validations = useMemo<ValidationItem[]>(() => {
    const items: ValidationItem[] = [];

    // 1. Trusted wallet metadata
    if (!selectedFromToken) {
      items.push({
        id: 'meta',
        label: 'Trusted wallet metadata (wallets__get_tokens)',
        passed: false,
        detail: 'No source asset selected from wallets__get_tokens.',
      });
    } else if (operationMode === 'send' && !selectedFromToken.tokenId) {
      items.push({
        id: 'meta',
        label: 'Trusted tokenId present for send_transaction',
        passed: false,
        detail: `${selectedFromToken.symbol} is a custom token without tokenId — Tangem MCP blocks sending custom tokens.`,
      });
    } else {
      items.push({
        id: 'meta',
        label: 'Trusted wallet metadata (wallets__get_tokens)',
        passed: true,
        detail: `${selectedFromToken.symbol} on ${selectedFromToken.networkId} (decimals: ${selectedFromToken.decimals})`,
      });
    }

    // 2. Shared fromAddress
    const validFromAddr = Boolean(
      selectedFromToken && fromAddress && selectedFromToken.addresses.includes(fromAddress)
    );
    items.push({
      id: 'fromAddress',
      label: 'Shared source address verified',
      passed: validFromAddr,
      detail: validFromAddr
        ? `${truncateAddress(fromAddress, 8, 6)} (${describeAddressFormat(
            selectedFromToken!.networkId,
            fromAddress
          )})`
        : 'Selected asset has no shared address from the Tangem app.',
    });

    // 3. Recipient or Payout address
    if (operationMode === 'send') {
      const validTo = Boolean(
        selectedFromToken && isValidRecipientAddress(selectedFromToken.networkId, toAddress)
      );
      const isSelfSend =
        validTo && toAddress.trim().toLowerCase() === fromAddress.trim().toLowerCase();
      items.push({
        id: 'toAddress',
        label: 'Recipient address format valid',
        passed: validTo,
        detail: !toAddress.trim()
          ? 'Enter a destination address.'
          : !validTo
            ? `Address does not match expected ${selectedFromToken?.networkId ?? ''} format.`
            : isSelfSend
              ? 'Valid format (Note: destination matches your own source address).'
              : `${truncateAddress(toAddress.trim(), 10, 8)}`,
      });
    } else {
      const validPayout = Boolean(
        selectedToToken && payoutAddress && selectedToToken.addresses.includes(payoutAddress)
      );
      items.push({
        id: 'payoutAddress',
        label: 'Payout address from trusted wallet context',
        passed: validPayout,
        detail: validPayout
          ? `${truncateAddress(payoutAddress, 8, 6)} on ${selectedToToken!.networkId}`
          : 'Select a destination asset with a shared Tangem wallet address.',
      });
    }

    // 4. Amount format, precision, balance & quote bounds
    const positiveAmount = amountMinor !== null && compareDecimalStrings(amountMinor, '0') > 0;
    let amountPassed = positiveAmount;
    let amountDetail = '';

    if (!amountHuman.trim()) {
      amountDetail = 'Enter a positive amount.';
    } else if (amountMinor === null) {
      amountDetail = `Invalid number or exceeds ${activeAmountToken?.decimals ?? 0} decimal places.`;
    } else if (!positiveAmount) {
      amountDetail = 'Amount must be greater than zero.';
    } else {
      const checkingFromBalance =
        operationMode === 'send' || fixedAmountSide === 'from';
      if (checkingFromBalance) {
        if (!selectedFromBalance || selectedFromBalance.rawAmount === null) {
          amountPassed = false;
          amountDetail =
            'Source balance is unavailable (rawAmount is null or unqueried) — verify balance first.';
        } else if (compareDecimalStrings(amountMinor, selectedFromBalance.rawAmount) > 0) {
          amountPassed = false;
          amountDetail = `Exceeds available balance (${minorToMajorString(
            selectedFromBalance.rawAmount,
            selectedFromBalance.decimals,
            8
          )} ${selectedFromToken?.symbol ?? ''}).`;
        } else if (
          operationMode === 'swap' &&
          matchedQuoteRow?.status === 'ok' &&
          matchedQuoteRow.quote
        ) {
          const q = matchedQuoteRow.quote;
          if (compareDecimalStrings(amountMinor, q.minAmount) < 0) {
            amountPassed = false;
            amountDetail = `Below ${providerId} minimum (${minorToMajorString(
              q.minAmount,
              q.fromDecimals,
              6
            )} ${selectedFromToken?.symbol ?? ''}).`;
          } else if (q.maxAmount && compareDecimalStrings(amountMinor, q.maxAmount) > 0) {
            amountPassed = false;
            amountDetail = `Above ${providerId} maximum (${minorToMajorString(
              q.maxAmount,
              q.fromDecimals,
              2
            )} ${selectedFromToken?.symbol ?? ''}).`;
          } else {
            amountDetail = `${amountHuman} ${activeAmountToken?.symbol ?? ''} (minor: ${amountMinor}) within balance & quote limits.`;
          }
        } else {
          amountDetail = `${amountHuman} ${activeAmountToken?.symbol ?? ''} (minor: ${amountMinor}) within available balance.`;
        }
      } else {
        amountDetail = `Fixed receive target: ${amountHuman} ${activeAmountToken?.symbol ?? ''} (minor: ${amountMinor}).`;
      }
    }

    items.push({
      id: 'amount',
      label: 'Amount precision, balance & route bounds',
      passed: amountPassed,
      detail: amountDetail,
    });

    // 5. Swap route & beta quirk checks
    if (operationMode === 'swap') {
      const sameAsset =
        selectedFromToken &&
        selectedToToken &&
        getTokenKey(selectedFromToken.networkId, selectedFromToken.contractAddress) ===
          getTokenKey(selectedToToken.networkId, selectedToToken.contractAddress) &&
        !matchingPair;

      const routePassed = Boolean(matchingPair && activeProviderPair && !isChangellyFloatBug && !sameAsset);
      items.push({
        id: 'route',
        label: 'Valid Tangem Express route & single-side amount rule',
        passed: routePassed,
        detail: isChangellyFloatBug
          ? 'Blocked: Changelly float hits a Tangem MCP beta schema bug (expiredAt: null). Switch to fixed or another provider.'
          : !matchingPair
            ? 'No active route found in express__pairs for this pair.'
            : `${providerId} (${rateType}) · sends ${
                rateType === 'float' || fixedAmountSide === 'from' ? 'fromAmount only' : 'toAmount only'
              }.`,
      });
    } else {
      items.push({
        id: 'policy',
        label: 'Beta policy guardrail (standard transfer only)',
        passed: true,
        detail: 'Native/token transfer only — no arbitrary smart contract call, no UK Tangem Pay.',
      });
    }

    // 6. Explicit sendNotification choice
    items.push({
      id: 'notification',
      label: 'Explicit sendNotification preference selected',
      passed: sendNotification !== null,
      detail:
        sendNotification === null
          ? 'Required by Tangem MCP spec: choose Yes or No (never guessed).'
          : sendNotification
            ? 'sendNotification: true (Tangem app push enabled)'
            : 'sendNotification: false (QR / deeplink only)',
    });

    return items;
  }, [
    selectedFromToken,
    selectedToToken,
    operationMode,
    fromAddress,
    toAddress,
    payoutAddress,
    amountHuman,
    amountMinor,
    activeAmountToken,
    selectedFromBalance,
    fixedAmountSide,
    matchedQuoteRow,
    providerId,
    matchingPair,
    activeProviderPair,
    isChangellyFloatBug,
    rateType,
    sendNotification,
  ]);

  const scanTarget = useMemo(() => {
    if (operationMode === 'send') {
      return {
        networkId: selectedFromToken?.networkId ?? '',
        address: toAddress.trim(),
        contractAddress: selectedFromToken?.contractAddress,
      };
    }
    const targetNetwork = selectedToToken?.networkId ?? selectedFromToken?.networkId ?? '';
    const contractAddress =
      selectedToToken?.contractAddress ??
      (selectedFromToken?.networkId === targetNetwork
        ? selectedFromToken?.contractAddress
        : undefined);
    return {
      networkId: targetNetwork,
      address: payoutAddress.trim(),
      contractAddress,
    };
  }, [operationMode, selectedFromToken, selectedToToken, toAddress, payoutAddress]);

  const currentRiskResult = useMemo(() => {
    if (!latestRiskScan || !scanTarget.networkId || !scanTarget.address) return null;
    const sameNetwork = latestRiskScan.networkId === scanTarget.networkId;
    const sameAddress = latestRiskScan.address.toLowerCase() === scanTarget.address.toLowerCase();
    const sameContract =
      (latestRiskScan.contractAddress ?? '').toLowerCase() ===
      (scanTarget.contractAddress ?? '').toLowerCase();
    return sameNetwork && sameAddress && sameContract ? latestRiskScan : null;
  }, [latestRiskScan, scanTarget]);

  const isRiskRed = currentRiskResult?.riskLevel === 'red';
  const isRiskBlocked = Boolean(isRiskRed && !(dryRunMock && overrideRiskWarning));

  const executeGoPlusScan = async (
    target: {
      networkId: string;
      address: string;
      contractAddress?: string;
      allowDryRunFallback: boolean;
    },
    source: 'manual' | 'autopilot' = 'manual'
  ): Promise<GoPlusScanResult | null> => {
    if (!target.networkId || !target.address) return null;
    riskAbortRef.current?.abort();
    const controller = new AbortController();
    riskAbortRef.current = controller;
    setRiskLoading(true);
    setOverrideRiskWarning(false);

    try {
      const result = await runGoPlusSecurityCheck({
        networkId: target.networkId,
        address: target.address,
        contractAddress: target.contractAddress,
        allowDryRunFallback: target.allowDryRunFallback,
        signal: controller.signal,
      });
      setLatestRiskScan(result);
      setRiskAuditLog((prev) => [result, ...prev].slice(0, 12));

      onLogTrace?.({
        server: 'goplus',
        toolName: result.contractAddress
          ? 'goplus:address_security + token_security'
          : 'goplus:address_security',
        status:
          result.riskLevel === 'red'
            ? 'blocked'
            : result.riskLevel === 'green'
              ? 'clear'
              : 'caution',
        summary:
          result.riskLevel === 'red'
            ? `BLOCKED ${truncateAddress(result.address, 6, 4)} on ${result.networkId} (${result.triggeredFlags
                .map((f) => f.key)
                .join(', ')})${result.isMockFallback ? ' [fallback]' : ''}`
            : result.riskLevel === 'green'
              ? `CLEAR ${truncateAddress(result.address, 6, 4)} on ${result.networkId}${
                  result.fromCache ? ' (cached)' : ''
                }`
              : `${result.status.toUpperCase()} on ${result.networkId} (${truncateAddress(
                  result.address,
                  6,
                  4
                )})`,
        source,
      });

      return result;
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return null;
      return null;
    } finally {
      if (riskAbortRef.current === controller) {
        setRiskLoading(false);
      }
    }
  };

  // Declarative Autopilot execution for Steps 4, 5, and 6 (strictly locked to Dry-Run Mock Mode)
  useEffect(() => {
    if (!autopilotCommand) {
      lastAutopilotCmdKeyRef.current = null;
      return;
    }
    const cmdKey = `${autopilotCommand.runId}:${autopilotCommand.step}`;
    if (lastAutopilotCmdKeyRef.current === cmdKey) return;
    lastAutopilotCmdKeyRef.current = cmdKey;

    const { runId, step } = autopilotCommand;
    const ethToken =
      tokens.find(
        (t) =>
          t.networkId === 'ethereum' &&
          !t.contractAddress &&
          t.addresses.length > 0 &&
          Boolean(t.tokenId)
      ) ??
      tokens.find(
        (t) =>
          Boolean(resolveGoPlusChainId(t.networkId)) &&
          t.addresses.length > 0 &&
          Boolean(t.tokenId)
      );

    if (!ethToken) {
      onAutopilotStepSettled?.(runId, step);
      return;
    }

    const ethKey = getTokenKey(ethToken.networkId, ethToken.contractAddress);
    const ethFromAddr = ethToken.addresses[0] ?? '';
    const cleanAddr = DEMO_RECIPIENT_BY_NETWORK.ethereum;

    setDryRunMock(true);
    setOperationMode('send');
    setFromTokenKey(ethKey);
    setFromAddress(ethFromAddr);
    setAmountHuman('0.01');

    if (step === 4) {
      setToAddress(SAMPLE_RISKY_EVM_ADDRESS);
      window.setTimeout(() => {
        riskGateRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);

      void (async () => {
        const result = await executeGoPlusScan(
          {
            networkId: ethToken.networkId,
            address: SAMPLE_RISKY_EVM_ADDRESS,
            contractAddress: ethToken.contractAddress,
            allowDryRunFallback: true,
          },
          'autopilot'
        );
        if (result && activeRunIdRef.current === runId) {
          onAutopilotStepSettled?.(runId, 4);
        }
      })();
      return;
    }

    if (step === 5) {
      setToAddress(cleanAddr);
      window.setTimeout(() => {
        riskGateRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);

      void (async () => {
        const result = await executeGoPlusScan(
          {
            networkId: ethToken.networkId,
            address: cleanAddr,
            contractAddress: ethToken.contractAddress,
            allowDryRunFallback: false,
          },
          'autopilot'
        );
        if (result && activeRunIdRef.current === runId) {
          onAutopilotStepSettled?.(runId, 5);
        }
      })();
      return;
    }

    if (step === 6) {
      skipNextResetRef.current = true;
      setToAddress(cleanAddr);
      setSendNotification(false);
      setConfirmAddresses(true);
      setConfirmHardwareSign(true);
      setConfirmNoAutoRetry(true);
      setOverrideRiskWarning(false);

      const generatedId = createUuid();
      const deeplink = `tangem://intent?id=${generatedId}&source=transaction&type=send`;
      const payload: SendTransactionRequestPayload = {
        request: {
          networkId: ethToken.networkId,
          tokenId: ethToken.tokenId!,
          fromAddress: ethFromAddr,
          toAddress: cleanAddr,
          amount: '0.01',
          sendNotification: false,
          comment: 'Autopilot Dry-Run Demo',
        },
      };

      setPreparedResult({
        kind: 'send',
        mode: 'dry-run',
        intentId: generatedId,
        deeplink,
        createdAtIso: new Date().toISOString(),
        toolName: 'transactions__send_transaction',
        payload,
        summary: {
          title: `Send 0.01 ${ethToken.symbol} on ${ethToken.networkId}`,
          fromAddress: ethFromAddr,
          toAddress: cleanAddr,
          amountDisplay: `0.01 ${ethToken.symbol}`,
          networkDisplay: ethToken.networkId,
          sendNotification: false,
        },
      });

      onLogTrace?.({
        server: 'tangem',
        toolName: 'transactions__send_transaction',
        status: 'dry-run',
        summary: `Prepared DRY-RUN intent ${generatedId.slice(0, 8)}… (0.01 ${
          ethToken.symbol
        } → ${truncateAddress(cleanAddr, 6, 4)}) + 1:1 tangem:// QR`,
        source: 'autopilot',
      });

      window.setTimeout(() => {
        qrResultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 90);

      onAutopilotStepSettled?.(runId, 6);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autopilotCommand]);

  const handleRunRiskCheck = () => {
    void executeGoPlusScan({
      ...scanTarget,
      allowDryRunFallback: dryRunMock,
    });
  };

  const handleLoadSampleRiskyAddress = () => {
    const evmToken =
      tokens.find(
        (t) =>
          t.networkId === 'ethereum' &&
          !t.contractAddress &&
          t.addresses.length > 0 &&
          Boolean(t.tokenId)
      ) ??
      tokens.find(
        (t) =>
          Boolean(resolveGoPlusChainId(t.networkId)) &&
          t.addresses.length > 0 &&
          Boolean(t.tokenId)
      );

    setOperationMode('send');
    if (evmToken) {
      const tokenKey = getTokenKey(evmToken.networkId, evmToken.contractAddress);
      setFromTokenKey(tokenKey);
      setFromAddress(evmToken.addresses[0] ?? '');
    }
    setToAddress(SAMPLE_RISKY_EVM_ADDRESS);
    if (!amountHuman.trim() || amountHuman.trim() === '0') {
      setAmountHuman('0.01');
    }

    const targetNetworkId = evmToken?.networkId ?? 'ethereum';
    const targetContract = evmToken?.contractAddress;
    void executeGoPlusScan({
      networkId: targetNetworkId,
      address: SAMPLE_RISKY_EVM_ADDRESS,
      contractAddress: targetContract,
      allowDryRunFallback: true,
    });
  };

  const allValidationsPassed = validations.every((v) => v.passed);
  const allConfirmationsChecked = confirmAddresses && confirmHardwareSign && confirmNoAutoRetry;
  const canPrepare = allValidationsPassed && allConfirmationsChecked && !isRiskBlocked;

  const isMaxBalanceWarning = useMemo(() => {
    if (
      !selectedFromToken ||
      selectedFromToken.contractAddress ||
      !selectedFromBalance?.rawAmount ||
      !amountMinor
    ) {
      return false;
    }
    if (operationMode === 'swap' && fixedAmountSide === 'to') return false;
    return compareDecimalStrings(amountMinor, selectedFromBalance.rawAmount) === 0;
  }, [selectedFromToken, selectedFromBalance, amountMinor, operationMode, fixedAmountSide]);

  const handleSetPercent = (pct: number) => {
    if (!selectedFromToken || !selectedFromBalance?.rawAmount) return;
    if (operationMode === 'swap' && fixedAmountSide === 'to') return;
    try {
      const rawBig = BigInt(selectedFromBalance.rawAmount);
      const sliced = (rawBig * BigInt(pct)) / BigInt(100);
      setAmountHuman(minorToMajorString(sliced.toString(), selectedFromToken.decimals, 8));
    } catch {
      // Ignore non-integer edge
    }
  };

  const buildMcpPayload = (): SendTransactionRequestPayload | ExchangeIntentCreatePayload => {
    if (operationMode === 'send' && selectedFromToken) {
      const payload: SendTransactionRequestPayload = {
        request: {
          networkId: selectedFromToken.networkId,
          tokenId: selectedFromToken.tokenId!,
          fromAddress,
          toAddress: toAddress.trim(),
          amount: amountHuman.trim(),
          sendNotification: Boolean(sendNotification),
        },
      };
      if (memo.trim()) payload.request.memo = memo.trim();
      if (comment.trim()) payload.request.comment = comment.trim();
      return payload;
    }

    const fromAsset = {
      network: selectedFromToken!.networkId,
      contractAddress: selectedFromToken!.contractAddress ?? '0',
      decimals: selectedFromToken!.decimals,
    };
    const toAsset = {
      network: selectedToToken!.networkId,
      contractAddress: selectedToToken!.contractAddress ?? '0',
      decimals: selectedToToken!.decimals,
    };

    const swapPayload: ExchangeIntentCreatePayload = {
      fromAsset,
      toAsset,
      fromAddress,
      payoutAddress,
      provider: providerId,
      rateType,
      sendNotification: Boolean(sendNotification),
    };

    if (rateType === 'float' || fixedAmountSide === 'from') {
      swapPayload.fromAmount = amountMinor!;
    } else {
      swapPayload.toAmount = amountMinor!;
    }
    if (toExtraId.trim()) {
      swapPayload.toExtraId = toExtraId.trim();
    }
    return swapPayload;
  };

  const handlePrepare = () => {
    if (!canPrepare || !selectedFromToken) return;

    const payload = buildMcpPayload();
    const isSend = operationMode === 'send';
    const generatedId = createUuid();

    const intentId = dryRunMock
      ? generatedId
      : liveIntentId.trim() || `pending-mcp-response-${generatedId.slice(0, 8)}`;

    const deeplink = dryRunMock
      ? isSend
        ? `tangem://intent?id=${intentId}&source=transaction&type=send`
        : `tangem://intent?id=${intentId}&source=exchange&type=swap`
      : liveDeeplink.trim() ||
        (isSend
          ? `tangem://intent?id=${intentId}&source=transaction&type=send`
          : `tangem://intent?id=${intentId}&source=exchange&type=swap`);

    setPreparedResult({
      kind: operationMode,
      mode: dryRunMock ? 'dry-run' : 'live-handoff',
      intentId,
      deeplink,
      createdAtIso: new Date().toISOString(),
      toolName: isSend ? 'transactions__send_transaction' : 'express__exchange_intent_create',
      payload,
      summary: {
        title: isSend
          ? `Send ${amountHuman.trim()} ${selectedFromToken.symbol} on ${selectedFromToken.networkId}`
          : `Swap ${
              rateType === 'float' || fixedAmountSide === 'from'
                ? `${amountHuman.trim()} ${selectedFromToken.symbol} → ${selectedToToken?.symbol ?? ''}`
                : `${selectedFromToken.symbol} → ${amountHuman.trim()} ${selectedToToken?.symbol ?? ''}`
            }`,
        fromAddress,
        toAddress: isSend ? toAddress.trim() : payoutAddress,
        amountDisplay: `${amountHuman.trim()} ${activeAmountToken?.symbol ?? ''}`,
        networkDisplay: isSend
          ? selectedFromToken.networkId
          : `${selectedFromToken.networkId} → ${selectedToToken?.networkId ?? ''}`,
        providerDisplay: isSend ? undefined : `${providerId} (${rateType})`,
        sendNotification: Boolean(sendNotification),
      },
    });

    onLogTrace?.({
      server: 'tangem',
      toolName: isSend ? 'transactions__send_transaction' : 'express__exchange_intent_create',
      status: dryRunMock ? 'dry-run' : 'ok',
      summary: `${dryRunMock ? 'DRY-RUN' : 'LIVE HANDOFF'} ${
        isSend ? 'send' : `swap via ${providerId}`
      } (${amountHuman.trim()} ${activeAmountToken?.symbol ?? ''}) · intent ${intentId.slice(
        0,
        8
      )}…`,
      source: 'manual',
    });
  };

  return (
    <div className="tab-stack">
      {/* Top Control Bar: Mode Switch + Dry-Run Mock Toggle */}
      <section className="card builder-toolbar">
        <div className="segmented-lg" role="tablist" aria-label="Builder operation">
          <button
            type="button"
            className={operationMode === 'send' ? 'active' : ''}
            onClick={() => setOperationMode('send')}
          >
            <Send size={15} />
            Safe Send
            <span className="pill pill-slate">send_transaction</span>
          </button>
          <button
            type="button"
            className={operationMode === 'swap' ? 'active' : ''}
            onClick={() => setOperationMode('swap')}
          >
            <ArrowUpDown size={15} />
            Safe Swap
            <span className="pill pill-slate">exchange_intent_create</span>
          </button>
        </div>

        <label
          className={`dry-run-box ${dryRunMock ? 'dry-run-on' : 'dry-run-off'} ${
            dryRunLocked ? 'dry-run-locked' : ''
          }`}
        >
          <input
            type="checkbox"
            checked={dryRunMock}
            disabled={dryRunLocked}
            onChange={(e) => {
              if (!dryRunLocked) setDryRunMock(e.target.checked);
            }}
          />
          <span className="toggle-switch" />
          <div className="toggle-text">
            <strong>
              <FlaskConical size={14} /> Dry-Run Mock Mode: {dryRunMock ? 'ON' : 'OFF'}
              {dryRunLocked && <span className="pill pill-blue">Autopilot Lock</span>}
            </strong>
            <small>
              {dryRunLocked
                ? 'Locked to Dry-Run Mock while Autopilot Demo is active (zero live writes)'
                : dryRunMock
                  ? 'Portfolio demo mode — generates mock intentId, deeplink & QR locally'
                  : 'Live MCP handoff — exports validated payload & renders QR from pasted response'}
            </small>
          </div>
        </label>
      </section>

      <div className="builder-grid">
        {/* Left Column: Validated Form */}
        <section className="card">
          <div className="section-header-compact">
            <h2>
              {operationMode === 'send'
                ? '1. Configure Safe Send Request'
                : '1. Configure Safe Swap Intent'}
            </h2>
            <p className="muted-sm">
              All asset IDs, decimals, and wallet addresses are locked to{' '}
              <code>wallets__get_tokens</code>.
            </p>
          </div>

          <div className="form-stack">
            {/* Source Asset */}
            <div className="form-field">
              <label htmlFor="from-asset">
                {operationMode === 'send' ? 'Asset to Send' : 'Source Asset (fromAsset)'}
              </label>
              <select
                id="from-asset"
                value={fromTokenKey}
                onChange={(e) => {
                  const key = e.target.value;
                  setFromTokenKey(key);
                  const found = tokens.find(
                    (t) => getTokenKey(t.networkId, t.contractAddress) === key
                  );
                  setFromAddress(found?.addresses[0] ?? '');
                }}
              >
                {tokens.map((token) => {
                  const key = getTokenKey(token.networkId, token.contractAddress);
                  return (
                    <option key={key} value={key}>
                      {token.symbol} — {token.name} ({token.networkId})
                      {!token.tokenId ? ' [Custom: No tokenId]' : ''}
                      {token.addresses.length === 0 ? ' [Unshared]' : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Source Address */}
            <div className="form-field">
              <label htmlFor="from-address">
                Source Wallet Address (<code>fromAddress</code>)
              </label>
              {selectedFromToken && selectedFromToken.addresses.length > 0 ? (
                <select
                  id="from-address"
                  value={fromAddress}
                  onChange={(e) => setFromAddress(e.target.value)}
                >
                  {selectedFromToken.addresses.map((addr) => {
                    const bResp =
                      snapshot.balancesByAddress[getBalanceKey(selectedFromToken.networkId, addr)];
                    const bEntry = bResp?.balances.find((b) =>
                      selectedFromToken.contractAddress
                        ? b.contractAddress?.toLowerCase() ===
                          selectedFromToken.contractAddress.toLowerCase()
                        : b.contractAddress === null
                    );
                    const balLabel =
                      bEntry?.rawAmount != null
                        ? `${minorToMajorString(bEntry.rawAmount, bEntry.decimals, 6)} ${
                            selectedFromToken.symbol
                          }`
                        : 'Balance N/A';
                    return (
                      <option key={addr} value={addr}>
                        {truncateAddress(addr, 10, 8)} ·{' '}
                        {describeAddressFormat(selectedFromToken.networkId, addr)} · {balLabel}
                      </option>
                    );
                  })}
                </select>
              ) : (
                <div className="field-error-box">
                  No shared addresses available for this asset. Enable address sharing in Tangem.
                </div>
              )}
            </div>

            {/* Send-Specific: Recipient Address */}
            {operationMode === 'send' ? (
              <div className="form-field">
                <div className="label-row">
                  <label htmlFor="to-address">
                    Recipient Address (<code>toAddress</code>)
                  </label>
                  {dryRunMock && selectedFromToken && (
                    <div className="inline-link-group">
                      {DEMO_RECIPIENT_BY_NETWORK[selectedFromToken.networkId] && (
                        <button
                          type="button"
                          className="btn-link"
                          onClick={() =>
                            setToAddress(DEMO_RECIPIENT_BY_NETWORK[selectedFromToken.networkId])
                          }
                        >
                          Fill clean sample
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-link btn-link-danger"
                        onClick={handleLoadSampleRiskyAddress}
                      >
                        Load sample risky
                      </button>
                    </div>
                  )}
                </div>
                <input
                  id="to-address"
                  type="text"
                  className="mono"
                  placeholder={
                    selectedFromToken?.networkId === 'bitcoin'
                      ? 'bc1q... or 1... or 3...'
                      : '0x...'
                  }
                  value={toAddress}
                  onChange={(e) => setToAddress(e.target.value)}
                />
              </div>
            ) : (
              <>
                {/* Swap-Specific: Destination Asset & Payout Address */}
                <div className="form-row-2">
                  <div className="form-field">
                    <label htmlFor="to-asset">
                      Destination Asset (<code>toAsset</code>)
                    </label>
                    <select
                      id="to-asset"
                      value={toTokenKey}
                      onChange={(e) => {
                        const key = e.target.value;
                        setToTokenKey(key);
                        const found = tokens.find(
                          (t) => getTokenKey(t.networkId, t.contractAddress) === key
                        );
                        if (found) {
                          const preferred =
                            found.networkId === 'bitcoin'
                              ? found.addresses.find((a) => a.startsWith('bc1')) ??
                                found.addresses[0] ??
                                ''
                              : found.addresses[0] ?? '';
                          setPayoutAddress(preferred);
                        }
                      }}
                    >
                      {tokens.map((token) => {
                        const key = getTokenKey(token.networkId, token.contractAddress);
                        return (
                          <option key={key} value={key}>
                            {token.symbol} — {token.name} ({token.networkId})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="form-field">
                    <label htmlFor="payout-address">
                      Payout Address (<code>payoutAddress</code>)
                    </label>
                    {selectedToToken && selectedToToken.addresses.length > 0 ? (
                      <select
                        id="payout-address"
                        value={payoutAddress}
                        onChange={(e) => setPayoutAddress(e.target.value)}
                      >
                        {selectedToToken.addresses.map((addr) => (
                          <option key={addr} value={addr}>
                            {truncateAddress(addr, 10, 8)} ·{' '}
                            {describeAddressFormat(selectedToToken.networkId, addr)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="field-error-box">No shared payout address.</div>
                    )}
                  </div>
                </div>

                {/* Provider & Rate Type */}
                <div className="form-row-2">
                  <div className="form-field">
                    <label htmlFor="provider-id">Express Provider</label>
                    <select
                      id="provider-id"
                      value={providerId}
                      onChange={(e) => setProviderId(e.target.value)}
                      disabled={availableProviders.length === 0}
                    >
                      {availableProviders.length === 0 ? (
                        <option value="">No route in express__pairs</option>
                      ) : (
                        availableProviders.map((p) => {
                          const meta = snapshot.providers.find((m) => m.id === p.id);
                          return (
                            <option key={p.id} value={p.id}>
                              {meta ? `${meta.name} (${meta.type})` : p.id} — [
                              {p.rateTypes.join(', ')}]
                            </option>
                          );
                        })
                      )}
                    </select>
                  </div>

                  <div className="form-field">
                    <label htmlFor="rate-type">Rate Type</label>
                    <select
                      id="rate-type"
                      value={rateType}
                      onChange={(e) => setRateType(e.target.value as ExpressRateType)}
                      disabled={availableRateTypes.length === 0}
                    >
                      {availableRateTypes.map((rt) => (
                        <option key={rt} value={rt}>
                          {rt}
                          {providerId === 'changelly' && rt === 'float'
                            ? ' (Beta bug: expiredAt null)'
                            : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Fixed Rate Single-Side Amount Selector */}
                {rateType === 'fixed' && (
                  <div className="form-field">
                    <label>Fixed Quote Amount Side (XOR — never send both)</label>
                    <div className="radio-row">
                      <label className="radio-chip">
                        <input
                          type="radio"
                          name="fixed-side"
                          checked={fixedAmountSide === 'from'}
                          onChange={() => setFixedAmountSide('from')}
                        />
                        <span>
                          Specify <code>fromAmount</code> ({selectedFromToken?.symbol})
                        </span>
                      </label>
                      <label className="radio-chip">
                        <input
                          type="radio"
                          name="fixed-side"
                          checked={fixedAmountSide === 'to'}
                          onChange={() => setFixedAmountSide('to')}
                        />
                        <span>
                          Specify <code>toAmount</code> ({selectedToToken?.symbol})
                        </span>
                      </label>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Amount */}
            <div className="form-field">
              <div className="label-row">
                <label htmlFor="amount-input">
                  Amount ({activeAmountToken?.symbol ?? ''})
                </label>
                {selectedFromBalance?.rawAmount &&
                  (operationMode === 'send' || fixedAmountSide === 'from') && (
                    <div className="pct-chips">
                      {[25, 50, 80].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          className="chip-btn"
                          onClick={() => handleSetPercent(pct)}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  )}
              </div>
              <input
                id="amount-input"
                type="text"
                inputMode="decimal"
                className="mono"
                placeholder="0.02"
                value={amountHuman}
                onChange={(e) => setAmountHuman(e.target.value)}
              />
              <div className="field-hint-row">
                <span className="muted-xs mono">
                  Minor units: {amountMinor ?? 'invalid'}
                  {selectedFromBalance?.rawAmount != null &&
                    (operationMode === 'send' || fixedAmountSide === 'from') &&
                    selectedFromToken && (
                      <>
                        {' '}
                        · Available:{' '}
                        {minorToMajorString(
                          selectedFromBalance.rawAmount,
                          selectedFromBalance.decimals,
                          8
                        )}{' '}
                        {selectedFromToken.symbol}
                      </>
                    )}
                </span>
              </div>
              {isMaxBalanceWarning && (
                <div className="inline-warning">
                  <AlertTriangle size={13} />
                  <span>
                    Sending 100% of a native coin leaves no reserve for network gas/miner fees.
                  </span>
                </div>
              )}
            </div>

            {/* Optional Fields */}
            {operationMode === 'send' ? (
              <div className="form-row-2">
                <div className="form-field">
                  <label htmlFor="memo-input">Memo / Tag (optional)</label>
                  <input
                    id="memo-input"
                    type="text"
                    placeholder="Omit if recipient requires none"
                    value={memo}
                    onChange={(e) => setMemo(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="comment-input">Note / Comment (optional)</label>
                  <input
                    id="comment-input"
                    type="text"
                    placeholder="Stored with Tangem request"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                  />
                </div>
              </div>
            ) : (
              <div className="form-field">
                <label htmlFor="extra-id-input">Destination Extra ID / Memo (optional)</label>
                <input
                  id="extra-id-input"
                  type="text"
                  placeholder="Only when destination network requires memo/tag"
                  value={toExtraId}
                  onChange={(e) => setToExtraId(e.target.value)}
                />
              </div>
            )}

            {/* Required Explicit sendNotification Choice */}
            <div className="form-field notification-box">
              <label>
                Tangem App Push Notification (<code>sendNotification</code>) — Required Choice
              </label>
              <p className="muted-xs">
                Tangem MCP requires asking explicitly rather than guessing whether to notify your
                phone.
              </p>
              <div className="radio-row">
                <label
                  className={`radio-chip ${sendNotification === true ? 'radio-selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="send-notification"
                    checked={sendNotification === true}
                    onChange={() => setSendNotification(true)}
                  />
                  <span>Yes — Send push notification to Tangem app</span>
                </label>
                <label
                  className={`radio-chip ${sendNotification === false ? 'radio-selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="send-notification"
                    checked={sendNotification === false}
                    onChange={() => setSendNotification(false)}
                  />
                  <span>No — Deeplink &amp; QR code only</span>
                </label>
              </div>
            </div>

            {/* Live Handoff optional paste inputs */}
            {!dryRunMock && (
              <div className="live-handoff-box">
                <div className="live-handoff-title">
                  Optional: Paste Live MCP Output to Render Scannable QR
                </div>
                <p className="muted-xs">
                  After executing the generated MCP JSON in your host client, paste the returned{' '}
                  <code>intentId</code> and <code>tangem://</code> deeplink here to generate the
                  scannable QR code.
                </p>
                <div className="form-row-2">
                  <div className="form-field">
                    <label htmlFor="live-intent-id">Live intentId (UUID)</label>
                    <input
                      id="live-intent-id"
                      type="text"
                      className="mono"
                      placeholder="Paste intentId from MCP response"
                      value={liveIntentId}
                      onChange={(e) => setLiveIntentId(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="live-deeplink">Live tangem:// Deeplink</label>
                    <input
                      id="live-deeplink"
                      type="text"
                      className="mono"
                      placeholder="tangem://intent?id=<uuid>&source=transaction&type=send"
                      value={liveDeeplink}
                      onChange={(e) => setLiveDeeplink(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right Column: Risk Gate + Validation + Confirmation Checklist + Output */}
        <div className="builder-right-col">
          <section className="card">
            <div className="section-header-compact">
              <h2>2. Pre-Flight Risk Gate &amp; Confirmation</h2>
              <p className="muted-sm">
                Screen the destination address{scanTarget.contractAddress ? ' and ERC-20 contract' : ''}{' '}
                via GoPlus Security, then verify all automated checks and confirmations.
              </p>
            </div>

            {/* GoPlus Security Pre-Flight Risk Gate Panel */}
            <div
              ref={riskGateRef}
              className={`risk-gate-panel ${
                currentRiskResult
                  ? `risk-gate-${currentRiskResult.riskLevel}`
                  : 'risk-gate-idle'
              } ${
                autopilotCommand && (autopilotCommand.step === 4 || autopilotCommand.step === 5)
                  ? 'autopilot-highlight'
                  : ''
              }`}
            >
              <div className="risk-gate-header">
                <div className="risk-gate-title-group">
                  <div className="risk-gate-heading">
                    {currentRiskResult?.riskLevel === 'red' ? (
                      <ShieldBan size={17} className="risk-icon-red" />
                    ) : currentRiskResult?.riskLevel === 'green' ? (
                      <ShieldCheck size={17} className="risk-icon-green" />
                    ) : currentRiskResult?.riskLevel === 'amber' ? (
                      <ShieldAlert size={17} className="risk-icon-amber" />
                    ) : (
                      <ShieldQuestion size={17} className="risk-icon-idle" />
                    )}
                    <strong>GoPlus Security Pre-Flight Risk Gate</strong>
                  </div>
                  <span className="muted-xs">
                    Free public REST API · Session-cached ·{' '}
                    {scanTarget.networkId
                      ? resolveGoPlusChainId(scanTarget.networkId)
                        ? `EVM chain_id=${resolveGoPlusChainId(scanTarget.networkId)}`
                        : `${scanTarget.networkId} (Non-EVM)`
                      : 'Select asset'}
                  </span>
                </div>

                {currentRiskResult ? (
                  <span
                    className={`pill ${
                      currentRiskResult.riskLevel === 'green'
                        ? 'pill-emerald'
                        : currentRiskResult.riskLevel === 'red'
                          ? 'pill-red'
                          : 'pill-amber'
                    }`}
                  >
                    {currentRiskResult.riskLevel === 'green'
                      ? 'GREEN · Clear'
                      : currentRiskResult.riskLevel === 'red'
                        ? 'RED · Blocked'
                        : 'AMBER · Caution / Unverified'}
                  </span>
                ) : (
                  <span className="pill pill-slate">Not Scanned</span>
                )}
              </div>

              <div className="risk-gate-actions">
                <button
                  type="button"
                  className="btn btn-primary-soft btn-sm"
                  disabled={
                    riskLoading ||
                    !scanTarget.networkId ||
                    !scanTarget.address ||
                    (operationMode === 'send' &&
                      !isValidRecipientAddress(scanTarget.networkId, scanTarget.address))
                  }
                  onClick={handleRunRiskCheck}
                >
                  <RefreshCw size={14} className={riskLoading ? 'spin' : ''} />
                  {riskLoading ? 'Scanning GoPlus…' : 'Run GoPlus Security Check'}
                </button>

                {dryRunMock && (
                  <button
                    type="button"
                    className="btn btn-danger-soft btn-sm"
                    disabled={riskLoading}
                    onClick={handleLoadSampleRiskyAddress}
                    title="Loads the public Ronin Bridge Exploiter address on Ethereum and runs GoPlus immediately to demo a RED block"
                  >
                    <ShieldAlert size={14} />
                    Load Sample Risky Address
                  </button>
                )}
              </div>

              {currentRiskResult && (
                <div className="risk-result-body">
                  <div className="risk-summary-text">{currentRiskResult.summary}</div>
                  <div className="risk-meta-row mono-xs">
                    <span>Target: {truncateAddress(currentRiskResult.address, 10, 8)}</span>
                    {currentRiskResult.contractAddress && (
                      <span>
                        ERC-20: {truncateAddress(currentRiskResult.contractAddress, 8, 6)}
                      </span>
                    )}
                    <span>Status: {currentRiskResult.status}</span>
                    {currentRiskResult.fromCache && (
                      <span className="pill pill-slate">Session Cached</span>
                    )}
                    {currentRiskResult.isMockFallback && (
                      <span className="pill pill-amber">Dry-Run Fallback</span>
                    )}
                  </div>

                  {currentRiskResult.triggeredFlags.length > 0 && (
                    <div className="risk-flag-chips">
                      {currentRiskResult.triggeredFlags.map((flag) => (
                        <span
                          key={`${flag.scope}-${flag.key}`}
                          className="pill pill-red mono-xs"
                          title={`${flag.scope}: ${flag.key} = "1"`}
                        >
                          {flag.scope === 'token' ? 'Token: ' : ''}
                          {flag.label} ({flag.key})
                        </span>
                      ))}
                    </div>
                  )}

                  {currentRiskResult.cautionNotes.length > 0 && (
                    <ul className="risk-caution-list">
                      {currentRiskResult.cautionNotes.map((note, idx) => (
                        <li key={idx}>{note}</li>
                      ))}
                    </ul>
                  )}

                  {isRiskRed && (
                    <div className="risk-block-notice">
                      {dryRunMock ? (
                        <label className="checkbox-row risk-override-row">
                          <input
                            type="checkbox"
                            checked={overrideRiskWarning}
                            onChange={(e) => setOverrideRiskWarning(e.target.checked)}
                          />
                          <span>
                            <strong>Override Warning (Dry-Run Demo Only):</strong> Acknowledge the
                            RED GoPlus block to test dry-run intent output anyway. Live MCP Handoff
                            always hard-blocks RED flags.
                          </span>
                        </label>
                      ) : (
                        <div className="risk-hard-block">
                          <ShieldBan size={15} />
                          <span>
                            <strong>Hard Block Active:</strong> Live MCP Handoff cannot proceed
                            while GoPlus reports RED malicious flags. Change the destination
                            address or token contract.
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Compact Pre-Flight Audit Log */}
              {riskAuditLog.length > 0 && (
                <div className="audit-log-box">
                  <div className="audit-log-header">
                    <span className="audit-log-title">
                      <History size={13} />
                      Pre-Flight Audit Log ({riskAuditLog.length})
                    </span>
                    <button
                      type="button"
                      className="btn-link"
                      onClick={() => setRiskAuditLog([])}
                    >
                      Clear
                    </button>
                  </div>
                  <ul className="audit-log-list">
                    {riskAuditLog.map((entry) => (
                      <li key={entry.id} className="audit-log-row">
                        <span className="mono-xs muted-xs">
                          {entry.checkedAtIso.slice(11, 19)}Z
                        </span>
                        <span
                          className={`pill ${
                            entry.riskLevel === 'green'
                              ? 'pill-emerald'
                              : entry.riskLevel === 'red'
                                ? 'pill-red'
                                : 'pill-amber'
                          }`}
                        >
                          {entry.riskLevel.toUpperCase()}
                        </span>
                        <span className="mono-xs audit-target">
                          {entry.networkId}:{truncateAddress(entry.address, 6, 4)}
                          {entry.contractAddress
                            ? ` + ${truncateAddress(entry.contractAddress, 6, 4)}`
                            : ''}
                        </span>
                        <span className="muted-xs audit-detail">
                          {entry.triggeredFlags.length > 0
                            ? entry.triggeredFlags.map((f) => f.key).join(', ')
                            : entry.status}
                          {entry.fromCache ? ' (cached)' : ''}
                          {entry.isMockFallback ? ' (fallback)' : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <ul className="validation-list">
              {validations.map((item) => (
                <li
                  key={item.id}
                  className={`validation-item ${item.passed ? 'val-pass' : 'val-fail'}`}
                >
                  {item.passed ? (
                    <CheckCircle2 size={17} className="val-icon-pass" />
                  ) : (
                    <XCircle size={17} className="val-icon-fail" />
                  )}
                  <div>
                    <div className="val-title">{item.label}</div>
                    <div className="val-detail">{item.detail}</div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="confirmation-block">
              <div className="confirmation-heading">
                <ShieldCheck size={16} />
                <span>Explicit User Confirmation Checklist</span>
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={confirmAddresses}
                  onChange={(e) => setConfirmAddresses(e.target.checked)}
                />
                <span>
                  I verified the exact network, source address, recipient/payout address, and
                  amount.
                </span>
              </label>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={confirmHardwareSign}
                  onChange={(e) => setConfirmHardwareSign(e.target.checked)}
                />
                <span>
                  I understand Tangem MCP prepares an unsigned intent only — funds move only after I
                  tap &amp; sign with my Tangem hardware card.
                </span>
              </label>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={confirmNoAutoRetry}
                  onChange={(e) => setConfirmNoAutoRetry(e.target.checked)}
                />
                <span>
                  I confirmed my <code>sendNotification</code> choice and understand each live write
                  call creates a new intent (do not auto-retry on timeout/error).
                </span>
              </label>

              <button
                type="button"
                className={`btn btn-block ${isRiskBlocked ? 'btn-danger-blocked' : 'btn-primary'}`}
                disabled={!canPrepare}
                onClick={handlePrepare}
              >
                {isRiskBlocked ? (
                  <>
                    <ShieldBan size={15} />
                    Blocked by GoPlus Risk Gate (RED Flag)
                  </>
                ) : (
                  <>
                    <Lock size={15} />
                    {dryRunMock
                      ? `Generate Dry-Run ${operationMode === 'send' ? 'Send' : 'Swap'} Intent & QR`
                      : `Prepare Validated Live MCP ${
                          operationMode === 'send' ? 'Send' : 'Swap'
                        } Payload & QR`}
                  </>
                )}
              </button>
            </div>
          </section>

          {preparedResult && (
            <div
              ref={qrResultRef}
              className={autopilotCommand?.step === 6 ? 'autopilot-highlight-wrap' : ''}
            >
              <QrCodeCard result={preparedResult} onReset={() => setPreparedResult(null)} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
