/**
 * 2026 Korean statutory financial calculator engines.
 * Pure ES module shared between browser UI and Node unit tests.
 */

const clampNonNeg = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return num;
};

/**
 * Rough marginal income tax rate (including 10% local income tax) based on annual salary.
 * Uses approximate standard earned-income deduction + personal deduction to pick bracket.
 */
function estimateMarginalRateBySalary(annualSalary) {
  if (annualSalary <= 22_000_000) return 0.066;
  if (annualSalary <= 70_000_000) return 0.165;
  if (annualSalary <= 110_000_000) return 0.264;
  if (annualSalary <= 180_000_000) return 0.385;
  return 0.418;
}

/**
 * 1. 2026년 귀속 연말정산 신용카드·체크카드 소득공제 계산기
 */
export function calcYearendCard({
  annualSalary = 0,
  childrenCount = 0,
  creditCard = 0,
  debitAndCash = 0,
  traditionalMarket = 0,
  publicTransit = 0,
  cultureSpend = 0,
} = {}) {
  const salary = clampNonNeg(annualSalary);
  const kids = Math.max(0, Math.floor(clampNonNeg(childrenCount)));
  const credit = clampNonNeg(creditCard);
  const debit = clampNonNeg(debitAndCash);
  const market = clampNonNeg(traditionalMarket);
  const transit = clampNonNeg(publicTransit);
  const cultureInput = clampNonNeg(cultureSpend);

  const cultureEligible = salary <= 70_000_000;
  // Total spending includes culture input; if salary > 70M, culture doesn't get 30% culture rate/cap
  const effectiveCulture = cultureEligible ? cultureInput : 0;
  const ineligibleCultureFallbackCredit = cultureEligible ? 0 : cultureInput;

  const threshold = Math.round(salary * 0.25);
  const totalSpend = credit + debit + market + transit + cultureInput;

  // Threshold consumption order: lowest deduction rate first (15% -> 30% -> 40%)
  let rem = threshold;
  const creditBucket = credit + ineligibleCultureFallbackCredit;
  const afterCredit = Math.max(0, creditBucket - rem);
  rem = Math.max(0, rem - creditBucket);

  const afterDebit = Math.max(0, debit - rem);
  rem = Math.max(0, rem - debit);

  const afterCulture = Math.max(0, effectiveCulture - rem);
  rem = Math.max(0, rem - effectiveCulture);

  const afterMarket = Math.max(0, market - rem);
  rem = Math.max(0, rem - market);

  const afterTransit = Math.max(0, transit - rem);
  rem = Math.max(0, rem - transit);

  const creditDeductible = Math.round(afterCredit * 0.15);
  const debitDeductible = Math.round(afterDebit * 0.30);
  const cultureDeductible = Math.round(afterCulture * 0.30);
  const marketDeductible = Math.round(afterMarket * 0.40);
  const transitDeductible = Math.round(afterTransit * 0.40);

  let baseLimit = 3_000_000;
  let childBonus = 0;
  if (salary <= 70_000_000) {
    baseLimit = 3_000_000;
    childBonus = kids >= 2 ? 1_000_000 : kids === 1 ? 500_000 : 0;
  } else if (salary <= 120_000_000) {
    baseLimit = 2_500_000;
    childBonus = kids >= 2 ? 500_000 : kids === 1 ? 250_000 : 0;
  } else {
    baseLimit = 2_000_000;
    childBonus = kids >= 2 ? 500_000 : kids === 1 ? 250_000 : 0;
  }

  const basicCap = baseLimit + childBonus;
  const rawTotalDeductible =
    creditDeductible + debitDeductible + cultureDeductible + marketDeductible + transitDeductible;

  const basicDeducted = Math.min(rawTotalDeductible, basicCap);
  const overflow = Math.max(0, rawTotalDeductible - basicCap);

  const marketExtraCap = Math.min(marketDeductible, 1_000_000);
  const transitExtraCap = Math.min(transitDeductible, 1_000_000);
  const cultureExtraCap = cultureEligible ? Math.min(cultureDeductible, 1_000_000) : 0;
  const maxAdditionalCap = marketExtraCap + transitExtraCap + cultureExtraCap;

  const additionalDeducted = Math.min(overflow, maxAdditionalCap);
  const totalDeduction = basicDeducted + additionalDeducted;

  const marginalRate = estimateMarginalRateBySalary(salary);
  const estimatedTaxSavings = Math.round(totalDeduction * marginalRate);
  const remainingToThreshold = Math.max(0, threshold - totalSpend);
  const thresholdReached = totalSpend > threshold;

  let recommendation = '';
  if (salary === 0) {
    recommendation = '총급여를 입력하면 최저사용금액(25%)과 최적 결제 수단 전략을 계산합니다.';
  } else if (!thresholdReached) {
    recommendation = `최저사용금액(${threshold.toLocaleString('ko-KR')}원)까지 ${remainingToThreshold.toLocaleString('ko-KR')}원 남았습니다. 25% 도달 전까지는 할인·포인트 혜택이 좋은 신용카드를 유지하는 편이 유리합니다.`;
  } else if (basicDeducted >= basicCap) {
    recommendation = '기본 공제 한도를 이미 채웠습니다. 남은 연말 지출은 추가 한도(각 100만 원)가 적용되는 전통시장·대중교통' + (cultureEligible ? '·도서공연비' : '') + ' 위주로 결제해야 추가 공제를 받을 수 있습니다.';
  } else {
    recommendation = '총급여 25%를 넘겼습니다. 지금부터는 공제율이 2배인 체크카드·현금영수증(30%) 또는 전통시장·대중교통(40%)으로 전환하면 공제액을 빠르게 채울 수 있습니다.';
  }

  return {
    annualSalary: salary,
    childrenCount: kids,
    threshold,
    totalSpend,
    remainingToThreshold,
    thresholdReached,
    cultureEligible,
    breakdown: {
      afterCredit,
      afterDebit,
      afterCulture,
      afterMarket,
      afterTransit,
      creditDeductible,
      debitDeductible,
      cultureDeductible,
      marketDeductible,
      transitDeductible,
    },
    baseLimit,
    childBonus,
    basicCap,
    basicDeducted,
    additionalDeducted,
    totalDeduction,
    marginalRate,
    estimatedTaxSavings,
    recommendation,
  };
}

