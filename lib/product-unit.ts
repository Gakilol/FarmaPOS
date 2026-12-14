export const productUnits = ["UNIDAD", "BOTELLA", "FRASCO", "SOBRE", "TABLETA", "CAPSULA"] as const

export type ProductUnit = (typeof productUnits)[number]

const labels: Record<ProductUnit, { single: string; plural: string }> = {
  UNIDAD: { single: "Unidad", plural: "unidades" },
  BOTELLA: { single: "Botella", plural: "botellas" },
  FRASCO: { single: "Frasco", plural: "frascos" },
  SOBRE: { single: "Sobre", plural: "sobres" },
  TABLETA: { single: "Tableta", plural: "tabletas" },
  CAPSULA: { single: "Cápsula", plural: "cápsulas" },
}

export function productUnitLabel(unit?: ProductUnit | null) {
  return labels[unit ?? "UNIDAD"]
}
