import type { Locale } from '@/lib/i18n';

export const copy = {
  en: {
    name: 'Display name', birth: 'Date of birth', address: 'Address', save: 'Save details', email: 'Email',
    patient: 'Use your sign-in mailbox. Verification does not change your account ID.',
    staff: 'Verified email becomes an alternate sign-in. MFA stays unchanged.',
    send: 'Send code', sent: 'Code requested. Check your email.', code: '6-digit code', verify: 'Verify',
    removeEmail: 'Remove verified email', photo: 'ID photo', upload: 'Upload photo', removePhoto: 'Remove photo',
    clear: 'Clear profile', confirm: 'Clear all profile details, verified email and photo? Your account will remain.',
    retry: 'Reload', busy: 'Please wait…', done: 'Profile updated.', invalid: 'Check the details, file or verification code.',
    stale: 'Profile changed elsewhere. Latest details loaded. Review before retrying.', error: 'Request failed. Please try again.', photoError: 'Could not load photo.',
  },
  vi: {
    name: 'Tên hiển thị', birth: 'Ngày sinh', address: 'Địa chỉ', save: 'Lưu thông tin', email: 'Email',
    patient: 'Dùng email đăng nhập. Xác minh không đổi mã định danh tài khoản.',
    staff: 'Email đã xác minh là cách đăng nhập bổ sung. Xác thực đa yếu tố không đổi.',
    send: 'Gửi mã', sent: 'Đã yêu cầu mã. Hãy kiểm tra email.', code: 'Mã 6 chữ số', verify: 'Xác minh',
    removeEmail: 'Xóa email đã xác minh', photo: 'Ảnh thẻ', upload: 'Tải ảnh lên', removePhoto: 'Xóa ảnh',
    clear: 'Xóa hồ sơ', confirm: 'Xóa mọi thông tin hồ sơ, email đã xác minh và ảnh? Tài khoản vẫn được giữ.',
    retry: 'Tải lại', busy: 'Vui lòng đợi…', done: 'Đã cập nhật hồ sơ.', invalid: 'Kiểm tra thông tin, tệp hoặc mã xác minh.',
    stale: 'Hồ sơ đã thay đổi. Đã tải dữ liệu mới nhất, hãy xem lại trước khi thử lại.', error: 'Yêu cầu thất bại. Vui lòng thử lại.', photoError: 'Không tải được ảnh.',
  },
  hi: {
    name: 'प्रदर्शित नाम', birth: 'जन्म तिथि', address: 'पता', save: 'विवरण सहेजें', email: 'ईमेल',
    patient: 'लॉगिन ईमेल का उपयोग करें। सत्यापन से खाता आईडी नहीं बदलती।',
    staff: 'सत्यापित ईमेल से भी लॉगिन कर सकेंगे। बहु-कारक प्रमाणीकरण नहीं बदलेगा।',
    send: 'कोड भेजें', sent: 'कोड का अनुरोध किया गया। ईमेल देखें।', code: '6 अंकों का कोड', verify: 'सत्यापित करें',
    removeEmail: 'सत्यापित ईमेल हटाएँ', photo: 'पहचान फ़ोटो', upload: 'फ़ोटो अपलोड करें', removePhoto: 'फ़ोटो हटाएँ',
    clear: 'प्रोफ़ाइल साफ़ करें', confirm: 'प्रोफ़ाइल के सभी विवरण, सत्यापित ईमेल और फ़ोटो हटाएँ? खाता बना रहेगा।',
    retry: 'फिर लोड करें', busy: 'कृपया प्रतीक्षा करें…', done: 'प्रोफ़ाइल अपडेट हुई।', invalid: 'विवरण, फ़ाइल या सत्यापन कोड जाँचें।',
    stale: 'प्रोफ़ाइल बदल गई है। नया विवरण लोड हुआ है। फिर कोशिश करने से पहले जाँचें।', error: 'अनुरोध विफल। फिर कोशिश करें।', photoError: 'फ़ोटो लोड नहीं हुई।',
  },
  fr: {
    name: 'Nom affiché', birth: 'Date de naissance', address: 'Adresse', save: 'Enregistrer', email: 'E-mail',
    patient: 'Utilisez votre adresse de connexion. La vérification ne modifie pas votre identifiant.',
    staff: 'L’adresse vérifiée permet aussi de se connecter. L’authentification multifacteur reste inchangée.',
    send: 'Envoyer le code', sent: 'Code demandé. Consultez votre messagerie.', code: 'Code à 6 chiffres', verify: 'Vérifier',
    removeEmail: 'Retirer l’adresse vérifiée', photo: 'Photo d’identité', upload: 'Importer la photo', removePhoto: 'Supprimer la photo',
    clear: 'Effacer le profil', confirm: 'Effacer toutes les données du profil, l’adresse vérifiée et la photo ? Le compte sera conservé.',
    retry: 'Recharger', busy: 'Veuillez patienter…', done: 'Profil mis à jour.', invalid: 'Vérifiez les données, le fichier ou le code.',
    stale: 'Profil modifié ailleurs. Vérifiez les données actualisées avant de réessayer.', error: 'Échec de la demande. Réessayez.', photoError: 'Photo indisponible.',
  },
  es: {
    name: 'Nombre visible', birth: 'Fecha de nacimiento', address: 'Dirección', save: 'Guardar datos', email: 'Correo electrónico',
    patient: 'Usa tu correo de acceso. La verificación no cambia tu identificador.',
    staff: 'El correo verificado permite iniciar sesión también. La autenticación multifactor no cambia.',
    send: 'Enviar código', sent: 'Código solicitado. Revisa tu correo.', code: 'Código de 6 dígitos', verify: 'Verificar',
    removeEmail: 'Eliminar correo verificado', photo: 'Foto de identificación', upload: 'Subir foto', removePhoto: 'Eliminar foto',
    clear: 'Borrar perfil', confirm: '¿Borrar todos los datos del perfil, el correo verificado y la foto? Tu cuenta se conservará.',
    retry: 'Recargar', busy: 'Espera…', done: 'Perfil actualizado.', invalid: 'Revisa los datos, el archivo o el código.',
    stale: 'El perfil cambió. Revisa los datos actualizados antes de volver a intentarlo.', error: 'Error en la solicitud. Inténtalo de nuevo.', photoError: 'No se pudo cargar la foto.',
  },
  zh: {
    name: '显示名称', birth: '出生日期', address: '地址', save: '保存资料', email: '电子邮箱',
    patient: '请使用登录邮箱。验证不会更改账号标识。', staff: '验证后也可用该邮箱登录。多因素认证保持不变。',
    send: '发送验证码', sent: '已请求验证码，请查收邮件。', code: '六位数字验证码', verify: '验证',
    removeEmail: '移除已验证邮箱', photo: '证件照', upload: '上传照片', removePhoto: '删除照片',
    clear: '清空资料', confirm: '确定清空所有个人资料、已验证邮箱和照片吗？账号将保留。',
    retry: '重新加载', busy: '请稍候…', done: '资料已更新。', invalid: '请检查资料、文件或验证码。',
    stale: '资料已在其他地方更改。已加载最新资料，请核对后重试。', error: '请求失败，请重试。', photoError: '无法加载照片。',
  },
} satisfies Record<Locale, Record<string, string>>;