/**
 * 2. 2026년 연금저축·IRP·ISA 만기전환 세액공제 & 중도해지 세금 계산기
 */
export function calcIrpPensionIsa({
  incomeType = 'salary',
  incomeAmount = 50_000_000,
  pensionSavings = 6_000_000,
  irp = 3_000_000,
  isaTransfer = 0,
  simulateEarlyWithdrawal = false,
} = {}) {
  const income = clampNonNeg(incomeAmount);
  const ps = clampNonNeg(pensionSavings);
  const irpAmt = clampNonNeg(irp);
  const isaAmt = clampNonNeg(isaTransfer);

  const isLowBracket =
    incomeType === 'comprehensive' ? income <= 45_000_000 : income <= 55_000_000;
  const taxCreditRate = isLowBracket ? 0.165 : 0.132;

  const eligiblePensionSavings = Math.min(ps, 6_000_000);
  const eligibleCombined = Math.min(eligiblePensionSavings + irpAmt, 9_000_000);
  const eligibleIsaBonus = Math.min(Math.floor(isaAmt * 0.1), 3_000_000);

  const totalCreditBase = eligibleCombined + eligibleIsaBonus;
  const maxPossibleBase = 9_000_000 + (isaAmt > 0 ? 3_000_000 : 0);
  const estimatedRefund = Math.round(totalCreditBase * taxCreditRate);

  const earlyWithdrawalRate = 0.165;
  const earlyWithdrawalTax = Math.round(totalCreditBase * earlyWithdrawalRate);
  const netLossOnEarlyWithdrawal = earlyWithdrawalTax - estimatedRefund;
  const unusedAnnualLimit = Math.max(0, 9_000_000 - eligibleCombined);

  return {
    incomeType,
    incomeAmount: income,
    isLowBracket,
    taxCreditRate,
    eligiblePensionSavings,
    eligibleIrpUsed: Math.max(0, eligibleCombined - eligiblePensionSavings),
    eligibleCombined,
    eligibleIsaBonus,
    totalCreditBase,
    maxPossibleBase,
    unusedAnnualLimit,
    estimatedRefund,
    simulateEarlyWithdrawal: Boolean(simulateEarlyWithdrawal),
    earlyWithdrawalRate,
    earlyWithdrawalTax,
    netLossOnEarlyWithdrawal,
  };
}

