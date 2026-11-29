import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcYearendCard,
  calcIrpPensionIsa,
  calcNhisDependent,
  calcNationalPension,
  calcUsStockTax,
  calcRetirementTax,
  calcMortgageLtv,
  calcDualIncomeAllocation,
  calcSalaryCompare,
  SALARY_RATES_2026,
  SALARY_RATES_2027,
  A_VALUE_2026,
  NPS_NO_REDUCTION_LIMIT_2026,
} from '../src/lib/calculators.mjs';

test('1. calcYearendCard: below 25% threshold yields 0 deduction', () => {
  const res = calcYearendCard({
    annualSalary: 60_000_000, // 25% = 15,000,000
    childrenCount: 0,
    creditCard: 10_000_000,
    debitAndCash: 4_000_000,
  });
  assert.equal(res.threshold, 15_000_000);
  assert.equal(res.thresholdReached, false);
  assert.equal(res.totalDeduction, 0);
  assert.equal(res.remainingToThreshold, 1_000_000);
});

test('1b. calcYearendCard: consumes lowest rate first and applies child bonus + extra caps', () => {
  const res = calcYearendCard({
    annualSalary: 60_000_000, // 25% = 15M, basicCap = 3M + 1M (2 kids) = 4M
    childrenCount: 2,
    creditCard: 15_000_000, // fully eaten by 15M threshold
    debitAndCash: 15_000_000, // 30% = 4.5M -> hits 4M basicCap
    traditionalMarket: 3_000_000, // 40% = 1.2M -> capped at 1M extra
    publicTransit: 2_500_000, // 40% = 1M extra
    cultureSpend: 1_000_000, // 30% = 300k extra
  });
  assert.equal(res.basicCap, 4_000_000);
  assert.equal(res.basicDeducted, 4_000_000);
  assert.equal(res.additionalDeducted, 2_300_000);
  assert.equal(res.totalDeduction, 6_300_000);
});

test('1c. calcYearendCard: >70M salary loses culture eligibility and gets 2.5M base + 250k for 1 child', () => {
  const res = calcYearendCard({
    annualSalary: 80_000_000, // 25% = 20M
    childrenCount: 1,
    creditCard: 20_000_000,
    debitAndCash: 10_000_000,
    cultureSpend: 2_000_000,
  });
  assert.equal(res.cultureEligible, false);
  assert.equal(res.basicCap, 2_750_000);
  assert.equal(res.breakdown.cultureDeductible, 0);
});

test('2. calcIrpPensionIsa: <=55M gets 16.5%, >55M gets 13.2% and shows early withdrawal trap', () => {
  const low = calcIrpPensionIsa({
    incomeType: 'salary',
    incomeAmount: 55_000_000,
    pensionSavings: 6_000_000,
    irp: 3_000_000,
    isaTransfer: 30_000_000,
    simulateEarlyWithdrawal: true,
  });
  assert.equal(low.taxCreditRate, 0.165);
  assert.equal(low.totalCreditBase, 12_000_000);
  assert.equal(low.estimatedRefund, 1_980_000);
  assert.equal(low.netLossOnEarlyWithdrawal, 0);

  const high = calcIrpPensionIsa({
    incomeType: 'salary',
    incomeAmount: 70_000_000,
    pensionSavings: 7_000_000, // capped at 6M
    irp: 3_000_000,
    isaTransfer: 40_000_000, // 10% = 4M, capped at 3M
    simulateEarlyWithdrawal: true,
  });
  assert.equal(high.taxCreditRate, 0.132);
  assert.equal(high.eligiblePensionSavings, 6_000_000);
  assert.equal(high.eligibleCombined, 9_000_000);
  assert.equal(high.eligibleIsaBonus, 3_000_000);
  assert.equal(high.estimatedRefund, 1_584_000);
  assert.equal(high.earlyWithdrawalTax, 1_980_000);
  assert.equal(high.netLossOnEarlyWithdrawal, 396_000); // 3.3%p net loss!
});

