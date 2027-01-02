import type {FurnitureKind} from './clinic3d/furnitureSpec';

export const actions = {
  vi:['Tương tác 3D','Xe chuyển viện','Tủ đồ','Giường bệnh','Nằm xuống','Ngồi','Đứng lên','Đến gần hơn để sử dụng','Ghế chờ','Xe lăn'],
  en:['3D interactions','Ambulance transfer','Locker','Hospital bed','Lie down','Sit','Stand','Move closer to use','Waiting seat','Wheelchair'],
  fr:['Interactions 3D','Transfert en ambulance','Casier','Lit','S’allonger','S’asseoir','Se lever','Rapprochez-vous','Siège','Fauteuil roulant'],
  es:['Interacciones 3D','Traslado en ambulancia','Taquilla','Cama','Tumbarse','Sentarse','Levantarse','Acércate para usar','Asiento','Silla de ruedas'],
  zh:['3D 互动','救护车转院','储物柜','病床','躺下','坐下','起身','请靠近后使用','候诊座位','轮椅'],
  hi:['3D गतिविधियाँ','एम्बुलेंस से स्थानांतरण','लॉकर','बिस्तर','लेटें','बैठें','उठें','इस्तेमाल के लिए पास आएँ','सीट','व्हीलचेयर'],
};
export const isBed=(kind:FurnitureKind)=>kind==='bed'||kind==='exam_table';
export const canRest=(kind:FurnitureKind)=>isBed(kind)||['seat_bank','waiting_chair','bench_stone'].includes(kind);
