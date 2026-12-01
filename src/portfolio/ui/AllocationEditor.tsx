import { animate } from 'animejs';
import { useAnimeScope } from '../../components/motion/useAnimeScope';
import { createProductSpring, MOTION_DURATION } from '../../components/motion/tokens';
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { Button } from '../../components/common/Button';
import { Surface } from '../../components/common/Surface';
import { useMoneyInputGuard } from '../../components/common/useMoneyInputGuard';
import { formatWonInput, parseWonInput } from '../../core/domain/moneyInput';
import type { PortfolioAction } from '../application/portfolioReducer';
import { materializeAllocation, normalizePortfolioName, setCashAmount, setItemAmount } from '../domain/allocation';
import type { Classification, PortfolioDraft } from '../domain/model';
import { formatAllocationPercent, formatPortfolioWon } from './format';
import { PortfolioItemSheet, type PortfolioItemSheetNavigation } from './PortfolioItemSheet';
import { PortfolioEditorSummary } from './PortfolioEditorSummary';
import { PortfolioAllocationRow } from './PortfolioAllocationRow';

type ActiveItemSheet =
  | { mode: 'add'; id: string }
  | { mode: 'edit'; id: string };

export interface AllocationEditorItemNavigation {
  requestClose(): void;
}

export function AllocationEditor({
  draft,
  investmentWon,
  onAction,
  now,
  fieldError = null,
  onCashErrorChange,
  onCashDirtyChange,
  onItemEditingChange,
  itemNavigationRef,
  createId = () => crypto.randomUUID(),
  presentation = 'standalone',
  showSummary = true,
}: {
  draft: PortfolioDraft;
  investmentWon: number;
  onAction: (action: PortfolioAction) => void;
  now: () => number;
  fieldError?: string | null;
  onCashErrorChange?(error: string | null): void;
  onCashDirtyChange?(dirty: boolean): void;
  onItemEditingChange?(editing: boolean, mode?: ActiveItemSheet['mode']): void;
  itemNavigationRef?: Ref<AllocationEditorItemNavigation>;
  createId?: () => string;
  presentation?: 'standalone' | 'setup' | 'edit';
  showSummary?: boolean;
}) {
  const allocation = materializeAllocation(draft, investmentWon);
  const [rawValues, setRawValues] = useState<Record<string, string>>({});
  useUncommittedInput(Object.entries(rawValues).some(([id, raw]) => {
    const savedAmount = id === 'cash' ? allocation.cashAmountWon
      : allocation.items.find(item => item.id === id)?.amountWon;
    return savedAmount !== undefined && parseWonInput(raw) !== savedAmount;
  }));
  const guard = useMoneyInputGuard();
  const [cashError, setCashError] = useState<string | null>(null);
  const activeFieldError = cashError ?? fieldError;
  const [cashExpanded, setCashExpanded] = useState(false);
  const [activeItemSheet, setActiveItemSheet] = useState<ActiveItemSheet | null>(null);
  const itemSheetReturnFocusRef = useRef<HTMLElement | null>(null);
  const itemSheetNavigationRef = useRef<PortfolioItemSheetNavigation>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const itemRowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const pendingAddedIdRef = useRef<string | null>(null);
  const pendingItemFocusRef = useRef<string | null>(null);
  const itemEditorScrollRef = useRef<{ element: HTMLElement; top: number; left: number } | null>(null);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const pendingCaretRef = useRef<{ id: string; caret: number } | null>(null);
  const cashTriggerRef = useRef<HTMLButtonElement>(null);
  const cashDetailsRef = useAnimeScope<HTMLDivElement>(({ root, reducedMotion }) => {
    if (reducedMotion) return;
    try { animate(root, { opacity: [0, 1], y: [4, 0], duration: MOTION_DURATION.normal, ease: createProductSpring('surface') }); }
    catch { root.style.opacity = '1'; root.style.transform = 'none'; }
  }, [cashExpanded]);
  const isAtLimit = draft.items.length >= 10;
  const isFocused = presentation !== 'standalone';
  const normalizedNameCounts = draft.items.reduce<Map<string, number>>((counts, item) => {
    const normalized = normalizePortfolioName(item.name);
    if (normalized.length > 0) counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
    return counts;
  }, new Map());

  useEffect(() => () => {
    onCashErrorChange?.(null);
  }, [onCashErrorChange]);

  useEffect(() => {
    onCashDirtyChange?.(rawValues.cash !== undefined && parseWonInput(rawValues.cash) !== allocation.cashAmountWon);
  }, [rawValues.cash, allocation.cashAmountWon, onCashDirtyChange]);

  useEffect(() => {
    if (isFocused && activeFieldError) inputRefs.current.cash?.focus();
  }, [isFocused, activeFieldError]);

  useLayoutEffect(() => {
    // The parent returns the shared surface from its item stage in this same
    // commit. Restore the list before paint, after that layout has settled.
    const scroll = activeItemSheet === null ? itemEditorScrollRef.current : null;
    const addedId = pendingAddedIdRef.current;
    if (addedId !== null) {
      const row = itemRowRefs.current[addedId]?.querySelector('button');
      if (row) {
        itemSheetReturnFocusRef.current = row;
        row.focus({ preventScroll: true });
        pendingAddedIdRef.current = null;
      }
    }
    const focusedId = pendingItemFocusRef.current;
    if (focusedId !== null) {
      const row = itemRowRefs.current[focusedId]?.querySelector('button');
      if (row) {
        row.focus({ preventScroll: true });
        pendingItemFocusRef.current = null;
      }
    }
    if (pendingCaretRef.current !== null) {
      const { id, caret } = pendingCaretRef.current;
      const input = inputRefs.current[id];
      if (input !== null && input !== undefined) input.setSelectionRange(caret, caret);
      pendingCaretRef.current = null;
    }
    if (scroll !== null) {
      scroll.element.scrollTop = scroll.top;
      scroll.element.scrollLeft = scroll.left;
      let lastTop = scroll.element.scrollTop;
      let lastLeft = scroll.element.scrollLeft;
      let interrupted = false;
      const restoreScroll = () => {
        // Layout may settle after this commit. Never overwrite a newer scroll
        // (including focus/keyboard navigation) while waiting for that layout.
        if (interrupted || !scroll.element.isConnected
          || scroll.element.scrollTop !== lastTop || scroll.element.scrollLeft !== lastLeft) {
          interrupted = true;
          return;
        }
        scroll.element.scrollTop = scroll.top;
        scroll.element.scrollLeft = scroll.left;
        lastTop = scroll.element.scrollTop;
        lastLeft = scroll.element.scrollLeft;
      };
      itemEditorScrollRef.current = null;
      requestAnimationFrame(restoreScroll);
      setTimeout(restoreScroll, 0);
      setTimeout(restoreScroll, 50);
    }
  });

  const amountDisplay = (id: string, valueWon: number) =>
    rawValues[id] ?? formatWonInput(valueWon, { zeroDisplay: 'zero' });
  const amountNotice = (id: string, valueWon: number) => guard.notice(id, amountDisplay(id, valueWon));

  function bindAmount(id: string, valueWon: number) {
    return guard.bind(id, {
      displayValue: amountDisplay(id, valueWon),
      options: { zeroDisplay: 'zero' },
      accept: (edit) => {
        pendingCaretRef.current = { id, caret: edit.caret };
        setRawValues((current) => ({ ...current, [id]: edit.displayValue }));
      },
    });
  }

  function renderAmountNotice(id: string, valueWon: number) {
    const notice = amountNotice(id, valueWon);
    return notice === null ? null : (
      <span className="money-input-notice" id={guard.noticeId(id)} role="alert">{notice}</span>
    );
  }

  function updateCashError(error: string | null): void {
    setCashError(error);
    onCashErrorChange?.(error);
  }

  function commitItem(id: string, fallback: number): void {
    const raw = rawValues[id];
    if (raw === undefined) return;
    const value = raw.trim() === '' ? 0 : parseWonInput(raw);
    onAction({ type: 'draft-item-amount-changed', id, amountWon: value, now: now() });
    setRawValues((current) => ({
      ...current,
      [id]: formatWonInput(Number.isSafeInteger(value) ? value : fallback, { zeroDisplay: 'zero' }),
    }));
  }

  function closeItemSheet(focusEditedItem = true): void {
    const activeSheet = activeItemSheet;
    if (focusEditedItem && activeSheet?.mode === 'edit') {
      pendingItemFocusRef.current = activeSheet.id;
    }
    const returnFocus = itemSheetReturnFocusRef.current;
    setActiveItemSheet(null);
    onItemEditingChange?.(false);
    if (!focusEditedItem || activeSheet?.mode === 'add') {
      const restoreFocus = () => (activeSheet?.mode === 'add' || !focusEditedItem
        ? addButtonRef.current
        : returnFocus)?.focus({ preventScroll: true });
      restoreFocus();
      requestAnimationFrame(restoreFocus);
      setTimeout(restoreFocus, 0);
    }
  }

  useImperativeHandle(itemNavigationRef, () => ({
    requestClose: () => itemSheetNavigationRef.current?.requestClose(),
  }));

  function renderItemStage(active: ActiveItemSheet) {
    const initialValue = itemSheetInitialValue(active, draft, allocation);
    if (active.mode === 'edit') {
      return (
        <PortfolioItemSheet
          inline
          inlineStage={presentation === 'edit'}
          navigationRef={itemSheetNavigationRef}
          mode="edit"
          initialValue={initialValue}
          existingNames={draft.items.filter((candidate) => candidate.id !== active.id).map((candidate) => candidate.name)}
          investmentWon={investmentWon}
          initialInputMode={draft.inputMode}
          onInputModeChange={(mode) => onAction({ type: 'input-mode-changed', mode })}
          returnFocusRef={itemSheetReturnFocusRef}
          onComplete={(value) => {
            const existing = draft.items.find((candidate) => candidate.id === active.id);
            const nextItem = { id: active.id, name: value.name, order: existing?.order ?? draft.items.length };
            try {
              setItemAmount(draft, nextItem, value.amountWon);
            } catch (error) {
              return errorMessage(error instanceof Error ? error.message : 'invalid-amount');
            }
            onAction({
              type: 'draft-item-committed', item: nextItem, amountWon: value.amountWon,
              classification: value.classification, classificationOrigin: value.classificationOrigin, now: now(),
            });
            closeItemSheet();
          }}
          onRemove={() => {
            itemSheetReturnFocusRef.current = addButtonRef.current;
            onAction({ type: 'draft-item-removed', id: active.id, now: now() });
            closeItemSheet(false);
          }}
          onClose={closeItemSheet}
        />
      );
    }
    return (
      <PortfolioItemSheet
        inline
        inlineStage={presentation === 'edit'}
        navigationRef={itemSheetNavigationRef}
        mode="add"
        initialValue={initialValue}
        existingNames={draft.items.map((item) => item.name)}
        investmentWon={investmentWon}
        initialInputMode={draft.inputMode}
        onInputModeChange={(mode) => onAction({ type: 'input-mode-changed', mode })}
        returnFocusRef={itemSheetReturnFocusRef}
        onComplete={(value) => {
          const item = { id: active.id, name: value.name, order: draft.items.length };
          try {
            setItemAmount(draft, item, value.amountWon);
          } catch (error) {
            return errorMessage(error instanceof Error ? error.message : 'invalid-amount');
          }
          pendingAddedIdRef.current = item.id;
          onAction({
            type: 'draft-item-committed', item, amountWon: value.amountWon,
            classification: value.classification, classificationOrigin: value.classificationOrigin, now: now(),
          });
          setActiveItemSheet(null);
          onItemEditingChange?.(false);
        }}
        onClose={closeItemSheet}
      />
    );
  }

  const itemStage = presentation === 'edit' && activeItemSheet !== null ? renderItemStage(activeItemSheet) : null;

  return (
    <Surface
      as="section"
      className={`portfolio-editor portfolio-editor--${presentation}`}
      aria-label={presentation === 'standalone' ? undefined : '배분 입력'}
      aria-labelledby={presentation === 'standalone' ? 'portfolio-editor-title' : undefined}
    >
      {presentation === 'standalone' ? <header>
        <p>한 달 투자금을 배분합니다</p>
        <h1 id="portfolio-editor-title">투자 배분 설정</h1>
      </header> : null}
      {isFocused && showSummary ? (
        <PortfolioEditorSummary draft={draft} investmentWon={investmentWon} />
      ) : null}
      {itemStage ?? <>
      <div className="portfolio-editor__items">
        {draft.items.map((item, index) => {
          const result = allocation.items.find((candidate) => candidate.id === item.id)!;
          const editableValue = result.amountWon;
          const inputLabel = `${item.name || `투자 대상 ${index + 1}`} 금액`;
          const normalizedName = normalizePortfolioName(item.name);
          const nameError = normalizedName.length === 0
            ? '투자 대상 이름을 입력해 주세요.'
            : (normalizedNameCounts.get(normalizedName) ?? 0) > 1
              ? '같은 이름의 투자 대상이 이미 있습니다.'
              : null;
          const nameErrorId = `portfolio-name-error-${index}`;
          const itemName = item.name || `투자 대상 ${index + 1}`;
          if (isFocused) {
            if (presentation === 'setup' && activeItemSheet?.mode === 'edit' && activeItemSheet.id === item.id) {
              return <div className="portfolio-editor__row portfolio-editor__row--editing" key={item.id} ref={(node) => { itemRowRefs.current[item.id] = node; }}>
                {renderItemStage(activeItemSheet)}
              </div>;
            }
            return (
              <div className="portfolio-editor__row" key={item.id} ref={(node) => { itemRowRefs.current[item.id] = node; }}>
                <PortfolioAllocationRow
                  name={itemName}
                  amountWon={result.amountWon}
                  percentage={result.percentage}
                  classification={item.classification}
                  onEdit={(trigger) => {
                    itemSheetReturnFocusRef.current = trigger;
                    itemEditorScrollRef.current = captureScrollPosition(trigger);
                    setActiveItemSheet({ mode: 'edit', id: item.id });
                    onItemEditingChange?.(true, 'edit');
                  }}
                />
              </div>
            );
          }
          return (
            <div
              className="portfolio-editor__row"
              key={item.id}
            >
              <label>
                <span>투자 대상 이름 {index + 1}</span>
                <input
                  aria-label={`투자 대상 이름 ${index + 1}`}
                  aria-invalid={nameError ? 'true' : undefined}
                  aria-describedby={nameError ? nameErrorId : undefined}
                  value={item.name}
                  onChange={(event) => onAction({ type: 'draft-name-changed', id: item.id, name: event.target.value, now: now() })}
                />
                {nameError ? <span className="portfolio-editor__field-error" id={nameErrorId}>{nameError}</span> : null}
              </label>
              <ClassificationEditor
                id={item.id}
                name={itemName}
                classification={item.classification}
                automatic={item.classificationOrigin === 'automatic'}
                compact={false}
                onAction={onAction}
                now={now}
              />
              <label className="portfolio-editor__amount-field">
                <span>금액</span>
                <input
                  ref={(input) => { inputRefs.current[item.id] = input; }}
                  aria-label={inputLabel}
                  inputMode="numeric"
                  value={rawValues[item.id] ?? formatWonInput(editableValue, { zeroDisplay: 'zero' })}
                  aria-describedby={amountNotice(item.id, editableValue) ? guard.noticeId(item.id) : undefined}
                  {...bindAmount(item.id, editableValue)}
                  onBlur={() => {
                    commitItem(item.id, editableValue);
                  }}
                />
                {renderAmountNotice(item.id, editableValue)}
              </label>
              <div className="portfolio-editor__computed" aria-label={`${item.name || `투자 대상 ${index + 1}`} 계산 결과`}>
                <span>{formatPortfolioWon(result.amountWon)}</span><span>{formatAllocationPercent(result.percentage)}</span>
              </div>
              <div className="portfolio-editor__row-actions">
                <Button
                  type="button"
                  variant="quiet"
                  onClick={() => onAction({ type: 'draft-item-removed', id: item.id, now: now() })}
                >
                  {item.name || `투자 대상 ${index + 1}`} 삭제
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {presentation === 'setup' && activeItemSheet?.mode === 'add' ? (
        <div className="portfolio-editor__row portfolio-editor__row--editing">
          {renderItemStage(activeItemSheet)}
        </div>
      ) : null}

      <section
        className="portfolio-editor__cash"
        aria-label={isFocused ? '현금' : undefined}
        aria-labelledby={isFocused ? undefined : 'portfolio-cash-title'}
      >
        {isFocused ? (
          <button
            type="button"
            ref={cashTriggerRef}
            className="portfolio-editor__cash-summary"
            aria-expanded={cashExpanded}
            onClick={() => {
              setCashExpanded((current) => !current);
              cashTriggerRef.current?.focus({ preventScroll: true });
            }}
          >
            <span><strong>현금</strong><small>{draft.cashMode === 'automatic' ? '남은 금액 자동 배분' : '직접 배분 · 안정'}</small></span>
            <span><strong>{formatPortfolioWon(allocation.cashAmountWon)}</strong><small>{formatAllocationPercent(allocation.cashPercentage)}</small></span>
          </button>
        ) : (
          <><h2 id="portfolio-cash-title">현금</h2><p>분류 안정</p></>
        )}
        {!isFocused || cashExpanded ? <div ref={cashDetailsRef} className="portfolio-editor__cash-details">
          <label>
          <span>현금 금액</span>
          <input
            ref={(input) => { inputRefs.current.cash = input; }}
            aria-label="현금 금액"
            aria-invalid={isFocused && activeFieldError ? true : undefined}
            aria-describedby={[
              isFocused && activeFieldError ? 'portfolio-cash-error' : '',
              amountNotice('cash', allocation.cashAmountWon) ? guard.noticeId('cash') : '',
            ].filter(Boolean).join(' ') || undefined}
            inputMode="numeric"
            value={rawValues.cash ?? formatWonInput(allocation.cashAmountWon, { zeroDisplay: 'zero' })}
            {...bindAmount('cash', allocation.cashAmountWon)}
            onBlur={() => {
              const amountWon = parseWonInput(rawValues.cash ?? allocation.cashAmountWon);
              try {
                setCashAmount(draft, amountWon);
              } catch (error) {
                updateCashError(error instanceof Error ? error.message : 'invalid-cash');
                return;
              }
              updateCashError(null);
              onAction({ type: 'draft-cash-changed', amountWon, now: now() });
              setRawValues(({cash: _cash, ...rest}) => rest);
            }}
          />
          {renderAmountNotice('cash', allocation.cashAmountWon)}
          </label>
          <span>{formatPortfolioWon(allocation.cashAmountWon)}</span>
          <span>{formatAllocationPercent(allocation.cashPercentage)}</span>
          {draft.cashMode === 'manual' || cashError !== null ? (
            <div>
              <p role="status">{draft.cashMode === 'manual' ? '현금 직접 배분 중' : '현금 입력을 확인해 주세요'}</p>
              <p>자동 배분을 켜면 남은 투자금을 현금으로 배분합니다</p>
              <Button type="button" variant="quiet" onClick={() => {
                updateCashError(null);
                setRawValues(({ cash: _cash, ...rest }) => rest);
                onAction({ type: 'automatic-cash-enabled', now: now() });
              }}>
                현금 자동 배분 켜기
              </Button>
            </div>
          ) : <p role="status">남은 금액 자동 배분 · 현금은 안정 자산이에요</p>}
        </div> : null}
      </section>
      <Button
        ref={addButtonRef}
        type="button"
        variant="secondary"
        className="portfolio-editor__add"
        aria-label="투자 대상 추가"
        disabled={isAtLimit}
        onClick={(event) => {
          const id = createId();
          if (isFocused) {
            itemSheetReturnFocusRef.current = event.currentTarget;
            itemEditorScrollRef.current = captureScrollPosition(event.currentTarget);
            setActiveItemSheet({ mode: 'add', id });
            onItemEditingChange?.(true, 'add');
          } else {
            onAction({
              type: 'draft-item-added',
              item: { id, name: '', order: draft.items.length },
              now: now(),
            });
          }
        }}
      >{isFocused ? '투자 대상 추가' : null}</Button>
      {isAtLimit ? <p role="status">투자 대상은 최대 10개까지 추가할 수 있습니다</p> : null}

      {activeFieldError ? <p id="portfolio-cash-error" role="alert">{errorMessage(activeFieldError)}</p> : null}
      </>}
    </Surface>
  );
}

function captureScrollPosition(element: HTMLElement): { element: HTMLElement; top: number; left: number } | null {
  const editorBody = element.closest<HTMLElement>('[data-surface-body]');
  if (editorBody !== null) {
    return { element: editorBody, top: editorBody.scrollTop, left: editorBody.scrollLeft };
  }
  for (let parent = element.parentElement; parent !== null; parent = parent.parentElement) {
    if (parent.scrollHeight > parent.clientHeight || parent.scrollWidth > parent.clientWidth) {
      return { element: parent, top: parent.scrollTop, left: parent.scrollLeft };
    }
  }
  return null;
}

function itemSheetInitialValue(
  active: ActiveItemSheet,
  draft: PortfolioDraft,
  allocation: ReturnType<typeof materializeAllocation>,
) {
  const item = draft.items.find((candidate) => candidate.id === active.id);
  const result = allocation.items.find((candidate) => candidate.id === active.id);
  return item && result ? {
    name: item.name,
    amountWon: result.amountWon,
    classification: item.classification,
    classificationOrigin: item.classificationOrigin,
  } : {
    name: '',
    amountWon: 0,
    classification: 'growth' as const,
    classificationOrigin: 'automatic' as const,
  };
}

function ClassificationEditor({
  id,
  name,
  classification,
  automatic,
  compact,
  onAction,
  now,
}: {
  id: string;
  name: string;
  classification: Classification;
  automatic: boolean;
  compact: boolean;
  onAction: (action: PortfolioAction) => void;
  now: () => number;
}) {
  const status = `${automatic ? '자동 추천' : '직접 선택'}: ${classification === 'growth' ? '성장' : '안정'}`;
  return (
    <fieldset className="portfolio-editor__classification" aria-label={`${name} 분류`}>
      <legend>{compact ? '분류' : `${name} 분류`}</legend>
      <label>
        <input
          type="radio"
          name={`classification-${id}`}
          checked={classification === 'growth'}
          onClick={() => {
            if (classification === 'growth') {
              onAction({ type: 'draft-classification-changed', id, classification: 'growth', now: now() });
            }
          }}
          onChange={() => onAction({ type: 'draft-classification-changed', id, classification: 'growth', now: now() })}
        />성장
      </label>
      <label>
        <input
          type="radio"
          name={`classification-${id}`}
          checked={classification === 'stable'}
          onClick={() => {
            if (classification === 'stable') {
              onAction({ type: 'draft-classification-changed', id, classification: 'stable', now: now() });
            }
          }}
          onChange={() => onAction({ type: 'draft-classification-changed', id, classification: 'stable', now: now() })}
        />안정
      </label>
      <p role="status">{status}</p>
      {!automatic ? (
        <Button
          type="button"
          variant="quiet"
          onClick={() => onAction({ type: 'draft-classification-auto-enabled', id, now: now() })}
        >자동 추천 사용</Button>
      ) : null}
    </fieldset>
  );
}

function errorMessage(code: string): string {
  const messages: Record<string, string> = {
    'allocation-exceeds-investment': '투자금을 초과해 배분할 수 없습니다.',
    'amount-below-minimum': '투자 대상 금액은 1,000원 이상이어야 합니다.',
    'invalid-percentage': '비율은 0.1% 단위까지 입력할 수 있습니다.',
    'too-many-items': '투자 대상은 최대 10개까지 추가할 수 있습니다.',
  };
  return messages[code] ?? '입력값을 확인해 주세요.';
}
import {useUncommittedInput} from '../../auth/useUncommittedInput';