test('3. calcNhisDependent: 10M financial rule, 5.4억/9억 property thresholds, business reg trap', () => {
  const safeFin = calcNhisDependent({
    otherIncome: 15_000_000,
    financialIncome: 10_000_000, // <= 10M is NOT counted!
    propertyTaxBase: 400_000_000,
  });
  assert.equal(safeFin.financialCounted, false);
  assert.equal(safeFin.totalCountableIncome, 15_000_000);
  assert.equal(safeFin.status, 'warning'); // 10M financial near cliff -> actually 15M vs 20M margin is 5M, financial 10M > 8.5M triggers warning

  const breachFin = calcNhisDependent({
    otherIncome: 15_000_000,
    financialIncome: 10_000_001, // > 10M counts ALL 10,000,001 -> 25M > 20M
    propertyTaxBase: 400_000_000,
    hasSpouse: true,
  });
  assert.equal(breachFin.financialCounted, true);
  assert.equal(breachFin.status, 'disqualified');
  assert.equal(breachFin.spouseCoDisqualificationRisk, true);

  const propMid = calcNhisDependent({
    otherIncome: 12_000_000,
    propertyTaxBase: 600_000_000, // >5.4억 so limit drops to 10M
  });
  assert.equal(propMid.status, 'disqualified');

  const regBiz = calcNhisDependent({
    hasBusinessReg: true,
    businessIncome: 100,
  });
  assert.equal(regBiz.status, 'disqualified');
});

test('4. calcNationalPension: early -30%, deferred +36%, A-value 5.19M check', () => {
  const early = calcNationalPension({
    birthYear: 1964, // normal age 63
    normalMonthlyPension: 1_000_000,
    adjustYears: -5, // start 58, 700,000/mo
    monthlyWorkIncome: 4_500_000,
  });
  assert.equal(early.normalStartAge, 63);
  assert.equal(early.adjustedStartAge, 58);
  assert.equal(early.adjustedMonthlyPension, 700_000);
  assert.equal(early.incomeReductionExempt, true);
  assert.equal(A_VALUE_2026, 3_193_511);
  assert.equal(NPS_NO_REDUCTION_LIMIT_2026, 5_193_511);
  assert.ok(early.breakevenAge && early.breakevenAge > 70 && early.breakevenAge < 80);

  const deferred = calcNationalPension({
    birthYear: 1969, // normal age 65
    normalMonthlyPension: 1_000_000,
    adjustYears: 5, // start 70, 1,360,000/mo
    monthlyWorkIncome: 6_000_000,
  });
  assert.equal(deferred.normalStartAge, 65);
  assert.equal(deferred.adjustedStartAge, 70);
  assert.equal(deferred.adjustedMonthlyPension, 1_360_000);
  assert.equal(deferred.incomeReductionExempt, false);
  assert.ok(deferred.breakevenAge && deferred.breakevenAge > 80 && deferred.breakevenAge < 90);
});

test('5. calcUsStockTax: 2.5M basic deduction, 22% rate, and loss harvesting savings', () => {
  const res = calcUsStockTax({
    realizedGain: 10_000_000,
    realizedLoss: 0,
    plannedGain: 0,
    plannedLoss: 5_000_000,
  });
  assert.equal(res.baselineTax, 1_650_000); // (10M - 2.5M) * 22%
  assert.equal(res.netGain, 5_000_000);
  assert.equal(res.projectedTax, 550_000); // (5M - 2.5M) * 22%
  assert.equal(res.taxSavedByPlannedOffset, 1_100_000);
  assert.equal(res.remainingDeductionRoom, 0);
});

test('6. calcRetirementTax: 10y 100M & 20y 200M service/converted deduction + IRP 30%/40% discount', () => {
  const r10 = calcRetirementTax({ severancePay: 100_000_000, serviceYears: 9.2 }); // ceil -> 10y
  assert.equal(r10.serviceYears, 10);
  assert.equal(r10.serviceDeduction, 15_000_000);
  assert.equal(r10.convertedPay, 102_000_000); // ((100M - 15M) / 10) * 12
  assert.equal(r10.convertedDeduction, 62_600_000); // 61.7M + (102M - 100M)*0.45
  assert.equal(r10.taxBase, 39_400_000);
  assert.equal(r10.convertedTax, 4_650_000); // 39.4M * 0.15 - 1.26M
  assert.equal(r10.nationalTax, 3_875_000); // 4.65M * 10 / 12
  assert.equal(r10.lumpSumTotalTax, 4_262_500);
  assert.equal(r10.irpTax30, 2_983_750);
  assert.equal(r10.irpTax40, 2_557_500);

  const r20 = calcRetirementTax({ severancePay: 200_000_000, serviceYears: 20 });
  assert.equal(r20.serviceDeduction, 40_000_000);
  assert.ok(r20.lumpSumTotalTax > 0 && r20.saved40 > r20.saved30);
});

