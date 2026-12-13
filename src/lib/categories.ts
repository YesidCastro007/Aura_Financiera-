import type { Bucket, PaymentMethod } from './types';

// Catálogo de categorías. `bucket` conecta cada categoría con la regla 50/30/20.
export interface CategoryDef {
  name: string;
  bucket: Bucket | null; // null = ingresos
  hormigaProne?: boolean; // categorías típicas de gasto hormiga
  keywords: string[];
}

export const EXPENSE_CATEGORIES: CategoryDef[] = [
  { name: 'Vivienda', bucket: 'basicos', keywords: ['arriendo', 'alquiler', 'hipoteca', 'administración', 'administracion', 'renta'] },
  { name: 'Servicios', bucket: 'basicos', keywords: ['luz', 'agua', 'gas', 'internet', 'celular', 'plan de datos', 'energía', 'energia', 'servicios', 'factura'] },
  { name: 'Mercado', bucket: 'basicos', keywords: ['mercado', 'supermercado', 'éxito', 'exito', 'd1', 'ara', 'olímpica', 'olimpica', 'carulla', 'víveres', 'viveres', 'tienda'] },
  { name: 'Alimentación', bucket: 'basicos', keywords: ['almuerzo', 'desayuno', 'comida', 'cena', 'corrientazo', 'menú', 'menu'] },
  { name: 'Transporte', bucket: 'basicos', keywords: ['transporte', 'bus', 'transmilenio', 'metro', 'sitp', 'taxi', 'uber', 'didi', 'gasolina', 'peaje', 'parqueadero', 'pasaje'] },
  { name: 'Salud', bucket: 'basicos', keywords: ['salud', 'eps', 'medicina', 'medicamento', 'droguería', 'drogueria', 'farmacia', 'médico', 'medico', 'odontólogo', 'odontologo'] },
  { name: 'Educación', bucket: 'basicos', keywords: ['colegio', 'universidad', 'matrícula', 'matricula', 'curso', 'libro', 'educación', 'educacion'] },
  { name: 'Seguros', bucket: 'basicos', keywords: ['seguro', 'soat', 'póliza', 'poliza'] },
  { name: 'Deudas', bucket: 'ahorro_deuda', keywords: ['cuota', 'tarjeta', 'abono', 'préstamo', 'prestamo', 'crédito', 'credito', 'deuda'] },
  { name: 'Ahorro e inversión', bucket: 'ahorro_deuda', keywords: ['ahorro', 'ahorré', 'ahorre', 'inversión', 'inversion', 'invertí', 'inverti', 'cdt', 'fondo', 'acciones'] },
  { name: 'Café y antojos', bucket: 'ocio', hormigaProne: true, keywords: ['café', 'cafe', 'tinto', 'snack', 'antojo', 'dulce', 'helado', 'gaseosa', 'empanada', 'pan', 'galletas', 'chicle', 'cerveza'] },
  { name: 'Domicilios', bucket: 'ocio', hormigaProne: true, keywords: ['domicilio', 'rappi', 'ifood', 'pedido'] },
  { name: 'Restaurantes', bucket: 'ocio', keywords: ['restaurante', 'hamburguesa', 'pizza', 'sushi', 'asadero', 'pollo'] },
  { name: 'Entretenimiento', bucket: 'ocio', hormigaProne: true, keywords: ['cine', 'concierto', 'fiesta', 'bar', 'juego', 'videojuego', 'rumba', 'salida', 'paseo'] },
  { name: 'Suscripciones', bucket: 'ocio', hormigaProne: true, keywords: ['netflix', 'spotify', 'disney', 'hbo', 'max', 'prime', 'suscripción', 'suscripcion', 'youtube'] },
  { name: 'Compras', bucket: 'ocio', keywords: ['ropa', 'zapatos', 'tenis', 'compra', 'compré', 'compre', 'regalo', 'amazon', 'temu', 'shein', 'accesorio'] },
  { name: 'Otros', bucket: 'basicos', keywords: [] },
];

export const INCOME_CATEGORIES: CategoryDef[] = [
  { name: 'Salario', bucket: null, keywords: ['salario', 'sueldo', 'nómina', 'nomina', 'quincena', 'prima'] },
  { name: 'Negocio y ventas', bucket: null, keywords: ['venta', 'vendí', 'vendi', 'negocio', 'cliente', 'factura'] },
  { name: 'Honorarios', bucket: null, keywords: ['honorarios', 'freelance', 'proyecto', 'consultoría', 'consultoria'] },
  { name: 'Rendimientos', bucket: null, keywords: ['intereses', 'rendimiento', 'dividendo'] },
  { name: 'Otros ingresos', bucket: null, keywords: [] },
];

export const ALL_CATEGORIES = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES];

export function categoryDef(name: string): CategoryDef | undefined {
  return ALL_CATEGORIES.find((c) => c.name === name);
}

export function bucketFor(category: string): Bucket | null {
  return categoryDef(category)?.bucket ?? 'basicos';
}

export const BUCKET_LABEL: Record<Bucket, string> = {
  basicos: 'Básicos',
  ahorro_deuda: 'Deudas, fondo e inversión',
  ocio: 'Ocio y deseos',
};

export const PAYMENT_METHODS: { value: PaymentMethod; label: string; keywords: string[] }[] = [
  { value: 'efectivo', label: 'Efectivo', keywords: ['efectivo', 'cash', 'billete'] },
  { value: 'debito', label: 'Débito', keywords: ['débito', 'debito', 'tarjeta débito'] },
  { value: 'credito', label: 'Crédito', keywords: ['tarjeta de crédito', 'tarjeta de credito', 'con crédito', 'con credito', 'a cuotas'] },
  { value: 'transferencia', label: 'Transferencia', keywords: ['transferencia', 'transferí', 'transferi', 'pse', 'bre-b', 'bre b', 'llave'] },
  { value: 'nequi', label: 'Nequi', keywords: ['nequi'] },
  { value: 'daviplata', label: 'Daviplata', keywords: ['daviplata'] },
  { value: 'otro', label: 'Otro', keywords: [] },
];

export function paymentLabel(value: PaymentMethod): string {
  return PAYMENT_METHODS.find((p) => p.value === value)?.label ?? value;
}
