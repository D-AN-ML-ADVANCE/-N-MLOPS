import { isTodayVisit } from "@/lib/auth";

const messages = {
  en: {
    awaiting_assignment: "Wait for reception to assign a room.",
    waiting: "Wait for staff to call your token. The estimated time may change.",
    called: "It’s your turn. Check in with staff now. If the room is unclear, ask reception.",
    consulting: "Your consultation is in progress. Follow your care team’s instructions.",
    completed: "Your visit is complete. Check with staff if you need follow-up instructions.",
    cancelled: "This visit was cancelled. Ask reception for a new token if needed.",
    check: "Please confirm your next step with reception before proceeding.",
  },
  hi: {
    awaiting_assignment: "रिसेप्शन से कमरा मिलने तक प्रतीक्षा करें।",
    waiting: "अपना टोकन पुकारे जाने तक प्रतीक्षा करें। अनुमानित समय बदल सकता है।",
    called: "आपकी बारी है। अभी स्टाफ से मिलें। कमरा पता न हो तो रिसेप्शन से पूछें।",
    consulting: "परामर्श जारी है। अपनी देखभाल टीम के निर्देशों का पालन करें।",
    completed: "विज़िट पूरी हुई। आगे के निर्देश चाहिए तो स्टाफ से पूछें।",
    cancelled: "विज़िट रद्द हो गई है। ज़रूरत हो तो रिसेप्शन से नया टोकन माँगें।",
    check: "आगे बढ़ने से पहले रिसेप्शन से अगले कदम की पुष्टि करें।",
  },
  vi: {
    awaiting_assignment: "Vui lòng chờ quầy tiếp đón phân phòng.",
    waiting: "Chờ nhân viên gọi số của bạn. Thời gian chờ dự kiến có thể thay đổi.",
    called: "Đã đến lượt bạn. Hãy gặp nhân viên ngay. Nếu chưa rõ phòng khám, hãy hỏi quầy tiếp đón.",
    consulting: "Bạn đang được khám. Hãy làm theo hướng dẫn của nhân viên y tế.",
    completed: "Lượt khám đã kết thúc. Hãy hỏi nhân viên nếu bạn cần hướng dẫn sau khám.",
    cancelled: "Lượt khám đã bị hủy. Nếu cần, hãy xin số mới tại quầy tiếp đón.",
    check: "Vui lòng hỏi quầy tiếp đón để xác nhận bước tiếp theo.",
  },
  es: {
    awaiting_assignment: "Espere a que recepción le asigne una sala.",
    waiting: "Espere a que llamen a su número. El tiempo estimado puede cambiar.",
    called: "Es su turno. Preséntese ahora ante el personal. Si no sabe a qué sala ir, pregunte en recepción.",
    consulting: "Su consulta está en curso. Siga las indicaciones del equipo médico.",
    completed: "Su consulta terminó. Si necesita instrucciones de seguimiento, consulte al personal.",
    cancelled: "La visita se canceló. Si necesita otro número, solicítelo en recepción.",
    check: "Confirme el siguiente paso en recepción antes de continuar.",
  },
  zh: {
    awaiting_assignment: "请等待前台分配诊室。",
    waiting: "请等待叫号。预计等候时间可能会变化。",
    called: "轮到您了，请立即向工作人员报到。如不清楚诊室位置，请咨询前台。",
    consulting: "正在就诊，请遵循医护人员的指引。",
    completed: "本次就诊已结束。如需后续指导，请咨询工作人员。",
    cancelled: "本次就诊已取消。如需重新取号，请联系前台。",
    check: "请先向前台确认下一步安排。",
  },
  fr: {
    awaiting_assignment: "Attendez que l’accueil vous attribue une salle.",
    waiting: "Attendez que votre numéro soit appelé. Le délai estimé peut changer.",
    called: "C’est votre tour. Présentez-vous au personnel maintenant. En cas de doute sur la salle, demandez à l’accueil.",
    consulting: "La consultation est en cours. Suivez les consignes de l’équipe soignante.",
    completed: "La consultation est terminée. Si nécessaire, demandez les consignes de suivi au personnel.",
    cancelled: "La visite a été annulée. Si nécessaire, demandez un nouveau numéro à l’accueil.",
    check: "Confirmez la prochaine étape auprès de l’accueil avant de continuer.",
  },
};

type Visit = { status: string; created_at?: string | null };

export function activeToday(visit: Visit) {
  return ["awaiting_assignment", "waiting", "called", "consulting"].includes(visit.status)
    && isTodayVisit(visit.created_at);
}

export function visitGuidance(locale: keyof typeof messages, visit: Visit) {
  const copy = messages[locale];
  const { status } = visit;
  if (status === "completed" || status === "cancelled") return copy[status];
  if (!activeToday(visit)) return copy.check;
  switch (status) {
    case "awaiting_assignment": case "waiting": case "called": case "consulting":
      return copy[status];
    default: return copy.check;
  }
}