/**
 * 3. 2026년 건강보험 피부양자 탈락 자가진단 계산기
 */
export function calcNhisDependent({
  otherIncome = 0,
  financialIncome = 0,
  hasBusinessReg = false,
  businessIncome = 0,
  propertyTaxBase = 0,
  hasSpouse = false,
} = {}) {
  const other = clampNonNeg(otherIncome);
  const financial = clampNonNeg(financialIncome);
  const biz = clampNonNeg(businessIncome);
  const propBase = clampNonNeg(propertyTaxBase);
  const regBiz = Boolean(hasBusinessReg);
  const spouse = Boolean(hasSpouse);

  // NHIS includes full financial income only when > 10,000,000 KRW
  const financialCounted = financial > 10_000_000;
  const countableFinancial = financialCounted ? financial : 0;
  const totalCountableIncome = other + countableFinancial + biz;

  const reasons = [];
  const warnings = [];

  if (regBiz && biz > 0) {
    reasons.push('사업자등록이 있는 상태에서 사업소득이 1원 이상 발생해 피부양자 자격을 유지할 수 없습니다.');
  } else if (!regBiz && biz > 5_000_000) {
    reasons.push('사업자등록이 없더라도 사업소득이 연 500만 원을 초과해 피부양자에서 탈락합니다.');
  }

  if (propBase > 900_000_000) {
    reasons.push('재산세 과세표준이 9억 원을 초과하여 소득 규모와 무관하게 피부양자에서 탈락합니다.');
  } else if (propBase > 540_000_000 && totalCountableIncome > 10_000_000) {
    reasons.push('재산세 과세표준이 5.4억 원 초과~9억 원 이하 구간에 해당하며 합산소득이 연 1,000만 원을 초과해 탈락합니다.');
  }

  if (totalCountableIncome > 20_000_000) {
    reasons.push('연간 합산소득이 2,000만 원을 초과하여 피부양자 소득요건을 충족하지 못합니다.');
  }

  // Near-threshold warnings (within 10% or 1M KRW)
  const applicableIncomeLimit = propBase > 540_000_000 && propBase <= 900_000_000 ? 10_000_000 : 20_000_000;
  const incomeMargin = Math.max(0, applicableIncomeLimit - totalCountableIncome);
  const propertyMargin = Math.max(0, (propBase <= 540_000_000 ? 540_000_000 : 900_000_000) - propBase);

  if (reasons.length === 0) {
    if (financial > 8_500_000 && financial <= 10_000_000) {
      warnings.push('금융소득(이자·배당)이 연 1,000만 원을 1원이라도 넘기면 전체 금융소득이 건보료 합산소득에 포함됩니다.');
    }
    if (incomeMargin <= 2_000_000) {
      warnings.push(`적용 소득 한도(${applicableIncomeLimit.toLocaleString('ko-KR')}원)까지 여유가 ${incomeMargin.toLocaleString('ko-KR')}원뿐입니다.`);
    }
    if (propBase > 500_000_000 && propBase <= 540_000_000 && totalCountableIncome > 10_000_000) {
      warnings.push('재산세 과세표준이 5.4억 원을 초과하면 소득 기준이 연 2,000만 원에서 1,000만 원으로 즉시 강화됩니다.');
    }
  }

  const status = reasons.length > 0 ? 'disqualified' : warnings.length > 0 ? 'warning' : 'pass';
  const incomeTriggered =
    (regBiz && biz > 0) ||
    (!regBiz && biz > 5_000_000) ||
    totalCountableIncome > applicableIncomeLimit;
  const spouseCoDisqualificationRisk = spouse && (reasons.length > 0 || incomeTriggered);

  return {
    status,
    financialCounted,
    countableFinancial,
    totalCountableIncome,
    applicableIncomeLimit,
    incomeMargin,
    propertyMargin,
    reasons,
    warnings,
    spouseCoDisqualificationRisk,
  };
}

