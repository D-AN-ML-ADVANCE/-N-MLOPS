import type { Locale } from "@/lib/i18n";

export const outpatient = ["general", "dental", "cardiology", "gastro", "orthopedics", "neurology"];

type Guide = { route: string; unsure: string; explain: string; known: string; policy: string; urgent: string; unavailable: string; reason: string };
export const guide: Record<Locale, Guide> = {
  vi: {
    route: "Bạn muốn bắt đầu từ đâu?", unsure: "Chưa biết khám khoa nào", known: "Đã biết khoa hoặc có giấy giới thiệu",
    explain: "Bạn sẽ lấy số tại Nội tổng hợp để được khám ban đầu. Không cần tự xác định bệnh.",
    policy: "Bạn sẽ nhận số thường. Nếu cần ưu tiên, hãy báo nhân viên tiếp đón để được đánh giá và xác nhận.",
    urgent: "Nếu cần cấp cứu, hãy báo ngay cho nhân viên y tế hoặc gọi cấp cứu địa phương. Đừng chờ số trên ứng dụng.",
    unavailable: "Hiện chưa thể lấy số cho lựa chọn này. Hãy thử lại hoặc đến quầy tiếp đón.", reason: "Lý do đến khám",
  },
  en: {
    route: "Where would you like to start?", unsure: "I’m not sure which department", known: "I know the department or have a referral",
    explain: "Get a General Medicine token for an initial assessment. No diagnosis needed.",
    policy: "You’ll get a regular token. Ask reception for an assessment if you need priority.",
    urgent: "In an emergency, alert medical staff or call local emergency services now. Do not wait for a token.",
    unavailable: "This option is unavailable. Try again or ask reception.", reason: "Reason for your visit",
  },
  es: {
    route: "¿Dónde quieres empezar?", unsure: "No sé qué departamento elegir", known: "Conozco el departamento o tengo una derivación",
    explain: "Recibirás un turno de Medicina General para una primera valoración. No necesitas un diagnóstico.",
    policy: "Tu turno será ordinario. Si necesitas prioridad, solicita una valoración en recepción.",
    urgent: "En una emergencia, avisa al personal médico o llama al servicio de emergencias local. No esperes tu turno.",
    unavailable: "Opción no disponible. Inténtalo de nuevo o acude a recepción.", reason: "Motivo de consulta",
  },
  fr: {
    route: "Par où commencer ?", unsure: "Je ne sais pas quel service choisir", known: "Je connais le service ou j’ai une orientation",
    explain: "Vous recevrez un ticket en médecine générale pour une première évaluation. Pas besoin de diagnostic.",
    policy: "Le ticket est standard. Pour une priorité, demandez une évaluation à l’accueil.",
    urgent: "En cas d’urgence, prévenez le personnel médical ou appelez les secours locaux sans attendre votre tour.",
    unavailable: "Option indisponible. Réessayez ou adressez-vous à l’accueil.", reason: "Motif de consultation",
  },
  hi: {
    route: "आप कहाँ से शुरू करना चाहते हैं?", unsure: "मुझे विभाग नहीं पता", known: "मुझे विभाग पता है या मेरे पास रेफ़रल है",
    explain: "पहली जाँच के लिए जनरल मेडिसिन का टोकन मिलेगा। बीमारी का नाम जानना ज़रूरी नहीं है।",
    policy: "सामान्य टोकन मिलेगा। प्राथमिकता की ज़रूरत हो तो जाँच के लिए स्वागत कक्ष से संपर्क करें।",
    urgent: "आपात स्थिति में तुरंत चिकित्सा कर्मी को बताएँ या स्थानीय आपात सेवा को कॉल करें। टोकन की प्रतीक्षा न करें।",
    unavailable: "यह विकल्प उपलब्ध नहीं है। फिर प्रयास करें या स्वागत कक्ष जाएँ।", reason: "आने का कारण",
  },
  zh: {
    route: "您想从哪里开始？", unsure: "不确定挂哪个科", known: "已确定科室或有转诊单",
    explain: "将为您挂普通内科进行初步评估，无需自行诊断。",
    policy: "系统将发放普通号。如需优先就诊，请向接待人员申请评估确认。",
    urgent: "如遇紧急情况，请立即通知医护人员或拨打当地急救电话，不要等待叫号。",
    unavailable: "此选项暂不可用。请重试或前往接待处。", reason: "就诊原因",
  },
};