export const reauthenticate = {
  en: 'Sign in again with MFA. Email changes require a session less than 15 minutes old.',
  vi: 'Đăng nhập lại với MFA. Đổi email cần phiên đăng nhập dưới 15 phút.',
  hi: 'MFA से फिर लॉगिन करें। ईमेल बदलने के लिए लॉगिन को 15 मिनट से कम हुए होने चाहिए।',
  fr: 'Reconnectez-vous avec MFA. La modification exige une session de moins de 15 minutes.',
  es: 'Vuelve a iniciar sesión con MFA. El cambio requiere una sesión de menos de 15 minutos.',
  zh: '请重新进行多因素认证登录。修改邮箱需在登录后15分钟内进行。',
};

export const security = {
  en: { reset: 'Reset PIN', pin: 'New PIN (6–8 digits)', confirm: 'Repeat new PIN', hint: 'Requires MFA sign-in within 15 minutes. Resetting signs you out.', mismatch: 'PINs do not match.', invalid: 'Check the code and new PIN.', resend: 'Resend code', expires: 'Code expires in', expired: 'Code expired. Request another.', wait: 'Try again in', unit: 's' },
  vi: { reset: 'Đặt lại mã PIN', pin: 'Mã PIN mới (6–8 chữ số)', confirm: 'Nhập lại mã PIN mới', hint: 'Cần đăng nhập với MFA trong vòng 15 phút. Đặt lại mã sẽ đăng xuất bạn.', mismatch: 'Mã PIN không khớp.', invalid: 'Kiểm tra mã xác minh và mã PIN mới.', resend: 'Gửi lại mã', expires: 'Mã hết hạn sau', expired: 'Mã đã hết hạn. Hãy yêu cầu mã mới.', wait: 'Thử lại sau', unit: 'giây' },
  hi: { reset: 'पिन रीसेट करें', pin: 'नया पिन (6–8 अंक)', confirm: 'नया पिन दोहराएँ', hint: 'पिछले 15 मिनट में MFA से लॉगिन आवश्यक है। रीसेट करने पर आप लॉग आउट हो जाएँगे।', mismatch: 'पिन मेल नहीं खाते।', invalid: 'कोड और नया पिन जाँचें।', resend: 'कोड फिर भेजें', expires: 'कोड की शेष अवधि', expired: 'कोड समाप्त हुआ। नया कोड माँगें।', wait: 'दोबारा प्रयास तक', unit: 'सेकंड' },
  fr: { reset: 'Réinitialiser le PIN', pin: 'Nouveau PIN (6 à 8 chiffres)', confirm: 'Confirmer le nouveau PIN', hint: 'Connexion MFA requise depuis 15 minutes maximum. Vous serez déconnecté après la réinitialisation.', mismatch: 'Les PIN ne correspondent pas.', invalid: 'Vérifiez le code et le nouveau PIN.', resend: 'Renvoyer le code', expires: 'Expiration dans', expired: 'Code expiré. Demandez un nouveau code.', wait: 'Réessayez dans', unit: 's' },
  es: { reset: 'Restablecer PIN', pin: 'PIN nuevo (6 a 8 dígitos)', confirm: 'Repite el PIN nuevo', hint: 'Requiere inicio de sesión con MFA en los últimos 15 minutos. Se cerrará tu sesión al cambiar el PIN.', mismatch: 'Los PIN no coinciden.', invalid: 'Comprueba el código y el PIN nuevo.', resend: 'Reenviar código', expires: 'El código caduca en', expired: 'Código caducado. Solicita otro.', wait: 'Vuelve a intentarlo en', unit: 's' },
  zh: { reset: '重置 PIN 码', pin: '新 PIN 码（6 至 8 位数字）', confirm: '再次输入新 PIN 码', hint: '需在多因素认证登录后 15 分钟内操作。重置后将退出登录。', mismatch: '两次输入的 PIN 码不一致。', invalid: '请检查验证码和新 PIN 码。', resend: '重新发送验证码', expires: '验证码剩余时间', expired: '验证码已过期，请重新申请。', wait: '重试倒计时', unit: '秒' },
} satisfies Record<Locale, Record<string, string>>;