/**
 * 4. 2026년 국민연금 조기수령 vs 정상 vs 연기수령 손익분기점 & A값 감액 계산기
 */
export const A_VALUE_2026 = 3_193_511;
export const NPS_NO_REDUCTION_LIMIT_2026 = A_VALUE_2026 + 2_000_000; // 5,193,511 KRW (post 2026-06-17 reform)

export function getNormalPensionAge(birthYear) {
  const y = Math.floor(clampNonNeg(birthYear));
  if (y <= 1952) return 60;
  if (y <= 1956) return 61;
  if (y <= 1960) return 62;
  if (y <= 1964) return 63;
  if (y <= 1968) return 64;
  return 65;
}

export function calcNationalPension({
  birthYear = 1964,
  normalMonthlyPension = 1_200_000,
  adjustYears = 0,
  monthlyWorkIncome = 0,
} = {}) {
  const normalAge = getNormalPensionAge(birthYear);
  const monthly = clampNonNeg(normalMonthlyPension);
  const rawAdj = Number(adjustYears);
  const adj = Number.isFinite(rawAdj) ? Math.max(-5, Math.min(5, Math.round(rawAdj))) : 0;
  const workIncome = clampNonNeg(monthlyWorkIncome);

  let rateFactor = 1.0;
  if (adj < 0) {
    rateFactor = 1 + adj * 0.06; // -6% per year, min 0.70 (-30%)
  } else if (adj > 0) {
    rateFactor = 1 + adj * 0.072; // +7.2% per year, max 1.36 (+36%)
  }

  const adjustedMonthly = Math.round(monthly * rateFactor);
  const adjustedStartAge = normalAge + adj;

  const timeline = [];
  let breakevenAge = null;

  for (let age = Math.min(normalAge, adjustedStartAge); age <= 95; age++) {
    const normalYearsReceived = Math.max(0, age - normalAge + 1);
    const adjustedYearsReceived = Math.max(0, age - adjustedStartAge + 1);
    const normalCumulative = normalYearsReceived * monthly * 12;
    const adjustedCumulative = adjustedYearsReceived * adjustedMonthly * 12;

    timeline.push({
      age,
      normalCumulative,
      adjustedCumulative,
      diff: adjustedCumulative - normalCumulative,
    });

    if (breakevenAge === null && adj !== 0) {
      if (adj < 0 && age >= normalAge && normalCumulative > adjustedCumulative) {
        breakevenAge = age;
      } else if (adj > 0 && age >= adjustedStartAge && adjustedCumulative >= normalCumulative) {
        breakevenAge = age;
      }
    }
  }

  const excessOverThreshold = Math.max(0, workIncome - NPS_NO_REDUCTION_LIMIT_2026);
  const incomeReductionExempt = workIncome < NPS_NO_REDUCTION_LIMIT_2026;

  return {
    birthYear: Math.floor(clampNonNeg(birthYear)),
    normalStartAge: normalAge,
    adjustYears: adj,
    adjustedStartAge,
    rateFactor,
    rateChangePercent: Math.round((rateFactor - 1) * 1000) / 10,
    normalMonthlyPension: monthly,
    adjustedMonthlyPension: adjustedMonthly,
    breakevenAge,
    timeline,
    aValue2026: A_VALUE_2026,
    noReductionLimit2026: NPS_NO_REDUCTION_LIMIT_2026,
    monthlyWorkIncome: workIncome,
    incomeReductionExempt,
    excessOverThreshold,
  };
}

