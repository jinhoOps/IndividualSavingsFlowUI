import {loanPlanMonthTotals, parseHousingLoanPlan, type HousingLoanPlan} from './housingLoan';

export const EXPENSE_ITEMS = [
  { id: 'rent', label: '월세', question: '매달 월세로 얼마를 내나요?', hint: '월세가 없다면 입력하지 않고 다음으로 넘어가세요.', group: 'fixed', target: 'housing' },
  { id: 'housingInterest', label: '주거 대출 이자', question: '주거 대출 이자는 얼마인가요?', hint: '전세·주택 대출의 이자만 입력해요.', group: 'fixed', target: 'housing' },
  { id: 'maintenance', label: '공용관리비', question: '수도·전기·가스를 뺀 관리비는 얼마인가요?', hint: '공용관리비(일반관리비)만 입력해주세요. 수도·전기·가스요금은 고지서에 함께 나와도 빼고, 뒤의 공과금에서 따로 입력해요.', example: '예: 고지서 20만 원이 공용관리비 12만 원 + 사용요금 8만 원이라면, 여기에는 12만 원만 입력해요.', group: 'fixed', target: 'housing' },
  { id: 'insurance', label: '보험료', question: '보험료로 얼마가 나가나요?', hint: '직접 내는 보험료를 모두 합쳐주세요.', group: 'fixed', target: 'living' },
  { id: 'telecom', label: '통신비', question: '휴대폰·인터넷 요금은 얼마인가요?', hint: '휴대폰, 인터넷, TV 요금을 합쳐주세요.', group: 'fixed', target: 'living' },
  { id: 'subscriptions', label: '정기 구독', question: '정기 구독에 얼마를 쓰나요?', hint: '영상·음악 서비스, 멤버십 등 정기 결제를 떠올려보세요.', group: 'fixed', target: 'living' },
  { id: 'utilities', label: '공과금', question: '수도·전기·가스 등 공과금은 얼마인가요?', hint: '전기·도시가스·상하수도요금과 소득세·재산세·자동차세 등을 합쳐주세요. 관리비 고지서에 포함된 사용요금도 여기에 입력해요. 급여에서 이미 공제된 세금은 제외해주세요.', example: '앞의 예시에서 뺀 사용요금 8만 원은 여기에 입력해요. 공용관리비 12만 원은 다시 더하지 않아요.', group: 'variable', target: 'housing' },
  { id: 'food', label: '식비', question: '식비는 한 달에 어느 정도인가요?', hint: '장보기, 외식, 배달, 카페 비용을 함께 생각해보세요.', group: 'variable', target: 'living' },
  { id: 'transport', label: '교통비', question: '이동하는 데 얼마가 드나요?', hint: '대중교통, 택시, 주유, 주차 비용 등을 합쳐주세요.', group: 'variable', target: 'living' },
  { id: 'occasions', label: '경조사비', question: '경조사비는 어느 정도인가요?', hint: '매달 다르다면 1년 동안의 총액으로 답해도 좋아요.', group: 'variable', target: 'living' },
  { id: 'leisure', label: '여가비', question: '여가·여행에 얼마를 쓰나요?', hint: '취미, 문화생활, 여행 비용의 평균을 생각해보세요.', group: 'variable', target: 'living' },
  { id: 'otherHousing', label: '그 밖의 주거비', question: '빠뜨린 주거비가 있나요?', hint: '앞에서 답한 항목과 겹치지 않는 주거비만 더해주세요.', group: 'variable', target: 'housing' },
  { id: 'otherLiving', label: '그 밖의 생활비', question: '그 밖의 생활비도 챙겨볼까요?', hint: '의료비, 의류, 교육, 미용 등 빠뜨린 비용을 합쳐주세요.', group: 'variable', target: 'living' },
] as const;

export type ExpenseItemId = typeof EXPENSE_ITEMS[number]['id'];
export type ExpenseAnswer = { amountWon: number; period: 'month' | 'year' };
export type ExpenseAnswers = Record<ExpenseItemId, ExpenseAnswer | null>;
export interface ExpenseAssistantDraft {
  answers: ExpenseAnswers;
  step: ExpenseItemId | 'review';
  updatedAt: number;
  /** Presence marks the versioned loan extension; null explicitly uses manual interest. */
  housingLoans?: HousingLoanPlan | null;
}
export interface ExpenseAssistant {
  schemaVersion: 1 | 2;
  draft: ExpenseAssistantDraft;
  lastApplied: { answers: ExpenseAnswers; appliedAt: number; housingLoans?: HousingLoanPlan | null } | null;
}

export function createExpenseDraft(now = Date.now()): ExpenseAssistantDraft {
  return { answers: Object.fromEntries(EXPENSE_ITEMS.map(({ id }) => [id, null])) as ExpenseAnswers, step: 'rent', updatedAt: now };
}

