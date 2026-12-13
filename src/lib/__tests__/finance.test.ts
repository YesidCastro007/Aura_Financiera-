import { describe, expect, it } from 'vitest';
import { annualEffective, compound, compoundSeries, detectHormiga, monthlyRate, simulatePayoff } from '../finance';
import type { Debt, Transaction } from '../types';

const debt = (id: string, balance: number, rate: number, min: number): Debt => ({ id, name: id, balance, rate, rate_type: 'EA', min_payment: min, closed: false });

describe('tasas', () => {
  it('convierte EM a EA y viceversa', () => {
    expect(annualEffective(2, 'EM')).toBeCloseTo(26.82, 1);
    expect(monthlyRate(26.82, 'EA')).toBeCloseTo(0.02, 3);
  });
});

describe('interés compuesto', () => {
  it('A = P(1 + r/n)^(nt)', () => {
    expect(compound(1000, 10, 1, 2)).toBeCloseTo(1210, 5);
    expect(compound(1000, 12, 12, 1)).toBeCloseTo(1126.825, 2);
  });
  it('serie sin aportes coincide con la fórmula', () => {
    const s = compoundSeries(1000, 0, 12, 12, 3);
    expect(s[3].value).toBeCloseTo(compound(1000, 12, 12, 3), 4);
  });
});

describe('bola de nieve vs avalancha', () => {
  const debts = [debt('tarjeta', 3_000_000, 30, 150_000), debt('carro', 15_000_000, 14, 450_000), debt('celular', 600_000, 20, 60_000)];
  it('ordena según estrategia', () => {
    expect(simulatePayoff(debts, 200_000, 'bola_nieve').order[0].name).toBe('celular');
    expect(simulatePayoff(debts, 200_000, 'avalancha').order[0].name).toBe('tarjeta');
  });
  it('avalancha nunca paga más intereses que bola de nieve', () => {
    const a = simulatePayoff(debts, 200_000, 'avalancha');
    const b = simulatePayoff(debts, 200_000, 'bola_nieve');
    expect(a.feasible && b.feasible).toBe(true);
    expect(a.totalInterest).toBeLessThanOrEqual(b.totalInterest + 1);
  });
  it('el aporte extra acorta el plazo', () => {
    expect(simulatePayoff(debts, 500_000, 'avalancha').months).toBeLessThan(simulatePayoff(debts, 0, 'avalancha').months);
  });
  it('detecta deuda inviable', () => {
    expect(simulatePayoff([debt('x', 10_000_000, 60, 10_000)], 0, 'avalancha').feasible).toBe(false);
  });
});

describe('gasto hormiga', () => {
  const tx = (category: string, amount: number): Transaction => ({ id: Math.random().toString(), occurred_at: new Date().toISOString(), type: 'egreso', amount, category, bucket: 'ocio', payment_method: 'efectivo', description: null, source: 'texto', raw_input: null, is_hormiga: false });
  it('marca gastos pequeños en categorías propensas', () => {
    expect(detectHormiga(tx('Café y antojos', 6000), [], 25000)).toBe(true);
    expect(detectHormiga(tx('Café y antojos', 60000), [], 25000)).toBe(false);
  });
  it('marca el tercer gasto pequeño repetido en la semana', () => {
    const h = [tx('Transporte', 3000), tx('Transporte', 3000)];
    expect(detectHormiga(tx('Transporte', 3000), h, 25000)).toBe(true);
    expect(detectHormiga(tx('Transporte', 3000), h.slice(1), 25000)).toBe(false);
  });
});
