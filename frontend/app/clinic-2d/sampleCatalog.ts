import {roomById, type ClinicJourney} from '@/lib/clinic2d-data';
import {roomNameFor} from '@/lib/clinic2d-i18n';

// Sample routes never supply destinations to a verified visit. Each list is ordered:
// revisiting a clinic after an order is a distinct review, not a duplicate.
export const samples = [
  [404,203,204,303,101,202,101,405],
  [404,203,303,101],
  [404,203,303,101,205,101],
  [404,203,303,101,405],
  [404,203,303,102,304,102],
  [404,203,303,103,205,103],
  [404,203,303,201,202,201,405],
  [404,203,303,301,304,301],
  [404,203,303,306,205,306],
  [404,203,204,303,502,202,502,405],
  [404,203,303,401],
  [404,203,303,402,405],
  [404,203,303,403,205,403],
  [404,203,303,101,303,102],
  [404,203,303,706,2,706],
  [404,203,303,105,304,202,105,405],
] as const;

const copy = {
  vi:['Xem chi tiết','Thu gọn','Mô phỏng, không phải chỉ định. Chỉ đi theo hướng dẫn của nhân viên khi khám thật.','BHYT · Xét nghiệm và đơn thuốc','Khám thường · Không có đơn','Chẩn đoán hình ảnh · Không có đơn','Khám thường · Có đơn','Quay lại bác sĩ đọc kết quả','Bắt đầu ở sảnh chính.','Đăng ký hoặc xác nhận lượt khám.','Xác nhận thông tin bảo hiểm.','Theo dõi bảng gọi số, chờ đến lượt.','Khám và trao đổi với bác sĩ.','Chỉ thực hiện khi được chỉ định. Chờ hướng dẫn tiếp theo.','Quay lại khoa chỉ định để bác sĩ xem kết quả.','Trình đơn và nhận thuốc theo hướng dẫn.','Chuyển khoa','Chờ số mới của khoa tiếp nhận.','Đến chuyên khoa theo phiếu chuyển.','Kết thúc tuyến mẫu.','Chọn tuyến mẫu'],
  en:['View details','Hide details','Example only, not an order. Follow staff instructions during a real visit.','Insurance · Lab and prescription','Consultation · No prescription','Imaging · No prescription','Consultation · Prescription','Return for results review','Start in the main hall.','Register or confirm your visit.','Confirm insurance details.','Watch the board and wait for your number.','Meet the clinician for a consultation.','Only if ordered. Wait for the next instruction.','Return to the referring clinician to review results.','Present the prescription and collect medicines as directed.','Referral','Wait for the receiving department’s new number.','See the specialist on the referral.','End of sample route.','Choose sample route'],
  fr:['Voir le détail','Réduire','Exemple uniquement. Suivez les consignes du personnel lors de votre visite.','Assurance · Laboratoire et ordonnance','Consultation sans ordonnance','Imagerie sans ordonnance','Consultation avec ordonnance','Revoir le médecin','Départ dans le hall principal.','Enregistrez ou confirmez votre visite.','Vérifiez votre assurance.','Attendez votre numéro sur le tableau.','Consultez le médecin.','Uniquement sur prescription. Attendez les consignes.','Revenez voir le médecin pour les résultats.','Présentez l’ordonnance et retirez vos médicaments.','Orientation','Attendez le nouveau numéro du service.','Consultez le spécialiste indiqué.','Fin du parcours exemple.','Choisir un parcours'],
  es:['Ver detalles','Ocultar detalles','Solo un ejemplo. Siga las instrucciones del personal durante su visita.','Seguro · Laboratorio y receta','Consulta sin receta','Imagen sin receta','Consulta con receta','Volver para revisar resultados','Inicio en el vestíbulo principal.','Registre o confirme la visita.','Confirme su seguro.','Espere su número en el tablero.','Consulte al médico.','Solo con indicación. Espere instrucciones.','Vuelva con el médico para revisar los resultados.','Presente la receta y retire la medicación.','Derivación','Espere el nuevo turno del servicio.','Acuda al especialista indicado.','Fin del recorrido de ejemplo.','Elegir recorrido'],
  zh:['查看详情','收起详情','仅为示例，不是医嘱。实际就诊请听从工作人员指引。','医保 · 化验及取药','普通门诊 · 无处方','影像检查 · 无处方','普通门诊 · 有处方','返回诊室查看结果','从大厅出发。','挂号或确认就诊。','确认医保信息。','查看屏幕，等待叫号。','与医生面诊。','仅按医嘱检查，并等候下一步指示。','返回开单科室，请医生解读结果。','出示处方，按指示取药。','转科','等待接诊科室的新号码。','按转诊单前往专科。','示例路线结束。','选择示例路线'],
  hi:['विवरण देखें','विवरण छिपाएँ','यह केवल उदाहरण है। वास्तविक विज़िट में स्टाफ के निर्देश मानें।','बीमा · जाँच और दवा','परामर्श · बिना दवा','इमेजिंग · बिना दवा','परामर्श · दवा सहित','रिपोर्ट लेकर डॉक्टर के पास लौटें','मुख्य हॉल से शुरू करें।','पंजीकरण करें या विज़िट की पुष्टि करें।','बीमा विवरण जाँचें।','बोर्ड पर अपने नंबर की प्रतीक्षा करें।','डॉक्टर से परामर्श करें।','केवल निर्देश पर जाँच कराएँ और अगले निर्देश की प्रतीक्षा करें।','रिपोर्ट लेकर डॉक्टर के पास लौटें।','पर्चा दिखाकर निर्देशानुसार दवा लें।','रेफरल','नए विभाग के नंबर की प्रतीक्षा करें।','रेफरल के अनुसार विशेषज्ञ से मिलें।','उदाहरण मार्ग समाप्त।','मार्ग चुनें'],
};

export function sampleCatalog(locale:keyof typeof copy) {
  const [more,less,notice,insured,plain,imaging,rx,review,hall,desk,insurance,wait,consult,test,results,collect,referral,newNumber,specialist,end,choose]=copy[locale];
  const routes:ClinicJourney[]=samples.map((codes,index)=>{
    const seen=new Set<number>();
    const steps=codes.map((code,i)=>{
      const roomId='p'+String(code).padStart(3,'0');
      const name=roomNameFor(roomById(roomId)!,locale);
      const repeat=seen.has(code);
      seen.add(code);
      const returning=repeat && code!==303;
      const note=code===404?hall:code===203?desk:code===204?insurance:code===303?(repeat?newNumber:wait):
        returning?results:code===405?collect:[2,202,205,304].includes(code)?test:
        index===13 && code===102?specialist:consult;
      return {roomId,role:returning?review:name,note:note+(i===codes.length-1?' '+end:'')};
    });
    const title=[insured,plain,imaging,rx][index] ?? (index===13 ? referral+' · '+steps[3].role+' → '+steps[5].role :
      steps.slice(codes[2]===204?4:3).filter(s=>s.role!==review).map(s=>s.role).join(' · '));
    return {id:'sample-'+index,title,description:notice,steps};
  });
  return {more,less,notice,choose,routes};
}
