import { useMemo } from 'react';
import { useData } from '../data/store';
import { insights } from '../lib/advisor';
import { budgetStatus, currentStage, diagnose, emergencyFund, hormigaSummary, simulatePayoff } from '../lib/finance';

/** Todos los indicadores derivados de los datos del usuario, memorizados. */
export function useFinance() {
  const { data, profile } = useData();
  return useMemo(() => {
    const d = diagnose(data.income_sources, data.budget_items, data.debts, data.assets);
    const budget = budgetStatus(profile, d.income, data.budget_items, data.debts, data.transactions);
    const fund = emergencyFund(data.budget_items, data.debts, data.assets, profile.emergency_months_target);
    const openDebts = data.debts.filter((x) => !x.closed && x.balance > 0);
    const payoff = openDebts.length ? simulatePayoff(openDebts, profile.extra_debt_payment, profile.debt_strategy) : null;
    const hormiga = hormigaSummary(data.transactions);
    const stage = currentStage(profile, d, fund, data.debts);
    const tips = insights({ d, stage, budget, fund, debts: data.debts, payoff, hormigaMonth: hormiga.total, currency: profile.currency });
    return { d, budget, fund, payoff, hormiga, stage, tips };
  }, [data, profile]);
}