/**
 * 5. 2026년 해외주식 양도소득세 250만 원 공제 & 손익통산 계산기
 */
export function calcUsStockTax({
  realizedGain = 0,
  realizedLoss = 0,
  plannedGain = 0,
  plannedLoss = 0,
} = {}) {
  const rGain = clampNonNeg(realizedGain);
  const rLoss = clampNonNeg(realizedLoss);
  const pGain = clampNonNeg(plannedGain);
  const pLoss = clampNonNeg(plannedLoss);

  const basicDeduction = 2_500_000;
  const taxRate = 0.22;

  const baselineNetGain = rGain - rLoss;
  const baselineTaxable = Math.max(0, baselineNetGain - basicDeduction);
  const baselineTax = Math.round(baselineTaxable * taxRate);

  const totalGain = rGain + pGain;
  const totalLoss = rLoss + pLoss;
  const netGain = totalGain - totalLoss;
  const taxableBase = Math.max(0, netGain - basicDeduction);
  const projectedTax = Math.round(taxableBase * taxRate);

  const taxSavedByPlannedOffset = Math.max(0, baselineTax - projectedTax);
  const remainingDeductionRoom = netGain < basicDeduction ? basicDeduction - netGain : 0;

  return {
    totalGain,
    totalLoss,
    baselineNetGain,
    baselineTax,
    netGain,
    basicDeduction,
    taxableBase,
    taxRate,
    projectedTax,
    taxSavedByPlannedOffset,
    remainingDeductionRoom,
  };
}

/**
 * 6. 2026년 퇴직소득세 & IRP 연금수령(30%·40% 감면) 계산기
 */
export function calcRetirementTax({
  severancePay = 0,
  serviceYears = 10,
} = {}) {
  const pay = clampNonNeg(severancePay);
  const rawYears = Number(serviceYears);
  const years = Number.isFinite(rawYears) && rawYears > 0 ? Math.ceil(rawYears) : 1;

  let serviceDeduction = 0;
  if (years <= 5) {
    serviceDeduction = 1_000_000 * years;
  } else if (years <= 10) {
    serviceDeduction = 5_000_000 + 2_000_000 * (years - 5);
  } else if (years <= 20) {
    serviceDeduction = 15_000_000 + 2_500_000 * (years - 10);
  } else {
    serviceDeduction = 40_000_000 + 3_000_000 * (years - 20);
  }

  const convertedPay = Math.max(0, Math.round(((pay - serviceDeduction) / years) * 12));

  let convertedDeduction = 0;
  if (convertedPay <= 8_000_000) {
    convertedDeduction = convertedPay;
  } else if (convertedPay <= 70_000_000) {
    convertedDeduction = 8_000_000 + Math.round((convertedPay - 8_000_000) * 0.60);
  } else if (convertedPay <= 100_000_000) {
    convertedDeduction = 45_200_000 + Math.round((convertedPay - 70_000_000) * 0.55);
  } else if (convertedPay <= 300_000_000) {
    convertedDeduction = 61_700_000 + Math.round((convertedPay - 100_000_000) * 0.45);
  } else {
    convertedDeduction = 151_700_000 + Math.round((convertedPay - 300_000_000) * 0.35);
  }

  const taxBase = Math.max(0, convertedPay - convertedDeduction);

  let convertedTax = 0;
  if (taxBase <= 14_000_000) {
    convertedTax = Math.round(taxBase * 0.06);
  } else if (taxBase <= 50_000_000) {
    convertedTax = Math.round(taxBase * 0.15 - 1_260_000);
  } else if (taxBase <= 88_000_000) {
    convertedTax = Math.round(taxBase * 0.24 - 5_760_000);
  } else if (taxBase <= 150_000_000) {
    convertedTax = Math.round(taxBase * 0.35 - 15_440_000);
  } else if (taxBase <= 300_000_000) {
    convertedTax = Math.round(taxBase * 0.38 - 19_940_000);
  } else if (taxBase <= 500_000_000) {
    convertedTax = Math.round(taxBase * 0.40 - 25_940_000);
  } else if (taxBase <= 1_000_000_000) {
    convertedTax = Math.round(taxBase * 0.42 - 35_940_000);
  } else {
    convertedTax = Math.round(taxBase * 0.45 - 65_940_000);
  }

  const nationalTax = Math.max(0, Math.round((convertedTax * years) / 12));
  const lumpSumTotalTax = Math.round(nationalTax * 1.1);
  const netLumpSum = Math.max(0, pay - lumpSumTotalTax);
  const effectiveTaxRate = pay > 0 ? lumpSumTotalTax / pay : 0;

  const irpTax30 = Math.round(lumpSumTotalTax * 0.70);
  const saved30 = lumpSumTotalTax - irpTax30;
  const irpTax40 = Math.round(lumpSumTotalTax * 0.60);
  const saved40 = lumpSumTotalTax - irpTax40;

  return {
    severancePay: pay,
    serviceYears: years,
    serviceDeduction,
    convertedPay,
    convertedDeduction,
    taxBase,
    convertedTax,
    nationalTax,
    lumpSumTotalTax,
    netLumpSum,
    effectiveTaxRate,
    irpTax30,
    saved30,
    irpTax40,
    saved40,
  };
}