export function expenseTotals(answers: ExpenseAnswers, housingLoans?: HousingLoanPlan | null): { housingWon: number; livingWon: number; totalWon: number } | null {
  const annual = { housing: 0n, living: 0n };
  for (const item of EXPENSE_ITEMS) {
    if (housingLoans && item.id === 'housingInterest') continue;
    const answer = answers[item.id];
    if (answer) annual[item.target] += BigInt(answer.amountWon) * (answer.period === 'month' ? 12n : 1n);
  }
  if (housingLoans) annual.housing += BigInt(loanPlanMonthTotals(housingLoans).regularWon) * 12n;
  const housing = (annual.housing + 6n) / 12n;
  const living = (annual.living + 6n) / 12n;
  if (housing + living > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return { housingWon: Number(housing), livingWon: Number(living), totalWon: Number(housing + living) };
}

export function expenseAnswersComplete(answers: ExpenseAnswers, housingLoans?: HousingLoanPlan | null): boolean {
  return EXPENSE_ITEMS.every(({ id }) => (id === 'housingInterest' && housingLoans != null) || answers[id] !== null);
}

/** Monthly subtotals of the review groups; they always add up to the total of `expenseTotals`. */
export function expenseGroupTotals(answers: ExpenseAnswers, housingLoans?: HousingLoanPlan | null): { fixedWon: number; variableWon: number } | null {
  const total = expenseTotals(answers, housingLoans)?.totalWon;
  if (total === undefined) return null;
  const annual = { fixed: 0n, variable: 0n };
  for (const item of EXPENSE_ITEMS) {
    if (housingLoans && item.id === 'housingInterest') continue;
    const answer = answers[item.id];
    if (answer) annual[item.group] += BigInt(answer.amountWon) * (answer.period === 'month' ? 12n : 1n);
  }
  if (housingLoans) annual.fixed += BigInt(loanPlanMonthTotals(housingLoans).regularWon) * 12n;
  const fixedWon = annual.variable === 0n ? total : Math.min(total, Number((annual.fixed + 6n) / 12n));
  return { fixedWon, variableWon: total - fixedWon };
}

export function expenseAnsweredCount(answers: ExpenseAnswers, housingLoans?: HousingLoanPlan | null): number {
  return EXPENSE_ITEMS.filter(({ id }) => answers[id] !== null || (id === 'housingInterest' && housingLoans != null)).length;
}

export function parseExpenseAnswers(value: unknown): ExpenseAnswers | null {
  if (!exactKeys(value, EXPENSE_ITEMS.map(({ id }) => id))) return null;
  for (const answer of Object.values(value)) {
    if (answer !== null && (!exactKeys(answer, ['amountWon', 'period'])
      || !integer(answer.amountWon) || (answer.period !== 'month' && answer.period !== 'year'))) return null;
  }
  const answers = value as ExpenseAnswers;
  return expenseTotals(answers) === null ? null : structuredClone(answers);
}

export function parseExpenseDraft(value: unknown): ExpenseAssistantDraft | null {
  if ((!exactKeys(value, ['answers', 'step', 'updatedAt']) && !exactKeys(value, ['answers', 'step', 'updatedAt', 'housingLoans'])) || !timestamp(value.updatedAt)
    || (value.step !== 'review' && !EXPENSE_ITEMS.some(item => item.id === value.step))) return null;
  const answers = parseExpenseAnswers(value.answers);
  const extension = parseLoanExtension(value);
  return answers === null || extension === null || expenseTotals(answers, extension.housingLoans) === null ? null
    : { answers, step: value.step as ExpenseAssistantDraft['step'], updatedAt: value.updatedAt, ...extension };
}

export function parseExpenseAssistant(value: unknown): ExpenseAssistant | null {
  if (!exactKeys(value, ['schemaVersion', 'draft', 'lastApplied']) || (value.schemaVersion !== 1 && value.schemaVersion !== 2)) return null;
  const draft = parseExpenseDraft(value.draft);
  if (draft === null || (value.schemaVersion === 2) !== Object.hasOwn(draft, 'housingLoans')) return null;
  if (value.lastApplied === null) return { schemaVersion: value.schemaVersion, draft, lastApplied: null };
  if ((!exactKeys(value.lastApplied, ['answers', 'appliedAt']) && !exactKeys(value.lastApplied, ['answers', 'appliedAt', 'housingLoans'])) || !timestamp(value.lastApplied.appliedAt)) return null;
  const answers = parseExpenseAnswers(value.lastApplied.answers);
  const extension = parseLoanExtension(value.lastApplied);
  if (extension === null || (value.schemaVersion === 1 && Object.hasOwn(extension, 'housingLoans')) || answers === null
    || !expenseAnswersComplete(answers, extension.housingLoans) || expenseTotals(answers, extension.housingLoans) === null) return null;
  return { schemaVersion: value.schemaVersion, draft, lastApplied: { answers, appliedAt: value.lastApplied.appliedAt, ...extension } };
}

function parseLoanExtension(value: Record<string, unknown>): {housingLoans?: HousingLoanPlan | null} | null {
  if (!Object.hasOwn(value, 'housingLoans')) return {};
  if (value.housingLoans === null) return {housingLoans: null};
  const housingLoans = parseHousingLoanPlan(value.housingLoans);
  return housingLoans === null ? null : {housingLoans};
}

function exactKeys(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Reflect.ownKeys(value).length === keys.length
    && Reflect.ownKeys(value).every(key => typeof key === 'string' && keys.includes(key));
}
function integer(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0; }
function timestamp(value: unknown): value is number { return integer(value) && value <= 8_640_000_000_000_000; }
