import { describe, expect, it } from 'vitest';
import { extractAmount, parseEntry } from '../parser';

describe('extractAmount', () => {
  it.each([
    ['Gasté 15 dólares en un almuerzo de trabajo', 15],
    ['pagué 45 mil de domicilio', 45000],
    ['$12.500 en tinto', 12500],
    ['me pagaron 1.800.000 de quincena', 1800000],
    ['1,5 millones del arriendo', 1500000],
    ['un millón doscientos mil de matrícula', 1200000],
    ['veinte mil pesos de taxi', 20000],
    ['gasté 15k en uber', 15000],
    ['un café', null],
  ])('%s → %s', (text, expected) => {
    expect(extractAmount(text).amount).toBe(expected);
  });

  it('detecta moneda extranjera', () => {
    expect(extractAmount('15 dólares').currency).toBe('USD');
  });
});

describe('parseEntry', () => {
  it('interpreta un gasto completo', () => {
    const p = parseEntry('Gasté 45 mil en un domicilio de Rappi con Nequi');
    expect(p).toMatchObject({ amount: 45000, type: 'egreso', category: 'Domicilios', bucket: 'ocio', payment_method: 'nequi' });
    expect(p.uncertain).toEqual([]);
  });
  it('interpreta un ingreso', () => {
    const p = parseEntry('me pagaron la quincena 1.800.000 por transferencia');
    expect(p).toMatchObject({ amount: 1800000, type: 'ingreso', category: 'Salario', payment_method: 'transferencia' });
  });
  it('almuerzo de trabajo va a alimentación (básicos)', () => {
    expect(parseEntry('Gasté 15 dólares en un almuerzo de trabajo')).toMatchObject({ category: 'Alimentación', bucket: 'basicos', foreignCurrency: 'USD' });
  });
  it('marca lo incierto', () => {
    expect(parseEntry('compré algo').uncertain).toContain('amount');
  });
});
