'use client';

import { useI18n, type Locale } from '@/lib/i18n';

export type Medicine = {
  name: string;
  strength: string;
  instructions: string;
  quantity: number;
  unit: string;
};

const labels = {
  en: ['Medicines', 'Name', 'Strength', 'Instructions', 'Quantity', 'Unit', 'Add medicine', 'Remove', 'Copy each medicine exactly from the signed prescription. Its ID is required.'],
  hi: ['दवाएँ', 'नाम', 'शक्ति', 'निर्देश', 'मात्रा', 'इकाई', 'दवा जोड़ें', 'हटाएँ', 'हर दवा का विवरण हस्ताक्षरित पर्चे के अनुसार ही दर्ज करें। पर्चे की आईडी आवश्यक है।'],
  vi: ['Thuốc', 'Tên thuốc', 'Hàm lượng', 'Cách dùng', 'Số lượng', 'Đơn vị', 'Thêm thuốc', 'Xóa', 'Ghi đúng từng thuốc theo đơn đã ký. Bắt buộc nhập mã đơn.'],
  es: ['Medicamentos', 'Nombre', 'Concentración', 'Instrucciones', 'Cantidad', 'Unidad', 'Añadir medicamento', 'Eliminar', 'Copie cada medicamento tal como figura en la receta firmada. Se requiere el ID de la receta.'],
  fr: ['Médicaments', 'Nom', 'Dosage', 'Instructions', 'Quantité', 'Unité', 'Ajouter un médicament', 'Retirer', 'Recopiez chaque médicament tel qu’il figure sur l’ordonnance signée. Son ID est obligatoire.'],
  zh: ['药品', '药名', '规格', '用法说明', '数量', '单位', '添加药品', '移除', '请按已签名处方逐项录入药品信息。必须填写处方编号。'],
} satisfies Record<Locale, string[]>;

export function useMedicineLabels() {
  const {locale} = useI18n();
  return labels[locale];
}

export function Medicines({items}: {items: Medicine[]}) {
  const [title,, strength, instructions, quantity] = useMedicineLabels();
  if (!items.length) return null;
  return <ol aria-label={title} className="my-2 list-decimal divide-y divide-border ps-6 text-start text-sm text-ink [overflow-wrap:anywhere]">
    {items.map((item, i) => <li key={i} className="space-y-1 py-2">
      <strong>{item.name}</strong>
      <div className="flex flex-wrap gap-x-5 tabular-nums">
        <span>{strength}: {item.strength}</span>
        <span>{quantity}: {item.quantity} {item.unit}</span>
      </div>
      <p className="whitespace-pre-wrap">{instructions}: {item.instructions}</p>
    </li>)}
  </ol>;
}
