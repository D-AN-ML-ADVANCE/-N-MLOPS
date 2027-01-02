export type Activity = {
  room: string | null;
  waiting: number;
  token: number | null;
  phase: 'waiting' | 'called' | 'consulting';
};
export type BoardLine = Omit<Activity, 'room'> & {
  code: string;
  service?: string;
  department: string;
  label: string;
  waitLabel: string;
};

export const boardLabels = {
  vi: ['Chờ', 'Đang gọi', 'Đang khám', 'Chờ phân phòng', 'Lượt khám'],
  en: ['Waiting', 'Calling', 'In consultation', 'Awaiting room', 'Live queue'],
  fr: ['Attente', 'Appel', 'En consultation', 'Salle à attribuer', 'File en direct'],
  es: ['Espera', 'Llamando', 'En consulta', 'Sin sala', 'Cola en vivo'],
  hi: ['प्रतीक्षा', 'बुलावा', 'परामर्श', 'कक्ष की प्रतीक्षा', 'लाइव कतार'],
  zh: ['等候', '叫号', '就诊中', '待分诊', '实时队列'],
};

export function makeLine(row: Activity, department: string, labels: string[], service?: string): BoardLine[] {
  if (!row || !Number.isSafeInteger(row.waiting) || row.waiting < 0) return [];
  const { phase, token, waiting } = row;
  if (phase !== 'waiting' && phase !== 'called' && phase !== 'consulting') return [];
  if (phase === 'waiting' ? token !== null || !waiting : !Number.isSafeInteger(token) || !token || token < 1) return [];
  const code = typeof row.room === 'string' && /^(P[0-9]{3}|[BC](0[1-9]|[12][0-9]|3[0-6])|ROOM [0-9]{1,4})$/i.test(row.room) ? row.room.toUpperCase() : '';
  const label = labels[phase === 'consulting' ? 2 : phase === 'called' ? 1 : code ? 0 : 3];
  return [{ code, service, department, token, waiting, phase, label, waitLabel: labels[0] }];
}

export function describeLine(line: BoardLine) {
  const { token, code, department, waiting, label, waitLabel } = line;
  const status = token === null ? label + ': ' + waiting : label + ' #' + token + ' · ' + waitLabel + ': ' + waiting;
  return [code, department, status].filter(Boolean).join(' · ');
}