/**
 * 7. 2026년 생애최초 주담대 LTV & 소액임차보증금 방공제 계산기
 */
export const MORTGAGE_REGIONS = {
  seoul: { label: '서울특별시', isMetro: true, banggongje: 55_000_000 },
  metro_overcrowded: { label: '수도권 과밀억제권역·세종·용인·화성·김포', isMetro: true, banggongje: 48_000_000 },
  metro_other: { label: '수도권 기타(안산·광주·파주·이천·평택 등)', isMetro: true, banggongje: 28_000_000 },
  regional_metro: { label: '비수도권 광역시(과밀·군 제외)', isMetro: false, banggongje: 28_000_000 },
  other: { label: '그 외 비수도권 지역', isMetro: false, banggongje: 25_000_000 },
};

export function calcMortgageLtv({
  housePrice = 0,
  region = 'seoul',
  isFirstHome = true,
  useMciMcg = false,
} = {}) {
  const price = clampNonNeg(housePrice);
  const regInfo = MORTGAGE_REGIONS[region] || MORTGAGE_REGIONS.seoul;
  const firstHome = Boolean(isFirstHome);
  const mci = Boolean(useMciMcg);

  const ltvRate = firstHome ? (regInfo.isMetro ? 0.70 : 0.80) : 0.70;
  const rawLtvAmount = Math.round(price * ltvRate);
  const capApplied = firstHome && rawLtvAmount > 600_000_000;
  const cappedAmount = firstHome ? Math.min(rawLtvAmount, 600_000_000) : rawLtvAmount;
  const deductedBanggongje = mci ? 0 : regInfo.banggongje;
  const finalLoanLimit = Math.max(0, cappedAmount - deductedBanggongje);
  const requiredCash = Math.max(0, price - finalLoanLimit);

  return {
    housePrice: price,
    region,
    regionLabel: regInfo.label,
    isMetro: regInfo.isMetro,
    isFirstHome: firstHome,
    useMciMcg: mci,
    ltvRate,
    rawLtvAmount,
    capApplied,
    cappedAmount,
    regionBanggongje: regInfo.banggongje,
    deductedBanggongje,
    finalLoanLimit,
    requiredCash,
  };
}
