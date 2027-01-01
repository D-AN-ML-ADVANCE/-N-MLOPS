import { useMemo } from 'react';
import { DEPARTMENT_KEYS, useI18n } from '@/lib/i18n';
import type { BoardLine } from '../LiveBoard';

const services = ['general', 'cardiology', 'neurology', 'gastro', 'orthopedics', 'dental'];

export function useDisplayGroups(lines?: readonly BoardLine[]) {
  const { t } = useI18n();
  return useMemo(() => services.map(service => ({
    name: t(DEPARTMENT_KEYS[service]),
    rows: lines?.filter(line => line.service === service) ?? [],
  })), [lines, t]);
}