test('7. calcMortgageLtv: Seoul 70% - 55M banggongje, MCI/MCG bypass, 600M cap, non-metro 80%', () => {
  const seoul6 = calcMortgageLtv({ housePrice: 600_000_000, region: 'seoul', isFirstHome: true, useMciMcg: false });
  assert.equal(seoul6.ltvRate, 0.70);
  assert.equal(seoul6.rawLtvAmount, 420_000_000);
  assert.equal(seoul6.deductedBanggongje, 55_000_000);
  assert.equal(seoul6.finalLoanLimit, 365_000_000);
  assert.equal(seoul6.requiredCash, 235_000_000);

  const seoulMci = calcMortgageLtv({ housePrice: 600_000_000, region: 'seoul', isFirstHome: true, useMciMcg: true });
  assert.equal(seoulMci.finalLoanLimit, 420_000_000);

  const seoul10 = calcMortgageLtv({ housePrice: 1_000_000_000, region: 'seoul', isFirstHome: true, useMciMcg: false });
  assert.equal(seoul10.capApplied, true);
  assert.equal(seoul10.cappedAmount, 600_000_000);
  assert.equal(seoul10.finalLoanLimit, 545_000_000);

  const nonMetro = calcMortgageLtv({ housePrice: 400_000_000, region: 'other', isFirstHome: true, useMciMcg: false });
  assert.equal(nonMetro.ltvRate, 0.80);
  assert.equal(nonMetro.finalLoanLimit, 295_000_000); // 320M - 25M
});

test('1d. calcYearendCard P0 statutory check: >70M including >120M gets 2.5M base + child bonus', () => {
  const res150 = calcYearendCard({
    annualSalary: 150_000_000,
    childrenCount: 2,
    creditCard: 40_000_000,
    debitAndCash: 20_000_000,
  });
  assert.equal(res150.baseLimit, 2_500_000);
  assert.equal(res150.childBonus, 500_000);
  assert.equal(res150.basicCap, 3_000_000);
});

test('8. calcDualIncomeAllocation: switches December spend & medical threshold accurately', () => {
  // B already hit 3M basicCap (48M threshold=12M; 12M credit + 10M debit = 3M ded); A has 2.5M gap left to 25% threshold -> A needs spend! Wait: A has 80M (20M thresh), already 24M spend -> extra debit goes straight to 26.4% tax rate!
  const res = calcDualIncomeAllocation({
    salaryA: 80_000_000,
    creditA: 18_000_000,
    debitA: 6_000_000,
    salaryB: 48_000_000,
    creditB: 12_000_000,
    debitB: 10_000_000,
    childrenCount: 1,
    plannedDecSpend: 2_000_000,
    plannedDecMethod: 'debit',
    medicalSpend: 3_000_000,
  });
  assert.equal(res.optimal.shareAPct, 100);
  assert.ok(res.allToA.totalTaxSavings > res.allToB.totalTaxSavings);
  assert.ok(res.advantageDelta > 0);
  // Medical 3% threshold: A=2.4M, B=1.44M -> B gets higher medical credit
  assert.equal(res.medical.threshA, 2_400_000);
  assert.equal(res.medical.threshB, 1_440_000);
  assert.equal(res.medical.betterSpouse, 'B');
});

test('9. calcSalaryCompare: 2026 vs 2027 NPS rate hike & 659만 monthly cap check', () => {
  const cmp = calcSalaryCompare({
    currentSalary: 50_000_000,
    proposedSalary: 55_000_000,
    nonTaxableMonthly: 200_000,
    dependents: 1,
    childrenUnder20: 0,
  });
  assert.equal(SALARY_RATES_2026.npsEmployee, 0.0475);
  assert.equal(SALARY_RATES_2027.npsEmployee, 0.05);
  assert.ok(cmp.monthlyGrossDiff > 400_000);
  assert.ok(cmp.monthlyNetDiff > 250_000 && cmp.monthlyNetDiff < cmp.monthlyGrossDiff);
  assert.ok(cmp.nps2027MonthlyDiff < 0);
  assert.ok(cmp.breakevenRaisePct2027 > 0 && cmp.breakevenRaisePct2027 < 2.0);

  // High earner above 6.59M/mo NPS cap
  const high = calcSalaryCompare({
    currentSalary: 120_000_000,
    proposedSalary: 120_000_000,
    nonTaxableMonthly: 200_000,
  });
  assert.equal(high.current2026.monthlyNps, Math.floor((6_590_000 * 0.0475) / 10) * 10);
  assert.equal(high.current2027.monthlyNps, Math.floor((6_590_000 * 0.05) / 10) * 10);
});
