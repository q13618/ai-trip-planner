import 'server-only';
import { Resend } from 'resend';
import { isDevMailFallback, optionalEnv } from './env';

let client: Resend | null = null;
function resend() {
  if (!client) {
    const key = process.env.RESEND_API_KEY;
    if (!key) throw new Error('缺少 RESEND_API_KEY');
    client = new Resend(key);
  }
  return client;
}

function loginCodeHtml(code: string, ttlMinutes: number) {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:32px 16px;background:#f6f7f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue','PingFang SC','Microsoft YaHei',sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td align="center">
        <table role="presentation" width="440" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border-radius:14px;padding:32px;border:1px solid #e6e8ec;">
          <tr><td style="font-size:15px;color:#111827;font-weight:600;padding-bottom:8px;">登录验证码</td></tr>
          <tr><td style="font-size:13px;color:#6b7280;line-height:1.6;padding-bottom:20px;">
            在登录页面输入下面的 6 位验证码即可完成登录。验证码 ${ttlMinutes} 分钟内有效，仅可使用一次。
          </td></tr>
          <tr><td align="center" style="padding:14px 0 18px;">
            <div style="font-size:32px;letter-spacing:10px;font-weight:700;color:#111827;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${code}</div>
          </td></tr>
          <tr><td style="font-size:12px;color:#9ca3af;line-height:1.6;border-top:1px solid #f0f1f3;padding-top:16px;">
            如果这不是你本人的操作，忽略这封邮件即可，你的账号不会有任何变化。
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

export async function sendLoginCode(email: string, code: string, ttlMinutes: number) {
  if (isDevMailFallback()) {
    // 本地开发没配 Resend 时，把验证码打到终端，方便直接登录调试。
    console.info(`\n[dev] ${email} 的登录验证码：${code}（${ttlMinutes} 分钟内有效）\n`);
    return { delivered: false as const, devCode: code };
  }

  const from = optionalEnv('EMAIL_FROM', 'Muse Blog <onboarding@resend.dev>');
  const { error } = await resend().emails.send({
    from,
    to: email,
    subject: `${code} 是你的登录验证码`,
    html: loginCodeHtml(code, ttlMinutes),
    text: `你的登录验证码是 ${code}，${ttlMinutes} 分钟内有效。若非本人操作请忽略此邮件。`,
  });

  if (error) {
    throw new Error(`邮件发送失败：${error.message ?? String(error)}`);
  }

  return { delivered: true as const };
}
