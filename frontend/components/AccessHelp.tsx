import Link from "next/link";
import { KeyRound } from "lucide-react";
import { useI18n } from "@/lib/i18n";

const text = {
  vi: [
    "Lấy mã nhân viên hoặc cấp lại PIN ở đâu?",
    "Bệnh nhân chỉ cần xác minh số điện thoại. Không dùng mã nhân viên.",
    "Nhân viên và quản lý: liên hệ quản trị viên bệnh viện để xác minh danh tính, nhận mã cá nhân và PIN. Quên PIN? Yêu cầu cấp lại, không dùng chung tài khoản.",
    "Quản trị viên: đăng nhập → Tài khoản để cấp mã và quyền phòng 3D. Nếu mất quyền quản trị, liên hệ người vận hành hệ thống.",
  ],
  en: [
    "Need an employee code or PIN reset?",
    "Patients verify their phone only. No employee code needed.",
    "Staff and managers: ask your hospital administrator to verify your identity and issue a personal code and PIN or reset a forgotten PIN. Never share accounts.",
    "Administrators: sign in → Accounts to issue access and assign 3D rooms. For admin recovery contact the system operator.",
  ],
  es: [
    "¿Necesitas un código o restablecer el PIN?",
    "Los pacientes solo verifican su teléfono.",
    "Personal y responsables: el administrador del hospital verifica tu identidad, crea tu código personal y emite o restablece tu PIN. No compartas cuentas.",
    "Administración: entra en Cuentas para dar acceso y asignar salas 3D. Para recuperar el acceso de administrador, contacta con el operador.",
  ],
  fr: [
    "Besoin d’un code ou d’un nouveau PIN ?",
    "Les patients vérifient seulement leur téléphone.",
    "Personnel et responsables : après vérification, l’administrateur attribue un code personnel et crée ou réinitialise le PIN. Ne partagez pas de compte.",
    "Administrateur : connectez-vous → Comptes pour gérer les accès et salles 3D. En cas de perte d’accès, contactez l’opérateur.",
  ],
  zh: [
    "如何获取员工编号或重置 PIN？",
    "患者只需验证手机号。",
    "员工和管理人员请联系医院管理员。核实身份后领取个人编号和 PIN，忘记 PIN 可申请重置。请勿共用账号。",
    "管理员登录后在“账户”中创建账号并分配 3D 房间权限。如需恢复管理员权限，请联系系统运营人员。",
  ],
  hi: [
    "कर्मचारी कोड या नया पिन चाहिए?",
    "मरीज़ केवल फ़ोन सत्यापित करें।",
    "कर्मचारी और प्रबंधक पहचान सत्यापित कराकर अस्पताल एडमिन से अपना कोड और पिन लें। पिन भूलने पर रीसेट करवाएँ। खाता साझा न करें।",
    "एडमिन लॉग इन करके खाते में 3D कमरों की पहुँच दें। एडमिन खाता वापस पाने के लिए सिस्टम संचालक से संपर्क करें।",
  ],
};
export default function AccessHelp({ home = false }: { home?: boolean }) {
  const { t, locale } = useI18n();
  const [title, patient, staff, admin] = text[locale];
  return (
    <details className="rounded-xl border border-border bg-canvas px-3 text-left text-sm text-ink">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 py-2 font-bold text-info">
        <KeyRound size={17} aria-hidden className="shrink-0" />
        {title}
        <span className="ml-auto">⌄</span>
      </summary>
      <div className="space-y-2 border-t border-border py-3 leading-6">
        <p>{staff}</p>
        <p>{admin}</p>
        <p>{patient}</p>
        {home && (
          <Link
            href="/admin#accounts"
            className="inline-flex min-h-11 items-center font-bold text-info underline"
          >
            {t("login.adminTitle")} →
          </Link>
        )}
      </div>
    </details>
  );
}
