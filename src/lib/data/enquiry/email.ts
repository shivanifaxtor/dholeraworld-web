import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { readMailConfig, type MailConfig } from "../config";
import type { Enquiry, EnquiryResult } from "../types";
import { formatDateTime, toIsoDate } from "@/lib/format/date";

/** "ENQ-20261221-7K3Q": short enough to read out on a call. */
export function makeReference(now: Date = new Date()): string {
  const day = toIsoDate(now).replaceAll("-", "");
  const random = crypto.randomUUID().replaceAll("-", "").slice(0, 4).toUpperCase();
  return `ENQ-${day}-${random}`;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** The rows of the email, in order. Values are the visitor's own input. */
export function enquiryRows(e: Enquiry, reference: string, receivedAt: Date): [string, string][] {
  const rows: [string, string | undefined][] = [
    ["Reference", reference],
    ["Received", `${formatDateTime(receivedAt)} IST`],
    ["Intent", e.intent],
    ["Project", e.projectId],
    ["Plot", e.unitId],
    ["Name", e.name],
    ["Phone", e.phone],
    ["Email", e.email],
    ["Message", e.message],
  ];
  return rows.filter((r): r is [string, string] => Boolean(r[1]));
}

export async function sendEnquiryEmail(
  e: Enquiry,
  opts: { config?: MailConfig; now?: Date; transport?: Pick<Transporter, "sendMail"> } = {},
): Promise<EnquiryResult> {
  const config = opts.config ?? readMailConfig();
  const now = opts.now ?? new Date();
  const reference = makeReference(now);
  const rows = enquiryRows(e, reference, now);

  const transport =
    opts.transport ??
    nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_SECURE,
      auth: { user: config.SMTP_USER, pass: config.SMTP_PASS },
    });

  const subject = ["Enquiry", e.unitId ?? e.projectId, e.name].filter(Boolean).join(" · ");
  await transport.sendMail({
    from: config.ENQUIRY_FROM,
    to: config.ENQUIRY_TO,
    replyTo: e.email,
    subject: `${subject} (${reference})`,
    text: rows.map(([k, v]) => `${k}: ${v}`).join("\n"),
    html: `<table cellpadding="6" style="border-collapse:collapse;font-family:sans-serif">${rows
      .map(([k, v]) => `<tr><th align="left" style="color:#555">${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`)
      .join("")}</table>`,
  });
  return { ok: true, reference };
}
